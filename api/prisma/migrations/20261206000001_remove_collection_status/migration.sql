-- Remove collectionStatus (Faza) — redundant with activity outcomes and case status
DROP INDEX IF EXISTS "cases_collection_status_idx";
ALTER TABLE "cases" DROP COLUMN IF EXISTS "collection_status";
DROP TYPE IF EXISTS "CollectionStatus";
