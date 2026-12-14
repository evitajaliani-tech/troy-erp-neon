// Read-only preflight for the original TROY ERP Neon database.
// Run with: node --env-file=.env.local scripts/check-neon-connection.mjs
// Do not print DATABASE_URL, usernames, passwords, or returned row data.
import pg from 'pg';

const { Pool } = pg;
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is missing.');
  process.exitCode = 1;
} else {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: true },
    max: 1,
    connectionTimeoutMillis: 12000
  });
  try {
    const result = await pool.query(
      "SELECT to_regclass('erp.shopee_id_income_uploads') IS NOT NULL AS has_income_uploads, " +
      "to_regclass('erp.marketplace_settlement_entries') IS NOT NULL AS has_settlements, " +
      "to_regclass('erp.v_shopee_id_finance_order_created_monthly_v1') IS NOT NULL AS has_order_created_finance"
    );
    const flags = result.rows[0];
    console.log(JSON.stringify({
      connection: 'OK',
      shopeeIncomeImports: flags.has_income_uploads,
      marketplaceSettlements: flags.has_settlements,
      financeByOrderCreatedDate: flags.has_order_created_finance
    }, null, 2));
    if (!Object.values(flags).every(Boolean)) process.exitCode = 2;
  } catch (e) {
    console.error('Neon read-only check failed:', e.code || 'UNKNOWN');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
