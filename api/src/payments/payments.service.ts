import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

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
  }) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 25, 100);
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

      // Reconcile outstanding balance from all payments — prevents drift from decrement/increment
      const loan = await tx.loan.findFirst({
        where: { case: { id: dto.caseId } },
        select: { id: true, currentOutstandingBalance: true },
      });
      if (loan) {
        // Subtract from current outstanding — correct for imported portfolios
        // where pre-import payment history is not in the system
        const newBalance = Math.max(0, Number(loan.currentOutstandingBalance) - Number(dto.amount));
        await tx.loan.update({ where: { id: loan.id }, data: { currentOutstandingBalance: newBalance, lastPaymentDate: new Date(dto.paymentDate) } });
        await tx.loanBalanceHistory.create({
          data: { loanId: loan.id, balanceDate: new Date(), outstandingBalance: newBalance, source: 'PAYMENT', recordedById: dto.officerId },
        });
      }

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

      // Auto-fulfill the oldest pending promise for this case that was due by the payment date
      const oldestPending = await tx.promiseToPay.findFirst({
        where: { caseId: dto.caseId, status: 'PENDING', promiseDate: { lte: new Date(dto.paymentDate) } },
        orderBy: { promiseDate: 'asc' },
      });
      if (oldestPending) {
        const newStatus = Number(dto.amount) >= Number(oldestPending.promisedAmount) ? 'KEPT' : 'PARTIAL';
        await tx.promiseToPay.update({
          where: { id: oldestPending.id },
          data: { status: newStatus, fulfilledAmount: Number(dto.amount), fulfilledAt: new Date(dto.paymentDate) },
        });
      }

      // Create a promise-to-pay for the next scheduled payment if provided
      if (dto.nextPaymentDate && dto.nextPaymentAmount && dto.nextPaymentAmount > 0) {
        await tx.promiseToPay.create({
          data: {
            caseId: dto.caseId,
            createdById: dto.officerId,
            promisedAmount: dto.nextPaymentAmount,
            promiseDate: new Date(dto.nextPaymentDate),
          },
        });
        await tx.case.update({
          where: { id: dto.caseId },
          data: { nextActionDate: new Date(dto.nextPaymentDate) },
        });
      }

      return created;
    });

    return payment;
  }

  async updatePayment(id: string, dto: { amount?: number; paymentDate?: string; notes?: string }, updatedById: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id } });
    if (!payment) throw new NotFoundException('Pagesa nuk u gjet');
    if (payment.voidedAt) throw new BadRequestException('Nuk mund të ndryshohet një pagesë e fshirë');

    return this.prisma.$transaction(async (tx) => {
      const oldAmount = Number(payment.amount);
      const newAmount = dto.amount !== undefined ? Number(dto.amount) : oldAmount;
      const amountDiff = newAmount - oldAmount;

      const updated = await tx.payment.update({
        where: { id },
        data: {
          ...(dto.amount !== undefined && { amount: dto.amount }),
          ...(dto.paymentDate !== undefined && { paymentDate: new Date(dto.paymentDate) }),
          ...(dto.notes !== undefined && { notes: dto.notes }),
        },
        select: PAYMENT_SELECT,
      });

      // Adjust outstanding balance if amount changed
      if (amountDiff !== 0) {
        const loan = await tx.loan.findFirst({
          where: { case: { id: payment.caseId } },
          select: { id: true, currentOutstandingBalance: true },
        });
        if (loan) {
          const newBalance = Math.max(0, Number(loan.currentOutstandingBalance) - amountDiff);
          await tx.loan.update({ where: { id: loan.id }, data: { currentOutstandingBalance: newBalance } });
          await tx.loanBalanceHistory.create({
            data: { loanId: loan.id, balanceDate: new Date(), outstandingBalance: newBalance, source: 'MANUAL', recordedById: updatedById },
          });
        }
      }

      return updated;
    });
  }

  async deletePayment(id: string, deletedById: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id } });
    if (!payment) throw new NotFoundException('Pagesa nuk u gjet');

    return this.prisma.$transaction(async (tx) => {
      // Restore outstanding balance before deleting
      const loan = await tx.loan.findFirst({
        where: { case: { id: payment.caseId } },
        select: { id: true, currentOutstandingBalance: true },
      });
      if (loan && !payment.voidedAt) {
        const restored = Number(loan.currentOutstandingBalance) + Number(payment.amount);
        await tx.loan.update({ where: { id: loan.id }, data: { currentOutstandingBalance: restored } });
        await tx.loanBalanceHistory.create({
          data: { loanId: loan.id, balanceDate: new Date(), outstandingBalance: restored, source: 'VOID', recordedById: deletedById },
        });
      }

      await tx.payment.delete({ where: { id } });
      return { success: true };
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

      // Restore the outstanding balance
      const loan = await tx.loan.findFirst({
        where: { case: { id: payment.caseId } },
        select: { id: true, currentOutstandingBalance: true },
      });
      if (loan) {
        const restored = Number(loan.currentOutstandingBalance) + Number(payment.amount);
        await tx.loan.update({ where: { id: loan.id }, data: { currentOutstandingBalance: restored } });
        await tx.loanBalanceHistory.create({
          data: { loanId: loan.id, balanceDate: new Date(), outstandingBalance: restored, source: 'VOID', recordedById: voidedById },
        });
      }

      return voided;
    });
  }
}
