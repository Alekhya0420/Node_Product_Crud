import { Router } from "express";
import { getMessages,getAllConversations } from "../../controllers/socket/socket.controller";
import { authMiddleware } from "../../middlewares/auth.middleware";
import { authorize } from "../../middlewares/role.middlewares";

const router = Router();

//Get all conversations
router.get("/conversations", authMiddleware, authorize("admin"), getAllConversations);

// Get messages of a conversation
router.get("/messages/:conversationId", authMiddleware, authorize("admin", "user"), getMessages);

export default router;
