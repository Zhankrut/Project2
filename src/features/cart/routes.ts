import { Router } from "express";
import type { Response } from "express";
import { authMiddleware } from "../../middleware/auth.js";
import type { AuthRequest } from "../../types/index.js";
import * as cartService from "./services.js";

const router = Router();

/** @swagger
 * /cart/add:
 *   post:
 *     tags: [Cart]
 *     summary: Add item to cart
 *     security: [{ BearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [product_id, quantity]
 *             properties:
 *               product_id: { type: integer }
 *               quantity: { type: integer }
 *     responses:
 *       200: { description: Added }
 */
router.post("/add", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await cartService.addToCart(req.user!.userId, req.body);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to add item to cart" });
    }
});

/** @swagger
 * /cart:
 *   get:
 *     tags: [Cart]
 *     summary: Get cart (cached)
 *     security: [{ BearerAuth: [] }]
 *     responses:
 *       200: { description: Cart items }
 */
router.get("/", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await cartService.getCart(req.user!.userId);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch cart" });
    }
});

/** @swagger
 * /cart/update/{cart_item_id}:
 *   put:
 *     tags: [Cart]
 *     summary: Update cart item quantity
 *     security: [{ BearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: cart_item_id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               quantity: { type: integer }
 *     responses:
 *       200: { description: Updated }
 */
router.put("/update/:cart_item_id", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await cartService.updateCartItem(req.user!.userId, parseInt(req.params.cart_item_id as string), req.body.quantity);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to update cart item" });
    }
});

/** @swagger
 * /cart/remove/{cart_item_id}:
 *   delete:
 *     tags: [Cart]
 *     summary: Remove item from cart
 *     security: [{ BearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: cart_item_id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Removed }
 */
router.delete("/remove/:cart_item_id", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await cartService.removeCartItem(req.user!.userId, parseInt(req.params.cart_item_id as string));
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to remove cart item" });
    }
});

/** @swagger
 * /cart/clear:
 *   delete:
 *     tags: [Cart]
 *     summary: Clear entire cart
 *     security: [{ BearerAuth: [] }]
 *     responses:
 *       200: { description: Cleared }
 */
router.delete("/clear", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await cartService.clearCart(req.user!.userId);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to clear cart" });
    }
});

export default router;
