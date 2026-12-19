import { useEffect, type ReactNode } from 'react';
import { RadioGroup } from '@/components/ui/radio-group';
import { useToast } from '@/components/ui/toast';
import { useDb } from '@/data/hooks/db-context';
import { useSettings } from '@/data/hooks/queries';
import { toDataError } from '@/data/errors';
import { setSetting } from '@/data/repos/settings.repo';
import type { Calendar, DisplayUnit, Settings } from '@/domain/types';
import { CategoryManager } from './CategoryManager';
import { CurrencyManager } from './CurrencyManager';
import { InitialBalanceField } from './InitialBalanceField';
import { useUiStore, type Theme } from '@/stores/ui.store';

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 max-lg:rounded-xl max-lg:p-3.5">
      <h2 className="mb-1 text-base font-bold">{title}</h2>
      {hint && <p className="mb-3 text-sm text-muted">{hint}</p>}
      {children}
    </section>
  );
}

export function SettingsPage() {
  const db = useDb();
  const settings = useSettings();
  const toast = useToast();
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);

  useEffect(() => { document.title = 'تنظیمات — حسابداری شخصی'; }, []);

  if (!settings) return <p className="py-10 text-center text-muted">در حال بارگذاری…</p>;

  const save = async <K extends keyof Settings>(key: K, value: Settings[K]) => {
    try { await setSetting(db, key, value); } catch (e) { toast.show(toDataError(e).message); }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold lg:text-2xl">تنظیمات</h1>
      <Section title="ظاهر">
        <RadioGroup<Theme> label="ظاهر برنامه" value={theme} onChange={setTheme}
          options={[{ value: 'system', label: 'مطابق سیستم' }, { value: 'light', label: 'روشن' }, { value: 'dark', label: 'تاریک' }]} />
      </Section>
      <Section title="تقویم" hint="فقط نحوهٔ نمایش و مرز ماه‌ها عوض می‌شود؛ تاریخ تراکنش‌ها و جمع‌ها دست نمی‌خورد. ماه و سالِ گزارش بر اساس تقویم جدید خوانده می‌شود، پس گزارش بازِ شما ممکن است بازهٔ دیگری را نشان دهد.">
        <RadioGroup<Calendar> label="تقویم" value={settings.calendar} onChange={(v) => void save('calendar', v)}
          options={[{ value: 'jalali', label: 'شمسی' }, { value: 'gregorian', label: 'میلادی' }]} />
      </Section>
      <Section title="واحد پول" hint="فقط نمایش را عوض می‌کند؛ مبالغ همیشه به ریال ذخیره می‌شوند.">
        <RadioGroup<DisplayUnit> label="واحد نمایش مبلغ" value={settings.displayUnit} onChange={(v) => void save('displayUnit', v)}
          options={[{ value: 'toman', label: 'تومان' }, { value: 'rial', label: 'ریال' }]} />
      </Section>
      <InitialBalanceField />
      <CurrencyManager />
      <CategoryManager />
    </div>
  );
}
