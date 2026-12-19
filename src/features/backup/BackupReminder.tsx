import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { computeReminder } from '@/data/backup/reminder';
import { useDb } from '@/data/hooks/db-context';
import { getSettings } from '@/data/repos/settings.repo';
import { nowISO } from '@/data/clock';

const SNOOZE_KEY = 'paytools-backup-snooze';
const readSnooze = (): string | null => { try { return localStorage.getItem(SNOOZE_KEY); } catch { return null; } };

/** Dashboard nudge: no backup for over a week while the data kept changing. "Later" hides it for 24 hours. */
export function BackupReminder() {
  const db = useDb();
  const [snooze, setSnooze] = useState<string | null>(readSnooze);
  const input = useLiveQuery(async () => {
    const [txs, budgets, cats, settings] = await Promise.all([db.transactions.toArray(), db.budgets.toArray(), db.categories.toArray(), getSettings(db)]);
    const max = (rows: { updatedAt: string }[]) => rows.reduce<string | null>((m, r) => (m === null || r.updatedAt > m ? r.updatedAt : m), null);
    const changes = [max(txs), max(budgets), max(cats)].filter((x): x is string => x !== null).sort();
    return {
      lastBackupAt: settings.lastBackupAt,
      firstTxAt: txs.reduce<string | null>((m, r) => (m === null || r.createdAt < m ? r.createdAt : m), null),
      latestChangeAt: changes[changes.length - 1] ?? null,
    };
  }, [db]);

  if (!input || !computeReminder({ ...input, now: new Date(nowISO()), snoozeUntil: snooze })) return null;

  const later = () => {
    const until = new Date(Date.now() + 24 * 3_600_000).toISOString();
    try { localStorage.setItem(SNOOZE_KEY, until); } catch { /* the banner just returns next visit */ }
    setSnooze(until);
  };

  return (
    <section aria-label="یادآوری پشتیبان" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 max-lg:rounded-xl max-lg:p-3">
      <p className="text-sm leading-7">
        {input.lastBackupAt ? 'بیش از یک هفته از آخرین پشتیبان گذشته و از آن زمان تغییراتی ثبت کرده‌اید.' : 'هنوز از داده‌های خود پشتیبان نگرفته‌اید.'}
        {' '}فقط فایل پشتیبان در برابر پاک شدن داده‌های مرورگر محافظت می‌کند.
      </p>
      <div className="flex gap-2">
        <Button asChild><Link to="/backup">پشتیبان بگیر</Link></Button>
        <Button variant="outline" onClick={later}>بعداً</Button>
      </div>
    </section>
  );
}
