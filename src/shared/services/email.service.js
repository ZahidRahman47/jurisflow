import nodemailer from "nodemailer";
import env from "../../config/env.js";

const { smtp } = env.email;

const transporter = smtp.enabled
  ? nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: { user: smtp.user, pass: smtp.pass },
    })
  : nodemailer.createTransport({ jsonTransport: true });

async function sendEmail({ to, subject, text, html }) {
  const info = await transporter.sendMail({ from: env.email.from, to, subject, text, html });

  if (!smtp.enabled && env.nodeEnv !== "test") {
    console.info(`[email] SMTP not configured, email not sent:\n  To: ${to}\n  Subject: ${subject}\n  ${text}`);
  }

  return info;
}

function buildLink(path, token) {
  const url = new URL(path, env.appUrl);
  url.searchParams.set("token", token);
  return url.toString();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function layout(greetingName, message, link, buttonLabel, footer) {
  return `
    <p>Hi ${escapeHtml(greetingName)},</p>
    <p>${message}</p>
    <p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#1f3a5f;color:#fff;text-decoration:none;border-radius:4px">${buttonLabel}</a></p>
    <p>Or paste this link into your browser:<br>${link}</p>
    <p style="color:#666;font-size:13px">${footer}</p>
  `;
}

export function sendVerificationEmail(user, token) {
  const link = buildLink("/verify-email", token);
  return sendEmail({
    to: user.email,
    subject: "Verify your JurisFlow email address",
    text: `Hi ${user.firstName}, verify your email address: ${link} (expires in 24 hours)`,
    html: layout(
      user.firstName,
      "Please confirm your email address to finish setting up your JurisFlow account.",
      link,
      "Verify email",
      "This link expires in 24 hours. If you didn't create an account, you can ignore this email."
    ),
  });
}

export function sendPasswordResetEmail(user, token) {
  const link = buildLink("/reset-password", token);
  return sendEmail({
    to: user.email,
    subject: "Reset your JurisFlow password",
    text: `Hi ${user.firstName}, reset your password: ${link} (expires in 30 minutes)`,
    html: layout(
      user.firstName,
      "We received a request to reset your password.",
      link,
      "Reset password",
      "This link expires in 30 minutes. If you didn't request a reset, you can ignore this email; your password won't change."
    ),
  });
}

export function sendInvitationEmail(user, firmName, token) {
  const link = buildLink("/accept-invite", token);
  return sendEmail({
    to: user.email,
    subject: `You've been invited to join ${firmName} on JurisFlow`,
    text: `Hi ${user.firstName}, you've been invited to join ${firmName} on JurisFlow: ${link} (expires in 7 days)`,
    html: layout(
      user.firstName,
      `You've been invited to join <strong>${escapeHtml(firmName)}</strong> on JurisFlow.`,
      link,
      "Accept invitation",
      "This invitation expires in 7 days."
    ),
  });
}
