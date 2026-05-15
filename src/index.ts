import "dotenv/config";
import app from "./app.js";
import logger from "./utils/logger.js";

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
    logger.info(`🚀 E-Commerce API running on http://localhost:${PORT}`);
    logger.info(`📖 Swagger docs at http://localhost:${PORT}/api-docs`);
    logger.info(`📊 Prometheus metrics at http://localhost:${PORT}/metrics`);
});
