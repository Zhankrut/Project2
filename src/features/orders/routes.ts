import { Router } from "express";
import type { Response } from "express";
import { authMiddleware } from "../../middleware/auth.js";
import type { AuthRequest } from "../../types/index.js";
import * as orderService from "./services.js";

const router = Router();

/** @swagger
 * /orders/create:
 *   post:
 *     tags: [Order]
 *     summary: Create order from cart (distributed lock + transaction)
 *     security: [{ BearerAuth: [] }]
 *     responses:
 *       200: { description: Order created }
 *       400: { description: Cart empty or insufficient stock }
 */
router.post("/create", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await orderService.createOrder(req.user!.userId);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to create order" });
    }
});

/** @swagger
 * /orders:
 *   get:
 *     tags: [Order]
 *     summary: Get all orders for current user (cached)
 *     security: [{ BearerAuth: [] }]
 *     responses:
 *       200: { description: Orders }
 */
router.get("/", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await orderService.getUserOrders(req.user!.userId);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch orders" });
    }
});

/** @swagger
 * /orders/{order_id}:
 *   get:
 *     tags: [Order]
 *     summary: Get order by ID
 *     security: [{ BearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: order_id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Order details }
 */
router.get("/:order_id", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await orderService.getOrderById(req.user!.userId, parseInt(req.params.order_id as string));
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch order" });
    }
});

/** @swagger
 * /orders/{order_id}/cancel:
 *   put:
 *     tags: [Order]
 *     summary: Cancel order and restore stock
 *     security: [{ BearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: order_id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Cancelled }
 */
router.put("/:order_id/cancel", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await orderService.cancelOrder(req.user!.userId, parseInt(req.params.order_id as string));
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to cancel order" });
    }
});

export default router;
