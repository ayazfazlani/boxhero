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
  url.pathname = "/verify";
  url.search = new URLSearchParams({ token }).toString();
  return url.toString();
}

function teamInvitationUrl(token: string): string {
  const configuredUrl = process.env.APP_URL;
  if (!configuredUrl && process.env.NODE_ENV === "production") {
    throw new Error("APP_URL must be configured to send SaaS account emails.");
  }
  const url = new URL(configuredUrl || "http://localhost:3000");
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("APP_URL must use HTTP or HTTPS.");
  }
  url.pathname = "/team-invite";
  url.search = new URLSearchParams({ token }).toString();
  return url.toString();
}

function saasLoginUrl(): string {
  const configuredUrl = process.env.APP_URL;
  if (!configuredUrl && process.env.NODE_ENV === "production") {
    throw new Error("APP_URL must be configured to send SaaS account emails.");
  }
  const url = new URL(configuredUrl || "http://localhost:3000");
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("APP_URL must use HTTP or HTTPS.");
  }
  url.pathname = "/login";
  url.search = "";
  return url.toString();
}

function teamPasswordResetUrl(token: string): string {
  const configuredUrl = process.env.APP_URL;
  if (!configuredUrl && process.env.NODE_ENV === "production") {
    throw new Error("APP_URL must be configured to send SaaS account emails.");
  }
  const url = new URL(configuredUrl || "http://localhost:3000");
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("APP_URL must use HTTP or HTTPS.");
  }
  url.pathname = "/team-password-reset";
  url.search = new URLSearchParams({ token }).toString();
  return url.toString();
}

function passwordResetUrl(token: string): string {
  const configuredUrl = process.env.APP_URL;
  if (!configuredUrl && process.env.NODE_ENV === "production") {
    throw new Error("APP_URL must be configured to send SaaS account emails.");
  }
  const url = new URL(configuredUrl || "http://localhost:3000");
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("APP_URL must use HTTP or HTTPS.");
  }
  url.pathname = "/reset-password";
  url.search = new URLSearchParams({ token }).toString();
  return url.toString();
}

function emailChangeUrl(token: string): string {
  const configuredUrl = process.env.APP_URL;
  if (!configuredUrl && process.env.NODE_ENV === "production") {
    throw new Error("APP_URL must be configured to send SaaS account emails.");
  }
  const url = new URL(configuredUrl || "http://localhost:3000");
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("APP_URL must use HTTP or HTTPS.");
  }
  url.pathname = "/confirm-email-change";
  url.search = new URLSearchParams({ token }).toString();
  return url.toString();
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

async function sendSaasEmail(email: string, subject: string, text: string, html: string) {
  const host = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;
  if (!host || !from) {
    throw new Error("SMTP_HOST and SMTP_FROM must be configured.");
  }
  const port = Number(process.env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid TCP port.");
  }
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD || "" }
      : undefined,
  });
  await transporter.sendMail({ from, to: email, subject, text, html });
}

export async function sendSaasVerificationEmail(
  email: string,
  token: string
) {
  const link = verificationUrl(token);
  await sendSaasEmail(
    email,
    "Verify your POS for Shops account",
    `Verify your email address to activate your business account: ${link}\n\nThis link expires in 24 hours.`,
    `<p>Verify your email address to activate your business account.</p><p><a href="${link}">Verify email address</a></p><p>This link expires in 24 hours.</p>`
  );
}

export async function sendSaasTeamInvitationEmail(
  email: string,
  organizationName: string,
  inviterName: string,
  token: string
) {
  const link = teamInvitationUrl(token);
  const safeOrganization = escapeHtml(organizationName);
  const safeInviter = escapeHtml(inviterName);
  await sendSaasEmail(
    email,
    `Invitation to join ${organizationName}`,
    `${inviterName} invited you to join ${organizationName} on POS for Shops. Set your password and accept the invitation: ${link}\n\nThis link expires in 7 days.`,
    `<p>${safeInviter} invited you to join <strong>${safeOrganization}</strong> on POS for Shops.</p><p><a href="${link}">Accept invitation and set your password</a></p><p>This link expires in 7 days.</p>`
  );
}

export async function sendSaasTeamAccessEmail(
  email: string,
  organizationName: string,
  inviterName: string
) {
  const loginUrl = saasLoginUrl();
  const safeOrganization = escapeHtml(organizationName);
  const safeInviter = escapeHtml(inviterName);
  await sendSaasEmail(
    email,
    `You now have access to ${organizationName}`,
    `${inviterName} added you to ${organizationName} on POS for Shops. Sign in to access your assigned stores: ${loginUrl}`,
    `<p>${safeInviter} added you to <strong>${safeOrganization}</strong> on POS for Shops.</p><p><a href="${loginUrl}">Sign in to your account</a> to access your assigned stores.</p>`
  );
}

export async function sendSaasTeamPasswordResetEmail(
  email: string,
  organizationName: string,
  inviterName: string,
  token: string
) {
  const link = teamPasswordResetUrl(token);
  const safeOrganization = escapeHtml(organizationName);
  const safeInviter = escapeHtml(inviterName);
  await sendSaasEmail(
    email,
    `Password reset for ${organizationName}`,
    `${inviterName} requested a password reset for your ${organizationName} account. Set a new password here: ${link}\n\nThis link expires in one hour.`,
    `<p>${safeInviter} requested a password reset for your <strong>${safeOrganization}</strong> account.</p><p><a href="${link}">Set a new password</a></p><p>This link expires in one hour.</p>`
  );
}

export async function sendSaasPasswordResetEmail(
  email: string,
  token: string
) {
  const link = passwordResetUrl(token);
  await sendSaasEmail(
    email,
    "Reset your POS for Shops password",
    `Reset your password using this secure link: ${link}\n\nThis link expires in one hour and can only be used once.`,
    `<p>We received a request to reset your POS for Shops password.</p><p><a href="${link}">Choose a new password</a></p><p>This link expires in one hour and can only be used once. If you did not request this, you can ignore this email.</p>`
  );
}

export async function sendSaasEmailChangeVerificationEmail(
  email: string,
  token: string
) {
  const link = emailChangeUrl(token);
  await sendSaasEmail(
    email,
    "Confirm your POS for Shops email change",
    `Confirm this new email address for your owner account: ${link}\n\nThis single-use link expires in 30 minutes. If you did not request this change, you can ignore this message.`,
    `<p>Confirm this new email address for your owner account.</p><p><a href="${link}">Confirm email change</a></p><p>This single-use link expires in 30 minutes. If you did not request this change, you can ignore this message.</p>`
  );
}

export async function sendSaasEmailChangeNotification(
  email: string,
  newEmail: string
) {
  const safeNewEmail = escapeHtml(newEmail);
  await sendSaasEmail(
    email,
    "Your POS for Shops owner email changed",
    `The sign-in email for your POS for Shops owner account was changed to ${newEmail}. If you did not make this change, reset your password and contact support.`,
    `<p>The sign-in email for your POS for Shops owner account was changed to <strong>${safeNewEmail}</strong>.</p><p>If you did not make this change, reset your password and contact support.</p>`
  );
}
