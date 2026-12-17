const WEEK = 7 * 86_400_000;

export interface ReminderInput {
  lastBackupAt: string | null;
  /** Creation time of the oldest transaction (including deleted ones), or null when there are none. */
  firstTxAt: string | null;
  /** Latest `updatedAt` of any transaction, budget or category. */
  latestChangeAt: string | null;
  now: Date;
  snoozeUntil: string | null;
}

const ms = (iso: string | null): number | null => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
};

/** Should the dashboard nag about a backup? Pure, so every boundary is testable with a fixed clock. */
export function computeReminder({ lastBackupAt, firstTxAt, latestChangeAt, now, snoozeUntil }: ReminderInput): boolean {
  const t = now.getTime();
  const snooze = ms(snoozeUntil);
  if (snooze !== null && snooze > t) return false;
  const first = ms(firstTxAt);
  if (first === null) return false;
  const last = ms(lastBackupAt);
  if (last === null) return t - first > WEEK;
  if (last > t) return false; // the clock is behind the last backup: do not guess
  const change = ms(latestChangeAt);
  return t - last > WEEK && change !== null && change > last;
}
