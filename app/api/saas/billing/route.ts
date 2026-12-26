import { NextResponse } from "next/server";
import { currentSaasUser } from "@/lib/saas-auth";
import { saasQuery, withSaasTenant } from "@/lib/saas-db";
import {
  StripeApiError,
  StripeConfigurationError,
  stripeAppUrl,
  stripeRequest,
} from "@/lib/saas-stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type StripeInvoice = {
  id: string;
  number: string | null;
  status: string | null;
  currency: string;
  amount_due: number;
  amount_paid: number;
  created: number;
  due_date: number | null;
  period_start: number;
  period_end: number;
  hosted_invoice_url: string | null;
  invoice_pdf: string | null;
  description: string | null;
};

type StripeInvoiceList = { data: StripeInvoice[]; has_more: boolean };
type BillingAccount = {
  organization: { name: string };
  subscription: {
    plan_id: string;
    plan_name: string;
    status: string;
    current_period_start: Date | null;
    current_period_end: Date | null;
    cancel_at_period_end: boolean;
    stripe_customer_id: string | null;
    stripe_subscription_id: string | null;
  } | null;
  plans: Array<{
    id: string;
    key: string;
    name: string;
    description: string;
    monthly_price: string;
    yearly_price: string | null;
    currency: string;
    featured: boolean;
    features: Array<{ key: string; enabled: boolean; limit: number | null }>;
    prices: Array<{ stripePriceId: string; currency: string; interval: "month" | "year" }>;
  }>;
};

const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });

function stripeFailure(error: unknown) {
  if (error instanceof StripeConfigurationError || error instanceof StripeApiError) {
    return fail(error instanceof StripeConfigurationError ? 503 : 502, error.message);
  }
  console.error("[saas billing] request failed:", error);
  return fail(500, "We could not complete the billing request.");
}

async function loadBillingAccount(organizationId: number): Promise<BillingAccount> {
  const [organization, subscription, plans] = await Promise.all([
    saasQuery<{ name: string }>(
      "SELECT name FROM organizations WHERE id = $1",
      [organizationId]
    ),
    saasQuery<BillingAccount["subscription"] extends infer T ? NonNullable<T> : never>(
      `SELECT s.plan_id, p.name AS plan_name, s.status, s.current_period_start,
              s.current_period_end, s.cancel_at_period_end, s.stripe_customer_id,
              s.stripe_subscription_id
       FROM subscriptions s JOIN plans p ON p.id = s.plan_id
       WHERE s.organization_id = $1`,
      [organizationId]
    ),
    saasQuery<BillingAccount["plans"][number]>(
      `SELECT p.id, p.key, p.name, p.description, p.monthly_price, p.yearly_price,
              p.currency, p.featured,
              COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                  'key', pf.feature_key, 'enabled', pf.enabled, 'limit', pf.limit_value
                ) ORDER BY pf.feature_key)
                FROM plan_features pf WHERE pf.plan_id = p.id
              ), '[]'::jsonb) AS features,
              COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                  'stripePriceId', bp.stripe_price_id,
                  'currency', bp.currency,
                  'interval', bp.interval
                ) ORDER BY bp.interval, bp.currency)
                FROM billing_prices bp
                WHERE bp.plan_id = p.id AND bp.active = true
              ), '[]'::jsonb) AS prices
       FROM plans p
       WHERE p.active = true
       ORDER BY p.sort_order, p.id`
    ),
  ]);
  if (!organization.rowCount) throw new Error("Business account not found.");
  return {
    organization: organization.rows[0],
    subscription: subscription.rows[0] ?? null,
    plans: plans.rows,
  };
}

