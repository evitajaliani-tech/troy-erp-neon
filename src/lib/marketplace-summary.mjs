import {after} from 'next/server';
const ALL=['SHOPEE_ID','TIKTOK_ID','TOKOPEDIA'];
const KPI_SQL="SELECT CASE WHEN period >= $3::date THEN 'current' ELSE 'previous' END AS period, COALESCE(SUM(orders),0)::bigint AS orders, COALESCE(SUM(units),0)::bigint AS units, COALESCE(SUM(unit_order_ids),0)::bigint AS unit_order_ids, COALESCE(SUM(completed),0)::bigint AS completed, COALESCE(SUM(completed_order_ids),0)::bigint AS completed_order_ids, COALESCE(SUM(cancelled),0)::bigint AS cancelled, COALESCE(SUM(cancelled_order_ids),0)::bigint AS cancelled_order_ids, COALESCE(SUM(return_units),0)::bigint AS return_units, COALESCE(SUM(return_full),0)::bigint AS return_full, COALESCE(SUM(full_order_ids),0)::bigint AS full_order_ids, COALESCE(SUM(return_partial),0)::bigint AS return_partial, COALESCE(SUM(partial_order_ids),0)::bigint AS partial_order_ids, COALESCE(SUM(in_process),0)::bigint AS in_process, COALESCE(SUM(pending_order_ids),0)::bigint AS pending_order_ids, COALESCE(SUM(unverified_units),0)::bigint AS unverified_units, COALESCE(SUM(unverified_order_ids),0)::bigint AS unverified_order_ids, COALESCE(SUM(invalid_orders),0)::bigint AS invalid_orders\nFROM erp.marketplace_kpi_monthly WHERE period >= $1::date AND period < $2::date AND channel_code=ANY($4::text[]) AND ($5::text='' OR reason=$5::text) GROUP BY 1 ORDER BY 1";
const DASHBOARD_SQL="SELECT TO_CHAR(period,'YYYY-MM') AS period,channel_code,dashboard_status,case_outcome,orders::int,units,returned_units,product_value::numeric(20,2),completed_value::numeric(20,2),requests::int,return_full::int,return_partial::int,pending_orders::int FROM erp.marketplace_dashboard_monthly WHERE period >= $1::date AND period < $2::date ORDER BY 1,2,3,4";

// Only serve a snapshot if no source mutation affecting this range is pending.
// The check and the read share one PostgreSQL statement/MVCC snapshot.
async function readClean(db,sql,args,from,to,channels){
 let result;
 try{
  const a=args.length+1,b=args.length+2,c=args.length+3;
  result=await db.query(
   'WITH cached AS ('+sql+') SELECT NOT EXISTS (SELECT 1 FROM erp.marketplace_summary_dirty WHERE period >= $'+a+'::date AND period < $'+b+'::date AND channel_code=ANY($'+c+'::text[])) AS clean, cached.* FROM (SELECT 1) seed LEFT JOIN cached ON true',
   [...args,from,to,channels]
  );
 }catch(e){
  console.warn('MARKETPLACE_SUMMARY_FALLBACK',e?.code||'',e?.message||'');
  return null;
 }
 if(!result.rows[0]?.clean){
  // A direct database update or interrupted refresh cannot display stale KPIs.
  // Serve the authoritative source immediately and rebuild for the next visit.
  try{after(()=>refreshMarketplaceSummary(db));}catch{}
  return null;
 }
 return result.rows.filter(r=>r.period!=null).map(({clean,...r})=>r);
}
export async function readMonthlyKpi(db,{from,to,current,channels,reason=''}){
 return readClean(db,KPI_SQL,[from,to,current,channels,reason],from,to,channels);
}
export async function readMonthlyDashboard(db,{from,to}){
 return readClean(db,DASHBOARD_SQL,[from,to],from,to,ALL);
}

// A shared advisory lock prevents concurrent refresh workers. Repeatable read
// ensures both summary tables and the dirty queue correspond to the same source
// snapshot. New dirty events committed during refresh remain pending.
export async function refreshMarketplaceSummary(db,connection=null){
 let client=connection;
 try{
  if(!client)client=await db.connect();
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
  const lock=(await client.query('SELECT pg_try_advisory_xact_lock(192026,1217) AS locked')).rows[0]?.locked;
  if(!lock){await client.query('ROLLBACK');return {refreshed:false,busy:true}}
  const scopes=(await client.query("SELECT channel_code,TO_CHAR(MIN(period),'YYYY-MM-DD') AS start_date,TO_CHAR(MAX(period)+INTERVAL '1 month','YYYY-MM-DD') AS end_date FROM erp.marketplace_summary_dirty GROUP BY channel_code ORDER BY channel_code")).rows;
  for(const scope of scopes){
   const args=[scope.start_date,scope.end_date,scope.channel_code];
   await client.query('DELETE FROM erp.marketplace_kpi_monthly WHERE period >= $1::date AND period < $2::date AND channel_code=$3',args);
   await client.query('INSERT INTO erp.marketplace_kpi_monthly SELECT * FROM erp.marketplace_kpi_monthly_source($1::timestamp,$2::timestamp,ARRAY[$3::text])',args);
   await client.query('DELETE FROM erp.marketplace_dashboard_monthly WHERE period >= $1::date AND period < $2::date AND channel_code=$3',args);
   await client.query('INSERT INTO erp.marketplace_dashboard_monthly SELECT * FROM erp.marketplace_dashboard_monthly_source($1::timestamp,$2::timestamp,ARRAY[$3::text])',args);
  }
  // Only rows visible to this transaction are removed, not later import events.
  if(scopes.length)await client.query('DELETE FROM erp.marketplace_summary_dirty');
  await client.query('COMMIT');
  return {refreshed:true,scopes:scopes.length};
 }catch(e){
  if(client)await client.query('ROLLBACK').catch(()=>{});
  console.error('MARKETPLACE_SUMMARY_REFRESH',e?.code||'',e?.message||'');
  // Master import is already committed and remains valid. Reads use live data
  // while dirty rows remain and will retry the snapshot refresh.
  return {refreshed:false};
 }finally{if(!connection)client?.release()}
}
