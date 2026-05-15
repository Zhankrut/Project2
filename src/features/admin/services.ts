import { dbOne, dbQuery, withTransaction, toNumber } from "../../db/pg.js";

import logger from "../../utils/logger.js";
import type { ServiceResult } from "../../types/index.js";

type UserAdminRow = {
    userId: number;
    username: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    profileImage: string | null;
    role: "USER" | "SELLER" | "ADMIN";
    isVerified: boolean;
    createdAt: Date;
    orderCount: number;
    reviewCount: number;
};

type OrderListRow = {
    orderId: number;
    userId: number;
    status: string;
    total: number;
    createdAt: Date;
    username: string;
    email: string;
};

type OrderItemRow = {
    orderId: number;
    orderItemId: number;
    productId: number;
    quantity: number;
    price: number;
    productName: string;
};

type PaymentListRow = {
    paymentId: number;
    orderId: number;
    paymentMethod: string | null;
    amount: number;
    status: string;
    createdAt: Date;
    userId: number;
    username: string;
    email: string;
};

type OrderStatusRow = {
    orderId: number;
    userId: number;
    status: string;
};

type SalesStatusRow = {
    status: string;
    count: number;
};

type TopProductRow = {
    productId: number;
    totalSold: number;
    name: string;
    price: number;
};

export async function getAllUsers(): Promise<ServiceResult> {

    const users = await dbQuery<UserAdminRow>(
        `SELECT u.user_id AS "userId",
            u.username,
            u.email,
            u.first_name AS "firstName",
            u.last_name AS "lastName",
            u.profile_image AS "profileImage",
            u.role,
            u.is_verified AS "isVerified",
            u.created_at AS "createdAt",
            COUNT(DISTINCT o.order_id)::int AS "orderCount",
            COUNT(DISTINCT r.review_id)::int AS "reviewCount"
     FROM users u
     LEFT JOIN orders o ON o.user_id = u.user_id
     LEFT JOIN reviews r ON r.user_id = u.user_id
     GROUP BY u.user_id
     ORDER BY u.created_at DESC`
    );

    const normalized = users.map((user) => ({
        userId: user.userId,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        profileImage: user.profileImage,
        role: user.role,
        isVerified: user.isVerified,
        createdAt: user.createdAt,
        _count: {
            orders: user.orderCount,
            reviews: user.reviewCount,
        },
    }));

    return { success: true, status: 200, data: normalized };
}

export async function getAllOrders(): Promise<ServiceResult> {

    const orders = await dbQuery<OrderListRow>(
        `SELECT o.order_id AS "orderId",
            o.user_id AS "userId",
            o.status,
            o.total::float8 AS "total",
            o.created_at AS "createdAt",
            u.username,
            u.email
     FROM orders o
     JOIN users u ON u.user_id = o.user_id
     ORDER BY o.created_at DESC`
    );
    const items = await dbQuery<OrderItemRow>(
        `SELECT oi.order_id AS "orderId",
            oi.order_item_id AS "orderItemId",
            oi.product_id AS "productId",
            oi.quantity,
            oi.price::float8 AS "price",
            p.name AS "productName"
     FROM order_items oi
     JOIN products p ON p.product_id = oi.product_id`
    );
    const payments = await dbQuery<PaymentListRow>(
        `SELECT p.payment_id AS "paymentId",
            p.order_id AS "orderId",
            p.payment_method AS "paymentMethod",
            p.amount::float8 AS "amount",
            p.status,
            p.created_at AS "createdAt",
            o.user_id AS "userId",
            u.username,
            u.email
     FROM payments p
     JOIN orders o ON o.order_id = p.order_id
     JOIN users u ON u.user_id = o.user_id`
    );

    const normalized = orders.map((order) => ({
        orderId: order.orderId,
        userId: order.userId,
        status: order.status,
        total: toNumber(order.total),
        createdAt: order.createdAt,
        user: {
            username: order.username,
            email: order.email,
        },
        items: items
            .filter((item) => item.orderId === order.orderId)
            .map((item) => ({
                orderItemId: item.orderItemId,
                orderId: item.orderId,
                productId: item.productId,
                quantity: item.quantity,
                price: toNumber(item.price),
                product: { name: item.productName },
            })),
        payments: payments
            .filter((payment) => payment.orderId === order.orderId)
            .map((payment) => ({
                paymentId: payment.paymentId,
                orderId: payment.orderId,
                paymentMethod: payment.paymentMethod,
                amount: toNumber(payment.amount),
                status: payment.status,
                createdAt: payment.createdAt,
            })),
    }));

    return { success: true, status: 200, data: normalized };
}

