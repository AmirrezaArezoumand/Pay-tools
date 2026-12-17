import { computeReminder, type ReminderInput } from './reminder';

const DAY = 86_400_000;
const NOW = new Date('2026-12-20T12:00:00.000Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const base: ReminderInput = { lastBackupAt: ago(10 * DAY), firstTxAt: ago(30 * DAY), latestChangeAt: ago(1 * DAY), now: NOW, snoozeUntil: null };
const show = (over: Partial<ReminderInput>) => computeReminder({ ...base, ...over });

describe('computeReminder', () => {
  it('shows when the last backup is older than 7 days and something changed after it', () => {
    expect(show({})).toBe(true);
  });
  it('is quiet at exactly 7 days and shows just after', () => {
    expect(show({ lastBackupAt: ago(7 * DAY), latestChangeAt: ago(1) })).toBe(false);
    expect(show({ lastBackupAt: ago(7 * DAY + 1000), latestChangeAt: ago(1) })).toBe(true);
  });
  it('is quiet when nothing changed after the last backup', () => {
    expect(show({ latestChangeAt: ago(11 * DAY) })).toBe(false);
    expect(show({ latestChangeAt: base.lastBackupAt })).toBe(false);
  });
  it('never backed up: shows once the oldest data is more than 7 days old, not before', () => {
    expect(show({ lastBackupAt: null, firstTxAt: ago(8 * DAY) })).toBe(true);
    expect(show({ lastBackupAt: null, firstTxAt: ago(7 * DAY) })).toBe(false);
    expect(show({ lastBackupAt: null, firstTxAt: ago(2 * DAY) })).toBe(false);
  });
  it('no transactions at all → nothing worth backing up', () => {
    expect(show({ lastBackupAt: null, firstTxAt: null, latestChangeAt: null })).toBe(false);
    expect(show({ firstTxAt: null })).toBe(false);
  });
  it('a device clock set behind the last backup (future backup time) does not nag', () => {
    expect(show({ lastBackupAt: new Date(NOW.getTime() + 3 * DAY).toISOString() })).toBe(false);
  });
  it('“later” hides it until the snooze ends', () => {
    expect(show({ snoozeUntil: new Date(NOW.getTime() + DAY).toISOString() })).toBe(false);
    expect(show({ snoozeUntil: new Date(NOW.getTime() - 1).toISOString() })).toBe(true);
  });
  it('tolerates garbage timestamps without throwing', () => {
    expect(() => show({ lastBackupAt: 'nope', snoozeUntil: 'x' })).not.toThrow();
  });
});
