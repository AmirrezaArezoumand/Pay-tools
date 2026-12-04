import { useEffect, useState } from 'react';
import { todayISO } from '@/domain/periods';
import type { ISODate } from '@/domain/types';

/** Today's date (local), updated when the clock passes midnight so a tab left open never shows yesterday. */
export function useToday(): ISODate {
  const [today, setToday] = useState<ISODate>(() => todayISO());
  useEffect(() => {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
    const id = setTimeout(() => setToday(todayISO()), next - now.getTime() + 50);
    return () => clearTimeout(id);
  }, [today]);
  return today;
}
