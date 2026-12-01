"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authMiddleware = void 0;
const auth_session_service_1 = require("../services/auth-session.service");
const authMiddleware = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Authorization token missing" });
    }
    try {
        req.user = await (0, auth_session_service_1.authenticateAccessToken)(authHeader.slice(7));
        next();
    }
    catch {
        return res.status(401).json({ message: "Invalid, expired or revoked session" });
    }
};
exports.authMiddleware = authMiddleware;
//# sourceMappingURL=auth.middleware.js.map