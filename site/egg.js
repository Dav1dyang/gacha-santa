// Gacha Santa, the hidden part. Nothing on the page mentions any of it.
//   1. Turn the machine around (drag it sideways) and its back is a note board that everyone shares.
//   2. On a phone with tilt on, three hard shakes knock a stray token out of the coin return. It rolls
//      loose over the page, off whatever it meets. Catch it and it goes in the slot.
//   3. The capsule it buys holds a paint marker. With the marker you can write one note on the board.
// play.js starts this once the 3D machine is running, and hands over what it needs.
(() => {
'use strict';
const COLORS = ['#29204D', '#C22F3B', '#176E4A', '#4F6BD8']; // ink, red, green, blue: all read on the cream board
const NIB = 6; // line width on the board, in board pixels
const INK = 6000; // how much line one marker holds, in board pixels
const MAX_STROKES = 40;
const MAX_POINTS = 150; // per line; a longer line carries on as a new one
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
  if (typeof line !== 'string' || !/^[0-3][A-Za-z0-9_-]{6,}$/.test(line)) return null;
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
  const say = (key) => {
    document.querySelectorAll('.toast').forEach((n) => n.remove());
    const n = el('div', { class: 'toast' }, t(key));
    n.setAttribute('role', 'status');
    document.body.append(n);
    setTimeout(() => n.remove(), 3200);
  };

  // ---------- the board ----------
  let others = []; // other people's notes, oldest first: arrays of lines
  let mine = (store.get('gs:note') || {}).s || []; // this device's own note, as packed lines
  let live = null; // the line being drawn right now: { color, pts }
  function trace(c, color, pts) {
    c.strokeStyle = COLORS[color] || COLORS[0];
    c.lineWidth = NIB;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    const x = (i) => pts[i] * BW / 255, y = (i) => pts[i + 1] * BH / 255;
    c.moveTo(x(0), y(0));
    if (pts.length === 4 && pts[0] === pts[2] && pts[1] === pts[3]) c.lineTo(x(0) + 0.01, y(0)); // a dot
    for (let i = 2; i < pts.length - 2; i += 2) c.quadraticCurveTo(x(i), y(i), (x(i) + x(i + 2)) / 2, (y(i) + y(i + 2)) / 2); // rounded corners, like a felt tip
    c.lineTo(x(pts.length - 2), y(pts.length - 2));
    c.stroke();
  }
  function paint() {
    toy.board.paint((c) => {
      // Older notes fade, like marker on a machine that has been wiped down a few times.
      others.forEach((note, i) => {
        c.globalAlpha = others.length < 2 ? 0.85 : 0.3 + 0.55 * (i / (others.length - 1));
        for (const line of note) { const s = unpack(line); if (s) trace(c, s.color, s.pts); }
      });
      c.globalAlpha = 1;
      for (const line of mine) { const s = unpack(line); if (s) trace(c, s.color, s.pts); }
    });
  }
  let fetched = 0;
  async function loadWall(force) {
    if (!force && Date.now() - fetched < 30000) return;
    fetched = Date.now();
    try {
      const res = await fetch('/api/santa?wall=1');
      const out = await res.json();
      const myId = (store.get('gs:note') || {}).id;
      others = (out.notes || []).filter((n) => n.id !== myId).map((n) => n.s);
      paint();
    } catch {}
  }
  paint();
  toy.on('face', (side) => { buzz(14); sfx.swivel(); if (side === 'back') loadWall(); else if (drawing) closeDraw(); showPen(); });

  // ---------- the marker ----------
  let hasPen = store.get('gs:pen') === 1;
  let drawing = false;
  let bar = null; // what sits under the machine: the marker button, or the drawing tools
  let color = 0;
  const used = () => mine.reduce((sum, line) => sum + lengthOf((unpack(line) || { pts: [] }).pts), 0);
  function showPen() {
    if (bar) { bar.remove(); bar = null; }
    tray.classList.toggle('has-pen', hasPen); // the tilt button makes room: one line, side by side with the marker
    tray.classList.toggle('writing', drawing);
    if (!hasPen) return;
    if (!drawing) {
      const back = toy.facing() === 'back';
      bar = el('div', { class: 'pen-bar' }, el('button', { class: 'pen-chip', type: 'button', onclick: () => { sfx.press(); if (back) toy.face('front'); else openDraw(); } }, el('i', { class: 'pen-art small' }), t(back ? 'pen.front' : 'pen.open')));
      if (back) bar.prepend(el('button', { class: 'pen-chip', type: 'button', onclick: () => { sfx.press(); openDraw(); } }, el('i', { class: 'pen-art small' }), t('pen.write')));
    } else {
      const left = clamp(1 - used() / INK, 0, 1);
      const dots = COLORS.map((hex, i) => {
        const b = el('button', { class: 'pen-dot', type: 'button', onclick: () => { color = i; sfx.uncap(); showPen(); } });
        b.style.setProperty('--c', hex);
        b.setAttribute('aria-label', t('pen.color.' + i));
        b.setAttribute('aria-pressed', String(i === color));
        return b;
      });
      const level = el('i', {});
      level.style.width = `${left * 100}%`;
      level.style.background = COLORS[color];
      const meter = el('div', { class: 'pen-ink' }, level);
      meter.setAttribute('role', 'img');
      meter.setAttribute('aria-label', t('pen.ink', { n: Math.round(left * 100) }));
      bar = el('div', { class: 'pen-bar tools' },
        el('div', { class: 'pen-row' }, ...dots, meter),
        el('div', { class: 'pen-row' },
          el('button', { class: 'btn small quiet', type: 'button', disabled: !mine.length, onclick: undo }, t('pen.undo')),
          el('button', { class: 'btn small quiet', type: 'button', disabled: !mine.length, onclick: wipe }, t('pen.clear')),
          el('button', { class: 'btn small go', type: 'button', onclick: closeDraw }, t('pen.done'))),
        el('p', { class: 'pen-note' }, t('pen.rule')));
    }
    tray.append(bar);
  }
  let dirty = false;
  async function openDraw() {
    if (drawing || g.isBusy()) return;
    drawing = true;
    frame.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
    loadWall();
    sfx.uncap();
    await toy.face('back', true);
    if (!drawing) return;
    toy.setInk(true);
    frame.classList.add('inking');
    showPen();
  }
  function closeDraw() {
    if (!drawing) return;
    drawing = false;
    live = null;
    toy.setInk(false);
    frame.classList.remove('inking');
    if (toy.facing() === 'back') toy.face('back', false); // step back to look at it
    showPen();
    if (dirty) saveNote();
  }
  async function saveNote(quiet) {
    dirty = false;
    const kept = store.get('gs:note') || {};
    store.set('gs:note', { ...kept, s: mine, unsent: true });
    try {
      const res = await fetch('/api/santa', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'wall', id: kept.id, secret: kept.secret, strokes: mine }) });
      const out = await res.json();
      if (!res.ok) throw new Error('refused');
      store.set('gs:note', { id: out.id || null, secret: out.secret || kept.secret || null, s: mine });
      if (mine.length && !quiet) { sfx.chime(); say('pen.saved'); }
    } catch {
      dirty = true; // kept on this device; sent again the next time they press Done or open the page
      if (!quiet) say('pen.local');
    }
  }
  function undo() { if (!mine.length) return; mine = mine.slice(0, -1); dirty = true; sfx.erase(); paint(); showPen(); }
  function wipe() { if (!mine.length) return; mine = []; dirty = true; sfx.erase(); paint(); showPen(); }
  let lastSqueak = 0;
  let dryAt = 0;
  toy.on('ink', (e) => {
    if (!drawing) return;
    if (e.phase === 'end') {
      if (live && live.pts.length >= 2) {
        if (live.pts.length === 2) live.pts.push(live.pts[0], live.pts[1]);
        mine = [...mine, pack(live.color, live.pts)];
        dirty = true;
        showPen();
      }
      live = null;
      return;
    }
    const x = Math.round(clamp(e.x, 0, 1) * 255);
    const y = Math.round(clamp(e.y, 0, 1) * 255);
    if (e.phase === 'start') {
      live = null;
      if (mine.length >= MAX_STROKES || used() >= INK) { if (Date.now() - dryAt > 1500) { dryAt = Date.now(); sfx.dry(); say('pen.dry'); } return; }
      live = { color, pts: [x, y], spent: used() };
      toy.board.touch((c) => trace(c, color, [x, y, x, y]));
      return;
    }
    if (!live) return;
    const n = live.pts.length;
    const step = Math.hypot((x - live.pts[n - 2]) * BW / 255, (y - live.pts[n - 1]) * BH / 255);
    if (step < 2.5) return;
    if (live.spent + step > INK) { sfx.dry(); say('pen.dry'); mine = [...mine, pack(live.color, live.pts.length === 2 ? [...live.pts, ...live.pts] : live.pts)]; dirty = true; live = null; showPen(); return; }
    live.spent += step;
    toy.board.touch((c) => trace(c, live.color, [live.pts[n - 2], live.pts[n - 1], x, y]));
    live.pts.push(x, y);
    const now = performance.now();
    if (now - lastSqueak > 60) { lastSqueak = now; sfx.scribble(clamp(step / 18, 0, 1)); }
    if (live.pts.length >= MAX_POINTS * 2) { // a very long line: bank it and carry on from the same spot
      mine = [...mine, pack(live.color, live.pts)];
      live = { color: live.color, pts: [x, y], spent: live.spent };
      if (mine.length >= MAX_STROKES) live = null;
    }
  });

  // ---------- the stray token ----------
  let coin = null;
  let jolts = [];
  g.tiltFans.push({
    shake(x, y, force) {
      if (coin) coin.kick(-x * 22, y * 22);
      // Three hard shakes inside a few seconds, and the machine gives up a token.
      const now = performance.now();
      if (force < 17 || (jolts.length && now - jolts[jolts.length - 1] < 280)) return;
      jolts = [...jolts.filter((at) => now - at < 3500), now];
      if (jolts.length < 3 || coin || hasPen || drawing || g.isBusy() || toy.facing() !== 'front' || document.hidden) return;
      jolts = [];
      spill();
    },
    lean(x, y) { if (coin) coin.pull(x, y); },
  });
  async function spill() {
    coin = { kick() {}, pull() {} }; // holds the place while the token is still inside the machine
    buzz([20, 30, 20]);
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
      if (g.isBusy() || drawing || toy.facing() !== 'front') { vel.y = -420; sfx.ting(0.4); return stir(); } // the machine is busy: it hops out of your fingers
      gone = true;
      cancelAnimationFrame(raf);
      removeEventListener('resize', stir);
      document.removeEventListener('visibilitychange', stir);
      await g.flyToSlot(btn);
      btn.remove();
      coin = null;
      const choice = await g.play({ color: '#3B1F47', egg: true, viaDrag: true });
      if (!choice) return; // the machine was busy after all: no capsule, no marker
      hasPen = true;
      store.set('gs:pen', 1);
      showPen();
      if (choice === 'go') openDraw();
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

  g.onLang(() => { showPen(); if (coin && coin.relabel) coin.relabel(); });
  showPen();
  if ((store.get('gs:note') || {}).unsent) saveNote(true); // a note that never reached the board gets another try
  if (toy.facing() === 'back') loadWall();
}
window.GachaEgg = { start, pack, unpack };
})();
