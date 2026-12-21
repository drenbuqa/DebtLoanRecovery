// Albanian date text for notifications written by the server ("23 Dhj 2026").
// Own month names, so the result never depends on the server's language data.
// Reads the date as stored (UTC calendar day) — the database keeps plain calendar dates.
const MONTHS_SHORT = ['Jan', 'Shk', 'Mar', 'Pri', 'Maj', 'Qer', 'Kor', 'Gus', 'Sht', 'Tet', 'Nën', 'Dhj'];

export function fmtDateAl(d: Date | string): string {
  const x = new Date(d);
  return `${String(x.getUTCDate()).padStart(2, '0')} ${MONTHS_SHORT[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
}
