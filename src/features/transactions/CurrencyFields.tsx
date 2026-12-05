import { AmountInput } from './AmountInput';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/input';
import { formatMoney, parseAmountInput, toBase } from '@/domain/money';
import { BASE_CURRENCY } from '@/domain/schemas';
import { MoneyOverflowError, type Currency } from '@/domain/types';
import { formatAmountText } from '@/lib/amount-format';

/** Decimal places typed for a currency: toman is typed with 1 decimal (= rial), others use their own. */
export const inputDecimals = (c: Pick<Currency, 'code' | 'decimals'>): number => (c.code === BASE_CURRENCY ? 1 : c.decimals);

interface Props {
  currencies: readonly Currency[];
  currency: string;
  onCurrency: (code: string) => void;
  amountText: string;
  onAmount: (text: string) => void;
  rateText: string;
  onRate: (text: string) => void;
  errors: { amount?: string; rate?: string };
}

export function CurrencyFields({ currencies, currency, onCurrency, amountText, onAmount, rateText, onRate, errors }: Props) {
  const cur = currencies.find((c) => c.code === currency);
  const foreign = cur !== undefined && cur.code !== BASE_CURRENCY;

  // Same numbers, same toBase as the repository will use → the preview is exactly what gets stored.
  let preview: string | null = null;
  if (foreign) {
    const amount = parseAmountInput(amountText, cur.decimals);
    const rate = parseAmountInput(rateText, 1);
    if (amount && rate) {
      try { preview = `≈ ${formatMoney(toBase(amount, cur.decimals, rate), 'toman')} تومان`; } catch (e) { if (!(e instanceof MoneyOverflowError)) throw e; }
    }
  }

  const changeCurrency = (code: string) => {
    onCurrency(code);
    const next = currencies.find((c) => c.code === code);
    // A rate belongs to one currency: never carry it over. Use the new currency's last rate, else make the user type it.
    onRate(next && next.code !== BASE_CURRENCY && next.lastRate ? formatMoney(next.lastRate, 'toman') : '');
    onAmount(formatAmountText(amountText, next ? inputDecimals(next) : 1));
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <AmountInput
        label="مبلغ"
        value={amountText}
        onChange={onAmount}
        decimals={cur ? inputDecimals(cur) : 1}
        suffix={foreign ? cur.symbol : 'تومان'}
        error={errors.amount}
      />
      <Field label="ارز">
        {(p) => (
          <Select {...p} value={currency} onChange={(e) => changeCurrency(e.target.value)}>
            {currencies.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </Select>
        )}
      </Field>
      {foreign && (
        <div className="sm:col-span-2">
          <AmountInput
            label={`نرخ هر ۱ ${cur.name} به تومان`}
            value={rateText}
            onChange={onRate}
            decimals={1}
            suffix="تومان"
            error={errors.rate}
            hint={preview ?? undefined}
          />
        </div>
      )}
    </div>
  );
}
