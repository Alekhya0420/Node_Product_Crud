import { Router } from "express";
import {
  getDashboardSummary,
} from "../controllers/dashboard.controller";
import { authMiddleware } from "../Authcontext/auth.middleware";

import { authorize } from "../Authcontext/role.middlewares";

const router = Router();

// Management dashboard is admin-only.
router.use(authMiddleware, authorize("admin"));
router.get("/summary", getDashboardSummary);

export default router;
