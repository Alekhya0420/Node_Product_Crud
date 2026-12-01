"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyAuthToken = exports.generateRefreshToken = exports.generateAccessToken = void 0;
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const mongoose_1 = __importDefault(require("mongoose"));
const generateAccessToken = (payload) => jsonwebtoken_1.default.sign({ ...payload, tokenType: "access" }, process.env.ACCESS_TOKEN_SECRET, {
    algorithm: "HS256", expiresIn: "15m", jwtid: crypto_1.default.randomUUID(),
});
exports.generateAccessToken = generateAccessToken;
const generateRefreshToken = (payload, tokenId) => jsonwebtoken_1.default.sign({ ...payload, tokenType: "refresh" }, process.env.REFRESH_TOKEN_SECRET, {
    algorithm: "HS256", expiresIn: "7d", jwtid: tokenId,
});
exports.generateRefreshToken = generateRefreshToken;
const verifyAuthToken = (token, type) => {
    const secret = type === "access" ? process.env.ACCESS_TOKEN_SECRET : process.env.REFRESH_TOKEN_SECRET;
    const claims = jsonwebtoken_1.default.verify(token, secret, { algorithms: ["HS256"] });
    if (typeof claims === "string" || claims.tokenType !== type ||
        !mongoose_1.default.isObjectIdOrHexString(claims.id) ||
        !mongoose_1.default.isObjectIdOrHexString(claims.sessionId) ||
        typeof claims.familyId !== "string" || !claims.familyId ||
        !["admin", "user"].includes(claims.role) ||
        typeof claims.exp !== "number" ||
        (type === "refresh" && typeof claims.jti !== "string")) {
        throw new Error("Invalid token claims");
    }
    return claims;
};
exports.verifyAuthToken = verifyAuthToken;
//# sourceMappingURL=jwt.js.map