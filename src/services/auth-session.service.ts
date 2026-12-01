import crypto from "crypto";
import { EventEmitter } from "events";
import mongoose from "mongoose";
import { AuthSessionModel } from "../models/auth-session.model";
import { RefreshTokenModel } from "../models/refresh-token.model";
import { UserModel } from "../models/user.model";
import { generateAccessToken, generateRefreshToken, verifyAuthToken, TokenIdentity } from "../utils/jwt";

export const sessionEvents = new EventEmitter();
export class SessionAuthError extends Error {
  constructor(message: string) { super(message); this.name = "SessionAuthError"; }
}
const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
const expiresAt = () => new Date(Math.floor(Date.now() / 1000) * 1000 + 7 * 24 * 60 * 60 * 1000);

function tokens(identity: TokenIdentity, tokenId: string) {
  const refreshToken = generateRefreshToken(identity, tokenId);
  return { accessToken: generateAccessToken(identity), refreshToken };
}

export async function createLoginSession(user: { id: string; role: "admin" | "user" }, userAgent: string) {
  const sessionId = new mongoose.Types.ObjectId();
  const familyId = crypto.randomUUID();
  const tokenId = crypto.randomUUID();
  const identity = { id: user.id, role: user.role, sessionId: sessionId.toString(), familyId };
  const pair = tokens(identity, tokenId);
  const expiry = expiresAt();
  await mongoose.connection.transaction(async session => {
    await AuthSessionModel.create([{
      _id: sessionId, userId: user.id, familyId, currentTokenId: tokenId,
      userAgent: userAgent.slice(0, 512), lastActiveAt: new Date(), expiresAt: expiry,
    }], { session });
    await RefreshTokenModel.create([{
      userId: user.id, sessionId, familyId, tokenId, tokenHash: hashToken(pair.refreshToken), expiresAt: expiry,
    }], { session });
    // Remove the legacy plaintext token field when this user next logs in.
    await UserModel.updateOne({ _id: user.id }, { $unset: { refreshToken: 1 } }, { session, strict: false });
  });
  return { ...pair, sessionId: identity.sessionId, familyId };
}

export async function authenticateAccessToken(token: string) {
  const claims = verifyAuthToken(token, "access");
  const session = await AuthSessionModel.findOne({
    _id: claims.sessionId, userId: claims.id, familyId: claims.familyId,
    revoked: false, expiresAt: { $gt: new Date() },
  });
  if (!session) throw new SessionAuthError("Session expired or revoked");
  const user = await UserModel.findById(claims.id).select("role");
  if (!user) throw new SessionAuthError("User not found");
  return { id: claims.id, role: user.role, sessionId: claims.sessionId, familyId: claims.familyId, exp: claims.exp };
}

export async function rotateRefreshToken(rawToken: string) {
  const claims = verifyAuthToken(rawToken, "refresh");
  const result = await mongoose.connection.transaction(async session => {
    const now = new Date();
    const login = await AuthSessionModel.findOne({
      _id: claims.sessionId, userId: claims.id, familyId: claims.familyId,
      revoked: false, expiresAt: { $gt: now },
    }).session(session);
    const previous = await RefreshTokenModel.findOne({
      tokenHash: hashToken(rawToken), tokenId: claims.jti,
      sessionId: claims.sessionId, userId: claims.id, familyId: claims.familyId,
    }).session(session);
    if (!login || !previous || previous.expiresAt <= now) throw new SessionAuthError("Invalid refresh token");

    if (previous.revoked || login.currentTokenId !== previous.tokenId) {
      // Commit family revocation before reporting reuse to the caller.
      login.revoked = true; login.revokedAt = now;
      await login.save({ session });
      await RefreshTokenModel.updateMany({ sessionId: login._id }, { $set: { revoked: true, revokedAt: now } }, { session });
      return null;
    }
    const user = await UserModel.findById(claims.id).session(session);
    if (!user) throw new SessionAuthError("User not found");
    const tokenId = crypto.randomUUID();
    const pair = tokens({ id: claims.id, role: user.role, sessionId: claims.sessionId, familyId: claims.familyId }, tokenId);
    const expiry = expiresAt();
    previous.revoked = true; previous.revokedAt = now; previous.replacedByTokenId = tokenId;
    await previous.save({ session });
    await RefreshTokenModel.create([{
      userId: user._id, sessionId: login._id, familyId: login.familyId,
      tokenId, tokenHash: hashToken(pair.refreshToken), expiresAt: expiry,
    }], { session });
    login.currentTokenId = tokenId; login.expiresAt = expiry; login.lastActiveAt = now;
    await login.save({ session });
    return { ...pair, sessionId: claims.sessionId, familyId: claims.familyId };
  });
  if (!result) {
    sessionEvents.emit("revoke-family", claims.familyId);
    throw new SessionAuthError("Refresh token reused; login again");
  }
  return result;
}

export async function revokeAllUserSessions(userId: string) {
  const now = new Date();
  await mongoose.connection.transaction(async session => {
    await AuthSessionModel.updateMany({ userId, revoked: false }, { $set: { revoked: true, revokedAt: now } }, { session });
    await RefreshTokenModel.updateMany({ userId, revoked: false }, { $set: { revoked: true, revokedAt: now } }, { session });
  });
  sessionEvents.emit("revoke-user", userId);
}
