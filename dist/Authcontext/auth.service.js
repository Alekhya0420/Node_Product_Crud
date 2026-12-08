"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthError = void 0;
exports.createLoginTokens = createLoginTokens;
exports.authenticateAccessToken = authenticateAccessToken;
exports.rotateRefreshToken = rotateRefreshToken;
exports.invalidateTokens = invalidateTokens;
const crypto_1 = __importDefault(require("crypto"));
const user_model_1 = require("../models/user.model");
const jwt_1 = require("./jwt");
class AuthError extends Error {
    constructor(message) { super(message); this.name = "AuthError"; }
}
exports.AuthError = AuthError;
const hashToken = (token) => crypto_1.default.createHash("sha256").update(token).digest("hex");
const tokens = (identity) => ({
    accessToken: (0, jwt_1.generateAccessToken)(identity),
    refreshToken: (0, jwt_1.generateRefreshToken)(identity, crypto_1.default.randomUUID()),
});
async function createLoginTokens(identity) {
    const user = await user_model_1.UserModel.findByIdAndUpdate(identity.id, {
        $inc: { tokenVersion: 1 }, $unset: { refreshTokenHash: 1 },
    }, { new: true });
    if (!user)
        throw new AuthError("User not found");
    const pair = tokens({ id: identity.id, role: user.role, tokenVersion: user.tokenVersion });
    const updated = await user_model_1.UserModel.findOneAndUpdate({
        _id: identity.id, tokenVersion: user.tokenVersion,
    }, { $set: { refreshTokenHash: hashToken(pair.refreshToken) } });
    if (!updated)
        throw new AuthError("Login invalidated; login again");
    return pair;
}
async function authenticateAccessToken(token) {
    const claims = (0, jwt_1.verifyAuthToken)(token, "access");
    const user = await user_model_1.UserModel.findById(claims.id).select("role tokenVersion");
    if (!user || user.tokenVersion !== claims.tokenVersion)
        throw new AuthError("Access token revoked");
    return { id: claims.id, role: user.role, exp: claims.exp };
}
async function rotateRefreshToken(rawToken) {
    const claims = (0, jwt_1.verifyAuthToken)(rawToken, "refresh");
    const user = await user_model_1.UserModel.findById(claims.id).select("role tokenVersion");
    if (!user || user.tokenVersion !== claims.tokenVersion)
        throw new AuthError("Refresh token revoked");
    const pair = tokens({ id: claims.id, role: user.role, tokenVersion: user.tokenVersion });
    // Replace only the currently stored hash, so an old token cannot refresh again.
    const updated = await user_model_1.UserModel.findOneAndUpdate({
        _id: claims.id, tokenVersion: claims.tokenVersion, refreshTokenHash: hashToken(rawToken),
    }, { $set: { refreshTokenHash: hashToken(pair.refreshToken) } });
    if (!updated)
        throw new AuthError("Invalid or already used refresh token");
    return pair;
}
async function invalidateTokens(userId) {
    await user_model_1.UserModel.updateOne({ _id: userId }, { $unset: { refreshTokenHash: 1 }, $inc: { tokenVersion: 1 } });
}
//# sourceMappingURL=auth.service.js.map