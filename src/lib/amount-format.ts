const INVISIBLE = /[​-‏؜‪-‮⁦-⁩﻿]/g;
const FA = '۰۱۲۳۴۵۶۷۸۹';
const toLatin = (s: string) => s.replace(/[۰-۹٠-٩]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'.indexOf(d) % 10));
const toFa = (s: string) => s.replace(/\d/g, (d) => FA[Number(d)]!);
const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');

/**
 * Live formatting for amount fields: Persian digits, ٬ thousands, ٫ decimal.
 * Anything it cannot read with certainty (letters, "12,5", too many decimals) is returned UNCHANGED,
 * so the validator shows an error instead of the app guessing or silently dropping digits.
 */
export function formatAmountText(raw: string, decimals: number): string {
  const t = toLatin(raw.replace(INVISIBLE, ''));
  if (/[^\d\s٬,،.٫]/.test(t)) return raw;
  const trimmed = t.trim();
  if (trimmed === '') return '';
  const marks = trimmed.match(/[.٫]/g) ?? [];
  if (marks.length > 1) return raw;
  const [intRaw = '', frac = ''] = trimmed.split(/[.٫]/);
  if (!/^\d*$/.test(frac) || frac.length > decimals) return raw;
  const intClean = intRaw.replace(/٬/g, ''); // our own separator is always re-derived
  if (/[\s,،]/.test(intClean) && !/^\d{1,3}(?:[\s,،]\d{3})+$/.test(intClean)) return raw; // pasted grouping must be exact
  let whole = intClean.replace(/[\s,،]/g, '').replace(/^0+(?=\d)/, '');
  if (whole === '') {
    if (marks.length === 0) return '';
    whole = '0';
  }
  return toFa(group(whole) + (marks.length === 1 && decimals > 0 ? `٫${frac}` : ''));
}

/** Stored integer (smallest unit) → text for an edit field; trailing zero decimals are dropped. */
export function amountToText(minor: number, decimals: number): string {
  const unit = 10 ** decimals;
  const whole = Math.floor(minor / unit);
  const frac = decimals > 0 ? String(minor % unit).padStart(decimals, '0').replace(/0+$/, '') : '';
  return formatAmountText(frac ? `${whole}.${frac}` : String(whole), decimals);
}
