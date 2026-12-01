import { Router } from "express";
import {
  register,
  login,
  refreshToken,
  logout,
  forgotPasswordOTP,
  resetPassword,
  verifyOtp,
  getSessions,
  showProfile
} from "../controllers/auth.controller";

import { authMiddleware } from "../middlewares/auth.middleware";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.post("/refresh-token", refreshToken);
router.post("/logout", authMiddleware, logout);
router.post("/forgot-password", forgotPasswordOTP);
router.post("/verify-otp", verifyOtp);
router.post("/reset-password", resetPassword);
router.get("/profile", authMiddleware, showProfile);
router.get("/sessions", authMiddleware, getSessions);

export default router;
