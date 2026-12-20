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
 *  - Payments: payments dated AFTER the day the promise was registered count towards it. When
 *    they add up to the promised amount the promise is KEPT and leaves every list (even if it
 *    was paid before the promised date, or is already late). A smaller payment keeps it listed.
 *  - Follow-up date ("Ndjekja e radhës"): taken from the latest call/visit/meeting that has one.
 *    It is cleared when a promise is fully paid after that activity.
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
  if (!promise || promise.status === 'CANCELLED') return;
  // The activity never really happened, so neither did its promise — whatever its status
  // (even if payments had already marked it KEPT; the payments themselves stay untouched).
  const wasCurrent = promise.supersededAt === null && ['PENDING', 'BROKEN', 'KEPT'].includes(promise.status);
  await db.promiseToPay.update({
    where: { id: promise.id },
    data: { status: 'CANCELLED', supersededAt: promise.supersededAt ?? new Date(), fulfilledAmount: null, fulfilledAt: null },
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


// ── Dates ────────────────────────────────────────────────────────────────────

/** Calendar day (YYYY-MM-DD) of a timestamp in Kosovo time. */
const kosovoDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Belgrade' }).format(d);
/** Calendar day of a Postgres DATE column (stored at UTC midnight). */
const dateOnlyDay = (d: Date) => d.toISOString().slice(0, 10);

// ── Payments resolve promises ────────────────────────────────────────────────

/**
 * Re-evaluate the case's promises against its (non-voided) payments.
 * Run after anything that changes payments or creates a promise.
 *  - payments dated after the promise was registered are added up
 *  - total >= promised amount  → KEPT (fulfilledAt = date of the payment that completed it)
 *  - less than that            → stays PENDING/BROKEN (listed); fulfilledAmount shows what was paid so far
 *  - a KEPT promise whose payments no longer cover it (voided / edited) is re-opened
 */
export async function reevaluatePromisePayments(db: Db, caseId: string) {
  const promises = await db.promiseToPay.findMany({
    where: { caseId, supersededAt: null, status: { in: ['PENDING', 'BROKEN', 'KEPT'] as any[] } },
    include: { activity: { select: { occurredAt: true } } },
  });
  if (promises.length === 0) return;
  const payments = await db.payment.findMany({
    where: { caseId, voidedAt: null },
    select: { amount: true, paymentDate: true },
    orderBy: { paymentDate: 'asc' },
  });
  const today = new Date(kosovoDay(new Date()) + 'T00:00:00.000Z');

  for (const p of promises) {
    const registeredDay = kosovoDay(p.activity?.occurredAt ?? p.createdAt);
    const after = payments.filter((x) => dateOnlyDay(x.paymentDate) > registeredDay);
    const promised = Number(p.promisedAmount);
    let sum = 0;
    let completedOn: Date | null = null;
    for (const x of after) {
      sum += Number(x.amount);
      if (!completedOn && sum > 0 && sum >= promised) completedOn = x.paymentDate;
    }
    const paidSoFar = Math.round(sum * 100) / 100;

    if (completedOn) {
      if (p.status !== 'KEPT' || Number(p.fulfilledAmount ?? -1) !== paidSoFar) {
        await db.promiseToPay.update({
          where: { id: p.id },
          data: { status: 'KEPT', fulfilledAmount: paidSoFar, fulfilledAt: completedOn },
        });
      }
    } else {
      const reopenTo = p.promiseDate >= today ? 'PENDING' : 'BROKEN';
      const wasKept = p.status === 'KEPT';
      const newAmount = paidSoFar > 0 ? paidSoFar : null;
      if (wasKept || Number(p.fulfilledAmount ?? 0) !== Number(newAmount ?? 0)) {
        await db.promiseToPay.update({
          where: { id: p.id },
          data: { status: wasKept ? (reopenTo as any) : p.status, fulfilledAmount: newAmount, fulfilledAt: null },
        });
      }
    }
  }
}

// ── Follow-up date ───────────────────────────────────────────────────────────

/**
 * case.nextActionDate / nextActionNote = the follow-up of the LATEST call/visit/meeting that set one
 * (so postponing it with a newer activity replaces the old date). Promise and payment activities never
 * set it. An overdue date is dropped as soon as a newer activity is logged on the case. If a promise was fully paid after that activity, the follow-up is considered done and cleared.
 */
export async function recomputeFollowUp(db: Db, caseId: string) {
  const latest = await db.activity.findFirst({
    where: {
      caseId,
      deletedAt: null,
      nextActionDate: { not: null },
      activityType: { notIn: ['PROMISE_TO_PAY', 'PAYMENT_RECEIVED'] as any[] },
      OR: [{ outcome: null }, { outcome: { not: 'PROMISE_RECEIVED' as any } }],
    },
    orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
    select: { occurredAt: true, createdAt: true, nextActionDate: true, notes: true },
  });

  let date: Date | null = latest?.nextActionDate ?? null;
  let note: string | null = latest?.notes ?? null;
  if (latest) {
    const activityDay = kosovoDay(latest.occurredAt);

    // An overdue follow-up stays listed until the officer logs something newer on the case
    // (that is how staff already work: the next activity "handles" it). A future date always stays.
    const todayStr = kosovoDay(new Date());
    if (dateOnlyDay(latest.nextActionDate!) < todayStr) {
      const newer = await db.activity.count({
        where: {
          caseId,
          deletedAt: null,
          activityType: { not: 'PAYMENT_RECEIVED' as any },
          OR: [
            { occurredAt: { gt: latest.occurredAt } },
            { occurredAt: latest.occurredAt, createdAt: { gt: latest.createdAt } },
          ],
        },
      });
      if (newer > 0) { date = null; note = null; }
    }

    const kept = await db.promiseToPay.findMany({
      where: { caseId, status: 'KEPT', fulfilledAt: { not: null } },
      select: { fulfilledAt: true },
    });
    if (kept.some((k) => k.fulfilledAt && dateOnlyDay(k.fulfilledAt) > activityDay)) {
      date = null;
      note = null;
    }
  }
  await db.case.update({ where: { id: caseId }, data: { nextActionDate: date, nextActionNote: note } });
}

/** Everything that depends on a case's activities/payments/promises, in the right order. */
export async function refreshCasePromiseState(db: Db, caseId: string) {
  await reconcileCasePromises(db, caseId);
  await reevaluatePromisePayments(db, caseId);
  await recomputeFollowUp(db, caseId);
}
