import { dbOne, dbQuery } from "../../db/pg.js";

import logger from "../../utils/logger.js";
import type { ServiceResult, CreateReviewInput, UpdateReviewInput } from "../../types/index.js";

type ReviewRow = {
    reviewId: number;
    userId: number;
    productId: number;
    rating: number;
    comment: string | null;
    createdAt: Date;
};

type ProductExistsRow = { productId: number };

type ReviewWithUserRow = ReviewRow & {
    username: string;
    firstName: string | null;
    lastName: string | null;
};

export async function createReview(userId: number, input: CreateReviewInput): Promise<ServiceResult> {
    const { product_id, rating, comment } = input;
    if (rating < 1 || rating > 5) return { success: false, status: 400, error: "Rating must be 1–5" };

    const product = await dbOne<ProductExistsRow>(
        `SELECT product_id AS "productId"
     FROM products
     WHERE product_id = $1`,
        [product_id]
    );
    if (!product) return { success: false, status: 404, error: "Product not found" };

    const existing = await dbOne<ReviewRow>(
        `SELECT review_id AS "reviewId",
            user_id AS "userId",
            product_id AS "productId",
            rating,
            comment,
            created_at AS "createdAt"
     FROM reviews
     WHERE user_id = $1 AND product_id = $2`,
        [userId, product_id]
    );
    if (existing) return { success: false, status: 400, error: "You have already reviewed this product" };

    const review = await dbOne<ReviewRow>(
        `INSERT INTO reviews (user_id, product_id, rating, comment)
     VALUES ($1, $2, $3, $4)
     RETURNING review_id AS "reviewId",
               user_id AS "userId",
               product_id AS "productId",
               rating,
               comment,
               created_at AS "createdAt"`,
        [userId, product_id, rating, comment || null]
    );


    logger.info("Review created", { reviewId: review?.reviewId, productId: product_id });
    return { success: true, status: 200, message: "Review created", data: review };
}

export async function getProductReviews(productId: number): Promise<ServiceResult> {

    const reviews = await dbQuery<ReviewWithUserRow>(
        `SELECT r.review_id AS "reviewId",
            r.user_id AS "userId",
            r.product_id AS "productId",
            r.rating,
            r.comment,
            r.created_at AS "createdAt",
            u.username,
            u.first_name AS "firstName",
            u.last_name AS "lastName"
     FROM reviews r
     JOIN users u ON u.user_id = r.user_id
     WHERE r.product_id = $1
     ORDER BY r.created_at DESC`,
        [productId]
    );

    const normalizedReviews = reviews.map((review) => ({
        reviewId: review.reviewId,
        userId: review.userId,
        productId: review.productId,
        rating: review.rating,
        comment: review.comment,
        createdAt: review.createdAt,
        user: {
            username: review.username,
            firstName: review.firstName,
            lastName: review.lastName,
        },
    }));

    const avgRating =
        normalizedReviews.length > 0
            ? (normalizedReviews.reduce((sum, review) => sum + review.rating, 0) / normalizedReviews.length).toFixed(1)
            : null;
    const result = { reviews: normalizedReviews, averageRating: avgRating, totalReviews: normalizedReviews.length };
    return { success: true, status: 200, data: result };
}

export async function updateReview(userId: number, reviewId: number, input: UpdateReviewInput): Promise<ServiceResult> {
    const review = await dbOne<ReviewRow>(
        `SELECT review_id AS "reviewId",
            user_id AS "userId",
            product_id AS "productId",
            rating,
            comment,
            created_at AS "createdAt"
     FROM reviews
     WHERE review_id = $1`,
        [reviewId]
    );
    if (!review) return { success: false, status: 404, error: "Review not found" };
    if (review.userId !== userId) return { success: false, status: 403, error: "Not your review" };

    const updated = await dbOne<ReviewRow>(
        `UPDATE reviews
     SET rating = COALESCE($2, rating),
         comment = $3
     WHERE review_id = $1
     RETURNING review_id AS "reviewId",
               user_id AS "userId",
               product_id AS "productId",
               rating,
               comment,
               created_at AS "createdAt"`,
        [reviewId, input.rating ?? null, input.comment ?? review.comment]
    );


    return { success: true, status: 200, message: "Review updated", data: updated };
}

export async function deleteReview(userId: number, reviewId: number): Promise<ServiceResult> {
    const review = await dbOne<ReviewRow>(
        `SELECT review_id AS "reviewId",
            user_id AS "userId",
            product_id AS "productId",
            rating,
            comment,
            created_at AS "createdAt"
     FROM reviews
     WHERE review_id = $1`,
        [reviewId]
    );
    if (!review) return { success: false, status: 404, error: "Review not found" };
    if (review.userId !== userId) return { success: false, status: 403, error: "Not your review" };

    await dbQuery(`DELETE FROM reviews WHERE review_id = $1`, [reviewId]);

    return { success: true, status: 200, message: "Review deleted" };
}
