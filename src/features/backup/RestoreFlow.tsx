import { Upload } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { MAX_BACKUP_BYTES, TOO_LARGE_MESSAGE, parseBackup } from '@/data/backup/validate';
import { readFileText } from '@/lib/download';
import { Section } from '@/features/settings/SettingsPage';
import type { RestoreTarget } from './BackupPage';

export function RestoreFlow({ onPick }: { onPick: (t: RestoreTarget) => void }) {
  const [error, setError] = useState<string>();
  const [reading, setReading] = useState(false);

  const change = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = ''; // the same file can be chosen again
    if (!file) return;
    setError(undefined);
    if (file.size > MAX_BACKUP_BYTES) return setError(TOO_LARGE_MESSAGE);
    setReading(true);
    try {
      const parsed = await parseBackup(await readFileText(file));
      if (!parsed.ok) return setError(parsed.message);
      onPick({ file: parsed.file, summary: parsed.summary, source: 'file', label: file.name });
    } catch {
      setError('خواندن فایل ممکن نشد.');
    } finally {
      setReading(false);
    }
  };

  return (
    <Section title="بازیابی از فایل" hint="با بازیابی، همهٔ داده‌های فعلی با محتوای فایل جایگزین می‌شود (ادغام نمی‌شود). قبل از جایگزینی پیش‌نمایش می‌بینید و باید تأیید کنید.">
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-bg">
        <Upload className="size-4" aria-hidden />
        <span>{reading ? 'در حال خواندن…' : 'انتخاب فایل پشتیبان'}</span>
        <input type="file" accept=".json,application/json" aria-label="انتخاب فایل پشتیبان" className="sr-only" disabled={reading} onChange={(e) => void change(e)} />
      </label>
      {error && <p role="alert" className="mt-3 rounded-xl border border-expense/40 bg-expense/10 p-3 text-sm text-expense">{error} هیچ دادهٔ برنامه تغییر نکرد.</p>}
    </Section>
  );
}
