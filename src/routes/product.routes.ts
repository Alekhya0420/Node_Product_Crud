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

// Get all inventory
router.get(
  "/",
  authMiddleware,
  authorize("admin", "user"),
  getInventories
);

// Get inventory by ID
router.get(
  "/:id",
  authMiddleware,
  authorize("admin", "user"),
  getInventoryById
);

// Create inventory
router.post(
  "/",
  authMiddleware,
  authorize("admin"),
  createInventory
);

// Update inventory
router.patch(
  "/:id",
  authMiddleware,
  authorize("admin"),
  updateInventory
);

// Delete inventory
router.delete(
  "/:id",
  authMiddleware,
  authorize("admin"),
  deleteInventory
);

// Get low-stock inventory
router.get(
  "/low-stock",
  authMiddleware,
  authorize("admin", "user"),
  getLowStockInventory
);

export default router;
