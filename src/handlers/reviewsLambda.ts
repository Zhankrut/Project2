/**
 * ═══════════════════════════════════════════════════════════════════════════
 * REVIEWS SERVICE LAMBDA - Handles product reviews
 * ═══════════════════════════════════════════════════════════════════════════
 */

import express, { Application, Request, Response, NextFunction } from 'express';
import serverless from 'serverless-http';
import logger from '../utils/logger.js';

// Import feature routes
import reviewRoutes from '../features/reviews/routes.js';

// Create Express app for this Lambda
const app: Application = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/reviews/health', (req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'reviews-lambda' });
});

// Mount routes
app.use('/reviews', reviewRoutes);

// Error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
    logger.error('Reviews Lambda error', { error: err.message, stack: err.stack });
    res.status(500).json({
        error: err.message,
        source: 'reviews-lambda',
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
