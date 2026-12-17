-- Derived reporting snapshots only. Master and finance remain untouched.
-- The trigger body uses PostgreSQL octal escapes for its internal statement separators.
CREATE OR REPLACE FUNCTION erp.marketplace_kpi_monthly_source(p_from timestamp,p_to timestamp,p_channels text[])
RETURNS TABLE (
 period date, channel_code text, reason text, orders bigint, units bigint, unit_order_ids bigint,
 completed bigint, completed_order_ids bigint, cancelled bigint, cancelled_order_ids bigint,
 return_units bigint, return_full bigint, full_order_ids bigint, return_partial bigint, partial_order_ids bigint,
 in_process bigint, pending_order_ids bigint, unverified_units bigint, unverified_order_ids bigint, invalid_orders bigint
) LANGUAGE sql STABLE AS $report$
WITH sho_per_order AS (
 SELECT date_trunc('month',o.ordered_at)::date AS period, 'SHOPEE_ID'::text AS channel_code,
 COALESCE(o.cancellation_reason,'') AS reason, o.order_no, o.source_status,
 COALESCE(SUM(i.quantity),0)::bigint AS units,
 COALESCE(SUM(CASE WHEN i.returned_quantity>0 AND cs.case_status IN ('permintaan disetujui','masalah diselesaikan') THEN LEAST(i.returned_quantity,COALESCE(i.quantity,0)) ELSE 0 END),0)::bigint AS approved,
 COALESCE(SUM(CASE WHEN i.returned_quantity>0 AND cs.case_status IN ('pengembalian sedang diproses','pengembalian diproses','permintaan menunggu') THEN LEAST(i.returned_quantity,COALESCE(i.quantity,0)) ELSE 0 END),0)::bigint AS processing,
 COALESCE(SUM(CASE WHEN i.returned_quantity>0 AND cs.case_status NOT IN ('permintaan disetujui','masalah diselesaikan','pengembalian sedang diproses','pengembalian diproses','permintaan menunggu','ditolak','permintaan ditolak','pengajuan ditolak','tidak disetujui','gagal') THEN i.returned_quantity ELSE 0 END),0)::bigint AS review
 FROM erp.shopee_id_orders o
 LEFT JOIN erp.shopee_id_order_items i ON i.order_no=o.order_no
 CROSS JOIN LATERAL (SELECT lower(btrim(coalesce(nullif(btrim(i.source_return_status),''),nullif(btrim(o.cancellation_return_status),''),''))) AS case_status) cs
 WHERE 'SHOPEE_ID'=ANY(p_channels) AND o.ordered_at>=p_from AND o.ordered_at<p_to
 GROUP BY 1,2,3,o.order_no,o.source_status
), tt_per_order AS (
 SELECT date_trunc('month',o.source_order_created_at)::date AS period,o.channel_code,
 COALESCE(o.cancellation_reason,'') AS reason,o.order_no,
 COALESCE(SUM(c.source_quantity),0)::bigint AS units,
 COALESCE(SUM(c.finished_units),0)::bigint AS completed,
 COALESCE(SUM(c.canceled_units),0)::bigint AS cancelled,
 COALESCE(SUM(c.returned_units),0)::bigint AS returns,
 COALESCE(SUM(c.pending_units),0)::bigint AS pending
 FROM erp.marketplace_orders o
 LEFT JOIN LATERAL (
 SELECT source_quantity,finished_units,canceled_units,returned_units,pending_units
 FROM erp.v_tt_tp_order_unit_effective c
 WHERE c.channel_code=o.channel_code AND c.order_no=o.order_no OFFSET 0
 ) c ON true
 WHERE o.channel_code IN ('TIKTOK_ID','TOKOPEDIA') AND o.channel_code=ANY(p_channels)
 AND o.source_order_created_at>=p_from AND o.source_order_created_at<p_to
 GROUP BY 1,2,3,o.order_no
), per_order AS (
 SELECT s.period,s.channel_code,s.reason,s.units,
 CASE WHEN lower(btrim(s.source_status))='selesai' THEN GREATEST(s.units-s.approved,0) ELSE 0 END AS completed,
 lower(btrim(s.source_status))='selesai' AND s.approved=0 AND s.processing=0 AS completed_order,
 CASE WHEN lower(btrim(s.source_status))='batal' THEN s.units ELSE 0 END AS cancelled,
 lower(btrim(s.source_status))='batal' AND s.approved=0 AND s.processing=0 AS cancelled_order,
 s.approved AS returns,s.processing AS pending,s.review,
 s.approved+s.processing+s.review>s.units AS invalid
 FROM sho_per_order s
 UNION ALL
 SELECT t.period,t.channel_code,t.reason,t.units,t.completed,
 t.completed>0 AND t.cancelled=0 AND t.returns=0 AND t.pending=0,
 t.cancelled,t.cancelled>0 AND t.returns=0,t.returns,t.pending,0::bigint,t.returns>t.units
 FROM tt_per_order t
)
SELECT r.period,r.channel_code,r.reason,COUNT(*)::bigint,
 COALESCE(SUM(r.units),0)::bigint,COUNT(*) FILTER(WHERE r.units>0)::bigint,
 COALESCE(SUM(r.completed),0)::bigint,COUNT(*) FILTER(WHERE r.completed_order)::bigint,
 COALESCE(SUM(r.cancelled),0)::bigint,COUNT(*) FILTER(WHERE r.cancelled_order)::bigint,
 COALESCE(SUM(r.returns),0)::bigint,
 COALESCE(SUM(r.returns) FILTER(WHERE r.returns=r.units AND r.units>0),0)::bigint,COUNT(*) FILTER(WHERE r.returns=r.units AND r.units>0)::bigint,
 COALESCE(SUM(r.returns) FILTER(WHERE r.returns>0 AND r.returns<r.units),0)::bigint,COUNT(*) FILTER(WHERE r.returns>0 AND r.returns<r.units)::bigint,
 COALESCE(SUM(r.pending),0)::bigint,COUNT(*) FILTER(WHERE r.pending>0)::bigint,
 COALESCE(SUM(r.review),0)::bigint,COUNT(*) FILTER(WHERE r.review>0)::bigint,COUNT(*) FILTER(WHERE r.invalid)::bigint
