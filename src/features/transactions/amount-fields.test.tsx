import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import type { Currency } from '@/domain/types';
import { AmountInput } from './AmountInput';
import { CurrencyFields } from './CurrencyFields';

const CURRENCIES: Currency[] = [
  { code: 'IRR', name: 'تومان', symbol: 'تومان', decimals: 0, lastRate: null },
  { code: 'USD', name: 'دلار آمریکا', symbol: '$', decimals: 2, lastRate: 950000 },
];

function AmountHarness({ decimals = 1, error }: { decimals?: number; error?: string }) {
  const [v, setV] = useState('');
  return <AmountInput label="مبلغ" value={v} onChange={setV} decimals={decimals} error={error} />;
}

describe('AmountInput', () => {
  const type = (value: string) => fireEvent.change(screen.getByLabelText('مبلغ'), { target: { value } });
  const shown = () => (screen.getByLabelText('مبلغ') as HTMLInputElement).value;

  it('groups digits while typing', () => { render(<AmountHarness />); type('۱۲۵۰۰۰۰'); expect(shown()).toBe('۱٬۲۵۰٬۰۰۰'); });
  it('pasted Arabic digits with separators are normalised', () => { render(<AmountHarness decimals={0} />); type('١,٢٥٠'); expect(shown()).toBe('۱٬۲۵۰'); });
  it('letters are kept so the form can show an error', () => { render(<AmountHarness />); type('۱۲a'); expect(shown()).toBe('۱۲a'); });
  it('shows the error under the field', () => {
    render(<AmountHarness error="مبلغ نامعتبر است" />);
    expect(screen.getByLabelText('مبلغ')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('مبلغ نامعتبر است')).toBeInTheDocument();
  });
  it('shows the unit suffix', () => {
    render(<AmountInput label="مبلغ" value="" onChange={() => {}} decimals={1} suffix="تومان" />);
    expect(screen.getByText('تومان')).toBeInTheDocument();
  });
});

function CurrencyHarness({ initial = 'IRR', rate = '', amount = '', errors = {} }: { initial?: string; rate?: string; amount?: string; errors?: { amount?: string; rate?: string } }) {
  const [c, setC] = useState(initial);
  const [r, setR] = useState(rate);
  const [a, setA] = useState(amount);
  return <CurrencyFields currencies={CURRENCIES} currency={c} onCurrency={setC} amountText={a} onAmount={setA} rateText={r} onRate={setR} errors={errors} />;
}

describe('CurrencyFields', () => {
  it('base currency: no rate field, no preview', () => {
    render(<CurrencyHarness />);
    expect(screen.queryByLabelText(/نرخ/)).not.toBeInTheDocument();
    expect(screen.queryByText(/≈/)).not.toBeInTheDocument();
  });
  it('switching to USD prefills the last rate and shows the converted preview', () => {
    render(<CurrencyHarness amount="۵۰" />);
    fireEvent.change(screen.getByLabelText('ارز'), { target: { value: 'USD' } });
    expect((screen.getByLabelText(/نرخ هر ۱ دلار آمریکا/) as HTMLInputElement).value).toBe('۹۵٬۰۰۰');
    expect(screen.getByText('≈ ۴٬۷۵۰٬۰۰۰ تومان')).toBeInTheDocument();
  });
  it('preview equals toBase of the same numbers (odd rial → one decimal)', () => {
    render(<CurrencyHarness initial="USD" amount="۰٫۰۵" rate="۹۵٬۰۰۱" />);
    expect(screen.getByText('≈ ۴٬۷۵۰٫۱ تومان')).toBeInTheDocument();
  });
  it('preview follows edits to the rate', () => {
    render(<CurrencyHarness initial="USD" amount="۱۰" rate="۱۰۰٬۰۰۰" />);
    expect(screen.getByText('≈ ۱٬۰۰۰٬۰۰۰ تومان')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/نرخ هر/), { target: { value: '۲۰۰۰۰۰' } });
    expect(screen.getByText('≈ ۲٬۰۰۰٬۰۰۰ تومان')).toBeInTheDocument();
  });
  it('empty or invalid rate → no preview, error shown', () => {
    render(<CurrencyHarness initial="USD" amount="۵۰" errors={{ rate: 'نرخ تبدیل را وارد کنید' }} />);
    expect(screen.queryByText(/≈/)).not.toBeInTheDocument();
    expect(screen.getByText('نرخ تبدیل را وارد کنید')).toBeInTheDocument();
  });
  it('USD takes 2 decimals, IRR takes 1', () => {
    render(<CurrencyHarness initial="USD" />);
    fireEvent.change(screen.getByLabelText('مبلغ'), { target: { value: '۵۰٫۲۵' } });
    expect((screen.getByLabelText('مبلغ') as HTMLInputElement).value).toBe('۵۰٫۲۵');
    fireEvent.change(screen.getByLabelText('ارز'), { target: { value: 'IRR' } });
    fireEvent.change(screen.getByLabelText('مبلغ'), { target: { value: '۵۰٫۲۵' } });
    expect((screen.getByLabelText('مبلغ') as HTMLInputElement).value).toBe('۵۰٫۲۵'); // too many decimals → left for validation
  });
});
