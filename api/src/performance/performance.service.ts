import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { caseScopeSql, caseScopeWhere, kosovoToday, pickedOfficer, resolveCaseScope } from '../common/case-scope';
import { ACTIVE_PROMISE_FILTER, currentPromise, promiseBucket } from '../promises/promise-logic';

/** 'YYYY-MM-DD' of a UTC-midnight date, so SQL can cast it with ::date (independent of any time zone). */
const ymd = (d: Date) => d.toISOString().slice(0, 10);

const MONTH_SHORT = ['Jan','Shk','Mar','Pri','Maj','Qer','Kor','Gus','Sht','Tet','Nën','Dhj'];

@Injectable()
export class PerformanceService {
  constructor(private prisma: PrismaService) {}

  pickedOfficer(user: any, officerId?: string) {
    return pickedOfficer(this.prisma as any, user, officerId);
  }

  async officerStats(query: { from?: string; to?: string; officeId?: string; officerId?: string }) {
    // Whole calendar days, both ends included: timestamps run to the end of the last day, date columns compare as dates.
    const now = new Date();
    const fromDay = query.from ? query.from.slice(0, 10) : ymd(new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1)));
    const toDay = query.to ? query.to.slice(0, 10) : ymd(now);
    const from = new Date(`${fromDay}T00:00:00.000Z`);
    const to = new Date(`${toDay}T23:59:59.999Z`);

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
        WHERE a.deleted_at IS NULL AND a.occurred_at >= ${from} AND a.occurred_at <= ${to}
        GROUP BY a.officer_id, a.activity_type
      `,
      // All activities on cases where officer is secondary
      this.prisma.$queryRaw<{ officer_id: string; activity_type: string; cnt: string }[]>`
        SELECT c.secondary_officer_id AS officer_id, a.activity_type, COUNT(a.id)::text AS cnt
        FROM activities a
        JOIN cases c ON c.id = a.case_id
        WHERE c.secondary_officer_id IS NOT NULL
          AND a.deleted_at IS NULL AND a.occurred_at >= ${from} AND a.occurred_at <= ${to}
        GROUP BY c.secondary_officer_id, a.activity_type
      `,
      // Payments on the officer's PRIMARY cases — the primary officer gets the credit for collections on their cases
      this.prisma.$queryRaw<{ officer_id: string; cnt: string; total: string }[]>`
        SELECT c.assigned_officer_id AS officer_id, COUNT(p.id)::text AS cnt, COALESCE(SUM(p.amount), 0)::text AS total
        FROM payments p
        JOIN cases c ON c.id = p.case_id
        WHERE c.assigned_officer_id IS NOT NULL
          AND p.payment_date >= ${fromDay}::date AND p.payment_date <= ${toDay}::date AND p.voided_at IS NULL
        GROUP BY c.assigned_officer_id
      `,
      // All payments on cases where officer is secondary
      this.prisma.$queryRaw<{ officer_id: string; cnt: string; total: string }[]>`
        SELECT c.secondary_officer_id AS officer_id, COUNT(p.id)::text AS cnt, COALESCE(SUM(p.amount), 0)::text AS total
        FROM payments p
        JOIN cases c ON c.id = p.case_id
        WHERE c.secondary_officer_id IS NOT NULL
          AND p.payment_date >= ${fromDay}::date AND p.payment_date <= ${toDay}::date AND p.voided_at IS NULL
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
            AND a.deleted_at IS NULL
            AND a.occurred_at >= ${from} AND a.occurred_at <= ${to}
          UNION ALL
          SELECT ag.case_id, ai.amount
          FROM agreement_installments ai
          JOIN agreements ag ON ag.id = ai.agreement_id AND ag.status = 'ACTIVE'
          WHERE ai.status IN ('PENDING','OVERDUE')
            AND ai.due_date >= ${fromDay}::date AND ai.due_date <= ${toDay}::date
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
            AND a.deleted_at IS NULL
            AND a.occurred_at >= ${from} AND a.occurred_at <= ${to}
          UNION ALL
          SELECT ag.case_id, ai.amount
          FROM agreement_installments ai
          JOIN agreements ag ON ag.id = ai.agreement_id AND ag.status = 'ACTIVE'
          WHERE ai.status IN ('PENDING','OVERDUE')
            AND ai.due_date >= ${fromDay}::date AND ai.due_date <= ${toDay}::date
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
      where: { officerId: { in: officerIds }, deletedAt: null, occurredAt: { gte: from, lte: to } },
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
        COUNT(CASE WHEN pt.status = 'BROKEN'
                     OR (pt.status = 'PENDING' AND pt.promise_date < ${today}::date) THEN 1 END)::text AS missed
      FROM promises_to_pay pt
      JOIN cases c ON c.id = pt.case_id
      WHERE pt.created_at::date >= ${fromDate}::date AND pt.created_at::date <= ${toDate}::date
        AND c.assigned_officer_id = ANY(${officerIds}::uuid[])
        -- RESCHEDULED (client gave a new date) and CANCELLED (entered by mistake) are neutral
        AND pt.status NOT IN ('RESCHEDULED','CANCELLED')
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

  // ─────────────────────────────────────────────────────────────────────────────
  // Charts of the Performance / Analytics pages
  // Definitions (see docs/BUSINESS_LOGIC.md §9):
  //  - collected by an officer = non-voided payments on the officer's own (primary) clients
  //  - activities of an officer = non-deleted calls/visits/meetings/SMS/letters/legal actions they logged
  // ─────────────────────────────────────────────────────────────────────────────

  /** Calendar month (Kosovo) as { y, m (0-11) }. */
  private kosovoMonth(now = new Date()) {
    const t = kosovoToday(now);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() };
  }

  /**
   * Collections (€) and number of payments over time, for the trend chart.
   * From/to are calendar days, both included (default: the last `months` months).
   * Up to about three months is shown week by week (Monday first), longer periods month by month.
   */
  async monthlySeries(query: { officerId?: string; officeId?: string; months?: number; from?: string; to?: string }) {
    const months = Math.min(Math.max(query.months ?? 12, 1), 36);
    const scope = await resolveCaseScope(this.prisma as any, query);
    const { y, m } = this.kosovoMonth();
    const today = kosovoToday();
    const day = /^\d{4}-\d{2}-\d{2}$/;
    const given = !!(query.from && query.to && day.test(query.from) && day.test(query.to));
    const from = given ? new Date(`${query.from}T00:00:00.000Z`) : new Date(Date.UTC(y, m - (months - 1), 1));
    const to = given ? new Date(`${query.to}T00:00:00.000Z`) : new Date(Date.UTC(y, m + 1, 0));
    const unit: 'week' | 'month' = given && to.getTime() - from.getTime() <= 92 * 86_400_000 ? 'week' : 'month';
    const end = new Date(to.getTime() + 86_400_000); // exclusive

    const rows = await this.prisma.$queryRaw<{ day: string; total: string; cnt: string }[]>`
      SELECT to_char(p.payment_date, 'YYYY-MM-DD') AS day,
             COALESCE(SUM(p.amount), 0)::text AS total,
             COUNT(p.id)::text AS cnt
      FROM payments p
      JOIN cases c ON c.id = p.case_id
      WHERE p.voided_at IS NULL
        AND p.payment_date >= ${ymd(from)}::date AND p.payment_date < ${ymd(end)}::date
        AND ${caseScopeSql(scope)}
      GROUP BY 1
    `;

    const startOf = (d: Date) => unit === 'week'
      ? new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)))
      : new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    const next = (d: Date) => unit === 'week'
      ? new Date(d.getTime() + 7 * 86_400_000)
      : new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));

    const sums = new Map<string, { collected: number; payments: number }>();
    for (const r of rows) {
      const key = ymd(startOf(new Date(`${r.day}T00:00:00.000Z`)));
      const v = sums.get(key) ?? { collected: 0, payments: 0 };
      sums.set(key, { collected: v.collected + Number(r.total), payments: v.payments + Number(r.cnt) });
    }

    const FULL = ['Janar','Shkurt','Mars','Prill','Maj','Qershor','Korrik','Gusht','Shtator','Tetor','Nëntor','Dhjetor'];
    const current = ymd(startOf(today));
    const out: { key: string; label: string; year: number; fullLabel: string; collected: number; payments: number; isCurrent: boolean }[] = [];
    for (let d = startOf(from); d <= to; d = next(d)) {
      const key = ymd(d);
      const v = sums.get(key) ?? { collected: 0, payments: 0 };
      // the first week counts only from the first day of the period
      const first = d < from ? from : d;
      const weekLabel = `${first.getUTCDate()} ${MONTH_SHORT[first.getUTCMonth()]}`;
      out.push({
        key,
        label: unit === 'week' ? weekLabel : MONTH_SHORT[d.getUTCMonth()] + (d.getUTCFullYear() !== y ? ` '${String(d.getUTCFullYear()).slice(2)}` : ''),
        year: d.getUTCFullYear(),
        fullLabel: unit === 'week' ? `Java nga ${weekLabel}` : `${FULL[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
        collected: v.collected,
        payments: v.payments,
        isCurrent: key === current,
      });
    }
    return {
      scope: scope.officerId ? 'officer' : scope.officeId ? 'office' : 'all',
      unit,
      months: out, // one entry per bar: a week or a month
      totals: {
        collected: out.reduce((s, r) => s + r.collected, 0),
        payments: out.reduce((s, r) => s + r.payments, 0),
      },
    };
  }

  /**
   * Every active officer of DLR with the collections and activities of a period (default: this month).
   * Visible to everybody (company decision: officers compare themselves with the whole team).
   */
  async teamMonth(query: { from?: string; to?: string } = {}) {
    // defaults to the current month; with from/to it covers those calendar days (both included)
    const { y, m } = this.kosovoMonth();
    const day = /^\d{4}-\d{2}-\d{2}$/;
    const from = query.from && day.test(query.from) ? new Date(`${query.from}T00:00:00.000Z`) : new Date(Date.UTC(y, m, 1));
    const to = query.to && day.test(query.to)
      ? new Date(new Date(`${query.to}T00:00:00.000Z`).getTime() + 86_400_000)
      : new Date(Date.UTC(y, m + 1, 1)); // exclusive
    const FULL = ['Janar','Shkurt','Mars','Prill','Maj','Qershor','Korrik','Gusht','Shtator','Tetor','Nëntor','Dhjetor'];

    const [officers, pay, act] = await Promise.all([
      this.prisma.user.findMany({
        where: { isActive: true, role: { in: ['OFFICER', 'MANAGER'] as any[] } },
        select: { id: true, fullName: true, officeId: true, office: { select: { name: true } } },
      }),
      this.prisma.$queryRaw<{ officer_id: string; total: string; cnt: string }[]>`
        SELECT c.assigned_officer_id AS officer_id, COALESCE(SUM(p.amount), 0)::text AS total, COUNT(p.id)::text AS cnt
        FROM payments p JOIN cases c ON c.id = p.case_id
        WHERE p.voided_at IS NULL AND c.assigned_officer_id IS NOT NULL
          AND p.payment_date >= ${ymd(from)}::date AND p.payment_date < ${ymd(to)}::date
        GROUP BY c.assigned_officer_id
      `,
      this.prisma.activity.groupBy({
        by: ['officerId', 'activityType'],
        where: {
          deletedAt: null,
          occurredAt: { gte: from, lt: to },
          activityType: { in: ['CALL', 'CALL_BORROWER', 'CALL_GUARANTOR', 'VISIT', 'FIELD_VISIT', 'VISIT_BORROWER', 'VISIT_GUARANTOR', 'MEETING_BORROWER', 'MEETING_GUARANTOR', 'SMS', 'LETTER', 'WARNING_LETTER', 'LEGAL_ACTION'] as any[] },
        },
        _count: { id: true },
      }),
    ]);

    const payMap = new Map(pay.map((r) => [r.officer_id, { collected: Number(r.total), payments: Number(r.cnt) }]));
    const CALLS = ['CALL', 'CALL_BORROWER', 'CALL_GUARANTOR'];
    const VISITS = ['VISIT', 'FIELD_VISIT', 'VISIT_BORROWER', 'VISIT_GUARANTOR', 'MEETING_BORROWER', 'MEETING_GUARANTOR'];
    const actMap = new Map<string, { calls: number; visits: number; other: number }>();
    for (const r of act) {
      if (!r.officerId) continue;
      const e = actMap.get(r.officerId) ?? { calls: 0, visits: 0, other: 0 };
      const n = r._count.id;
      if (CALLS.includes(r.activityType)) e.calls += n;
      else if (VISITS.includes(r.activityType)) e.visits += n;
      else e.other += n;
      actMap.set(r.officerId, e);
    }

    return {
      month: `${FULL[m]} ${y}`,
      officers: officers.map((o) => {
        const p = payMap.get(o.id) ?? { collected: 0, payments: 0 };
        const a = actMap.get(o.id) ?? { calls: 0, visits: 0, other: 0 };
        return {
          id: o.id,
          fullName: o.fullName,
          office: o.office?.name ?? null,
          officeId: o.officeId ?? null,
          collected: p.collected,
          payments: p.payments,
          activities: a.calls + a.visits + a.other,
          calls: a.calls,
          visits: a.visits,
          other: a.other,
        };
      }),
    };
  }

  /**
   * How many clients have a date that already passed, per filter of the Klientët page
   * (same rules as the tabs, so the numbers match what staff see when they click through):
   *  - followUp   : "Ndjekja e radhës" date before today
   *  - promises   : the client's current promise date already passed and is not paid (= late + failed)
   *  - late       : "Vonesat"    — promise 1–30 days late
   *  - failed     : "Dështimet"  — promise more than 30 days late
   * For an office or the whole company the same numbers also come officer by officer (`officers`),
   * by each client's primary officer.
   */
  async overdueMonitor(query: { officerId?: string; officeId?: string }) {
    const scope = await resolveCaseScope(this.prisma as any, query);
    const today = kosovoToday();
    const tomorrow = new Date(today); tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const base: any = { archivedAt: null };
    const scopeWhere = caseScopeWhere(scope);

    const [followUps, followUpToday, candidates] = await Promise.all([
      this.prisma.case.groupBy({
        by: ['assignedOfficerId'],
        where: { AND: [base, scopeWhere, { nextActionDate: { lt: today } }] },
        _count: { id: true },
      }),
      this.prisma.case.count({ where: { AND: [base, scopeWhere, { nextActionDate: { gte: today, lt: tomorrow } }] } }),
      this.prisma.case.findMany({
        where: {
          AND: [
            base, scopeWhere,
            { OR: [
              { promises: { some: ACTIVE_PROMISE_FILTER } },
              { agreements: { some: { status: { in: ['ACTIVE', 'BROKEN'] as any[] }, installments: { some: { status: { in: ['PENDING', 'OVERDUE'] as any[] } } } } } },
            ] },
          ],
        },
        select: {
          assignedOfficerId: true,
          promises: {
            where: ACTIVE_PROMISE_FILTER,
            orderBy: [{ createdAt: 'desc' as const }, { promiseDate: 'desc' as const }],
            take: 1,
            select: { promiseDate: true, promisedAmount: true, status: true },
          },
          agreements: {
            where: { status: { in: ['ACTIVE', 'BROKEN'] as any[] } },
            orderBy: { createdAt: 'desc' as const },
            take: 1,
            select: { installments: { where: { status: { in: ['PENDING', 'OVERDUE'] as any[] } }, orderBy: { dueDate: 'asc' as const }, take: 2, select: { dueDate: true, amount: true, status: true } } },
          },
        },
      }),
    ]);

    // one row per officer ('' = clients without a primary officer)
    const perOfficer = new Map<string, { followUp: number; late: number; failed: number }>();
    const rowOf = (id: string | null) => {
      let row = perOfficer.get(id ?? '');
      if (!row) perOfficer.set(id ?? '', (row = { followUp: 0, late: 0, failed: 0 }));
      return row;
    };
    let followUpOverdue = 0;
    for (const f of followUps) {
      followUpOverdue += f._count.id;
      rowOf(f.assignedOfficerId).followUp += f._count.id;
    }

    let late = 0, failed = 0, promisesToday = 0, upcoming = 0;
    for (const c of candidates as any[]) {
      const cp = currentPromise(c.promises?.[0], c.agreements?.[0]?.installments ?? [], today);
      if (!cp) continue;
      const b = promiseBucket(cp.promiseDate, today);
      if (b.isLate31plus) { failed++; rowOf(c.assignedOfficerId).failed++; }
      else if (b.isLate1to30) { late++; rowOf(c.assignedOfficerId).late++; }
      else if (b.isToday) promisesToday++;
      else upcoming++;
    }
    return {
      scope: scope.officerId ? 'officer' : scope.officeId ? 'office' : 'all',
      asOf: today.toISOString().slice(0, 10),
      followUp: followUpOverdue,
      promises: late + failed,
      late,
      failed,
      today: { followUp: followUpToday, promises: promisesToday },
      upcomingPromises: upcoming,
      officers: scope.officerId ? undefined : await this.overdueByOfficer(scope.officeId, perOfficer),
    };
  }

  /** Every officer of the office (or of DLR), also those with nothing overdue; most overdue first. */
  private async overdueByOfficer(officeId: string | undefined, counts: Map<string, { followUp: number; late: number; failed: number }>) {
    const users = await this.prisma.user.findMany({
      where: { OR: [
        { isActive: true, role: { in: ['OFFICER', 'MANAGER'] as any[] }, ...(officeId ? { officeId } : {}) },
        { id: { in: [...counts.keys()].filter(Boolean) } },
      ] },
      select: { id: true, fullName: true },
    });
    const none = { followUp: 0, late: 0, failed: 0 };
    const rows: { id: string | null; name: string; followUp: number; late: number; failed: number }[] =
      users.map((u) => ({ id: u.id, name: u.fullName, ...(counts.get(u.id) ?? none) }));
    if (counts.has('')) rows.push({ id: null, name: 'Pa zyrtar', ...counts.get('')! });
    const sum = (r: { followUp: number; late: number; failed: number }) => r.followUp + r.late + r.failed;
    return rows.sort((a, b) => sum(b) - sum(a) || a.name.localeCompare(b.name));
  }

  /**
   * Clients grouped by their payment history, and how many of each group paid THIS month.
   * Group = when the client's last payment BEFORE this month was:
   *   first  — never paid before (a first payment this month)
   *   m3     — in the 3 months before this month
   *   m6     — 3–6 months before
   *   m12    — 6–12 months before
   *   older  — more than 12 months before
   */
  async paymentHistory(query: { officerId?: string; officeId?: string }) {
    const scope = await resolveCaseScope(this.prisma as any, query);
    const { y, m } = this.kosovoMonth();
    const monthStart = new Date(Date.UTC(y, m, 1));
    const nextMonth = new Date(Date.UTC(y, m + 1, 1));
    const m3 = new Date(Date.UTC(y, m - 3, 1));
    const m6 = new Date(Date.UTC(y, m - 6, 1));
    const m12 = new Date(Date.UTC(y, m - 12, 1));
    const FULL = ['Janar','Shkurt','Mars','Prill','Maj','Qershor','Korrik','Gusht','Shtator','Tetor','Nëntor','Dhjetor'];

    const rows = await this.prisma.$queryRaw<{ bucket: string; total: string; paid: string }[]>`
      WITH pay AS (
        SELECT p.case_id,
               MAX(p.payment_date) FILTER (WHERE p.payment_date < ${ymd(monthStart)}::date) AS last_before,
               BOOL_OR(p.payment_date >= ${ymd(monthStart)}::date AND p.payment_date < ${ymd(nextMonth)}::date) AS paid_now
        FROM payments p
        WHERE p.voided_at IS NULL AND p.payment_date < ${ymd(nextMonth)}::date
        GROUP BY p.case_id
      )
      SELECT bucket, COUNT(*)::text AS total, COUNT(*) FILTER (WHERE paid_now)::text AS paid
      FROM (
        SELECT
          CASE
            WHEN pay.last_before IS NULL THEN 'first'
            WHEN pay.last_before >= ${ymd(m3)}::date  THEN 'm3'
            WHEN pay.last_before >= ${ymd(m6)}::date  THEN 'm6'
            WHEN pay.last_before >= ${ymd(m12)}::date THEN 'm12'
            ELSE 'older'
          END AS bucket,
          pay.paid_now
        FROM pay
        JOIN cases c ON c.id = pay.case_id
        WHERE c.archived_at IS NULL
          AND ${caseScopeSql(scope)}
          AND (pay.last_before IS NOT NULL OR pay.paid_now)
      ) t
      GROUP BY bucket
    `;
    const by = new Map(rows.map((r) => [r.bucket, { total: Number(r.total), paid: Number(r.paid) }]));
    const seg = (key: string, label: string, hint: string) => {
      const v = by.get(key) ?? { total: 0, paid: 0 };
      return { key, label, hint, total: v.total, paidThisMonth: v.paid };
    };
    return {
      scope: scope.officerId ? 'officer' : scope.officeId ? 'office' : 'all',
      month: `${FULL[m]} ${y}`,
      segments: [
        seg('first', 'Pagesë për herë të parë', 'Klientë që nuk kishin paguar kurrë më parë dhe paguan këtë muaj'),
        seg('m3', 'Paguan në 3 muajt e fundit', 'Klientë me pagesë të fundit brenda 3 muajve para këtij muaji'),
        seg('m6', 'Paguan 3–6 muaj më parë', 'Pagesa e fundit para këtij muaji ka qenë 3 deri 6 muaj më parë'),
        seg('m12', 'Paguan 6–12 muaj më parë', 'Pagesa e fundit para këtij muaji ka qenë 6 deri 12 muaj më parë'),
        seg('older', 'Më shumë se 12 muaj', 'Klientë që nuk kishin paguar për më shumë se 12 muaj'),
      ],
    };
  }
}
