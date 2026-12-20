import { Prisma, PrismaClient } from '@prisma/client';

/**
 * Single source of truth for how promises-to-pay behave.
 *
 *  - A case has at most ONE "current" promise: the most recently recorded one that is still
 *    PENDING or BROKEN and not superseded. Registering a new promise (activity, payment
 *    "next payment", import) replaces the previous one.
 *  - A replaced promise that was still PENDING becomes RESCHEDULED (neutral for performance).
 *    A replaced promise that was already BROKEN stays BROKEN (a real miss) but is no longer current.
 *  - Agreements: the current promise takes the place of the nearest unpaid installment; the
 *    remaining installments keep their normal dates. The case shows whichever is due next.
 */

type Db = PrismaClient | Prisma.TransactionClient;

export const ACTIVE_PROMISE_FILTER = {
  supersededAt: null,
  status: { in: ['PENDING', 'BROKEN'] as any[] },
};

type Recorded = { createdAt: Date; activity?: { occurredAt: Date } | null };
/** "Latest" = latest conversation (activity date); promises without an activity (payment form) use their creation time. */
const recordedAt = (p: Recorded) => (p.activity?.occurredAt ?? p.createdAt).getTime();
const byMostRecentlyRecorded = (a: Recorded, b: Recorded) =>
  recordedAt(b) - recordedAt(a) || b.createdAt.getTime() - a.createdAt.getTime();

/** Keep only the most recently recorded active promise of a case; supersede the rest. */
export async function reconcileCasePromises(db: Db, caseId: string) {
  const active = await db.promiseToPay.findMany({
    where: { caseId, ...ACTIVE_PROMISE_FILTER },
    select: { id: true, status: true, createdAt: true, activity: { select: { occurredAt: true } } },
  });
  active.sort(byMostRecentlyRecorded);
  const older = active.slice(1);
  if (older.length === 0) return;
  const now = new Date();
  const pendingIds = older.filter((p) => p.status === 'PENDING').map((p) => p.id);
  const brokenIds = older.filter((p) => p.status === 'BROKEN').map((p) => p.id);
  if (pendingIds.length) {
    await db.promiseToPay.updateMany({
      where: { id: { in: pendingIds } },
      data: { status: 'RESCHEDULED' as any, supersededAt: now },
    });
  }
  if (brokenIds.length) {
    await db.promiseToPay.updateMany({ where: { id: { in: brokenIds } }, data: { supersededAt: now } });
  }
}

/**
 * Called when the activity behind a promise is deleted (entered by mistake).
 * The promise is cancelled (ignored by all stats) and, if it was the current one,
 * the promise it had replaced becomes current again.
 */
export async function cancelPromiseOfActivity(db: Db, activityId: string) {
  const promise = await db.promiseToPay.findUnique({ where: { activityId } });
  if (!promise) return;
  if (promise.status === 'KEPT' || promise.status === 'PARTIAL') return; // already paid against — leave history intact
  const wasCurrent = promise.supersededAt === null && (promise.status === 'PENDING' || promise.status === 'BROKEN');
  await db.promiseToPay.update({
    where: { id: promise.id },
    data: { status: 'CANCELLED', supersededAt: promise.supersededAt ?? new Date() },
  });
  if (!wasCurrent) return;
  const candidates = await db.promiseToPay.findMany({
    where: { caseId: promise.caseId, supersededAt: { not: null }, status: { in: ['RESCHEDULED', 'BROKEN'] as any[] } },
    include: { activity: { select: { occurredAt: true, deletedAt: true } } },
  });
  const previous = candidates.filter((c) => !c.activity?.deletedAt).sort(byMostRecentlyRecorded)[0];
  if (previous) {
    await db.promiseToPay.update({
      where: { id: previous.id },
      data: { supersededAt: null, status: previous.status === 'RESCHEDULED' ? ('PENDING' as any) : previous.status },
    });
  }
}

export type CurrentPromise = {
  promiseDate: Date;
  promisedAmount: any;
  status: string;
  source: 'PROMISE' | 'INSTALLMENT';
};

const DAY = 86400000;

/**
 * The one promise/installment to show for a case.
 * @param promise      the case's current promise (already filtered: PENDING/BROKEN, not superseded) or null
 * @param installments unpaid installments (PENDING/OVERDUE) of the active agreement, soonest first
 * @param today        today's date at UTC midnight
 */
export function currentPromise(
  promise: { promiseDate: Date; promisedAmount: any; status: string } | null | undefined,
  installments: { dueDate: Date; amount: any; status: string }[],
  today: Date,
): CurrentPromise | null {
  const fromInstallment = (i: { dueDate: Date; amount: any; status: string }): CurrentPromise => {
    const due = new Date(i.dueDate);
    let status = i.status;
    if (status === 'PENDING' && due < today) status = due.getTime() < today.getTime() - 30 * DAY ? 'BROKEN' : 'OVERDUE';
    return { promiseDate: i.dueDate, promisedAmount: i.amount, status, source: 'INSTALLMENT' };
  };

  const candidates: CurrentPromise[] = [];
  if (promise) {
    const late = promise.status === 'PENDING' && new Date(promise.promiseDate) < today;
    candidates.push({
      promiseDate: promise.promiseDate,
      promisedAmount: promise.promisedAmount,
      status: late ? 'BROKEN' : promise.status,
      source: 'PROMISE',
    });
    // The promise replaces the nearest unpaid installment; the rest keep their dates.
    if (installments[1]) candidates.push(fromInstallment(installments[1]));
  } else if (installments[0]) {
    candidates.push(fromInstallment(installments[0]));
  }
  if (candidates.length === 0) return null;
  return candidates.reduce((best, cur) =>
    new Date(cur.promiseDate).getTime() < new Date(best.promiseDate).getTime() ? cur : best,
  );
}

/** Which list bucket a due date belongs to, relative to today (UTC midnight). */
export function promiseBucket(date: Date, today: Date) {
  const diff = Math.round((new Date(date).getTime() - today.getTime()) / DAY); // >0 future, <0 late
  return {
    isToday: diff === 0,
    isSoon: diff >= 0 && diff <= 7,
    isOnTime: diff >= 0,
    isLate1to30: diff < 0 && diff >= -30,
    isLate31plus: diff < -30,
  };
}
