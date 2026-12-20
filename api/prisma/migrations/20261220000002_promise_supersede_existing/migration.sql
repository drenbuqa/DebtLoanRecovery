-- Existing data: per case, only the most recently recorded active (PENDING/BROKEN) promise stays current.
-- Older ones are superseded; those still PENDING become RESCHEDULED (neutral), BROKEN ones stay BROKEN (a real miss).
WITH ranked AS (
  SELECT id, status,
         ROW_NUMBER() OVER (PARTITION BY case_id ORDER BY created_at DESC, promise_date DESC) AS rn
  FROM promises_to_pay
  WHERE status IN ('PENDING', 'BROKEN') AND superseded_at IS NULL
)
UPDATE promises_to_pay pt
SET superseded_at = NOW(),
    status = CASE WHEN pt.status = 'PENDING' THEN 'RESCHEDULED'::"PromiseStatus" ELSE pt.status END
FROM ranked r
WHERE pt.id = r.id AND r.rn > 1;
