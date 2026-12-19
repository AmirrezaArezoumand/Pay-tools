import { useEffect, useState, type FormEvent } from 'react';
import { Money } from '@/components/common/Money';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { useDb } from '@/data/hooks/db-context';
import { useSettings, useTransactions } from '@/data/hooks/queries';
import { toDataError } from '@/data/errors';
import { setSetting } from '@/data/repos/settings.repo';
import { balance } from '@/domain/aggregate';
import { parseAmountInput } from '@/domain/money';
import { MoneyOverflowError } from '@/domain/types';
import { amountToText, formatAmountText } from '@/lib/amount-format';
import { useToday } from '@/lib/today';

/** The opening balance is typed in the display unit: toman has one hidden decimal (rial), rial has none. */
export function InitialBalanceField() {
  const db = useDb();
  const settings = useSettings();
  const txs = useTransactions();
  const today = useToday();
  const toast = useToast();
  const unit = settings?.displayUnit ?? 'toman';
  const decimals = unit === 'toman' ? 1 : 0;
  const stored = settings?.initialBalance;

  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState<{ rial: number; from: number; to: number } | null>(null);
  const [saving, setSaving] = useState(false);

  // Follow the stored value (and unit) until the user starts typing something different.
  useEffect(() => {
    if (stored !== undefined) setText(amountToText(stored, decimals));
  }, [stored, decimals]);

  if (!settings || !txs) return null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() === '') return setError('مبلغ را وارد کنید');
    const rial = parseAmountInput(text, decimals);
    if (rial === null) return setError('مبلغ نامعتبر است');
    try {
      const from = balance(txs, settings.initialBalance, today);
      const to = balance(txs, rial, today);
      setError(undefined);
      setPending({ rial, from, to });
    } catch (err) {
      setError(err instanceof MoneyOverflowError ? 'مبلغ بیش از حد بزرگ است' : 'مبلغ نامعتبر است');
    }
  };

  const confirm = async () => {
    if (!pending || saving) return;
    setSaving(true);
    try {
      await setSetting(db, 'initialBalance', pending.rial);
      setPending(null);
      toast.show('موجودی اولیه ذخیره شد');
    } catch (err) {
      toast.show(toDataError(err).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section role="group" aria-label="موجودی اولیه" className="rounded-2xl border border-border bg-card p-5 max-lg:rounded-xl max-lg:p-3.5">
      <h2 className="mb-1 text-base font-bold">موجودی اولیه</h2>
      <p className="mb-3 text-sm text-muted">مبلغی که قبل از اولین تراکنش داشته‌اید. موجودی کل = این مبلغ + همهٔ تراکنش‌های تا امروز.</p>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2" noValidate>
        <div className="w-64 max-w-full">
          <Field label="موجودی اولیه" error={error} hint={unit === 'toman' ? 'به تومان' : 'به ریال'}>
            {(p) => <Input {...p} inputMode="decimal" dir="ltr" className="text-left" value={text} onChange={(e) => { setText(formatAmountText(e.target.value, decimals)); setError(undefined); }} />}
          </Field>
        </div>
        <Button type="submit">ذخیره موجودی اولیه</Button>
      </form>
      <ConfirmDialog
        open={pending !== null} title="تأیید تغییر موجودی اولیه" confirmLabel={saving ? 'در حال ذخیره…' : 'تأیید و ذخیره'}
        onConfirm={() => void confirm()} onClose={() => !saving && setPending(null)}
        message={pending && (
          <p>
            موجودی کل از <Money rial={pending.from} unit={unit} /> به <Money rial={pending.to} unit={unit} /> تغییر می‌کند.
            تراکنش‌های آینده در این مبلغ حساب نشده‌اند.
          </p>
        )}
      />
    </section>
  );
}
