import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Transaction } from '@/domain/types';

export type Theme = 'light' | 'dark' | 'system';

interface UiState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  /** Add/edit dialog: `editing` is the transaction being edited, null when adding. Not persisted. */
  txDialog: { open: boolean; editing: Transaction | null };
  openAddTransaction: () => void;
  openEditTransaction: (tx: Transaction) => void;
  closeTransactionDialog: () => void;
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
