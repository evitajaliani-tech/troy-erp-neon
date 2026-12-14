-- TROY ERP Shopee ID Income Mapping v2
-- Run inside a transaction on Preview first.
-- V1 is retired (not physically deleted), so historical audit remains possible.
-- Mapping rule effective date denotes the mapping release, NOT order creation month.
INSERT INTO erp.marketplace_finance_mapping_rules
(marketplace,source_header,source_header_key,normalized_key,finance_group,
 record_kind,effective_from,effective_to,status,version_number,notes)
SELECT marketplace,source_header,source_header_key,normalized_key,
  CASE
    WHEN normalized_key='fee_shipping_xtra_legacy' THEN 'SHIPPING_XTRA'
    ELSE finance_group
  END,
  record_kind,DATE '2026-12-14',NULL,'ACTIVE',2,
  'Header-based mapping v2. XTRA disclosed separately. Order-created month remains reporting period.'
FROM erp.marketplace_finance_mapping_rules
WHERE marketplace='SHOPEE_ID' AND version_number=1
ON CONFLICT (marketplace,record_kind,source_header_key,effective_from)
DO UPDATE SET
  finance_group=EXCLUDED.finance_group,
  normalized_key=EXCLUDED.normalized_key,
  version_number=2,
  status='ACTIVE',
  effective_to=NULL,
  notes=EXCLUDED.notes,
  updated_at=NOW();

UPDATE erp.marketplace_finance_mapping_rules
SET status='RETIRED',
    effective_to=LEAST(COALESCE(effective_to,DATE '2026-12-13'),DATE '2026-12-13'),
    updated_at=NOW(),
    notes=COALESCE(notes,'')||' | Retired by v2; retained for audit.'
WHERE marketplace='SHOPEE_ID' AND version_number=1 AND status='ACTIVE';

-- Verification:
-- SELECT version_number,status,COUNT(*)
-- FROM erp.marketplace_finance_mapping_rules
-- WHERE marketplace='SHOPEE_ID'
-- GROUP BY 1,2 ORDER BY 1,2;
