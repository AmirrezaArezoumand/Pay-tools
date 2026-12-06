import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { DatePicker } from '@/components/common/DatePicker';
import { useDb } from '@/data/hooks/db-context';
import { useCategories, useCurrencies, useSettings } from '@/data/hooks/queries';
import { requestPersistence } from '@/data/persistence';
import { setLastRate } from '@/data/repos/currencies.repo';
import { createTransaction, listTransactions, updateTransaction, type TransactionDraft } from '@/data/repos/transactions.repo';
import { toDataError } from '@/data/errors';
import { findDuplicates } from '@/domain/duplicates';
import { parseAmountInput } from '@/domain/money';
import { dayRange, todayISO } from '@/domain/periods';
import { BASE_CURRENCY, makeTransactionInputSchema } from '@/domain/schemas';
import type { Calendar, Category, Currency, ISODate, Transaction, TxType } from '@/domain/types';
import { amountToText } from '@/lib/amount-format';
import { cn } from '@/lib/cn';
import { useUiStore } from '@/stores/ui.store';
import { CurrencyFields, inputDecimals } from './CurrencyFields';

type Errors = Partial<Record<'amount' | 'rate' | 'reason' | 'categoryId' | 'note', string>>;
type SaveMode = 'close' | 'next';

const ISSUE_KEY: Record<string, keyof Errors> = {
  amountText: 'amount', rateText: 'rate', reason: 'reason', categoryId: 'categoryId', note: 'note',
};

/** Mounted once in the layout. The form inside exists only while open, so every open starts clean. */
export function TransactionDialog() {
  const { open, editing } = useUiStore((s) => s.txDialog);
  const close = useUiStore((s) => s.closeTransactionDialog);
  const dirty = useRef(false); // set by the form: does it hold input that closing would lose?
  const [asking, setAsking] = useState(false);
  // × / Esc / backdrop go through here; saving and the confirmation call `close` directly.
  const requestClose = () => { if (dirty.current) setAsking(true); else close(); };
  useEffect(() => { if (!open) setAsking(false); }, [open]);
  return (
    <>
      <Dialog open={open} onClose={requestClose} title={editing ? 'ویرایش تراکنش' : 'ثبت تراکنش'}>
        <TransactionForm editing={editing} onClose={close} onDirtyChange={(d) => { dirty.current = d; }} />
      </Dialog>
      <ConfirmDialog
        open={open && asking}
        title="بستن بدون ذخیره؟"
        message={<p>اطلاعاتی که وارد کرده‌اید ذخیره نشده و با بستن فرم از بین می‌رود.</p>}
        confirmLabel="دور بینداز"
        cancelLabel="ادامهٔ ویرایش"
        danger
        onClose={() => setAsking(false)}
        onConfirm={() => { setAsking(false); close(); }}
      />
    </>
  );
}

/** «N» opens quick entry — by physical key, so it works on the Persian layout too. */
export function AppShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyN' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]') !== null)) return;
      if (document.querySelector('dialog[open]') || useUiStore.getState().txDialog.open) return;
      e.preventDefault();
      useUiStore.getState().openAddTransaction();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return null;
}

function TransactionForm({ editing, onClose, onDirtyChange }: { editing: Transaction | null; onClose: () => void; onDirtyChange: (dirty: boolean) => void }) {
  const currencies = useCurrencies();
  const allCategories = useCategories({ includeArchived: true });
  const settings = useSettings();
  if (!currencies || !allCategories || !settings) return <p className="py-8 text-center text-sm text-muted">در حال بارگذاری…</p>;
  // Data is ready here, so the body can initialise every field (including stored amount/rate) without an effect.
  return <FormBody editing={editing} onClose={onClose} onDirtyChange={onDirtyChange} currencies={currencies} allCategories={allCategories} calendar={settings.calendar} />;
}

