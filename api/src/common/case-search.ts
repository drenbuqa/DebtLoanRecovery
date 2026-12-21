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
 * IDs of the cases matching the search, BEST MATCH FIRST, or `undefined` when there is no search
 * (so callers can simply skip the filter). Returns `[]` when nothing matches.
 *
 * Order (what a person typing in a search box expects):
 *   0  exact loan number / personal ID / DLR reference
 *   1  name (or loan number) STARTS with what was typed
 *   2  every typed word starts a word of the name ("krasniqi" finds "Elvira Berisha-Krasniqi")
 *   3  the words appear anywhere
 * then active clients before closed ones, then alphabetically.
 */
export async function findCaseIdsBySearch(db: Db, search?: string): Promise<string[] | undefined> {
  const tokens = searchTokens(search);
  if (tokens.length === 0) return undefined;

  const folded = tokens.map(foldSearchText);
  const phrase = folded.join(' ');

  const conditions = folded.map((t) => {
    const like = `%${escapeLike(t)}%`;
    return Prisma.sql`(
      translate(lower(p.full_name), ${ACCENTED}, ${PLAIN}) LIKE ${like}
      OR lower(l.loan_number) LIKE ${like}
      OR lower(c.case_reference) LIKE ${like}
      OR lower(p.personal_id) LIKE ${like}
    )`;
  });

  // name without accents / with punctuation turned into spaces, for "word starts with" ranking
  const nameFolded = Prisma.sql`translate(lower(p.full_name), ${ACCENTED}, ${PLAIN})`;
  const nameWords = Prisma.sql`(' ' || translate(lower(p.full_name), ${ACCENTED + '-./,()'}, ${PLAIN + '      '}))`;
  const everyWordStartsAWord = Prisma.join(
    folded.map((t) => Prisma.sql`${nameWords} LIKE ${'% ' + escapeLike(t) + '%'}`),
    ' AND ',
  );

  const rows = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT c.id
    FROM cases c
    JOIN loans l ON l.id = c.loan_id
    JOIN persons p ON p.id = l.borrower_id
    WHERE ${Prisma.join(conditions, ' AND ')}
    ORDER BY
      CASE
        WHEN lower(l.loan_number) = ${phrase} OR lower(p.personal_id) = ${phrase} OR lower(c.case_reference) = ${phrase} THEN 0
        WHEN ${nameFolded} LIKE ${escapeLike(phrase) + '%'} OR lower(l.loan_number) LIKE ${escapeLike(phrase) + '%'} THEN 1
        WHEN ${everyWordStartsAWord} THEN 2
        ELSE 3
      END,
      CASE WHEN c.status = 'ACTIVE' THEN 0 ELSE 1 END,
      ${nameFolded},
      c.id
    LIMIT 5000
  `);
  return rows.map((r) => r.id);
}
