import nodemailer from "nodemailer";

function verificationUrl(token: string): string {
  const configuredUrl = process.env.APP_URL;
  if (!configuredUrl && process.env.NODE_ENV === "production") {
    throw new Error("APP_URL must be configured to send SaaS account emails.");
  }
  const url = new URL(configuredUrl || "http://localhost:3000");
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("APP_URL must use HTTP or HTTPS.");
  }
  url.pathname = "/saas/verify";
  url.search = new URLSearchParams({ token }).toString();
  return url.toString();
}

export async function sendSaasVerificationEmail(
  email: string,
  token: string
) {
  const host = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;
  if (!host || !from) {
    throw new Error("SMTP_HOST and SMTP_FROM must be configured.");
  }
  const port = Number(process.env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid TCP port.");
  }
  const link = verificationUrl(token);
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD || "" }
      : undefined,
  });
  await transporter.sendMail({
    from,
    to: email,
    subject: "Verify your Shumburo Commerce account",
    text: `Verify your email address to activate your business account: ${link}\n\nThis link expires in 24 hours.`,
    html: `<p>Verify your email address to activate your business account.</p><p><a href="${link}">Verify email address</a></p><p>This link expires in 24 hours.</p>`,
  });
}
