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
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.glb': 'model/gltf-binary',
};

// The address rules in vercel.json, applied the way Vercel applies them: a rule counts when every "has"
// condition holds and no "missing" one does. A condition's value is a pattern that must match the whole
// header or cookie, as on Vercel. (Send an x-vercel-ip-country header to pretend to be somewhere.)
const cookiesOf = (req) => Object.fromEntries(String(req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((pair) => pair[0]));
function holds(cond, req) {
  const v = cond.type === 'header' ? req.headers[cond.key.toLowerCase()] : cond.type === 'cookie' ? cookiesOf(req)[cond.key] : undefined;
  return v !== undefined && (cond.value === undefined || new RegExp(`^(?:${cond.value})$`).test(v));
}
const applies = (rule, pathname, req) =>
  (rule.source === '/' ? pathname === '/' : PARTY.test(pathname)) && (rule.has || []).every((c) => holds(c, req)) && !(rule.missing || []).some((c) => holds(c, req));

function find(pathname) {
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
      // The hosting network keeps an answer for as long as s-maxage says and sends the browser
      // "public, max-age=0, must-revalidate" in its place. Nothing here keeps answers, but the browser must be
      // sent the same thing, or it would apply stale-while-revalidate to its own copy and show an old answer.
      const setHeader = res.setHeader.bind(res);
      res.setHeader = (key, value) => setHeader(key, /^cache-control$/i.test(key) && /s-maxage/.test(String(value)) ? 'public, max-age=0, must-revalidate' : value);
      return handler(req, res);
    }
    const turn = (rules.redirects || []).find((r) => applies(r, url.pathname, req));
    if (turn) { res.statusCode = 307; res.setHeader('Location', turn.destination + url.search); return res.end(); }
    const sent = rules.rewrites.find((r) => applies(r, url.pathname, req));
    let file = find(sent ? sent.destination : url.pathname);
    if (!file) { res.statusCode = 404; file = path.join(root, '404.html'); }
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, () => console.log(`http://localhost:${port}`));
