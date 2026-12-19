/** Web app manifest, built from the deployment base path (`/` or e.g. `/Pay-tools/`). */
export interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: 'any' | 'maskable';
}

export function buildManifest(base: string) {
  const icons: ManifestIcon[] = [
    { src: `${base}icons/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: `${base}icons/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ];
  return {
    name: 'حسابداری شخصی',
    short_name: 'حسابداری',
    description: 'ثبت درآمد و هزینه، گزارش و پشتیبان‌گیری؛ همهٔ داده‌ها فقط روی دستگاه شما می‌ماند.',
    lang: 'fa',
    dir: 'rtl' as const,
    display: 'standalone' as const,
    start_url: base,
    scope: base,
    background_color: '#f8fafc',
    theme_color: '#2563eb',
    icons,
  };
}

/** React Router's basename: "/" stays "/", "/x/" becomes "/x". */
export function routerBasename(base: string): string {
  return base === '/' ? '/' : base.replace(/\/+$/, '');
}
