// Gacha Santa, the hidden part. Nothing on the page mentions any of it.
//   1. Turn the machine around (drag it sideways) and its back is a service door, shut, with a keyhole.
//   2. On a phone with tilt on, three hard shakes knock a stray token out of the coin return. So do five
//      quick presses of the coin return button, for anyone with no phone to shake. The token rolls loose over
//      the page, off whatever it meets. Catch it and it goes in the slot.
//   3. The capsule it buys holds a key ring: a brass key and a paint marker. The key opens the door.
//   4. Behind the door are the works. Two of them are for everybody: the socket the lamp's wire is plugged
//      into is the lamp's color, and the cap on the switch is the cap on the coin return button. The rest are
//      to play with. Inside the door is a sheet of paper that everyone with a key shares: one note each,
//      drawn with the marker or scratched with the key.
// play.js starts this once the 3D machine is running, and hands over what it needs.
// The key is a story, not a lock: the server knows nothing about who holds one. What keeps this safe is that
// the server takes only a handful of fixed values and limits how often (docs/proposal-key-and-pen.md, part 9).
(() => {
'use strict';
const COLORS = ['#29204D', '#C22F3B', '#176E4A', '#4F6BD8']; // ink, red, green, blue: all read on the cream paper
const SCRATCH = 4; // one more "color": a line scratched with the key
const NIB = 6; // line width on the paper, in paper pixels
const INK = 6000; // how much line one note holds, in paper pixels
const MAX_STROKES = 40;
const MAX_POINTS = 150; // per line; a longer line carries on as a new one
const LAMPS = ['off', 'amber', 'pink', 'periwinkle', 'butter']; // the server's own lists: it refuses anything else
const CAPS = ['dome', 'star', 'heart', 'square', 'dish'];
const PARTY = /^\/[a-z]+-[a-z]+-[a-z]+-[0-9][0-9]$/;
const mem = {};
const store = {
  get(k) { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? mem[k] : v; } catch { return mem[k]; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// A line is one string: a color digit, then its points packed two bytes each (x then y, 0..255) as base64url.
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function pack(color, pts) {
  let out = String(color);
  for (let i = 0; i < pts.length; i += 3) {
    const a = pts[i], b = pts[i + 1], c = pts[i + 2];
    out += B64[a >> 2] + B64[((a & 3) << 4) | ((b || 0) >> 4)];
    if (i + 1 < pts.length) out += B64[((b & 15) << 2) | ((c || 0) >> 6)];
    if (i + 2 < pts.length) out += B64[c & 63];
  }
  return out;
}
function unpack(line) {
  const pts = [];
  if (typeof line !== 'string' || !/^[0-4][A-Za-z0-9_-]{6,}$/.test(line)) return null;
  const v = (i) => B64.indexOf(line[i]);
  for (let i = 1; i < line.length; i += 4) {
    if (i + 1 >= line.length) break;
    const a = v(i), b = v(i + 1), c = i + 2 < line.length ? v(i + 2) : -1, d = i + 3 < line.length ? v(i + 3) : -1;
    pts.push((a << 2) | (b >> 4));
    if (c >= 0) pts.push(((b & 15) << 4) | (c >> 2));
    if (d >= 0) pts.push(((c & 3) << 6) | d);
  }
  if (pts.length % 2) pts.pop();
  return pts.length >= 4 ? { color: Number(line[0]), pts } : null;
}

function start(g) {
  const { toy, frame, tray, t, el, sfx, buzz, reduced } = g;
  const BW = toy.board.w;
  const BH = toy.board.h;
  const lengthOf = (pts) => { let sum = 0; for (let i = 2; i < pts.length; i += 2) sum += Math.hypot((pts[i] - pts[i - 2]) * BW / 255, (pts[i + 1] - pts[i - 1]) * BH / 255); return sum; };
  const say = (key, vars) => {
    document.querySelectorAll('.toast').forEach((n) => n.remove());
    const n = el('div', { class: 'toast' }, t(key, vars));
    n.setAttribute('role', 'status');
    document.body.append(n);
    setTimeout(() => n.remove(), 3600);
  };

  // ---------- the look everybody shares ----------
  // One machine for the whole site: a lamp color and a button cap. Every page asks once, after the machine has
  // loaded. The address is exactly this and nothing is added to the request, so the hosting network can hand
  // everybody the same copy. A new look is put on only while the machine is idle, so a reveal never changes
  // color half way, and never while the door is open, when this page is the one doing the changing.
  let look = { lamp: 'off', cap: 'dome' }; // as the server last said
  let closed = false; // the owner has closed the board: the door stays locked for everybody
  let waiting = null; // a look that has arrived and not been put on yet
  let wearTimer = 0;
  let askedAt = 0;
  function wear() {
    clearTimeout(wearTimer);
    if (!waiting) return;
    if (g.isBusy() || toy.back.state() !== 'shut') { wearTimer = setTimeout(wear, 1000); return; }
    look = waiting;
    waiting = null;
    toy.setLook(look);
  }
  async function readLook() {
    askedAt = Date.now();
    try {
      const res = await fetch('/api/santa?look=1');
      if (!res.ok) return;
      const out = await res.json();
      closed = Boolean(out.off);
      if (LAMPS.includes(out.lamp) && CAPS.includes(out.cap)) { waiting = { lamp: out.lamp, cap: out.cap }; wear(); }
    } catch {}
  }
  // A party page is left open for days, so it asks again when its tab comes back to the front.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && PARTY.test(location.pathname) && Date.now() - askedAt > 60000) readLook(); });

  // A plug or a cap has been seated: this is the moment it is sent. The machine on this screen already wears it.
  const again = {}; // a change the machine was too busy to take, by part: tried once more when the door closes
  const shown = () => ({ ...look, ...again });
  async function send(part, value, closing) {
    let out = null;
    let code = 'offline';
    try {
      const res = await fetch('/api/santa', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'look', part, value }) });
      out = await res.json();
      code = res.ok ? '' : (out.error && out.error.code) || 'refused';
    } catch {}
    if (!code && LAMPS.includes(out.lamp) && CAPS.includes(out.cap)) {
      look = { lamp: out.lamp, cap: out.cap }; // what the server answered is the look after the change: show that, and do not ask again
      toy.setLook(shown());
      if (!closing) { sfx.chime(); say(`key.said.${part}.${value}`); }
      return showBar();
    }
    // Too many changes at once: it stays where they put it, on this screen only, and is tried again on closing.
    if (!closing && (code === 'machine_busy' || code === 'slow_down')) { again[part] = value; return say('key.wait'); }
    // Anything else: back the way it was. Nothing is queued, because a setting that arrives late would undo somebody else's.
    toy.setLook(shown());
    showBar();
    if (!closing) { buzz('no'); say(code === 'machine_resting' ? 'key.resting' : code === 'look_pinned' ? 'key.pinned' : code === 'wall_off' ? 'key.closed' : 'key.fail'); }
  }
  toy.on('seat', ({ part, value }) => { sfx.click(); buzz('tap'); delete again[part]; showBar(); send(part, value, false); });

  // ---------- the paper inside the door ----------
  let others = []; // other people's notes, oldest first: arrays of lines
  let mine = (store.get('gs:note') || {}).s || []; // this device's own note, as packed lines
  let live = null; // the line being drawn right now: { color, pts }
  function trace(c, color, pts) {
    const x = (i) => pts[i] * BW / 255, y = (i) => pts[i + 1] * BH / 255;
    const line = (dx) => {
      c.beginPath();
      c.moveTo(x(0) + dx, y(0) + dx);
      if (pts.length === 4 && pts[0] === pts[2] && pts[1] === pts[3]) c.lineTo(x(0) + dx + 0.01, y(0) + dx); // a dot
      for (let i = 2; i < pts.length - 2; i += 2) c.quadraticCurveTo(x(i) + dx, y(i) + dx, (x(i) + x(i + 2)) / 2 + dx, (y(i) + y(i + 2)) / 2 + dx); // rounded corners, like a felt tip
      c.lineTo(x(pts.length - 2) + dx, y(pts.length - 2) + dx);
      c.stroke();
    };
    c.lineCap = c.lineJoin = 'round';
    if (color === SCRATCH) { // a thin pale line with a dark edge, as if through paint
      c.strokeStyle = 'rgba(84,62,50,.6)'; c.lineWidth = NIB * 0.55; line(0.9);
      c.strokeStyle = '#FFFFFF'; c.lineWidth = NIB * 0.4; line(0);
      return;
    }
    c.strokeStyle = COLORS[color] || COLORS[0];
    c.lineWidth = NIB;
    line(0);
  }
  function paint() {
    toy.board.paint((c) => {
      // Older notes fade, like marker on a door that has been wiped down a few times. A scratch does not fade.
      others.forEach((note, i) => {
        const faded = others.length < 2 ? 0.85 : 0.3 + 0.55 * (i / (others.length - 1));
        for (const line of note) { const s = unpack(line); if (s) { c.globalAlpha = s.color === SCRATCH ? 1 : faded; trace(c, s.color, s.pts); } }
      });
      c.globalAlpha = 1;
      for (const line of mine) { const s = unpack(line); if (s) trace(c, s.color, s.pts); }
    });
  }
  // The notes are asked for only when the door opens: a page that never opens it never has them.
  let fetched = 0;
  async function loadNotes() {
    if (Date.now() - fetched < 30000) return;
    fetched = Date.now();
    try {
      const res = await fetch('/api/santa?door=1');
      const out = await res.json();
      const myId = (store.get('gs:note') || {}).id;
      others = (out.notes || []).filter((n) => n.id !== myId).map((n) => n.s);
      paint();
    } catch {}
  }
  paint();

  // ---------- the key, and what is under the machine ----------
  // 'gs:pen' is the name the marker was kept under before there was a key. Whoever has the marker has the key.
  let hasKey = store.get('gs:pen') === 1;
  let stage = 'shut'; // 'shut', 'open' (the door stands open) or 'writing' (on the paper inside it)
  let bar = null; // what sits under the machine: the key's button, the tools, or the pen
  let color = 0;
  let unfolded = ''; // which row of choices is showing with the tools: 'lamp', 'cap' or neither
  const used = () => mine.reduce((sum, line) => sum + lengthOf((unpack(line) || { pts: [] }).pts), 0);
  // The second file, with the works in it, is fetched for somebody who has a key and is about to use it.
  let works = null;
  const fetchWorks = () => works || (works = fetch('/works.glb').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('no works')))).then(g.loadWorks).then(() => true).catch(() => { works = null; return false; }));
  const button = (name, attrs, ...kids) => { const b = el('button', { type: 'button', ...attrs }, ...kids); b.dataset.k = name; return b; };
  function showBar() {
    // The bar is rebuilt whole. Whoever was on one of its buttons with a keyboard stays on that button.
    const held = bar && bar.contains(document.activeElement) ? document.activeElement.dataset.k : '';
    if (bar) { bar.remove(); bar = null; }
    tray.classList.toggle('has-pen', hasKey); // the tilt button makes room: one line, side by side with the key
    tray.classList.toggle('writing', stage !== 'shut');
    if (!hasKey) return;
    if (stage === 'shut') {
      const back = toy.facing() === 'back';
      bar = el('div', { class: 'pen-bar' }, button('open', { class: 'pen-chip', onclick: () => { sfx.press(); openBack(); } }, el('i', { class: 'key-art small' }), t('pen.open')));
      if (back) bar.append(button('front', { class: 'pen-chip', onclick: () => { sfx.press(); toy.face('front'); } }, t('pen.front')));
    } else if (stage === 'open') {
      const now = toy.look();
      const fold = (part) => { const b = button(part, { class: 'btn small quiet', onclick: () => { sfx.press(); unfolded = unfolded === part ? '' : part; showBar(); } }, t('key.' + part)); b.setAttribute('aria-expanded', String(reduced || unfolded === part)); return b; };
      // The same two settings as plain buttons: for a keyboard, a screen reader, or anyone who would rather not carry a plug.
      const row = (part, names) => {
        const group = el('div', { class: 'pen-row choices' }, ...names.map((name) => {
          const b = button(part + '.' + name, { class: 'btn small quiet', onclick: () => { toy.back.seat(part, name); } }, t(`key.${part}.${name}`));
          b.setAttribute('aria-pressed', String(now[part] === name));
          return b;
        }));
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', t('key.' + part));
        return group;
      };
      bar = el('div', { class: 'pen-bar tools' },
        el('div', { class: 'pen-row' }, fold('lamp'), fold('cap'), button('write', { class: 'btn small quiet', disabled: closed, onclick: openWrite }, t('key.write')), button('close', { class: 'btn small go', onclick: closeUp }, t('key.close'))));
      if (reduced || unfolded === 'lamp') bar.append(row('lamp', LAMPS));
      if (reduced || unfolded === 'cap') bar.append(row('cap', CAPS));
    } else {
      const left = clamp(1 - used() / INK, 0, 1);
      const dots = [...COLORS, null].map((hex, i) => {
        const b = button('color.' + i, { class: hex ? 'pen-dot' : 'pen-dot key', onclick: () => { color = i; if (hex) sfx.uncap(); else sfx.click(); showBar(); } });
        if (hex) b.style.setProperty('--c', hex);
        b.setAttribute('aria-label', t('pen.color.' + i));
        b.setAttribute('aria-pressed', String(i === color));
        return b;
      });
      const level = el('i', {});
      level.style.width = `${left * 100}%`;
      level.style.background = COLORS[color] || '#B9892A';
      const meter = el('div', { class: 'pen-ink' }, level);
      meter.setAttribute('role', 'img');
      meter.setAttribute('aria-label', t('pen.ink', { n: Math.round(left * 100) }));
      bar = el('div', { class: 'pen-bar tools' },
        el('div', { class: 'pen-row' }, ...dots, meter),
        el('div', { class: 'pen-row' },
          button('undo', { class: 'btn small quiet', disabled: !mine.length, onclick: undo }, t('pen.undo')),
          button('clear', { class: 'btn small quiet', disabled: !mine.length, onclick: wipe }, t('pen.clear')),
          button('done', { class: 'btn small go', onclick: closeWrite }, t('pen.done'))),
        el('p', { class: 'pen-note' }, t('pen.rule')));
    }
    tray.append(bar);
    const next = held && bar.querySelector(`[data-k="${held}"]:not(:disabled)`);
    if (held) (next || bar.querySelector('button:not(:disabled)')).focus({ preventScroll: true });
  }
  // A door that will not open: it rattles, and says why.
  function refuse(key) { toy.back.rattle(); buzz('no'); sfx.locked(); say(key); }
  // With reduced motion the machine jumps from one view to the next, so the picture fades across the jump.
  async function across(move) {
    if (!reduced) return move();
    frame.classList.add('swap');
    await new Promise((r) => setTimeout(r, 160));
    try { return await move(); } finally { frame.classList.remove('swap'); }
  }
  let opening = false;
  // step: put the key in the lock and stop there, as a tap on the keyhole does. Otherwise open it in one go.
  async function openBack(step) {
    if (opening || stage !== 'shut' || g.isBusy()) return;
    if (closed) return refuse('key.closed');
    opening = true;
    try {
      frame.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      if (!(await fetchWorks())) return refuse('key.stuck');
      if (g.isBusy()) return;
      await across(() => (step ? toy.back.key() : toy.back.open()));
    } finally { opening = false; }
  }
  function closeUp() { sfx.press(); return across(() => toy.back.close()); }
  // Without a key the door only rattles. Nothing says how to get one.
  toy.on('keyhole', () => { if (g.isBusy()) return; if (hasKey) openBack(!reduced); else refuse('key.locked'); });
  toy.on('back', (what) => {
    if (what === 'key') { sfx.click(); buzz('tick'); return; }
    if (what === 'latch') { sfx.latch(); sfx.knock(); buzz('thud'); return; }
    if (what === 'open') { stage = 'open'; unfolded = ''; loadNotes(); sfx.flap(); showBar(); return; }
    // Shut again: a note in progress is sent, and a change the machine was too busy for gets its second try.
    const wrote = stage === 'writing';
    stage = 'shut';
    live = null;
    frame.classList.remove('inking');
    showBar();
    if (wrote && dirty) saveNote();
    for (const part of Object.keys(again)) { const value = again[part]; delete again[part]; send(part, value, true); }
  });
  toy.on('inside', (what) => { if (what === 'shut') closeUp(); else if (what === 'door' && stage === 'open' && !closed) openWrite(); });
  toy.on('lift', () => { sfx.tap(); buzz('tap'); });
  toy.on('pull', () => { sfx.uncap(); buzz('tick'); });
  toy.on('home', () => { sfx.flick(); showBar(); });
  toy.on('works', (what) => {
    buzz(what === 'bell' || what === 'coin' ? 'coin' : 'tap');
    if (what === 'coin') sfx.ting(0.9); else if (what === 'bell') sfx.bell(); else if (what === 'cap') sfx.spring(); else if (what === 'rim') sfx.ting(0.2); else sfx.tick();
  });
  toy.on('face', () => showBar());

  // ---------- writing ----------
  let dirty = false;
  async function openWrite() {
    if (stage !== 'open' || closed) return;
    stage = 'writing';
    loadNotes();
    sfx.uncap();
    showBar();
    await across(() => toy.back.view('door'));
    if (stage !== 'writing') return;
    toy.setInk(true);
    frame.classList.add('inking');
  }
  async function closeWrite() {
    if (stage !== 'writing') return;
    stage = 'open';
    live = null;
    toy.setInk(false);
    frame.classList.remove('inking');
    showBar();
    if (dirty) saveNote();
    await across(() => toy.back.view('bay'));
  }
  async function saveNote(quiet) {
    dirty = false;
    const kept = store.get('gs:note') || {};
    store.set('gs:note', { ...kept, s: mine, unsent: true });
    try {
      const res = await fetch('/api/santa', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'door', id: kept.id, secret: kept.secret, strokes: mine }) });
      const out = await res.json();
      if (!res.ok) throw new Error('refused');
      store.set('gs:note', { id: out.id || null, secret: out.secret || kept.secret || null, s: mine });
      if (mine.length && !quiet) { sfx.chime(); say('pen.saved'); }
    } catch {
      dirty = true; // kept on this device; sent again the next time they press Done or open the page
      if (!quiet) say('pen.local');
    }
  }
  function undo() { if (!mine.length) return; mine = mine.slice(0, -1); dirty = true; sfx.erase(); paint(); showBar(); }
  function wipe() { if (!mine.length) return; mine = []; dirty = true; sfx.erase(); paint(); showBar(); }
  let lastSqueak = 0;
  let dryAt = 0;
  // The marker runs dry; the key has no ink to run out of. Both count toward what one note can hold.
  const full = () => { if (Date.now() - dryAt > 1500) { dryAt = Date.now(); sfx.dry(); say(color === SCRATCH ? 'pen.full' : 'pen.dry'); } };
  toy.on('ink', (e) => {
    if (stage !== 'writing') return;
    if (e.phase === 'end') {
      if (live && live.pts.length >= 2) {
        if (live.pts.length === 2) live.pts.push(live.pts[0], live.pts[1]);
        mine = [...mine, pack(live.color, live.pts)];
        dirty = true;
        showBar();
      }
      live = null;
      return;
    }
    const x = Math.round(clamp(e.x, 0, 1) * 255);
    const y = Math.round(clamp(e.y, 0, 1) * 255);
    if (e.phase === 'start') {
      live = null;
      if (mine.length >= MAX_STROKES || used() >= INK) return full();
      live = { color, pts: [x, y], spent: used() };
      toy.board.touch((c) => trace(c, color, [x, y, x, y]));
      return;
    }
    if (!live) return;
    const n = live.pts.length;
    const step = Math.hypot((x - live.pts[n - 2]) * BW / 255, (y - live.pts[n - 1]) * BH / 255);
    if (step < 2.5) return;
    if (live.spent + step > INK) { dryAt = 0; full(); mine = [...mine, pack(live.color, live.pts.length === 2 ? [...live.pts, ...live.pts] : live.pts)]; dirty = true; live = null; showBar(); return; }
    live.spent += step;
    toy.board.touch((c) => trace(c, live.color, [live.pts[n - 2], live.pts[n - 1], x, y]));
    live.pts.push(x, y);
    const now = performance.now();
    if (now - lastSqueak > 60) { lastSqueak = now; if (live.color === SCRATCH) { sfx.scrape(clamp(step / 18, 0, 1)); buzz('glass'); } else sfx.scribble(clamp(step / 18, 0, 1)); }
    if (live.pts.length >= MAX_POINTS * 2) { // a very long line: bank it and carry on from the same spot
      mine = [...mine, pack(live.color, live.pts)];
      live = { color: live.color, pts: [x, y], spent: live.spent };
      if (mine.length >= MAX_STROKES) live = null;
    }
  });

  // ---------- the stray token ----------
  let coin = null;
  let jolts = [];
  const mayGive = () => !coin && !hasKey && stage === 'shut' && !g.isBusy() && toy.facing() === 'front' && !document.hidden;
  g.tiltFans.push({
    shake(x, y, force) {
      if (coin) coin.kick(-x * 22, y * 22);
      // Three hard shakes inside a few seconds, and the machine gives up a token.
      const now = performance.now();
      if (force < 17 || (jolts.length && now - jolts[jolts.length - 1] < 280)) return;
      jolts = [...jolts.filter((at) => now - at < 3500), now];
      if (jolts.length < 3 || !mayGive()) return;
      jolts = [];
      spill();
    },
    lean(x, y) { if (coin) coin.pull(x, y); },
  });
  // The quiet second way, for a mouse, a finger on a tablet, or anyone who does not shake their phone: the coin
  // return, pressed five times in a row, gives up the same token. (With a token of your own in the machine, the
  // button hands that one back instead, as it always has.)
  let presses = [];
  toy.on('fidget', (part) => {
    if (part !== 'return') { presses = []; return; }
    const now = performance.now();
    presses = [...presses.filter((at) => now - at < 4000), now];
    if (presses.length < 5 || !mayGive()) return;
    presses = [];
    spill();
  });
  async function spill() {
    coin = { kick() {}, pull() {} }; // holds the place while the token is still inside the machine
    buzz('out');
    const at = await toy.spit();
    coin = makeCoin(at.x + scrollX, at.y + scrollY);
  }
  function makeCoin(x0, y0) {
    const R = 17;
    const btn = el('button', { class: 'stray', type: 'button' });
    btn.setAttribute('aria-label', t('egg.coin'));
    document.body.append(btn);
    const pos = { x: x0, y: y0 };
    const vel = { x: 150 + Math.random() * 120, y: -240 };
    const down = { x: 0, y: 1 };
    let turn = 0, raf = 0, last = 0, still = 0, held = null, gone = false, boxes = [], boxesAt = 0;
    const place = () => { btn.style.transform = `translate3d(${pos.x - R}px,${pos.y - R}px,0) rotate(${turn}rad)`; };
    function hit(nx, ny, deep, node) {
      pos.x += nx * deep;
      pos.y += ny * deep;
      const vn = vel.x * nx + vel.y * ny;
      if (vn >= 0) return;
      vel.x -= 1.5 * vn * nx;
      vel.y -= 1.5 * vn * ny;
      if (-vn > 170) g.bump(node, Math.min(1, -vn / 900), 'ting');
    }
    function step(dt) {
      vel.x = (vel.x + down.x * 1900 * dt) * 0.997;
      vel.y += down.y * 1900 * dt;
      pos.x += vel.x * dt;
      pos.y += vel.y * dt;
      const W = document.documentElement.clientWidth;
      const H = document.documentElement.scrollHeight;
      let touching = false;
      for (const [on, nx, ny, deep] of [[pos.x < R, 1, 0, R - pos.x], [pos.x > W - R, -1, 0, pos.x - W + R], [pos.y > H - R, 0, -1, pos.y - H + R], [pos.y < R, 0, 1, R - pos.y]]) if (on) { hit(nx, ny, deep, null); touching = true; }
      const now = performance.now();
      if (now - boxesAt > 300) { boxesAt = now; boxes = g.solids(true); } // the page changes under it
      for (const box of boxes) {
        const cx = clamp(pos.x, box.left, box.right), cy = clamp(pos.y, box.top, box.bottom);
        const dx = pos.x - cx, dy = pos.y - cy, d = Math.hypot(dx, dy);
        if (d >= R) continue;
        if (d < 0.001) { pos.y = box.top - R; hit(0, -1, 0, box.el); } else hit(dx / d, dy / d, R - d, box.el);
        touching = true;
      }
      turn += (vel.x / R) * dt;
      return touching;
    }
    function tick(now) {
      raf = 0;
      if (gone || held) return;
      const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
      last = now;
      const touching = step(dt / 2) | step(dt / 2);
      still = touching && Math.hypot(vel.x, vel.y) < 16 ? still + dt : 0;
      place();
      if (still < 0.5) wake(); // otherwise asleep, and costing nothing, until something moves it
    }
    function wake() { if (!raf && !gone && !held && !reduced && !document.hidden) { if (!last || performance.now() - last > 200) last = performance.now(); raf = requestAnimationFrame(tick); } }
    const stir = () => { still = 0; wake(); };
    addEventListener('resize', stir);
    document.addEventListener('visibilitychange', stir);
    // Catching it: a tap sends it to the slot. Dragging carries it; let go over the machine to drop it in, or anywhere else to throw it.
    const overMachine = (e) => { const r = frame.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; };
    let dragged = false;
    btn.addEventListener('pointerdown', (e) => {
      held = { x: e.clientX, y: e.clientY, ox: pos.x - e.clientX, oy: pos.y - e.clientY, moved: false, at: performance.now(), vx: 0, vy: 0 };
      try { btn.setPointerCapture(e.pointerId); } catch {}
      btn.classList.add('held');
    });
    btn.addEventListener('pointermove', (e) => {
      if (!held) return;
      if (!held.moved && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 8) return;
      held.moved = true;
      const now = performance.now();
      const dt = Math.max(0.008, (now - held.at) / 1000);
      const nx = e.clientX + held.ox, ny = e.clientY + held.oy;
      held.vx = held.vx * 0.5 + ((nx - pos.x) / dt) * 0.5;
      held.vy = held.vy * 0.5 + ((ny - pos.y) / dt) * 0.5;
      held.at = now;
      pos.x = nx;
      pos.y = ny;
      place();
    });
    const drop = (e) => {
      if (!held) return;
      const h = held;
      held = null;
      btn.classList.remove('held');
      if (!h.moved) return; // a plain tap: the click below takes it
      dragged = true;
      setTimeout(() => { dragged = false; }, 0);
      if (e.type === 'pointerup' && overMachine(e)) return insert();
      vel.x = clamp(h.vx, -1600, 1600);
      vel.y = clamp(h.vy, -1600, 1600);
      stir();
    };
    btn.addEventListener('pointerup', drop);
    btn.addEventListener('pointercancel', drop);
    btn.addEventListener('click', () => { if (!dragged) insert(); });
    async function insert() {
      if (gone) return;
      if (g.isBusy() || stage !== 'shut' || toy.facing() !== 'front') { vel.y = -420; sfx.ting(0.4); return stir(); } // the machine is busy: it hops out of your fingers
      gone = true;
      cancelAnimationFrame(raf);
      removeEventListener('resize', stir);
      document.removeEventListener('visibilitychange', stir);
      await g.flyToSlot(btn);
      btn.remove();
      coin = null;
      fetchWorks(); // the key is on its way out: so are the works, to be there before the door is asked for
      const choice = await g.play({ color: '#3B1F47', egg: true, viaDrag: true });
      if (!choice) return; // the machine was busy after all: no capsule, no key
      hasKey = true;
      store.set('gs:pen', 1);
      store.set('gs:key', 1);
      showBar();
      if (choice === 'go') openBack();
    }
    place();
    stir();
    if (reduced) place();
    return {
      kick(x, y) { if (held || gone) return; vel.x = clamp(vel.x + x, -1500, 1500); vel.y = clamp(vel.y + y, -1500, 1500); stir(); },
      pull(x, y) { const nx = clamp(x, -1.5, 1.5), ny = clamp(y, -1.5, 1.5); if (Math.abs(nx - down.x) + Math.abs(ny - down.y) > 0.06) { down.x = nx; down.y = ny; stir(); } },
      relabel() { btn.setAttribute('aria-label', t('egg.coin')); },
    };
  }

  g.onLang(() => { showBar(); if (coin && coin.relabel) coin.relabel(); });
  showBar();
  readLook();
  // Somebody who found the marker before there was a key has the key now, and is told so once.
  if (hasKey && store.get('gs:key') !== 1) { store.set('gs:key', 1); say('key.new'); }
  if ((store.get('gs:note') || {}).unsent) saveNote(true); // a note that never reached the door gets another try
}
window.GachaEgg = { start, pack, unpack };
})();
