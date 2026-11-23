DROP POLICY IF EXISTS public_read ON storefronts;
CREATE POLICY public_read ON storefronts
  FOR SELECT USING (published = true);

DROP POLICY IF EXISTS public_read ON stores;
CREATE POLICY public_read ON stores
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM storefronts fs
      WHERE fs.organization_id = stores.organization_id
        AND fs.store_id = stores.id
        AND fs.published = true
    )
  );

DROP POLICY IF EXISTS public_read ON store_locations;
CREATE POLICY public_read ON store_locations
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM storefronts fs
      WHERE fs.organization_id = store_locations.organization_id
        AND fs.store_id = store_locations.store_id
        AND fs.published = true
        AND COALESCE(fs.settings->'locationIds', '[]'::jsonb)
          @> to_jsonb(store_locations.id)
    )
  );

DROP POLICY IF EXISTS public_read ON products;
CREATE POLICY public_read ON products
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM storefronts fs
      WHERE fs.organization_id = products.organization_id
        AND fs.store_id = products.store_id
        AND fs.published = true
    )
  );

DROP POLICY IF EXISTS public_read ON product_variants;
CREATE POLICY public_read ON product_variants
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM storefronts fs
      WHERE fs.organization_id = product_variants.organization_id
        AND fs.store_id = product_variants.store_id
        AND fs.published = true
    )
  );

DROP POLICY IF EXISTS public_read ON inventory_balances;
CREATE POLICY public_read ON inventory_balances
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM storefronts fs
      WHERE fs.organization_id = inventory_balances.organization_id
        AND fs.store_id = inventory_balances.store_id
        AND fs.published = true
        AND COALESCE(fs.settings->'locationIds', '[]'::jsonb)
          @> to_jsonb(inventory_balances.location_id)
    )
  );
