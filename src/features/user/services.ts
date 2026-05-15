import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { dbOne, dbQuery, withTransaction } from "../../db/pg.js";
import { generateOtp, sendOtpEmail } from "../../utils/email.js";
import { uploadToS3, deleteFromS3, generateS3Key } from "../../utils/s3.js";
import logger from "../../utils/logger.js";
import type {
    ServiceResult,
    RegisterInput,
    LoginInput,
    VerifyOtpInput,
    ChangePasswordInput,
    ResetPasswordInput,
    UpdateProfileInput,
} from "../../types/index.js";

type UserRow = {
    userId: number;
    username: string;
    passwordHash: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    profileImage: string | null;
    isVerified: boolean;
    role: "USER" | "SELLER" | "ADMIN";
    createdAt: Date;
};

type OtpRow = {
    otpId: number;
    userId: number;
    code: string;
    type: "REGISTER" | "RESET_PASSWORD" | "LOGIN_VERIFY";
    expiresAt: Date;
    verified: boolean;
    createdAt: Date;
};

const JWT_SECRET = process.env.JWT_SECRET || "super-secret-jwt-key-change-this";
const OTP_EXPIRY_MIN = 10;
const MAX_OTP_ATTEMPTS = 5;

export async function registerUser(input: RegisterInput): Promise<ServiceResult> {
    const { username, email, password, firstname, lastname } = input;

    if (!username || !email || !password) {
        return { success: false, status: 400, error: "username, email and password are required" };
    }

    const existing = await dbOne<UserRow>(
        `SELECT user_id AS "userId",
            username,
            password_hash AS "passwordHash",
            email,
            first_name AS "firstName",
            last_name AS "lastName",
            profile_image AS "profileImage",
            is_verified AS "isVerified",
            role,
            created_at AS "createdAt"
     FROM users
     WHERE username = $1 OR email = $2
     LIMIT 1`,
        [username, email]
    );
    if (existing) {
        return { success: false, status: 403, error: "User with this username or email already exists" };
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const otpCode = generateOtp();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MIN * 60 * 1000);

    const user = await withTransaction(async (client) => {
        const createdUser = await dbOne<UserRow>(
            `INSERT INTO users (username, password_hash, email, first_name, last_name, is_verified)
       VALUES ($1, $2, $3, $4, $5, false)
       RETURNING user_id AS "userId",
                 username,
                 password_hash AS "passwordHash",
                 email,
                 first_name AS "firstName",
                 last_name AS "lastName",
                 profile_image AS "profileImage",
                 is_verified AS "isVerified",
                 role,
                 created_at AS "createdAt"`,
            [username, passwordHash, email, firstname || null, lastname || null],
            client
        );

        if (!createdUser) {
            throw new Error("Failed to create user");
        }

        await dbQuery(
            `UPDATE otps
       SET verified = true
       WHERE user_id = $1 AND type = 'REGISTER' AND verified = false`,
            [createdUser.userId],
            client
        );

        await dbQuery(
            `INSERT INTO otps (user_id, code, type, expires_at, verified)
       VALUES ($1, $2, 'REGISTER', $3, false)`,
            [createdUser.userId, otpCode, expiresAt],
            client
        );

        return createdUser;
    });

    const response = await sendOtpEmail(email, otpCode, "register");
    if (!response) {
        throw new Error("failed to send the otp.");
    }

    logger.info("User registered – OTP sent", { userId: user.userId, email });

    return {
        success: true,
        status: 200,
        message: "Registration successful. Please verify your email with the OTP sent.",
        data: { userId: user.userId, email },
    };
}

