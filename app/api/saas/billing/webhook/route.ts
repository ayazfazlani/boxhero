import { NextResponse } from "next/server";
import { saasQuery, saasTransaction } from "@/lib/saas-db";
import { stripeRequest, verifyStripeWebhookSignature } from "@/lib/saas-stripe";
import {
  parseStripeInvoice,
  persistTenantStripeInvoices,
} from "@/lib/saas-billing-invoices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type JsonRecord = Record<string, unknown>;

type StripeEvent = {
  id: string;
  type: string;
  created: number;
  data: { object: JsonRecord };
};

function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string | null {
  if (typeof value === "string" && value) return value;
  if (isRecord(value) && typeof value.id === "string") return value.id;
  return null;
}

function timestamp(value: unknown): Date | null {
  return typeof value === "number" && Number.isSafeInteger(value)
    ? new Date(value * 1000)
    : null;
}

function validSubscriptionStatus(value: unknown): string | null {
  return typeof value === "string" && [
    "trialing", "active", "past_due", "unpaid", "canceled",
    "incomplete", "incomplete_expired", "paused",
  ].includes(value) ? value : null;
}

function invoiceSubscriptionId(invoice: JsonRecord): string | null {
  const direct = text(invoice.subscription);
  if (direct) return direct;
  const parent = isRecord(invoice.parent) ? invoice.parent : null;
  const details = parent && isRecord(parent.subscription_details)
    ? parent.subscription_details
    : null;
  return details ? text(details.subscription) : null;
}

const invoiceEventTypes = new Set([
  "invoice.created",
  "invoice.updated",
  "invoice.finalized",
  "invoice.paid",
  "invoice.payment_succeeded",
  "invoice.payment_failed",
  "invoice.payment_action_required",
  "invoice.voided",
  "invoice.marked_uncollectible",
]);

async function subscriptionDetails(event: StripeEvent) {
  const object = event.data.object;
  if (event.type === "checkout.session.completed") {
    const subscriptionId = text(object.subscription);
    if (!subscriptionId) return null;
    return await stripeRequest<JsonRecord>(
      `subscriptions/${encodeURIComponent(subscriptionId)}`,
      { method: "GET" }
    );
  }
  return object;
}

