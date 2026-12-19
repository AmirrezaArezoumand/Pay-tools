import { existsSync } from 'node:fs';
import { buildManifest, routerBasename } from './manifest';

describe('buildManifest', () => {
  const m = buildManifest('/');
  it('is a standalone RTL Persian app', () => {
    expect(m.lang).toBe('fa');
    expect(m.dir).toBe('rtl');
    expect(m.display).toBe('standalone');
    expect(m.name).toBe('حسابداری شخصی');
    expect(m.start_url).toBe('/');
    expect(m.scope).toBe('/');
  });
  it('declares 192, 512 and maskable icons that exist on disk', () => {
    const sizes = m.icons.map((i) => `${i.sizes}:${i.purpose ?? 'any'}`);
    expect(sizes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']));
    for (const icon of m.icons) expect(existsSync(`public${icon.src}`)).toBe(true);
  });
  it('apple-touch icon exists', () => {
    expect(existsSync('public/icons/apple-touch-icon.png')).toBe(true);
  });
  it('is relative to a subpath base', () => {
    const s = buildManifest('/Pay-tools/');
    expect(s.start_url).toBe('/Pay-tools/');
    expect(s.scope).toBe('/Pay-tools/');
  });
});

describe('routerBasename', () => {
  it('maps "/" to "/" and strips the trailing slash otherwise', () => {
    expect(routerBasename('/')).toBe('/');
    expect(routerBasename('/Pay-tools/')).toBe('/Pay-tools');
    expect(routerBasename('/Pay-tools')).toBe('/Pay-tools');
  });
});
