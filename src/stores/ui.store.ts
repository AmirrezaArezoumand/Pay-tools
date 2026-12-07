import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DateRange, ISODate, Transaction, TxType } from '@/domain/types';
import { EMPTY_FILTER, type HistoryFilter } from '@/lib/history-filter';

export type Theme = 'light' | 'dark' | 'system';

/** What the history period pickers show; the resulting date range lives in `historyFilter.range`. */
export interface HistoryPeriod { mode: 'all' | 'month' | 'year' | 'custom'; year: number; month: number; start: ISODate; end: ISODate }

const EMPTY_PERIOD: HistoryPeriod = { mode: 'all', year: 0, month: 0, start: '', end: '' };

interface UiState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  /** Add/edit dialog: `editing` is the transaction being edited, null when adding. Not persisted. */
  txDialog: { open: boolean; editing: Transaction | null };
  openAddTransaction: () => void;
  openEditTransaction: (tx: Transaction) => void;
  closeTransactionDialog: () => void;
  /** History filters and page: session-only (not persisted). Any filter change returns to page 1. */
  historyFilter: HistoryFilter;
  historyPage: number;
  historyPeriod: HistoryPeriod;
  setHistoryPeriod: (p: HistoryPeriod) => void;
  setHistoryFilter: (patch: Partial<HistoryFilter>) => void;
  resetHistoryFilter: () => void;
  /** Report drill-down: replaces every history filter with this category, type and period. */
  openHistoryFor: (target: { categoryId: string; type: TxType; range: DateRange }) => void;
  setHistoryPage: (page: number) => void;
}

/**
 * UI preferences only — never financial data (that lives in IndexedDB).
 * localStorage key: `paytools-ui`.
 */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: 'system',
      setTheme: (theme) => set({ theme }),
      txDialog: { open: false, editing: null },
      openAddTransaction: () => set({ txDialog: { open: true, editing: null } }),
      openEditTransaction: (tx) => set({ txDialog: { open: true, editing: tx } }),
      closeTransactionDialog: () => set({ txDialog: { open: false, editing: null } }),
      historyFilter: EMPTY_FILTER,
      historyPage: 1,
      historyPeriod: EMPTY_PERIOD,
      setHistoryPeriod: (historyPeriod) => set({ historyPeriod }),
      setHistoryFilter: (patch) => set((s) => ({ historyFilter: { ...s.historyFilter, ...patch }, historyPage: 1 })),
      resetHistoryFilter: () => set({ historyFilter: EMPTY_FILTER, historyPage: 1, historyPeriod: EMPTY_PERIOD }),
      setHistoryPage: (historyPage) => set({ historyPage }),
      openHistoryFor: ({ categoryId, type, range }) => set({
        historyFilter: { ...EMPTY_FILTER, categoryId, type, range },
        historyPeriod: { mode: 'custom', year: 0, month: 0, start: range.start, end: range.end },
        historyPage: 1,
      }),
    }),
    { name: 'paytools-ui', partialize: (s) => ({ theme: s.theme }) },
  ),
);

export function resolveDark(theme: Theme): boolean {
  if (theme === 'system') return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  return theme === 'dark';
}

/** Applies the theme class to <html>; called before first render and on every change. */
export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', resolveDark(theme));
}

const DARK_QUERY = '(prefers-color-scheme: dark)';
const subscribeOs = (cb: () => void) => {
  const mq = window.matchMedia?.(DARK_QUERY);
  mq?.addEventListener('change', cb);
  return () => mq?.removeEventListener('change', cb);
};

/** Whether the UI is dark right now; follows OS changes while the theme is «system». */
export function useIsDark(): boolean {
  const theme = useUiStore((s) => s.theme);
  const os = useSyncExternalStore(subscribeOs, () => resolveDark('system'), () => false);
  return theme === 'system' ? os : theme === 'dark';
}
