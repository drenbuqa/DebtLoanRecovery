import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CaseStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { findCaseIdsBySearch } from '../common/case-search';
import { ACTIVE_PROMISE_FILTER, currentPromise, promiseBucket } from '../promises/promise-logic';

const PROMISE_VIEWS = ['all_promises', 'promises_today', 'promises_soon', 'vonesa', 'premtime_thyera'];

const CASE_LIST_SELECT = {
  id: true,
  caseReference: true,
  status: true,
  priorityScore: true,
  nextActionDate: true,
  nextActionNote: true,
  createdAt: true,
  updatedAt: true,
  loan: {
    select: {
      id: true,
      loanNumber: true,
      currentOutstandingBalance: true,
      originalLoanAmount: true,
      lastPaymentDate: true,
      institution: { select: { id: true, shortName: true, name: true } },
      borrower: {
        select: {
          id: true, fullName: true, personalId: true,
          address: true, city: true,
          phones: {
            where: { isActive: true },
            orderBy: { isPrimary: 'desc' as const },
            take: 1,
            select: { phoneNumber: true },
          },
        },
      },
      relatedParties: {
        select: {
          role: true,
          person: { select: { id: true, fullName: true } },
        },
      },
    },
  },
  assignedOfficer: { select: { id: true, fullName: true } },
  secondaryOfficer: { select: { id: true, fullName: true } },
  office: { select: { id: true, name: true } },
  // The case's current promise = most recently recorded active (PENDING/BROKEN) one.
  // Older ones are superseded when a new promise is registered (see promises/promise-logic.ts).
  promises: {
    where: ACTIVE_PROMISE_FILTER,
    orderBy: [{ createdAt: 'desc' as const }, { promiseDate: 'desc' as const }],
    take: 1,
    select: { id: true, promiseDate: true, promisedAmount: true, status: true, createdAt: true },
  },
  // First two unpaid installments of the active/broken agreement (the current promise replaces the first)
  agreements: {
    where: { status: { in: ['ACTIVE', 'BROKEN'] as any[] } },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    select: {
      installments: {
        where: { status: { in: ['PENDING', 'OVERDUE'] as any[] } },
        orderBy: { dueDate: 'asc' as const },
        take: 2,
        select: { dueDate: true, amount: true, status: true },
      },
    },
  },
  _count: { select: { activities: true, payments: true } },
  // Latest activity — used by the Ndjekja e Radhës Excel export
  activities: {
    orderBy: { occurredAt: 'desc' as const },
    take: 1,
    select: { occurredAt: true, notes: true },
  },
};

const CASE_DETAIL_EXTRA = {
  nextActionNote: true,
  secondaryOfficer: { select: { id: true, fullName: true } },
  registrationDate: true,
  loan: {
    select: {
      id: true,
      loanNumber: true,
      currentOutstandingBalance: true,
      originalLoanAmount: true,
      disbursedAmount: true,
      productType: true,
      interestRate: true,
      disbursementDate: true,
      lastPaymentDate: true,
      institution: { select: { id: true, shortName: true, name: true } },
      borrower: {
        select: {
          id: true, fullName: true, personalId: true,
          address: true, city: true,
          phones: { where: { isActive: true }, orderBy: { isPrimary: 'desc' as const }, select: { phoneNumber: true, phoneType: true, isPrimary: true } },
        },
      },
      relatedParties: {
        select: {
          role: true,
          person: {
            select: {
              id: true, fullName: true, personalId: true,
              phones: { where: { isActive: true }, orderBy: { isPrimary: 'desc' as const }, select: { phoneNumber: true, phoneType: true, isPrimary: true } },
            },
          },
        },
      },
    },
  },
  activities: {
    orderBy: { occurredAt: 'desc' as const },
    take: 50,
    select: {
      id: true, activityType: true, channel: true, notes: true,
      outcome: true, occurredAt: true, nextActionDate: true, promiseAmount: true,
      updatedAddress: true, updatedPhone: true,
      officer: { select: { id: true, fullName: true } },
    },
  },
  payments: {
    orderBy: { paymentDate: 'desc' as const },
    take: 20,
    select: {
      id: true, paymentReference: true, amount: true,
      paymentDate: true, notes: true,
      officer: { select: { id: true, fullName: true } },
    },
  },
  agreements: {
    orderBy: { createdAt: 'desc' as const },
    take: 5,
    select: {
      id: true, agreementReference: true, status: true, totalAmount: true,
      installmentCount: true, startDate: true, endDate: true,
      installments: { orderBy: { dueDate: 'asc' as const } },
    },
  },
  documents: {
    orderBy: { uploadedAt: 'desc' as const },
    take: 20,
    select: {
      id: true, documentType: true, fileName: true, uploadedAt: true, fileSize: true,
      uploadedBy: { select: { id: true, fullName: true } },
    },
  },
  legalProceedings: {
    orderBy: { createdAt: 'desc' as const },
    take: 5,
    select: {
      id: true, proceedingRef: true, status: true, court: true,
      legalCaseNumber: true, legalCaseNumberP: true, initiationDate: true,
      hearingDate: true, nextHearingDate: true, judgmentDate: true, judgmentAmount: true, notes: true,
    },
  },
};

