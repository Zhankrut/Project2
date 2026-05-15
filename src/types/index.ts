import type { Request } from "express";
import "multer";

// ─────────────── Auth ───────────────

export interface JwtPayload {
    userId: number;
    username: string;
    email: string;
    role: "USER" | "SELLER" | "ADMIN";
}

export interface AuthRequest extends Request {
    user?: JwtPayload;
    token?: string;
    file?: Express.Multer.File;
}

// ─────────────── Service Result ───────────────

export interface ServiceResult<T = unknown> {
    success: boolean;
    status: number;
    data?: T;
    error?: string;
    message?: string;
}

// ─────────────── User ───────────────

export interface RegisterInput {
    username: string;
    email: string;
    password: string;
    firstname?: string;
    lastname?: string;
}

export interface LoginInput {
    username?: string;
    email?: string;
    password: string;
}

export interface VerifyOtpInput {
    email: string;
    code: string;
    type: "REGISTER" | "RESET_PASSWORD" | "LOGIN_VERIFY";
}

export interface ChangePasswordInput {
    email: string;
    password: string;
    newPassword: string;
}

export interface ResetPasswordInput {
    email: string;
    code: string;
    newPassword: string;
}

export interface UpdateProfileInput {
    username?: string;
    firstname?: string;
    lastname?: string;
    profileImage?: string; // S3 URL or will be handled in route
}

// ─────────────── Product ───────────────

export interface CreateProductInput {
    name: string;
    description?: string;
    price: number;
    stock_quantity: number;
    categoryId?: number;
}

export interface UpdateProductInput {
    name?: string;
    description?: string;
    price?: number;
    stock_quantity?: number;
    categoryId?: number;
}

// ─────────────── Cart ───────────────

export interface AddToCartInput {
    product_id: number;
    quantity: number;
}

// ─────────────── Order ───────────────

export interface CreateOrderInput {
    userId: number;
}

// ─────────────── Payment ───────────────

export interface InitiatePaymentInput {
    order_id: number;
    payment_method: "credit_card" | "debit_card" | "upi" | "net_banking" | "cod";
}

// ─────────────── Review ───────────────

export interface CreateReviewInput {
    product_id: number;
    rating: number;
    comment?: string;
}

export interface UpdateReviewInput {
    rating?: number;
    comment?: string;
}


