-- Half-day leave: a request on a single day can be only the morning or only the afternoon (0.5 day)
CREATE TYPE "LeaveDayPart" AS ENUM ('MORNING', 'AFTERNOON');
ALTER TABLE "leave_requests" ADD COLUMN "day_part" "LeaveDayPart";
