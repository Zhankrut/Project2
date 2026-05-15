import { Router } from "express";
import type { Response } from "express";
import { authMiddleware } from "../../middleware/auth.js";
import type { AuthRequest } from "../../types/index.js";
import * as reviewService from "./services.js";

const router = Router();

/** @swagger
 * /reviews:
 *   post:
 *     tags: [Review]
 *     summary: Create review
 *     security: [{ BearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [product_id, rating]
 *             properties:
 *               product_id: { type: integer }
 *               rating: { type: integer, minimum: 1, maximum: 5 }
 *               comment: { type: string }
 *     responses:
 *       200: { description: Created }
 */
router.post("/", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await reviewService.createReview(req.user!.userId, req.body);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to create review" });
    }
});

/** @swagger
 * /reviews/product/{product_id}:
 *   get:
 *     tags: [Review]
 *     summary: Get reviews for product (cached)
 *     parameters:
 *       - in: path
 *         name: product_id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Reviews with avg rating }
 */
router.get("/product/:product_id", async (req, res) => {
    try {
        const result = await reviewService.getProductReviews(parseInt(req.params.product_id as string));
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch reviews" });
    }
});

/** @swagger
 * /reviews/{review_id}:
 *   put:
 *     tags: [Review]
 *     summary: Update review
 *     security: [{ BearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: review_id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Updated }
 */
router.put("/:review_id", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await reviewService.updateReview(req.user!.userId, parseInt(req.params.review_id as string), req.body);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to update review" });
    }
});

/** @swagger
 * /reviews/{review_id}:
 *   delete:
 *     tags: [Review]
 *     summary: Delete review
 *     security: [{ BearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: review_id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Deleted }
 */
router.delete("/:review_id", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await reviewService.deleteReview(req.user!.userId, parseInt(req.params.review_id as string));
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to delete review" });
    }
});

export default router;