export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error("[stripe webhook] STRIPE_WEBHOOK_SECRET is not configured.");
    return NextResponse.json({ error: "Webhook endpoint is not configured." }, { status: 503 });
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing Stripe signature." }, { status: 400 });
  }
  const rawBody = await request.text();
  if (!verifyStripeWebhookSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json({ error: "Invalid Stripe signature." }, { status: 400 });
  }

  let event: StripeEvent;
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (!isRecord(parsed) || typeof parsed.id !== "string" ||
        typeof parsed.type !== "string" || typeof parsed.created !== "number" ||
        !Number.isSafeInteger(parsed.created) || !isRecord(parsed.data) ||
        !isRecord(parsed.data.object)) {
      return NextResponse.json({ error: "Invalid Stripe event." }, { status: 400 });
    }
    event = parsed as StripeEvent;
  } catch {
    return NextResponse.json({ error: "Invalid Stripe event JSON." }, { status: 400 });
  }

  try {
    const subscriptionEvent = event.type.startsWith("customer.subscription.") ||
      event.type === "checkout.session.completed";
    const paymentFailed = event.type === "invoice.payment_failed";
    const paymentSucceeded = event.type === "invoice.payment_succeeded" ||
      event.type === "invoice.paid";
    const invoiceEvent = invoiceEventTypes.has(event.type);
    if (!subscriptionEvent && !invoiceEvent) {
      return NextResponse.json({ received: true });
    }

    const invoice = invoiceEvent ? parseStripeInvoice(event.data.object) : null;
    const details = subscriptionEvent ? await subscriptionDetails(event) : null;
    const subscriptionId = subscriptionEvent
      ? details ? text(details.id) : null
      : invoice?.subscriptionId ?? invoiceSubscriptionId(event.data.object);
    const customerId = subscriptionEvent
      ? details ? text(details.customer) : null
      : invoice?.customerId ?? text(event.data.object.customer);
    if (!subscriptionId && !customerId) {
      return NextResponse.json({ received: true });
    }

    const result = await saasTransaction(async () => {
      await saasQuery("SELECT set_config('app.stripe_webhook_verified', 'true', true)");
      const eventInsert = await saasQuery(
        `INSERT INTO stripe_webhook_events(id, event_type, payload)
         VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [event.id, event.type, JSON.stringify({ eventId: event.id, eventType: event.type })]
      );
      if (!eventInsert.rowCount) return { duplicate: true };

      const linked = await saasQuery<{ organization_id: string; plan_id: string }>(
        `SELECT organization_id, plan_id FROM subscriptions
         WHERE ($1::text IS NOT NULL AND stripe_subscription_id = $1)
            OR ($2::text IS NOT NULL AND stripe_customer_id = $2)
         ORDER BY (stripe_subscription_id = $1) DESC NULLS LAST
         LIMIT 1 FOR UPDATE`,
        [subscriptionId, customerId]
      );
      const metadata = details && isRecord(details.metadata) ? details.metadata : {};
      const invoiceParent = invoice && isRecord(event.data.object.parent)
        ? event.data.object.parent
        : null;
      const invoiceSubscriptionDetails = invoiceParent && isRecord(invoiceParent.subscription_details)
        ? invoiceParent.subscription_details
        : null;
      const invoiceMetadata = invoiceSubscriptionDetails && isRecord(invoiceSubscriptionDetails.metadata)
        ? invoiceSubscriptionDetails.metadata
        : {};
      const metadataOrganizationId = typeof metadata.organization_id === "string" &&
          /^\d+$/.test(metadata.organization_id)
        ? metadata.organization_id
        : typeof invoiceMetadata.organization_id === "string" &&
            /^\d+$/.test(invoiceMetadata.organization_id)
          ? invoiceMetadata.organization_id
        : event.type === "checkout.session.completed" &&
            typeof event.data.object.client_reference_id === "string" &&
            /^\d+$/.test(event.data.object.client_reference_id)
          ? event.data.object.client_reference_id
          : null;
      const organizationId = linked.rows[0]?.organization_id ?? metadataOrganizationId;
      if (!organizationId) {
        await saasQuery(
          "UPDATE stripe_webhook_events SET processed_at = now() WHERE id = $1",
          [event.id]
        );
        return { ignored: true };
      }

      await saasQuery("SELECT set_config('app.tenant_id', $1, true)", [organizationId]);
      if (subscriptionEvent && details) {
        const status = validSubscriptionStatus(details.status);
        if (!status || !subscriptionId) {
          throw new Error("Stripe subscription event is missing a valid status or subscription ID.");
        }
        const items = isRecord(details.items) && Array.isArray(details.items.data)
          ? details.items.data
          : [];
        const firstItem = isRecord(items[0]) ? items[0] : null;
        const priceId = firstItem && isRecord(firstItem.price) && typeof firstItem.price.id === "string"
          ? firstItem.price.id
          : firstItem ? text(firstItem.price) : null;
        const mappedPlan = priceId
          ? await saasQuery<{ id: string }>(
            "SELECT plan_id AS id FROM billing_prices WHERE stripe_price_id = $1 ORDER BY active DESC LIMIT 1",
            [priceId]
          )
          : { rows: [] as Array<{ id: string }>, rowCount: 0 };
        const metadataPlanId = typeof metadata.plan_id === "string" && /^\d+$/.test(metadata.plan_id)
          ? metadata.plan_id
          : null;
        const planId = mappedPlan.rows[0]?.id ?? metadataPlanId ?? linked.rows[0]?.plan_id;
        if (!planId) {
          throw new Error("Stripe subscription does not map to a configured SaaS plan.");
        }
        const plan = await saasQuery(
          "SELECT 1 FROM plans WHERE id = $1",
          [planId]
        );
        if (!plan.rowCount) throw new Error("Stripe subscription references an unknown plan.");

        const periodStart = timestamp(details.current_period_start);
        const periodEnd = timestamp(details.current_period_end);
        await saasQuery(
          `INSERT INTO subscriptions(
             organization_id, plan_id, stripe_customer_id, stripe_subscription_id,
             status, current_period_start, current_period_end, cancel_at_period_end,
             stripe_event_created, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
           ON CONFLICT (organization_id) DO UPDATE SET
             plan_id = EXCLUDED.plan_id,
             stripe_customer_id = COALESCE(EXCLUDED.stripe_customer_id, subscriptions.stripe_customer_id),
             stripe_subscription_id = EXCLUDED.stripe_subscription_id,
             status = EXCLUDED.status,
             current_period_start = COALESCE(EXCLUDED.current_period_start, subscriptions.current_period_start),
             current_period_end = COALESCE(EXCLUDED.current_period_end, subscriptions.current_period_end),
             cancel_at_period_end = EXCLUDED.cancel_at_period_end,
             stripe_event_created = EXCLUDED.stripe_event_created,
             updated_at = now()
           WHERE subscriptions.stripe_event_created IS NULL
              OR subscriptions.stripe_event_created <= EXCLUDED.stripe_event_created`,
          [
            organizationId,
            planId,
            customerId ?? text(details.customer),
            subscriptionId,
            status,
            periodStart,
            periodEnd,
            details.cancel_at_period_end === true,
            event.created,
          ]
        );
      } else if ((paymentFailed || paymentSucceeded) && subscriptionId) {
        await saasQuery(
          `UPDATE subscriptions
           SET status = CASE WHEN $3 = 'failed' THEN 'past_due' ELSE 'active' END,
               stripe_event_created = $4, updated_at = now()
           WHERE organization_id = $1 AND stripe_subscription_id = $2
             AND status NOT IN ('canceled', 'incomplete_expired')
             AND (stripe_event_created IS NULL OR stripe_event_created <= $4)`,
          [organizationId, subscriptionId, paymentFailed ? "failed" : "succeeded", event.created]
        );
      }

      if (invoice) {
        await persistTenantStripeInvoices([{
          invoice,
          organizationId,
          eventCreated: event.created,
          paymentFailedAt: paymentFailed ? timestamp(event.created) : null,
        }]);
      }

      await saasQuery(
        `UPDATE subscriptions
         SET stripe_customer_id = COALESCE(stripe_customer_id, $2),
             stripe_subscription_id = COALESCE(stripe_subscription_id, $3),
             updated_at = now()
         WHERE organization_id = $1`,
        [organizationId, customerId, subscriptionId]
      );
      await saasQuery(
        "UPDATE stripe_webhook_events SET processed_at = now() WHERE id = $1",
        [event.id]
      );
      return { duplicate: false };
    });

    return NextResponse.json({ received: true, ...result });
  } catch (error) {
    console.error("[stripe webhook] event processing failed:", {
      eventId: event.id,
      eventType: event.type,
      error: error instanceof Error ? error.message : typeof error,
    });
    return NextResponse.json({ error: "Stripe event processing failed." }, { status: 500 });
  }
}
