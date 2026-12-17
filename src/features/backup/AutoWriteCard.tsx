import { Button } from '@/components/ui/button';
import { Section } from '@/features/settings/SettingsPage';
import { formatDateTime } from './format';
import { useAutoWrite } from './AutoWriteProvider';
import { useSettings } from '@/data/hooks/queries';

export function AutoWriteCard() {
  const { state, writer } = useAutoWrite();
  const settings = useSettings();
  if (!writer) return null;
  const cal = settings?.calendar ?? 'jalali';

  return (
    <Section title="پشتیبان خودکار در یک فایل" hint="یک بار فایل مقصد را انتخاب می‌کنید؛ چند ثانیه بعد از هر تغییر، برنامه همان فایل را بازنویسی می‌کند (تا زمانی که این برگه باز است). فایل را در پوشه‌ای بگذارید که روی دستگاه دیگری هم همگام می‌شود تا نسخهٔ بیرونی داشته باشید.">
      {state.status === 'unsupported' && (
        <p className="text-sm text-muted">این مرورگر نوشتن خودکار در فایل را پشتیبانی نمی‌کند (فقط Chrome و Edge). برای مرورگرهای دیگر از «دانلود فایل پشتیبان» و یادآور هفتگی استفاده کنید.</p>
      )}
      {state.status === 'off' && <Button variant="outline" onClick={() => void writer.enable()}>انتخاب فایل برای پشتیبان خودکار</Button>}
      {(state.status === 'on' || state.status === 'error' || state.status === 'needs-permission') && (
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            {state.status === 'on' && <span className="font-medium">پشتیبان خودکار فعال است</span>}
            {state.status === 'needs-permission' && <span className="font-medium">اجازهٔ نوشتن در فایل لازم است</span>}
            {state.status === 'error' && <span className="font-medium">پشتیبان خودکار با مشکل روبه‌رو شد</span>}
            {state.fileName && <span className="text-muted"> · فایل: {state.fileName}</span>}
            {state.lastWriteAt && <span className="text-muted"> · آخرین نوشتن: {formatDateTime(state.lastWriteAt, cal)}</span>}
          </p>
          {state.status === 'error' && state.message && <p role="alert" className="text-sm text-expense">{state.message}</p>}
          <div className="flex gap-2">
            {state.status === 'needs-permission' && <Button onClick={() => void writer.reauthorize()}>اجازهٔ دوباره</Button>}
            <Button variant="outline" onClick={() => void writer.disable()}>خاموش کردن</Button>
          </div>
        </div>
      )}
    </Section>
  );
}

/** Shown where the data is about to be replaced: the auto-write file is the user's only copy outside the browser. */
export function AutoWriteWarning() {
  const { state } = useAutoWrite();
  if (!state.fileName || state.status === 'off' || state.status === 'unsupported') return null;
  return (
    <p className="mt-3 rounded-xl border border-border bg-bg p-3 text-sm leading-7">
      پشتیبان خودکار روشن است؛ فایل «{state.fileName}» چند ثانیه بعد با داده‌های جدید بازنویسی می‌شود. اگر نسخهٔ فعلی آن فایل را می‌خواهید، اول از آن کپی بگیرید یا پشتیبان خودکار را خاموش کنید.
    </p>
  );
}
