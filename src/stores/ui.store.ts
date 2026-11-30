import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'light' | 'dark' | 'system';

interface UiState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

/**
 * UI preferences only — never financial data (that lives in IndexedDB).
 * localStorage key: `paytools-ui`.
 */
export const useUiStore = create<UiState>()(
  persist((set) => ({ theme: 'system', setTheme: (theme) => set({ theme }) }), { name: 'paytools-ui' }),
);

export function resolveDark(theme: Theme): boolean {
  if (theme === 'system') return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  return theme === 'dark';
}

/** Applies the theme class to <html>; called before first render and on every change. */
export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', resolveDark(theme));
}
