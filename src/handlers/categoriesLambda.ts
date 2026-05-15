/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CATEGORIES SERVICE LAMBDA - Handles product categories
 * ═══════════════════════════════════════════════════════════════════════════
 */

import express, { Application, Request, Response, NextFunction } from 'express';
import serverless from 'serverless-http';
import logger from '../utils/logger.js';

// Import feature routes
import categoryRoutes from '../features/categories/routes.js';

// Create Express app for this Lambda
const app: Application = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/categories/health', (req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'categories-lambda' });
});

// Mount routes
app.use('/categories', categoryRoutes);

// Error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
    logger.error('Categories Lambda error', { error: err.message, stack: err.stack });
    res.status(500).json({
        error: err.message,
        source: 'categories-lambda',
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
