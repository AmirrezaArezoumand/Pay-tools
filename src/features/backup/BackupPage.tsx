import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { restoreBackup, restoreSnapshot } from '@/data/backup/restore';
import { readBackupData } from '@/data/backup/serialize';
import { summarize, type BackupSummary } from '@/data/backup/validate';
import { toDataError } from '@/data/errors';
import { useDb } from '@/data/hooks/db-context';
import { useSettings } from '@/data/hooks/queries';
import type { BackupFile } from '@/domain/schemas';
import { formatDate } from '@/domain/periods';
import { useLiveQuery } from 'dexie-react-hooks';
import { AutoWriteCard, AutoWriteWarning } from './AutoWriteCard';
import { ExportCard } from './ExportCard';
import { RestoreFlow } from './RestoreFlow';
import { SnapshotList } from './SnapshotList';
import { StorageStatus } from './StorageStatus';
import { WipeCard } from './WipeCard';
import { formatCount, formatDateTime } from './format';

export interface RestoreTarget {
  file: BackupFile;
  summary: BackupSummary;
  source: 'file' | 'snapshot';
  snapshotId?: string;
  label: string;
}

const ROWS: { key: keyof BackupSummary; label: string }[] = [
  { key: 'transactions', label: 'تراکنش' },
  { key: 'categories', label: 'دسته' },
  { key: 'currencies', label: 'ارز' },
  { key: 'budgets', label: 'سقف بودجه' },
];

export function BackupPage() {
  const db = useDb();
  const settings = useSettings();
  const toast = useToast();
  const [target, setTarget] = useState<RestoreTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const running = useRef(false); // a second click before React re-renders must not start a second restore
  const current = useLiveQuery(() => readBackupData(db).then((d) => summarize({ data: d })), [db, target]);
  const cal = settings?.calendar ?? 'jalali';

  useEffect(() => { document.title = 'پشتیبان‌گیری — حسابداری شخصی'; }, []);

  const close = () => { if (!running.current) { setTarget(null); setError(undefined); } };
  const confirm = async () => {
    if (!target || running.current) return;
    running.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const now = new Date();
      if (target.source === 'snapshot') await restoreSnapshot(db, target.snapshotId!, { now });
      else await restoreBackup(db, target.file, { now, source: 'file' });
      setTarget(null);
      toast.show('بازیابی انجام شد');
    } catch (e) {
      setError(toDataError(e).message);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const range = (s?: BackupSummary) => (s?.from && s.to ? `${formatDate(s.from, cal)} تا ${formatDate(s.to, cal)}` : '—');

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold lg:text-2xl">پشتیبان‌گیری و بازیابی</h1>
      <ExportCard />
      <AutoWriteCard />
      <RestoreFlow onPick={setTarget} />
      <SnapshotList onPick={setTarget} />
      <StorageStatus />
      <WipeCard />

      <Dialog open={target !== null} onClose={close} title="پیش‌نمایش بازیابی">
        {target && (
          <>
            <p className="text-sm text-muted">{target.label} · ساختهٔ {formatDateTime(target.file.exportedAt, cal)}</p>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="text-right text-muted"><th className="py-1 font-medium" /><th className="py-1 font-medium">در فایل</th><th className="py-1 font-medium">اکنون</th></tr>
              </thead>
              <tbody>
                {ROWS.map(({ key, label }) => (
                  <tr key={key} className="border-t border-border">
                    <td className="py-1.5">{label}</td>
                    <td data-testid={`preview-file-${key}`} className="py-1.5 font-medium">{formatCount(target.summary[key] as number)}</td>
                    <td data-testid={`preview-current-${key}`} className="py-1.5 text-muted">{current ? formatCount(current[key] as number) : '…'}</td>
                  </tr>
                ))}
                <tr className="border-t border-border">
                  <td className="py-1.5">بازهٔ تراکنش‌ها</td>
                  <td className="py-1.5 font-medium">{range(target.summary)}</td>
                  <td className="py-1.5 text-muted">{range(current)}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-4 rounded-xl bg-expense/10 p-3 text-sm leading-7">
              همهٔ داده‌های فعلی جایگزین می‌شود. قبل از آن یک نسخهٔ ایمنی در همین مرورگر ساخته می‌شود تا بتوانید برگردید.
            </p>
            <AutoWriteWarning />
            {error && <p role="alert" className="mt-3 text-sm text-expense">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" disabled={busy} onClick={close}>انصراف</Button>
              <Button className="bg-expense-solid hover:bg-expense-solid/90" disabled={busy} onClick={() => void confirm()}>جایگزین کردن داده‌ها</Button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  );
}
