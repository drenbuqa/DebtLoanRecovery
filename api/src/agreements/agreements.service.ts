import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { AgreementStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const AGR_SELECT = {
  id: true, agreementReference: true, status: true, totalAmount: true,
  installmentCount: true, startDate: true, endDate: true,
  notes: true, createdAt: true,
  case: {
    select: {
      id: true, caseReference: true,
      loan: { select: { loanNumber: true, borrower: { select: { fullName: true } }, institution: { select: { shortName: true } } } },
    },
  },
  installments: { orderBy: { dueDate: 'asc' as const } },
};

@Injectable()
export class AgreementsService {
  constructor(private prisma: PrismaService) {}

  private async reconcileOverdue() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Mark PENDING installments as OVERDUE when their due date has passed
    await this.prisma.agreementInstallment.updateMany({
      where: {
        status: 'PENDING',
        dueDate: { lt: today },
        agreement: { status: 'ACTIVE' },
      },
      data: { status: 'OVERDUE' },
    });

    // Mark ACTIVE agreements as BROKEN when they have any overdue installment
    const brokenIds = await this.prisma.agreement.findMany({
      where: {
        status: 'ACTIVE',
        installments: { some: { status: 'OVERDUE' } },
      },
      select: { id: true },
    });
    if (brokenIds.length > 0) {
      await this.prisma.agreement.updateMany({
        where: { id: { in: brokenIds.map((a) => a.id) } },
        data: { status: 'BROKEN' },
      });
    }

    // Restore BROKEN agreements back to ACTIVE when all installments are now paid/waived or future-pending
    const recoverIds = await this.prisma.agreement.findMany({
      where: {
        status: 'BROKEN',
        installments: { none: { status: 'OVERDUE' } },
      },
      select: { id: true },
    });
    if (recoverIds.length > 0) {
      await this.prisma.agreement.updateMany({
        where: { id: { in: recoverIds.map((a) => a.id) } },
        data: { status: 'ACTIVE' },
      });
    }
  }

  async findAll(query: { page?: number; limit?: number; caseId?: string; status?: string; officerId?: string; officeId?: string; dateFrom?: string; dateTo?: string }) {
    await this.reconcileOverdue();

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 25, 100);
    const skip = (page - 1) * limit;
    const where: any = {};
    if (query.caseId)   where.caseId = query.caseId;
    // Map CANCELLED → BROKEN so legacy records surface under the right filter
    const statusFilter = query.status === 'CANCELLED' ? 'BROKEN' : query.status;
    if (statusFilter)   where.status  = statusFilter;
    if (query.officerId) {
      where.case = { assignedOfficerId: query.officerId };
    } else if (query.officeId) {
      const officeOfficers = await this.prisma.user.findMany({
        where: { officeId: query.officeId },
        select: { id: true },
      });
      const officerIds = officeOfficers.map((u) => u.id);
      where.case = officerIds.length > 0
        ? { OR: [{ officeId: query.officeId }, { assignedOfficerId: { in: officerIds } }, { secondaryOfficerId: { in: officerIds } }] }
        : { officeId: query.officeId };
    }

    // Date filtering: for COMPLETED use installment paidAt; for others use createdAt
    if (query.dateFrom || query.dateTo) {
      const dateRange = {
        ...(query.dateFrom && { gte: new Date(query.dateFrom) }),
        ...(query.dateTo   && { lte: new Date(query.dateTo + 'T23:59:59') }),
      };
      if (statusFilter === 'COMPLETED') {
        // Cases that HAVE made payments in the period
        where.installments = { some: { status: 'PAID', paidAt: dateRange } };
      } else if (statusFilter === 'BROKEN') {
        // Cases that have NOT made any payment in the period
        where.installments = { none: { status: 'PAID', paidAt: dateRange } };
      } else {
        where.createdAt = dateRange;
      }
    }

    const [total, data] = await Promise.all([
      this.prisma.agreement.count({ where }),
      this.prisma.agreement.findMany({ where, select: AGR_SELECT, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    ]);

    // Stats scoped to same filter
    const [active, broken, overdueInstallments] = await Promise.all([
      this.prisma.agreement.count({ where: { ...where, status: 'ACTIVE' } }),
      this.prisma.agreement.count({ where: { ...where, status: 'BROKEN' } }),
      this.prisma.agreementInstallment.count({ where: { status: 'OVERDUE', agreement: where } }),
    ]);

    return { data, meta: { total, page, limit, pages: Math.ceil(total / limit) }, stats: { active, broken, overdueInstallments } };
  }

  async findOne(id: string) {
    await this.reconcileOverdue();
    const a = await this.prisma.agreement.findUnique({ where: { id }, select: AGR_SELECT });
    if (!a) throw new NotFoundException('Marrëveshja nuk u gjet');
    return a;
  }

  async create(dto: {
    caseId: string;
    totalAmount: number;
    installmentCount: number;
    startDate: string;
    notes?: string;
  }) {
    const start = new Date(dto.startDate);
    const installmentAmount = dto.totalAmount / dto.installmentCount;

    // Calculate end date
    const end = new Date(start);
    end.setMonth(end.getMonth() + dto.installmentCount - 1);

    const installments = Array.from({ length: dto.installmentCount }, (_, i) => {
      const due = new Date(start);
      due.setMonth(due.getMonth() + i);
      return { installmentNumber: i + 1, dueDate: due, amount: parseFloat(installmentAmount.toFixed(2)) };
    });

    const year = new Date().getFullYear();
    const [{ count }] = await this.prisma.$queryRaw<[{ count: bigint }]>`
      SELECT COUNT(*)::bigint AS count FROM agreements WHERE EXTRACT(YEAR FROM created_at) = ${year}
    `;
    const ref = `AGR-${year}-${String(Number(count) + 1).padStart(4, '0')}`;

    const agreement = await this.prisma.agreement.create({
      data: {
        caseId: dto.caseId,
        agreementReference: ref,
        status: AgreementStatus.ACTIVE,
        totalAmount: dto.totalAmount,
        installmentCount: dto.installmentCount,
        startDate: start,
        endDate: end,
        notes: dto.notes,
        installments: { create: installments },
      },
      select: AGR_SELECT,
    });

    await this.prisma.case.update({
      where: { id: dto.caseId },
      data: { collectionStatus: 'ME_MARREVESHJE' as any },
    });

    return agreement;
  }

  async markInstallmentPaid(installmentId: string, paidAmount?: number, officerId?: string) {
    const inst = await this.prisma.agreementInstallment.findUnique({
      where: { id: installmentId },
      include: { agreement: { select: { caseId: true } } },
    });
    if (!inst) throw new NotFoundException('Kësti nuk u gjet');
    if (inst.status === 'PAID') throw new BadRequestException('Ky këst është paguar tashmë');

    const amount = Number(inst.amount);
    const paid = paidAmount !== undefined ? Number(paidAmount) : amount;

    if (paid <= 0) throw new BadRequestException('Shuma e paguar duhet të jetë më e madhe se zero');
    if (paid > amount) throw new BadRequestException(`Shuma e paguar (${paid}) tejkalon shumën e këstit (${amount})`);

    const caseId = inst.agreement.caseId;
    const today = new Date();

    return this.prisma.$transaction(async (tx) => {
      // Mark installment paid
      const updated = await tx.agreementInstallment.update({
        where: { id: installmentId },
        data: { status: 'PAID', paidAt: today, paidAmount: paid },
      });

      // Check if all installments are now settled
      const remaining = await tx.agreementInstallment.count({
        where: { agreementId: inst.agreementId, status: { notIn: ['PAID', 'WAIVED'] } },
      });
      if (remaining === 0) {
        await tx.agreement.update({
          where: { id: inst.agreementId },
          data: { status: AgreementStatus.COMPLETED },
        });
      }

      // Create linked payment record
      const year = today.getFullYear();
      const [{ count }] = await tx.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*)::bigint AS count FROM payments WHERE EXTRACT(YEAR FROM payment_date) = ${year}
      `;
      const ref = `PAY-${year}-${String(Number(count) + 1).padStart(5, '0')}`;
      await tx.payment.create({
        data: {
          caseId,
          officerId: officerId ?? (await tx.case.findUnique({ where: { id: caseId }, select: { assignedOfficerId: true } }))?.assignedOfficerId ?? '',
          paymentReference: ref,
          amount: paid,
          paymentDate: today,
          notes: `Këst #${inst.installmentNumber} i marrëveshjes`,
        },
      });

      // Log a PAYMENT_RECEIVED activity so installment payments appear in the activities feed
      const payOfficerId = officerId ?? (await tx.case.findUnique({ where: { id: caseId }, select: { assignedOfficerId: true } }))?.assignedOfficerId;
      if (payOfficerId) {
        await tx.activity.create({
          data: {
            caseId,
            officerId: payOfficerId,
            activityType: 'PAYMENT_RECEIVED' as any,
            occurredAt: today,
            promiseAmount: paid,
            notes: `Këst #${inst.installmentNumber} i marrëveshjes`,
          },
        });
      }

      // Update loan outstanding balance
      const loan = await tx.loan.findFirst({
        where: { case: { id: caseId } },
        select: { id: true, currentOutstandingBalance: true },
      });
      if (loan) {
        const newBalance = Math.max(0, Number(loan.currentOutstandingBalance) - paid);
        await tx.loan.update({
          where: { id: loan.id },
          data: { currentOutstandingBalance: newBalance, lastPaymentDate: today },
        });
        if (officerId) {
          await tx.loanBalanceHistory.create({
            data: { loanId: loan.id, balanceDate: today, outstandingBalance: newBalance, source: 'PAYMENT', recordedById: officerId },
          });
        }
      }

      // Auto-fulfill the oldest pending promise for this case that was due by today
      const oldestPending = await tx.promiseToPay.findFirst({
        where: { caseId, status: 'PENDING', promiseDate: { lte: today } },
        orderBy: { promiseDate: 'asc' },
      });
      if (oldestPending) {
        const newStatus = paid >= Number(oldestPending.promisedAmount) ? 'KEPT' : 'PARTIAL';
        await tx.promiseToPay.update({
          where: { id: oldestPending.id },
          data: { status: newStatus, fulfilledAmount: paid, fulfilledAt: today },
        });
      }

      return updated;
    });
  }

  async updateStatus(id: string, status: string) {
    return this.prisma.agreement.update({
      where: { id },
      data: { status: status as AgreementStatus },
      select: { id: true, status: true },
    });
  }
}
