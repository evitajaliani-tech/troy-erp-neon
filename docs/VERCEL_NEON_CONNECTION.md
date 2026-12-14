# Vercel ↔ Neon (ERP - TROY x GGM)

## Confirmed architecture

- Production website: `https://troy-erp-neon.vercel.app` (Next.js).
- Existing Neon project: **ERP - TROY x GGM**, project ID `late-lake-97629219`, organization ID `org-old-paper-89111145` (Launch).
- The Neon project was **transferred**, not copied. Avoid migrating orders or payments again.
- Finance reports use **Order Created Date** as the reporting period. Release date remains metadata for Settlement & Income.

## Environment variables (Vercel Production)

Check that `DATABASE_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `NEON_DB_BRANCH`, `ERP_ADMIN_EMAIL` exist. The database URL must target the existing Neon Production branch of project `late-lake-97629219`. A transferred project normally retains its database hostname and credentials; **do not rotate or replace a valid URL solely because the organization changed**.

Do not commit credentials. Copy `src/.env.example` and fill values locally only if needed. Keep all database access in server routes.

## Source recovery and deployment safety

The source recovered from the existing Vercel deployment is **incomplete**, including the Finance UI, Finance API, and several Next.js configuration files. The `recovery-from-vercel` branch is **not deployable**. Do not switch the production Vercel project to this repository until all source files have been restored and the build passes.

When complete, use Vercel's Git Settings to link this repository to the existing **troy-erp-neon** project (do not create a second ERP site), set the correct root directory, compare Production environment variable names, and test Preview before Production.
