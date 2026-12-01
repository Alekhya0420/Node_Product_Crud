"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSocketServer = void 0;
const http_1 = __importDefault(require("http"));
const socket_io_1 = require("socket.io");
const chat_socket_1 = require("./chat.socket");
const auth_session_service_1 = require("../services/auth-session.service");
const createSocketServer = (app) => {
    const server = http_1.default.createServer(app);
    const io = new socket_io_1.Server(server, { cors: { origin: "*" } });
    io.use(async (socket, next) => {
        const token = socket.handshake.auth?.token;
        if (typeof token !== "string")
            return next(new Error("Authentication error"));
        try {
            socket.data.user = await (0, auth_session_service_1.authenticateAccessToken)(token);
            next();
        }
        catch {
            next(new Error("Authentication error"));
        }
    });
    const revokeUser = (id) => { io.in(`auth:user:${id}`).disconnectSockets(true); };
    const revokeFamily = (id) => { io.in(`auth:family:${id}`).disconnectSockets(true); };
    auth_session_service_1.sessionEvents.on("revoke-user", revokeUser);
    auth_session_service_1.sessionEvents.on("revoke-family", revokeFamily);
    server.on("close", () => {
        auth_session_service_1.sessionEvents.off("revoke-user", revokeUser);
        auth_session_service_1.sessionEvents.off("revoke-family", revokeFamily);
    });
    io.on("connection", socket => {
        socket.join(`auth:user:${socket.data.user.id}`);
        socket.join(`auth:family:${socket.data.user.familyId}`);
        // Reconnect with a refreshed access token after the current token expires.
        const timer = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.user.exp * 1000 - Date.now()));
        timer.unref();
        socket.on("disconnect", () => clearTimeout(timer));
        socket.use(async (_packet, next) => {
            try {
                socket.data.user = await (0, auth_session_service_1.authenticateAccessToken)(socket.handshake.auth.token);
                next();
            }
            catch {
                next(new Error("Session expired or revoked"));
                socket.disconnect(true);
            }
        });
    });
    (0, chat_socket_1.registerChatHandlers)(io);
    return server;
};
exports.createSocketServer = createSocketServer;
//# sourceMappingURL=socket.server.js.map