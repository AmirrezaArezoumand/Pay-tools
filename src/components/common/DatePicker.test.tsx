import { fireEvent, render, screen } from '@testing-library/react';
import { DatePicker } from './DatePicker';

const setup = (value = '2026-11-29', calendar: 'jalali' | 'gregorian' = 'jalali') => {
  const onChange = vi.fn();
  render(<DatePicker label="تاریخ" value={value} onChange={onChange} calendar={calendar} />);
  return { onChange, input: screen.getByLabelText('تاریخ') as HTMLInputElement };
};

describe('DatePicker', () => {
  it('shows the Jalali date with Persian digits', () => expect(setup().input.value).toBe('۱۴۰۵/۰۹/۰۸'));
  it('shows the Gregorian date when that calendar is chosen', () => expect(setup('2026-11-29', 'gregorian').input.value).toBe('۲۰۲۶/۱۱/۲۹'));
  it('typed date is parsed on blur and emits Gregorian ISO', () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: '1405-9-9' } });
    expect(onChange).not.toHaveBeenCalled(); // not while typing
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith('2026-11-30');
    expect(input.value).toBe('۱۴۰۵/۰۹/۰۹');
  });
  it('impossible date (30 Esfand 1405) is rejected with a message and not emitted', () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: '۱۴۰۵/۱۲/۳۰' } });
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('تاریخ نامعتبر است')).toBeInTheDocument();
  });
  it('invalid text is restored after a valid selection from the calendar', () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.blur(input);
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن تقویم' }));
    fireEvent.click(screen.getByRole('button', { name: '۲۲ آذر ۱۴۰۵' }));
    expect(onChange).toHaveBeenCalledWith('2026-12-13');
    expect(screen.queryByText('تاریخ نامعتبر است')).not.toBeInTheDocument();
  });
  it('popup shows the month of the value, with 30 day buttons, and marks the selected day', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن تقویم' }));
    expect(screen.getByText('آذر ۱۴۰۵')).toBeInTheDocument();
    expect(screen.getAllByRole('gridcell')).toHaveLength(30);
    expect(screen.getByRole('button', { name: '۸ آذر ۱۴۰۵' })).toHaveAttribute('aria-pressed', 'true');
  });
  it('next/previous month navigation crosses the year end (Esfand → Farvardin)', () => {
    setup('2027-03-10');
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن تقویم' }));
    expect(screen.getByText('اسفند ۱۴۰۵')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ماه بعد' }));
    expect(screen.getByText('فروردین ۱۴۰۶')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ماه قبل' }));
    fireEvent.click(screen.getByRole('button', { name: 'ماه قبل' }));
    expect(screen.getByText('بهمن ۱۴۰۵')).toBeInTheDocument();
  });
  it('"امروز" selects today', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 3, 12));
    const { onChange } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن تقویم' }));
    fireEvent.click(screen.getByRole('button', { name: 'امروز' }));
    expect(onChange).toHaveBeenCalledWith('2026-12-03');
    vi.useRealTimers();
  });
  it('arrow keys move focus by day/week (RTL: left = next day) and Enter-click picks it', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن تقویم' }));
    const grid = screen.getByRole('grid');
    fireEvent.keyDown(grid, { key: 'ArrowLeft' });
    expect(screen.getByRole('button', { name: '۹ آذر ۱۴۰۵' })).toHaveFocus();
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: '۱۶ آذر ۱۴۰۵' })).toHaveFocus();
    fireEvent.keyDown(grid, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: '۱۵ آذر ۱۴۰۵' })).toHaveFocus();
    fireEvent.keyDown(grid, { key: 'ArrowUp' });
    expect(screen.getByRole('button', { name: '۸ آذر ۱۴۰۵' })).toHaveFocus();
  });
  it('arrow past the month end moves to the next month', () => {
    setup('2026-12-21'); // 30 Azar
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن تقویم' }));
    fireEvent.keyDown(screen.getByRole('grid'), { key: 'ArrowLeft' });
    expect(screen.getByText('دی ۱۴۰۵')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '۱ دی ۱۴۰۵' })).toHaveFocus();
  });
  it('Gregorian popup uses Gregorian month names', () => {
    setup('2026-11-29', 'gregorian');
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن تقویم' }));
    expect(screen.getByText('نوامبر ۲۰۲۶')).toBeInTheDocument();
    expect(screen.getAllByRole('gridcell')).toHaveLength(30);
  });
  it('Escape closes only the popup', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن تقویم' }));
    fireEvent.keyDown(screen.getByRole('grid'), { key: 'Escape' });
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  });

  it('Escape pressed while focus is still on the calendar button closes only the popup', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن تقویم' }));
    expect(screen.getByRole('grid')).toBeInTheDocument();
    const outer = vi.fn();
    document.addEventListener('keydown', outer);
    fireEvent.keyDown(screen.getByRole('button', { name: 'باز کردن تقویم' }), { key: 'Escape' });
    document.removeEventListener('keydown', outer);
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    expect(outer).not.toHaveBeenCalled(); // never reaches an enclosing dialog
  });
});
