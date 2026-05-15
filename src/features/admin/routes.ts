import { Router } from "express";
import type { NextFunction, Response } from "express";
import { authMiddleware } from "../../middleware/auth.js";
import { requireRole } from "../../middleware/roleGuard.js";
import type { AuthRequest } from "../../types/index.js";
import * as adminService from "./services.js";

const router = Router();

/** @swagger
 * /admin/users:
 *   get:
 *     tags: [Admin]
 *     summary: Get all users (ADMIN only)
 *     security: [{ BearerAuth: [] }]
 *     responses:
 *       200: { description: Users }
 *       403: { description: Admin access required }
 */
router.get("/users", authMiddleware, requireRole("ADMIN"), async (_req: AuthRequest, res: Response) => {
    try {
        const result = await adminService.getAllUsers();
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch users" });
    }
});

/** @swagger
 * /admin/orders:
 *   get:
 *     tags: [Admin]
 *     summary: Get all orders (ADMIN only)
 *     security: [{ BearerAuth: [] }]
 *     responses:
 *       200: { description: Orders }
 *       403: { description: Admin access required }
 */
router.get("/orders", authMiddleware, requireRole("ADMIN"), async (_req: AuthRequest, res: Response) => {
    try {
        const result = await adminService.getAllOrders();
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch orders" });
    }
});

/** @swagger
 * /admin/orders/{order_id}/status:
 *   put:
 *     tags: [Admin]
 *     summary: Update order status (ADMIN only)
 *     security: [{ BearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: order_id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status: { type: string, enum: [pending, confirmed, processing, shipped, delivered, cancelled] }
 *     responses:
 *       200: { description: Order status updated }
 *       404: { description: Order not found }
 *       403: { description: Admin access required }
 */
router.put("/orders/:order_id/status", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res: Response) => {
    try {
        const result = await adminService.updateOrderStatus(
            parseInt(req.params.order_id as string),
            req.body.status
        );
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to update order status" });
    }
});

/** @swagger
 * /admin/payments:
 *   get:
 *     tags: [Admin]
 *     summary: Get all payments (ADMIN only)
 *     security: [{ BearerAuth: [] }]
 *     responses:
 *       200: { description: Payments }
 *       403: { description: Admin access required }
 */
router.get("/payments", authMiddleware, requireRole("ADMIN"), async (_req: AuthRequest, res: Response) => {
    try {
        const result = await adminService.getAllPayments();
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch payments" });
    }
});

/** @swagger
 * /admin/reports/sales:
 *   get:
 *     tags: [Admin]
 *     summary: Sales report (ADMIN only)
 *     security: [{ BearerAuth: [] }]
 *     responses:
 *       200: { description: Sales report }
 *       403: { description: Admin access required }
 */
router.get("/reports/sales", authMiddleware, requireRole("ADMIN"), async (_req: AuthRequest, res: Response) => {
    try {
        const result = await adminService.getSalesReport();
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch sales report" });
    }
});

export default router;
