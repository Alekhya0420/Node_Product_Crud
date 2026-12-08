import { Router } from "express";
import {
  createProduct,
  getAllProducts,
  getOneProduct,
  updateProduct,
  deleteProduct,
  bulkDeleteProduct,
} from "../controllers/product.controller";
import { authMiddleware } from "../Authcontext/auth.middleware";
import { authorize } from "../Authcontext/role.middlewares";

const router = Router();

router.get("/", authMiddleware, authorize("admin", "user"), getAllProducts);
router.get("/:id", authMiddleware, authorize("admin", "user"), getOneProduct);
router.post("/", authMiddleware, authorize("admin"), createProduct);
router.patch("/:id", authMiddleware, authorize("admin"), updateProduct);
// Static paths must come before /:id.
router.delete("/bulk", authMiddleware, authorize("admin"), bulkDeleteProduct);
router.delete("/:id", authMiddleware, authorize("admin"), deleteProduct);

export default router;
