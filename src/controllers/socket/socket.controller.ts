import { Request,Response } from "express";
import { MessageModel } from "../../models/socket/message.models";
import { ConversationModel } from "../../models/socket/conversation.model";
import mongoose from "mongoose";
import { AuthRequest } from "../../middlewares/auth.middleware";

export const getMessages = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    if (req.user.role !== "admin" && req.user.role !== "user") {
      return res.status(403).json({ message: "Access denied" });
    }
    const { conversationId } = req.params;

    if (!mongoose.isObjectIdOrHexString(conversationId)) {
      return res.status(400).json({ message: "Invalid conversation ID" });
    }
    const conversation = await ConversationModel.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }
    if (req.user.role === "user" && conversation.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: "Access denied" });
    }

    const messages = await MessageModel
      .find({ conversationId })
      .sort({ createdAt: 1 });

    return res.status(200).json(messages);

  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch messages" });
  }
};


export const getAllConversations = async (_req: Request, res: Response) => {
  try {
    const conversations = await ConversationModel
      .find()
      .populate("userId", "name email");

    return res.status(200).json(conversations);

  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch conversations" });
  }
};
