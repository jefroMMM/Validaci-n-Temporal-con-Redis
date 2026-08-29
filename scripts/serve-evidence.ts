import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

const root = path.resolve(process.cwd(), 'docs', 'evidencias', 'resultados');
const port = 4173;

createServer((request, response) => {
  const requested = decodeURIComponent(new URL(request.url ?? '/', `http://localhost:${port}`).pathname);
  const candidate = path.resolve(root, `.${requested}`);
  if (!candidate.startsWith(root) || !candidate.endsWith('.html')) {
    response.writeHead(404).end('Not found');
    return;
  }
  try {
    const metadata = statSync(candidate);
    if (!metadata.isFile()) throw new Error('Not a file');
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    createReadStream(candidate).pipe(response);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Evidencias disponibles temporalmente en http://localhost:${port}`);
});
