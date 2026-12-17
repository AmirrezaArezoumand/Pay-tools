import { z } from 'zod';
import { parseAmountInput, toBase } from './money';

export const BASE_CURRENCY = 'IRR';
export const REASON_MAX = 200;
export const NOTE_MAX = 1000;

const MSG = {
  amountPositive: 'مبلغ باید بیشتر از صفر باشد',
  amountInvalid: 'مبلغ نامعتبر است',
  reasonRequired: 'دلیل را وارد کنید',
  reasonTooLong: `دلیل حداکثر ${REASON_MAX} کاراکتر است`,
  noteTooLong: `یادداشت حداکثر ${NOTE_MAX} کاراکتر است`,
  rateRequired: 'نرخ تبدیل را وارد کنید',
  rateInvalid: 'نرخ تبدیل نامعتبر است',
  dateInvalid: 'تاریخ نامعتبر است',
  categoryRequired: 'دسته را انتخاب کنید',
} as const;

/** تاریخ واقعی 'YYYY-MM-DD' (مثلاً 2026-02-30 رد می‌شود). */
export function isValidISODate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

const isoDate = z.string().refine(isValidISODate, { error: MSG.dateInvalid });
const isoDateTime = z.iso.datetime();
const safeInt = z.number().int().refine(Number.isSafeInteger);
const positiveInt = safeInt.refine((n) => n > 0);
const txType = z.enum(['income', 'expense']);
const flag = z.union([z.literal(0), z.literal(1)]);
const currencyCode = z.string().regex(/^[A-Z]{3}$/);

/** ورودی متنی مبلغ؛ decimals = تعداد رقم اعشار مجاز. */
const amountText = (decimals: number, invalidMsg: string) =>
  z.string().superRefine((s, ctx) => {
    const v = parseAmountInput(s, decimals);
    if (v === null) ctx.addIssue({ code: 'custom', message: invalidMsg });
    else if (v <= 0) ctx.addIssue({ code: 'custom', message: MSG.amountPositive });
  });

/**
 * ساخت اسکیمای فرم برای یک ارز مشخص. مبلغ ریالی به تومان وارد می‌شود (۱ رقم اعشار = ریال)؛
 * نرخ ارز خارجی هم به تومان به‌ازای ۱ واحد است.
 */
export function makeTransactionInputSchema(inputDecimals: (currency: string) => number) {
  return z
    .object({
      type: txType,
      amountText: z.string(),
      currency: currencyCode,
      rateText: z.string().optional(),
      reason: z.string().trim().min(1, { error: MSG.reasonRequired }).max(REASON_MAX, { error: MSG.reasonTooLong }),
      categoryId: z.string().min(1, { error: MSG.categoryRequired }),
      date: isoDate,
      note: z.string().max(NOTE_MAX, { error: MSG.noteTooLong }).optional(),
    })
    .superRefine((v, ctx) => {
      const amt = amountText(inputDecimals(v.currency), MSG.amountInvalid).safeParse(v.amountText);
      if (!amt.success) ctx.addIssue({ code: 'custom', path: ['amountText'], message: amt.error.issues[0]!.message });
      if (v.currency !== BASE_CURRENCY) {
        if (!v.rateText?.trim()) {
          ctx.addIssue({ code: 'custom', path: ['rateText'], message: MSG.rateRequired });
        } else {
          const rate = amountText(1, MSG.rateInvalid).safeParse(v.rateText);
          if (!rate.success) ctx.addIssue({ code: 'custom', path: ['rateText'], message: rate.error.issues[0]!.message });
        }
      }
    });
}

/** پیش‌فرض: تومان ۱ رقم اعشار، ارزهای خارجی ۲ رقم. فرم با فهرست ارزها نسخه دقیق را می‌سازد. */
export const transactionInputSchema = makeTransactionInputSchema((c) => (c === BASE_CURRENCY ? 1 : 2));
export type TransactionInput = z.infer<typeof transactionInputSchema>;

const syncFields = {
  id: z.string().min(1).max(64),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  rev: positiveInt,
  deleted: flag,
};

