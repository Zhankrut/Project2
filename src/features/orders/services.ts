import { dbOne, dbQuery, withTransaction, toNumber } from "../../db/pg.js";

import logger from "../../utils/logger.js";
import type { ServiceResult } from "../../types/index.js";

type CartItemRow = {
    cartItemId: number;
    userId: number;
    productId: number;
    quantity: number;
    productName: string;
    productPrice: number;
    productStockQuantity: number;
    productDescription: string | null;
    productImage: string | null;
    productCategoryId: number | null;
    productCreatedAt: Date;
};

type OrderRow = {
    orderId: number;
    userId: number;
    status: string;
    total: number;
    createdAt: Date;
};

type OrderItemJoinRow = {
    orderId: number;
    userId: number;
    status: string;
    total: number;
    createdAt: Date;
    orderItemId: number;
    productId: number;
    quantity: number;
    itemPrice: number;
    productName: string;
    productDescription: string | null;
    productPrice: number;
    productStockQuantity: number;
    productImage: string | null;
    productCategoryId: number | null;
    productCreatedAt: Date;
    paymentId: number | null;
    paymentMethod: string | null;
    paymentAmount: number | null;
    paymentStatus: string | null;
    paymentCreatedAt: Date | null;
};

type SimpleOrderItemRow = {
    productId: number;
    quantity: number;
};

export async function createOrder(userId: number): Promise<ServiceResult> {
    try {
        const cartItems = await dbQuery<CartItemRow>(
            `SELECT ci.cart_item_id AS "cartItemId",
              ci.user_id AS "userId",
              ci.product_id AS "productId",
              ci.quantity,
              p.name AS "productName",
              p.price::float8 AS "productPrice",
              p.stock_quantity AS "productStockQuantity",
              p.description AS "productDescription",
              p.image AS "productImage",
              p.category_id AS "productCategoryId",
              p.created_at AS "productCreatedAt"
       FROM cart_items ci
       JOIN products p ON p.product_id = ci.product_id
       WHERE ci.user_id = $1
       ORDER BY ci.cart_item_id ASC`,
            [userId]
        );
        if (cartItems.length === 0) return { success: false, status: 400, error: "Cart is empty" };

        for (const item of cartItems) {
            if (item.productStockQuantity < item.quantity) {
                return {
                    success: false,
                    status: 400,
                    error: `Insufficient stock for "${item.productName}". Available: ${item.productStockQuantity}`,
                };
            }
        }

        const total = cartItems.reduce((sum, item) => sum + toNumber(item.productPrice) * item.quantity, 0);

        const order = await withTransaction(async (client) => {
            const createdOrder = await dbOne<OrderRow>(
                `INSERT INTO orders (user_id, total, status)
         VALUES ($1, $2, 'pending')
         RETURNING order_id AS "orderId",
                   user_id AS "userId",
                   status,
                   total::float8 AS "total",
                   created_at AS "createdAt"`,
                [userId, total],
                client
            );

            if (!createdOrder) {
                throw new Error("Failed to create order");
            }

            for (const item of cartItems) {
                await dbQuery(
                    `INSERT INTO order_items (order_id, product_id, quantity, price)
           VALUES ($1, $2, $3, $4)`,
                    [createdOrder.orderId, item.productId, item.quantity, item.productPrice],
                    client
                );
                await dbQuery(
                    `UPDATE products
           SET stock_quantity = stock_quantity - $2
           WHERE product_id = $1`,
                    [item.productId, item.quantity],
                    client
                );
            }

            await dbQuery(`DELETE FROM cart_items WHERE user_id = $1`, [userId], client);
            return createdOrder;
        });



        logger.info("Order created", { orderId: order.orderId, userId, total });
        return { success: true, status: 200, message: "Order created", data: { ...order, itemCount: cartItems.length } };
    } catch (err) {
        logger.error("Create order error", { error: (err as Error).message });
        return { success: false, status: 500, error: "Internal server error" };
    }
}

export async function getUserOrders(userId: number): Promise<ServiceResult> {


    const rows = await dbQuery<OrderItemJoinRow>(ORDER_DETAILS_QUERY + ` WHERE o.user_id = $1 ORDER BY o.created_at DESC, oi.order_item_id ASC, p.payment_id ASC`, [userId]);
    const orders = hydrateOrders(rows);
    return { success: true, status: 200, data: orders };
}

