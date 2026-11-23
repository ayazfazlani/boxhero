import { get, all, run, transaction } from '@/lib/db';
import nodemailer from "nodemailer";

export async function sendAppMail(to: string, subject: string, html: string) {
  const host = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;
  if (!host || !from) throw new Error("SMTP_HOST and SMTP_FROM must be configured to send email.");
  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD || "" }
      : undefined,
  });
  await transporter.sendMail({ from, to, subject, html });
}