export async function updateOrderStatus(orderId: number, status: string): Promise<ServiceResult> {
    const validStatuses = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"];
    if (!validStatuses.includes(status)) {
        return { success: false, status: 400, error: `Invalid status. Must be one of: ${validStatuses.join(", ")}` };
    }

    const order = await dbOne<OrderStatusRow>(
        `SELECT order_id AS "orderId", user_id AS "userId", status
     FROM orders
     WHERE order_id = $1`,
        [orderId]
    );
    if (!order) return { success: false, status: 404, error: "Order not found" };

    if (order.status === "delivered" && status !== "delivered") {
        return { success: false, status: 400, error: "Cannot change status of a delivered order" };
    }

    if (status === "cancelled" && order.status !== "cancelled") {
        const items = await dbQuery<{ productId: number; quantity: number }>(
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
            await dbQuery(`UPDATE orders SET status = $2 WHERE order_id = $1`, [orderId, status], client);
        });
    } else {
        await dbQuery(`UPDATE orders SET status = $2 WHERE order_id = $1`, [orderId, status]);
    }


    logger.info("Order status updated by admin", { orderId, newStatus: status });
    return { success: true, status: 200, message: `Order status updated to ${status}` };
}

export async function getAllPayments(): Promise<ServiceResult> {

    const payments = await dbQuery<PaymentListRow>(
        `SELECT p.payment_id AS "paymentId",
            p.order_id AS "orderId",
            p.payment_method AS "paymentMethod",
            p.amount::float8 AS "amount",
            p.status,
            p.created_at AS "createdAt",
            o.user_id AS "userId",
            u.username,
            u.email
     FROM payments p
     JOIN orders o ON o.order_id = p.order_id
     JOIN users u ON u.user_id = o.user_id
     ORDER BY p.created_at DESC`
    );

    const normalized = payments.map((payment) => ({
        paymentId: payment.paymentId,
        orderId: payment.orderId,
        paymentMethod: payment.paymentMethod,
        amount: toNumber(payment.amount),
        status: payment.status,
        createdAt: payment.createdAt,
        order: {
            orderId: payment.orderId,
            user: {
                username: payment.username,
                email: payment.email,
            },
        },
    }));

    return { success: true, status: 200, data: normalized };
}

export async function getSalesReport(): Promise<ServiceResult> {

    const [totals, ordersByStatus, topProducts] = await Promise.all([
        dbOne<{ totalOrders: number; totalRevenue: number }>(
            `SELECT COUNT(*)::int AS "totalOrders",
              COALESCE(SUM(total), 0)::float8 AS "totalRevenue"
       FROM orders`
        ),
        dbQuery<SalesStatusRow>(
            `SELECT status, COUNT(*)::int AS "count"
       FROM orders
       GROUP BY status`
        ),
        dbQuery<TopProductRow>(
            `SELECT oi.product_id AS "productId",
              SUM(oi.quantity)::int AS "totalSold",
              p.name,
              p.price::float8 AS "price"
       FROM order_items oi
       JOIN products p ON p.product_id = oi.product_id
       GROUP BY oi.product_id, p.name, p.price
       ORDER BY SUM(oi.quantity) DESC
       LIMIT 10`
        ),
    ]);

    const report = {
        totalOrders: totals?.totalOrders || 0,
        totalRevenue: totals?.totalRevenue || 0,
        ordersByStatus: ordersByStatus.map((row) => ({ status: row.status, count: row.count })),
        topSellingProducts: topProducts.map((row) => ({
            productId: row.productId,
            name: row.name,
            price: toNumber(row.price),
            totalSold: row.totalSold,
        })),
    };
    return { success: true, status: 200, data: report };
}
