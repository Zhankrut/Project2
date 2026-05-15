import { Router } from "express";
import type { Response } from "express";
import { authMiddleware } from "../../middleware/auth.js";
import { requireRole } from "../../middleware/roleGuard.js";
import upload from "../../middleware/upload.js";
import type { AuthRequest } from "../../types/index.js";
import * as productService from "./services.js";

const router = Router();

/** @swagger
 * /products:
 *   post:
 *     tags: [Product]
 *     summary: Create product with optional image upload
 *     security: [{ BearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [name, price, stock_quantity]
 *             properties:
 *               name: { type: string }
 *               description: { type: string }
 *               price: { type: number }
 *               stock_quantity: { type: integer }
 *               categoryId: { type: integer }
 *               image: { type: string, format: binary }
 *     responses:
 *       200: { description: Created }
 */
router.post("/", authMiddleware, requireRole("SELLER", "ADMIN"), upload.single("image"), async (req: AuthRequest, res: Response) => {
    try {
        const imageBuffer = req.file?.buffer;
        const fileName = req.file?.originalname;
        const result = await productService.createProduct(req.body, imageBuffer, fileName);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to create product" });
    }
});

/** @swagger
 * /products:
 *   get:
 *     tags: [Product]
 *     summary: Get all products (cached)
 *     responses:
 *       200: { description: Product list }
 */
router.get("/", async (_req, res: Response) => {
    try {
        const result = await productService.getAllProducts();
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch products" });
    }
});

/** @swagger
 * /products/search:
 *   get:
 *     tags: [Product]
 *     summary: Search products by name/description
 *     parameters:
 *       - in: query
 *         name: query
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Search results }
 */
router.get("/search", async (req, res: Response) => {
    try {
        const result = await productService.searchProducts(String(req.query.query || ""));
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to search products" });
    }
});

/** @swagger
 * /products/price-range:
 *   get:
 *     tags: [Product]
 *     summary: Filter by price range
 *     parameters:
 *       - in: query
 *         name: min
 *         schema: { type: number }
 *       - in: query
 *         name: max
 *         schema: { type: number }
 *     responses:
 *       200: { description: Filtered products }
 */
router.get("/price-range", async (req, res: Response) => {
    try {
        const min = parseFloat(String(req.query.min)) || 0;
        const max = parseFloat(String(req.query.max)) || Number.MAX_SAFE_INTEGER;
        const result = await productService.getProductsByPriceRange(min, max);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch products" });
    }
});

/** @swagger
 * /products/category/{category_id}:
 *   get:
 *     tags: [Product]
 *     summary: Products by category
 *     parameters:
 *       - in: path
 *         name: category_id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Products }
 */
router.get("/category/:category_id", async (req, res: Response) => {
    try {
        const result = await productService.getProductsByCategory(parseInt(req.params.category_id as string));
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch products" });
    }
});

/** @swagger
 * /products/{product_id}:
 *   get:
 *     tags: [Product]
 *     summary: Get product by ID (cached)
 *     parameters:
 *       - in: path
 *         name: product_id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Product }
 *       404: { description: Not found }
 */
router.get("/:product_id", async (req, res: Response) => {
    try {
        const result = await productService.getProductById(parseInt(req.params.product_id as string));
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to fetch product" });
    }
});

/** @swagger
 * /products/{product_id}:
 *   put:
 *     tags: [Product]
 *     summary: Update product with optional image upload
 *     security: [{ BearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: product_id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string }
 *               description: { type: string }
 *               price: { type: number }
 *               stock_quantity: { type: integer }
 *               categoryId: { type: integer }
 *               image: { type: string, format: binary }
 *     responses:
 *       200: { description: Updated }
 */
router.put("/:product_id", authMiddleware, requireRole("SELLER", "ADMIN"), upload.single("image"), async (req: AuthRequest, res: Response) => {
    try {
        const imageBuffer = req.file?.buffer;
        const fileName = req.file?.originalname;
        const result = await productService.updateProduct(parseInt(req.params.product_id as string), req.body, imageBuffer, fileName);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to update product" });
    }
});

/** @swagger
 * /products/{product_id}:
 *   delete:
 *     tags: [Product]
 *     summary: Delete product
 *     security: [{ BearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: product_id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Deleted }
 */
router.delete("/:product_id", authMiddleware, requireRole("SELLER", "ADMIN"), async (req: AuthRequest, res: Response) => {
    try {
        const result = await productService.deleteProduct(parseInt(req.params.product_id as string));
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "Failed to delete product" });
    }
});

export default router;
