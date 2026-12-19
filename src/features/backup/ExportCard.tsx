import { Download } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { backupFileName, readBackupData, serializeBackup } from '@/data/backup/serialize';
import { toDataError } from '@/data/errors';
import { useDb } from '@/data/hooks/db-context';
import { useSettings } from '@/data/hooks/queries';
import { setSetting } from '@/data/repos/settings.repo';
import { downloadText } from '@/lib/download';
import { Section } from '@/features/settings/SettingsPage';
import { formatDateTime } from './format';
import { APP_VERSION } from '@/lib/app-version';


export function ExportCard() {
  const db = useDb();
  const settings = useSettings();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const run = async () => {
    if (busy || !settings) return;
    setBusy(true);
    try {
      const now = new Date();
      const { text } = await serializeBackup(await readBackupData(db), { now, appVersion: APP_VERSION });
      downloadText(backupFileName(now, settings.calendar), text);
      await setSetting(db, 'lastBackupAt', now.toISOString());
      toast.show('فایل پشتیبان ساخته شد. آن را جای امن نگه دارید.');
    } catch (e) {
      toast.show(toDataError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="پشتیبان‌گیری" hint="یک فایل JSON از همهٔ تراکنش‌ها، دسته‌ها، ارزها، سقف‌ها و تنظیمات روی دستگاه شما ساخته می‌شود. هیچ‌چیز به اینترنت فرستاده نمی‌شود.">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void run()} disabled={busy || !settings}><Download /> دانلود فایل پشتیبان</Button>
        <p className="text-sm text-muted">
          {settings?.lastBackupAt ? `آخرین پشتیبان: ${formatDateTime(settings.lastBackupAt, settings.calendar)}` : 'هنوز پشتیبان نگرفته‌اید'}
        </p>
      </div>
      <p className="mt-3 text-xs leading-6 text-muted">
        فایل پشتیبان رمزنگاری نمی‌شود؛ هر کس آن را داشته باشد همهٔ تراکنش‌های شما را می‌خواند. آن را جای امن نگه دارید.
      </p>
    </Section>
  );
}
