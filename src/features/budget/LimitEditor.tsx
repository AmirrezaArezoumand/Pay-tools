import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { toDataError } from '@/data/errors';
import { parseAmountInput } from '@/domain/money';
import type { DisplayUnit } from '@/domain/types';
import { amountToText, formatAmountText } from '@/lib/amount-format';

/** One cap field in the display unit (toman = one hidden decimal of rial). `save(null)` clears the cap. */
export function LimitEditor({ label, limit, unit, save }: {
  label: string; limit: number | null; unit: DisplayUnit; save: (rial: number | null) => Promise<void>;
}) {
  const decimals = unit === 'toman' ? 1 : 0;
  const [text, setText] = useState(limit === null ? '' : amountToText(limit, decimals));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const toast = useToast();

  useEffect(() => { setText(limit === null ? '' : amountToText(limit, decimals)); setError(undefined); }, [limit, decimals]);

  const run = async (value: number | null) => {
    if (busy) return;
    setBusy(true);
    try { await save(value); } catch (e) { toast.show(toDataError(e).message); } finally { setBusy(false); }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() === '') return setError('مبلغ را وارد کنید');
    const rial = parseAmountInput(text, decimals);
    if (rial === null) return setError('مبلغ نامعتبر است');
    if (rial <= 0) return setError('سقف باید بیشتر از صفر باشد');
    setError(undefined);
    void run(rial);
  };

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2" noValidate>
      <div className="w-56 max-w-full">
        <Field label={label} error={error} hint={unit === 'toman' ? 'به تومان' : 'به ریال'}>
          {(p) => <Input {...p} inputMode="decimal" dir="ltr" className="text-left" value={text} onChange={(e) => { setText(formatAmountText(e.target.value, decimals)); setError(undefined); }} />}
        </Field>
      </div>
      <Button type="submit" disabled={busy}>ذخیره</Button>
      {limit !== null && <Button variant="outline" disabled={busy} onClick={() => setConfirmClear(true)}>حذف سقف</Button>}
      <ConfirmDialog open={confirmClear} title="حذف سقف" danger confirmLabel="حذف" onClose={() => setConfirmClear(false)}
        onConfirm={() => { setConfirmClear(false); void run(null); }}
        message={<p>سقف «{label}» حذف شود؟ هزینه‌ها دست نمی‌خورند؛ فقط سنجش با سقف متوقف می‌شود.</p>} />
    </form>
  );
}
