// The one place where payments move a loan's debt.
import { Prisma } from '@prisma/client';

export const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * How much this payment took off the debt, so deleting or editing it gives back exactly that.
 * Older payments have no record: hand-entered ones lowered it by their amount, imported ones not at all.
 */
export function appliedOf(p: { amount: unknown; balanceApplied: unknown; importJobId: string | null }): number {
  if (p.balanceApplied !== null && p.balanceApplied !== undefined) return Number(p.balanceApplied);
  return p.importJobId ? 0 : Number(p.amount);
}

/** Adds `change` to the debt (never below 0) and returns the change that really happened */
export async function changeBalance(
  tx: Prisma.TransactionClient,
  caseId: string,
  change: number,
  userId: string | null | undefined,
  source: 'PAYMENT' | 'MANUAL' | 'VOID',
  lastPaymentDate?: Date,
): Promise<number> {
  const loan = await tx.loan.findFirst({
    where: { case: { id: caseId } },
    select: { id: true, currentOutstandingBalance: true, lastPaymentDate: true },
  });
  if (!loan) return 0;
  const old = Number(loan.currentOutstandingBalance);
  const balance = Math.max(0, round2(old + change));
  const newer = lastPaymentDate && (!loan.lastPaymentDate || lastPaymentDate > loan.lastPaymentDate);
  if (balance === old && !newer) return 0;
  await tx.loan.update({ where: { id: loan.id }, data: { currentOutstandingBalance: balance, ...(newer && { lastPaymentDate }) } });
  if (balance !== old && userId) {
    await tx.loanBalanceHistory.create({
      data: { loanId: loan.id, balanceDate: new Date(), outstandingBalance: balance, source, recordedById: userId },
    });
  }
  return round2(balance - old);
}
