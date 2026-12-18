UPDATE subscriptions AS subscription
SET status = 'active',
    current_period_start = COALESCE(subscription.current_period_start, now()),
    current_period_end = NULL,
    updated_at = now()
FROM plans AS plan
WHERE subscription.plan_id = plan.id
  AND plan.key = 'starter'
  AND subscription.status IN ('trialing', 'incomplete')
  AND subscription.stripe_subscription_id IS NULL;
