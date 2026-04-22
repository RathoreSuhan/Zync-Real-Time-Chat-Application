import nodemailer from "nodemailer";
import { env } from "../config/env.js";

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  if (!env.smtpHost || !env.smtpUser || !env.smtpPass) return null;

  transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass
    }
  });
  return transporter;
}

async function sendEmail({ to, subject, html }) {
  const activeTransporter = getTransporter();
  if (!activeTransporter) {
    console.log(`[DEV EMAIL FALLBACK] To: ${to} | Subject: ${subject}`);
    console.log(html.replace(/<[^>]*>/g, " "));
    return;
  }

  try {
    await activeTransporter.sendMail({
      from: env.emailFrom,
      to,
      subject,
      html
    });
  } catch (error) {
    // Keep local development unblocked if SMTP is misconfigured.
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[DEV EMAIL FALLBACK] SMTP send failed: ${error.message}`);
      console.log(`[DEV EMAIL FALLBACK] To: ${to} | Subject: ${subject}`);
      console.log(html.replace(/<[^>]*>/g, " "));
      return;
    }
    throw error;
  }
}

function logOtp({ channel, to, otp }) {
  console.log(`[OTP ${channel}] To: ${to} | OTP: ${otp}`);
}

function otpTemplate({ title, subtitle, otp }) {
  return `
  <div style="margin:0;padding:24px;background:#f1f5f9;font-family:Inter,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;margin:0 auto;background:#0f172a;border-radius:18px;overflow:hidden;">
      <tr>
        <td style="padding:22px 24px;background:linear-gradient(90deg,#7c3aed,#ec4899,#3b82f6);color:#ffffff;font-weight:700;font-size:20px;">
          Zync 💬
        </td>
      </tr>
      <tr>
        <td style="padding:26px 24px;background:#0f172a;color:#e2e8f0;">
          <h2 style="margin:0 0 10px;font-size:22px;line-height:1.2;">${title}</h2>
          <p style="margin:0 0 18px;color:#94a3b8;font-size:14px;line-height:1.6;">${subtitle}</p>
          <div style="margin:0 0 18px;padding:14px 18px;text-align:center;background:#1e293b;border:1px solid #334155;border-radius:14px;">
            <p style="margin:0 0 6px;color:#94a3b8;font-size:12px;letter-spacing:0.05em;text-transform:uppercase;">One-time password</p>
            <p style="margin:0;color:#f8fafc;font-size:34px;font-weight:800;letter-spacing:0.2em;">${otp}</p>
          </div>
          <p style="margin:0;color:#94a3b8;font-size:13px;">This OTP expires in 10 minutes. Do not share it with anyone.</p>
        </td>
      </tr>
    </table>
  </div>`;
}

export async function sendVerificationOtpEmail({ email, otp }) {
  logOtp({ channel: "EMAIL_VERIFICATION", to: email, otp });
  await sendEmail({
    to: email,
    subject: "Verify your email - OTP",
    html: otpTemplate({
      title: "Verify your email",
      subtitle: "Enter the OTP below in the app to activate your account.",
      otp
    })
  });
}

export async function sendForgotPasswordOtpEmail({ email, otp }) {
  logOtp({ channel: "FORGOT_PASSWORD", to: email, otp });
  await sendEmail({
    to: email,
    subject: "Reset password - OTP",
    html: otpTemplate({
      title: "Reset your password",
      subtitle: "Use this OTP to complete your password reset request.",
      otp
    })
  });
}
