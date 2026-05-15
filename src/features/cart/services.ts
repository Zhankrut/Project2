import { dbOne, dbQuery, toNumber } from "../../db/pg.js";

import logger from "../../utils/logger.js";
import type { ServiceResult, AddToCartInput } from "../../types/index.js";

type ProductStockRow = {
    productId: number;
    stockQuantity: number;
};

type CartRow = {
    cartItemId: number;
    userId: number;
    productId: number;
    quantity: number;
};

type CartItemJoinRow = {
    cartItemId: number;
    userId: number;
    productId: number;
    quantity: number;
    productName: string;
    productDescription: string | null;
    productPrice: number;
    productStockQuantity: number;
    productImage: string | null;
    productCreatedAt: Date;
    categoryId: number | null;
    categoryName: string | null;
    categoryImage: string | null;
};

export async function addToCart(userId: number, input: AddToCartInput): Promise<ServiceResult> {
    const { product_id, quantity } = input;
    const product = await dbOne<ProductStockRow>(
        `SELECT product_id AS "productId", stock_quantity AS "stockQuantity"
     FROM products
     WHERE product_id = $1`,
        [product_id]
    );
    if (!product) return { success: false, status: 404, error: "Product not found" };
    if (product.stockQuantity < quantity) {
        return { success: false, status: 400, error: `Only ${product.stockQuantity} items in stock` };
    }

    const existing = await dbOne<CartRow>(
        `SELECT cart_item_id AS "cartItemId",
            user_id AS "userId",
            product_id AS "productId",
            quantity
     FROM cart_items
     WHERE user_id = $1 AND product_id = $2`,
        [userId, product_id]
    );

    const cartItem = existing
        ? await dbOne<CartRow>(
            `UPDATE cart_items
         SET quantity = $2
         WHERE cart_item_id = $1
         RETURNING cart_item_id AS "cartItemId",
                   user_id AS "userId",
                   product_id AS "productId",
                   quantity`,
            [existing.cartItemId, existing.quantity + quantity]
        )
        : await dbOne<CartRow>(
            `INSERT INTO cart_items (user_id, product_id, quantity)
         VALUES ($1, $2, $3)
         RETURNING cart_item_id AS "cartItemId",
                   user_id AS "userId",
                   product_id AS "productId",
                   quantity`,
            [userId, product_id, quantity]
        );


    logger.info("Item added to cart", { userId, productId: product_id });
    return { success: true, status: 200, message: "Item added to cart", data: cartItem };
}

export async function getCart(userId: number): Promise<ServiceResult> {

    const items = await dbQuery<CartItemJoinRow>(
        `SELECT ci.cart_item_id AS "cartItemId",
            ci.user_id AS "userId",
            ci.product_id AS "productId",
            ci.quantity,
            p.name AS "productName",
            p.description AS "productDescription",
            p.price::float8 AS "productPrice",
            p.stock_quantity AS "productStockQuantity",
            p.image AS "productImage",
            p.created_at AS "productCreatedAt",
            c.category_id AS "categoryId",
            c.name AS "categoryName",
            c.image AS "categoryImage"
     FROM cart_items ci
     JOIN products p ON p.product_id = ci.product_id
     LEFT JOIN categories c ON c.category_id = p.category_id
     WHERE ci.user_id = $1
     ORDER BY ci.cart_item_id ASC`,
        [userId]
    );

    const normalizedItems = items.map((item) => ({
        cartItemId: item.cartItemId,
        userId: item.userId,
        productId: item.productId,
        quantity: item.quantity,
        product: {
            productId: item.productId,
            name: item.productName,
            description: item.productDescription,
            price: item.productPrice,
            stockQuantity: item.productStockQuantity,
            image: item.productImage,
            createdAt: item.productCreatedAt,
            categoryId: item.categoryId,
            category: item.categoryId
                ? {
                    categoryId: item.categoryId,
                    name: item.categoryName,
                    image: item.categoryImage,
                }
                : null,
        },
    }));

    const total = normalizedItems.reduce((sum, item) => sum + toNumber(item.product.price) * item.quantity, 0);
    const result = { items: normalizedItems, total: total.toFixed(2), count: normalizedItems.length };
    return { success: true, status: 200, data: result };
}

export async function updateCartItem(userId: number, cartItemId: number, quantity: number): Promise<ServiceResult> {
    const item = await dbOne<CartRow>(
        `SELECT cart_item_id AS "cartItemId",
            user_id AS "userId",
            product_id AS "productId",
            quantity
     FROM cart_items
     WHERE cart_item_id = $1`,
        [cartItemId]
    );
    if (!item) return { success: false, status: 404, error: "Cart item not found" };
    if (item.userId !== userId) return { success: false, status: 403, error: "Not your cart item" };

    const updated = await dbOne<CartRow>(
        `UPDATE cart_items
     SET quantity = $2
     WHERE cart_item_id = $1
     RETURNING cart_item_id AS "cartItemId",
               user_id AS "userId",
               product_id AS "productId",
               quantity`,
        [cartItemId, quantity]
    );


    return { success: true, status: 200, message: "Cart item updated", data: updated };
}

export async function removeCartItem(userId: number, cartItemId: number): Promise<ServiceResult> {
    const item = await dbOne<CartRow>(
        `SELECT cart_item_id AS "cartItemId",
            user_id AS "userId",
            product_id AS "productId",
            quantity
     FROM cart_items
     WHERE cart_item_id = $1`,
        [cartItemId]
    );
    if (!item) return { success: false, status: 404, error: "Cart item not found" };
    if (item.userId !== userId) return { success: false, status: 403, error: "Not your cart item" };

    await dbQuery(`DELETE FROM cart_items WHERE cart_item_id = $1`, [cartItemId]);

    return { success: true, status: 200, message: "Item removed from cart" };
}

export async function clearCart(userId: number): Promise<ServiceResult> {
    await dbQuery(`DELETE FROM cart_items WHERE user_id = $1`, [userId]);

    return { success: true, status: 200, message: "Cart cleared" };
}
