import mongoose from "mongoose";
import { Server, Socket } from "socket.io";
import { MessageModel } from "../models/socket/message.models";
import { ConversationModel } from "../models/socket/conversation.model";

async function canAccess(socket: Socket, conversationId: unknown) {
  if (typeof conversationId !== "string" || !mongoose.isObjectIdOrHexString(conversationId)) return false;
  const conversation = await ConversationModel.findById(conversationId);
  return !!conversation && (socket.data.user.role === "admin" || conversation.userId.toString() === socket.data.user.id);
}

export const registerChatHandlers = (io: Server) => {
  io.on("connection", (socket: Socket) => {
    socket.on("join_conversation", async (conversationId: string) => {
      try {
        if (!await canAccess(socket, conversationId)) {
          socket.emit("chat_error", { message: "Access denied" });
          return;
        }
        await socket.join(`conversation:${conversationId}`);
      } catch {
        socket.emit("chat_error", { message: "Failed to join conversation" });
      }
    });
    socket.on("send_message", async (data) => {
      try {
        if (!data || !await canAccess(socket, data.conversationId)) {
          socket.emit("chat_error", { message: "Access denied" });
          return;
        }
        if (typeof data.text !== "string" || !data.text.trim() || data.text.length > 5000) {
          socket.emit("chat_error", { message: "Message must contain 1–5000 characters" });
          return;
        }
        const message = await MessageModel.create({
          conversationId: data.conversationId, sender: socket.data.user.role, text: data.text.trim(),
        });
        io.to(`conversation:${data.conversationId}`).emit("receive_message", message);
      } catch {
        socket.emit("chat_error", { message: "Failed to send message" });
      }
    });
  });
};
