import crypto from "crypto";
import jwt, { JwtPayload } from "jsonwebtoken";
import mongoose from "mongoose";

export interface AuthTokenClaims extends JwtPayload {
  id: string;
  role: "admin" | "user";
  tokenVersion: number;
  tokenType: "access" | "refresh";
  jti: string;
  exp: number;
}

export interface TokenIdentity {
  id: string;
  role: "admin" | "user";
  tokenVersion: number;
}

export const generateAccessToken = (payload: TokenIdentity) =>
  jwt.sign({ ...payload, tokenType: "access" }, process.env.ACCESS_TOKEN_SECRET!, {
    algorithm: "HS256", expiresIn: "15m", jwtid: crypto.randomUUID(),
  });

export const generateRefreshToken = (payload: TokenIdentity, tokenId: string) =>
  jwt.sign({ ...payload, tokenType: "refresh" }, process.env.REFRESH_TOKEN_SECRET!, {
    algorithm: "HS256", expiresIn: "7d", jwtid: tokenId,
  });

export const verifyAuthToken = (token: string, type: "access" | "refresh"): AuthTokenClaims => {
  const secret = type === "access" ? process.env.ACCESS_TOKEN_SECRET! : process.env.REFRESH_TOKEN_SECRET!;
  const claims = jwt.verify(token, secret, { algorithms: ["HS256"] });
  if (typeof claims === "string" || claims.tokenType !== type ||
      !mongoose.isObjectIdOrHexString(claims.id) ||
      !["admin", "user"].includes(claims.role) ||
      typeof claims.exp !== "number" ||
      !Number.isSafeInteger(claims.tokenVersion) || claims.tokenVersion < 0 ||
      (type === "refresh" && typeof claims.jti !== "string")) {
    throw new jwt.JsonWebTokenError("Invalid token claims");
  }
  return claims as AuthTokenClaims;
};
