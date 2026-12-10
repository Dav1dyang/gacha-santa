// Local server for development and tests (not deployed): builds the site, then serves public/ and the API
// with in-memory storage, applying the same headers and address rules as vercel.json.
//   node dev.mjs            http://localhost:4173
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { build } from './build.mjs';

process.env.SANTA_MEM = '1';
process.env.SELFTEST_KEY = process.env.SELFTEST_KEY || 'test-key';
const port = Number(process.env.PORT || 4173);
await build();
const { default: handler } = await import('./api/santa.js');
const root = path.resolve('public');
const rules = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
const siteHeaders = rules.headers.find((h) => h.source === '/(.*)').headers;
const PARTY = /^\/[a-z]+-[a-z]+-[a-z]+-[0-9][0-9]$/;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8',
};

function find(pathname) {
  if (PARTY.test(pathname)) return path.join(root, 'index.html');
  const clean = path.join(root, path.normalize(pathname));
  if (!clean.startsWith(root)) return null;
  for (const file of [clean, path.join(clean, 'index.html'), `${clean}.html`]) {
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  }
  return null;
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    for (const h of siteHeaders) res.setHeader(h.key, h.value);
    if (url.pathname === '/api/santa') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      req.query = Object.fromEntries(url.searchParams);
      try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
      res.status = (code) => ((res.statusCode = code), res);
      res.json = (obj) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
      return handler(req, res);
    }
    let file = find(url.pathname);
    if (!file) { res.statusCode = 404; file = path.join(root, '404.html'); }
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, () => console.log(`http://localhost:${port}`));
