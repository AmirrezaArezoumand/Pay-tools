import { EMPTY_FILTER } from '@/lib/history-filter';
import { useUiStore } from './ui.store';

describe('openHistoryFor (report → history drill-down)', () => {
  beforeEach(() => useUiStore.getState().resetHistoryFilter());

  it('sets category, type and a custom period, replacing any earlier filter, and returns to page 1', () => {
    useUiStore.getState().setHistoryFilter({ text: 'قدیمی', sort: 'amount-asc' });
    useUiStore.getState().setHistoryPage(4);
    useUiStore.getState().openHistoryFor({ categoryId: 'cat-food', type: 'expense', range: { start: '2026-11-22', end: '2026-12-21' } });
    const s = useUiStore.getState();
    expect(s.historyFilter).toEqual({ ...EMPTY_FILTER, categoryId: 'cat-food', type: 'expense', range: { start: '2026-11-22', end: '2026-12-21' } });
    expect(s.historyPeriod).toMatchObject({ mode: 'custom', start: '2026-11-22', end: '2026-12-21' });
    expect(s.historyPage).toBe(1);
  });
});
