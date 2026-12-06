DROP POLICY IF EXISTS tenant_isolation ON subscriptions;
CREATE POLICY tenant_isolation ON subscriptions
  USING (
    organization_id = nullif(current_setting('app.tenant_id', true), '')::bigint
    OR saas_is_platform_admin()
    OR current_setting('app.stripe_webhook_verified', true) = 'true'
  )
  WITH CHECK (
    organization_id = nullif(current_setting('app.tenant_id', true), '')::bigint
    OR saas_is_platform_admin()
    OR current_setting('app.stripe_webhook_verified', true) = 'true'
  );
