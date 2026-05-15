import multer from "multer";
import { isValidImageType } from "../utils/s3.js";

// Store files in memory
const storage = multer.memoryStorage();

// File filter to only allow images
const fileFilter = (req: Express.Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    if (isValidImageType(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error(`Invalid file type. Only images are allowed. Received: ${file.mimetype}`));
    }
};

// Create multer instance
const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024, // 5MB
    },
});

export default upload;
