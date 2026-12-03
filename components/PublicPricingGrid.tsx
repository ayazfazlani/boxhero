"use client";

import Link from "next/link";
import { useState } from "react";
import { IconCheck } from "@/components/icons/PublicIcons";
import type { PublicPlan, PublicPlanFeature } from "@/lib/public-plans";

const featureNames: Record<string, { label: string; unit?: string }> = {
  stores: { label: "Stores", unit: "stores" },
  members: { label: "Team members", unit: "team members" },
  products: { label: "Products", unit: "products" },
  locations: { label: "Inventory locations", unit: "locations" },
  barcode_scanning: { label: "Barcode scanning" },
  public_store: { label: "Public online storefront" },
};

function describeFeature(feature: PublicPlanFeature): string | null {
  if (!feature.enabled) return null;
  const info = featureNames[feature.key];
  if (!info) return null;
  if (!info.unit) return info.label;
  if (feature.limit === null) return `Unlimited ${info.unit}`;
  return `Up to ${new Intl.NumberFormat().format(Number(feature.limit))} ${info.unit}`;
}

function formattedPrice(amount: number, currency: string): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function PublicPricingGrid({
  plans,
  loadError = false,
}: {
  plans: PublicPlan[];
  loadError?: boolean;
}) {
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const hasYearlyPrices = plans.some((plan) => plan.yearlyPrice !== null);

  if (!plans.length) {
    return (
      <p className="public-pricing-empty" role="status">
        {loadError
          ? "Plans are temporarily unavailable. Please try again later."
          : "No plans are currently available. Please contact us for details."}
      </p>
    );
  }

  return (
    <>
      {hasYearlyPrices && (
        <div className="public-pricing-toggle" aria-label="Billing period">
          <button
            type="button"
            className={billingCycle === "monthly" ? "active" : ""}
            aria-pressed={billingCycle === "monthly"}
            onClick={() => setBillingCycle("monthly")}
          >
            Monthly billing
          </button>
          <button
            type="button"
            className={billingCycle === "yearly" ? "active" : ""}
            aria-pressed={billingCycle === "yearly"}
            onClick={() => setBillingCycle("yearly")}
          >
            Yearly billing
          </button>
        </div>
      )}
      <div className="public-pricing-grid">
        {plans.map((plan) => {
          const amount = billingCycle === "yearly" ? plan.yearlyPrice : plan.monthlyPrice;
          const features = plan.features.map(describeFeature).filter((label): label is string => label !== null);
          return (
            <article
              className={`public-pricing-card${plan.featured ? " popular" : ""}`}
              key={plan.key}
            >
              {plan.featured && <div className="popular-badge">Recommended</div>}
              <div className="pricing-card-head">
                <h3>{plan.name}</h3>
                <p>{plan.description}</p>
                <div className="pricing-price">
                  <strong>{amount === null ? "Contact us" : formattedPrice(amount, plan.currency)}</strong>
                  {amount !== null && <small>/{billingCycle === "yearly" ? "year" : "month"}</small>}
                </div>
              </div>
              <ul className="pricing-features">
                {features.map((feature) => (
                  <li key={feature}><IconCheck size={16} /> {feature}</li>
                ))}
              </ul>
              <Link
                href="/register"
                className={`${plan.featured ? "public-btn-primary" : "public-btn-secondary"} full-width`}
              >
                {amount === 0 ? "Get Started Free" : `Choose ${plan.name}`}
              </Link>
            </article>
          );
        })}
      </div>
    </>
  );
}
