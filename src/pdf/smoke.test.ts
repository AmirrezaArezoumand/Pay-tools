// @vitest-environment node
import { resolve } from 'node:path';
import { renderSmoke } from './index';
import { pdfPages } from './pdf-text';

describe('react-pdf with the bundled Vazirmatn', () => {
  it('produces a real PDF whose Persian text can be read back', async () => {
    const blob = await renderSmoke(resolve('public/fonts/pdf'), 'سلام ۱۲۳');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    const [page] = await pdfPages(bytes);
    expect(page).toContain('۱۲۳');
  }, 30_000);
});
