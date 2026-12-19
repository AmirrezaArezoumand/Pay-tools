import { ArrowDown, ArrowUp, Archive, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RadioGroup } from '@/components/ui/radio-group';
import { useToast } from '@/components/ui/toast';
import { useDb } from '@/data/hooks/db-context';
import { useCategories } from '@/data/hooks/queries';
import { toDataError } from '@/data/errors';
import { categoryInUse, createCategory, moveCategory, removeCategory, unarchiveCategory, updateCategory } from '@/data/repos/categories.repo';
import { faDigits } from '@/domain/periods';
import type { Category, TxType } from '@/domain/types';
import { cn } from '@/lib/cn';

/** Twelve fixed colours: enough to tell categories apart in the charts, and no free-form colour input to validate. */
export const PALETTE = ['#f97316', '#0ea5e9', '#8b5cf6', '#eab308', '#ec4899', '#ef4444', '#14b8a6', '#a855f7', '#64748b', '#16a34a', '#2563eb', '#0d9488'] as const;

function CategoryForm({ type, editing, onClose }: { type: TxType; editing: Category | null; onClose: () => void }) {
  const db = useDb();
  const [name, setName] = useState(editing?.name ?? '');
  const [color, setColor] = useState<string>(editing?.color ?? PALETTE[0]);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const colors: string[] = [...PALETTE];
  if (editing && !colors.includes(editing.color.toLowerCase())) colors.push(editing.color.toLowerCase()); // a colour from before keeps its swatch

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (name.trim() === '') return setError('نام دسته را وارد کنید');
    if (name.trim().length > 50) return setError('نام دسته حداکثر ۵۰ حرف باشد');
    setSaving(true);
    try {
      if (editing) await updateCategory(db, editing.id, { name: name.trim(), color });
      else await createCategory(db, { type, name: name.trim(), color, icon: 'ellipsis' });
      onClose();
    } catch (err) {
      setError(toDataError(err).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3" noValidate>
      <Field label="نام دسته" error={error}>{(p) => <Input {...p} value={name} maxLength={60} onChange={(e) => { setName(e.target.value); setError(undefined); }} />}</Field>
      <div role="radiogroup" aria-label="رنگ دسته" className="flex flex-wrap gap-2">
        {colors.map((c, i) => (
          <label key={c} className={cn('flex size-9 cursor-pointer items-center justify-center rounded-full border-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary', color === c ? 'border-text' : 'border-transparent')} style={{ backgroundColor: c }}>
            <input type="radio" name="category-color" className="sr-only" aria-label={`رنگ ${faDigits(i + 1)}`} checked={color === c} onChange={() => setColor(c)} />
          </label>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>انصراف</Button>
        <Button type="submit" disabled={saving}>ذخیره</Button>
      </div>
    </form>
  );
}

export function CategoryManager() {
  const db = useDb();
  const toast = useToast();
  const all = useCategories({ includeArchived: true });
  const [type, setType] = useState<TxType>('expense');
  const [form, setForm] = useState<{ editing: Category | null } | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  // Focus to restore once the list has changed: the control that had it is disabled or gone by then.
  const [refocus, setRefocus] = useState<{ key: string; target: string } | null>(null);
  const orderKey = all ? all.map((c) => `${c.id}:${c.order}:${c.archived}:${c.deleted}`).join('|') : '';
  const [removing, setRemoving] = useState<{ cat: Category; used: boolean } | null>(null);

  useEffect(() => {
    if (!refocus || refocus.key === orderKey) return;
    const root = rootRef.current;
    const first = root?.querySelector<HTMLElement>(`[data-focus="${refocus.target}"]`);
    const el = first && !(first as HTMLButtonElement).disabled ? first : root?.querySelector<HTMLElement>(`[data-focus="${refocus.target.replace(/:(up|down)$/, (_, d: string) => (d === 'up' ? ':down' : ':up'))}"]`);
    (el && !(el as HTMLButtonElement).disabled ? el : root?.querySelector<HTMLElement>('[data-focus="add"]'))?.focus();
    setRefocus(null);
  }, [orderKey, refocus]);

  if (!all) return null;
  const mine = all.filter((c) => c.type === type);
  const active = mine.filter((c) => c.archived === 0);
  const archived = mine.filter((c) => c.archived === 1);

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); if (ok) toast.show(ok); } catch (err) { toast.show(toDataError(err).message); }
  };
  const remove = async () => {
    const c = removing?.cat;
    setRemoving(null);
    if (!c) return;
    setRefocus({ key: orderKey, target: 'add' });
    await run(async () => { const r = await removeCategory(db, c.id); toast.show(r === 'archived' ? `«${c.name}» بایگانی شد` : `«${c.name}» حذف شد`); });
  };
  const dot = (c: Category) => <span aria-hidden className="size-4 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />;

  return (
    <section ref={rootRef} role="group" aria-label="دسته‌ها" className="rounded-2xl border border-border bg-card p-5 max-lg:rounded-xl max-lg:p-3.5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold">دسته‌ها</h2>
        <Button size="sm" variant="outline" data-focus="add" onClick={() => setForm({ editing: null })}><Plus />افزودن دسته</Button>
      </div>
      <RadioGroup<TxType> label="نوع دسته" value={type} onChange={setType} className="mb-3" options={[{ value: 'expense', label: 'هزینه' }, { value: 'income', label: 'درآمد' }]} />
      <ul aria-label="دسته‌ها" className="divide-y divide-border">
        {active.map((c, i) => (
          <li key={c.id} className="flex items-center gap-2 py-2 text-sm">
            {dot(c)}
            <span className="flex-1">{c.name}</span>
            <Button size="icon" variant="ghost" aria-label={`انتقال ${c.name} به بالا`} data-focus={`${c.id}:up`} disabled={i === 0} onClick={() => { setRefocus({ key: orderKey, target: `${c.id}:up` }); void run(() => moveCategory(db, c.id, 'up')); }}><ArrowUp /></Button>
            <Button size="icon" variant="ghost" aria-label={`انتقال ${c.name} به پایین`} data-focus={`${c.id}:down`} disabled={i === active.length - 1} onClick={() => { setRefocus({ key: orderKey, target: `${c.id}:down` }); void run(() => moveCategory(db, c.id, 'down')); }}><ArrowDown /></Button>
            <Button size="icon" variant="ghost" aria-label={`ویرایش ${c.name}`} onClick={() => setForm({ editing: c })}><Pencil /></Button>
            <Button size="icon" variant="ghost" aria-label={`حذف ${c.name}`} onClick={() => void run(async () => setRemoving({ cat: c, used: await categoryInUse(db, c.id) }))}><Trash2 /></Button>
          </li>
        ))}
      </ul>
      {archived.length > 0 && (
        <>
          <h3 className="mb-1 mt-4 flex items-center gap-1 text-sm font-medium text-muted"><Archive className="size-4" />بایگانی‌شده</h3>
          <ul aria-label="دسته‌های بایگانی‌شده" className="divide-y divide-border">
            {archived.map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-2 text-sm text-muted">
                {dot(c)}
                <span className="flex-1">{c.name}</span>
                <Button size="sm" variant="ghost" aria-label={`بازگردانی ${c.name}`} onClick={() => void run(() => unarchiveCategory(db, c.id), `«${c.name}» بازگردانده شد`)}><RotateCcw />بازگردانی</Button>
              </li>
            ))}
          </ul>
        </>
      )}
      <Dialog open={form !== null} onClose={() => setForm(null)} title={form?.editing ? `ویرایش «${form.editing.name}»` : `افزودن دستهٔ ${type === 'expense' ? 'هزینه' : 'درآمد'}`}>
        {form && <CategoryForm type={type} editing={form.editing} onClose={() => setForm(null)} />}
      </Dialog>
      <ConfirmDialog open={removing !== null} title={removing?.used ? 'بایگانی دسته' : 'حذف دسته'} danger={!removing?.used} confirmLabel={removing?.used ? 'بایگانی' : 'حذف'}
        onConfirm={() => void remove()} onClose={() => setRemoving(null)}
        message={removing?.used
          ? <p>برای «{removing.cat.name}» تراکنش ثبت شده است؛ پس بایگانی می‌شود: در فرم ثبت دیده نمی‌شود ولی تاریخچه و گزارش‌ها نامش را نگه می‌دارند و هر زمان می‌توانید بازگردانید.</p>
          : <p>«{removing?.cat.name}» حذف شود؟ این کار برگشت‌پذیر نیست.</p>} />
    </section>
  );
}
