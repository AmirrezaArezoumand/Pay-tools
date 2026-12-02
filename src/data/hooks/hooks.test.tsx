import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createCategory, removeCategory } from '../repos/categories.repo';
import { setSetting } from '../repos/settings.repo';
import { createTransaction, softDeleteTransaction } from '../repos/transactions.repo';
import { createTestDb } from '../test-utils';
import { DbProvider } from './db-context';
import { useBudgets, useCategories, useCategoryMap, useCurrencies, useSettings, useTransactions } from './queries';
import { monthRange } from '@/domain/periods';
import { setOverallBudget } from '../repos/budgets.repo';

const draft = (id: string, date = '2026-11-29') => ({ id, type: 'expense' as const, amount: 100, currency: 'IRR', rate: null, reason: 'r', categoryId: 'cat-food', date });
const setup = () => {
  const db = createTestDb();
  const wrapper = ({ children }: { children: ReactNode }) => <DbProvider db={db}>{children}</DbProvider>;
  return { db, wrapper };
};

describe('live hooks', () => {
  it('useTransactions: undefined → [] → updates without manual refresh', async () => {
    const { db, wrapper } = setup();
    const { result } = renderHook(() => useTransactions(), { wrapper });
    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current).toEqual([]));
    await act(async () => { await createTransaction(db, draft('a')); });
    await waitFor(() => expect(result.current?.map((t) => t.id)).toEqual(['a']));
    await act(async () => { await softDeleteTransaction(db, 'a'); });
    await waitFor(() => expect(result.current).toEqual([]));
  });
  it('useTransactions(range) filters', async () => {
    const { db, wrapper } = setup();
    await createTransaction(db, draft('in', '2026-11-25'));
    await createTransaction(db, draft('out', '2026-11-01'));
    const range = monthRange('jalali', 1405, 9);
    const { result } = renderHook(() => useTransactions(range), { wrapper });
    await waitFor(() => expect(result.current?.map((t) => t.id)).toEqual(['in']));
  });
  it('useSettings follows setSetting', async () => {
    const { db, wrapper } = setup();
    const { result } = renderHook(() => useSettings(), { wrapper });
    await waitFor(() => expect(result.current?.calendar).toBe('jalali'));
    await act(async () => { await setSetting(db, 'calendar', 'gregorian'); });
    await waitFor(() => expect(result.current?.calendar).toBe('gregorian'));
  });
  it('useCategoryMap keeps archived categories; useCategories hides them', async () => {
    const { db, wrapper } = setup();
    await createTransaction(db, draft('a'));
    await removeCategory(db, 'cat-food');
    const map = renderHook(() => useCategoryMap(), { wrapper });
    const list = renderHook(() => useCategories({ type: 'expense' }), { wrapper });
    await waitFor(() => expect(map.result.current?.get('cat-food')?.archived).toBe(1));
    await waitFor(() => expect(list.result.current?.some((c) => c.id === 'cat-food')).toBe(false));
    await act(async () => { await createCategory(db, { type: 'expense', name: 'جدید', color: '#112233', icon: 'x' }); });
    await waitFor(() => expect(list.result.current?.some((c) => c.name === 'جدید')).toBe(true));
  });
  it('useCurrencies and useBudgets', async () => {
    const { db, wrapper } = setup();
    const cur = renderHook(() => useCurrencies(), { wrapper });
    const bud = renderHook(() => useBudgets(), { wrapper });
    await waitFor(() => expect(cur.result.current).toHaveLength(3));
    await waitFor(() => expect(bud.result.current).toEqual([]));
    await act(async () => { await setOverallBudget(db, 1000); });
    await waitFor(() => expect(bud.result.current).toHaveLength(1));
  });
  it('useDb outside a provider throws a clear error', async () => {
    const { useDb } = await import('./db-context');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useDb())).toThrow(/DbProvider/);
    spy.mockRestore();
  });
});