export async function verifyOtp(input: VerifyOtpInput): Promise<ServiceResult> {
    const { email, code, type } = input;

    const user = await findUserByEmail(email);
    if (!user) return { success: false, status: 404, error: "User not found" };

    const otpRecord = await dbOne<OtpRow>(
        `SELECT otp_id AS "otpId",
              user_id AS "userId",
              code,
              type,
              expires_at AS "expiresAt",
              verified,
              created_at AS "createdAt"
       FROM otps
       WHERE user_id = $1
         AND type = $2
         AND verified = false
         AND expires_at > NOW()
       ORDER BY created_at DESC
       LIMIT 1`,
        [user.userId, type]
    );

    if (!otpRecord || otpRecord.code !== code) {
        return { success: false, status: 400, error: "Invalid or expired OTP" };
    }

    await dbQuery(
        `UPDATE otps
     SET verified = true
     WHERE user_id = $1 AND type = $2 AND verified = false`,
        [user.userId, type]
    );

    if (type === "REGISTER") {
        await dbQuery(`UPDATE users SET is_verified = true WHERE user_id = $1`, [user.userId]);
    }

    logger.info("OTP verified", { userId: user.userId, type });

    return {
        success: true,
        status: 200,
        message: type === "REGISTER"
            ? "Email verified successfully. You can now login."
            : "OTP verified successfully.",
    };
}

export async function resendOtp(email: string, type: "REGISTER" | "RESET_PASSWORD"): Promise<ServiceResult> {
    const user = await findUserByEmail(email);
    if (!user) return { success: false, status: 404, error: "User not found" };

    const otpCode = generateOtp();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MIN * 60 * 1000);

    await withTransaction(async (client) => {
        await dbQuery(
            `UPDATE otps
       SET verified = true
       WHERE user_id = $1 AND type = $2 AND verified = false`,
            [user.userId, type],
            client
        );
        await dbQuery(
            `INSERT INTO otps (user_id, code, type, expires_at, verified)
       VALUES ($1, $2, $3, $4, false)`,
            [user.userId, otpCode, type, expiresAt],
            client
        );
    });

    const emailType = type === "REGISTER" ? "register" : "reset-password";
    await sendOtpEmail(email, otpCode, emailType);

    return { success: true, status: 200, message: "OTP resent to your email" };
}

export async function loginUser(input: LoginInput): Promise<ServiceResult> {
    const { username, email, password } = input;

    if (!password || (!username && !email)) {
        return { success: false, status: 400, error: "Provide (username or email) and password" };
    }

    const user = username ? await findUserByUsername(username) : await findUserByEmail(email!);
    if (!user) return { success: false, status: 404, error: "User not found" };

    if (!user.isVerified) {
        return { success: false, status: 403, error: "Email not verified. Please verify with OTP first." };
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return { success: false, status: 401, error: "Invalid credentials" };

    if (bcrypt.getRounds(user.passwordHash) > 10) {
        bcrypt.hash(password, 10)
            .then(newHash => dbQuery(
                'UPDATE users SET password_hash = $1 WHERE user_id = $2',
                [newHash, user.userId]
            ))
            .catch(err => logger.error("Rehash failed", { err }));
    }

    const token = jwt.sign(
        { userId: user.userId, username: user.username, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: "24h" }
    );

    logger.info("User logged in", { userId: user.userId, role: user.role });

    return {
        success: true,
        status: 200,
        message: "Login successful",
        data: {
            token,
            user: {
                userId: user.userId,
                username: user.username,
                email: user.email,
                firstName: user.firstName,
                lastName: user.lastName,
                role: user.role,
                profileImage: user.profileImage,
            },
        },
    };
}

export async function logoutUser(token: string, userId: number): Promise<ServiceResult> {
    logger.info("User logged out", { userId });
    return { success: true, status: 200, message: "Logged out successfully" };
}

export async function forgotPassword(email: string): Promise<ServiceResult> {
    const user = await findUserByEmail(email);
    if (!user) return { success: false, status: 404, error: "User not found" };

    const otpCode = generateOtp();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MIN * 60 * 1000);

    await withTransaction(async (client) => {
        await dbQuery(
            `UPDATE otps
       SET verified = true
       WHERE user_id = $1 AND type = 'RESET_PASSWORD' AND verified = false`,
            [user.userId],
            client
        );
        await dbQuery(
            `INSERT INTO otps (user_id, code, type, expires_at, verified)
       VALUES ($1, $2, 'RESET_PASSWORD', $3, false)`,
            [user.userId, otpCode, expiresAt],
            client
        );
    });


    await sendOtpEmail(email, otpCode, "reset-password");

    return { success: true, status: 200, message: "Password reset OTP sent to your email" };
}

