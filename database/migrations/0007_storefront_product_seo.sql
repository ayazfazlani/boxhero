ALTER TABLE storefronts
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS seo_title TEXT,
  ADD COLUMN IF NOT EXISTS seo_description TEXT,
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS banner_url TEXT;

UPDATE storefronts
SET name = COALESCE(name, (
  SELECT s.name FROM stores s
  WHERE s.organization_id = storefronts.organization_id AND s.id = storefronts.store_id
))
WHERE name IS NULL;

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS public_published BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_slug TEXT,
  ADD COLUMN IF NOT EXISTS public_description TEXT,
  ADD COLUMN IF NOT EXISTS seo_title TEXT,
  ADD COLUMN IF NOT EXISTS seo_description TEXT,
  ADD COLUMN IF NOT EXISTS featured_image_url TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS products_public_slug_uq
  ON products(organization_id, store_id, lower(public_slug))
  WHERE public_slug IS NOT NULL;

DROP POLICY IF EXISTS public_read ON products;
CREATE POLICY public_read ON products
  FOR SELECT USING (
    public_published = true
    AND EXISTS (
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
      SELECT 1 FROM products p
      JOIN storefronts fs ON fs.organization_id = p.organization_id
        AND fs.store_id = p.store_id
      WHERE p.organization_id = product_variants.organization_id
        AND p.store_id = product_variants.store_id
        AND p.id = product_variants.product_id
        AND p.public_published = true
        AND fs.published = true
    )
  );
