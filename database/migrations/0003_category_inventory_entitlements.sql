CREATE UNIQUE INDEX product_variants_store_barcode_uq
  ON product_variants(organization_id, store_id, lower(barcode))
  WHERE barcode IS NOT NULL;
CREATE INDEX product_variants_barcode_lookup_idx
  ON product_variants(organization_id, store_id, lower(barcode))
  WHERE barcode IS NOT NULL AND active = true;

ALTER TABLE electronics_product_details
  ADD COLUMN model_number TEXT;

ALTER TABLE pharmacy_product_details
  ADD COLUMN strength TEXT,
  ADD COLUMN manufacturer TEXT;

CREATE TABLE general_retail_product_details (
  organization_id BIGINT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  store_id BIGINT NOT NULL,
  product_id BIGINT NOT NULL,
  department TEXT,
  unit_of_measure TEXT,
  reorder_level NUMERIC(19, 4) CHECK (reorder_level >= 0),
  PRIMARY KEY (organization_id, store_id, product_id),
  FOREIGN KEY (organization_id, store_id, product_id)
    REFERENCES products(organization_id, store_id, id) ON DELETE CASCADE
);

CREATE TABLE mobile_product_details (
  organization_id BIGINT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  store_id BIGINT NOT NULL,
  product_id BIGINT NOT NULL,
  manufacturer TEXT,
  model TEXT,
  device_type TEXT,
  item_condition TEXT CHECK (item_condition IN ('new', 'used', 'refurbished')),
  warranty_months INTEGER CHECK (warranty_months >= 0),
  PRIMARY KEY (organization_id, store_id, product_id),
  FOREIGN KEY (organization_id, store_id, product_id)
    REFERENCES products(organization_id, store_id, id) ON DELETE CASCADE
);

CREATE TABLE hotel_product_details (
  organization_id BIGINT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  store_id BIGINT NOT NULL,
  product_id BIGINT NOT NULL,
  department TEXT,
  service_type TEXT,
  capacity INTEGER CHECK (capacity IS NULL OR capacity > 0),
  nightly_rate NUMERIC(19, 4) CHECK (nightly_rate IS NULL OR nightly_rate >= 0),
  PRIMARY KEY (organization_id, store_id, product_id),
  FOREIGN KEY (organization_id, store_id, product_id)
    REFERENCES products(organization_id, store_id, id) ON DELETE CASCADE
);

CREATE TABLE other_product_details (
  organization_id BIGINT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  store_id BIGINT NOT NULL,
  product_id BIGINT NOT NULL,
  product_type TEXT,
  unit_of_measure TEXT,
  PRIMARY KEY (organization_id, store_id, product_id),
  FOREIGN KEY (organization_id, store_id, product_id)
    REFERENCES products(organization_id, store_id, id) ON DELETE CASCADE
);

INSERT INTO plan_features(plan_id, feature_key, enabled)
SELECT id, 'barcode_scanning', key <> 'starter' FROM plans
ON CONFLICT (plan_id, feature_key) DO NOTHING;

INSERT INTO plan_features(plan_id, feature_key, enabled)
SELECT id, 'public_store', key <> 'starter' FROM plans
ON CONFLICT (plan_id, feature_key) DO NOTHING;

DO $$
DECLARE
  table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'general_retail_product_details', 'mobile_product_details',
    'hotel_product_details', 'other_product_details'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (organization_id = nullif(current_setting(''app.tenant_id'', true), '''')::bigint OR saas_is_platform_admin()) WITH CHECK (organization_id = nullif(current_setting(''app.tenant_id'', true), '''')::bigint OR saas_is_platform_admin())',
      table_name
    );
  END LOOP;
END
$$;