export const transactionSchema = z.object({
  ...syncFields,
  type: txType,
  amount: positiveInt,
  currency: currencyCode,
  rate: positiveInt.nullable(),
  baseAmount: positiveInt,
  reason: z.string().trim().min(1).max(REASON_MAX),
  categoryId: z.string().min(1).max(64),
  date: isoDate,
  note: z.string().max(NOTE_MAX).optional(),
});

export const categorySchema = z.object({
  ...syncFields,
  type: txType,
  name: z.string().trim().min(1).max(50),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  icon: z.string().regex(/^[a-z0-9-]{1,40}$/),
  order: safeInt,
  archived: flag,
});

export const budgetSchema = z.object({
  ...syncFields,
  categoryId: z.string().min(1).max(64).nullable(),
  limit: positiveInt,
});

export const currencySchema = z.object({
  code: currencyCode,
  name: z.string().trim().min(1).max(40),
  symbol: z.string().max(8),
  decimals: z.number().int().min(0).max(4),
  lastRate: positiveInt.nullable(),
});

export const settingsSchema = z
  .object({
    calendar: z.enum(['jalali', 'gregorian']),
    displayUnit: z.enum(['toman', 'rial']),
    theme: z.enum(['light', 'dark', 'system']),
    initialBalance: safeInt,
    lastBackupAt: isoDateTime.nullable(),
  })
  .partial();

export const backupFileSchema = z
  .object({
    format: z.literal('paytools-backup'),
    schemaVersion: z.number().int().min(1),
    appVersion: z.string().max(20),
    exportedAt: isoDateTime,
    checksum: z.string().regex(/^[0-9a-f]{64}$/),
    data: z.object({
      transactions: z.array(transactionSchema),
      categories: z.array(categorySchema),
      currencies: z.array(currencySchema),
      budgets: z.array(budgetSchema),
      settings: settingsSchema,
    }),
  })
  .superRefine(({ data }, ctx) => {
    // The checksum is only a corruption check (anyone can recompute it), so integrity is enforced here.
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path: ['data', ...path], message });
    const uniqueIds = (table: string, rows: readonly { id?: string; code?: string }[]) => {
      const seen = new Set<string>();
      rows.forEach((r, i) => {
        const key = (r.id ?? r.code)!;
        if (seen.has(key)) issue([table, i], `شناسه تکراری: ${key}`);
        seen.add(key);
      });
    };
    uniqueIds('transactions', data.transactions);
    uniqueIds('categories', data.categories);
    uniqueIds('currencies', data.currencies);
    uniqueIds('budgets', data.budgets);

    const currencies = new Map(data.currencies.map((c) => [c.code, c]));
    const categoryIds = new Set(data.categories.map((c) => c.id));
    data.transactions.forEach((t, i) => {
      if (!categoryIds.has(t.categoryId)) issue(['transactions', i, 'categoryId'], 'دسته ناموجود');
      if (t.currency === BASE_CURRENCY) {
        if (t.rate !== null || t.baseAmount !== t.amount) issue(['transactions', i], 'مبلغ ریالی ناسازگار است');
        return;
      }
      const cur = currencies.get(t.currency);
      if (!cur) return issue(['transactions', i, 'currency'], 'ارز ناموجود');
      if (t.rate === null) return issue(['transactions', i, 'rate'], MSG.rateRequired);
      let expected: number | null = null;
      try { expected = toBase(t.amount, cur.decimals, t.rate); } catch { /* overflow → mismatch */ }
      if (expected !== t.baseAmount) issue(['transactions', i, 'baseAmount'], 'معادل ریالی با مبلغ و نرخ نمی‌خواند');
    });

    if (data.budgets.filter((b) => b.deleted === 0 && b.categoryId === null).length > 1) {
      issue(['budgets'], 'بیش از یک سقف کل فعال');
    }
    const capped = new Set<string>();
    data.budgets.forEach((b, i) => {
      if (b.categoryId === null) return;
      if (!categoryIds.has(b.categoryId)) issue(['budgets', i, 'categoryId'], 'سقف برای دستهٔ ناموجود');
      if (b.deleted === 0) {
        if (capped.has(b.categoryId)) issue(['budgets', i], 'بیش از یک سقف فعال برای یک دسته');
        capped.add(b.categoryId);
      }
    });
  });
export type BackupFile = z.infer<typeof backupFileSchema>;
