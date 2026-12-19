import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DatePicker } from '@/components/common/DatePicker';
import { Money } from '@/components/common/Money';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Select } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { useDb } from '@/data/hooks/db-context';
import { useCategoryMap, useCurrencies, useSettings, useTransactions } from '@/data/hooks/queries';
import { toDataError } from '@/data/errors';
import { restoreTransaction, softDeleteTransaction } from '@/data/repos/transactions.repo';
import { summarize } from '@/domain/aggregate';
import { customRange, faDigits, formatDate, monthName, monthRange, todayISO, yearMonthOf, yearRange } from '@/domain/periods';
import type { Calendar, DateRange, ISODate, Transaction } from '@/domain/types';
import { amountToText } from '@/lib/amount-format';
import { applyHistoryFilter, paginate, type HistorySort } from '@/lib/history-filter';
import { useUiStore, type HistoryPeriod } from '@/stores/ui.store';

const UNDO_MS = 8000;

export function HistoryPage() {
  const db = useDb();
  const toast = useToast();
  const txs = useTransactions();
  const cats = useCategoryMap();
  const currencies = useCurrencies();
  const settings = useSettings();
  const { historyFilter: filter, historyPage, historyPeriod: period } = useUiStore();
  const { setHistoryFilter, resetHistoryFilter, setHistoryPage, setHistoryPeriod } = useUiStore.getState();
  const [pending, setPending] = useState<Transaction | null>(null);

  useEffect(() => { document.title = 'تاریخچه تراکنش‌ها — حسابداری شخصی'; }, []);

  const catName = (id: string) => cats?.get(id)?.name ?? '—';
  const filtered = useMemo(() => (txs && cats ? applyHistoryFilter(txs, filter, (id) => cats.get(id)?.name ?? '') : []), [txs, cats, filter]);
  const totals = useMemo(() => summarize(filtered), [filtered]);

  if (!txs || !cats || !currencies || !settings) return <p className="py-10 text-center text-muted">در حال بارگذاری…</p>;

  const cal = settings.calendar;
  const unit = settings.displayUnit;
  const today = todayISO();
  const page = paginate(filtered, historyPage);

  if (txs.length === 0) {
    return (
      <section>
        <h1 className="mb-3 text-xl font-bold lg:mb-4 lg:text-2xl">تاریخچه تراکنش‌ها</h1>
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card p-10 text-center">
          <p className="text-muted">هنوز تراکنشی ثبت نشده</p>
          <Button onClick={() => useUiStore.getState().openAddTransaction()}><Plus aria-hidden />ثبت تراکنش</Button>
        </div>
      </section>
    );
  }

  const years = [...new Set([yearMonthOf(today, cal).year, ...txs.filter((t) => t.deleted === 0).map((t) => yearMonthOf(t.date, cal).year)])].sort((a, b) => b - a);

  function applyPeriod(next: HistoryPeriod) {
    let range: DateRange | null = null;
    if (next.mode === 'month') range = monthRange(cal, next.year, next.month);
    else if (next.mode === 'year') range = yearRange(cal, next.year);
    else if (next.mode === 'custom' && next.start && next.end && next.start <= next.end) range = customRange(next.start, next.end);
    setHistoryPeriod(next);
    setHistoryFilter({ range });
  }
  function changeMode(mode: HistoryPeriod['mode']) {
    const cur = yearMonthOf(today, cal);
    applyPeriod({ ...period, mode, year: period.year || cur.year, month: period.month || cur.month, start: period.start || today, end: period.end || today });
  }
  const customInvalid = period.mode === 'custom' && period.start > period.end;

  async function confirmDelete() {
    const t = pending;
    setPending(null);
    if (!t) return;
    try {
      await softDeleteTransaction(db, t.id);
      // The toast keeps only the id: it keeps working after this page is gone.
      toast.show('حذف شد', { actionLabel: 'برگردان', ms: UNDO_MS, onAction: () => void undo(t.id) });
    } catch (e) {
      toast.show(toDataError(e).userMessage);
    }
  }
  async function undo(id: string) {
    try { await restoreTransaction(db, id); toast.show('برگردانده شد'); }
    catch (e) { toast.show(`تراکنش برگردانده نشد: ${toDataError(e).userMessage}`); }
  }

  const describeAmount = (t: Transaction) => {
    const c = currencies.find((x) => x.code === t.currency);
    return c && t.currency !== 'IRR' ? `${amountToText(t.amount, c.decimals)} ${c.code}` : null;
  };

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-xl font-bold lg:text-2xl">تاریخچه تراکنش‌ها</h1>

      <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 max-lg:rounded-xl max-lg:p-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="جست‌وجو">{(p) => <Input {...p} type="search" value={filter.text} onChange={(e) => setHistoryFilter({ text: e.target.value })} placeholder="دلیل، توضیح یا دسته" />}</Field>
        <Field label="نوع">{(p) => (
          <Select {...p} value={filter.type} onChange={(e) => setHistoryFilter({ type: e.target.value as 'all' | 'income' | 'expense' })}>
            <option value="all">همه</option><option value="income">درآمد</option><option value="expense">هزینه</option>
          </Select>
        )}</Field>
        <Field label="دسته">{(p) => (
          <Select {...p} value={filter.categoryId ?? ''} onChange={(e) => setHistoryFilter({ categoryId: e.target.value || null })}>
            <option value="">همه</option>
            {[...cats.values()].sort((a, b) => a.order - b.order).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        )}</Field>
        <Field label="مرتب‌سازی">{(p) => (
          <Select {...p} value={filter.sort} onChange={(e) => setHistoryFilter({ sort: e.target.value as HistorySort })}>
            <option value="date-desc">تاریخ (جدیدترین)</option><option value="date-asc">تاریخ (قدیمی‌ترین)</option>
            <option value="amount-desc">مبلغ (بیشترین)</option><option value="amount-asc">مبلغ (کمترین)</option>
          </Select>
        )}</Field>
        <Field label="بازه">{(p) => (
          <Select {...p} value={period.mode} onChange={(e) => changeMode(e.target.value as HistoryPeriod['mode'])}>
            <option value="all">همه زمان‌ها</option><option value="month">یک ماه</option><option value="year">یک سال</option><option value="custom">بازه دلخواه</option>
          </Select>
        )}</Field>
        {(period.mode === 'month' || period.mode === 'year') && (
          <Field label="سال">{(p) => (
            <Select {...p} value={period.year} onChange={(e) => applyPeriod({ ...period, year: Number(e.target.value) })}>
              {years.map((y) => <option key={y} value={y}>{faDigits(y)}</option>)}
            </Select>
          )}</Field>
        )}
        {period.mode === 'month' && (
          <Field label="ماه">{(p) => (
            <Select {...p} value={period.month} onChange={(e) => applyPeriod({ ...period, month: Number(e.target.value) })}>
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthName(cal, i + 1)}</option>)}
            </Select>
          )}</Field>
        )}
        {period.mode === 'custom' && (
          <>
            <DatePicker label="از تاریخ" value={period.start as ISODate} calendar={cal} onChange={(d) => applyPeriod({ ...period, start: d })} />
            <DatePicker label="تا تاریخ" value={period.end as ISODate} calendar={cal} onChange={(d) => applyPeriod({ ...period, end: d })} />
            {customInvalid && <p role="alert" className="text-xs text-expense sm:col-span-2">تاریخ شروع بعد از تاریخ پایان است</p>}
          </>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card p-10 text-center">
          <p className="text-muted">نتیجه‌ای پیدا نشد</p>
          <Button variant="outline" onClick={resetHistoryFilter}>پاک‌کردن فیلترها</Button>
        </div>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {page.items.map((t) => {
              const cat = cats.get(t.categoryId);
              const foreign = describeAmount(t);
              return (
                <li key={t.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 p-4 md:grid-cols-[7rem_1fr_10rem_1fr_auto] md:gap-y-0">
                  <span className="text-sm text-muted">
                    {formatDate(t.date, cal as Calendar)}
                    {t.date > today && <span className="ms-2 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-xs text-amber-700 dark:text-amber-400">آینده</span>}
                  </span>
                  <span className="col-span-2 font-medium md:col-span-1 md:col-start-2">
                    {t.reason}
                    {t.note && <span className="block text-xs font-normal text-muted">{t.note}</span>}
                  </span>
                  <span className="flex items-center gap-2 text-sm md:col-start-3">
                    <span aria-hidden className="size-2.5 rounded-full" style={{ background: cat?.color ?? '#888' }} />
                    {catName(t.categoryId)}
                    <span className="text-xs text-muted">{t.type === 'income' ? 'درآمد' : 'هزینه'}</span>
                  </span>
                  <span className="text-end md:col-start-4">
                    <Money rial={t.type === 'expense' ? -t.baseAmount : t.baseAmount} unit={unit} sign tone={t.type} className="font-semibold" />
                    {foreign && <span className="ms-2 text-xs text-muted">{foreign}</span>}
                  </span>
                  <span className="col-span-2 flex justify-end gap-1 md:col-span-1 md:col-start-5">
                    <Button variant="ghost" size="icon" aria-label={`ویرایش ${t.reason}`} onClick={() => useUiStore.getState().openEditTransaction(t)}><Pencil /></Button>
                    <Button variant="ghost" size="icon" aria-label={`حذف ${t.reason}`} onClick={() => setPending(t)}><Trash2 /></Button>
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center justify-between gap-3">
            <Button variant="outline" size="sm" aria-label="صفحه قبل" disabled={page.page <= 1} onClick={() => setHistoryPage(page.page - 1)}>قبلی</Button>
            <span className="text-sm text-muted">صفحه {faDigits(page.page)} از {faDigits(page.pages)}</span>
            <Button variant="outline" size="sm" aria-label="صفحه بعد" disabled={page.page >= page.pages} onClick={() => setHistoryPage(page.page + 1)}>بعدی</Button>
          </div>

          <div role="status" aria-label="جمع نتایج" className="grid gap-2 rounded-2xl border border-border bg-card p-4 max-lg:rounded-xl max-lg:p-3 text-sm sm:grid-cols-4">
            <span>{faDigits(totals.incomeCount + totals.expenseCount)} تراکنش</span>
            <span>درآمد: <Money rial={totals.income} unit={unit} tone="income" /></span>
            <span>هزینه: <Money rial={totals.expense} unit={unit} tone="expense" /></span>
            <span>خالص: <Money rial={totals.net} unit={unit} sign /></span>
          </div>
        </>
      )}

      <ConfirmDialog
        open={pending !== null}
        title="حذف تراکنش"
        danger
        confirmLabel="حذف کن"
        message={pending && (
          <div>
            <p>این تراکنش حذف شود؟</p>
            <p className="mt-2 text-muted">{pending.reason} — <Money rial={pending.baseAmount} unit={unit} /> — {formatDate(pending.date, cal)}</p>
          </div>
        )}
        onConfirm={() => void confirmDelete()}
        onClose={() => setPending(null)}
      />
    </section>
  );
}
