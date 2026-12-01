"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthSessionModel = void 0;
const mongoose_1 = require("mongoose");
const authSessionSchema = new mongoose_1.Schema({
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    familyId: { type: String, required: true, unique: true },
    currentTokenId: { type: String, required: true },
    userAgent: { type: String, default: "" },
    lastActiveAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    revoked: { type: Boolean, default: false },
    revokedAt: { type: Date, default: null },
}, { timestamps: true });
exports.AuthSessionModel = (0, mongoose_1.model)("AuthSession", authSessionSchema);
//# sourceMappingURL=auth-session.model.js.map