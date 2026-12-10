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
  // Persian words must never be hyphenated.
  Font.registerHyphenationCallback((w) => [w]);
  registered = base;
}
