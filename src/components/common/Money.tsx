import { formatMoney } from '@/domain/money';
import type { DisplayUnit } from '@/domain/types';
import { cn } from '@/lib/cn';

const TONE = { income: 'text-income', expense: 'text-expense', neutral: '' } as const;

export function Money({ rial, unit, sign, tone = 'neutral', className }: {
  rial: number; unit: DisplayUnit; sign?: boolean; tone?: keyof typeof TONE; className?: string;
}) {
  return (
    <span dir="ltr" className={cn('tabular-nums', TONE[tone], className)} style={{ unicodeBidi: 'isolate' }}>
      {formatMoney(rial, unit, { sign })}
    </span>
  );
}
