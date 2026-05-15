import winston from "winston";

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * LOGGER UTILITY
 * ═══════════════════════════════════════════════════════════════════════════
 */

const { combine, timestamp, json, errors, printf, colorize } = winston.format;

/**
 * Custom format for local development to make logs readable in the console.
 */
const localFormat = printf(({ level, message, timestamp: ts, stack, ...meta }) => {
    const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : "";
    // Display the stack trace if it exists (for errors), otherwise the message
    const logOutput = stack || message;
    return `${ts} [${level}]: ${logOutput}${metaStr}`;
});

/**
 * Winston Logger Configuration
 */
const logger = winston.createLogger({
    // Level is controlled by env variable (e.g., debug, info, warn, error)
    level: process.env.LOG_LEVEL || "info",

    // Attaches service name to every log entry for easier filtering in CloudWatch
    defaultMeta: {
        service: "ecommerce-api",
        env: process.env.NODE_ENV || "dev"
    },

    format: combine(
        // Critical: Ensures Error objects are serialized with their stack trace
        errors({ stack: true }),
        timestamp({ format: "YYYY-MM-DD HH:mm:ss.SSS" }),
        // Structured JSON is best for production (CloudWatch Insights queryable)
        json()
    ),

    transports: [
        new winston.transports.Console({
            /**
             * Switch format based on environment.
             * Local: Pretty, colorized strings.
             * Production/Lambda: Clean, structured JSON.
             */
            format: (process.env.NODE_ENV === "production" || !!process.env.AWS_LAMBDA_FUNCTION_NAME)
                ? combine(timestamp(), json())
                : combine(
                    colorize(),
                    timestamp({ format: "HH:mm:ss" }),
                    localFormat
                ),
        }),
    ],
});

// Avoid crashing the process on logger errors
logger.on("error", (error) => {
    console.error("Logger Error:", error);
});

export default logger;