// Gives the page one folder to read.   node apps/page/serve.mjs <folder> [view] [--port n]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

export function serve(folder, port = 0) {
  const root = fs.realpathSync(folder), page = path.join(import.meta.dirname, 'dist');
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm' };
  /** A path the page asks for, as a file in the folder; null when it is outside or is not there. */
  const inside = p => { try { const f = fs.realpathSync(path.join(root, p)); return f === root || f.startsWith(root + path.sep) ? f : null; } catch { return null; } };
  const list = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.name.startsWith('.') || e.name === 'node_modules' ? [] : e.isDirectory() ? list(path.join(dir, e.name)) : e.isFile() ? ['/' + path.relative(root, path.join(dir, e.name)).split(path.sep).join('/')] : []));
  const watching = new Set();
  let changed = new Set(), timer;
  const watcher = fs.watch(root, { recursive: true }, (_, f) => { if (!f) return; changed.add('/' + f.split(path.sep).join('/')); clearTimeout(timer); timer = setTimeout(() => { const m = `data: ${JSON.stringify([...changed])}\n\n`; changed = new Set(); for (const r of watching) r.write(m); }, 60); });

  const server = http.createServer((q, r) => {
    const say = (code, text, type = 'text/plain') => { r.writeHead(code, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store' }); r.end(text); };
    const u = new URL(q.url, 'http://localhost'), own = `127.0.0.1:${server.address().port}`;
    if (q.headers.host !== own || (q.headers.origin && q.headers.origin !== `http://${own}`)) return say(403, 'This address is only for its own page');   // no other site may ask
    if (q.method !== 'GET') return say(405, 'Read only');
    if (u.pathname === '/files/watch') { r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); r.write('\n'); watching.add(r); q.on('close', () => watching.delete(r)); return; }
    if (u.pathname.startsWith('/files/')) {
      const f = inside(u.searchParams.get('path') ?? ''), is = f && fs.statSync(f);
      if (u.pathname === '/files/list' && is && is.isDirectory()) return say(200, JSON.stringify(list(f)), 'application/json');
      if (u.pathname === '/files/read' && is && is.isFile()) return say(200, fs.readFileSync(f, 'utf8'));
      return say(404, 'Not here');
    }
    const f = path.join(page, u.pathname === '/' ? 'index.html' : path.basename(u.pathname));
    if (!fs.existsSync(f)) return say(404, 'Not here');
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'text/plain' }); fs.createReadStream(f).pipe(r);
  });
  return new Promise(ok => server.listen(port, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}`, close() { watcher.close(); for (const r of watching) r.end(); server.close(); server.closeAllConnections(); } })));
}
if (import.meta.main) {
  const a = process.argv.slice(2), i = a.indexOf('--port'), port = i >= 0 ? Number(a.splice(i, 2)[1]) : 0;
  if (!a[0]) { console.error('node apps/page/serve.mjs <folder> [view] [--port n]'); process.exit(1); }
  const s = await serve(a[0], port);
  console.log(s.url + (a[1] ? '/?view=' + a[1] : ''));
}
