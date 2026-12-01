import http from "http";
import { Server } from "socket.io";
import { Express } from "express";
import { registerChatHandlers } from "./chat.socket";
import { authenticateAccessToken, sessionEvents } from "../services/auth-session.service";

export const createSocketServer = (app: Express) => {
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: "*" } });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== "string") return next(new Error("Authentication error"));
    try {
      socket.data.user = await authenticateAccessToken(token);
      next();
    } catch {
      next(new Error("Authentication error"));
    }
  });

  const revokeUser = (id: string) => { io.in(`auth:user:${id}`).disconnectSockets(true); };
  const revokeFamily = (id: string) => { io.in(`auth:family:${id}`).disconnectSockets(true); };
  sessionEvents.on("revoke-user", revokeUser);
  sessionEvents.on("revoke-family", revokeFamily);
  server.on("close", () => {
    sessionEvents.off("revoke-user", revokeUser);
    sessionEvents.off("revoke-family", revokeFamily);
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
        socket.data.user = await authenticateAccessToken(socket.handshake.auth.token);
        next();
      } catch {
        next(new Error("Session expired or revoked"));
        socket.disconnect(true);
      }
    });
  });
  registerChatHandlers(io);
  return server;
};