function FormBody({ editing, onClose, onDirtyChange, currencies, allCategories, calendar }: {
  editing: Transaction | null; onClose: () => void; onDirtyChange: (dirty: boolean) => void; currencies: Currency[]; allCategories: Category[]; calendar: Calendar;
}) {
  const db = useDb();
  const toast = useToast();
  const editCur = editing ? currencies.find((c) => c.code === editing.currency) : undefined;

  const [id, setId] = useState(() => editing?.id ?? crypto.randomUUID());
  const [type, setType] = useState<TxType>(editing?.type ?? 'expense');
  const [currency, setCurrency] = useState(editing?.currency ?? BASE_CURRENCY);
  const [amountText, setAmountText] = useState(() => (editing && editCur ? amountToText(editing.amount, inputDecimals(editCur)) : ''));
  const [rateText, setRateText] = useState(() => (editing?.rate != null ? amountToText(editing.rate, 1) : ''));
  const [reason, setReason] = useState(editing?.reason ?? '');
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? '');
  const [date, setDate] = useState<ISODate>(editing?.date ?? todayISO());
  const [note, setNote] = useState(editing?.note ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dups, setDups] = useState<{ mode: SaveMode; list: Transaction[] } | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const dateValid = useRef(true);
  // Focus the amount field when the form appears and after «ثبت و بعدی» (the clicked button is disabled meanwhile).
  useEffect(() => { formRef.current?.querySelector('input')?.focus(); }, [focusTick]);
  const busy = useRef(false); // synchronous guard: state updates are too late for a fast double click

  const categories = allCategories.filter((c) => c.type === type && (c.archived === 0 || c.id === editing?.categoryId));
  const effectiveCategory = categories.some((c) => c.id === categoryId) ? categoryId : (categories[0]?.id ?? '');
  const cur = currencies.find((c) => c.code === currency);
  const decimalsOf = (code: string) => { const c = currencies.find((x) => x.code === code); return c ? inputDecimals(c) : 1; };

  // Unsaved input = typed text (add), or any field that differs from the stored row (edit).
  // Pre-filled values (date, rate, currency) never count on their own for a new entry.
  const dirty = editing
    ? type !== editing.type || currency !== editing.currency || reason !== editing.reason || date !== editing.date
      || effectiveCategory !== editing.categoryId || note !== (editing.note ?? '')
      || amountText !== (editCur ? amountToText(editing.amount, inputDecimals(editCur)) : '')
      || rateText !== (editing.rate != null ? amountToText(editing.rate, 1) : '')
    : amountText.trim() !== '' || reason.trim() !== '' || note.trim() !== '';
  useEffect(() => { onDirtyChange(dirty); return () => onDirtyChange(false); }, [dirty, onDirtyChange]);

  const clear = (k: keyof Errors) => setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e));
  const changeType = (t: TxType) => { setType(t); setCategoryId(''); };

  async function save(mode: SaveMode, force = false) {
    if (busy.current || !cur) return;
    setFormError(null);
    if (!dateValid.current) return;

    const parsed = makeTransactionInputSchema(decimalsOf).safeParse({
      type, amountText, currency, rateText, reason, categoryId: effectiveCategory, date, note,
    });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = ISSUE_KEY[String(issue.path[0])];
        if (key && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});

    const amount = parseAmountInput(amountText, inputDecimals(cur))!;
    const rate = currency === BASE_CURRENCY ? null : parseAmountInput(rateText, 1)!;
    const draft: TransactionDraft = {
      id, type, amount, currency, rate, reason: reason.trim(), categoryId: effectiveCategory, date,
      ...(note.trim() ? { note: note.trim() } : {}),
    };

    busy.current = true;
    setSaving(true);
    try {
      let patch: Partial<Omit<TransactionDraft, 'id'>> | null = null;
      if (editing) {
        patch = {};
        if (draft.type !== editing.type) patch.type = draft.type;
        if (draft.amount !== editing.amount) patch.amount = draft.amount;
        if (draft.currency !== editing.currency) patch.currency = draft.currency;
        if (draft.rate !== editing.rate) patch.rate = draft.rate;
        if (draft.reason !== editing.reason) patch.reason = draft.reason;
        if (draft.categoryId !== editing.categoryId) patch.categoryId = draft.categoryId;
        if (draft.date !== editing.date) patch.date = draft.date;
        if (draft.note !== editing.note) patch.note = draft.note;
        if (Object.keys(patch).length === 0) { onClose(); return; }
      }
      if (!force) {
        const same = findDuplicates(draft, await listTransactions(db, dayRange(date)));
        if (same.length > 0) { setDups({ mode, list: same }); return; }
      }
      if (editing && patch) await updateTransaction(db, editing.id, patch);
      else await createTransaction(db, draft);
      if (rate !== null) void setLastRate(db, currency, rate).catch(() => undefined); // next entry in this currency pre-fills it
      void requestPersistence().catch(() => undefined); // asks quietly; failure is not the user's problem
      toast.show(editing ? 'ذخیره شد' : 'ثبت شد');
      if (mode === 'close' || editing) { onClose(); return; }
      setAmountText(''); setReason(''); setNote(''); setId(crypto.randomUUID()); // type, category, currency, rate and date stay
      setFocusTick((n) => n + 1);
    } catch (e) {
      setFormError(toDataError(e).userMessage); // the form is left exactly as typed
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const onSubmit = (e: FormEvent) => { e.preventDefault(); void save('close'); };
  const future = date > todayISO();

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {formError && <p role="alert" className="rounded-xl border border-expense/40 bg-expense/10 p-3 text-sm text-expense">{formError}</p>}

      <div role="radiogroup" aria-label="نوع تراکنش" className="grid grid-cols-2 gap-2">
        {(['expense', 'income'] as const).map((t) => (
          <button
            key={t} type="button" role="radio" aria-checked={type === t} onClick={() => changeType(t)}
            className={cn('h-10 rounded-xl border text-sm font-medium', type === t
              ? (t === 'income' ? 'border-income bg-income/10 text-income' : 'border-expense bg-expense/10 text-expense')
              : 'border-border text-muted')}
          >
            {t === 'income' ? 'درآمد' : 'هزینه'}
          </button>
        ))}
      </div>

      <CurrencyFields
        currencies={currencies} currency={currency} onCurrency={setCurrency}
        amountText={amountText} onAmount={(t) => { setAmountText(t); clear('amount'); }} rateText={rateText} onRate={(t) => { setRateText(t); clear('rate'); }}
        errors={{ amount: errors.amount, rate: errors.rate }}
      />

      <Field label="دلیل" error={errors.reason}>
        {(p) => <Input {...p} value={reason} maxLength={200} onChange={(e) => { setReason(e.target.value); clear('reason'); }} />}
      </Field>

      <Field label="دسته" error={errors.categoryId}>
        {(p) => (
          <Select {...p} value={effectiveCategory} onChange={(e) => setCategoryId(e.target.value)}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        )}
      </Field>

      <div>
        <DatePicker
          label="تاریخ" value={date} calendar={calendar}
          onChange={setDate} onValidityChange={(ok) => { dateValid.current = ok; }}
        />
        {future && <p className="mt-1.5 rounded-lg bg-amber-500/10 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-400">این تراکنش برای تاریخ آینده ثبت می‌شود</p>}
      </div>

      <Field label="یادداشت (اختیاری)" error={errors.note}>
        {(p) => <Textarea {...p} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />}
      </Field>

      <div className="flex flex-wrap justify-end gap-2">
        {editing ? (
          <Button type="submit" disabled={saving}>ذخیره تغییرات</Button>
        ) : (
          <>
            <Button type="button" variant="outline" disabled={saving} onClick={() => void save('next')}>ثبت و بعدی</Button>
            <Button type="submit" disabled={saving}>ثبت و بستن</Button>
          </>
        )}
      </div>

      <ConfirmDialog
        open={dups !== null}
        title="تراکنش مشابه"
        message={<p>تراکنش مشابهی با همین نوع، مبلغ، تاریخ و دلیل قبلاً ثبت شده است ({dups?.list.length} مورد). باز هم ثبت شود؟</p>}
        confirmLabel="ثبت کن"
        onClose={() => setDups(null)}
        onConfirm={() => { const m = dups?.mode ?? 'close'; setDups(null); void save(m, true); }}
      />
    </form>
  );
}
