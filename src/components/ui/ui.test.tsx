import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Dialog, ConfirmDialog } from './dialog';
import { Field } from './field';
import { Input } from './input';
import { ToastProvider, useToast } from './toast';
import { Money } from '@/components/common/Money';
import { DbGuard } from '@/app/DbGuard';
import { DataError } from '@/data/errors';

function DialogHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>باز کن</button>
      <Dialog open={open} onClose={() => setOpen(false)} title="عنوان">
        <p>داخل پنجره</p>
      </Dialog>
    </>
  );
}

describe('Dialog', () => {
  it('opens, closes on Cancel (Esc) and returns focus to the opener', () => {
    render(<DialogHarness />);
    const opener = screen.getByText('باز کن');
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole('dialog', { name: 'عنوان' })).toBeInTheDocument();
    fireEvent(screen.getByRole('dialog', { name: 'عنوان' }), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
  it('closes with the close button and on backdrop click, not on inner click', () => {
    render(<DialogHarness />);
    fireEvent.click(screen.getByText('باز کن'));
    fireEvent.click(screen.getByText('داخل پنجره'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'بستن' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('باز کن'));
    fireEvent.click(screen.getByRole('dialog')); // target === dialog element = backdrop
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('ConfirmDialog', () => {
  it('calls onConfirm only from the confirm button', () => {
    const onConfirm = vi.fn(); const onClose = vi.fn();
    render(<ConfirmDialog open title="حذف؟" message="مطمئنید؟" confirmLabel="حذف" danger onConfirm={onConfirm} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'انصراف' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'حذف' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

function ToastHarness({ onAction }: { onAction: () => void }) {
  const { show } = useToast();
  return (
    <>
      <button onClick={() => show('حذف شد', { actionLabel: 'برگردان', onAction })}>a</button>
      <button onClick={() => show('پیام دوم')}>b</button>
    </>
  );
}

describe('Toast', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it('shows several toasts, action fires and dismisses only that toast, timeout removes the rest', () => {
    const onAction = vi.fn();
    render(<ToastProvider><ToastHarness onAction={onAction} /></ToastProvider>);
    fireEvent.click(screen.getByText('a'));
    fireEvent.click(screen.getByText('b'));
    expect(screen.getAllByRole('status')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'برگردان' }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('حذف شد')).not.toBeInTheDocument();
    expect(screen.getByText('پیام دوم')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(6100); });
    expect(screen.queryByText('پیام دوم')).not.toBeInTheDocument();
  });
  it('action button disappears with its toast after ms', () => {
    render(<ToastProvider><ToastHarness onAction={() => {}} /></ToastProvider>);
    fireEvent.click(screen.getByText('a'));
    act(() => { vi.advanceTimersByTime(6100); });
    expect(screen.queryByRole('button', { name: 'برگردان' })).not.toBeInTheDocument();
  });
});

describe('Field / Input', () => {
  it('links label, input and error', () => {
    render(<Field label="دلیل" error="دلیل را وارد کنید">{(p) => <Input {...p} />}</Field>);
    const input = screen.getByLabelText('دلیل');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByText('دلیل را وارد کنید').id);
  });
});

describe('Money', () => {
  it('formats rial as toman with sign and tone', () => {
    render(<Money rial={8000000} unit="toman" sign tone="income" />);
    expect(screen.getByText(/۸۰۰٬۰۰۰/)).toHaveTextContent('+۸۰۰٬۰۰۰');
  });
});

describe('DbGuard', () => {
  it('shows the refresh banner on a versionchange event', async () => {
    const { emitDbEventForTest } = await import('@/data/db');
    render(<DbGuard><p>برنامه</p></DbGuard>);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    act(() => emitDbEventForTest('versionchange'));
    expect(screen.getByRole('alert')).toHaveTextContent('صفحه را تازه کنید');
    expect(screen.getByText('برنامه')).toBeInTheDocument();
  });
  it('shows the banner instead of a blank page when a child throws a closed-DB error', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Bomb = () => { throw new DataError('closed'); };
    render(<DbGuard><Bomb /></DbGuard>);
    expect(screen.getByRole('alert')).toHaveTextContent('صفحه را تازه کنید');
    spy.mockRestore();
  });
});
