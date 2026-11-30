import type { TxLike } from './aggregate';
import { summarize } from './aggregate';
import type { Budget, DateRange } from './types';

export type BudgetLevel = 'ok' | 'warning' | 'over';
export interface BudgetStatus { spent: number; limit: number; ratioBp: number; level: BudgetLevel }

/** هشدار در ≥ ۸۰٪ و عبور در ≥ ۱۰۰٪. ratioBp به ده‌هزارم، رو به پایین. */
export function budgetStatus(spent: number, limit: number): BudgetStatus {
  const ratioBp = limit > 0 ? Number((BigInt(spent) * 10000n) / BigInt(limit)) : 0;
  const level: BudgetLevel = ratioBp >= 10000 ? 'over' : ratioBp >= 8000 ? 'warning' : 'ok';
  return { spent, limit, ratioBp, level };
}

export function budgetUsage(txs: readonly TxLike[], budgets: readonly Budget[], month: DateRange) {
  const active = budgets.filter((b) => b.deleted === 0);
  const overallBudget = active.find((b) => b.categoryId === null);
  const spentIn = (pred: (t: TxLike) => boolean) => summarize(txs.filter(pred), month).expense;
  return {
    overall: overallBudget ? budgetStatus(spentIn(() => true), overallBudget.limit) : null,
    byCategory: active
      .filter((b): b is Budget & { categoryId: string } => b.categoryId !== null)
      .map((b) => ({ categoryId: b.categoryId, ...budgetStatus(spentIn((t) => t.categoryId === b.categoryId), b.limit) })),
  };
}
