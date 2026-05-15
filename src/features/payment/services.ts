import { dbOne, dbQuery, withTransaction, toNumber } from "../../db/pg.js";

import logger from "../../utils/logger.js";
import type { ServiceResult, InitiatePaymentInput } from "../../types/index.js";

type OrderRow = {
    orderId: number;
    userId: number;
    status: string;
    total: number;
    createdAt: Date;
};

type PaymentRow = {
    paymentId: number;
    orderId: number;
    paymentMethod: string | null;
    amount: number;
    status: string;
    createdAt: Date;
};

type PaymentWithOrderRow = PaymentRow & {
    orderUserId: number;
    orderStatus: string;
    orderTotal: number;
    orderCreatedAt: Date;
};

export async function initiatePayment(userId: number, input: InitiatePaymentInput): Promise<ServiceResult> {
    const { order_id, payment_method } = input;
    const order = await dbOne<OrderRow>(
        `SELECT order_id AS "orderId",
            user_id AS "userId",
            status,
            total::float8 AS "total",
            created_at AS "createdAt"
     FROM orders
     WHERE order_id = $1`,
        [order_id]
    );
    if (!order) return { success: false, status: 404, error: "Order not found" };
    if (order.userId !== userId) return { success: false, status: 403, error: "Access denied" };
    if (order.status === "cancelled") return { success: false, status: 400, error: "Order is cancelled" };

    const existing = await dbOne<PaymentRow>(
        `SELECT payment_id AS "paymentId",
            order_id AS "orderId",
            payment_method AS "paymentMethod",
            amount::float8 AS "amount",
            status,
            created_at AS "createdAt"
     FROM payments
     WHERE order_id = $1 AND status = 'completed'
     LIMIT 1`,
        [order_id]
    );
    if (existing) return { success: false, status: 400, error: "Order already paid" };

    const payment = await dbOne<PaymentRow>(
        `INSERT INTO payments (order_id, payment_method, amount, status)
     VALUES ($1, $2, $3, 'pending')
     RETURNING payment_id AS "paymentId",
               order_id AS "orderId",
               payment_method AS "paymentMethod",
               amount::float8 AS "amount",
               status,
               created_at AS "createdAt"`,
        [order_id, payment_method, order.total]
    );


    logger.info("Payment initiated", { paymentId: payment?.paymentId, orderId: order_id });
    return { success: true, status: 200, message: "Payment initiated", data: payment };
}

export async function confirmPayment(userId: number, paymentId: number): Promise<ServiceResult> {
    const payment = await dbOne<PaymentWithOrderRow>(
        `SELECT p.payment_id AS "paymentId",
            p.order_id AS "orderId",
            p.payment_method AS "paymentMethod",
            p.amount::float8 AS "amount",
            p.status,
            p.created_at AS "createdAt",
            o.user_id AS "orderUserId",
            o.status AS "orderStatus",
            o.total::float8 AS "orderTotal",
            o.created_at AS "orderCreatedAt"
     FROM payments p
     JOIN orders o ON o.order_id = p.order_id
     WHERE p.payment_id = $1`,
        [paymentId]
    );
    if (!payment) return { success: false, status: 404, error: "Payment not found" };
    if (payment.orderUserId !== userId) return { success: false, status: 403, error: "Access denied" };
    if (payment.status === "completed") return { success: false, status: 400, error: "Already completed" };

    await withTransaction(async (client) => {
        await dbQuery(`UPDATE payments SET status = 'completed' WHERE payment_id = $1`, [paymentId], client);
        await dbQuery(`UPDATE orders SET status = 'confirmed' WHERE order_id = $1`, [payment.orderId], client);
    });


    logger.info("Payment confirmed", { paymentId, orderId: payment.orderId });
    return { success: true, status: 200, message: "Payment confirmed" };
}

export async function getPaymentById(userId: number, paymentId: number): Promise<ServiceResult> {


    const payment = await dbOne<PaymentWithOrderRow>(
        `SELECT p.payment_id AS "paymentId",
            p.order_id AS "orderId",
            p.payment_method AS "paymentMethod",
            p.amount::float8 AS "amount",
            p.status,
            p.created_at AS "createdAt",
            o.user_id AS "orderUserId",
            o.status AS "orderStatus",
            o.total::float8 AS "orderTotal",
            o.created_at AS "orderCreatedAt"
     FROM payments p
     JOIN orders o ON o.order_id = p.order_id
     WHERE p.payment_id = $1`,
        [paymentId]
    );
    if (!payment) return { success: false, status: 404, error: "Payment not found" };
    if (payment.orderUserId !== userId) return { success: false, status: 403, error: "Access denied" };
    return { success: true, status: 200, data: normalizePayment(payment) };
}

export async function getPaymentByOrder(userId: number, orderId: number): Promise<ServiceResult> {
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

    const payments = await dbQuery<PaymentRow>(
        `SELECT payment_id AS "paymentId",
            order_id AS "orderId",
            payment_method AS "paymentMethod",
            amount::float8 AS "amount",
            status,
            created_at AS "createdAt"
     FROM payments
     WHERE order_id = $1
     ORDER BY created_at DESC`,
        [orderId]
    );

    return { success: true, status: 200, data: payments.map((payment) => ({ ...payment, amount: toNumber(payment.amount) })) };
}

function normalizePayment(payment: PaymentWithOrderRow) {
    return {
        paymentId: payment.paymentId,
        orderId: payment.orderId,
        paymentMethod: payment.paymentMethod,
        amount: toNumber(payment.amount),
        status: payment.status,
        createdAt: payment.createdAt,
        order: {
            orderId: payment.orderId,
            userId: payment.orderUserId,
            status: payment.orderStatus,
            total: toNumber(payment.orderTotal),
            createdAt: payment.orderCreatedAt,
        },
    };
}
