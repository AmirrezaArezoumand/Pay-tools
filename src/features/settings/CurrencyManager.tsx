import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Select } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { useDb } from '@/data/hooks/db-context';
import { useCurrencies } from '@/data/hooks/queries';
import { toDataError } from '@/data/errors';
import { removeCurrency, upsertCurrency } from '@/data/repos/currencies.repo';
import { BASE_CURRENCY, currencySchema } from '@/domain/schemas';
import type { Currency } from '@/domain/types';
import { faDigits } from '@/domain/periods';

const CODE_MSG = 'کد ارز باید سه حرف بزرگ لاتین باشد';

function CurrencyForm({ editing, existing, onClose }: { editing: Currency | null; existing: Currency[]; onClose: () => void }) {
  const db = useDb();
  const [code, setCode] = useState(editing?.code ?? '');
  const [name, setName] = useState(editing?.name ?? '');
  const [symbol, setSymbol] = useState(editing?.symbol ?? '');
  const [decimals, setDecimals] = useState(String(editing?.decimals ?? 2));
  const [errors, setErrors] = useState<{ code?: string; name?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const candidate = { code: code.trim(), name, symbol: symbol.trim(), decimals: Number(decimals), lastRate: editing?.lastRate ?? null };
    const parsed = currencySchema.safeParse(candidate);
    if (!parsed.success) {
      const paths = parsed.error.issues.map((i) => i.path[0]);
      return setErrors({ ...(paths.includes('code') ? { code: CODE_MSG } : {}), ...(paths.includes('name') ? { name: 'نام ارز را وارد کنید (حداکثر ۴۰ حرف)' } : {}), ...(paths.every((p) => p !== 'code' && p !== 'name') ? { form: 'اطلاعات ارز نامعتبر است' } : {}) });
    }
    if (!editing && existing.some((c) => c.code === parsed.data.code)) return setErrors({ code: 'ارزی با این کد وجود دارد' });
    setSaving(true);
    try {
      await upsertCurrency(db, parsed.data);
      onClose();
    } catch (err) {
      setErrors({ form: toDataError(err).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3" noValidate>
      <Field label="کد ارز" error={errors.code} hint="سه حرف بزرگ لاتین، مثل GBP">
        {(p) => <Input {...p} dir="ltr" className="text-left" maxLength={3} value={code} disabled={editing !== null} onChange={(e) => { setCode(e.target.value.toUpperCase()); setErrors({}); }} />}
      </Field>
      <Field label="نام" error={errors.name}>{(p) => <Input {...p} value={name} onChange={(e) => { setName(e.target.value); setErrors({}); }} />}</Field>
      <Field label="نماد">{(p) => <Input {...p} dir="ltr" className="text-left" maxLength={8} value={symbol} onChange={(e) => setSymbol(e.target.value)} />}</Field>
      <Field label="تعداد رقم اعشار" hint="بعد از ثبت تراکنش با این ارز قابل تغییر نیست">
        {(p) => <Select {...p} value={decimals} onChange={(e) => setDecimals(e.target.value)}>{[0, 1, 2, 3, 4].map((d) => <option key={d} value={d}>{faDigits(d)}</option>)}</Select>}
      </Field>
      {errors.form && <p role="alert" className="text-sm text-expense">{errors.form}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>انصراف</Button>
        <Button type="submit" disabled={saving}>ذخیره</Button>
      </div>
    </form>
  );
}

export function CurrencyManager() {
  const db = useDb();
  const currencies = useCurrencies();
  const toast = useToast();
  const [form, setForm] = useState<{ editing: Currency | null } | null>(null);
  const [removing, setRemoving] = useState<Currency | null>(null);

  if (!currencies) return null;
  const sorted = [...currencies].sort((a, b) => (a.code === BASE_CURRENCY ? -1 : b.code === BASE_CURRENCY ? 1 : a.code.localeCompare(b.code)));

  const remove = async () => {
    const c = removing;
    setRemoving(null);
    if (!c) return;
    try { await removeCurrency(db, c.code); toast.show(`ارز ${c.code} حذف شد`); } catch (err) { toast.show(toDataError(err).message); }
  };

  return (
    <section role="group" aria-label="ارزها" className="rounded-2xl border border-border bg-card p-5 max-lg:rounded-xl max-lg:p-3.5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-base font-bold">ارزها</h2>
        <Button size="sm" variant="outline" onClick={() => setForm({ editing: null })}><Plus />افزودن ارز</Button>
      </div>
      <ul className="divide-y divide-border">
        {sorted.map((c) => (
          <li key={c.code} className="flex items-center gap-3 py-2 text-sm">
            <span dir="ltr" className="w-12 font-medium">{c.code}</span>
            <span className="flex-1">{c.name}{c.symbol ? ` (${c.symbol})` : ''}</span>
            <span className="text-muted">{c.code === BASE_CURRENCY ? 'ارز پایه' : `${faDigits(c.decimals)} رقم اعشار`}</span>
            {c.code !== BASE_CURRENCY && (
              <>
                <Button size="icon" variant="ghost" aria-label={`ویرایش ${c.code}`} onClick={() => setForm({ editing: c })}><Pencil /></Button>
                <Button size="icon" variant="ghost" aria-label={`حذف ${c.code}`} onClick={() => setRemoving(c)}><Trash2 /></Button>
              </>
            )}
          </li>
        ))}
      </ul>
      <Dialog open={form !== null} onClose={() => setForm(null)} title={form?.editing ? `ویرایش ${form.editing.code}` : 'افزودن ارز'}>
        {form && <CurrencyForm editing={form.editing} existing={currencies} onClose={() => setForm(null)} />}
      </Dialog>
      <ConfirmDialog open={removing !== null} title="حذف ارز" danger confirmLabel="حذف" onConfirm={() => void remove()} onClose={() => setRemoving(null)}
        message={<p>ارز {removing?.code} حذف شود؟ ارزی که تراکنش دارد حذف نمی‌شود.</p>} />
    </section>
  );
}
