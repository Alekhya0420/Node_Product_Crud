import { Router } from "express";
import {
  getDashboardSummary,
} from "../controllers/dashboard.controller";
import { authMiddleware } from "../middlewares/auth.middleware";

import { authorize } from "../middlewares/role.middlewares";

const router = Router();

// Management dashboard is admin-only.
router.use(authMiddleware, authorize("admin"));
router.get("/summary", getDashboardSummary);

export default router;
