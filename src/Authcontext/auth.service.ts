import crypto from "crypto";
import { UserModel } from "../models/user.model";
import { generateAccessToken, generateRefreshToken, verifyAuthToken, TokenIdentity } from "./jwt";

export class AuthError extends Error {
  constructor(message: string) { super(message); this.name = "AuthError"; }
}

const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
const tokens = (identity: TokenIdentity) => ({
  accessToken: generateAccessToken(identity),
  refreshToken: generateRefreshToken(identity, crypto.randomUUID()),
});

export async function createLoginTokens(identity: { id: string; role: "admin" | "user" }) {
  const user = await UserModel.findByIdAndUpdate(identity.id, {
    $inc: { tokenVersion: 1 }, $unset: { refreshTokenHash: 1 },
  }, { new: true });
  if (!user) throw new AuthError("User not found");
  const pair = tokens({ id: identity.id, role: user.role, tokenVersion: user.tokenVersion });
  const updated = await UserModel.findOneAndUpdate({
    _id: identity.id, tokenVersion: user.tokenVersion,
  }, { $set: { refreshTokenHash: hashToken(pair.refreshToken) } });
  if (!updated) throw new AuthError("Login invalidated; login again");
  return pair;
}

export async function authenticateAccessToken(token: string) {
  const claims = verifyAuthToken(token, "access");
  const user = await UserModel.findById(claims.id).select("role tokenVersion");
  if (!user || user.tokenVersion !== claims.tokenVersion) throw new AuthError("Access token revoked");
  return { id: claims.id, role: user.role, exp: claims.exp };
}

export async function rotateRefreshToken(rawToken: string) {
  const claims = verifyAuthToken(rawToken, "refresh");
  const user = await UserModel.findById(claims.id).select("role tokenVersion");
  if (!user || user.tokenVersion !== claims.tokenVersion) throw new AuthError("Refresh token revoked");
  const pair = tokens({ id: claims.id, role: user.role, tokenVersion: user.tokenVersion });
  // Replace only the currently stored hash, so an old token cannot refresh again.
  const updated = await UserModel.findOneAndUpdate({
    _id: claims.id, tokenVersion: claims.tokenVersion, refreshTokenHash: hashToken(rawToken),
  }, { $set: { refreshTokenHash: hashToken(pair.refreshToken) } });
  if (!updated) throw new AuthError("Invalid or already used refresh token");
  return pair;
}

export async function invalidateTokens(userId: string) {
  await UserModel.updateOne({ _id: userId }, { $unset: { refreshTokenHash: 1 }, $inc: { tokenVersion: 1 } });
}
