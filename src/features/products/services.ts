import { dbOne, dbQuery, toNumber } from "../../db/pg.js";

import { uploadToS3, deleteFromS3, generateS3Key } from "../../utils/s3.js";
import logger from "../../utils/logger.js";
import type { ServiceResult, CreateProductInput, UpdateProductInput } from "../../types/index.js";

type ProductRow = {
    productId: number;
    name: string;
    description: string | null;
    price: number;
    stockQuantity: number;
    image: string | null;
    categoryId: number | null;
    createdAt: Date;
    categoryName: string | null;
    categoryImage: string | null;
};

type ProductOnlyRow = {
    productId: number;
    name: string;
    description: string | null;
    price: number;
    stockQuantity: number;
    image: string | null;
    categoryId: number | null;
    createdAt: Date;
};

type ReviewRow = {
    reviewId: number;
    userId: number;
    productId: number;
    rating: number;
    comment: string | null;
    createdAt: Date;
};

export async function createProduct(
    input: CreateProductInput,
    imageBuffer?: Buffer,
    fileName?: string
): Promise<ServiceResult> {
    const { name, description, price, stock_quantity, categoryId } = input;
    if (!name || price == null || stock_quantity == null) {
        return { success: false, status: 400, error: "name, price, stock_quantity are required" };
    }

    let imageUrl: string | undefined;

    if (imageBuffer && fileName) {
        const s3Key = generateS3Key("products", fileName);
        const uploadResult = await uploadToS3(s3Key, imageBuffer, "image/jpeg");

        if (!uploadResult.success) {
            return { success: false, status: 500, error: "Failed to upload product image" };
        }
        imageUrl = uploadResult.url;
    }

    const product = await dbOne<ProductOnlyRow>(
        `INSERT INTO products (name, description, price, stock_quantity, category_id, image)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING product_id AS "productId",
               name,
               description,
               price::float8 AS "price",
               stock_quantity AS "stockQuantity",
               image,
               category_id AS "categoryId",
               created_at AS "createdAt"`,
        [name, description || null, price, stock_quantity, categoryId || null, imageUrl || null]
    );


    logger.info("Product created", { productId: product?.productId, hasImage: !!imageUrl });
    return { success: true, status: 200, message: "Product created", data: product };
}

export async function getAllProducts(): Promise<ServiceResult> {

    const products = await getProductsBaseQuery(`ORDER BY p.created_at DESC`);

    return { success: true, status: 200, data: products };
}

export async function getProductById(id: number): Promise<ServiceResult> {

    const product = await dbOne<ProductRow>(
        `${BASE_PRODUCT_SELECT}
     WHERE p.product_id = $1`,
        [id]
    );
    if (!product) return { success: false, status: 404, error: "Product not found" };

    const reviews = await dbQuery<ReviewRow>(
        `SELECT review_id AS "reviewId",
            user_id AS "userId",
            product_id AS "productId",
            rating,
            comment,
            created_at AS "createdAt"
     FROM reviews
     WHERE product_id = $1
     ORDER BY created_at DESC`,
        [id]
    );

    const result = normalizeProduct(product, reviews);
    return { success: true, status: 200, data: result };
}

export async function searchProducts(query: string): Promise<ServiceResult> {

    const products = await getProductsBaseQuery(
        `WHERE p.name ILIKE $1 OR p.description ILIKE $1`,
        [`%${query}%`]
    );

    return { success: true, status: 200, data: products };
}

export async function getProductsByPriceRange(min: number, max: number): Promise<ServiceResult> {

    const products = await getProductsBaseQuery(
        `WHERE p.price BETWEEN $1 AND $2
     ORDER BY p.price ASC`,
        [min, max]
    );

    return { success: true, status: 200, data: products };
}

export async function getProductsByCategory(categoryId: number): Promise<ServiceResult> {

    const products = await getProductsBaseQuery(`WHERE p.category_id = $1`, [categoryId]);
    return { success: true, status: 200, data: products };
}

