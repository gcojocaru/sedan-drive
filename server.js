// Dev server: the repo root as static files, never cached, no dependencies (`npm run dev`, PORT to change the port).
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.glb': 'model/gltf-binary',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.gz': 'application/gzip', '.wasm': 'application/wasm' };

export const server = createServer(async (req, res) => {
  const no = (code) => { res.writeHead(code, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); res.end(String(code)); };
  let file, path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); file = normalize(join(root, path)); } catch { return no(400); }
  if (path.split(/[\\/]/).some(part => part.startsWith('.'))) return no(403); // (.git, .claude: it listens on the whole network, for phones)
  if (file !== root.slice(0, -1) && !file.startsWith(root)) return no(403);
  try {
    let s = await stat(file);
    if (s.isDirectory()) { file = join(file, 'index.html'); s = await stat(file); }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': s.size, 'Cache-Control': 'no-store' });
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch { no(404); }
});

const port = process.env.PORT ?? 5173;
server.listen(Number(port), '0.0.0.0', () => {
  if (process.env.PORT !== '0') console.log(`Sedan Drive on http://localhost:${server.address().port}`);
});
