import { act, render, screen } from '@testing-library/react';
import { useToday } from './today';

function Show() { return <p>{useToday()}</p>; }

describe('useToday', () => {
  afterEach(() => vi.useRealTimers());
  it('rolls over at local midnight without a reload', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 30, 23, 59, 50));
    render(<Show />);
    expect(screen.getByText('2026-11-30')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(11_000); });
    expect(screen.getByText('2026-12-01')).toBeInTheDocument();
  });
});
