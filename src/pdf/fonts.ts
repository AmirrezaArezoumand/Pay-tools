import { Font } from '@react-pdf/renderer';

let registered: string | null = null;

/** Registers the bundled Vazirmatn (Farsi digits) once. `base` is a URL prefix in the browser and a directory in tests. */
export function registerFonts(base: string): void {
  if (registered === base) return;
  const dir = base.endsWith('/') ? base : `${base}/`;
  Font.register({
    family: 'Vazirmatn',
    fonts: [
      { src: `${dir}Vazirmatn-FD-Regular.ttf`, fontWeight: 400 },
      { src: `${dir}Vazirmatn-FD-Medium.ttf`, fontWeight: 500 },
      { src: `${dir}Vazirmatn-FD-Bold.ttf`, fontWeight: 700 },
    ],
  });
  // Words are never hyphenated, but a word longer than a table cell could be (a pasted token, a URL) would run out of it:
  // those are cut into pieces so the line breaker can wrap them.
  Font.registerHyphenationCallback((w) => (w.length > 32 ? (w.match(/.{1,16}/gu) ?? [w]) : [w]));
  registered = base;
}
