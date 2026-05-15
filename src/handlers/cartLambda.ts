/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CART SERVICE LAMBDA - Handles shopping cart operations
 * ═══════════════════════════════════════════════════════════════════════════
 */

import express, { Application, Request, Response, NextFunction } from 'express';
import serverless from 'serverless-http';
import logger from '../utils/logger.js';

// Import feature routes
import cartRoutes from '../features/cart/routes.js';

// Create Express app for this Lambda
const app: Application = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/cart/health', (req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'cart-lambda' });
});

// Mount routes
app.use('/cart', cartRoutes);

// Error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
    logger.error('Cart Lambda error', { error: err.message, stack: err.stack });
    res.status(500).json({
        error: err.message,
        source: 'cart-lambda',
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
