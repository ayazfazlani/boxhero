import { NextResponse } from "next/server";
import { currentSaasUser } from "@/lib/saas-auth";
import { withSaasPlatformAdmin } from "@/lib/saas-platform-admin";
import { saasQuery } from "@/lib/saas-db";
import {
  parseStripeInvoice,
  persistTenantStripeInvoices,
  type StripeInvoiceSnapshot,
} from "@/lib/saas-billing-invoices";
import {
  StripeApiError,
  StripeConfigurationError,
  stripeRequest,
} from "@/lib/saas-stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const invoicePageSize = 50;
const stripePageSize = 100;

type StripeInvoicePage = {
  data: unknown[];
  has_more: boolean;
};

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isPendingPlatformMigration(error: unknown) {
  return Boolean(
    error && typeof error === "object" && "code" in error &&
    (error.code === "42P01" || error.code === "42883" || error.code === "42703")
  );
}

function invoiceIds(invoices: StripeInvoiceSnapshot[]) {
  return {
    customerIds: [...new Set(invoices.flatMap((invoice) => invoice.customerId ? [invoice.customerId] : []))],
    subscriptionIds: [...new Set(invoices.flatMap((invoice) => invoice.subscriptionId ? [invoice.subscriptionId] : []))],
  };
}

export async function GET(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your verified business account.");
    if (!user.isPlatformAdmin) return fail(403, "Super Admin access is not enabled for this account.");

    const url = new URL(request.url);
    const page = Number(url.searchParams.get("page") ?? "1");
    const search = (url.searchParams.get("search") ?? "").trim();
    if (!Number.isSafeInteger(page) || page < 1 || page > 10_000 || search.length > 120) {
      return fail(400, "Enter a valid invoice page and search term.");
    }

    const result = await withSaasPlatformAdmin(user.id, async () => {
      const result = await saasQuery(
        `SELECT i.id, i.stripe_invoice_id, i.organization_id, o.name AS organization_name,
                owner.email AS owner_email, i.invoice_number, i.status, i.currency,
                i.amount_due, i.amount_paid, i.amount_remaining, i.attempt_count,
                i.last_payment_failed_at, i.created_at_stripe, i.due_date, i.paid_at
         FROM platform_billing_invoices i
         JOIN organizations o ON o.id = i.organization_id
         JOIN users owner ON owner.id = o.owner_user_id
         WHERE $1 = ''
            OR o.name ILIKE '%' || $1 || '%'
            OR owner.email ILIKE '%' || $1 || '%'
            OR COALESCE(i.invoice_number, i.stripe_invoice_id) ILIKE '%' || $1 || '%'
         ORDER BY i.created_at_stripe DESC, i.id DESC
         LIMIT $2 OFFSET $3`,
        [search, invoicePageSize + 1, (page - 1) * invoicePageSize]
      );
      const syncState = await saasQuery<{ last_cursor: string | null; complete: boolean }>(
        "SELECT last_cursor, complete FROM platform_billing_invoice_sync_state WHERE id = 1"
      );
      return {
        invoices: result.rows,
        syncCursor: syncState.rows[0]?.last_cursor ?? null,
        syncComplete: syncState.rows[0]?.complete ?? false,
      };
    });

    return NextResponse.json({
      invoices: result.invoices.slice(0, invoicePageSize),
      page,
      pageSize: invoicePageSize,
      hasMore: result.invoices.length > invoicePageSize,
      syncCursor: result.syncCursor,
      syncComplete: result.syncComplete,
    }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("[saas super-admin invoices GET] request failed:", error);
    if (isPendingPlatformMigration(error)) {
      return fail(503, "Super Admin database migration is pending. Run npm run db:migrate.");
    }
    return fail(500, "We could not load tenant invoices.");
  }
}

