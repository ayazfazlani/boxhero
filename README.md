# POS for Shops — Next.js

This is the Next.js replacement for the Laravel stock-management application. The original inventory database remains untouched during the SaaS rollout.

## Features

- Existing inventory workflows and authentication
- SaaS platform database foundation for organizations, stores, locations, roles, plan entitlements, subscriptions, storefronts, catalog, orders, and inventory
- Category-specific product details for general retail, clothing, electronics, mobile shops, pharmacies, hotels, and other businesses
- Plan-gated product barcodes and stock-in/stock-out scanning (USB/Bluetooth scanners and supported device cameras)
- Inventory analytics for estimated sales, cost of goods sold, stock cover, and inventory turnover
- Currency selection and plan-gated public-store configuration with location selection
- Public storefronts support tenant-uploaded logo/banner images and optional website/social links; image uploads require the Cloudinary credentials in `.env.local`
- PostgreSQL row-level security policies on tenant-owned platform tables

## Requirements and startup

- Node.js 22.5 or later
- PostgreSQL for the SaaS platform database

Create a local environment file and generate a private session secret:

```sh
cp .env.example .env.local
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Set the generated value as `SESSION_SECRET` in `.env.local`. Provision a **new, dedicated PostgreSQL database**. Set `SAAS_DATABASE_URL` to a least-privilege application role and `SAAS_MIGRATIONS_DATABASE_URL` to a separate schema-owner role. Do not reuse the existing inventory database URL.

Install dependencies and run the app:

```sh
npm install
npm run dev
```

### SaaS database foundation

The initial schema migration is versioned, checksummed, and run in a transaction under a PostgreSQL advisory lock. It refuses to fall back to `DATABASE_URL` if the dedicated URL is missing.

```sh
npm run db:migrate
```

The migration runner loads `.env.local` and reads only `SAAS_MIGRATIONS_DATABASE_URL`. Application requests use `SAAS_DATABASE_URL`; do not run the app with the schema-owner role. After setting both URLs, run `npm run db:migrate` from `next-app`.

### Platform Super Admin

The platform Super Admin is separate from tenant-owned roles and has its own standalone interface at `/platform-admin`, outside the tenant workspace sidebar. In development, set `SAAS_SUPER_ADMIN_EMAILS` to a comma-separated list of verified SaaS account emails in `.env.local`; restart the app after changing environment settings. This allowlist is ignored in production, where verified users' access is read from the `platform_admins` table.

Before using the panel, run `npm run db:migrate` with `SAAS_MIGRATIONS_DATABASE_URL` set to the schema-owner PostgreSQL URL. Migration `0002_platform_admin_rls.sql` adds the audited platform-admin table and explicit RLS checks for cross-tenant operations. In production, bootstrap the first verified administrator by inserting their `users.id` into `platform_admins` using a controlled database-owner operation. Once signed in, administrators can grant or revoke Super Admin access for verified accounts from Platform Admin → Users; changes are audited, self-revocation and removal of the last database administrator are blocked. Never grant access based on a request parameter or tenant role.

The panel provides tenant and subscription-record management, public plan names, descriptions, prices, feature entitlements and Stripe price-ID mappings, tenant usage, and an admin audit log. Active plans and their enabled features are shown on the public homepage and pricing page; update plans from Platform Admin → Plans & pricing. Tenants with `billing.manage` can use `/app/billing` for plan selection, Stripe Checkout, payment-method management, end-of-period cancellation/resumption, and invoice history. Platform subscription, entitlement, and tenant invoice records are synchronized by signed Stripe webhooks. Super Admin → Billing overview shows paid tenants, trialing/active subscriptions, invoice history, and totals grouped by currency; use **Import existing Stripe invoices** to backfill invoice history. Tenant business names and optional logo URLs are shown in the workspace sidebar.

To enable live billing, configure `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and the public `APP_URL` in the server environment. Create active recurring monthly/yearly Stripe prices, then map their `price_...` IDs to the matching plan/currency/interval in Platform Admin → Plans & pricing. Configure the Stripe webhook endpoint to the canonical `https://<your-app-host>/api/saas/billing/webhook` URL (without a redirect) and subscribe to `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.created`, `invoice.updated`, `invoice.finalized`, `invoice.paid`, `invoice.payment_failed`, `invoice.payment_action_required`, `invoice.payment_succeeded`, `invoice.voided`, and `invoice.marked_uncollectible`. Configure the Stripe customer portal in Stripe to allow payment-method updates and plan changes. For local testing, use Stripe test-mode keys and forward the listed events to the local webhook endpoint using Stripe CLI. Never put Stripe secrets in client-side environment variables or commit them. Run `npm run db:migrate` before deploying so the latest migrations, including `0023_platform_billing_invoices.sql`, are applied.

