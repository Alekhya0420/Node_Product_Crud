import { Router } from "express";
import { authMiddleware } from "../../Authcontext/auth.middleware";
import { authorize } from "../../Authcontext/role.middlewares";
import {
  placeOrder,
  getMyOrders,
} from "../../controllers/user/order.controller";

const router = Router();

router.post("/place-order", authMiddleware, authorize("user"), placeOrder);
router.get("/get-my-order", authMiddleware, authorize("user"), getMyOrders);

export default router;
