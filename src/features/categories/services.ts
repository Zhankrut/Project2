import { dbOne, dbQuery } from "../../db/pg.js";

import { uploadToS3, deleteFromS3, generateS3Key } from "../../utils/s3.js";
import logger from "../../utils/logger.js";
import type { ServiceResult } from "../../types/index.js";

type CategoryRow = {
    categoryId: number;
    name: string;
    image: string | null;
};

export async function createCategory(
    name: string,
    imageBuffer?: Buffer,
    fileName?: string
): Promise<ServiceResult> {
    if (!name) return { success: false, status: 400, error: "categoryName is required" };

    let imageUrl: string | undefined;

    if (imageBuffer && fileName) {
        const s3Key = generateS3Key("categories", fileName);
        const uploadResult = await uploadToS3(s3Key, imageBuffer, "image/jpeg");

        if (!uploadResult.success) {
            return { success: false, status: 500, error: "Failed to upload category image" };
        }
        imageUrl = uploadResult.url;
    }

    const category = await dbOne<CategoryRow>(
        `INSERT INTO categories (name, image)
     VALUES ($1, $2)
     RETURNING category_id AS "categoryId", name, image`,
        [name, imageUrl || null]
    );



    logger.info("Category created", { categoryId: category?.categoryId, hasImage: !!imageUrl });
    return { success: true, status: 200, message: "Category created", data: category };
}

export async function getAllCategories(): Promise<ServiceResult> {

    const categories = await dbQuery<CategoryRow>(
        `SELECT category_id AS "categoryId", name, image
     FROM categories
     ORDER BY name ASC`
    );
    return { success: true, status: 200, data: categories };
}

export async function getCategoryById(id: number): Promise<ServiceResult> {

    const category = await dbOne<CategoryRow>(
        `SELECT category_id AS "categoryId", name, image
     FROM categories
     WHERE category_id = $1`,
        [id]
    );
    if (!category) return { success: false, status: 404, error: "Category not found" };

    return { success: true, status: 200, data: category };
}

export async function updateCategory(
    id: number,
    name: string,
    imageBuffer?: Buffer,
    fileName?: string
): Promise<ServiceResult> {
    let imageUrl: string | undefined;

    if (imageBuffer && fileName) {
        const s3Key = generateS3Key("categories", fileName);
        const uploadResult = await uploadToS3(s3Key, imageBuffer, "image/jpeg");

        if (!uploadResult.success) {
            return { success: false, status: 500, error: "Failed to upload category image" };
        }
        imageUrl = uploadResult.url;

        const currentCategory = await dbOne<CategoryRow>(
            `SELECT category_id AS "categoryId", name, image
       FROM categories
       WHERE category_id = $1`,
            [id]
        );
        if (currentCategory?.image) {
            await deleteFromS3(currentCategory.image.split("/").slice(-3).join("/"));
        }
    }

    const updated = await dbOne<CategoryRow>(
        `UPDATE categories
     SET name = $2,
         image = COALESCE($3, image)
     WHERE category_id = $1
     RETURNING category_id AS "categoryId", name, image`,
        [id, name, imageUrl ?? null]
    );

    if (!updated) return { success: false, status: 404, error: "Category not found" };


    logger.info("Category updated", { categoryId: id, hasNewImage: !!imageUrl });
    return { success: true, status: 200, message: "Category updated", data: updated };
}

export async function deleteCategory(id: number): Promise<ServiceResult> {
    const category = await dbOne<CategoryRow>(
        `SELECT category_id AS "categoryId", name, image
     FROM categories
     WHERE category_id = $1`,
        [id]
    );

    if (!category) return { success: false, status: 404, error: "Category not found" };

    if (category.image) {
        await deleteFromS3(category.image.split("/").slice(-3).join("/"));
    }

    await dbQuery(`DELETE FROM categories WHERE category_id = $1`, [id]);

    logger.info("Category deleted", { categoryId: id });
    return { success: true, status: 200, message: "Category deleted" };
}
