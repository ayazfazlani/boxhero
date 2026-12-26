import { saasQuery } from "@/lib/saas-db";

export type StripeInvoiceSnapshot = {
  id: string;
  customerId: string | null;
  subscriptionId: string | null;
  number: string | null;
  status: "draft" | "open" | "paid" | "uncollectible" | "void";
  currency: string;
  amountDue: number;
  amountPaid: number;
  amountRemaining: number;
  attemptCount: number;
  createdAt: Date;
  finalizedAt: Date | null;
  paidAt: Date | null;
  dueDate: Date | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  billingReason: string | null;
};

export type TenantStripeInvoice = {
  invoice: StripeInvoiceSnapshot;
  organizationId: string;
  eventCreated: number;
  paymentFailedAt: Date | null;
};

const invoiceStatuses = ["draft", "open", "paid", "uncollectible", "void"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stripeId(value: unknown): string | null {
  if (typeof value === "string" && value) return value;
  if (isRecord(value) && typeof value.id === "string" && value.id) return value.id;
  return null;
}

function requiredAmount(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Stripe invoice ${field} is invalid.`);
  }
  return value;
}

function optionalCount(value: unknown, field: string): number {
  if (value === undefined || value === null) return 0;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Stripe invoice ${field} is invalid.`);
  }
  return value;
}

function epochDate(value: unknown, field: string): Date | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Stripe invoice ${field} is invalid.`);
  }
  const date = new Date(value * 1000);
  if (Number.isNaN(date.getTime())) throw new Error(`Stripe invoice ${field} is invalid.`);
  return date;
}

function optionalText(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new Error(`Stripe invoice ${field} is invalid.`);
  return value;
}

export function parseStripeInvoice(value: unknown): StripeInvoiceSnapshot {
  if (!isRecord(value) || typeof value.id !== "string" || !/^in_[A-Za-z0-9]+$/.test(value.id)) {
    throw new Error("Stripe invoice ID is invalid.");
  }
  if (typeof value.status !== "string" ||
      !invoiceStatuses.includes(value.status as StripeInvoiceSnapshot["status"])) {
    throw new Error("Stripe invoice status is invalid.");
  }
  if (typeof value.currency !== "string" || !/^[a-z]{3}$/i.test(value.currency)) {
    throw new Error("Stripe invoice currency is invalid.");
  }
  const createdAt = epochDate(value.created, "creation date");
  if (!createdAt) throw new Error("Stripe invoice creation date is missing.");

  const transitions = isRecord(value.status_transitions) ? value.status_transitions : {};
  const parent = isRecord(value.parent) ? value.parent : {};
  const subscriptionDetails = isRecord(parent.subscription_details)
    ? parent.subscription_details
    : {};

  return {
    id: value.id,
    customerId: stripeId(value.customer),
    subscriptionId: stripeId(value.subscription) ?? stripeId(subscriptionDetails.subscription),
    number: optionalText(value.number, "number"),
    status: value.status as StripeInvoiceSnapshot["status"],
    currency: value.currency.toLowerCase(),
    amountDue: requiredAmount(value.amount_due, "amount due"),
    amountPaid: requiredAmount(value.amount_paid, "amount paid"),
    amountRemaining: requiredAmount(value.amount_remaining, "amount remaining"),
    attemptCount: optionalCount(value.attempt_count, "attempt count"),
    createdAt,
    finalizedAt: epochDate(transitions.finalized_at, "finalized date"),
    paidAt: epochDate(transitions.paid_at, "paid date"),
    dueDate: epochDate(value.due_date, "due date"),
    periodStart: epochDate(value.period_start, "period start"),
    periodEnd: epochDate(value.period_end, "period end"),
    billingReason: optionalText(value.billing_reason, "billing reason"),
  };
}

export async function persistTenantStripeInvoices(rows: TenantStripeInvoice[]) {
  if (!rows.length) return 0;

  const values: unknown[] = [];
  const valueGroups = rows.map(({ invoice, organizationId, eventCreated, paymentFailedAt }, rowIndex) => {
    const offset = rowIndex * 20;
    values.push(
      invoice.id,
      organizationId,
      invoice.customerId,
      invoice.subscriptionId,
      invoice.number,
      invoice.status,
      invoice.currency,
      invoice.amountDue,
      invoice.amountPaid,
      invoice.amountRemaining,
      invoice.attemptCount,
      paymentFailedAt,
      invoice.createdAt,
      invoice.finalizedAt,
      invoice.paidAt,
      invoice.dueDate,
      invoice.periodStart,
      invoice.periodEnd,
      invoice.billingReason,
      eventCreated
    );
    return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5},
             $${offset + 6}, $${offset + 7}, $${offset + 8}, $${offset + 9}, $${offset + 10},
             $${offset + 11}, $${offset + 12}, $${offset + 13}, $${offset + 14}, $${offset + 15},
             $${offset + 16}, $${offset + 17}, $${offset + 18}, $${offset + 19}, $${offset + 20})`;
  });

  const result = await saasQuery(
    `INSERT INTO platform_billing_invoices(
       stripe_invoice_id, organization_id, stripe_customer_id, stripe_subscription_id,
       invoice_number, status, currency, amount_due, amount_paid, amount_remaining,
       attempt_count, last_payment_failed_at, created_at_stripe, finalized_at, paid_at,
       due_date, period_start, period_end, billing_reason, stripe_event_created
     ) VALUES ${valueGroups.join(",")}
     ON CONFLICT (stripe_invoice_id) DO UPDATE SET
       organization_id = EXCLUDED.organization_id,
       stripe_customer_id = EXCLUDED.stripe_customer_id,
       stripe_subscription_id = EXCLUDED.stripe_subscription_id,
       invoice_number = EXCLUDED.invoice_number,
       status = EXCLUDED.status,
       currency = EXCLUDED.currency,
       amount_due = EXCLUDED.amount_due,
       amount_paid = EXCLUDED.amount_paid,
       amount_remaining = EXCLUDED.amount_remaining,
       attempt_count = EXCLUDED.attempt_count,
       last_payment_failed_at = COALESCE(
         EXCLUDED.last_payment_failed_at,
         platform_billing_invoices.last_payment_failed_at
       ),
       created_at_stripe = EXCLUDED.created_at_stripe,
       finalized_at = EXCLUDED.finalized_at,
       paid_at = EXCLUDED.paid_at,
       due_date = EXCLUDED.due_date,
       period_start = EXCLUDED.period_start,
       period_end = EXCLUDED.period_end,
       billing_reason = EXCLUDED.billing_reason,
       stripe_event_created = EXCLUDED.stripe_event_created,
       updated_at = now()
     WHERE platform_billing_invoices.stripe_event_created <= EXCLUDED.stripe_event_created`,
    values
  );
  return result.rowCount ?? 0;
}
