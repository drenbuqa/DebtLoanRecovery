-- Remove CollectionStage (D1-D4) — no longer used
DROP INDEX IF EXISTS "cases_collection_stage_idx";
ALTER TABLE "cases" DROP COLUMN IF EXISTS "collection_stage";
DROP TYPE IF EXISTS "CollectionStage";

-- Remove currency fields — all amounts are EUR only
ALTER TABLE "loans"                  DROP COLUMN IF EXISTS "currency";
ALTER TABLE "activities"             DROP COLUMN IF EXISTS "promise_currency";
ALTER TABLE "promises_to_pay"        DROP COLUMN IF EXISTS "currency";
ALTER TABLE "payments"               DROP COLUMN IF EXISTS "currency";
ALTER TABLE "agreements"             DROP COLUMN IF EXISTS "currency";
ALTER TABLE "agreement_installments" DROP COLUMN IF EXISTS "currency";