@Injectable()
export class CasesService {
  constructor(private prisma: PrismaService) {}

  async findAll(query: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    stage?: string;
    institutionId?: string;
    officeId?: string;
    officerId?: string;
    view?: string;
    from?: string;
    to?: string;
  }) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 25, 5000);
    const skip = (page - 1) * limit;

    const where: any = { archivedAt: null };
    if (query.status) where.status = query.status;
    // Period filter ("Periudha"): each section filters by ITS OWN date (see docs/BUSINESS_LOGIC.md §12).
    //  - Sinjal 90+ / Joaktive: the date the client was added (no month rule)
    //  - Të gjitha: clients whose LATEST activity or payment is in the period (or added in it, if none yet)
    //  - Ndjekja e radhës: follow-up date in the period
    //  - Premtimet / Vonesat / Dështimet: date of the current promise in the period (applied below)
    // A search by name / loan number / ID always ignores the period, so a client can always be found.
    const periodFrom = query.from ? new Date(`${query.from}T00:00:00.000Z`) : undefined;
    const periodTo = query.to ? new Date(`${query.to}T23:59:59.999Z`) : undefined;
    const periodActive = !!(periodFrom || periodTo) && !query.search;
    const period = { ...(periodFrom && { gte: periodFrom }), ...(periodTo && { lte: periodTo }) };
    if (periodActive) {
      if (query.view === 'signal_90' || query.view === 'inactive') {
        where.createdAt = period;
      } else if (query.view === 'ndjekja_radhes') {
        where.nextActionDate = period;
      } else if (!query.view) {
        // The LATEST activity or payment decides: a client shows in a period when its most recent
        // activity/payment falls in that period (nothing newer after the period's end).
        // Clients without any activity/payment show when they were added in the period.
        const nothingNewer: any[] = periodTo
          ? [
              { NOT: { activities: { some: { deletedAt: null, occurredAt: { gt: periodTo } } } } },
              { NOT: { payments: { some: { voidedAt: null, paymentDate: { gt: periodTo } } } } },
            ]
          : [];
        if (!where.AND) where.AND = [];
        where.AND.push({ OR: [
          { AND: [
            { OR: [
              { activities: { some: { deletedAt: null, occurredAt: period } } },
              { payments: { some: { voidedAt: null, paymentDate: period } } },
            ]},
            ...nothingNewer,
          ]},
          { AND: [
            { createdAt: period },
            { activities: { none: { deletedAt: null } } },
            { payments: { none: { voidedAt: null } } },
          ]},
        ]});
      }
    }

    // Scope filters (officer / office / institution) — these also enforce the role-based data scoping
    // that the controller sets (OFFICER → own clients, MANAGER → own office).
    if (query.officeId) {
      // Resolve officer IDs in this office so we can use a simple IN filter
      // (avoids unreliable nested relation filter inside OR inside AND)
      const officeOfficers = await this.prisma.user.findMany({
        where: { officeId: query.officeId },
        select: { id: true },
      });
      const officerIds = officeOfficers.map((u) => u.id);
      if (!where.AND) where.AND = [];
      if (officerIds.length > 0) {
        where.AND.push({ OR: [
          { officeId: query.officeId },
          { assignedOfficerId: { in: officerIds } },
          { secondaryOfficerId: { in: officerIds } },
        ]});
      } else {
        where.AND.push({ officeId: query.officeId });
      }
    }
    if (query.officerId) where.assignedOfficerId = query.officerId;
    if (query.institutionId) where.loan = { institutionId: query.institutionId };

    // Use Kosovo's current date (UTC+2/CET) as the day boundary so comparisons
    // reflect the user's local date rather than the server's UTC date.
    const kosovoDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Belgrade' }).format(new Date());
    const today = new Date(kosovoDateStr + 'T00:00:00.000Z');
    const tomorrow = new Date(today);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);

    const isPromiseView = PROMISE_VIEWS.includes(query.view as string);
    if (isPromiseView) {
      // Cheap pre-filter: cases that have a current promise or an unpaid installment.
      // The exact bucket (today / soon / late ...) is decided below with currentPromise(),
      // so lists, filters and counts can never disagree.
      if (!where.AND) where.AND = [];
      where.AND.push({ OR: [
        { promises: { some: ACTIVE_PROMISE_FILTER } },
        { agreements: { some: { status: { in: ['ACTIVE', 'BROKEN'] as any[] }, installments: { some: { status: { in: ['PENDING', 'OVERDUE'] as any[] } } } } } },
      ]});
    } else if (query.view === 'ndjekja_sot') {
      // Cases with next action date = today
      if (!where.AND) where.AND = [];
      where.AND.push({ nextActionDate: { gte: today, lt: tomorrow } });
    } else if (query.view === 'ndjekja_radhes') {
      // Show cases with a nextActionDate set (past or future) on any non-promise activity.
      // Overdue ones show at the top (sorted asc), future ones towards the end.
      if (!where.AND) where.AND = [];
      where.AND.push({ nextActionDate: { not: null } });
    } else if (query.view === 'inactive') {
      where.status = { in: ['CLOSED', 'SUSPENDED', 'ANKES', 'AKTGJYKIM'] };
    } else if (query.view === 'signal_90') {
      // Cases with NO activity AND NO payment in the last 90 days.
      // Only active cases (ACTIVE status) — closed/suspended are excluded as they are
      // handled separately. This surfaces cases where the 90-day action rule has been breached.
      const ninetyDaysAgo = new Date(today);
      ninetyDaysAgo.setUTCDate(ninetyDaysAgo.getUTCDate() - 90);
      where.status = 'ACTIVE';
      if (!where.AND) where.AND = [];
      where.AND.push({ NOT: { activities: { some: { occurredAt: { gte: ninetyDaysAgo } } } } });
      where.AND.push({ NOT: { payments: { some: { paymentDate: { gte: ninetyDaysAgo }, voidedAt: null } } } });
    }

    // Search: name + surname, bank loan number, DLR reference or personal ID (see common/case-search.ts)
    const searchIds = await findCaseIdsBySearch(this.prisma, query.search);
    if (searchIds) where.id = { in: searchIds };

    // Views that sort by promiseDate must fetch all rows so sorting is global across pages
    const needsPromiseSort = isPromiseView;

    // While searching, results are in BEST-MATCH order (see common/case-search.ts) — except in the
    // promise tabs and Ndjekja, which have their own date ordering.
    const bestMatchOrder = !!searchIds && !needsPromiseSort && query.view !== 'ndjekja_radhes';

    let total: number;
    let items: any[];
    if (bestMatchOrder) {
      const matching = await this.prisma.case.findMany({ where, select: { id: true } });
      const position = new Map(searchIds!.map((id, i) => [id, i]));
      matching.sort((a, b) => (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0));
      total = matching.length;
      const pageIds = matching.slice(skip, skip + limit).map((m) => m.id);
      const rows = await this.prisma.case.findMany({ where: { id: { in: pageIds } }, select: CASE_LIST_SELECT });
      const byId = new Map(rows.map((r: any) => [r.id, r]));
      items = pageIds.map((id) => byId.get(id)).filter(Boolean);
    } else {
      [total, items] = await Promise.all([
        this.prisma.case.count({ where }),
        this.prisma.case.findMany({
          where,
          select: CASE_LIST_SELECT,
          orderBy: (() => {
            const byBalance = [
              { loan: { currentOutstandingBalance: 'desc' as const } },
              { updatedAt: 'desc' as const },
            ];
            if (query.view === 'ndjekja_radhes') {
              return [{ nextActionDate: 'asc' as const }, { loan: { currentOutstandingBalance: 'desc' as const } }];
            }
            return byBalance;
          })(),
          // For promise-sorted views fetch all so we can sort globally before paginating
          ...(needsPromiseSort ? {} : { skip, take: limit }),
        }),
      ]);
    }

    // One current promise/installment per case (see promises/promise-logic.ts)
    let data = items.map((c: any) => {
      const latestPromise = currentPromise(c.promises?.[0], c.agreements?.[0]?.installments ?? [], today);
      const { agreements: _agr, ...rest } = c;
      return { ...rest, latestPromise };
    });

    if (needsPromiseSort) {
      // Decide the view bucket from the current promise, then sort globally and paginate
      data = data.filter((c: any) => {
        const lp = c.latestPromise;
        if (!lp) return false;
        if (periodActive) {
          const t = new Date(lp.promiseDate).getTime();
          if (periodFrom && t < periodFrom.getTime()) return false;
          if (periodTo && t > periodTo.getTime()) return false;
        }
        const b = promiseBucket(lp.promiseDate, today);
        switch (query.view) {
          case 'promises_today':   return b.isToday;
          case 'promises_soon':    return b.isSoon;
          case 'all_promises':     return b.isOnTime;
          case 'vonesa':           return b.isLate1to30;
          case 'premtime_thyera':  return b.isLate31plus;
        }
        return true;
      });
      const upcoming = ['all_promises', 'promises_today', 'promises_soon'].includes(query.view as string);
      // Upcoming: soonest first. Late: least late first, most late at the bottom.
      data.sort((a: any, b: any) => {
        const da = new Date(a.latestPromise.promiseDate).getTime();
        const db = new Date(b.latestPromise.promiseDate).getTime();
        return upcoming ? da - db : db - da;
      });
      const filteredTotal = data.length;
      return { data: data.slice(skip, skip + limit), meta: { total: filteredTotal, page, limit, pages: Math.ceil(filteredTotal / limit) } };
    }

    return { data, meta: { total, page, limit, pages: Math.ceil(total / limit) } };
  }

  async findOne(id: string) {
    // Lazily reconcile overdue installments/agreements before returning case detail
    const today = new Date(); today.setHours(0, 0, 0, 0);
    await this.prisma.agreementInstallment.updateMany({
      where: { status: 'PENDING', dueDate: { lt: today }, agreement: { case: { OR: [{ id }, { caseReference: id }] } } },
      data: { status: 'OVERDUE' },
    });
    const brokenIds = await this.prisma.agreement.findMany({
      where: { status: 'ACTIVE', case: { OR: [{ id }, { caseReference: id }] }, installments: { some: { status: 'OVERDUE' } } },
      select: { id: true },
    });
    if (brokenIds.length > 0) {
      await this.prisma.agreement.updateMany({
        where: { id: { in: brokenIds.map((a) => a.id) } },
        data: { status: 'BROKEN' },
      });
    }

    const c = await this.prisma.case.findFirst({
      where: { OR: [{ id }, { caseReference: id }], archivedAt: null },
      select: { ...CASE_LIST_SELECT, ...CASE_DETAIL_EXTRA },
    });
    if (!c) throw new NotFoundException('Dosja nuk u gjet');
    return c;
  }

  // Cases whose current promise (or next installment) is due today — same rule as the 'promises_today' list view
  private async countPromisesDueToday(caseFilter: any, today: Date) {
    const cases = await this.prisma.case.findMany({
      where: {
        ...caseFilter,
        archivedAt: null,
        OR: [
          { promises: { some: ACTIVE_PROMISE_FILTER } },
          { agreements: { some: { status: { in: ['ACTIVE', 'BROKEN'] as any[] }, installments: { some: { status: { in: ['PENDING', 'OVERDUE'] as any[] } } } } } },
        ],
      },
      select: { promises: CASE_LIST_SELECT.promises, agreements: CASE_LIST_SELECT.agreements },
    });
    return cases.filter((c: any) => {
      const lp = currentPromise(c.promises?.[0], c.agreements?.[0]?.installments ?? [], today);
      return lp ? promiseBucket(lp.promiseDate, today).isToday : false;
    }).length;
  }

  async updateCase(id: string, dto: {
    assignedOfficerId?: string;
    secondaryOfficerId?: string;
    officeId?: string;
    currentOutstandingBalance?: number;
    interestRate?: number;
    productType?: string;
    // Borrower contact info
    phone1?: string;
    phone2?: string;
    address?: string;
    city?: string;
  }, updatedById?: string) {
    const c = await this.prisma.case.findUnique({
      where: { id },
      select: {
        loanId: true,
        caseReference: true,
        assignedOfficerId: true,
        loan: { select: { borrowerId: true, borrower: { select: { fullName: true } } } },
      },
    });
    if (!c) throw new Error('Dosja nuk u gjet');

    const loanData: any = {};
    if (dto.currentOutstandingBalance !== undefined) loanData.currentOutstandingBalance = dto.currentOutstandingBalance;
    if (dto.interestRate !== undefined) loanData.interestRate = dto.interestRate;
    if (dto.productType !== undefined) loanData.productType = dto.productType;

    const caseData: any = {};
    if (dto.assignedOfficerId !== undefined) caseData.assignedOfficerId = dto.assignedOfficerId || null;
    if (dto.secondaryOfficerId !== undefined) caseData.secondaryOfficerId = dto.secondaryOfficerId || null;
    if (dto.officeId !== undefined) {
      caseData.officeId = dto.officeId || null;
    } else if (dto.assignedOfficerId) {
      // Inherit officeId from the new officer when no explicit officeId given
      const officer = await this.prisma.user.findUnique({
        where: { id: dto.assignedOfficerId },
        select: { officeId: true },
      });
      if (officer?.officeId) caseData.officeId = officer.officeId;
    }

    const borrowerData: any = {};
    if (dto.address !== undefined) borrowerData.address = dto.address || null;
    if (dto.city !== undefined) borrowerData.city = dto.city || null;

    let officerChanged = false;
    await this.prisma.$transaction(async (tx) => {
      if (Object.keys(loanData).length && c.loanId)
        await tx.loan.update({ where: { id: c.loanId }, data: loanData });
      if (Object.keys(borrowerData).length && c.loan?.borrowerId)
        await tx.person.update({ where: { id: c.loan.borrowerId }, data: borrowerData });
      if (Object.keys(caseData).length)
        await tx.case.update({ where: { id }, data: caseData });

      // Primary officer changed: close the previous assignment and record the new one (assignment history)
      const newOfficerId: string | null | undefined = dto.assignedOfficerId === undefined ? undefined : (dto.assignedOfficerId || null);
      officerChanged = newOfficerId !== undefined && newOfficerId !== c.assignedOfficerId;
      if (officerChanged) {
        await tx.caseAssignment.updateMany({ where: { caseId: id, unassignedAt: null }, data: { unassignedAt: new Date() } });
        if (newOfficerId) {
          await tx.caseAssignment.create({ data: { caseId: id, officerId: newOfficerId, assignedById: updatedById ?? newOfficerId } });
        }
      }

      // Update phones if provided
      if (dto.phone1 !== undefined && c.loan?.borrowerId) {
        await tx.personPhone.updateMany({ where: { personId: c.loan.borrowerId, isPrimary: true }, data: { phoneNumber: dto.phone1 } });
      }
      if (dto.phone2 !== undefined && c.loan?.borrowerId) {
        await tx.personPhone.updateMany({ where: { personId: c.loan.borrowerId, isPrimary: false, isActive: true }, data: { phoneNumber: dto.phone2 } });
      }
    });

    // Tell the newly assigned officer (not when assigning to yourself)
    if (officerChanged && dto.assignedOfficerId && dto.assignedOfficerId !== updatedById) {
      const borrower = c.loan?.borrower?.fullName ?? c.caseReference ?? id;
      await this.prisma.notification.create({
        data: { userId: dto.assignedOfficerId, title: `Ti u caktove si oficer i rastit — ${borrower}`, link: `/cases/${id}` },
      });
    }

    return { id };
  }

  async archiveCase(id: string, archivedById: string, reason: string) {
    const c = await this.prisma.case.findUnique({
      where: { id, archivedAt: null },
      select: {
        id: true, caseReference: true,
        loan: { select: { borrower: { select: { fullName: true } }, loanNumber: true } },
      },
    });
    if (!c) throw new Error('Klienti nuk u gjet');
    if (!reason?.trim()) throw new Error('Arsyeja e arkivimit është e detyrueshme');

    await this.prisma.case.update({
      where: { id },
      data: {
        archivedAt: new Date(),
        archivedById,
        archiveReason: reason.trim(),
      },
    });

    return { success: true };
  }

  async searchPerson(personalId: string) {
    return this.prisma.person.findUnique({
      where: { personalId },
      select: {
        id: true, personalId: true, fullName: true,
        address: true, city: true,
        phones: { where: { isActive: true }, orderBy: { isPrimary: 'desc' as const }, select: { phoneNumber: true, phoneType: true, isPrimary: true } },
        loans: {
          select: {
            id: true, loanNumber: true, currentOutstandingBalance: true,
            case: { select: { id: true, caseReference: true, status: true } },
            institution: { select: { shortName: true } },
          },
        },
      },
    });
  }

  async createCase(dto: {
    // Person (borrower)
    personalId: string;
    fullName: string;
    phone1?: string;
    phone2?: string;
    address?: string;
    city?: string;
    // Loan
    loanNumber: string;
    institutionId: string;
    originalLoanAmount: number;
    disbursedAmount?: number;
    currentOutstandingBalance: number;
    interestRate?: number;
    productType?: string;
    disbursementDate?: string;
    // Case
    officeId?: string;
    assignedOfficerId?: string;
    secondaryOfficerId?: string;
    registrationDate?: string;
  }, createdById: string) {
    // Check loan number not already used
    const existing = await this.prisma.loan.findUnique({ where: { loanNumber: dto.loanNumber } });
    if (existing) throw new BadRequestException(`Numri i kredisë ${dto.loanNumber} ekziston tashmë`);

    // Validate institution exists
    const institution = await this.prisma.institution.findUnique({ where: { id: dto.institutionId } });
    if (!institution) throw new BadRequestException('Institucioni i zgjedhur nuk u gjet. Ju lutem rifriskoني faqen dhe provoni përsëri.');

    // Upsert person (by personalId)
    const person = await this.prisma.person.upsert({
      where: { personalId: dto.personalId },
      update: {
        fullName: dto.fullName,
        ...(dto.address !== undefined && { address: dto.address }),
        ...(dto.city !== undefined && { city: dto.city }),
      },
      create: {
        personalId: dto.personalId,
        fullName: dto.fullName,
        address: dto.address,
        city: dto.city,
      },
    });

    // Upsert phone numbers into person_phones (only add if not already present)
    if (dto.phone1) {
      const exists = await this.prisma.personPhone.findFirst({ where: { personId: person.id, phoneNumber: dto.phone1 } });
      if (!exists) await this.prisma.personPhone.create({ data: { personId: person.id, phoneNumber: dto.phone1, phoneType: 'MOBILE', isPrimary: true } });
    }
    if (dto.phone2) {
      const exists = await this.prisma.personPhone.findFirst({ where: { personId: person.id, phoneNumber: dto.phone2 } });
      if (!exists) await this.prisma.personPhone.create({ data: { personId: person.id, phoneNumber: dto.phone2, phoneType: 'MOBILE', isPrimary: false } });
    }

    // If an officer is assigned but no office given, inherit the officer's office
    if (dto.assignedOfficerId && !dto.officeId) {
      const officer = await this.prisma.user.findUnique({
        where: { id: dto.assignedOfficerId },
        select: { officeId: true },
      });
      if (officer?.officeId) dto.officeId = officer.officeId;
    }

    // Create loan + case in a transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // Generate a collision-free reference inside the transaction using an advisory lock
      const year = new Date().getFullYear();
      const [{ count }] = await tx.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*)::bigint AS count FROM cases WHERE EXTRACT(YEAR FROM created_at) = ${year}
      `;
      const caseRef = `DLR-${year}-${String(Number(count) + 1).padStart(4, '0')}`;
      const loan = await tx.loan.create({
        data: {
          loanNumber: dto.loanNumber,
          institutionId: dto.institutionId,
          borrowerId: person.id,
          originalLoanAmount: dto.originalLoanAmount,
          disbursedAmount: dto.disbursedAmount ?? dto.originalLoanAmount,
          currentOutstandingBalance: dto.currentOutstandingBalance,
          interestRate: dto.interestRate,
          productType: dto.productType,
          disbursementDate: dto.disbursementDate ? new Date(dto.disbursementDate) : undefined,
        },
      });

      const newCase = await tx.case.create({
        data: {
          caseReference: caseRef,
          loanId: loan.id,
          officeId: dto.officeId,
          assignedOfficerId: dto.assignedOfficerId,
          secondaryOfficerId: dto.secondaryOfficerId,
          registrationDate: dto.registrationDate ? new Date(dto.registrationDate) : undefined,
          priorityScore: 0,
        },
        select: { ...CASE_LIST_SELECT, ...CASE_DETAIL_EXTRA },
      });

      // Log creation in history
      await tx.caseStatusHistory.create({
        data: {
          caseId: newCase.id,
          changedById: createdById,
          field: 'status',
          oldValue: null,
          newValue: 'ACTIVE',
          note: 'Case created',
        },
      });

      return newCase;
    });

    return result;
  }

  async updateStatus(id: string, dto: { status?: string; note?: string }, changedById: string) {
    const current = await this.prisma.case.findUnique({ where: { id }, select: { status: true, assignedOfficerId: true, caseReference: true, loan: { select: { borrower: { select: { fullName: true } } } } } });
    if (!current) throw new NotFoundException('Klienti nuk u gjet');

    const updates: any = {};
    const historyEntries: any[] = [];

    if (dto.status && dto.status !== current.status) {
      updates.status = dto.status as CaseStatus;
      historyEntries.push({ field: 'status', oldValue: current.status, newValue: dto.status, note: dto.note });
    }

    if (Object.keys(updates).length === 0) return current;

    const [updated] = await this.prisma.$transaction([
      this.prisma.case.update({ where: { id }, data: updates, select: { id: true, status: true } }),
      ...historyEntries.map((e) =>
        this.prisma.caseStatusHistory.create({
          data: { caseId: id, changedById, ...e },
        }),
      ),
    ]);

    // Notify assigned officer when case escalated to LEGAL
    if (dto.status === 'LEGAL' && current.status !== 'LEGAL' && current.assignedOfficerId && current.assignedOfficerId !== changedById) {
      const borrowerName = current.loan?.borrower?.fullName ?? current.caseReference;
      await this.prisma.notification.create({
        data: {
          userId: current.assignedOfficerId,
          title: `Klienti ${borrowerName} u kalua në Juridike`,
          body: `Rasti ${current.caseReference} kërkon ndjekje ligjore`,
          link: `/cases/${id}`,
        },
      });
    }

    return updated;
  }


  async getHistory(id: string) {
    return this.prisma.caseStatusHistory.findMany({
      where: { caseId: id },
      orderBy: { changedAt: 'desc' },
      select: {
        id: true, field: true, oldValue: true, newValue: true, note: true, changedAt: true,
        changedBy: { select: { fullName: true } },
      },
    });
  }

  async getDashboardStats(officeId?: string, officerId?: string, from?: string, to?: string) {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    // Date range for collections: use caller's range when provided, else last 24 months
    const rangeFrom = from ? new Date(from) : new Date(now.getFullYear(), now.getMonth() - 23, 1);
    const rangeTo   = to   ? new Date(new Date(to).getTime() + 86400000) : new Date(now.getTime() + 86400000); // exclusive upper bound
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Resolve office scope: officer → by assignedOfficerId; manager → resolve all officer IDs in office
    let caseScope: any = {};
    if (officerId) {
      caseScope = { assignedOfficerId: officerId };
    } else if (officeId) {
      const officeOfficers = await this.prisma.user.findMany({
        where: { officeId },
        select: { id: true },
      });
      const officerIds = officeOfficers.map((u) => u.id);
      caseScope = officerIds.length > 0
        ? { OR: [{ officeId }, { assignedOfficerId: { in: officerIds } }, { secondaryOfficerId: { in: officerIds } }] }
        : { officeId };
    }
    const caseFilter = { status: 'ACTIVE' as const, ...caseScope };

    const [
      activeCases,
      totalOutstanding,
      collectionsThisMonth,
      promisesToday,
      activeAgreements,
      overdueInstallments,
      legalCases,
      officeStats,
    ] = await Promise.all([
      this.prisma.case.count({ where: caseFilter }),
      this.prisma.loan.aggregate({
        where: { case: { ...caseScope } },
        _sum: { currentOutstandingBalance: true },
      }),
      this.prisma.payment.aggregate({
        where: { paymentDate: { gte: rangeFrom, lt: rangeTo }, voidedAt: null, ...(Object.keys(caseScope).length ? { case: caseScope } : {}) },
        _sum: { amount: true },
      }),
      this.countPromisesDueToday(caseFilter, new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Belgrade' }).format(now) + 'T00:00:00.000Z')),
      this.prisma.agreement.count({ where: { case: { ...caseScope } } }),
      this.prisma.agreementInstallment.count({
        where: { status: 'OVERDUE', agreement: { case: { ...caseScope } } },
      }),
      this.prisma.case.count({ where: { legalProceedings: { some: {} }, ...caseScope } }),
      this.prisma.office.findMany({
        where: officeId ? { id: officeId } : undefined,
        select: {
          id: true, name: true,
          _count: { select: { cases: { where: { status: 'ACTIVE' } } } },
        },
        orderBy: { name: 'asc' },
      }),
    ]);

    // Activity scope: officer → their own activities; manager → activities on cases in their office
    const activityWhere: any = {
      deletedAt: null,
      occurredAt: { gte: rangeFrom, lt: rangeTo },
      outcome: { not: null },
    };
    if (officerId) {
      activityWhere.officerId = officerId;
    } else if (officeId) {
      activityWhere.case = { officeId };
    }

    // Monthly collections + institution outstanding + office collections + aging + activity outcomes
    const [rawPayments, loansByInstitution, officePaymentRows, agingLoans, activitiesByOutcomeRaw] = await Promise.all([
      this.prisma.payment.findMany({
        where: {
          paymentDate: { gte: rangeFrom, lt: rangeTo },
          voidedAt: null,
          ...(Object.keys(caseScope).length ? { case: caseScope } : {}),
        },
        select: { paymentDate: true, amount: true },
      }),
      this.prisma.loan.groupBy({
        by: ['institutionId'],
        where: { case: { status: 'ACTIVE', ...caseScope } },
        _sum: { currentOutstandingBalance: true },
        orderBy: { _sum: { currentOutstandingBalance: 'desc' } },
      }),
      this.prisma.$queryRaw<{ office_id: string; total: string }[]>`
        SELECT c.office_id, SUM(p.amount)::text AS total
        FROM payments p
        JOIN cases c ON c.id = p.case_id
        WHERE p.payment_date >= ${rangeFrom}
          AND p.payment_date < ${rangeTo}
          AND p.voided_at IS NULL
          AND c.office_id IS NOT NULL
        GROUP BY c.office_id
      `,
      // Aging: days since last payment for all active/legal cases
      this.prisma.loan.findMany({
        where: { case: { status: { in: ['ACTIVE', 'LEGAL'] as any[] }, ...caseScope } },
        select: { currentOutstandingBalance: true, lastPaymentDate: true, disbursementDate: true, case: { select: { createdAt: true } } },
      }),
      this.prisma.activity.groupBy({
        by: ['outcome'],
        where: activityWhere,
        _count: { id: true },
      }),
    ]);

    // Group by month
    const monthlyMap: Record<string, number> = {};
    for (const p of rawPayments) {
      const key = `${p.paymentDate.getFullYear()}-${String(p.paymentDate.getMonth() + 1).padStart(2, '0')}`;
      monthlyMap[key] = (monthlyMap[key] ?? 0) + Number(p.amount);
    }
    const totalOutstandingNum = Number(totalOutstanding._sum.currentOutstandingBalance ?? 0);
    const monthlyCollections = Object.entries(monthlyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, total]) => ({
        month,
        total,
        rate: totalOutstandingNum > 0 ? parseFloat(((total / totalOutstandingNum) * 100).toFixed(3)) : 0,
      }));

    // Group by week (Monday-based ISO date key: YYYY-MM-DD)
    const weeklyMap: Record<string, number> = {};
    for (const p of rawPayments) {
      const d = new Date(p.paymentDate);
      const day = d.getDay();
      d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      weeklyMap[key] = (weeklyMap[key] ?? 0) + Number(p.amount);
    }
    const weeklyCollections = Object.entries(weeklyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([week, total]) => ({
        week,
        total,
        rate: totalOutstandingNum > 0 ? parseFloat(((total / totalOutstandingNum) * 100).toFixed(3)) : 0,
      }));

    const ALL_OUTCOMES = ['NO_ANSWER', 'CONTACTED', 'PROMISE_RECEIVED', 'REFUSED', 'DISPUTE', 'DECEASED'];
    const outcomeCountMap = new Map(activitiesByOutcomeRaw.map((r) => [r.outcome as string, r._count.id]));
    const activitiesByOutcome = ALL_OUTCOMES.map((outcome) => ({
      outcome,
      count: outcomeCountMap.get(outcome) ?? 0,
    }));

    // Outstanding by institution
    const instIds = loansByInstitution.map((r) => r.institutionId);
    const instNames = instIds.length > 0
      ? await this.prisma.institution.findMany({ where: { id: { in: instIds } }, select: { id: true, name: true, shortName: true } })
      : [];
    const instMap = new Map(instNames.map((i) => [i.id, i]));
    const outstandingByInstitution = loansByInstitution.map((r) => ({
      institutionId: r.institutionId,
      name: instMap.get(r.institutionId)?.name ?? '—',
      shortName: instMap.get(r.institutionId)?.shortName ?? '—',
      outstanding: Number(r._sum.currentOutstandingBalance ?? 0),
    }));

    // Office comparison: merge active cases + this-month collections
    const officeCollMap = new Map((officePaymentRows as any[]).map((r) => [r.office_id, Number(r.total)]));
    const officeComparison = officeStats.map((o) => ({
      id: o.id,
      name: o.name,
      activeCases: o._count.cases,
      collectionsThisMonth: officeCollMap.get(o.id) ?? 0,
    })).sort((a, b) => b.collectionsThisMonth - a.collectionsThisMonth);

    // Portfolio aging: days since last payment → 5 DPD buckets
    const agingBuckets: Record<string, { count: number; outstanding: number }> = {
      '0-30':   { count: 0, outstanding: 0 },
      '31-60':  { count: 0, outstanding: 0 },
      '61-90':  { count: 0, outstanding: 0 },
      '91-120': { count: 0, outstanding: 0 },
      '120+':   { count: 0, outstanding: 0 },
    };
    const todayMs = now.getTime();
    for (const loan of agingLoans) {
      let dpd: number;
      if (loan.lastPaymentDate) {
        dpd = Math.floor((todayMs - new Date(loan.lastPaymentDate).getTime()) / 86400000);
      } else {
        const fallback = loan.disbursementDate ?? (loan as any).case?.createdAt;
        dpd = fallback ? Math.floor((todayMs - new Date(fallback).getTime()) / 86400000) : 999;
      }
      const key = dpd > 120 ? '120+' : dpd > 90 ? '91-120' : dpd > 60 ? '61-90' : dpd > 30 ? '31-60' : '0-30';
      agingBuckets[key].count++;
      agingBuckets[key].outstanding += Number(loan.currentOutstandingBalance ?? 0);
    }
    const agingAnalysis = Object.entries(agingBuckets).map(([bucket, d]) => ({
      bucket,
      count: d.count,
      outstanding: d.outstanding,
    }));

    return {
      activeCases,
      totalOutstanding: Number(totalOutstanding._sum.currentOutstandingBalance ?? 0),
      collectionsThisMonth: Number(collectionsThisMonth._sum.amount ?? 0),
      promisesToday,
      activeAgreements,
      overdueInstallments,
      legalCases,
      officeStats: officeStats.map((o) => ({ ...o, activeCases: o._count.cases })),
      monthlyCollections,
      weeklyCollections,
      activitiesByOutcome,
      outstandingByInstitution,
      officeComparison,
      agingAnalysis,
    };
  }
}
