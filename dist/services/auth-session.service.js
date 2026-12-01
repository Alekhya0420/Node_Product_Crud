"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionAuthError = exports.sessionEvents = void 0;
exports.createLoginSession = createLoginSession;
exports.authenticateAccessToken = authenticateAccessToken;
exports.rotateRefreshToken = rotateRefreshToken;
exports.revokeAllUserSessions = revokeAllUserSessions;
const crypto_1 = __importDefault(require("crypto"));
const events_1 = require("events");
const mongoose_1 = __importDefault(require("mongoose"));
const auth_session_model_1 = require("../models/auth-session.model");
const refresh_token_model_1 = require("../models/refresh-token.model");
const user_model_1 = require("../models/user.model");
const jwt_1 = require("../utils/jwt");
exports.sessionEvents = new events_1.EventEmitter();
class SessionAuthError extends Error {
    constructor(message) { super(message); this.name = "SessionAuthError"; }
}
exports.SessionAuthError = SessionAuthError;
const hashToken = (token) => crypto_1.default.createHash("sha256").update(token).digest("hex");
const expiresAt = () => new Date(Math.floor(Date.now() / 1000) * 1000 + 7 * 24 * 60 * 60 * 1000);
function tokens(identity, tokenId) {
    const refreshToken = (0, jwt_1.generateRefreshToken)(identity, tokenId);
    return { accessToken: (0, jwt_1.generateAccessToken)(identity), refreshToken };
}
async function createLoginSession(user, userAgent) {
    const sessionId = new mongoose_1.default.Types.ObjectId();
    const familyId = crypto_1.default.randomUUID();
    const tokenId = crypto_1.default.randomUUID();
    const identity = { id: user.id, role: user.role, sessionId: sessionId.toString(), familyId };
    const pair = tokens(identity, tokenId);
    const expiry = expiresAt();
    await mongoose_1.default.connection.transaction(async (session) => {
        await auth_session_model_1.AuthSessionModel.create([{
                _id: sessionId, userId: user.id, familyId, currentTokenId: tokenId,
                userAgent: userAgent.slice(0, 512), lastActiveAt: new Date(), expiresAt: expiry,
            }], { session });
        await refresh_token_model_1.RefreshTokenModel.create([{
                userId: user.id, sessionId, familyId, tokenId, tokenHash: hashToken(pair.refreshToken), expiresAt: expiry,
            }], { session });
        // Remove the legacy plaintext token field when this user next logs in.
        await user_model_1.UserModel.updateOne({ _id: user.id }, { $unset: { refreshToken: 1 } }, { session, strict: false });
    });
    return { ...pair, sessionId: identity.sessionId, familyId };
}
async function authenticateAccessToken(token) {
    const claims = (0, jwt_1.verifyAuthToken)(token, "access");
    const session = await auth_session_model_1.AuthSessionModel.findOne({
        _id: claims.sessionId, userId: claims.id, familyId: claims.familyId,
        revoked: false, expiresAt: { $gt: new Date() },
    });
    if (!session)
        throw new SessionAuthError("Session expired or revoked");
    const user = await user_model_1.UserModel.findById(claims.id).select("role");
    if (!user)
        throw new SessionAuthError("User not found");
    return { id: claims.id, role: user.role, sessionId: claims.sessionId, familyId: claims.familyId, exp: claims.exp };
}
async function rotateRefreshToken(rawToken) {
    const claims = (0, jwt_1.verifyAuthToken)(rawToken, "refresh");
    const result = await mongoose_1.default.connection.transaction(async (session) => {
        const now = new Date();
        const login = await auth_session_model_1.AuthSessionModel.findOne({
            _id: claims.sessionId, userId: claims.id, familyId: claims.familyId,
            revoked: false, expiresAt: { $gt: now },
        }).session(session);
        const previous = await refresh_token_model_1.RefreshTokenModel.findOne({
            tokenHash: hashToken(rawToken), tokenId: claims.jti,
            sessionId: claims.sessionId, userId: claims.id, familyId: claims.familyId,
        }).session(session);
        if (!login || !previous || previous.expiresAt <= now)
            throw new SessionAuthError("Invalid refresh token");
        if (previous.revoked || login.currentTokenId !== previous.tokenId) {
            // Commit family revocation before reporting reuse to the caller.
            login.revoked = true;
            login.revokedAt = now;
            await login.save({ session });
            await refresh_token_model_1.RefreshTokenModel.updateMany({ sessionId: login._id }, { $set: { revoked: true, revokedAt: now } }, { session });
            return null;
        }
        const user = await user_model_1.UserModel.findById(claims.id).session(session);
        if (!user)
            throw new SessionAuthError("User not found");
        const tokenId = crypto_1.default.randomUUID();
        const pair = tokens({ id: claims.id, role: user.role, sessionId: claims.sessionId, familyId: claims.familyId }, tokenId);
        const expiry = expiresAt();
        previous.revoked = true;
        previous.revokedAt = now;
        previous.replacedByTokenId = tokenId;
        await previous.save({ session });
        await refresh_token_model_1.RefreshTokenModel.create([{
                userId: user._id, sessionId: login._id, familyId: login.familyId,
                tokenId, tokenHash: hashToken(pair.refreshToken), expiresAt: expiry,
            }], { session });
        login.currentTokenId = tokenId;
        login.expiresAt = expiry;
        login.lastActiveAt = now;
        await login.save({ session });
        return { ...pair, sessionId: claims.sessionId, familyId: claims.familyId };
    });
    if (!result) {
        exports.sessionEvents.emit("revoke-family", claims.familyId);
        throw new SessionAuthError("Refresh token reused; login again");
    }
    return result;
}
async function revokeAllUserSessions(userId) {
    const now = new Date();
    await mongoose_1.default.connection.transaction(async (session) => {
        await auth_session_model_1.AuthSessionModel.updateMany({ userId, revoked: false }, { $set: { revoked: true, revokedAt: now } }, { session });
        await refresh_token_model_1.RefreshTokenModel.updateMany({ userId, revoked: false }, { $set: { revoked: true, revokedAt: now } }, { session });
    });
    exports.sessionEvents.emit("revoke-user", userId);
}
//# sourceMappingURL=auth-session.service.js.map