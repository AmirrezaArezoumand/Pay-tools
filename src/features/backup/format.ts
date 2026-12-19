import { faDigits, formatDate, todayISO } from '@/domain/periods';
import type { Calendar } from '@/domain/types';
import type { Snapshot } from '@/domain/types';

export function formatDateTime(iso: string, calendar: Calendar): string {
  const d = new Date(iso);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${formatDate(todayISO(d), calendar)} ${faDigits(time)}`;
}

export function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${faDigits(Math.max(1, Math.round(n / 1024)))} کیلوبایت`;
  return `${faDigits((n / (1024 * 1024)).toFixed(1).replace('.', '٫'))} مگابایت`;
}

export const REASON_LABEL: Record<Snapshot['reason'], string> = {
  daily: 'خودکار روزانه',
  manual: 'دستی',
  'before-restore': 'قبل از بازیابی یا حذف',
};

/** A count with Persian digits and thousands separators (10000 → ۱۰٬۰۰۰). */
export function formatCount(n: number): string {
  return faDigits(String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '٬'));
}
