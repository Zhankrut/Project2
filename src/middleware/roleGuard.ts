import type { Response, NextFunction } from "express";
import type { AuthRequest } from "../types/index.js";

/**
 * Middleware that restricts access to users with specific roles.
 * Must be used AFTER authMiddleware (which populates req.user).
 *
 * Usage: router.post("/", authMiddleware, requireRole("SELLER", "ADMIN"), handler)
 */
export function requireRole(...allowedRoles: Array<"USER" | "SELLER" | "ADMIN">) {
    return (req: AuthRequest, res: Response, next: NextFunction): void => {
        if (!req.user) {
            res.status(401).json({ error: "Authentication required" });
            return;
        }

        if (!req.user.role || !allowedRoles.includes(req.user.role)) {
            res.status(403).json({
                error: "Forbidden: insufficient permissions",
                requiredRoles: allowedRoles,
                yourRole: req.user.role || "unknown",
            });
            return;
        }

        next();
    };
}
