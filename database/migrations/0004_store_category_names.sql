ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS category_name TEXT;

ALTER TABLE stores
  ADD COLUMN IF NOT EXISTS category_name TEXT;

UPDATE organizations
SET category_name = CASE business_category
  WHEN 'general_retail' THEN 'General retail'
  WHEN 'clothing' THEN 'Clothing & fashion'
  WHEN 'electronics' THEN 'Electronics'
  WHEN 'mobile' THEN 'Mobile shop & services'
  WHEN 'pharmacy' THEN 'Pharmacy'
  WHEN 'hotel' THEN 'Hotel & hospitality'
  ELSE 'Other'
END
WHERE category_name IS NULL;

UPDATE stores
SET category_name = CASE business_category
  WHEN 'general_retail' THEN 'General retail'
  WHEN 'clothing' THEN 'Clothing & fashion'
  WHEN 'electronics' THEN 'Electronics'
  WHEN 'mobile' THEN 'Mobile shop & services'
  WHEN 'pharmacy' THEN 'Pharmacy'
  WHEN 'hotel' THEN 'Hotel & hospitality'
  ELSE 'Other'
END
WHERE category_name IS NULL;