FROM per_order r GROUP BY r.period,r.channel_code,r.reason
$report$;

CREATE OR REPLACE FUNCTION erp.marketplace_dashboard_monthly_source(p_from timestamp,p_to timestamp,p_channels text[])
RETURNS TABLE (
 period date,channel_code text,dashboard_status text,case_outcome text,orders bigint,units bigint,
 returned_units bigint,product_value numeric,completed_value numeric,requests bigint,
 return_full bigint,return_partial bigint,pending_orders bigint
) LANGUAGE sql STABLE AS $report$
SELECT date_trunc('month',d.created_at)::date,d.channel_code,d.dashboard_status,d.case_outcome,
 COUNT(*)::bigint,COALESCE(SUM(d.total_units),0)::bigint,COALESCE(SUM(d.success_return_units),0)::bigint,
 COALESCE(SUM(d.product_value),0)::numeric(20,2),
 COALESCE(SUM(d.product_value) FILTER(WHERE d.dashboard_status='SELESAI'),0)::numeric(20,2),
 COUNT(*) FILTER(WHERE d.has_return_application)::bigint,
 COUNT(*) FILTER(WHERE d.success_return_units=d.total_units AND d.total_units>0)::bigint,
 COUNT(*) FILTER(WHERE d.success_return_units>0 AND d.success_return_units<d.total_units)::bigint,
 COUNT(*) FILTER(WHERE d.has_pending_case)::bigint
FROM erp.v_marketplace_dashboard_classified_v2 d
WHERE d.created_at>=p_from AND d.created_at<p_to AND d.channel_code=ANY(p_channels)
GROUP BY 1,2,3,4
$report$;

