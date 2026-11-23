ALTER TABLE products
  ADD COLUMN IF NOT EXISTS category_name TEXT;

CREATE TABLE IF NOT EXISTS product_categories (
  organization_id BIGINT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  store_id BIGINT NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, store_id, name),
  FOREIGN KEY (organization_id, store_id) REFERENCES stores(organization_id, id) ON DELETE CASCADE
);

ALTER TABLE product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_categories FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON product_categories;
CREATE POLICY tenant_isolation ON product_categories
  USING (organization_id = nullif(current_setting('app.tenant_id', true), '')::bigint OR saas_is_platform_admin())
  WITH CHECK (organization_id = nullif(current_setting('app.tenant_id', true), '')::bigint OR saas_is_platform_admin());

