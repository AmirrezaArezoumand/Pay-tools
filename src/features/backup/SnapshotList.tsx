import { Camera, Download, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { createSnapshot, deleteSnapshot, getSnapshot, type SnapshotInfo } from '@/data/backup/restore';
import { parseBackup } from '@/data/backup/validate';
import { toDataError } from '@/data/errors';
import { useDb } from '@/data/hooks/db-context';
import { useSettings, useSnapshots } from '@/data/hooks/queries';
import { downloadText } from '@/lib/download';
import { Section } from '@/features/settings/SettingsPage';
import type { RestoreTarget } from './BackupPage';
import { REASON_LABEL, formatBytes, formatDateTime } from './format';

export function SnapshotList({ onPick }: { onPick: (t: RestoreTarget) => void }) {
  const db = useDb();
  const snaps = useSnapshots();
  const settings = useSettings();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<SnapshotInfo | null>(null);
  const cal = settings?.calendar ?? 'jalali';
  const label = (s: SnapshotInfo) => formatDateTime(s.createdAt, cal);

  const guard = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch (e) { toast.show(toDataError(e).message); } finally { setBusy(false); }
  };

  const restore = (s: SnapshotInfo) => guard(async () => {
    const snap = await getSnapshot(db, s.id);
    const parsed = snap ? await parseBackup(snap.payload) : null;
    if (!parsed?.ok) return void toast.show(parsed ? parsed.message : 'این نسخه پیدا نشد.');
    onPick({ file: parsed.file, summary: parsed.summary, source: 'snapshot', snapshotId: s.id, label: `نسخهٔ ${label(s)}` });
  });

  const download = (s: SnapshotInfo) => guard(async () => {
    const snap = await getSnapshot(db, s.id);
    if (snap) downloadText(`paytools-snapshot-${s.createdAt.slice(0, 10)}.json`, snap.payload);
  });

  return (
    <Section title="نسخه‌های ایمنی در این مرورگر" hint="برنامه تا ۱۰ نسخه نگه می‌دارد: روزانه (خودکار)، دستی، و پیش از هر بازیابی یا حذف. این نسخه‌ها هم داخل همین مرورگرند و با پاک شدن داده‌های مرورگر از بین می‌روند؛ برای محافظت واقعی فایل پشتیبان بگیرید.">
      <Button variant="outline" disabled={busy} onClick={() => void guard(async () => { await createSnapshot(db, 'manual', new Date()); toast.show('نسخهٔ ایمنی ساخته شد.'); })}>
        <Camera /> ساخت نسخهٔ ایمنی
      </Button>
      {snaps && snaps.length === 0 && <p className="mt-3 text-sm text-muted">هنوز نسخه‌ای ساخته نشده است.</p>}
      {snaps && snaps.length > 0 && (
        <ul className="mt-3 divide-y divide-border">
          {snaps.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="text-sm">
                <span className="font-medium">{label(s)}</span>
                <span className="mx-2 text-muted">·</span>
                <span className="text-muted">{REASON_LABEL[s.reason]} · {formatBytes(s.bytes)}</span>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="outline" disabled={busy} aria-label={`بازیابی نسخهٔ ${label(s)}`} onClick={() => void restore(s)}><RotateCcw /> بازیابی</Button>
                <Button size="sm" variant="ghost" disabled={busy} aria-label={`دانلود نسخهٔ ${label(s)}`} onClick={() => void download(s)}><Download /></Button>
                <Button size="sm" variant="ghost" disabled={busy} aria-label={`حذف نسخهٔ ${label(s)}`} onClick={() => setToDelete(s)}><Trash2 /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={toDelete !== null}
        title="حذف نسخهٔ ایمنی"
        message={toDelete ? `نسخهٔ ${label(toDelete)} برای همیشه حذف شود؟ این کار به داده‌های اصلی شما دست نمی‌زند.` : ''}
        confirmLabel="حذف"
        danger
        onClose={() => setToDelete(null)}
        onConfirm={() => { const s = toDelete; setToDelete(null); if (s) void guard(() => deleteSnapshot(db, s.id)); }}
      />
    </Section>
  );
}
