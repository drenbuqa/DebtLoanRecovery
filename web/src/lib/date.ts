// One place for how dates look on the website — always Albanian, whatever the browser's language is.
// (Browsers disagree about Albanian month names, so we do not rely on toLocaleDateString.)
//
//   long      23 Dhjetor 2026   wide space: modals, detail pages, headers
//   short     23 Dhj 2026       tables, lists, cards  (default)
//   dayMonth  23 Dhj            very tight: small badges, chart labels
//   dayMonthLong 23 Dhjetor     wide space, year not needed
//   numeric   23.12.2026        Excel / CSV exports (sortable, unambiguous)

export const MONTHS_FULL = ["Janar", "Shkurt", "Mars", "Prill", "Maj", "Qershor", "Korrik", "Gusht", "Shtator", "Tetor", "Nëntor", "Dhjetor"];
export const MONTHS_SHORT = ["Jan", "Shk", "Mar", "Pri", "Maj", "Qer", "Kor", "Gus", "Sht", "Tet", "Nën", "Dhj"];
export const WEEKDAYS_FULL = ["E Diel", "E Hënë", "E Martë", "E Mërkurë", "E Enjte", "E Premte", "E Shtunë"];

export type DateStyle = "long" | "short" | "dayMonth" | "dayMonthLong" | "numeric";

export function toDate(v: Date | string | number | null | undefined): Date | null {
  if (v === null || v === undefined || v === "") return null;
  let d: Date;
  // a plain "YYYY-MM-DD" is a calendar date: read it as local so it can never slip a day
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, day] = v.split("-").map(Number);
    d = new Date(y, m - 1, day);
  } else {
    d = v instanceof Date ? v : new Date(v);
  }
  return isNaN(d.getTime()) ? null : d;
}

const p2 = (n: number) => String(n).padStart(2, "0");

export function fmtDate(v: Date | string | number | null | undefined, style: DateStyle = "short"): string {
  const d = toDate(v);
  if (!d) return "";
  const day = p2(d.getDate()), m = d.getMonth(), y = d.getFullYear();
  switch (style) {
    case "long": return `${day} ${MONTHS_FULL[m]} ${y}`;
    case "dayMonth": return `${day} ${MONTHS_SHORT[m]}`;
    case "dayMonthLong": return `${day} ${MONTHS_FULL[m]}`;
    case "numeric": return `${day}.${p2(m + 1)}.${y}`;
    default: return `${day} ${MONTHS_SHORT[m]} ${y}`;
  }
}

export function fmtTime(v: Date | string | number | null | undefined): string {
  const d = toDate(v);
  return d ? `${p2(d.getHours())}:${p2(d.getMinutes())}` : "";
}

export function fmtDateTime(v: Date | string | number | null | undefined, style: DateStyle = "short"): string {
  const d = toDate(v);
  return d ? `${fmtDate(d, style)}, ${fmtTime(d)}` : "";
}

/** "E Hënë, 23 Dhjetor 2026" */
export function fmtWeekdayDate(v: Date | string | number | null | undefined): string {
  const d = toDate(v);
  return d ? `${WEEKDAYS_FULL[d.getDay()]}, ${fmtDate(d, "long")}` : "";
}

/** "Dhjetor 2026" */
export function fmtMonthYear(v: Date | string | number | null | undefined): string {
  const d = toDate(v);
  return d ? `${MONTHS_FULL[d.getMonth()]} ${d.getFullYear()}` : "";
}
