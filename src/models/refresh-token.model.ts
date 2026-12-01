import { Schema, model } from "mongoose";

const refreshTokenSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  sessionId: { type: Schema.Types.ObjectId, ref: "AuthSession", required: true, index: true },
  familyId: { type: String, required: true, index: true },
  tokenId: { type: String, required: true, unique: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true },
  revoked: { type: Boolean, default: false },
  revokedAt: { type: Date, default: null },
  replacedByTokenId: { type: String, default: null },
}, { timestamps: true });

refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const RefreshTokenModel = model("RefreshToken", refreshTokenSchema);