CREATE TABLE IF NOT EXISTS erp.marketplace_summary_dirty (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,period date NOT NULL,channel_code text NOT NULL,
 marked_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS marketplace_summary_dirty_scope_idx ON erp.marketplace_summary_dirty(period,channel_code);

CREATE OR REPLACE FUNCTION erp.mark_marketplace_summary_dirty() RETURNS trigger LANGUAGE plpgsql AS E'DECLARE cols text\073 base_sql text\073 target_sql text\073
BEGIN
 IF TG_TABLE_NAME=''shopee_id_orders'' THEN
  cols:=''order_no,ordered_at''\073
 ELSIF TG_TABLE_NAME=''marketplace_orders'' THEN
  cols:=''channel_code,order_no,source_order_created_at''\073
 ELSIF TG_TABLE_NAME IN (''shopee_id_order_items'',''tt_tp_return_cases'') THEN
  cols:=''order_no''\073
 ELSE
  cols:=''channel_code,order_no''\073
 END IF\073
 base_sql:=CASE TG_OP
   WHEN ''INSERT'' THEN ''SELECT ''||cols||'' FROM reporting_new''
   WHEN ''DELETE'' THEN ''SELECT ''||cols||'' FROM reporting_old''
   ELSE ''SELECT ''||cols||'' FROM reporting_new UNION ALL SELECT ''||cols||'' FROM reporting_old''
 END\073
 IF TG_TABLE_NAME=''shopee_id_orders'' THEN
  target_sql:=''SELECT DISTINCT date_trunc(''''month'''',s.ordered_at)::date,''''SHOPEE_ID''''::text FROM (''||base_sql||'') s WHERE s.ordered_at IS NOT NULL''\073
 ELSIF TG_TABLE_NAME=''marketplace_orders'' THEN
  target_sql:=''SELECT DISTINCT date_trunc(''''month'''',s.source_order_created_at)::date,s.channel_code FROM (''||base_sql||'') s WHERE s.source_order_created_at IS NOT NULL AND s.channel_code IN (''''TIKTOK_ID'''',''''TOKOPEDIA'''')''\073
 ELSIF TG_TABLE_NAME=''shopee_id_order_items'' THEN
  target_sql:=''SELECT DISTINCT date_trunc(''''month'''',o.ordered_at)::date,''''SHOPEE_ID''''::text FROM (''||base_sql||'') s JOIN erp.shopee_id_orders o USING(order_no) WHERE o.ordered_at IS NOT NULL''\073
 ELSIF TG_TABLE_NAME=''tt_tp_return_cases'' THEN
  target_sql:=''SELECT DISTINCT date_trunc(''''month'''',o.source_order_created_at)::date,o.channel_code FROM (''||base_sql||'') s JOIN erp.marketplace_orders o USING(order_no) WHERE o.source_order_created_at IS NOT NULL AND o.channel_code IN (''''TIKTOK_ID'''',''''TOKOPEDIA'''')''\073
 ELSE
  target_sql:=''SELECT DISTINCT date_trunc(''''month'''',o.source_order_created_at)::date,o.channel_code FROM (''||base_sql||'') s JOIN erp.marketplace_orders o USING(channel_code,order_no) WHERE o.source_order_created_at IS NOT NULL AND o.channel_code IN (''''TIKTOK_ID'''',''''TOKOPEDIA'''')''\073
 END IF\073
 EXECUTE ''INSERT INTO erp.marketplace_summary_dirty(period,channel_code) ''||target_sql\073
 RETURN NULL\073
END\073';

CREATE TRIGGER reporting_dirty_insert AFTER INSERT ON erp.shopee_id_orders REFERENCING NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_update AFTER UPDATE ON erp.shopee_id_orders REFERENCING OLD TABLE AS reporting_old NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_delete AFTER DELETE ON erp.shopee_id_orders REFERENCING OLD TABLE AS reporting_old FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_insert AFTER INSERT ON erp.shopee_id_order_items REFERENCING NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_update AFTER UPDATE ON erp.shopee_id_order_items REFERENCING OLD TABLE AS reporting_old NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_delete AFTER DELETE ON erp.shopee_id_order_items REFERENCING OLD TABLE AS reporting_old FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_insert AFTER INSERT ON erp.marketplace_orders REFERENCING NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_update AFTER UPDATE ON erp.marketplace_orders REFERENCING OLD TABLE AS reporting_old NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_delete AFTER DELETE ON erp.marketplace_orders REFERENCING OLD TABLE AS reporting_old FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_insert AFTER INSERT ON erp.marketplace_order_items REFERENCING NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_update AFTER UPDATE ON erp.marketplace_order_items REFERENCING OLD TABLE AS reporting_old NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_delete AFTER DELETE ON erp.marketplace_order_items REFERENCING OLD TABLE AS reporting_old FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_insert AFTER INSERT ON erp.marketplace_order_amounts REFERENCING NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_update AFTER UPDATE ON erp.marketplace_order_amounts REFERENCING OLD TABLE AS reporting_old NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_delete AFTER DELETE ON erp.marketplace_order_amounts REFERENCING OLD TABLE AS reporting_old FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_insert AFTER INSERT ON erp.marketplace_import_rows REFERENCING NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_update AFTER UPDATE ON erp.marketplace_import_rows REFERENCING OLD TABLE AS reporting_old NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_delete AFTER DELETE ON erp.marketplace_import_rows REFERENCING OLD TABLE AS reporting_old FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_insert AFTER INSERT ON erp.tt_tp_return_cases REFERENCING NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_update AFTER UPDATE ON erp.tt_tp_return_cases REFERENCING OLD TABLE AS reporting_old NEW TABLE AS reporting_new FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TRIGGER reporting_dirty_delete AFTER DELETE ON erp.tt_tp_return_cases REFERENCING OLD TABLE AS reporting_old FOR EACH STATEMENT EXECUTE FUNCTION erp.mark_marketplace_summary_dirty();

CREATE TABLE erp.marketplace_kpi_monthly AS SELECT * FROM erp.marketplace_kpi_monthly_source('-infinity'::timestamp,'infinity'::timestamp,ARRAY['SHOPEE_ID','TIKTOK_ID','TOKOPEDIA']::text[]);

ALTER TABLE erp.marketplace_kpi_monthly ADD PRIMARY KEY(period,channel_code,reason);

CREATE TABLE erp.marketplace_dashboard_monthly AS SELECT * FROM erp.marketplace_dashboard_monthly_source('-infinity'::timestamp,'infinity'::timestamp,ARRAY['SHOPEE_ID','TIKTOK_ID','TOKOPEDIA']::text[]);

ALTER TABLE erp.marketplace_dashboard_monthly ADD PRIMARY KEY(period,channel_code,dashboard_status,case_outcome);
