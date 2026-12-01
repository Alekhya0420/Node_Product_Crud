import { Router } from "express";

import {
  createInventory,
  getInventories,
  getInventoryById,
  updateInventory,
  deleteInventory,
  getLowStockInventory,
} from "../controllers/inventory.controller";

import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/role.middlewares";

const router = Router();

// Logged-in admin and user can view all inventory
router.get("/getallInventory", authMiddleware, authorize("admin", "user"), getInventories);

// Logged-in admin and user can view inventory by ID
router.get("/:id", authMiddleware, authorize("admin", "user"), getInventoryById);

// Logged-in admin and user can view low-stock inventory
router.get("/low-stock", authMiddleware, authorize("admin", "user"), getLowStockInventory);

/* ADMIN ONLY ACCESS */

// Admin can create inventory
router.post(
  "/create-inventory",
  authMiddleware,
  authorize("admin"),
  createInventory
);

// Admin can update inventory
router.put(
  "/:id",
  authMiddleware,
  authorize("admin"),
  updateInventory
);

// Admin can delete inventory
router.delete(
  "/:id",
  authMiddleware,
  authorize("admin"),
  deleteInventory
);

export default router;
