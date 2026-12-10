import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Category, Transaction } from '@/domain/types';
import { ToastProvider } from '@/components/ui/toast';
import { PdfButton, type PdfSource } from './PdfButton';

const renderReportPdf = vi.fn();
vi.mock('@/pdf', () => ({ renderReportPdf: (...a: unknown[]) => renderReportPdf(...a) }));

const sync = { createdAt: '2026-11-29T10:00:00.000Z', updatedAt: '2026-11-29T10:00:00.000Z', rev: 1, deleted: 0 as const };
const cat: Category = { ...sync, id: 'food', type: 'expense', name: 'خوراک', color: '#22c55e', icon: 'x', order: 1, archived: 0 };
const tx: Transaction = { ...sync, id: 't1', type: 'expense', amount: 5, currency: 'IRR', rate: null, baseAmount: 5, reason: 'نان', categoryId: 'food', date: '2026-12-02' };
const source = (over: Partial<PdfSource> = {}): PdfSource => ({
  kind: 'month', range: { start: '2026-11-22', end: '2026-12-21' }, txs: [tx], categories: [cat], calendar: 'jalali', unit: 'toman', ...over,
});

let downloads: { name: string; href: string }[];
beforeEach(() => {
  downloads = [];
  renderReportPdf.mockReset();
  renderReportPdf.mockResolvedValue({ blob: new Blob(['%PDF-']), fileName: 'گزارش-ماهانه-۱۴۰۵-۰۹.pdf' });
  URL.createObjectURL = vi.fn(() => 'blob:fake');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { downloads.push({ name: this.download, href: this.href }); });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 15, 30, 12));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
const mount = (src: PdfSource | null, disabled = false) => render(<ToastProvider><PdfButton source={src} disabled={disabled} /></ToastProvider>);

describe('PdfButton', () => {
  it('builds the PDF with the real click time, shows progress, then downloads under the model file name', async () => {
    let finish!: (v: unknown) => void;
    renderReportPdf.mockReturnValue(new Promise((r) => { finish = r; }));
    mount(source());
    fireEvent.click(screen.getByRole('button', { name: 'خروجی PDF' }));
    expect(await screen.findByRole('button', { name: /در حال ساخت PDF/ })).toBeDisabled();
    finish({ blob: new Blob(['%PDF-']), fileName: 'گزارش-ماهانه-۱۴۰۵-۰۹.pdf' });
    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0]!.name).toBe('گزارش-ماهانه-۱۴۰۵-۰۹.pdf');
    const [model, generatedAt] = renderReportPdf.mock.calls[0] as [{ kind: string; summary: { expense: number } }, Date];
    expect(model.kind).toBe('month');
    expect(model.summary.expense).toBe(5);
    expect(generatedAt.getTime()).toBe(new Date(2026, 11, 5, 15, 30, 12).getTime());
    await waitFor(() => expect(screen.getByRole('button', { name: 'خروجی PDF' })).toBeEnabled());
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake'), { timeout: 3000 });
  });

  it('a second click while building does not start a second build', async () => {
    let finish!: (v: unknown) => void;
    renderReportPdf.mockReturnValue(new Promise((r) => { finish = r; }));
    mount(source());
    const button = screen.getByRole('button', { name: 'خروجی PDF' });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(renderReportPdf).toHaveBeenCalledTimes(1));
    finish({ blob: new Blob(['x']), fileName: 'a.pdf' });
    await waitFor(() => expect(downloads).toHaveLength(1));
  });

  it('a failed build tells the user in Persian and re-enables the button', async () => {
    renderReportPdf.mockRejectedValue(new Error('boom'));
    mount(source());
    fireEvent.click(screen.getByRole('button', { name: 'خروجی PDF' }));
    expect(await screen.findByText(/ساخت PDF ناموفق بود/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'خروجی PDF' })).toBeEnabled();
    expect(downloads).toHaveLength(0);
  });

  it('a one-day range is a daily report; any other range stays a range report', async () => {
    mount(source({ kind: 'range', range: { start: '2026-12-02', end: '2026-12-02' } }));
    fireEvent.click(screen.getByRole('button', { name: 'خروجی PDF' }));
    await waitFor(() => expect(renderReportPdf).toHaveBeenCalled());
    expect((renderReportPdf.mock.calls[0]![0] as { kind: string }).kind).toBe('day');
  });

  it('the all-transactions report has no range and counts every live row', async () => {
    mount(source({ kind: 'all', range: null, txs: [tx, { ...tx, id: 't2', date: '2020-01-01' }, { ...tx, id: 't3', deleted: 1 }] }));
    fireEvent.click(screen.getByRole('button', { name: 'خروجی PDF' }));
    await waitFor(() => expect(renderReportPdf).toHaveBeenCalled());
    const model = renderReportPdf.mock.calls[0]![0] as { kind: string; range: unknown; transactions: unknown[] };
    expect([model.kind, model.range, model.transactions.length]).toEqual(['all', null, 2]);
  });

  it('is disabled without a usable period', () => {
    mount(null);
    expect(screen.getByRole('button', { name: 'خروجی PDF' })).toBeDisabled();
    mount(source(), true);
    expect(screen.getAllByRole('button', { name: 'خروجی PDF' })[1]).toBeDisabled();
  });
});
