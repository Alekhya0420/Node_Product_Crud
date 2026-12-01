"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllConversations = exports.getMessages = void 0;
const message_models_1 = require("../../models/socket/message.models");
const conversation_model_1 = require("../../models/socket/conversation.model");
const mongoose_1 = __importDefault(require("mongoose"));
const getMessages = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ message: "Unauthorized" });
        }
        if (req.user.role !== "admin" && req.user.role !== "user") {
            return res.status(403).json({ message: "Access denied" });
        }
        const { conversationId } = req.params;
        if (!mongoose_1.default.isObjectIdOrHexString(conversationId)) {
            return res.status(400).json({ message: "Invalid conversation ID" });
        }
        const conversation = await conversation_model_1.ConversationModel.findById(conversationId);
        if (!conversation) {
            return res.status(404).json({ message: "Conversation not found" });
        }
        if (req.user.role === "user" && conversation.userId.toString() !== req.user.id) {
            return res.status(403).json({ message: "Access denied" });
        }
        const messages = await message_models_1.MessageModel
            .find({ conversationId })
            .sort({ createdAt: 1 });
        return res.status(200).json(messages);
    }
    catch (error) {
        return res.status(500).json({ message: "Failed to fetch messages" });
    }
};
exports.getMessages = getMessages;
const getAllConversations = async (_req, res) => {
    try {
        const conversations = await conversation_model_1.ConversationModel
            .find()
            .populate("userId", "name email");
        return res.status(200).json(conversations);
    }
    catch (error) {
        return res.status(500).json({ message: "Failed to fetch conversations" });
    }
};
exports.getAllConversations = getAllConversations;
//# sourceMappingURL=socket.controller.js.map