#### Test Stripe before going live

1. In the Stripe Dashboard, switch to **Test mode** and create a product with at least one recurring monthly or yearly price. Copy the price ID (`price_...`).
2. In `.env.local`, set `STRIPE_SECRET_KEY` to the test-mode secret key (`sk_test_...`) and `APP_URL=http://localhost:3000`. Keep these values server-side; do not use `NEXT_PUBLIC_` variables.
3. Configure your SaaS database and run `npm run db:migrate`. Set `SAAS_SUPER_ADMIN_EMAILS` to your verified development account, restart the app, then open Platform Admin → Plans & pricing. Add or edit a plan and map the Stripe price ID to the matching currency and monthly/yearly interval.
4. Install and authenticate Stripe CLI, then run this in a separate terminal while testing:

   ```sh
   stripe listen --forward-to localhost:3000/api/saas/billing/webhook
   ```

   Copy the `whsec_...` value printed by the CLI into `.env.local` as `STRIPE_WEBHOOK_SECRET`, then restart the app. Keep `stripe listen` running; its signing secret is for this local listener and is not the same as a Dashboard webhook secret.
5. Sign in as a tenant user with billing permission, open `/app/billing`, and start checkout. Use Stripe's test card `4242 4242 4242 4242`, any future expiry date, and any CVC. Confirm the subscription and invoice appear in the app after the webhook is delivered. Also test cancellation and resumption from the billing page.

For production, complete Stripe account activation, switch to **Live mode**, and create/map the live recurring prices separately (live `price_...` IDs differ from test IDs). Set the live `sk_live_...` key, `APP_URL` to your HTTPS production origin, and the live webhook signing secret in the production server environment. Create a live webhook endpoint at the canonical `https://<your-app-host>/api/saas/billing/webhook` URL with the events listed above, enable the customer portal in live mode, and run migrations before deploying. Do not copy test keys, webhook secrets, or price IDs into production.

The public feature pages are available at `/features/{feature}` and are included in the XML sitemap.

If PostgreSQL is not installed yet, start a local PostgreSQL server or container and create a dedicated SaaS database first. The app cannot save signup accounts until PostgreSQL is running and `npm run db:migrate` has completed. Signup will show an explicit “Account not created” message when this setup is missing.

**This is not a production cutover.** The SaaS workspace uses its own tenant-aware authentication and API routes, while the original inventory application and its `DATABASE_URL` remain separate. Keep the existing inventory database unchanged until a planned migration and production cutover are completed. Migration `0003_category_inventory_entitlements.sql` adds store-category detail tables, barcode indexes, and the barcode/public-store plan entitlements.

The public-store settings currently save a tenant's storefront slug, publication flag, and allowed locations. Customer-facing catalog pages, online checkout, payment processing, and order fulfillment are not implemented. Analytics are estimates based on recorded sale movements and current variant prices/costs, not accounting reports. The currency picker is a curated list of common currencies rather than a complete ISO catalog.

### Existing administrator bootstrap

```sh
npm run create-admin
```

The existing administrator bootstrap belongs to the current inventory schema and is not part of the new SaaS onboarding flow yet.

## Email setup

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` in `.env.local` to enable invitations and password-reset links.

## SaaS account signup

Visit `/register` to create a business account with your name, email, password and confirmation, business category, and requested tenant subdomain. The success screen confirms account creation and shows the chosen subdomain. Email verification is required before SaaS sign-in; sign-in uses only email and password.

In development (`NODE_ENV` is not `production`), signup verifies and activates the account in the same database transaction and signs the new owner in immediately, so SMTP is not required for local testing. Production continues to require email verification.

## Validation

```sh
npm test
npx tsc --noEmit
npm run build
```
