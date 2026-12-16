import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import type { Budget, Category, Currency, DateRange, Settings, Transaction, TxType } from '@/domain/types';
import { listBudgets } from '../repos/budgets.repo';
import { listCategories } from '../repos/categories.repo';
import { getSettings } from '../repos/settings.repo';
import { listSnapshots, type SnapshotInfo } from '../backup/restore';
import { listTransactions } from '../repos/transactions.repo';
import { useDb } from './db-context';

// Every hook returns `undefined` until the first result, so the UI can tell "loading" from "empty".

export function useTransactions(range?: DateRange): Transaction[] | undefined {
  const db = useDb();
  return useLiveQuery(() => listTransactions(db, range), [db, range?.start, range?.end]);
}

export function useCategories(opts: { type?: TxType; includeArchived?: boolean } = {}): Category[] | undefined {
  const db = useDb();
  return useLiveQuery(() => listCategories(db, opts), [db, opts.type, opts.includeArchived]);
}

export function useCurrencies(): Currency[] | undefined {
  const db = useDb();
  return useLiveQuery(() => db.currencies.toArray(), [db]);
}

export function useBudgets(): Budget[] | undefined {
  const db = useDb();
  return useLiveQuery(() => listBudgets(db), [db]);
}

export function useSettings(): Settings | undefined {
  const db = useDb();
  return useLiveQuery(() => getSettings(db), [db]);
}

/** Includes archived categories, so history and reports can always show a name. */
export function useCategoryMap(): Map<string, Category> | undefined {
  const all = useCategories({ includeArchived: true });
  return useMemo(() => (all ? new Map(all.map((c) => [c.id, c])) : undefined), [all]);
}

export function useSnapshots(): SnapshotInfo[] | undefined {
  const db = useDb();
  return useLiveQuery(() => listSnapshots(db), [db]);
}
