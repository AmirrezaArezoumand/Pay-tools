import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Button } from './button';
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

describe('Review fixes — Dialog / Button / Toast', () => {
  it('a drag that starts inside the dialog and ends on the backdrop does not close it', () => {
    const onClose = vi.fn();
    render(<Dialog open onClose={onClose} title="t"><input aria-label="داخل" /></Dialog>);
    const dlg = screen.getByRole('dialog', { hidden: true });
    fireEvent.mouseDown(screen.getByLabelText('داخل'));
    fireEvent.click(dlg); // the browser reports the click on the common ancestor
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(dlg);
    fireEvent.click(dlg);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('Button defaults to type=button so it never submits a surrounding form by accident', () => {
    render(<><Button>الف</Button><Button type="submit">ب</Button></>);
    expect(screen.getByText('الف')).toHaveAttribute('type', 'button');
    expect(screen.getByText('ب')).toHaveAttribute('type', 'submit');
  });
  it('a toast with an action takes focus, and hover pauses its timer', () => {
    vi.useFakeTimers();
    try {
      let api!: ReturnType<typeof useToast>;
      const Grab = () => { api = useToast(); return null; };
      render(<ToastProvider><Grab /></ToastProvider>);
      act(() => api.show('حذف شد', { actionLabel: 'برگردان', onAction: () => undefined, ms: 8000 }));
      expect(screen.getByRole('button', { name: 'برگردان' })).toHaveFocus();
      const toast = screen.getByText('حذف شد').parentElement!;
      fireEvent.mouseEnter(toast);
      act(() => { vi.advanceTimersByTime(20_000); });
      expect(screen.getByText('حذف شد')).toBeInTheDocument();
      fireEvent.mouseLeave(toast);
      act(() => { vi.advanceTimersByTime(8_100); });
      expect(screen.queryByText('حذف شد')).not.toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });
  it('announcements live in one persistent polite live region', () => {
    render(<ToastProvider><p>x</p></ToastProvider>);
    const region = screen.getByRole('status', { name: 'اعلان‌ها' });
    expect(region).toHaveAttribute('aria-live', 'polite');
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
    expect(screen.getByRole('status', { name: 'اعلان‌ها' }).children).toHaveLength(2);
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
