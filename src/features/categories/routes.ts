import { Router } from "express";
import type { Response } from "express";
import { authMiddleware } from "../../middleware/auth.js";
import { requireRole } from "../../middleware/roleGuard.js";
import upload from "../../middleware/upload.js";
import type { AuthRequest } from "../../types/index.js";
import * as categoryService from "./services.js";

const router = Router();

/**
 * @swagger
 * /categories:
 *   post:
 *     tags: [Category]
 *     summary: Create a new category with optional image
 *     security: [{ BearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [categoryName]
 *             properties:
 *               categoryName: { type: string, example: electronics }
 *               image: { type: string, format: binary }
 *     responses:
 *       200: { description: Category created }
 */
router.post("/", authMiddleware, requireRole("ADMIN"), upload.single("image"), async (req: AuthRequest, res: Response) => {
    try {
        const imageBuffer = req.file?.buffer;
        const fileName = req.file?.originalname;
        const result = await categoryService.createCategory(req.body.categoryName, imageBuffer, fileName);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to create category" });
    }
});

/**
 * @swagger
 * /categories:
 *   get:
 *     tags: [Category]
 *     summary: Get all categories (cached)
 *     responses:
 *       200: { description: List of categories }
 */
router.get("/", async (_req, res) => {
    try {
        const result = await categoryService.getAllCategories();
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch categories" });
    }
});

/**
 * @swagger
 * /categories/{category_id}:
 *   get:
 *     tags: [Category]
 *     summary: Get category by ID (cached)
 *     parameters:
 *       - in: path
 *         name: category_id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Category details }
 *       404: { description: Not found }
 */
router.get("/:category_id", async (req, res: Response) => {
    try {
        const result = await categoryService.getCategoryById(parseInt(req.params.category_id as string));
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch category" });
    }
});

/**
 * @swagger
 * /categories/{category_id}:
 *   put:
 *     tags: [Category]
 *     summary: Update category with optional image
 *     security: [{ BearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: category_id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               categoryName: { type: string }
 *               image: { type: string, format: binary }
 *     responses:
 *       200: { description: Updated }
 */
router.put("/:category_id", authMiddleware, requireRole("ADMIN"), upload.single("image"), async (req: AuthRequest, res: Response) => {
    try {
        const imageBuffer = req.file?.buffer;
        const fileName = req.file?.originalname;
        const result = await categoryService.updateCategory(parseInt(req.params.category_id as string), req.body.categoryName, imageBuffer, fileName);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to update category" });
    }
});

/**
 * @swagger
 * /categories/{category_id}:
 *   delete:
 *     tags: [Category]
 *     summary: Delete category
 *     security: [{ BearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: category_id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Deleted }
 */
router.delete("/:category_id", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res: Response) => {
    try {
        const result = await categoryService.deleteCategory(parseInt(req.params.category_id as string));
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to delete category" });
    }
});

export default router;