export async function updateProduct(
    id: number,
    input: UpdateProductInput,
    imageBuffer?: Buffer,
    fileName?: string
): Promise<ServiceResult> {
    const { name, description, price, stock_quantity, categoryId } = input;

    let imageUrl: string | undefined;

    if (imageBuffer && fileName) {
        const s3Key = generateS3Key("products", fileName);
        const uploadResult = await uploadToS3(s3Key, imageBuffer, "image/jpeg");

        if (!uploadResult.success) {
            return { success: false, status: 500, error: "Failed to upload product image" };
        }
        imageUrl = uploadResult.url;

        const currentProduct = await dbOne<ProductOnlyRow>(
            `SELECT product_id AS "productId",
              name,
              description,
              price::float8 AS "price",
              stock_quantity AS "stockQuantity",
              image,
              category_id AS "categoryId",
              created_at AS "createdAt"
       FROM products
       WHERE product_id = $1`,
            [id]
        );
        if (currentProduct?.image) {
            await deleteFromS3(currentProduct.image.split("/").slice(-3).join("/"));
        }
    }

    const updates: string[] = [];
    const values: unknown[] = [id];
    let index = 2;

    if (name !== undefined) {
        updates.push(`name = $${index++}`);
        values.push(name);
    }
    if (description !== undefined) {
        updates.push(`description = $${index++}`);
        values.push(description);
    }
    if (price != null) {
        updates.push(`price = $${index++}`);
        values.push(price);
    }
    if (stock_quantity != null) {
        updates.push(`stock_quantity = $${index++}`);
        values.push(stock_quantity);
    }
    if (categoryId != null) {
        updates.push(`category_id = $${index++}`);
        values.push(categoryId);
    }
    if (imageUrl) {
        updates.push(`image = $${index++}`);
        values.push(imageUrl);
    }

    if (updates.length === 0) {
        return { success: false, status: 400, error: "No fields provided for update" };
    }

    const updated = await dbOne<ProductOnlyRow>(
        `UPDATE products
     SET ${updates.join(", ")}
     WHERE product_id = $1
     RETURNING product_id AS "productId",
               name,
               description,
               price::float8 AS "price",
               stock_quantity AS "stockQuantity",
               image,
               category_id AS "categoryId",
               created_at AS "createdAt"`,
        values
    );
    if (!updated) return { success: false, status: 404, error: "Product not found" };


    logger.info("Product updated", { productId: id, hasNewImage: !!imageUrl });
    return { success: true, status: 200, message: "Product updated", data: updated };
}

export async function deleteProduct(id: number): Promise<ServiceResult> {
    const product = await dbOne<ProductOnlyRow>(
        `SELECT product_id AS "productId",
            name,
            description,
            price::float8 AS "price",
            stock_quantity AS "stockQuantity",
            image,
            category_id AS "categoryId",
            created_at AS "createdAt"
     FROM products
     WHERE product_id = $1`,
        [id]
    );

    if (!product) return { success: false, status: 404, error: "Product not found" };

    if (product.image) {
        await deleteFromS3(product.image.split("/").slice(-3).join("/"));
    }

    await dbQuery(`DELETE FROM products WHERE product_id = $1`, [id]);

    logger.info("Product deleted", { productId: id });
    return { success: true, status: 200, message: "Product deleted" };
}

const BASE_PRODUCT_SELECT = `
  SELECT p.product_id AS "productId",
         p.name,
         p.description,
         p.price::float8 AS "price",
         p.stock_quantity AS "stockQuantity",
         p.image,
         p.category_id AS "categoryId",
         p.created_at AS "createdAt",
         c.name AS "categoryName",
         c.image AS "categoryImage"
  FROM products p
  LEFT JOIN categories c ON c.category_id = p.category_id
`;

async function getProductsBaseQuery(suffix = "", params: unknown[] = []) {
    const rows = await dbQuery<ProductRow>(`${BASE_PRODUCT_SELECT} ${suffix}`, params);
    return rows.map((row) => normalizeProduct(row));
}

function normalizeProduct(product: ProductRow, reviews: ReviewRow[] = []) {
    return {
        productId: product.productId,
        name: product.name,
        description: product.description,
        price: toNumber(product.price),
        stockQuantity: product.stockQuantity,
        image: product.image,
        categoryId: product.categoryId,
        createdAt: product.createdAt,
        category: product.categoryId
            ? {
                categoryId: product.categoryId,
                name: product.categoryName,
                image: product.categoryImage,
            }
            : null,
        ...(reviews.length > 0 ? { reviews } : {}),
    };
}
