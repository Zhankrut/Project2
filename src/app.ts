import express from "express";
import cors from "cors";
import swaggerJsdoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";

// Middleware
import { rateLimit } from "./middleware/rateLimit.js";

// Utils
import { swaggerOptions } from "./utils/swagger.js";
import logger from "./utils/logger.js";

// Feature routes
import userRoutes from "./features/user/routes.js";
import categoryRoutes from "./features/categories/routes.js";
import productRoutes from "./features/products/routes.js";
import cartRoutes from "./features/cart/routes.js";
import orderRoutes from "./features/orders/routes.js";
import paymentRoutes from "./features/payment/routes.js";
import reviewRoutes from "./features/reviews/routes.js";
import inventoryRoutes from "./features/inventory/routes.js";
import adminRoutes from "./features/admin/routes.js";

const app = express();

// ─── Global Middleware ───
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(rateLimit(60, 60));

// ─── Swagger UI ───
const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use(
    "/api-docs",
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
        customCss: ".swagger-ui .topbar { display: none }",
        customSiteTitle: "E-Commerce API Docs",
    })
);
app.get("/api-docs.json", (_req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.send(swaggerSpec);
});


// ─── Health Check ───
app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok", timestamp: new Date().toISOString(), uptime: process.uptime() });
});

// ─── API Routes ───
app.use("/user", userRoutes);
app.use("/categories", categoryRoutes);
app.use("/products", productRoutes);
app.use("/cart", cartRoutes);
app.use("/orders", orderRoutes);
app.use("/payments", paymentRoutes);
app.use("/reviews", reviewRoutes);
app.use("/inventory", inventoryRoutes);
app.use("/admin", adminRoutes);

// ─── 404 ───
app.use((_req, res) => {
    res.status(404).json({ error: "Route not found" });
});

// ─── Error Handler ───
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error("Unhandled error", { error: err.message, stack: err.stack });
    res.status(500).json({ error: "Internal server error" });
});

export default app;
