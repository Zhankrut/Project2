/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ADMIN SERVICE LAMBDA - Handles admin and analytics operations
 * ═══════════════════════════════════════════════════════════════════════════
 */

import express, { Application, Request, Response, NextFunction } from 'express';
import serverless from 'serverless-http';
import logger from '../utils/logger.js';

// Import feature routes
import adminRoutes from '../features/admin/routes.js';

// Create Express app for this Lambda
const app: Application = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/admin/health', (req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'admin-lambda' });
});

// Mount routes
app.use('/admin', adminRoutes);

// Error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
    logger.error('Admin Lambda error', { error: err.message, stack: err.stack });
    res.status(500).json({
        error: err.message,
        source: 'admin-lambda',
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
