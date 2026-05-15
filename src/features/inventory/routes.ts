import { Router } from "express";
import type { Response } from "express";
import { authMiddleware } from "../../middleware/auth.js";
import { requireRole } from "../../middleware/roleGuard.js";
import type { AuthRequest } from "../../types/index.js";
import * as inventoryService from "./services.js";

const router = Router();

/** @swagger
 * /inventory/{product_id}:
 *   get:
 *     tags: [Inventory]
 *     summary: Get stock level (cached, short TTL)
 *     security: [{ BearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: product_id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Stock info }
 */
router.get("/:product_id", authMiddleware, requireRole("SELLER", "ADMIN"), async (req: AuthRequest, res: Response) => {
    try {
        const result = await inventoryService.getInventory(parseInt(req.params.product_id as string));
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch inventory" });
    }
});

/** @swagger
 * /inventory/update/{product_id}:
 *   put:
 *     tags: [Inventory]
 *     summary: Update stock (distributed lock)
 *     security: [{ BearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: product_id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [stock_quantity]
 *             properties:
 *               stock_quantity: { type: integer }
 *     responses:
 *       200: { description: Updated }
 */
router.put("/update/:product_id", authMiddleware, requireRole("SELLER", "ADMIN"), async (req: AuthRequest, res: Response) => {
    try {
        const result = await inventoryService.updateInventory(parseInt(req.params.product_id as string), req.body.stock_quantity);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to update inventory" });
    }
});

export default router;
