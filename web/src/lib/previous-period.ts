// The period to compare a chosen period with ("▲ 12%" on the summary cards).
//  Ky muaj      → the same days of the previous month (1–22 Dec vs 1–22 Nov)
//  Muaji i kaluar → the month before it
//  Ky vit       → the same days of last year
//  anything else → the stretch of equal length just before it
import { toDate } from "./date";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** same day n months earlier, clamped to the end of that month (31 Mar → 28 Feb) */
function monthsBack(d: Date, n: number): Date {
  const lastDay = new Date(d.getFullYear(), d.getMonth() - n + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() - n, Math.min(d.getDate(), lastDay));
}

export function previousPeriod(preset: string, from: string, to: string): { from: string; to: string } {
  const a = toDate(from)!, b = toDate(to)!;
  if (preset === "month") return { from: iso(monthsBack(a, 1)), to: iso(monthsBack(b, 1)) };
  if (preset === "last_month") {
    return { from: iso(monthsBack(a, 1)), to: iso(new Date(a.getFullYear(), a.getMonth(), 0)) };
  }
  if (preset === "year") return { from: iso(monthsBack(a, 12)), to: iso(monthsBack(b, 12)) };
  const days = Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
  const end = new Date(a.getFullYear(), a.getMonth(), a.getDate() - 1);
  return { from: iso(new Date(end.getFullYear(), end.getMonth(), end.getDate() - days + 1)), to: iso(end) };
}

/** percentage change; null when there is nothing to compare with */
export function percentChange(now: number, before: number): number | null {
  return before > 0 ? Math.round(((now - before) / before) * 100) : null;
}
