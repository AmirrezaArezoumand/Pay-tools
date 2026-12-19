import { createServer, type Server } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
};

/** Serves `dist/` like `vite preview`, but lets a test change sw.js so the browser sees a "new version". */
export async function serveDist(port: number): Promise<{ url: string; setVersion(v: string): void; close(): Promise<void> }> {
  let version = 'v1';
  const root = join(process.cwd(), 'dist');
  const server: Server = createServer((req, res) => {
    const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0]!)).replace(/^(\.\.[/\\])+/, '');
    let file = join(root, path);
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html'); // SPA fallback
    let body: Buffer | string = readFileSync(file);
    if (path === '/sw.js') body = `${body.toString()}\n// ${version}`;
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  });
  await new Promise<void>((ok) => server.listen(port, '127.0.0.1', ok));
  return {
    url: `http://localhost:${port}`,
    setVersion: (v) => void (version = v),
    close: () => new Promise((ok) => server.close(() => ok())),
  };
}
