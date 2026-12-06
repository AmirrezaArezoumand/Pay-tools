const FA = '۰۱۲۳۴۵۶۷۸۹';

/** Basis points (1/100 of a percent) → Persian percent text, e.g. 3334 → «۳۳٫۳۴٪». Integer math only. */
export function formatShare(bp: number): string {
  const whole = Math.trunc(bp / 100);
  const frac = String(bp % 100).padStart(2, '0').replace(/0+$/, '');
  const text = frac ? `${whole}.${frac}` : String(whole);
  return `${text.replace(/\d/g, (d) => FA[Number(d)]!).replace('.', '٫')}٪`;
}