export async function getOrderById(userId: number, orderId: number): Promise<ServiceResult> {


    const rows = await dbQuery<OrderItemJoinRow>(
        ORDER_DETAILS_QUERY + ` WHERE o.order_id = $1 ORDER BY oi.order_item_id ASC, p.payment_id ASC`,
        [orderId]
    );
    if (rows.length === 0) return { success: false, status: 404, error: "Order not found" };

    const order = hydrateOrders(rows)[0];
    if (order.userId !== userId) return { success: false, status: 403, error: "Access denied" };

    return { success: true, status: 200, data: order };
}

export async function cancelOrder(userId: number, orderId: number): Promise<ServiceResult> {
    const order = await dbOne<OrderRow>(
        `SELECT order_id AS "orderId",
            user_id AS "userId",
            status,
            total::float8 AS "total",
            created_at AS "createdAt"
     FROM orders
     WHERE order_id = $1`,
        [orderId]
    );
    if (!order) return { success: false, status: 404, error: "Order not found" };
    if (order.userId !== userId) return { success: false, status: 403, error: "Access denied" };
    if (order.status === "cancelled") return { success: false, status: 400, error: "Already cancelled" };
    if (order.status === "delivered") return { success: false, status: 403, error: "Cannot cancel delivered order" };

    const items = await dbQuery<SimpleOrderItemRow>(
        `SELECT product_id AS "productId", quantity
     FROM order_items
     WHERE order_id = $1`,
        [orderId]
    );

    await withTransaction(async (client) => {
        for (const item of items) {
            await dbQuery(
                `UPDATE products
         SET stock_quantity = stock_quantity + $2
         WHERE product_id = $1`,
                [item.productId, item.quantity],
                client
            );
        }
        await dbQuery(`UPDATE orders SET status = 'cancelled' WHERE order_id = $1`, [orderId], client);
    });



    logger.info("Order cancelled", { orderId });
    return { success: true, status: 200, message: "Order cancelled, stock restored" };
}

const ORDER_DETAILS_QUERY = `
  SELECT o.order_id AS "orderId",
         o.user_id AS "userId",
         o.status,
         o.total::float8 AS "total",
         o.created_at AS "createdAt",
         oi.order_item_id AS "orderItemId",
         oi.product_id AS "productId",
         oi.quantity,
         oi.price::float8 AS "itemPrice",
         pr.name AS "productName",
         pr.description AS "productDescription",
         pr.price::float8 AS "productPrice",
         pr.stock_quantity AS "productStockQuantity",
         pr.image AS "productImage",
         pr.category_id AS "productCategoryId",
         pr.created_at AS "productCreatedAt",
         p.payment_id AS "paymentId",
         p.payment_method AS "paymentMethod",
         p.amount::float8 AS "paymentAmount",
         p.status AS "paymentStatus",
         p.created_at AS "paymentCreatedAt"
  FROM orders o
  LEFT JOIN order_items oi ON oi.order_id = o.order_id
  LEFT JOIN products pr ON pr.product_id = oi.product_id
  LEFT JOIN payments p ON p.order_id = o.order_id
`;

function hydrateOrders(rows: OrderItemJoinRow[]) {
    const orderMap = new Map<number, any>();

    for (const row of rows) {
        if (!orderMap.has(row.orderId)) {
            orderMap.set(row.orderId, {
                orderId: row.orderId,
                userId: row.userId,
                status: row.status,
                total: toNumber(row.total),
                createdAt: row.createdAt,
                items: [],
                payments: [],
            });
        }

        const order = orderMap.get(row.orderId);

        if (row.orderItemId != null && !order.items.some((item: any) => item.orderItemId === row.orderItemId)) {
            order.items.push({
                orderItemId: row.orderItemId,
                orderId: row.orderId,
                productId: row.productId,
                quantity: row.quantity,
                price: toNumber(row.itemPrice),
                product: {
                    productId: row.productId,
                    name: row.productName,
                    description: row.productDescription,
                    price: toNumber(row.productPrice),
                    stockQuantity: row.productStockQuantity,
                    image: row.productImage,
                    categoryId: row.productCategoryId,
                    createdAt: row.productCreatedAt,
                },
            });
        }

        if (row.paymentId != null && !order.payments.some((payment: any) => payment.paymentId === row.paymentId)) {
            order.payments.push({
                paymentId: row.paymentId,
                orderId: row.orderId,
                paymentMethod: row.paymentMethod,
                amount: toNumber(row.paymentAmount),
                status: row.paymentStatus,
                createdAt: row.paymentCreatedAt,
            });
        }
    }

    return Array.from(orderMap.values());
}
