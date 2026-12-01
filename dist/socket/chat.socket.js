"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerChatHandlers = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const message_models_1 = require("../models/socket/message.models");
const conversation_model_1 = require("../models/socket/conversation.model");
async function canAccess(socket, conversationId) {
    if (typeof conversationId !== "string" || !mongoose_1.default.isObjectIdOrHexString(conversationId))
        return false;
    const conversation = await conversation_model_1.ConversationModel.findById(conversationId);
    return !!conversation && (socket.data.user.role === "admin" || conversation.userId.toString() === socket.data.user.id);
}
const registerChatHandlers = (io) => {
    io.on("connection", (socket) => {
        socket.on("join_conversation", async (conversationId) => {
            try {
                if (!await canAccess(socket, conversationId)) {
                    socket.emit("chat_error", { message: "Access denied" });
                    return;
                }
                await socket.join(`conversation:${conversationId}`);
            }
            catch {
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
                const message = await message_models_1.MessageModel.create({
                    conversationId: data.conversationId, sender: socket.data.user.role, text: data.text.trim(),
                });
                io.to(`conversation:${data.conversationId}`).emit("receive_message", message);
            }
            catch {
                socket.emit("chat_error", { message: "Failed to send message" });
            }
        });
    });
};
exports.registerChatHandlers = registerChatHandlers;
//# sourceMappingURL=chat.socket.js.map