import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { findCaseIdsBySearch } from '../common/case-search';
import { refreshCasePromiseState } from '../promises/promise-logic';
import { appliedOf, changeBalance } from './balance';

const PAYMENT_SELECT = {
  id: true,
  paymentReference: true,
  amount: true,
  paymentDate: true,
  notes: true,
  case: {
    select: {
      id: true,
      caseReference: true,
      loan: {
        select: {
          loanNumber: true,
          borrower: { select: { fullName: true } },
          institution: { select: { shortName: true } },
        },
      },
    },
  },
  officer: { select: { id: true, fullName: true } },
};

@Injectable()
export class PaymentsService {
  constructor(private prisma: PrismaService) {}

  async findAll(query: {
    page?: number;
    limit?: number;
    caseId?: string;
    officerId?: string;
    officeId?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
  }) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 25, 5000); // 5000: the Excel export
    const skip = (page - 1) * limit;

    const where: any = { voidedAt: null }; // exclude voided payments by default
    if (query.caseId)   where.caseId    = query.caseId;
    if (query.officerId) where.officerId = query.officerId;
    if (query.officeId) {
      const officeOfficers = await this.prisma.user.findMany({
        where: { officeId: query.officeId },
        select: { id: true },
      });
      const officerIds = officeOfficers.map((u) => u.id);
      where.case = officerIds.length > 0
        ? { OR: [{ officeId: query.officeId }, { assignedOfficerId: { in: officerIds } }, { secondaryOfficerId: { in: officerIds } }] }
        : { officeId: query.officeId };
    }
    const searchIds = await findCaseIdsBySearch(this.prisma, query.search);
    if (searchIds) where.AND = [...(where.AND ?? []), { caseId: { in: searchIds } }];
    if (query.dateFrom || query.dateTo) {
      where.paymentDate = {
        ...(query.dateFrom && { gte: new Date(query.dateFrom) }),
        ...(query.dateTo && { lte: new Date(query.dateTo) }),
      };
    }

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [total, data, todaySum, monthSum] = await Promise.all([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        select: PAYMENT_SELECT,
        orderBy: { paymentDate: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.payment.aggregate({ where: { ...where, paymentDate: { gte: startOfDay } }, _sum: { amount: true } }),
      this.prisma.payment.aggregate({ where: { ...where, paymentDate: { gte: startOfMonth } }, _sum: { amount: true } }),
    ]);

    return {
      data,
      meta: { total, page, limit, pages: Math.ceil(total / limit) },
      stats: {
        todayTotal: todaySum._sum.amount ?? 0,
        monthTotal: monthSum._sum.amount ?? 0,
      },
    };
  }

  async register(dto: {
    caseId: string;
    officerId: string;
    amount: number;
    paymentDate: string;
    notes?: string;
    nextPaymentDate?: string;
    nextPaymentAmount?: number;
  }) {
    const payment = await this.prisma.$transaction(async (tx) => {
      const year = new Date().getFullYear();
      const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
      const [{ count }] = await tx.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*)::bigint AS count FROM payments WHERE EXTRACT(YEAR FROM payment_date) = ${year}
      `;
      const ref = `PAY-${year}-${String(Number(count) + 1).padStart(5, '0')}-${rand}`;
      const created = await tx.payment.create({
        data: {
          caseId: dto.caseId,
          officerId: dto.officerId,
          paymentReference: ref,
          amount: dto.amount,
          paymentDate: new Date(dto.paymentDate),
          notes: dto.notes,
        },
        select: PAYMENT_SELECT,
      });

      // Log a PAYMENT_RECEIVED activity so payments appear in the activities feed
      await tx.activity.create({
        data: {
          caseId: dto.caseId,
          officerId: dto.officerId,
          activityType: 'PAYMENT_RECEIVED' as any,
          occurredAt: new Date(dto.paymentDate),
          promiseAmount: dto.amount,
          notes: dto.notes ?? `Pagesë e regjistruar: ${ref}`,
        },
      });

      // Lower the debt and remember by how much (less than the amount if the debt was smaller)
      const applied = -(await changeBalance(tx, dto.caseId, -Number(dto.amount), dto.officerId, 'PAYMENT', new Date(dto.paymentDate)));
      await tx.payment.update({ where: { id: created.id }, data: { balanceApplied: applied } });

      // Auto-complete any active agreement whose total amount is now covered by payments
      const activeAgreements = await tx.agreement.findMany({
        where: { caseId: dto.caseId, status: 'ACTIVE' },
        select: {
          id: true,
          totalAmount: true,
          installments: { select: { id: true, status: true } },
        },
      });
      if (activeAgreements.length > 0) {
        const totalPaid = await tx.payment.aggregate({
          where: { caseId: dto.caseId, voidedAt: null },
          _sum: { amount: true },
        });
        const totalPaidAmount = Number(totalPaid._sum.amount ?? 0);
        for (const ag of activeAgreements) {
          if (totalPaidAmount >= Number(ag.totalAmount)) {
            await tx.agreement.update({ where: { id: ag.id }, data: { status: 'COMPLETED' } });
            // Mark any remaining unpaid installments as WAIVED
            const unpaid = ag.installments.filter((i) => i.status !== 'PAID' && i.status !== 'WAIVED');
            for (const inst of unpaid) {
              await tx.agreementInstallment.update({
                where: { id: inst.id },
                data: { status: 'WAIVED' },
              });
            }
          }
        }
      }

      // The "next payment" the client announced is a new promise: it replaces the case's previous
      // one. (It does NOT touch case.nextActionDate — that column is only the follow-up reminder.)
      if (dto.nextPaymentDate && dto.nextPaymentAmount && dto.nextPaymentAmount > 0) {
        await tx.promiseToPay.create({
          data: {
            caseId: dto.caseId,
            createdById: dto.officerId,
            promisedAmount: dto.nextPaymentAmount,
            promiseDate: new Date(dto.nextPaymentDate),
          },
        });
      }

      // A payment dated after a promise was registered counts towards it: fully paid → KEPT and off the lists.
      // Then update the follow-up date accordingly.
      await refreshCasePromiseState(tx, dto.caseId);

      return created;
    });

    return payment;
  }

  async updatePayment(id: string, dto: { amount?: number; paymentDate?: string; notes?: string }, updatedById: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id } });
    if (!payment) throw new NotFoundException('Pagesa nuk u gjet');
    if (payment.voidedAt) throw new BadRequestException('Nuk mund të ndryshohet një pagesë e fshirë');

    return this.prisma.$transaction(async (tx) => {
      const newAmount = dto.amount !== undefined ? Number(dto.amount) : Number(payment.amount);
      // A new amount moves the debt: give back what was taken, then take the new amount.
      // Old imported payments never touched the debt, so they still don't.
      let balanceApplied: number | undefined;
      const wasApplied = appliedOf(payment);
      if (newAmount !== Number(payment.amount) && !(payment.balanceApplied === null && payment.importJobId)) {
        if (wasApplied !== 0) await changeBalance(tx, payment.caseId, wasApplied, updatedById, 'MANUAL');
        balanceApplied = -(await changeBalance(tx, payment.caseId, -newAmount, updatedById, 'MANUAL'));
      }

      const updated = await tx.payment.update({
        where: { id },
        data: {
          ...(dto.amount !== undefined && { amount: dto.amount }),
          ...(balanceApplied !== undefined && { balanceApplied }),
          ...(dto.paymentDate !== undefined && { paymentDate: new Date(dto.paymentDate) }),
          ...(dto.notes !== undefined && { notes: dto.notes }),
        },
        select: PAYMENT_SELECT,
      });

      // Amount or date changed: promises paid by this payment may now be fully/partly/not paid
      await refreshCasePromiseState(tx, payment.caseId);

      return updated;
    });
  }

  async voidPayment(id: string, reason: string, voidedById: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id } });
    if (!payment) throw new NotFoundException('Pagesa nuk u gjet');
    if (payment.voidedAt) throw new BadRequestException('Kjo pagesë është fshirë tashmë');

    return this.prisma.$transaction(async (tx) => {
      const voided = await tx.payment.update({
        where: { id },
        data: { voidedAt: new Date(), voidedById, voidReason: reason },
        select: { id: true, paymentReference: true, amount: true, voidedAt: true },
      });

      // Give back exactly what this payment took off the debt
      const applied = appliedOf(payment);
      if (applied !== 0) await changeBalance(tx, payment.caseId, applied, voidedById, 'VOID');

      // A voided payment no longer counts: re-open promises it had paid
      await refreshCasePromiseState(tx, payment.caseId);

      return voided;
    });
  }
}
