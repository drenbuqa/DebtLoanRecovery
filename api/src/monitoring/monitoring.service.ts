import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CasesService, CASE_LIST_SELECT } from '../cases/cases.service';
import { ActivitiesService } from '../activities/activities.service';
import { ACTIVE_PROMISE_FILTER, currentPromise, promiseBucket } from '../promises/promise-logic';
import { kosovoToday } from '../common/case-scope';

/**
 * Monitoring shows an officer's work with the SAME rules the officer sees on their own pages:
 * client lists come from CasesService.findAll (Klientët), activities from ActivitiesService (Aktivitetet),
 * and "current promise / late / failed" from promise-logic. Do not add separate queries for these.
 */
@Injectable()
export class MonitoringService {
  constructor(
    private prisma: PrismaService,
    private cases: CasesService,
    private activities: ActivitiesService,
  ) {}

  async isInOffice(officerId: string, officeId?: string | null) {
    if (!officeId) return false;
    return (await this.prisma.user.count({ where: { id: officerId, officeId } })) > 0;
  }

  /** Headline numbers per officer (primary-officer clients, archived ones never count). */
  private async statsFor(officerIds: string[]) {
    const today = kosovoToday();
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const mine = { assignedOfficerId: { in: officerIds }, archivedAt: null };

    const [activeCases, withPromise, kept, monthActivities, lastActivities] = await Promise.all([
      this.prisma.case.findMany({
        where: { ...mine, status: 'ACTIVE' },
        select: { assignedOfficerId: true, loan: { select: { currentOutstandingBalance: true } } },
      }),
      this.prisma.case.findMany({
        where: {
          ...mine,
          OR: [
            { promises: { some: ACTIVE_PROMISE_FILTER } },
            { agreements: { some: { status: { in: ['ACTIVE', 'BROKEN'] as any[] }, installments: { some: { status: { in: ['PENDING', 'OVERDUE'] as any[] } } } } } },
          ],
        },
        select: { assignedOfficerId: true, promises: CASE_LIST_SELECT.promises, agreements: CASE_LIST_SELECT.agreements },
      }),
      this.prisma.promiseToPay.findMany({
        where: { status: 'KEPT', case: mine },
        select: { case: { select: { assignedOfficerId: true } } },
      }),
      this.prisma.activity.groupBy({
        by: ['officerId'],
        where: { officerId: { in: officerIds }, deletedAt: null, occurredAt: { gte: monthStart } },
        _count: { id: true },
      }),
      this.prisma.activity.groupBy({
        by: ['officerId'],
        where: { officerId: { in: officerIds }, deletedAt: null },
        _max: { occurredAt: true },
      }),
    ]);

    const stats = new Map(officerIds.map((id) => [id, {
      activeCases: 0, portfolioBalance: 0, promisesPending: 0, promisesLate: 0, promisesFailed: 0,
      promisesKept: 0, activitiesThisMonth: 0, lastActivityAt: null as Date | null,
    }]));

    for (const c of activeCases) {
      const s = stats.get(c.assignedOfficerId!)!;
      s.activeCases++;
      s.portfolioBalance += Number(c.loan?.currentOutstandingBalance ?? 0);
    }
    for (const c of withPromise as any[]) {
      const current = currentPromise(c.promises?.[0], c.agreements?.[0]?.installments ?? [], today);
      if (!current) continue;
      const s = stats.get(c.assignedOfficerId)!;
      const b = promiseBucket(current.promiseDate, today);
      if (b.isOnTime) s.promisesPending++;
      if (b.isLate1to30) s.promisesLate++;
      if (b.isLate31plus) s.promisesFailed++;
    }
    for (const p of kept) stats.get(p.case.assignedOfficerId!)!.promisesKept++;
    for (const a of monthActivities) { const s = stats.get(a.officerId!); if (s) s.activitiesThisMonth = a._count.id; }
    for (const a of lastActivities) { const s = stats.get(a.officerId!); if (s) s.lastActivityAt = a._max.occurredAt; }
    return stats;
  }

  async officerList(query: { officeId?: string }) {
    const officerWhere: any = { isActive: true, role: { in: ['OFFICER', 'MANAGER'] as any[] } };
    if (query.officeId) officerWhere.officeId = query.officeId;

    const officers = await this.prisma.user.findMany({
      where: officerWhere,
      select: { id: true, fullName: true, role: true, userCode: true, office: { select: { name: true, code: true } } },
      orderBy: { fullName: 'asc' },
    });
    const stats = await this.statsFor(officers.map((o) => o.id));
    return officers.map((o) => ({ ...o, ...stats.get(o.id)! }));
  }

  async officerDetail(officerId: string) {
    const officer = await this.prisma.user.findUnique({
      where: { id: officerId },
      select: { id: true, fullName: true, role: true, userCode: true, office: { select: { name: true, code: true } } },
    });
    if (!officer) throw new NotFoundException('Oficeri nuk u gjet');
    const stats = await this.statsFor([officerId]);
    return { officer, stats: stats.get(officerId)! };
  }

  officerCases(officerId: string, q: { page?: string; limit?: string; search?: string; status?: string; view?: string; from?: string; to?: string }) {
    return this.cases.findAll({
      officerId,
      page: q.page ? +q.page : undefined,
      limit: q.limit ? +q.limit : 50,
      search: q.search, status: q.status, view: q.view, from: q.from, to: q.to,
    });
  }

  officerActivities(officerId: string, q: { page?: string; limit?: string; from?: string; to?: string; search?: string }) {
    return this.activities.findAll({
      officerId,
      page: +(q.page ?? 1) || 1,
      limit: +(q.limit ?? 50) || 50,
      from: q.from, to: q.to, search: q.search,
    });
  }
}
