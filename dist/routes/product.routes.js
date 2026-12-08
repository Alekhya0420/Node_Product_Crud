"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const product_controller_1 = require("../controllers/product.controller");
const auth_middleware_1 = require("../Authcontext/auth.middleware");
const role_middlewares_1 = require("../Authcontext/role.middlewares");
const router = (0, express_1.Router)();
router.get("/", auth_middleware_1.authMiddleware, (0, role_middlewares_1.authorize)("admin", "user"), product_controller_1.getAllProducts);
router.get("/:id", auth_middleware_1.authMiddleware, (0, role_middlewares_1.authorize)("admin", "user"), product_controller_1.getOneProduct);
router.post("/", auth_middleware_1.authMiddleware, (0, role_middlewares_1.authorize)("admin"), product_controller_1.createProduct);
router.patch("/:id", auth_middleware_1.authMiddleware, (0, role_middlewares_1.authorize)("admin"), product_controller_1.updateProduct);
// Static paths must come before /:id.
router.delete("/bulk", auth_middleware_1.authMiddleware, (0, role_middlewares_1.authorize)("admin"), product_controller_1.bulkDeleteProduct);
router.delete("/:id", auth_middleware_1.authMiddleware, (0, role_middlewares_1.authorize)("admin"), product_controller_1.deleteProduct);
exports.default = router;
//# sourceMappingURL=product.routes.js.map