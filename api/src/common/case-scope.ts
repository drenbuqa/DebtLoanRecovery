import { Prisma, PrismaClient } from '@prisma/client';

/**
 * The same "which clients does this user work with" scope used by the dashboard and the analytics
 * endpoints: one officer's own clients, or a whole office (clients of the office, or whose primary /
 * secondary officer belongs to it), or everything.
 */
export type CaseScope = { officerId?: string; officeId?: string; officeOfficerIds?: string[] };

export async function resolveCaseScope(
  prisma: PrismaClient,
  input: { officerId?: string; officeId?: string },
): Promise<CaseScope> {
  if (input.officerId) return { officerId: input.officerId };
  if (input.officeId) {
    const officers = await prisma.user.findMany({ where: { officeId: input.officeId }, select: { id: true } });
    return { officeId: input.officeId, officeOfficerIds: officers.map((u) => u.id) };
  }
  return {};
}

/** Prisma `where` for the `Case` model. */
export function caseScopeWhere(scope: CaseScope): any {
  if (scope.officerId) return { assignedOfficerId: scope.officerId };
  if (scope.officeId) {
    const ids = scope.officeOfficerIds ?? [];
    return ids.length > 0
      ? { OR: [{ officeId: scope.officeId }, { assignedOfficerId: { in: ids } }, { secondaryOfficerId: { in: ids } }] }
      : { officeId: scope.officeId };
  }
  return {};
}

/** SQL condition on a `cases c` alias (always returns something, so it can be AND-ed safely). */
export function caseScopeSql(scope: CaseScope): Prisma.Sql {
  if (scope.officerId) return Prisma.sql`c.assigned_officer_id = ${scope.officerId}::uuid`;
  if (scope.officeId) {
    const ids = scope.officeOfficerIds ?? [];
    return ids.length > 0
      ? Prisma.sql`(c.office_id = ${scope.officeId}::uuid OR c.assigned_officer_id = ANY(${ids}::uuid[]) OR c.secondary_officer_id = ANY(${ids}::uuid[]))`
      : Prisma.sql`c.office_id = ${scope.officeId}::uuid`;
  }
  return Prisma.sql`TRUE`;
}

/** Today's calendar date in Kosovo, at UTC midnight (how DATE columns are stored). */
export function kosovoToday(now = new Date()): Date {
  return new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Belgrade' }).format(now) + 'T00:00:00.000Z');
}
