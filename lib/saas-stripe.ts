import { createHmac, timingSafeEqual } from "node:crypto";

type StripeRequestOptions = {
  method?: "GET" | "POST";
  params?: Record<string, string>;
};

export class StripeConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StripeConfigurationError";
  }
}

export class StripeApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "StripeApiError";
  }
}

export async function stripeRequest<T>(
  path: string,
  options: StripeRequestOptions = {}
): Promise<T> {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    throw new StripeConfigurationError("Stripe billing is not configured. Add STRIPE_SECRET_KEY to the server environment.");
  }

  const method = options.method ?? "POST";
  const params = new URLSearchParams(options.params);
  const url = new URL(`https://api.stripe.com/v1/${path}`);
  const headers: Record<string, string> = {
    authorization: `Bearer ${secretKey}`,
  };
  const request: RequestInit = { method, headers, cache: "no-store" };
  if (method === "GET") {
    url.search = params.toString();
  } else {
    headers["content-type"] = "application/x-www-form-urlencoded";
    request.body = params.toString();
  }

  const response = await fetch(url, request);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new StripeApiError("Stripe returned an invalid response.", response.status);
  }
  if (!response.ok) {
    const message = payload && typeof payload === "object" &&
      "error" in payload && payload.error && typeof payload.error === "object" &&
      "message" in payload.error && typeof payload.error.message === "string"
      ? payload.error.message
      : "Stripe could not complete the billing request.";
    throw new StripeApiError(message, response.status);
  }
  return payload as T;
}

export function verifyStripeWebhookSignature(
  payload: string,
  signatureHeader: string,
  webhookSecret: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): boolean {
  const fields = signatureHeader.split(",").map((part) => part.trim().split("=", 2));
  const timestamp = fields.find(([key]) => key === "t")?.[1];
  if (!timestamp || !/^\d+$/.test(timestamp)) return false;
  const timestampSeconds = Number(timestamp);
  if (!Number.isSafeInteger(timestampSeconds) || Math.abs(nowSeconds - timestampSeconds) > 300) {
    return false;
  }

  const expected = createHmac("sha256", webhookSecret)
    .update(`${timestamp}.${payload}`)
    .digest();
  const signatures: Buffer[] = [];
  for (const [key, value] of fields) {
    if (key === "v1" && /^[a-f0-9]{64}$/i.test(value)) {
      signatures.push(Buffer.from(value, "hex"));
    }
  }

  return signatures.some((signature) =>
    signature.length === expected.length && timingSafeEqual(signature, expected)
  );
}

export function stripeAppUrl(path: string): string {
  const configuredUrl = process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL;
  if (!configuredUrl) {
    throw new StripeConfigurationError("Set APP_URL to the public application URL to enable Stripe billing.");
  }
  let baseUrl: URL;
  try {
    baseUrl = new URL(configuredUrl);
  } catch {
    throw new StripeConfigurationError("APP_URL must be a valid absolute URL.");
  }
  if (baseUrl.protocol !== "https:" && process.env.NODE_ENV === "production") {
    throw new StripeConfigurationError("APP_URL must use HTTPS in production.");
  }
  return new URL(path, baseUrl).toString();
}
