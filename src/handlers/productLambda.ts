/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PRODUCT SERVICE LAMBDA - Handles products, categories, and reviews
 * ═══════════════════════════════════════════════════════════════════════════
 */

import express, { Application, Request, Response, NextFunction } from 'express';
import serverless from 'serverless-http';
import logger from '../utils/logger.js';

// Import feature routes
import productRoutes from '../features/products/routes.js';

// Create Express app for this Lambda
const app: Application = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/product/health', (req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'product-lambda' });
});

// Mount routes (API Gateway uses /products; composer invokes with /product)
app.use('/products', productRoutes);

// Error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
    logger.error('Product Lambda error', { error: err.message, stack: err.stack });
    res.status(500).json({
        error: err.message,
        source: 'product-lambda',
    });
});

// Convert to Lambda handler
export const handler = serverless(app, {
    binary: [
        'multipart/form-data',
        'image/jpeg',
        'image/png',
        'image/jpg'
    ]
});

export default handler;
