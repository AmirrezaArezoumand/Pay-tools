import type { Category, Currency, Settings, TxType } from '@/domain/types';

type SeedCategory = Pick<Category, 'id' | 'type' | 'name' | 'color' | 'icon'>;

// Fixed ids so two devices never create two copies of "خوراک" when sync arrives.
const EXPENSE: [string, string, string, string][] = [
  ['cat-food', 'خوراک', '#f97316', 'utensils'],
  ['cat-transport', 'حمل‌ونقل', '#0ea5e9', 'car'],
  ['cat-housing', 'مسکن و اجاره', '#8b5cf6', 'house'],
  ['cat-bills', 'قبوض', '#eab308', 'receipt'],
  ['cat-shopping', 'خرید', '#ec4899', 'shopping-bag'],
  ['cat-health', 'سلامت', '#ef4444', 'heart-pulse'],
  ['cat-education', 'آموزش', '#14b8a6', 'graduation-cap'],
  ['cat-leisure', 'تفریح', '#a855f7', 'party-popper'],
  ['cat-debt', 'قسط و بدهی', '#64748b', 'landmark'],
  ['cat-other-expense', 'سایر هزینه‌ها', '#94a3b8', 'ellipsis'],
];
const INCOME: [string, string, string, string][] = [
  ['cat-salary', 'حقوق', '#16a34a', 'wallet'],
  ['cat-freelance', 'کار آزاد', '#2563eb', 'briefcase'],
  ['cat-interest', 'سود و بهره', '#0d9488', 'trending-up'],
  ['cat-gift', 'هدیه', '#db2777', 'gift'],
  ['cat-sale', 'فروش', '#ca8a04', 'tag'],
  ['cat-other-income', 'سایر درآمدها', '#94a3b8', 'ellipsis'],
];

const toSeed = (type: TxType, rows: typeof EXPENSE): SeedCategory[] =>
  rows.map(([id, name, color, icon]) => ({ id, type, name, color, icon }));

export const DEFAULT_CATEGORIES: SeedCategory[] = [...toSeed('expense', EXPENSE), ...toSeed('income', INCOME)];

export const DEFAULT_CURRENCIES: Currency[] = [
  { code: 'IRR', name: 'تومان', symbol: 'تومان', decimals: 0, lastRate: null },
  { code: 'USD', name: 'دلار آمریکا', symbol: '$', decimals: 2, lastRate: null },
  { code: 'EUR', name: 'یورو', symbol: '€', decimals: 2, lastRate: null },
];

export const DEFAULT_SETTINGS: Settings = {
  calendar: 'jalali',
  displayUnit: 'toman',
  theme: 'system',
  initialBalance: 0,
  lastBackupAt: null,
};

export function seedCategories(nowISO: string): Category[] {
  return DEFAULT_CATEGORIES.map((c, i) => ({
    ...c, order: i, archived: 0, createdAt: nowISO, updatedAt: nowISO, rev: 1, deleted: 0,
  }));
}
