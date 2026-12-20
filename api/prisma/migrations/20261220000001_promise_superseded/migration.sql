-- A newer promise replaces the previous one for the same case.
ALTER TYPE "PromiseStatus" ADD VALUE IF NOT EXISTS 'RESCHEDULED';
ALTER TABLE "promises_to_pay" ADD COLUMN "superseded_at" TIMESTAMPTZ(6);
CREATE INDEX "promises_to_pay_case_id_superseded_at_idx" ON "promises_to_pay"("case_id", "superseded_at");
