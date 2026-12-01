import { Schema, model } from "mongoose";

const authSessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  familyId: { type: String, required: true, unique: true },
  currentTokenId: { type: String, required: true },
  userAgent: { type: String, default: "" },
  lastActiveAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  revoked: { type: Boolean, default: false },
  revokedAt: { type: Date, default: null },
}, { timestamps: true });

export const AuthSessionModel = model("AuthSession", authSessionSchema);
