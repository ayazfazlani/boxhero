ALTER TABLE plans
  ADD COLUMN description TEXT NOT NULL DEFAULT '',
  ADD COLUMN monthly_price NUMERIC(10, 2) NOT NULL DEFAULT 0
    CHECK (monthly_price >= 0),
  ADD COLUMN yearly_price NUMERIC(10, 2)
    CHECK (yearly_price IS NULL OR yearly_price >= 0),
  ADD COLUMN currency CHAR(3) NOT NULL DEFAULT 'USD'
    CHECK (currency ~ '^[A-Z]{3}$'),
  ADD COLUMN featured BOOLEAN NOT NULL DEFAULT false;

UPDATE plans
SET description = CASE key
      WHEN 'starter' THEN 'Everything you need to run your first store.'
      WHEN 'growth' THEN 'For growing retailers scaling across multiple branches.'
      WHEN 'business' THEN 'Enterprise power for large chains and wholesalers.'
      ELSE description
    END,
    monthly_price = CASE key
      WHEN 'starter' THEN 0
      WHEN 'growth' THEN 19
      WHEN 'business' THEN 49
      ELSE monthly_price
    END,
    yearly_price = CASE key
      WHEN 'starter' THEN 0
      WHEN 'growth' THEN 180
      WHEN 'business' THEN 468
      ELSE yearly_price
    END,
    featured = key = 'growth';
