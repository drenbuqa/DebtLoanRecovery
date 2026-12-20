import { Prisma, PrismaClient } from '@prisma/client';

/**
 * One search for every client list (clients, payments, activities, agreements, legal, top bar).
 *
 * A client matches when EVERY word typed is found in at least one of:
 *   borrower full name (name + surname), bank loan number, DLR case reference, personal ID.
 * - words can be typed in any order ("Hoxha Arben" finds "Arben Hoxha")
 * - upper/lower case and Albanian letters are ignored ("Perparim" finds "Përparim", "Cerimi" finds "Çerimi")
 */

type Db = PrismaClient | Prisma.TransactionClient;

// Accented letters → plain letters (lower and upper case). Same length on both sides.
const ACCENTED = 'ëçéèêàáâíìîóòôúùûüöäñËÇÉÈÊÀÁÂÍÌÎÓÒÔÚÙÛÜÖÄÑ';
const PLAIN = 'eceeeaaaiiioooouuuuoan' + 'eceeeaaaiiioooouuuuoan';

/** Lower-case + strip accents, so "Përparim" → "perparim". */
export function foldSearchText(text: string): string {
  let out = '';
  for (const ch of text.toLowerCase()) {
    const i = ACCENTED.indexOf(ch);
    out += i >= 0 ? PLAIN[i] : ch;
  }
  return out;
}

export const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

/** The words of a search box entry (max 6, anything beyond is ignored). */
export function searchTokens(search?: string): string[] {
  return (search ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 6);
}

/**
 * IDs of the cases matching the search, or `undefined` when there is no search
 * (so callers can simply skip the filter). Returns `[]` when nothing matches.
 */
export async function findCaseIdsBySearch(db: Db, search?: string): Promise<string[] | undefined> {
  const tokens = searchTokens(search);
  if (tokens.length === 0) return undefined;

  const conditions = tokens.map((t) => {
    const like = `%${escapeLike(foldSearchText(t))}%`;
    return Prisma.sql`(
      translate(lower(p.full_name), ${ACCENTED}, ${PLAIN}) LIKE ${like}
      OR lower(l.loan_number) LIKE ${like}
      OR lower(c.case_reference) LIKE ${like}
      OR lower(p.personal_id) LIKE ${like}
    )`;
  });

  const rows = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT c.id
    FROM cases c
    JOIN loans l ON l.id = c.loan_id
    JOIN persons p ON p.id = l.borrower_id
    WHERE ${Prisma.join(conditions, ' AND ')}
    LIMIT 5000
  `);
  return rows.map((r) => r.id);
}