export async function GET(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your business account.");
    if (!user.organizationPermissions.includes("billing.manage")) {
      return fail(403, "You do not have permission to view billing.");
    }

    const invoiceCursor = new URL(request.url).searchParams.get("starting_after");
    if (invoiceCursor && !/^in_[A-Za-z0-9]+$/.test(invoiceCursor)) {
      return fail(400, "The invoice pagination cursor is invalid.");
    }
    const account = await withSaasTenant(user.organization.id, user.id, () =>
      loadBillingAccount(user.organization.id)
    );
    let invoices: StripeInvoice[] = [];
    let hasMoreInvoices = false;
    let billingError: string | null = null;
    if (account.subscription?.stripe_customer_id && !process.env.STRIPE_SECRET_KEY) {
      billingError = "Stripe billing is not configured. Contact your administrator to finish billing setup.";
    } else if (account.subscription?.stripe_customer_id) {
      const invoiceParams: Record<string, string> = {
        customer: account.subscription.stripe_customer_id,
        limit: "25",
      };
      if (invoiceCursor) invoiceParams.starting_after = invoiceCursor;
      const result = await stripeRequest<StripeInvoiceList>("invoices", {
        method: "GET",
        params: invoiceParams,
      });
      invoices = result.data;
      hasMoreInvoices = result.has_more;
    }

    return NextResponse.json({
      ...account,
      invoices,
      hasMoreInvoices,
      nextInvoiceCursor: invoices.at(-1)?.id ?? null,
      billingError,
    }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return stripeFailure(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your business account.");
    if (!user.organizationPermissions.includes("billing.manage")) {
      return fail(403, "You do not have permission to manage billing.");
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return fail(400, "Enter valid billing details.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        !("action" in body) || typeof body.action !== "string") {
      return fail(400, "Choose a valid billing action.");
    }

    const account = await withSaasTenant(user.organization.id, user.id, () =>
      loadBillingAccount(user.organization.id)
    );
    const subscription = account.subscription;
    const { action } = body;

    if (action === "checkout") {
      const priceId = "priceId" in body && typeof body.priceId === "string" ? body.priceId : "";
      if (!/^price_[A-Za-z0-9]+$/.test(priceId)) return fail(400, "Choose a valid plan price.");
      if (subscription?.stripe_subscription_id &&
          ["active", "trialing", "past_due", "unpaid", "incomplete"].includes(subscription.status)) {
        return fail(409, "You already have a Stripe subscription. Use Manage subscription to change plans.");
      }

      const selectedPrice = await withSaasTenant(user.organization.id, user.id, async () => {
        const result = await saasQuery<{ plan_id: string }>(
          `SELECT bp.plan_id
           FROM billing_prices bp JOIN plans p ON p.id = bp.plan_id
           WHERE bp.stripe_price_id = $1 AND bp.active = true AND p.active = true`,
          [priceId]
        );
        return result.rows[0];
      });
      if (!selectedPrice) return fail(404, "That price is no longer available.");

      const params: Record<string, string> = {
        mode: "subscription",
        "line_items[0][price]": priceId,
        "line_items[0][quantity]": "1",
        billing_address_collection: "auto",
        "tax_id_collection[enabled]": "true",
        success_url: stripeAppUrl("/app/admin/plans?checkout=success"),
        cancel_url: stripeAppUrl("/app/admin/plans?checkout=cancelled"),
        client_reference_id: String(user.organization.id),
        "metadata[organization_id]": String(user.organization.id),
        "metadata[plan_id]": selectedPrice.plan_id,
        "subscription_data[metadata][organization_id]": String(user.organization.id),
        "subscription_data[metadata][plan_id]": selectedPrice.plan_id,
      };
      if (subscription?.stripe_customer_id) {
        params.customer = subscription.stripe_customer_id;
      } else {
        params.customer_email = user.email;
      }
      const session = await stripeRequest<{ url: string }>("checkout/sessions", { params });
      if (!session.url) return fail(502, "Stripe did not return a checkout link.");
      return NextResponse.json({ url: session.url }, { headers: { "cache-control": "no-store" } });
    }

    if (action === "portal") {
      if (!subscription?.stripe_customer_id) return fail(409, "No Stripe customer is linked to this subscription yet.");
      const portal = await stripeRequest<{ url: string }>("billing_portal/sessions", {
        params: {
          customer: subscription.stripe_customer_id,
          return_url: stripeAppUrl("/app/billing"),
        },
      });
      if (!portal.url) return fail(502, "Stripe did not return a billing portal link.");
      return NextResponse.json({ url: portal.url }, { headers: { "cache-control": "no-store" } });
    }

    if (action === "cancel" || action === "resume") {
      if (!subscription?.stripe_subscription_id) {
        return fail(409, "This subscription cannot be changed online. Contact support for assistance.");
      }
      if (subscription.status === "canceled") {
        return fail(409, "This subscription has already ended.");
      }
      const updated = await stripeRequest<{ cancel_at_period_end: boolean; current_period_end: number | null }>(
        `subscriptions/${encodeURIComponent(subscription.stripe_subscription_id)}`,
        { params: { cancel_at_period_end: action === "cancel" ? "true" : "false" } }
      );
      await withSaasTenant(user.organization.id, user.id, async () => {
        const updatedRecord = await saasQuery(
          `UPDATE subscriptions
           SET cancel_at_period_end = $2,
               current_period_end = COALESCE(to_timestamp($3), current_period_end),
               updated_at = now()
           WHERE organization_id = $1 AND stripe_subscription_id = $4`,
          [
            user.organization.id,
            updated.cancel_at_period_end,
            updated.current_period_end,
            subscription.stripe_subscription_id,
          ]
        );
        if (!updatedRecord.rowCount) throw new Error("The subscription changed before the billing update was saved.");
        await saasQuery(
          `INSERT INTO audit_events(organization_id, actor_user_id, action, resource_type, resource_id, metadata)
           VALUES ($1, $2, $3, 'subscription', $4, $5::jsonb)`,
          [
            user.organization.id,
            user.id,
            action === "cancel" ? "billing.subscription.cancel_scheduled" : "billing.subscription.cancel_rescinded",
            subscription.stripe_subscription_id,
            JSON.stringify({ cancelAtPeriodEnd: updated.cancel_at_period_end }),
          ]
        );
      });
      return NextResponse.json({
        message: updated.cancel_at_period_end
          ? "Your subscription will cancel at the end of the current billing period."
          : "Your subscription will continue and will not cancel at period end.",
        cancelAtPeriodEnd: updated.cancel_at_period_end,
      }, { headers: { "cache-control": "no-store" } });
    }

    return fail(400, "Choose a supported billing action.");
  } catch (error) {
    return stripeFailure(error);
  }
}
