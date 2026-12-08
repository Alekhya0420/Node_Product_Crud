import { Request, Response, NextFunction } from "express";
import { authenticateAccessToken } from "./auth.service";

export interface AuthRequest extends Request {
  user?: {
    id: string;
    role: "admin" | "user";
  };
}

export const authMiddleware = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Authorization token missing" });
  }
  try {
    req.user = await authenticateAccessToken(authHeader.slice(7));
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired access token" });
  }
};