export async function resetPassword(input: ResetPasswordInput): Promise<ServiceResult> {
    const { email, code, newPassword } = input;

    const user = await findUserByEmail(email);
    if (!user) return { success: false, status: 404, error: "User not found" };

    const otpRecord = await dbOne<OtpRow>(
        `SELECT otp_id AS "otpId",
            user_id AS "userId",
            code,
            type,
            expires_at AS "expiresAt",
            verified,
            created_at AS "createdAt"
     FROM otps
     WHERE user_id = $1
       AND type = 'RESET_PASSWORD'
       AND code = $2
       AND verified = true
       AND expires_at > NOW()
     ORDER BY created_at DESC
     LIMIT 1`,
        [user.userId, code]
    );

    if (!otpRecord) {
        return { success: false, status: 400, error: "Please verify OTP first" };
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    await dbQuery(`UPDATE users SET password_hash = $2 WHERE user_id = $1`, [user.userId, newHash]);


    await dbQuery(`DELETE FROM otps WHERE user_id = $1 AND type = 'RESET_PASSWORD'`, [user.userId]);

    logger.info("Password reset", { userId: user.userId });
    return { success: true, status: 200, message: "Password reset successfully. Please login." };
}

export async function changePassword(input: ChangePasswordInput, token: string): Promise<ServiceResult> {
    const { email, password, newPassword } = input;

    const user = await findUserByEmail(email);
    if (!user) return { success: false, status: 404, error: "User not found" };

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return { success: false, status: 403, error: "Current password is incorrect" };

    const newHash = await bcrypt.hash(newPassword, 12);
    await dbQuery(`UPDATE users SET password_hash = $2 WHERE user_id = $1`, [user.userId, newHash]);



    logger.info("Password changed", { userId: user.userId });
    return { success: true, status: 200, message: "Password changed. Please login again." };
}

export async function getProfile(userId: number): Promise<ServiceResult> {

    const user = await dbOne<Omit<UserRow, "passwordHash">>(
        `SELECT user_id AS "userId",
            username,
            email,
            first_name AS "firstName",
            last_name AS "lastName",
            profile_image AS "profileImage",
            is_verified AS "isVerified",
            role,
            created_at AS "createdAt"
     FROM users
     WHERE user_id = $1`,
        [userId]
    );

    if (!user) return { success: false, status: 404, error: "User not found" };

    return { success: true, status: 200, data: user };
}

export async function updateProfile(
    userId: number,
    input: UpdateProfileInput,
    profileImageBuffer?: Buffer,
    fileName?: string
): Promise<ServiceResult> {
    const { username, firstname, lastname } = input;

    if (username) {
        const dup = await dbOne<UserRow>(
            `SELECT user_id AS "userId",
              username,
              password_hash AS "passwordHash",
              email,
              first_name AS "firstName",
              last_name AS "lastName",
              profile_image AS "profileImage",
              is_verified AS "isVerified",
              role,
              created_at AS "createdAt"
       FROM users
       WHERE username = $1`,
            [username]
        );
        if (dup && dup.userId !== userId) {
            return { success: false, status: 403, error: "Username already taken" };
        }
    }

    let profileImageUrl: string | undefined;

    if (profileImageBuffer && fileName) {
        const s3Key = generateS3Key("user-profiles", fileName, userId);
        const uploadResult = await uploadToS3(s3Key, profileImageBuffer, "image/jpeg");

        if (!uploadResult.success) {
            return { success: false, status: 500, error: "Failed to upload profile image" };
        }

        profileImageUrl = uploadResult.url;

        const currentUser = await dbOne<UserRow>(
            `SELECT user_id AS "userId",
              username,
              password_hash AS "passwordHash",
              email,
              first_name AS "firstName",
              last_name AS "lastName",
              profile_image AS "profileImage",
              is_verified AS "isVerified",
              role,
              created_at AS "createdAt"
       FROM users
       WHERE user_id = $1`,
            [userId]
        );
        if (currentUser?.profileImage) {
            await deleteFromS3(currentUser.profileImage.split("/").slice(-3).join("/"));
        }
    }

    const updates: string[] = [];
    const values: unknown[] = [userId];
    let index = 2;

    if (username !== undefined) {
        updates.push(`username = $${index++}`);
        values.push(username);
    }
    if (firstname !== undefined) {
        updates.push(`first_name = $${index++}`);
        values.push(firstname);
    }
    if (lastname !== undefined) {
        updates.push(`last_name = $${index++}`);
        values.push(lastname);
    }
    if (profileImageUrl) {
        updates.push(`profile_image = $${index++}`);
        values.push(profileImageUrl);
    }

    if (updates.length === 0) {
        return { success: false, status: 400, error: "No fields provided for update" };
    }

    const updated = await dbOne<Omit<UserRow, "passwordHash" | "isVerified" | "createdAt">>(
        `UPDATE users
     SET ${updates.join(", ")}
     WHERE user_id = $1
     RETURNING user_id AS "userId",
               username,
               email,
               first_name AS "firstName",
               last_name AS "lastName",
               profile_image AS "profileImage",
               role`,
        values
    );


    return { success: true, status: 200, message: "Profile updated", data: updated };
}

export async function updateUserRole(
    adminUserId: number,
    targetUserId: number,
    newRole: "USER" | "SELLER" | "ADMIN"
): Promise<ServiceResult> {
    if (adminUserId === targetUserId) {
        return { success: false, status: 400, error: "Cannot change your own role" };
    }

    const validRoles = ["USER", "SELLER", "ADMIN"];
    if (!validRoles.includes(newRole)) {
        return { success: false, status: 400, error: "Invalid role. Must be USER, SELLER, or ADMIN" };
    }

    const targetUser = await dbOne<UserRow>(
        `SELECT user_id AS "userId",
            username,
            password_hash AS "passwordHash",
            email,
            first_name AS "firstName",
            last_name AS "lastName",
            profile_image AS "profileImage",
            is_verified AS "isVerified",
            role,
            created_at AS "createdAt"
     FROM users
     WHERE user_id = $1`,
        [targetUserId]
    );
    if (!targetUser) return { success: false, status: 404, error: "User not found" };

    const updated = await dbOne<{ userId: number; username: string; email: string; role: "USER" | "SELLER" | "ADMIN" }>(
        `UPDATE users
     SET role = $2
     WHERE user_id = $1
     RETURNING user_id AS "userId", username, email, role`,
        [targetUserId, newRole]
    );


    logger.info("User role updated", { adminUserId, targetUserId, newRole });
    return { success: true, status: 200, message: `User role updated to ${newRole}`, data: updated };
}

export async function deleteAccount(
    userId: number,
    email: string,
    password: string,
    token: string
): Promise<ServiceResult> {
    const user = await findUserByEmail(email);
    if (!user) return { success: false, status: 404, error: "User not found" };
    if (user.userId !== userId) {
        return { success: false, status: 403, error: "Cannot delete another user's account" };
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return { success: false, status: 403, error: "Invalid password" };

    await dbQuery(`DELETE FROM users WHERE user_id = $1`, [user.userId]);


    logger.info("Account deleted", { userId });
    return { success: true, status: 200, message: "Account deleted successfully" };
}

async function findUserByEmail(email: string): Promise<UserRow | null> {
    return dbOne<UserRow>(
        `SELECT user_id AS "userId",
            username,
            password_hash AS "passwordHash",
            email,
            first_name AS "firstName",
            last_name AS "lastName",
            profile_image AS "profileImage",
            is_verified AS "isVerified",
            role,
            created_at AS "createdAt"
     FROM users
     WHERE email = $1`,
        [email]
    );
}

async function findUserByUsername(username: string): Promise<UserRow | null> {
    return dbOne<UserRow>(
        `SELECT user_id AS "userId",
            username,
            password_hash AS "passwordHash",
            email,
            first_name AS "firstName",
            last_name AS "lastName",
            profile_image AS "profileImage",
            is_verified AS "isVerified",
            role,
            created_at AS "createdAt"
     FROM users
     WHERE username = $1`,
        [username]
    );
}
