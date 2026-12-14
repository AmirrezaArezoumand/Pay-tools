import { render, screen } from '@testing-library/react';
import type { BudgetRow } from '@/domain/budget-view';
import { BudgetBar, budgetText } from './BudgetBar';

const row = (over: Partial<BudgetRow>): BudgetRow => ({ categoryId: null, name: 'x', color: '#000000', archived: false, spent: 0, limit: 1000, ratioBp: 0, level: 'ok', overBy: 0, ...over });

describe('budget text', () => {
  it('exactly at the cap says it was reached, never "exceeded by 0"', () => {
    const t = budgetText(row({ spent: 10_000, limit: 10_000, ratioBp: 10_000, level: 'over', overBy: 0 }), 'toman');
    expect(t).toContain('به سقف رسیده');
    expect(t).not.toContain('از سقف گذشته');
    expect(t).not.toContain('۰ تومان');
  });
  it('past the cap says by how much', () => {
    expect(budgetText(row({ spent: 11_000, limit: 10_000, ratioBp: 11_000, level: 'over', overBy: 1_000 }), 'toman')).toContain('از سقف گذشته: ۱۰۰ تومان');
  });
  it('the progress bar announces the real percentage, even past 100', () => {
    render(<BudgetBar row={row({ spent: 13_000, limit: 10_000, ratioBp: 13_000, level: 'over', overBy: 3_000 })} unit="toman" label="مصرف" />);
    const bar = screen.getByRole('progressbar', { name: 'مصرف' });
    expect(bar).toHaveAttribute('aria-valuenow', '100');
    expect(bar).toHaveAttribute('aria-valuetext', '۱۳۰٪ مصرف شده');
  });
});