export async function POST(request: Request) {
  try {
    const user = await currentSaasUser();
    if (!user) return fail(401, "Sign in to your verified business account.");
    if (!user.isPlatformAdmin) return fail(403, "Super Admin access is not enabled for this account.");

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return fail(400, "Submit a valid invoice import request.");
    }
    if (!isRecord(body)) return fail(400, "Submit a valid invoice import request.");

    const requestedCursor = body.startingAfter;
    if (requestedCursor !== null && requestedCursor !== undefined &&
        (typeof requestedCursor !== "string" || !/^in_[A-Za-z0-9]+$/.test(requestedCursor))) {
      return fail(400, "The Stripe invoice page cursor is invalid.");
    }

    const savedState = requestedCursor === null || requestedCursor === undefined
      ? await withSaasPlatformAdmin(user.id, async () => {
        const result = await saasQuery<{ last_cursor: string | null; complete: boolean }>(
          "SELECT last_cursor, complete FROM platform_billing_invoice_sync_state WHERE id = 1"
        );
        return result.rows[0] ?? null;
      })
      : null;
    const startingAfter = typeof requestedCursor === "string"
      ? requestedCursor
      : savedState && !savedState.complete
        ? savedState.last_cursor
        : null;
    const stripePage = await stripeRequest<StripeInvoicePage>("invoices", {
      method: "GET",
      params: {
        limit: String(stripePageSize),
        ...(typeof startingAfter === "string" ? { starting_after: startingAfter } : {}),
      },
    });
    if (!isRecord(stripePage) || !Array.isArray(stripePage.data) ||
        typeof stripePage.has_more !== "boolean") {
      throw new Error("Stripe returned an invalid invoice page.");
    }

    const snapshots = stripePage.data.map(parseStripeInvoice);
    const lastInvoice = snapshots[snapshots.length - 1];
    const nextCursor = stripePage.has_more ? lastInvoice?.id ?? null : null;
    if (stripePage.has_more && !nextCursor) {
      throw new Error("Stripe indicated another invoice page without returning a page cursor.");
    }

    const syncResult = await withSaasPlatformAdmin(user.id, async () => {
      const { customerIds, subscriptionIds } = invoiceIds(snapshots);
      const associations = customerIds.length || subscriptionIds.length
        ? await saasQuery<{
          organization_id: string;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
        }>(
          `SELECT organization_id, stripe_customer_id, stripe_subscription_id
           FROM subscriptions
           WHERE stripe_customer_id = ANY($1::text[])
              OR stripe_subscription_id = ANY($2::text[])`,
          [customerIds, subscriptionIds]
        )
        : { rows: [] as Array<{
          organization_id: string;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
        }> };
      const byCustomer = new Map<string, string>();
      const bySubscription = new Map<string, string>();
      for (const association of associations.rows) {
        if (association.stripe_customer_id) {
          byCustomer.set(association.stripe_customer_id, association.organization_id);
        }
        if (association.stripe_subscription_id) {
          bySubscription.set(association.stripe_subscription_id, association.organization_id);
        }
      }

      const eventCreated = Math.floor(Date.now() / 1000);
      const mapped = snapshots.flatMap((invoice) => {
        const organizationId = (invoice.subscriptionId
          ? bySubscription.get(invoice.subscriptionId)
          : undefined) ?? (invoice.customerId ? byCustomer.get(invoice.customerId) : undefined);
        return organizationId
          ? [{ invoice, organizationId, eventCreated, paymentFailedAt: null }]
          : [];
      });
      const synced = await persistTenantStripeInvoices(mapped);
      await saasQuery(
        `INSERT INTO platform_billing_invoice_sync_state(id, last_cursor, complete, updated_at)
         VALUES (1, $1, $2, now())
         ON CONFLICT (id) DO UPDATE SET
           last_cursor = EXCLUDED.last_cursor,
           complete = EXCLUDED.complete,
           updated_at = now()`,
        [nextCursor, !stripePage.has_more]
      );
      await saasQuery(
        `INSERT INTO platform_admin_audit_events(
           actor_user_id, action, resource_type, resource_id, metadata
         ) VALUES ($1, 'platform.billing.invoices_synced', 'stripe_invoice_page', $2, $3::jsonb)`,
        [
          user.id,
          startingAfter ?? "first",
          JSON.stringify({
            returned: snapshots.length,
            synced,
            unrelated: snapshots.length - mapped.length,
            hasMore: stripePage.has_more,
          }),
        ]
      );
      return { synced, unrelated: snapshots.length - mapped.length };
    });

    return NextResponse.json({
      ...syncResult,
      hasMore: stripePage.has_more,
      nextCursor,
    }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof StripeConfigurationError) return fail(503, error.message);
    if (error instanceof StripeApiError) {
      return fail(502, `Stripe invoice import failed: ${error.message}`);
    }
    if (isPendingPlatformMigration(error)) {
      return fail(503, "Super Admin database migration is pending. Run npm run db:migrate.");
    }
    console.error("[saas super-admin invoices POST] request failed:", error);
    return fail(500, "We could not import Stripe invoices.");
  }
}
