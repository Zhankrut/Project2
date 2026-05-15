import type { Request, Response, NextFunction } from "express";
import type { AuthRequest } from "../types/index.js";

export function rateLimit(maxRequests = 60, windowSec = 60) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        const authReq = req as AuthRequest;
        const identifier = String(authReq.user?.userId || req.ip);

        next();
    };
}
