INSERT INTO roles(organization_id, name, description)
SELECT o.id, 'Viewer', 'Read-only access to stores, products, inventory, and orders'
FROM organizations o
WHERE NOT EXISTS (
  SELECT 1 FROM roles r
  WHERE r.organization_id = o.id AND lower(r.name) = 'viewer'
)
ON CONFLICT (organization_id, name) DO NOTHING;

INSERT INTO role_permissions(organization_id, role_id, permission_id)
SELECT r.organization_id, r.id, p.id
FROM roles r
JOIN permissions p ON p.key IN (
  'stores.read',
  'catalog.read',
  'inventory.read',
  'orders.read'
)
WHERE lower(r.name) = 'viewer'
ON CONFLICT (organization_id, role_id, permission_id) DO NOTHING;
