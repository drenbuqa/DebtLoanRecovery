import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const MONTH_SHORT = ['Jan','Shk','Mar','Pri','Maj','Qer','Kor','Gus','Sht','Tet','Nën','Dhj'];

@Injectable()
export class PerformanceService {
  constructor(private prisma: PrismaService) {}

  async officerStats(query: { from?: string; to?: string; officeId?: string; officerId?: string }) {
    const from = query.from ? new Date(query.from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const to = query.to ? new Date(query.to) : new Date();

    const officerWhere: any = { isActive: true, role: { in: ['OFFICER', 'MANAGER'] as any[] } };
    if (query.officeId) officerWhere.officeId = query.officeId;
    // When scoped to a single officer, only show that officer
    if (query.officerId) officerWhere.id = query.officerId;

    const CALL_TYPES  = ['CALL', 'CALL_BORROWER', 'CALL_GUARANTOR'];
    const VISIT_TYPES = ['VISIT', 'FIELD_VISIT', 'VISIT_BORROWER', 'VISIT_GUARANTOR', 'MEETING_BORROWER', 'MEETING_GUARANTOR'];

    // 10 queries — all stats split by primary vs secondary role
    const [
      officers,
      primaryCaseCounts, secondaryCaseCounts,
      primaryPortfolioAgg, secondaryPortfolioAgg,
      primaryActivityAgg, secondaryActivityAgg,
      primaryPaymentAgg, secondaryPaymentAgg,
      primaryPromiseAgg, secondaryPromiseAgg,
    ] = await Promise.all([
      this.prisma.user.findMany({
        where: officerWhere,
        select: { id: true, fullName: true, role: true, office: { select: { name: true, code: true } } },
      }),
      // Primary active cases
      this.prisma.case.groupBy({
        by: ['assignedOfficerId'],
        where: { assignedOfficerId: { not: null }, status: 'ACTIVE' },
        _count: { id: true },
      }),
      // Secondary active cases
      this.prisma.case.groupBy({
        by: ['secondaryOfficerId'],
        where: { secondaryOfficerId: { not: null }, status: 'ACTIVE' },
        _count: { id: true },
      }),
      // Portfolio from primary assignments
      this.prisma.$queryRaw<{ officer_id: string; portfolio: string }[]>`
        SELECT c.assigned_officer_id AS officer_id,
               COALESCE(SUM(l.current_outstanding_balance), 0)::text AS portfolio
        FROM cases c JOIN loans l ON l.id = c.loan_id
        WHERE c.status = 'ACTIVE' AND c.assigned_officer_id IS NOT NULL
        GROUP BY c.assigned_officer_id
      `,
      // Portfolio from secondary assignments
      this.prisma.$queryRaw<{ officer_id: string; portfolio: string }[]>`
        SELECT c.secondary_officer_id AS officer_id,
               COALESCE(SUM(l.current_outstanding_balance), 0)::text AS portfolio
        FROM cases c JOIN loans l ON l.id = c.loan_id
        WHERE c.status = 'ACTIVE' AND c.secondary_officer_id IS NOT NULL
        GROUP BY c.secondary_officer_id
      `,
      // Activities logged by officer on their PRIMARY cases
      this.prisma.$queryRaw<{ officer_id: string; activity_type: string; cnt: string }[]>`
        SELECT a.officer_id, a.activity_type, COUNT(a.id)::text AS cnt
        FROM activities a
        JOIN cases c ON c.id = a.case_id AND c.assigned_officer_id = a.officer_id
        WHERE a.occurred_at >= ${from} AND a.occurred_at <= ${to}
        GROUP BY a.officer_id, a.activity_type
      `,
      // All activities on cases where officer is secondary
      this.prisma.$queryRaw<{ officer_id: string; activity_type: string; cnt: string }[]>`
        SELECT c.secondary_officer_id AS officer_id, a.activity_type, COUNT(a.id)::text AS cnt
        FROM activities a
        JOIN cases c ON c.id = a.case_id
        WHERE c.secondary_officer_id IS NOT NULL
          AND a.occurred_at >= ${from} AND a.occurred_at <= ${to}
        GROUP BY c.secondary_officer_id, a.activity_type
      `,
      // Payments recorded by officer on their PRIMARY cases
      this.prisma.$queryRaw<{ officer_id: string; cnt: string; total: string }[]>`
        SELECT p.officer_id, COUNT(p.id)::text AS cnt, COALESCE(SUM(p.amount), 0)::text AS total
        FROM payments p
        JOIN cases c ON c.id = p.case_id AND c.assigned_officer_id = p.officer_id
        WHERE p.payment_date >= ${from} AND p.payment_date <= ${to} AND p.voided_at IS NULL
        GROUP BY p.officer_id
      `,
      // All payments on cases where officer is secondary
      this.prisma.$queryRaw<{ officer_id: string; cnt: string; total: string }[]>`
        SELECT c.secondary_officer_id AS officer_id, COUNT(p.id)::text AS cnt, COALESCE(SUM(p.amount), 0)::text AS total
        FROM payments p
        JOIN cases c ON c.id = p.case_id
        WHERE c.secondary_officer_id IS NOT NULL
          AND p.payment_date >= ${from} AND p.payment_date <= ${to} AND p.voided_at IS NULL
        GROUP BY c.secondary_officer_id
      `,
      // Promises on PRIMARY cases: activities + agreement installments
      this.prisma.$queryRaw<{ officer_id: string; cnt: string; amount: string }[]>`
        SELECT c.assigned_officer_id AS officer_id,
               COUNT(*)::text AS cnt,
               COALESCE(SUM(amount), 0)::text AS amount
        FROM (
          SELECT a.case_id, a.promise_amount AS amount
          FROM activities a
          WHERE (a.activity_type = 'PROMISE_TO_PAY' OR a.outcome = 'PROMISE_RECEIVED')
            AND a.occurred_at >= ${from} AND a.occurred_at <= ${to}
          UNION ALL
          SELECT ag.case_id, ai.amount
          FROM agreement_installments ai
          JOIN agreements ag ON ag.id = ai.agreement_id AND ag.status = 'ACTIVE'
          WHERE ai.status IN ('PENDING','OVERDUE')
            AND ai.due_date >= ${from} AND ai.due_date <= ${to}
        ) src
        JOIN cases c ON c.id = src.case_id
        WHERE c.assigned_officer_id IS NOT NULL
        GROUP BY c.assigned_officer_id
      `,
      // Promises on SECONDARY cases: activities + agreement installments
      this.prisma.$queryRaw<{ officer_id: string; cnt: string; amount: string }[]>`
        SELECT c.secondary_officer_id AS officer_id,
               COUNT(*)::text AS cnt,
               COALESCE(SUM(amount), 0)::text AS amount
        FROM (
          SELECT a.case_id, a.promise_amount AS amount
          FROM activities a
          WHERE (a.activity_type = 'PROMISE_TO_PAY' OR a.outcome = 'PROMISE_RECEIVED')
            AND a.occurred_at >= ${from} AND a.occurred_at <= ${to}
          UNION ALL
          SELECT ag.case_id, ai.amount
          FROM agreement_installments ai
          JOIN agreements ag ON ag.id = ai.agreement_id AND ag.status = 'ACTIVE'
          WHERE ai.status IN ('PENDING','OVERDUE')
            AND ai.due_date >= ${from} AND ai.due_date <= ${to}
        ) src
        JOIN cases c ON c.id = src.case_id
        WHERE c.secondary_officer_id IS NOT NULL
        GROUP BY c.secondary_officer_id
      `,
    ]);

    // Build lookup maps — filter null keys (nullable FK fields from groupBy)
    const primaryCaseMap  = new Map(primaryCaseCounts.filter((r) => r.assignedOfficerId != null).map((r) => [r.assignedOfficerId as string, r._count.id]));
    const secondaryCaseMap = new Map(secondaryCaseCounts.filter((r) => r.secondaryOfficerId != null).map((r) => [r.secondaryOfficerId as string, r._count.id]));
    const primaryPortMap  = new Map(primaryPortfolioAgg.map((r) => [r.officer_id, Number(r.portfolio)]));
    const secondaryPortMap = new Map(secondaryPortfolioAgg.map((r) => [r.officer_id, Number(r.portfolio)]));
    const primaryPayMap   = new Map(primaryPaymentAgg.map((r) => [r.officer_id, { count: Number(r.cnt), sum: Number(r.total) }]));
    const secondaryPayMap = new Map(secondaryPaymentAgg.map((r) => [r.officer_id, { count: Number(r.cnt), sum: Number(r.total) }]));
    const primaryPromMap  = new Map(primaryPromiseAgg.map((r) => [r.officer_id, { count: Number(r.cnt), amount: Number(r.amount) }]));
    const secondaryPromMap = new Map(secondaryPromiseAgg.map((r) => [r.officer_id, { count: Number(r.cnt), amount: Number(r.amount) }]));

    type ActMap = Map<string, { total: number; calls: number; visits: number }>;
    const buildActMap = (rows: { officer_id: string; activity_type: string; cnt: string }[]): ActMap => {
      const m: ActMap = new Map();
      for (const r of rows) {
        if (!m.has(r.officer_id)) m.set(r.officer_id, { total: 0, calls: 0, visits: 0 });
        const e = m.get(r.officer_id)!;
        e.total += Number(r.cnt);
        if (CALL_TYPES.includes(r.activity_type))  e.calls  += Number(r.cnt);
        if (VISIT_TYPES.includes(r.activity_type)) e.visits += Number(r.cnt);
      }
      return m;
    };
    const primaryActMap   = buildActMap(primaryActivityAgg);
    const secondaryActMap = buildActMap(secondaryActivityAgg);

    const makeStats = (
      actMap: ActMap,
      payMap: Map<string, { count: number; sum: number }>,
      promMap: Map<string, { count: number; amount: number }>,
      caseMap: Map<string, number>,
      portMap: Map<string, number>,
      oid: string,
    ) => {
      const act  = actMap.get(oid)  ?? { total: 0, calls: 0, visits: 0 };
      const pay  = payMap.get(oid)  ?? { count: 0, sum: 0 };
      const prom = promMap.get(oid) ?? { count: 0, amount: 0 };
      const cases = caseMap.get(oid) ?? 0;
      const port  = portMap.get(oid) ?? 0;
      return {
        activeCases: cases,
        portfolio: port,
        totalActivities: act.total, calls: act.calls, visits: act.visits,
        promises: prom.count, promiseAmount: prom.amount,
        collectedAmount: pay.sum, paymentCount: pay.count,
        collectionRate: port > 0 ? +((pay.sum / port) * 100).toFixed(1) : null,
      };
    };

    return officers.map((o) => ({
      id: o.id, fullName: o.fullName, role: o.role, office: o.office,
      primary:   makeStats(primaryActMap,   primaryPayMap,   primaryPromMap,   primaryCaseMap,   primaryPortMap,   o.id),
      secondary: makeStats(secondaryActMap, secondaryPayMap, secondaryPromMap, secondaryCaseMap, secondaryPortMap, o.id),
    }));
  }

  async officeStats(query: { from?: string; to?: string }) {
    const from = query.from ? new Date(query.from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const toRaw = query.to ? new Date(query.to) : new Date();
    // Include full day for the `to` date
    const to = new Date(toRaw); to.setHours(23, 59, 59, 999);

    // All queries use COALESCE(c.office_id, u.office_id) so cases with null officeId
    // are attributed via their assigned officer's office.
    const [offices, caseAgg, paymentAgg, activityAgg, promiseAgg] = await Promise.all([
      this.prisma.office.findMany({
        where: { isActive: true },
        select: { id: true, name: true, code: true, _count: { select: { users: true } } },
        orderBy: { name: 'asc' },
      }),
      this.prisma.$queryRaw<{ eff_office_id: string; total: string; active: string; outstanding: string }[]>`
        SELECT
          COALESCE(c.office_id, u.office_id) AS eff_office_id,
          COUNT(c.id)::text AS total,
          COUNT(CASE WHEN c.status = 'ACTIVE' THEN 1 END)::text AS active,
          COALESCE(SUM(l.current_outstanding_balance), 0)::text AS outstanding
        FROM cases c
        LEFT JOIN users u ON u.id = c.assigned_officer_id
        LEFT JOIN loans l ON l.id = c.loan_id
        WHERE COALESCE(c.office_id, u.office_id) IS NOT NULL
        GROUP BY COALESCE(c.office_id, u.office_id)
      `,
      this.prisma.$queryRaw<{ eff_office_id: string; total: string }[]>`
        SELECT
          COALESCE(c.office_id, u.office_id) AS eff_office_id,
          COALESCE(SUM(p.amount), 0)::text AS total
        FROM payments p
        JOIN cases c ON c.id = p.case_id
        LEFT JOIN users u ON u.id = c.assigned_officer_id
        WHERE p.payment_date >= ${from} AND p.payment_date <= ${to}
          AND p.voided_at IS NULL
          AND COALESCE(c.office_id, u.office_id) IS NOT NULL
        GROUP BY COALESCE(c.office_id, u.office_id)
      `,
      this.prisma.$queryRaw<{ eff_office_id: string; cnt: string }[]>`
        SELECT
          COALESCE(c.office_id, u.office_id) AS eff_office_id,
          COUNT(a.id)::text AS cnt
        FROM activities a
        JOIN cases c ON c.id = a.case_id
        LEFT JOIN users u ON u.id = c.assigned_officer_id
        WHERE a.occurred_at >= ${from} AND a.occurred_at <= ${to}
          AND COALESCE(c.office_id, u.office_id) IS NOT NULL
        GROUP BY COALESCE(c.office_id, u.office_id)
      `,
      this.prisma.$queryRaw<{ eff_office_id: string; cnt: string; amount: string }[]>`
        SELECT
          COALESCE(c.office_id, u.office_id) AS eff_office_id,
          COUNT(pt.id)::text AS cnt,
          COALESCE(SUM(pt.promised_amount), 0)::text AS amount
        FROM promises_to_pay pt
        JOIN cases c ON c.id = pt.case_id
        LEFT JOIN users u ON u.id = c.assigned_officer_id
        WHERE pt.status = 'PENDING'
          AND COALESCE(c.office_id, u.office_id) IS NOT NULL
        GROUP BY COALESCE(c.office_id, u.office_id)
      `,
    ]);

    const caseMap    = new Map(caseAgg.map((r) => [r.eff_office_id, r]));
    const payMap     = new Map(paymentAgg.map((r) => [r.eff_office_id, Number(r.total)]));
    const actMap     = new Map(activityAgg.map((r) => [r.eff_office_id, Number(r.cnt)]));
    const promiseMap = new Map(promiseAgg.map((r) => [r.eff_office_id, r]));

    return offices.map((o) => {
      const c = caseMap.get(o.id);
      const pr = promiseMap.get(o.id);
      return {
        id: o.id, name: o.name, code: o.code,
        officerCount:    o._count.users,
        totalCases:      Number(c?.total ?? 0),
        activeCases:     Number(c?.active ?? 0),
        outstanding:     Number(c?.outstanding ?? 0),
        collected:       payMap.get(o.id) ?? 0,
        activities:      Number(actMap.get(o.id) ?? 0),
        pendingPromises: Number(pr?.cnt ?? 0),
        promisedAmount:  Number(pr?.amount ?? 0),
      };
    });
  }

  async institutionStats(query: { from?: string; to?: string; institutionId?: string; officerId?: string; officeId?: string }) {
    const from = query.from ? new Date(query.from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const to = query.to ? new Date(query.to) : new Date();
    const oid   = query.officerId ?? null;
    const offid = query.officeId  ?? null;

    const instWhere: any = { isActive: true };
    if (query.institutionId) instWhere.id = query.institutionId;

    const [institutions, caseAgg, paymentAgg, activityAgg] = await Promise.all([
      this.prisma.institution.findMany({
        where: instWhere,
        select: { id: true, name: true, shortName: true },
        orderBy: { name: 'asc' },
      }),
      oid
        ? this.prisma.$queryRaw<{ institution_id: string; total: string; active: string; outstanding: string; original: string }[]>`
            SELECT
              l.institution_id,
              COUNT(c.id)::text AS total,
              COUNT(CASE WHEN c.status = 'ACTIVE' THEN 1 END)::text AS active,
              COALESCE(SUM(l.current_outstanding_balance), 0)::text AS outstanding,
              COALESCE(SUM(l.original_loan_amount), 0)::text AS original
            FROM cases c
            JOIN loans l ON l.id = c.loan_id
            WHERE (c.assigned_officer_id = ${oid}::uuid OR c.secondary_officer_id = ${oid}::uuid)
            GROUP BY l.institution_id
          `
        : offid
        ? this.prisma.$queryRaw<{ institution_id: string; total: string; active: string; outstanding: string; original: string }[]>`
            SELECT
              l.institution_id,
              COUNT(c.id)::text AS total,
              COUNT(CASE WHEN c.status = 'ACTIVE' THEN 1 END)::text AS active,
              COALESCE(SUM(l.current_outstanding_balance), 0)::text AS outstanding,
              COALESCE(SUM(l.original_loan_amount), 0)::text AS original
            FROM cases c
            JOIN loans l ON l.id = c.loan_id
            WHERE (c.office_id = ${offid}::uuid OR c.assigned_officer_id IN (SELECT id FROM users WHERE office_id = ${offid}::uuid) OR c.secondary_officer_id IN (SELECT id FROM users WHERE office_id = ${offid}::uuid))
            GROUP BY l.institution_id
          `
        : this.prisma.$queryRaw<{ institution_id: string; total: string; active: string; outstanding: string; original: string }[]>`
            SELECT
              l.institution_id,
              COUNT(l.id)::text AS total,
              COUNT(CASE WHEN c.status = 'ACTIVE' THEN 1 END)::text AS active,
              COALESCE(SUM(l.current_outstanding_balance), 0)::text AS outstanding,
              COALESCE(SUM(l.original_loan_amount), 0)::text AS original
            FROM loans l
            LEFT JOIN cases c ON c.loan_id = l.id
            GROUP BY l.institution_id
          `,
      oid
        ? this.prisma.$queryRaw<{ institution_id: string; total: string }[]>`
            SELECT l.institution_id, COALESCE(SUM(p.amount), 0)::text AS total
            FROM payments p
            JOIN cases c ON c.id = p.case_id
            JOIN loans l ON l.id = c.loan_id
            WHERE p.payment_date >= ${from} AND p.payment_date <= ${to}
              AND p.voided_at IS NULL
              AND (c.assigned_officer_id = ${oid}::uuid OR c.secondary_officer_id = ${oid}::uuid)
            GROUP BY l.institution_id
          `
        : offid
        ? this.prisma.$queryRaw<{ institution_id: string; total: string }[]>`
            SELECT l.institution_id, COALESCE(SUM(p.amount), 0)::text AS total
            FROM payments p
            JOIN cases c ON c.id = p.case_id
            JOIN loans l ON l.id = c.loan_id
            WHERE p.payment_date >= ${from} AND p.payment_date <= ${to}
              AND p.voided_at IS NULL
              AND (c.office_id = ${offid}::uuid OR c.assigned_officer_id IN (SELECT id FROM users WHERE office_id = ${offid}::uuid) OR c.secondary_officer_id IN (SELECT id FROM users WHERE office_id = ${offid}::uuid))
            GROUP BY l.institution_id
          `
        : this.prisma.$queryRaw<{ institution_id: string; total: string }[]>`
            SELECT l.institution_id, COALESCE(SUM(p.amount), 0)::text AS total
            FROM payments p
            JOIN cases c ON c.id = p.case_id
            JOIN loans l ON l.id = c.loan_id
            WHERE p.payment_date >= ${from} AND p.payment_date <= ${to}
              AND p.voided_at IS NULL
            GROUP BY l.institution_id
          `,
      oid
        ? this.prisma.$queryRaw<{ institution_id: string; cnt: string }[]>`
            SELECT l.institution_id, COUNT(a.id)::text AS cnt
            FROM activities a
            JOIN cases c ON c.id = a.case_id
            JOIN loans l ON l.id = c.loan_id
            WHERE a.occurred_at >= ${from} AND a.occurred_at <= ${to}
              AND (c.assigned_officer_id = ${oid}::uuid OR c.secondary_officer_id = ${oid}::uuid)
            GROUP BY l.institution_id
          `
        : offid
        ? this.prisma.$queryRaw<{ institution_id: string; cnt: string }[]>`
            SELECT l.institution_id, COUNT(a.id)::text AS cnt
            FROM activities a
            JOIN cases c ON c.id = a.case_id
            JOIN loans l ON l.id = c.loan_id
            WHERE a.occurred_at >= ${from} AND a.occurred_at <= ${to}
              AND (c.office_id = ${offid}::uuid OR c.assigned_officer_id IN (SELECT id FROM users WHERE office_id = ${offid}::uuid) OR c.secondary_officer_id IN (SELECT id FROM users WHERE office_id = ${offid}::uuid))
            GROUP BY l.institution_id
          `
        : this.prisma.$queryRaw<{ institution_id: string; cnt: string }[]>`
            SELECT l.institution_id, COUNT(a.id)::text AS cnt
            FROM activities a
            JOIN cases c ON c.id = a.case_id
            JOIN loans l ON l.id = c.loan_id
            WHERE a.occurred_at >= ${from} AND a.occurred_at <= ${to}
            GROUP BY l.institution_id
          `,
    ]);

    const totalMap    = new Map(caseAgg.map((r) => [r.institution_id, Number(r.total)]));
    const activeMap   = new Map(caseAgg.map((r) => [r.institution_id, Number(r.active)]));
    const outstandMap = new Map(caseAgg.map((r) => [r.institution_id, { outstanding: Number(r.outstanding), original: Number(r.original) }]));
    const payMap      = new Map(paymentAgg.map((r) => [r.institution_id, Number(r.total)]));
    const actMap      = new Map(activityAgg.map((r) => [r.institution_id, Number(r.cnt)]));

    return institutions.map((inst) => ({
      id: inst.id, name: inst.name, shortName: inst.shortName,
      totalCases: totalMap.get(inst.id) ?? 0,
      activeCases: activeMap.get(inst.id) ?? 0,
      collected: payMap.get(inst.id) ?? 0,
      activities: actMap.get(inst.id) ?? 0,
      totalOutstanding: outstandMap.get(inst.id)?.outstanding ?? 0,
      totalOriginal: outstandMap.get(inst.id)?.original ?? 0,
    }));
  }

  async activityTrend(query: { from?: string; to?: string; officeId?: string; officerId?: string }) {
    const CALL_TYPES  = ['CALL', 'CALL_BORROWER', 'CALL_GUARANTOR', 'SMS', 'WARNING_LETTER'];
    const VISIT_TYPES = ['VISIT', 'FIELD_VISIT', 'VISIT_BORROWER', 'VISIT_GUARANTOR', 'MEETING_BORROWER', 'MEETING_GUARANTOR'];

    // Parse date-only strings as local midnight to avoid UTC day-shift
    const parseDate = (s: string) => {
      const parts = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
      return parts ? new Date(+parts[1], +parts[2] - 1, +parts[3]) : new Date(s);
    };
    const from = query.from ? parseDate(query.from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const to   = query.to   ? parseDate(query.to)   : new Date();
    // Make `to` inclusive: cover the full last day
    to.setHours(23, 59, 59, 999);

    const diffDays = (to.getTime() - from.getTime()) / 86_400_000;
    // ≤14 days → daily, ≤400 days → weekly (covers 6 months ~183d and this year ~301d), else monthly
    const mode: 'day' | 'week' | 'month' = diffDays <= 14 ? 'day' : diffDays <= 400 ? 'week' : 'month';

    // For week mode, rewind fetch start to the Monday that starts the first bucket.
    // For month mode, rewind to the 1st of the from-month so the first bucket covers the full month.
    let fetchFrom = new Date(from);
    if (mode === 'week') {
      const dow = fetchFrom.getDay();
      fetchFrom.setDate(fetchFrom.getDate() - (dow === 0 ? 6 : dow - 1));
      fetchFrom.setHours(0, 0, 0, 0);
    } else if (mode === 'month') {
      fetchFrom = new Date(from.getFullYear(), from.getMonth(), 1);
    }

    const actWhere: any = { occurredAt: { gte: fetchFrom, lte: to } };
    if (query.officerId) {
      actWhere.officerId = query.officerId;
    } else if (query.officeId) {
      const officeOfficers = await this.prisma.user.findMany({
        where: { officeId: query.officeId },
        select: { id: true },
      });
      const officerIds = officeOfficers.map((u) => u.id);
      actWhere.case = officerIds.length > 0
        ? { OR: [{ officeId: query.officeId }, { assignedOfficerId: { in: officerIds } }, { secondaryOfficerId: { in: officerIds } }] }
        : { officeId: query.officeId };
    }

    const activities = await this.prisma.activity.findMany({
      where: actWhere,
      select: { activityType: true, occurredAt: true },
      orderBy: { occurredAt: 'asc' },
    });

    // Local-date helper: "YYYY-MM-DD"
    const localDay = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    // Local-month helper: "YYYY-MM"
    const localMonth = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

    type Bucket = { label: string; key: string; calls: number; visits: number; other: number };
    const buckets: Bucket[] = [];

    if (mode === 'day') {
      const d = new Date(from); d.setHours(0, 0, 0, 0);
      const end = new Date(to);
      while (d <= end) {
        buckets.push({ label: `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`, key: localDay(d), calls: 0, visits: 0, other: 0 });
        d.setDate(d.getDate() + 1);
      }
    } else if (mode === 'week') {
      const d = new Date(fetchFrom);
      while (d <= to) {
        buckets.push({ label: `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`, key: localDay(d), calls: 0, visits: 0, other: 0 });
        d.setDate(d.getDate() + 7);
      }
    } else {
      const d = new Date(from.getFullYear(), from.getMonth(), 1);
      while (d <= to) {
        // Add year suffix when the month is in a different year than `from`, or when it's January mid-range
        const needsYear = d.getFullYear() !== from.getFullYear() || (buckets.length > 0 && d.getMonth() === 0);
        const yearSuffix = needsYear ? ` '${String(d.getFullYear()).slice(2)}` : '';
        buckets.push({ label: MONTH_SHORT[d.getMonth()] + yearSuffix, key: localMonth(d), calls: 0, visits: 0, other: 0 });
        d.setMonth(d.getMonth() + 1);
      }
    }

    for (const act of activities) {
      const d = new Date(act.occurredAt);
      let key: string;
      if (mode === 'day') {
        key = localDay(d);
      } else if (mode === 'week') {
        const dow = d.getDay();
        const mon = new Date(d); mon.setHours(0, 0, 0, 0);
        mon.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
        key = localDay(mon);
      } else {
        key = localMonth(d);
      }
      const bucket = buckets.find((b) => b.key === key);
      if (!bucket) continue;
      if (CALL_TYPES.includes(act.activityType))  bucket.calls++;
      else if (VISIT_TYPES.includes(act.activityType)) bucket.visits++;
      else bucket.other++;
    }

    return { mode, buckets };
  }

  async activityBreakdown(query: { from?: string; to?: string; officeId?: string; officerId?: string }) {
    const from = query.from ? new Date(query.from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const to   = query.to   ? new Date(query.to)   : new Date();
    to.setHours(23, 59, 59, 999);

    const CALL_TYPES    = ['CALL', 'CALL_BORROWER', 'CALL_GUARANTOR'];
    const VISIT_TYPES   = ['VISIT', 'FIELD_VISIT', 'VISIT_BORROWER', 'VISIT_GUARANTOR'];
    const MEETING_TYPES = ['MEETING_BORROWER', 'MEETING_GUARANTOR'];
    const SMS_TYPES     = ['SMS'];
    const LETTER_TYPES  = ['LETTER', 'WARNING_LETTER'];
    const LEGAL_TYPES   = ['LEGAL_ACTION'];

    const officerWhere: any = { isActive: true, role: { in: ['OFFICER', 'MANAGER'] as any[] } };
    if (query.officeId)  officerWhere.officeId = query.officeId;
    if (query.officerId) officerWhere.id = query.officerId;

    const officers = await this.prisma.user.findMany({
      where: officerWhere,
      select: { id: true, fullName: true, office: { select: { name: true } } },
    });
    const officerIds = officers.map((o) => o.id);
    if (officerIds.length === 0) return [];

    const actRows = await this.prisma.activity.groupBy({
      by: ['officerId', 'activityType'],
      where: { officerId: { in: officerIds }, occurredAt: { gte: from, lte: to } },
      _count: { id: true },
    });

    const typeMap = new Map<string, Map<string, number>>();
    for (const r of actRows) {
      if (!r.officerId) continue;
      if (!typeMap.has(r.officerId)) typeMap.set(r.officerId, new Map());
      const m = typeMap.get(r.officerId)!;
      m.set(r.activityType, (m.get(r.activityType) ?? 0) + r._count.id);
    }

    const sumTypes = (m: Map<string, number>, types: string[]) =>
      types.reduce((s, t) => s + (m.get(t) ?? 0), 0);

    return officers.map((o) => {
      const m = typeMap.get(o.id) ?? new Map<string, number>();
      const calls    = sumTypes(m, CALL_TYPES);
      const visits   = sumTypes(m, VISIT_TYPES);
      const meetings = sumTypes(m, MEETING_TYPES);
      const sms      = sumTypes(m, SMS_TYPES);
      const letters  = sumTypes(m, LETTER_TYPES);
      const legal    = sumTypes(m, LEGAL_TYPES);
      const total    = calls + visits + meetings + sms + letters + legal;
      return { id: o.id, fullName: o.fullName, office: o.office, calls, visits, meetings, sms, letters, legal, total };
    }).filter((o) => o.total > 0).sort((a, b) => b.total - a.total);
  }

  async promiseStats() {
    const rows = await this.prisma.$queryRaw<{ status: string; cnt: string; min_date: string; max_date: string }[]>`
      SELECT status, COUNT(*)::text AS cnt,
             MIN(promise_date)::text AS min_date,
             MAX(promise_date)::text AS max_date
      FROM promises_to_pay
      GROUP BY status
      ORDER BY cnt DESC
    `;
    const payments = await this.prisma.payment.count({ where: { voidedAt: null } });
    const paymentDates = await this.prisma.$queryRaw<{ min_date: string; max_date: string }[]>`
      SELECT MIN(payment_date)::text AS min_date, MAX(payment_date)::text AS max_date
      FROM payments WHERE voided_at IS NULL
    `;
    const matchCount = await this.prisma.$queryRaw<{ cnt: string }[]>`
      SELECT COUNT(DISTINCT pt.id)::text AS cnt
      FROM promises_to_pay pt
      JOIN payments p ON p.case_id = pt.case_id AND p.voided_at IS NULL
      WHERE pt.status IN ('PENDING', 'BROKEN')
    `;
    return {
      statuses: rows,
      totalPayments: payments,
      paymentDateRange: paymentDates[0],
      promisesWithAnyPaymentOnSameCase: matchCount[0]?.cnt ?? '0',
    };
  }

  async retroactiveFulfillPromises(): Promise<{ updated: number }> {
    // For every PENDING promise where a payment exists for the same case on or after the promise date,
    // mark it as KEPT or PARTIAL — mirrors the auto-fulfill that runs on manual payment registration.
    const result = await this.prisma.$executeRaw`
      UPDATE promises_to_pay pt
      SET
        status      = (CASE WHEN sub.amount::numeric >= pt.promised_amount THEN 'KEPT' ELSE 'PARTIAL' END)::"PromiseStatus",
        fulfilled_amount = sub.amount::numeric,
        fulfilled_at     = sub.payment_date::date,
        updated_at       = NOW()
      FROM (
        SELECT DISTINCT ON (pt2.id)
          pt2.id,
          p.amount,
          p.payment_date
        FROM promises_to_pay pt2
        JOIN payments p ON p.case_id = pt2.case_id
          AND p.voided_at IS NULL
          AND p.payment_date::date >= pt2.promise_date - INTERVAL '90 days'
          AND p.payment_date::date <= pt2.promise_date + INTERVAL '90 days'
        WHERE pt2.status IN ('PENDING', 'BROKEN')
        ORDER BY pt2.id, ABS(p.payment_date::date - pt2.promise_date) ASC
      ) sub
      WHERE pt.id = sub.id
    `;
    return { updated: result as unknown as number };
  }

  async promiseFulfillment(query: { from?: string; to?: string; officeId?: string; officerId?: string }) {
    const from = query.from ? new Date(query.from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const to   = query.to   ? new Date(query.to)   : new Date();
    // Filter by when the promise was recorded (created_at), not by promise_date (the due date)
    const fromDate = from.toISOString().slice(0, 10);
    const toDate   = to.toISOString().slice(0, 10);
    const today    = new Date().toISOString().slice(0, 10);

    const officerWhere: any = { isActive: true, role: { in: ['OFFICER', 'MANAGER'] as any[] } };
    if (query.officeId)  officerWhere.officeId = query.officeId;
    if (query.officerId) officerWhere.id = query.officerId;

    const officers = await this.prisma.user.findMany({
      where: officerWhere,
      select: { id: true, fullName: true, office: { select: { name: true } } },
    });
    const officerIds = officers.map((o) => o.id);
    if (officerIds.length === 0) return [];

    // Source 1: promises_to_pay created in the period, grouped by the case's assigned officer.
    // Query promises_to_pay directly so status (KEPT/PARTIAL/PENDING) is always accurate,
    // regardless of whether the promise has a linked activity_id.
    const actPromRows = await this.prisma.$queryRaw<{ officer_id: string; made: string; kept: string; missed: string }[]>`
      SELECT
        c.assigned_officer_id AS officer_id,
        COUNT(pt.id)::text AS made,
        COUNT(CASE WHEN pt.status IN ('KEPT','PARTIAL') THEN 1 END)::text AS kept,
        COUNT(CASE WHEN pt.status IN ('BROKEN','CANCELLED')
                     OR (pt.status = 'PENDING' AND pt.promise_date < ${today}::date) THEN 1 END)::text AS missed
      FROM promises_to_pay pt
      JOIN cases c ON c.id = pt.case_id
      WHERE pt.created_at::date >= ${fromDate}::date AND pt.created_at::date <= ${toDate}::date
        AND c.assigned_officer_id = ANY(${officerIds}::uuid[])
      GROUP BY c.assigned_officer_id
    `;

    // Source 2: agreement installments due in the period (each installment = an implicit promise)
    const instRows = await this.prisma.$queryRaw<{ officer_id: string; made: string; kept: string; missed: string }[]>`
      SELECT
        c.assigned_officer_id AS officer_id,
        COUNT(ai.id)::text AS made,
        COUNT(CASE WHEN ai.status = 'PAID' THEN 1 END)::text AS kept,
        COUNT(CASE WHEN ai.status = 'OVERDUE' THEN 1 END)::text AS missed
      FROM agreement_installments ai
      JOIN agreements ag ON ag.id = ai.agreement_id AND ag.status = 'ACTIVE'
      JOIN cases c ON c.id = ag.case_id
      WHERE ai.due_date >= ${fromDate}::date AND ai.due_date <= ${toDate}::date
        AND c.assigned_officer_id = ANY(${officerIds}::uuid[])
      GROUP BY c.assigned_officer_id
    `;

    // Merge both sources per officer
    const promMap = new Map<string, { made: number; kept: number; missed: number }>();
    for (const rows of [actPromRows, instRows]) {
      for (const r of rows) {
        const cur = promMap.get(r.officer_id) ?? { made: 0, kept: 0, missed: 0 };
        promMap.set(r.officer_id, {
          made:   cur.made   + Number(r.made),
          kept:   cur.kept   + Number(r.kept),
          missed: cur.missed + Number(r.missed),
        });
      }
    }

    return officers.map((o) => {
      const p = promMap.get(o.id) ?? { made: 0, kept: 0, missed: 0 };
      const due = p.kept + p.missed;
      const rate = due > 0 ? Math.round((p.kept / due) * 100) : null;
      return { id: o.id, fullName: o.fullName, office: o.office, made: p.made, kept: p.kept, missed: p.missed, due, rate };
    }).filter((o) => o.made > 0 || o.kept > 0).sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));
  }
}
