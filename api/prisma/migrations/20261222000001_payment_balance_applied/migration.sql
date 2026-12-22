-- How much each payment actually took off the debt. Additive only.
-- NULL = registered before this column existed (hand-entered: the amount; imported: nothing).
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "balance_applied" DECIMAL(18,2);
