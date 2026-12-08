"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const dashboard_controller_1 = require("../controllers/dashboard.controller");
const auth_middleware_1 = require("../Authcontext/auth.middleware");
const role_middlewares_1 = require("../Authcontext/role.middlewares");
const router = (0, express_1.Router)();
// Management dashboard is admin-only.
router.use(auth_middleware_1.authMiddleware, (0, role_middlewares_1.authorize)("admin"));
router.get("/summary", dashboard_controller_1.getDashboardSummary);
exports.default = router;
//# sourceMappingURL=dashboard.routes.js.map