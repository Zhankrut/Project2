import { PrismaClient, Prisma } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import logger from "../utils/logger.js";

const globalForPrisma = globalThis as unknown as {
    __prisma?: PrismaClient;
};

/**
 * Initialize Prisma Client with optional Accelerate
 * - If PRISMA_ACCELERATE_URL is set → use Accelerate
 * - Otherwise → fallback to DATABASE_URL (Neon pooled connection recommended)
 */

const useAccelerate = !!process.env.PRISMA_ACCELERATE_URL;

const connectionString = useAccelerate
    ? process.env.PRISMA_ACCELERATE_URL
    : process.env.DATABASE_URL;

if (!connectionString) {
    throw new Error(
        "Missing DATABASE_URL or PRISMA_ACCELERATE_URL environment variable"
    );
}

const adapter = new PrismaPg({ connectionString });

// ✅ Explicitly type config to avoid TS issues
const config: Prisma.PrismaClientOptions = {
    adapter,
};

if (process.env.NODE_ENV !== "production") {
    config.log = ["query", "warn", "error"];
}

const prisma =
    globalForPrisma.__prisma ??
    new PrismaClient(config);

// Cache only in non-production (avoids dev hot-reload issues)
if (process.env.NODE_ENV !== "production") {
    globalForPrisma.__prisma = prisma;
}

// Optional logging
if (useAccelerate) {
    logger.info("✓ Prisma Accelerate enabled", {
        accelerateUrl:
            process.env.PRISMA_ACCELERATE_URL?.substring(0, 50) + "...",
    });
}

export default prisma;