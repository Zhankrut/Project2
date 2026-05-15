import { Router } from "express";
import type { Response } from "express";
import { authMiddleware } from "../../middleware/auth.js";
import { requireRole } from "../../middleware/roleGuard.js";
import upload from "../../middleware/upload.js";
import type { AuthRequest } from "../../types/index.js";
import * as userService from "./services.js";

const router = Router();

/**
 * @swagger
 * /user/register:
 *   post:
 *     tags: [User]
 *     summary: Register a new user (sends OTP email for verification)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username, email, password]
 *             properties:
 *               username:  { type: string, example: zhankrut }
 *               firstname: { type: string, example: Zhankrut }
 *               lastname:  { type: string, example: Verma }
 *               email:     { type: string, format: email, example: zhankrutverma2802@gmail.com }
 *               password:  { type: string, example: StrongPass123 }
 *     responses:
 *       200: { description: OTP sent to email }
 *       400: { description: Validation error }
 *       403: { description: User already exists }
 */
router.post("/register", async (req, res: Response) => {
    try {
        const result = await userService.registerUser(req.body);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error)
        res.status(500).json({ error: "Failed to register user" });
    }
});

/**
 * @swagger
 * /user/verify-otp:
 *   post:
 *     tags: [User]
 *     summary: Verify OTP (for registration or password reset)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, code, type]
 *             properties:
 *               email: { type: string, format: email }
 *               code:  { type: string, example: "123456" }
 *               type:  { type: string, enum: [REGISTER, RESET_PASSWORD, LOGIN_VERIFY] }
 *     responses:
 *       200: { description: OTP verified }
 *       400: { description: Invalid or expired OTP }
 *       429: { description: Too many attempts }
 */
router.post("/verify-otp", async (req, res: Response) => {
    try {
        const result = await userService.verifyOtp(req.body);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error)
        res.status(500).json({ error: "Failed to verify OTP" });
    }
});

/**
 * @swagger
 * /user/resend-otp:
 *   post:
 *     tags: [User]
 *     summary: Resend OTP email
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, type]
 *             properties:
 *               email: { type: string, format: email }
 *               type:  { type: string, enum: [REGISTER, RESET_PASSWORD] }
 *     responses:
 *       200: { description: OTP resent }
 *       429: { description: Too many resend attempts }
 */
router.post("/resend-otp", async (req, res: Response) => {
    try {
        const result = await userService.resendOtp(req.body.email, req.body.type);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error)
        res.status(500).json({ error: "Failed to resend OTP" });
    }
});

/**
 * @swagger
 * /user/login:
 *   post:
 *     tags: [User]
 *     summary: Login (only for verified users, returns JWT with role)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [password]
 *             properties:
 *               username: { type: string }
 *               email:    { type: string, format: email }
 *               password: { type: string }
 *     responses:
 *       200: { description: Login successful with JWT token including role }
 *       401: { description: Invalid credentials }
 *       403: { description: Email not verified }
 *       404: { description: User not found }
 */
router.post("/login", async (req, res: Response) => {
    try {
        const result = await userService.loginUser(req.body);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error)
        res.status(500).json({ error: "Failed to login" });
    }
});

/**
 * @swagger
 * /user/logout:
 *   post:
 *     tags: [User]
 *     summary: Logout (invalidates session)
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200: { description: Logged out }
 */
router.post("/logout", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await userService.logoutUser(req.token!, req.user!.userId);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error)
        res.status(500).json({ error: "Failed to logout" });
    }
});

/**
 * @swagger
 * /user/forgot-password:
 *   post:
 *     tags: [User]
 *     summary: Request password reset OTP
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       200: { description: OTP sent for password reset }
 *       404: { description: User not found }
 */
router.post("/forgot-password", async (req, res: Response) => {
    try {
        const result = await userService.forgotPassword(req.body.email);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error)
        res.status(500).json({ error: "Failed to send OTP" });
    }
});

/**
 * @swagger
 * /user/reset-password:
 *   post:
 *     tags: [User]
 *     summary: Reset password using verified OTP
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, code, newPassword]
 *             properties:
 *               email:       { type: string, format: email }
 *               code:        { type: string }
 *               newPassword: { type: string }
 *     responses:
 *       200: { description: Password reset }
 *       400: { description: OTP not verified }
 */
router.post("/reset-password", async (req, res: Response) => {
    try {
        const result = await userService.resetPassword(req.body);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error)
        res.status(500).json({ error: "Failed to reset password" });
    }
});

/**
 * @swagger
 * /user/change-password:
 *   post:
 *     tags: [User]
 *     summary: Change password (authenticated)
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password, newPassword]
 *             properties:
 *               email:       { type: string }
 *               password:    { type: string }
 *               newPassword: { type: string }
 *     responses:
 *       200: { description: Password changed }
 *       403: { description: Current password incorrect }
 */
router.post("/change-password", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await userService.changePassword(req.body, req.token!);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error)
        res.status(500).json({ error: "Failed to change password" });
    }
});

/**
 * @swagger
 * /user/profile:
 *   get:
 *     tags: [User]
 *     summary: View user profile (includes role)
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200: { description: User profile with role }
 */
router.get("/profile", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await userService.getProfile(req.user!.userId);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error)
        res.status(500).json({ error: "Failed to fetch profile" });
    }
});

/**
 * @swagger
 * /user/profile:
 *   put:
 *     tags: [User]
 *     summary: Update user profile with optional profile image
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               username:  { type: string }
 *               firstname: { type: string }
 *               lastname:  { type: string }
 *               profileImage: { type: string, format: binary }
 *     responses:
 *       200: { description: Profile updated }
 *       403: { description: Username taken }
 */
router.put("/profile", authMiddleware, upload.single("profileImage"), async (req: AuthRequest, res: Response) => {
    try {
        const imageBuffer = req.file?.buffer;
        const fileName = req.file?.originalname;
        const result = await userService.updateProfile(req.user!.userId, req.body, imageBuffer, fileName);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error)
        res.status(500).json({ error: "Failed to update profile" });
    }
});

/**
 * @swagger
 * /user/role:
 *   put:
 *     tags: [User]
 *     summary: Update user role (ADMIN only)
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, role]
 *             properties:
 *               userId: { type: integer, description: Target user ID }
 *               role:   { type: string, enum: [USER, SELLER, ADMIN] }
 *     responses:
 *       200: { description: Role updated }
 *       400: { description: Invalid role or self-change }
 *       403: { description: Admin access required }
 */
router.put("/role", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res: Response) => {
    try {
        const result = await userService.updateUserRole(req.user!.userId, req.body.userId, req.body.role);
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error)
        res.status(500).json({ error: "Failed to update role" });
    }
});

/**
 * @swagger
 * /user/account:
 *   delete:
 *     tags: [User]
 *     summary: Delete user account
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email:    { type: string }
 *               password: { type: string }
 *     responses:
 *       200: { description: Account deleted }
 *       403: { description: Invalid credentials }
 */
router.delete("/account", authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const result = await userService.deleteAccount(
            req.user!.userId,
            req.body.email,
            req.body.password,
            req.token!
        );
        res.status(result.status).json(result);
    } catch (error) {
        console.log(error)
        res.status(500).json({ error: "Failed to delete account" });
    }
});

export default router;
