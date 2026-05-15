import { Resend } from "resend";
import logger from "./logger.js";

const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const RESEND_FROM_EMAIL = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";

const resend = new Resend(RESEND_API_KEY);

/**
 * Generate a cryptographically-ish random 6-digit OTP.
 */
export function generateOtp(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Send an OTP email via Resend.
 */
export async function sendOtpEmail(
    to: string,
    otp: string,
    type: "register" | "reset-password" | "login-verify"
): Promise<boolean> {
    const subjects: Record<string, string> = {
        register: "Verify Your E-Commerce Account",
        "reset-password": "Password Reset OTP",
        "login-verify": "Login Verification Code",
    };

    const bodies: Record<string, string> = {
        register: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
        <h2 style="color: #1a1a2e; border-bottom: 2px solid #e94560; padding-bottom: 12px;">Welcome to E-Commerce!</h2>
        <p>Thank you for registering. Please verify your email address using the OTP below:</p>
        <div style="background: #f8f9fa; border-radius: 8px; padding: 20px; text-align: center; margin: 20px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #e94560;">${otp}</span>
        </div>
        <p style="color: #666; font-size: 14px;">This code expires in <strong>10 minutes</strong>. Do not share it with anyone.</p>
      </div>
    `,
        "reset-password": `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
        <h2 style="color: #1a1a2e; border-bottom: 2px solid #e94560; padding-bottom: 12px;">Password Reset Request</h2>
        <p>You requested a password reset. Use the OTP below to reset your password:</p>
        <div style="background: #f8f9fa; border-radius: 8px; padding: 20px; text-align: center; margin: 20px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #e94560;">${otp}</span>
        </div>
        <p style="color: #666; font-size: 14px;">This code expires in <strong>10 minutes</strong>. If you didn't request this, ignore this email.</p>
      </div>
    `,
        "login-verify": `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
        <h2 style="color: #1a1a2e; border-bottom: 2px solid #e94560; padding-bottom: 12px;">Login Verification</h2>
        <p>Enter this code to complete your login:</p>
        <div style="background: #f8f9fa; border-radius: 8px; padding: 20px; text-align: center; margin: 20px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #e94560;">${otp}</span>
        </div>
        <p style="color: #666; font-size: 14px;">This code expires in <strong>10 minutes</strong>.</p>
      </div>
    `,
    };

    try {
        const { data, error } = await resend.emails.send({
            from: RESEND_FROM_EMAIL,
            to: ["delivered@resend.dev"],
            subject: subjects[type],
            html: bodies[type] || undefined,
        } as any);

        if (error) {
            logger.error("Resend API error", { error });
            return false;
        }

        logger.info("OTP email sent via Resend", { to, type, id: data?.id });
        return true;
    } catch (err) {
        logger.error("Failed to send OTP email", {
            to,
            type,
            error: (err as Error).message,
        });
        return false;
    }
}

/**
 * Send a generic email via Resend.
 */
export async function sendEmail(
    to: string,
    subject: string,
    body: string,
    isHtml: boolean = true
): Promise<boolean> {
    try {
        const { data, error } = await resend.emails.send({
            from: RESEND_FROM_EMAIL,
            to: ["delivered@resend.dev"],
            subject: subject,
            ...(isHtml ? { html: body } : { text: body }),
        });

        if (error) {
            logger.error("Resend API error", { error });
            return false;
        }

        logger.info("Email sent via Resend", { to, subject, id: data?.id });
        return true;
    } catch (err) {
        logger.error("Failed to send email", {
            to,
            subject,
            error: (err as Error).message,
        });
        return false;
    }
}