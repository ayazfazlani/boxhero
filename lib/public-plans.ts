import { saasQuery } from "@/lib/saas-db";

export type PublicPlanFeature = {
  key: string;
  enabled: boolean;
  limit: number | string | null;
};

export type PublicPlan = {
  key: string;
  name: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number | null;
  currency: string;
  featured: boolean;
  features: PublicPlanFeature[];
};

export async function getPublicPlans(): Promise<PublicPlan[]> {
  const result = await saasQuery<{
    key: string;
    name: string;
    description: string;
    monthly_price: string | number;
    yearly_price: string | number | null;
    currency: string;
    featured: boolean;
    features: PublicPlanFeature[];
  }>(
    `SELECT p.key, p.name, p.description, p.monthly_price, p.yearly_price,
            p.currency, p.featured,
            COALESCE(
              jsonb_agg(jsonb_build_object(
                'key', pf.feature_key, 'enabled', pf.enabled, 'limit', pf.limit_value
              ) ORDER BY pf.feature_key) FILTER (WHERE pf.feature_key IS NOT NULL),
              '[]'::jsonb
            ) AS features
     FROM plans p
     LEFT JOIN plan_features pf ON pf.plan_id = p.id
     WHERE p.active = true
     GROUP BY p.id
     ORDER BY p.sort_order, p.id`
  );

  return result.rows.map((plan) => ({
    key: plan.key,
    name: plan.name,
    description: plan.description,
    monthlyPrice: Number(plan.monthly_price),
    yearlyPrice: plan.yearly_price === null ? null : Number(plan.yearly_price),
    currency: plan.currency.trim(),
    featured: plan.featured,
    features: plan.features,
  }));
}
