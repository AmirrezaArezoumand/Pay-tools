import { readFileSync } from 'node:fs';
import { APP_VERSION } from './app-version';

describe('APP_VERSION', () => {
  it('is single-sourced from package.json', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
    expect(APP_VERSION).toBe(pkg.version);
    expect(APP_VERSION).toBe('1.0.0');
  });
});
