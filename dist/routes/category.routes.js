"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const category_controller_1 = require("../controllers/category.controller");
const auth_middleware_1 = require("../Authcontext/auth.middleware");
const role_middlewares_1 = require("../Authcontext/role.middlewares");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authMiddleware, (0, role_middlewares_1.authorize)("admin"));
router.get("/", category_controller_1.getCategories);
router.get("/:id", category_controller_1.getCategoryById);
router.post("/", category_controller_1.createCategory);
router.patch("/:id", category_controller_1.updateCategory);
router.delete("/bulk", category_controller_1.bulkDeleteCategory);
router.delete("/:id", category_controller_1.deleteCategory);
exports.default = router;
//# sourceMappingURL=category.routes.js.map