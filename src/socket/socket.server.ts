import http from "http";
import { Server } from "socket.io";
import { Express } from "express";
import { registerChatHandlers } from "./chat.socket";
import { authenticateAccessToken } from "../Authcontext/auth.service";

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

  io.on("connection", socket => {
    // Reconnect with a refreshed access token after the current token expires.
    const timer = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.user.exp * 1000 - Date.now()));
    timer.unref();
    socket.on("disconnect", () => clearTimeout(timer));
    socket.use(async (_packet, next) => {
      try {
        socket.data.user = await authenticateAccessToken(socket.handshake.auth.token);
        next();
      } catch {
        next(new Error("Access token expired or invalid"));
        socket.disconnect(true);
      }
    });
  });
  registerChatHandlers(io);
  return server;
};
