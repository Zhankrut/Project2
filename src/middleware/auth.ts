import type { Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import type { AuthRequest, JwtPayload } from "../types/index.js";

const JWT_SECRET = process.env.JWT_SECRET || "super-secret-jwt-key-change-this";

export const authMiddleware = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            res.status(401).json({ error: "Missing or invalid authorization header" });
            return;
        }

        const token = authHeader.split(" ")[1];
        if (!token) {
            res.status(401).json({ error: "Missing token" });
            return;
        }

        const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;

        req.user = decoded;
        req.token = token;
        next();
    } catch (error) {
        res.status(401).json({ error: "Invalid or expired token" });
    }
};
