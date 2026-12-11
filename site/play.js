// Gacha Santa, the play layer: loads the 3D machine, feeds it phone tilt, shakes, sound and haptics,
// makes the token people drop in the coin slot, and runs the reveal. app.js tells it how many capsules to hold and when to play.
(() => {
'use strict';
const t = window.t;
const COLORS = ['#F59AB9', '#FAD86F', '#80BDFB', '#80DAAC', '#BD9FF2', '#F9A870'];
const $ = (s, r = document) => r.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touchy = matchMedia('(pointer: coarse)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const frame = $('#machine');
// One row under the machine for the small things that come and go: the tilt button, and the marker for those who have it.
const tray = document.createElement('div');
tray.className = 'tray';
frame.after(tray);
const canvas = $('#toy');
const stage = $('#stage');

// ---------- phone buzz ----------
// One small vocabulary for the whole page, so a button and the machine feel like parts of the same toy.
// Lengths are in milliseconds; a list is buzz, pause, buzz. Android browsers buzz. iPhones do not offer this
// to web pages and computers ignore it, so nothing here may ever be the only sign that something happened.
const FEEL = {
  glass: 5, // a fingernail on the window
  tick: 6, // one tooth of the ratchet
  tap: 8, // a button, a poke, a name
  knock: 10, // knuckles on the body
  press: 12, // the big capsule giving a little
  turn: 14, // the machine swinging round
  coin: 18, // the token going in
  thud: 30, // a capsule landing
  yes: [10, 40, 10], // it worked
  no: [18, 40, 18], // it did not: the handle is locked, or the request was refused
  gone: [24, 50, 12], // something was let go: left, removed, forgotten
  out: [20, 30, 20], // the machine hands something back
  draw: [12, 34, 12, 34, 12, 70, 36], // names are drawn: three teeth of the ratchet, then the drop
  reveal: [40, 60, 90], // the capsule opens
};
// A new buzz cancels the one that is playing. So a buzz in progress only gives way to a longer one:
// a button tick never cuts the reveal short. Only ever called from something the person just did.
let buzzEnds = 0;
let buzzSize = 0;
let touched = false;
['pointerdown', 'keydown'].forEach((ev) => addEventListener(ev, (e) => { if (e.isTrusted) touched = true; }, { capture: true, passive: true }));
function buzz(name) {
  const pattern = FEEL[name];
  if (!pattern || !navigator.vibrate) return;
  // Browsers refuse to buzz before the first tap, and say so in the console. Do not ask. A browser that cannot
  // say whether it has been touched is taken at its first real press instead.
  const seen = navigator.userActivation;
  if (seen ? !seen.hasBeenActive : !touched) return;
  const size = Array.isArray(pattern) ? pattern.reduce((a, b) => a + b, 0) : pattern;
  const now = performance.now();
  if (now < buzzEnds && size <= buzzSize) return;
  buzzEnds = now + size;
  buzzSize = size;
  try { navigator.vibrate(pattern); } catch {}
}

function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') n.className = v;
    else n[k] = v;
  }
  n.append(...kids);
  return n;
}

// ---------- sound: synthesized effects from sound.js, no audio files ----------
let muted = false;
try { muted = localStorage.getItem('gs:mute') === '1'; } catch {}
let actx = null;
let kit = null;
// Phones only start audio from a tap, so the first sound made during one wakes it up.
function sound(name, arg) {
  if (muted) return;
  try {
    if (!actx) { actx = new (window.AudioContext || window.webkitAudioContext)(); kit = window.GachaSound.make(actx); }
    if (actx.state === 'suspended') actx.resume();
    kit[name](arg);
  } catch {}
}
const sfx = new Proxy({}, { get: (_, name) => (arg) => sound(name, arg) }); // sfx.coin(), sfx.clack(0.4), ... one for every effect in sound.js
const soundBtn = $('#sound');
function showSound() {
  if (!soundBtn) return;
  soundBtn.setAttribute('aria-pressed', String(!muted));
  soundBtn.setAttribute('aria-label', t(muted ? 'nav.sound.off' : 'nav.sound.on'));
}
if (soundBtn) {
  soundBtn.addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem('gs:mute', muted ? '1' : '0'); } catch {}
    showSound();
    sfx.press();
  });
}
showSound();
// Everything on the page that looks pressable answers the finger: a soft press to hear, a small one to feel.
document.addEventListener('click', (e) => {
  if (!e.target.closest) return;
  if (e.target.closest('button, summary, a.btn, a.link, .tools a, .parties li > a')) buzz('tap');
  if (e.target.closest('.btn')) sfx.press();
}, true);

// ---------- the 3D machine, loaded after the page has painted ----------
// Until it arrives, and on devices without WebGL, a still picture of the machine stands in
// and the reveal runs from the button alone.
let toy = null;
let shown = 0;
let away = []; // whose capsules have already come out
let onTurn = null;
let waiting = false; // true while this person still has a token to drop in
let onLocked = null;
let token = null; // the token button currently on the page, if any
let makeLoose = null; // builds the capsule that rolls loose over the page (made on first use)
let loose = null;
let releaseHolds = () => {}; // lets the machine draw again no matter what was holding it still
let noHolds = false; // the machine is on its way round to take a token: it is not held still, even off screen
let cancelTurn = null; // set while a token is in and the handle has not been turned: calling it hands the token back
const labels = () => ({ sign: t('machine.plate'), price: t('machine.price'), rule: t('machine.rule') });
const describe = () => { const n = Math.max(0, shown - away.length); canvas.setAttribute('aria-label', n ? t('machine.count', { n }) : t('machine.label')); };
async function loadToy() {
  try {
    const probe = document.createElement('canvas');
    if (!probe.getContext('webgl2')) return; // the renderer needs WebGL 2: without it, nothing is fetched
    // The code and the models are fetched side by side. If either fails, the still picture stays.
    const models = fetch('/models.glb').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
    const mod = await import('/toy3d.js');
    await mod.loadModels(await models);
    // ?bare draws the machine without its floor shadow; tools/render-assets.cjs uses it for the still poster.
    const ask = new URLSearchParams(location.search);
    toy = mod.createToy(canvas, { reduced, labels: labels(), bare: ask.has('bare'), fixedRes: ask.has('bare') || ask.has('crisp') });
    makeLoose = mod.createLoose;
    toy.setCount(shown, false, away);
    toy.setMode(waiting ? 'locked' : 'free');
    toy.on('turn', (gain) => { if (onTurn) onTurn(gain); });
    toy.on('detent', () => { buzz('tick'); sfx.tick(); });
    toy.on('poke', () => { buzz('tap'); sfx.tap(); });
    toy.on('coin', () => { buzz('coin'); sfx.coin(); });
    toy.on('clack', (strength) => sfx.clack(strength));
    toy.on('thud', () => { buzz('thud'); sfx.drop(); }); // the capsule lands in the doorway
    toy.on('glass', () => { buzz('glass'); sfx.glass(); });
    toy.on('body', () => { buzz('knock'); sfx.knock(); });
    // A locked handle only rattles: remind them where the token goes.
    toy.on('locked', () => { buzz('no'); sfx.locked(); if (onLocked) onLocked(); });
    // The small parts answer a tap. Tapping the slot while a token is waiting drops it in.
    toy.on('fidget', (part) => {
      buzz('tap');
      if (part === 'slot' && token && !busy) return token.go(false);
      if (part === 'return' && cancelTurn) return cancelTurn(); // the return button really does return the token
      // The coin return clicks the way its cap would: the cap is one of the two things everybody shares (egg.js).
      if (part === 'return') return sfx[{ dome: 'spring', star: 'ting', heart: 'flick', square: 'click', dish: 'knock' }[toy.look().cap] || 'spring']();
      sfx[{ hat: 'jingle', door: 'flap', lock: 'latch', lamp: 'beep', sticker: 'flick', card: 'whoosh' }[part] || 'click']();
    });
    toy.on('face', () => { buzz('turn'); sfx.swivel(); });
    frame.classList.add('live');
    // Drawing 3D competes with everything else a phone is doing. The machine holds still while someone types,
    // while the page is scrolling, and whenever it is off screen or the tab is in the background.
    const holds = new Set();
    const hold = (why, on) => { if (on && !busy && !noHolds) holds.add(why); else holds.delete(why); toy.setPaused(holds.size > 0); };
    releaseHolds = () => { holds.clear(); toy.setPaused(false); };
    const typing = (e) => e.target && e.target.tagName === 'INPUT' && !e.target.readOnly;
    document.addEventListener('focusin', (e) => { if (typing(e)) hold('typing', true); });
    document.addEventListener('focusout', (e) => { if (typing(e)) hold('typing', false); });
    if (typing({ target: document.activeElement })) hold('typing', true);
    let scrollEnd = 0;
    addEventListener('scroll', () => {
      hold('scroll', true);
      clearTimeout(scrollEnd);
      scrollEnd = setTimeout(() => hold('scroll', false), 140);
    }, { passive: true });
    if (window.IntersectionObserver) new IntersectionObserver((seen) => hold('away', !seen[seen.length - 1].isIntersecting)).observe(frame);
    document.addEventListener('visibilitychange', () => hold('hidden', document.hidden));
    offerTilt();
    // The hidden parts (the door on the back, what is behind it, and how to get its key) load last and are never needed.
    const more = document.createElement('script');
    more.src = '/egg.js';
    more.onload = () => { try { window.GachaEgg.start({ toy, frame, tray, t, el, sfx, buzz, reduced, isBusy: () => busy, play, solids, bump, flyToSlot, tiltFans, onLang: window.GS.onLang, loadWorks: mod.loadWorks }); } catch {} };
    document.head.append(more);
  } catch {
    toy = null;
  }
}
if (window.requestIdleCallback) requestIdleCallback(loadToy, { timeout: 1200 });
else setTimeout(loadToy, 150);

// count: people in the party. gone: the places (in the list of names) of those who have opened their capsule;
// their capsules have left the machine.
function setCount(count, animate, gone = []) {
  const grew = count > shown;
  shown = count;
  away = gone;
  describe();
  if (!toy) return;
  toy.setCount(count, animate, gone);
  if (animate && grew) sfx.drop();
}
// One capsule jumps, so people can see which capsule is whose.
function hop(i) {
  if (toy) toy.hop(i);
  sfx.tap();
  buzz('tap');
}

// ---------- phone motion ----------
// Tilt: the capsules fall toward whichever way the phone is leaning, and a shake throws them around.
const DM = window.DeviceMotionEvent;
const mustAsk = Boolean(DM) && typeof DM.requestPermission === 'function';
let tiltOn = false;
let upSign = 0;
let chip = null;
const lean = { x: 0, y: 1, z: 0 }; // which way is down, smoothed, in g
const still = { x: 0, y: 0, z: 0 }; // a slow average, for phones that only report movement with gravity mixed in
let tiltAt = 0;
let shakeAt = 0;
const tiltFans = []; // others who want to know which way is down, and when the phone is shaken
function onTilt(e) {
  const g = e.accelerationIncludingGravity;
  if (!g || g.x == null || !toy) return;
  if (screen.orientation && screen.orientation.angle) return;
  if (!upSign) {
    // Phones disagree on the sign of this reading. Whichever way is down when we first look, call that down.
    if (Math.abs(g.y) < 4) return;
    upSign = g.y > 0 ? 1 : -1;
  }
  const now = performance.now();
  // A shake: movement with gravity taken out. It throws the capsules around inside the machine.
  let a = e.acceleration;
  for (const k of ['x', 'y', 'z']) still[k] += ((g[k] || 0) - still[k]) * 0.08;
  if (!a || a.x == null) a = { x: g.x - still.x, y: g.y - still.y, z: (g.z || 0) - still.z };
  const force = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
  if (force > 6 && now - shakeAt > 50) {
    shakeAt = now;
    toy.shake(a.x || 0, a.y || 0, a.z || 0);
    for (const fan of tiltFans) if (fan.shake) fan.shake(a.x || 0, a.y || 0, force);
  }
  // The lean: thirty readings a second is plenty, smoothed so a trembling hand does not keep everything awake.
  if (now - tiltAt < 33) return;
  tiltAt = now;
  const k = upSign / 9.8;
  lean.x += (-g.x * k - lean.x) * 0.4;
  lean.y += (g.y * k - lean.y) * 0.4;
  lean.z += (-(g.z || 0) * k - lean.z) * 0.4;
  toy.setGravity(lean.x, lean.y, lean.z);
  if (loose && loose.out) loose.setGravity(lean.x, lean.y); // the loose capsule rolls the way the phone leans, too
  for (const fan of tiltFans) if (fan.lean) fan.lean(lean.x, lean.y);
}
function startTilt() {
  if (chip && !chip.dataset.said) { chip.remove(); chip = null; }
  if (tiltOn || reduced || !DM) return;
  tiltOn = true;
  addEventListener('devicemotion', onTilt);
}
// The chip under the machine says its piece, then folds away without making the page jump.
function chipSays(key, ms) {
  if (!chip) return;
  const mine = chip;
  if (tray.classList.contains('has-pen')) {
    // The marker shares this row: say it in a passing note instead, so nothing under the machine has to move.
    document.querySelectorAll('.toast').forEach((n) => n.remove());
    const note = el('div', { class: 'toast' }, t(key));
    note.setAttribute('role', 'status');
    document.body.append(note);
    setTimeout(() => note.remove(), ms);
    mine.remove();
    chip = null;
    return;
  }
  mine.dataset.said = key;
  mine.disabled = true;
  mine.classList.add('said');
  mine.replaceChildren(el('span', {}, t(key)));
  setTimeout(() => {
    mine.style.maxHeight = `${mine.offsetHeight}px`;
    void mine.offsetHeight;
    mine.classList.add('gone');
    setTimeout(() => { mine.remove(); if (chip === mine) chip = null; }, 340);
  }, ms);
}
function offerTilt() {
  if (!DM || reduced) return;
  if (!mustAsk) return startTilt();
  // Current phones only share motion after the person agrees, and only ask from a tap.
  // If they already agreed on an earlier visit, start right away; otherwise offer a tap on touch screens.
  try {
    navigator.permissions.query({ name: 'accelerometer' }).then((st) => { if (st.state === 'granted') startTilt(); }).catch(() => {});
  } catch {}
  if (touchy && !tiltOn) {
    // A small phone with a ball rolling inside it shows what the button is for before anyone reads a word.
    chip = el('button', { class: 'tilt', type: 'button' }, el('i', {}), el('span', {}, el('b', {}, t('tilt.title')), el('small', {}, t('tilt.sub'))));
    chip.onclick = async () => {
      let ok = false;
      try { ok = (await DM.requestPermission()) === 'granted'; } catch {}
      if (ok) { chipSays('tilt.on', 2800); startTilt(); sfx.chime(); buzz('yes'); if (toy) toy.jostle(0.8); } else chipSays('tilt.off', 4200);
    };
    tray.prepend(chip);
  }
}
// True only when the phone really reports movement.
async function motionReady() {
  if (reduced || !DM || !toy) return false;
  try {
    if (mustAsk && (await DM.requestPermission()) !== 'granted') return false;
  } catch {
    return false;
  }
  const ok = await new Promise((res) => {
    let done = false;
    const finish = (v) => { if (done) return; done = true; removeEventListener('devicemotion', on); res(v); };
    const on = (e) => { const a = e.accelerationIncludingGravity || e.acceleration; if (a && a.x != null) finish(true); };
    addEventListener('devicemotion', on);
    setTimeout(() => finish(false), 500);
  });
  if (ok) startTilt();
  return ok;
}
// Calls onMove(gain, sideways) for every sensor reading. gain is how much that reading fills a 0..1 meter:
// a firm shake fills it in about a second and a half, a quick twist a little slower. Returns a stop function.
function watchMotion(onMove) {
  let last = 0;
  const rest = { x: 0, y: 0, z: 0 };
  const on = (e) => {
    const now = performance.now();
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
    last = now;
    let a = e.acceleration;
    if (!a || a.x == null) {
      // No gravity-free reading on this phone: subtract a slow running average instead.
      const raw = e.accelerationIncludingGravity || {};
      for (const k of ['x', 'y', 'z']) rest[k] += ((raw[k] || 0) - rest[k]) * 0.1;
      a = { x: (raw.x || 0) - rest.x, y: (raw.y || 0) - rest.y, z: (raw.z || 0) - rest.z };
    }
    const shake = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
    const r = e.rotationRate || {};
    const twist = Math.hypot(r.alpha || 0, r.beta || 0, r.gamma || 0);
    const gain = (clamp(shake - 3, 0, 25) * 0.04 + clamp(twist - 60, 0, 500) * 0.0045) * dt;
    onMove(gain, a.x || 0);
  };
  addEventListener('devicemotion', on);
  return () => removeEventListener('devicemotion', on);
}

// ---------- the token ----------
// A coin with the person's initial on it. Tap it, or drag it onto the machine, and it flies into the coin slot.
let askedMotion = null;
function makeToken(text, label, onInsert) {
  const btn = el('button', { class: 'token', type: 'button' }, el('span', {}, text));
  btn.setAttribute('aria-label', label);
  let start = null;
  let moved = false;
  let used = false;
  const overMachine = (e) => {
    const r = frame.getBoundingClientRect();
    return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
  };
  const rest = () => {
    btn.classList.add('back');
    btn.classList.remove('near');
    btn.style.transform = '';
    setTimeout(() => btn.classList.remove('held', 'back'), 360);
  };
  const go = async (dragged) => {
    if (used || busy) return;
    used = true;
    token = null;
    askedMotion = motionReady(); // phones only let a page ask for motion during a tap, so ask now
    await flyToSlot(btn);
    onInsert(dragged);
  };
  btn.addEventListener('pointerdown', (e) => {
    if (used) return;
    start = { x: e.clientX, y: e.clientY };
    moved = false;
    try { btn.setPointerCapture(e.pointerId); } catch {}
  });
  btn.addEventListener('pointermove', (e) => {
    if (!start || used) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) < 8) return;
    moved = true;
    btn.classList.add('held');
    btn.style.transform = `translate(${dx}px,${dy}px) scale(1.06)`;
    btn.classList.toggle('near', overMachine(e));
  });
  btn.addEventListener('pointerup', (e) => {
    if (!start || used) return;
    start = null;
    if (!moved) return; // a plain tap: the click below handles it
    setTimeout(() => { moved = false; }, 0);
    if (overMachine(e)) go(true); else rest();
  });
  btn.addEventListener('pointercancel', () => { start = null; if (moved && !used) rest(); moved = false; });
  btn.addEventListener('click', () => { if (!moved) go(false); });
  token = { go, nudge: () => { btn.classList.remove('shake'); void btn.offsetWidth; btn.classList.add('shake'); } };
  return btn;
}
async function flyToSlot(btn) {
  // The slot is on the front. Turning to it can mean closing the door on the back first, and a machine that is
  // off screen holds still: so it is let go, and brought into view, before anything waits for it to move.
  if (toy && toy.facing() === 'back') {
    noHolds = true; // scrolled away again while it turns, it still turns: the token is already spent
    releaseHolds();
    const r = frame.getBoundingClientRect();
    if (r.bottom < 60 || r.top > innerHeight - 60) frame.scrollIntoView({ block: 'center' });
    try { await toy.face('front'); } finally { noHolds = false; }
  }
  if (reduced || !toy) { btn.style.visibility = 'hidden'; return; }
  sfx.whoosh();
  let slot = toy.slotPoint();
  if (slot.y < 30 || slot.y > innerHeight - 30) { frame.scrollIntoView({ block: 'center' }); slot = toy.slotPoint(); }
  const r = btn.getBoundingClientRect();
  const now = getComputedStyle(btn).transform;
  const m = new DOMMatrixReadOnly(now === 'none' ? undefined : now);
  const tx = m.m41 + slot.x - (r.left + r.width / 2);
  const ty = m.m42 + slot.y - (r.top + r.height / 2);
  const k = Math.max(0.18, (slot.size * 2) / btn.offsetWidth);
  btn.classList.add('held');
  try {
    await btn.animate(
      [{ transform: `translate(${m.m41}px,${m.m42}px)` }, { transform: `translate(${tx}px,${ty}px) scale(${k}) rotate(160deg)` }],
      { duration: 400, easing: 'cubic-bezier(.45,0,.75,.45)', fill: 'forwards' }).finished;
  } catch {}
  btn.style.visibility = 'hidden';
}

// ---------- the capsule on the page ----------
function getLoose() {
  if (loose || !makeLoose) return loose;
  try { loose = makeLoose($('#loose'), { reduced }); } catch { makeLoose = null; }
  return loose;
}
// The page elements a loose capsule can land on and bounce off.
// whole: every one on the page, measured from the top of the page instead of the top of the window.
function solids(whole) {
  const out = [];
  const ox = whole ? scrollX : 0;
  const oy = whole ? scrollY : 0;
  for (const node of document.querySelectorAll('#main, #roster .tag, #host, .bar .mark, .bar .tools, #chips .chip, .foot, #about .card, .tilt, .pen-chip')) {
    if (node.closest('[hidden]')) continue;
    const b = node.getBoundingClientRect();
    if (b.width < 8 || (!whole && (b.bottom < 0 || b.top > innerHeight))) continue;
    out.push({ el: node, left: b.left + ox, top: b.top + oy, right: b.right + ox, bottom: b.bottom + oy });
  }
  return out;
}
// Whatever it hits gives a little.
function bump(node, power, voice = 'tap') {
  sfx[voice](power);
  buzz('tick');
  if (node && node.animate) node.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${2 + power * 5}px)` }, { transform: 'translateY(0)' }], { duration: 240, easing: 'ease-out' });
}

// ---------- the reveal ----------
function confetti(box) {
  const bits = [];
  for (let i = 0; i < 44; i++) {
    const a = Math.random() * Math.PI * 2;
    const dist = 6 + Math.random() * 13;
    const b = document.createElement('i');
    b.style.setProperty('--x', `${Math.cos(a) * dist}rem`);
    b.style.setProperty('--y', `${Math.sin(a) * dist - 5}rem`);
    b.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
    b.style.setProperty('--d', `${1.5 + Math.random() * 1.1}s`);
    b.style.setProperty('--c', COLORS[i % COLORS.length]);
    bits.push(b);
  }
  box.replaceChildren(...bits);
}

let busy = false;
// Plays the whole reveal and resolves when the person closes it.
// viaDrag: they dragged their token over themselves. onOpen: called at the moment the capsule opens.
// egg: the prize capsule instead of a person's own. It holds a key ring, and play resolves with what they chose to do with it.
// index: this person's place in the list of names, so it is their own capsule that leaves the pile.
async function play({ name, wish, color, index = -1, viaDrag, onOpen, egg = false }) {
  if (busy) return;
  busy = true;
  releaseHolds();
  const useMotion = await (askedMotion || motionReady());
  askedMotion = null;
  // With a touch screen or a motion sensor the person does the work; with a mouse it plays by itself.
  const hands = !reduced && Boolean(toy) && (viaDrag || useMotion || touchy);
  const cap = $('.cap-big', stage);
  const slip = egg ? eggCard() : $('.slip', stage);
  $('.slip', stage).hidden = true;
  const skipBtn = $('#stage-skip');
  const mainCard = $('#main');
  let skipped = false;
  let cancelled = false;
  let auto = !hands; // the machine turns its own handle
  const wait = async (ms) => { const end = Date.now() + ms; while (!skipped && Date.now() < end) await sleep(40); };
  // Runs until a 0..1 meter is full. connect(add) wires up whatever feeds it and returns a cleanup.
  const meter = (onProgress, connect) => new Promise((res) => {
    let p = 0;
    let finished = false;
    let cleanup = null;
    let poll = 0;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearInterval(poll);
      if (cleanup) cleanup();
      res();
    };
    const add = (gain, side) => {
      if (finished) return;
      p = Math.min(1, p + gain);
      onProgress(p, side || 0);
      if (p >= 1) finish();
    };
    cleanup = connect(add);
    poll = setInterval(() => { if (skipped || auto || cancelled) finish(); }, 60);
    if (finished && cleanup) cleanup();
  });

  if (!egg) {
    $('.slip-name', stage).textContent = name;
    $('#slip-wish').textContent = wish ? t('reveal.hint', { wish }) : t('reveal.nohint');
  }
  cap.style.setProperty('--c', color);
  cap.style.animation = '';
  cap.style.transform = '';
  cap.style.scale = '';
  cap.style.cursor = '';
  cap.classList.remove('open', 'ghost');
  cap.hidden = false;
  slip.hidden = true;
  $('.confetti', stage).replaceChildren();
  skipBtn.hidden = false;
  skipBtn.textContent = t('play.skip');
  skipBtn.onclick = () => { skipped = true; };

  if (!reduced) {
    frame.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // The token drops into the slot, the lamp turns green and the handle unlocks.
    if (toy) { await toy.face('front'); await toy.insertCoin(egg ? 'mint' : 'gold'); }
    if (hands && !egg) {
      // Step one: two full turns of the dial drop the capsule. A finger on the dial or a shaken phone both turn it.
      const bar = el('i', {});
      const card = el('div', { class: 'card center' },
        el('h2', {}, t(useMotion ? 'play.spin.title.motion' : 'play.spin.title')),
        el('p', {}, t(useMotion ? 'play.spin.body.motion' : 'play.spin.body')),
        el('div', { class: 'meter' }, bar),
        el('button', { class: 'link', type: 'button', onclick: () => { auto = true; } }, t('play.spin.auto')),
        el('button', { class: 'link', type: 'button', onclick: () => { cancelled = true; } }, t('play.spin.cancel')));
      cancelTurn = () => { cancelled = true; };
      mainCard.hidden = true;
      mainCard.before(card);
      let ticks = 0;
      await meter((p) => { bar.style.width = `${p * 100}%`; }, (add) => {
        onTurn = (gain) => add(gain);
        const stop = useMotion ? watchMotion((gain) => {
          if (gain > 0) {
            toy.spin(gain * 720);
            ticks += gain * 720;
            if (ticks > 45) { ticks = 0; sfx.tick(); }
          }
          add(gain);
        }) : null;
        return () => { onTurn = null; if (stop) stop(); };
      });
      cancelTurn = null;
      card.remove();
      mainCard.hidden = false;
      if (cancelled) {
        // They changed their mind (someone walked in, perhaps): the token comes back out and nothing is revealed.
        if (toy) await toy.ejectCoin();
        busy = false;
        return;
      }
    }
    if (auto || egg) {
      // The machine turns its own dial: two turns, with the capsules tumbling.
      if (toy) { toy.autoSpin(1500); toy.jostle(1); }
      const rattle = setInterval(() => { if (toy) toy.jostle(0.7); sfx.tick(); }, 190);
      await wait(1550);
      clearInterval(rattle);
    }
    // Their capsule slips out of the pile, rattles down inside and rolls out through the door.
    if (toy) await Promise.race([toy.drop(color, egg, index), wait(3200)]);
    else { buzz('thud'); sfx.drop(); }
    await wait(toy ? 260 : 300);
    // The capsule tumbles out of the machine and onto the page, bouncing off whatever it meets.
    const ball = toy && !skipped ? getLoose() : null;
    if (ball) {
      const door = toy.points().door;
      toy.clearPrize();
      ball.launch({ x: door.x, y: door.y, size: Math.max(18, door.size), grow: Math.max(28, door.size * 1.5), color, star: egg, vx: (Math.random() - 0.5) * 220, vy: 40 }, solids, bump); // it tips out of the doorway and falls
      await Promise.race([ball.rested(), wait(2600)]);
      await wait(280);
    }
    stage.hidden = false;
    if (ball) {
      // The flat capsule stays as an unseen tap target; the 3D one floats up to sit exactly over it.
      cap.classList.add('ghost');
      const spot = cap.getBoundingClientRect();
      if (!skipped) sfx.whoosh();
      if (skipped) ball.hide(); else await ball.center({ x: spot.left + spot.width / 2, y: spot.top + spot.height / 2, size: spot.width / 2 });
    }
    const live = () => ball && ball.out;
    // Opening the capsule is always the person's own moment, on a phone and with a mouse alike. Even a machine
    // that turned its own handle waits here, until they tap it, shake it, or ask for it to be opened.
    auto = false;
    if (!auto && !skipped) {
      // Step two: crack it open. Each tap is a third of the way; shaking fills the rest. It rocks and swells as it goes.
      const tip = el('p', { class: 'stage-tip' }, t(useMotion ? 'play.crack.motion' : touchy ? 'play.crack' : 'play.crack.click'));
      stage.append(tip);
      skipBtn.textContent = t('play.crack.auto');
      skipBtn.onclick = () => { auto = true; };
      await wait(ball ? 150 : 600);
      cap.style.animation = 'none';
      cap.style.cursor = 'pointer';
      await meter((p) => { if (live()) ball.swell(p); else cap.style.scale = String(1 + p * 0.12); }, (add) => {
        const tap = (e) => {
          buzz('press');
          sfx.tap();
          const box = cap.getBoundingClientRect();
          if (live()) ball.rock(1, e.clientX < box.left + box.width / 2 ? 1 : -1);
          else cap.animate([{ transform: 'rotate(-13deg)' }, { transform: 'rotate(10deg)' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(0deg)' }], { duration: 320 });
          add(0.34);
        };
        cap.addEventListener('pointerdown', tap);
        const stop = useMotion ? watchMotion((gain, side) => {
          if (live()) { if (gain > 0) ball.rock(gain * 5, side < 0 ? -1 : 1); } else cap.style.transform = `rotate(${clamp(side * 2.2, -22, 22)}deg)`;
          add(gain, side);
        }) : null;
        return () => { cap.removeEventListener('pointerdown', tap); if (stop) stop(); };
      });
      tip.remove();
    } else if (live()) {
      const sway = setInterval(() => { if (live()) ball.rock(0.55); }, 430);
      await wait(1500);
      clearInterval(sway);
    } else {
      await wait(1950);
    }
    buzz('reveal');
    if (!skipped) sfx[egg ? 'sparkle' : 'pop']();
    if (live() && !skipped) await ball.open(); else { cap.classList.add('open'); await wait(skipped ? 0 : 380); }
    if (ball) { ball.hide(); cap.hidden = true; }
  } else {
    if (toy) await toy.face('front'); // with reduced motion too, a door left open on the back is closed before the card shows
    stage.hidden = false;
  }
  // The capsule is open.
  cap.hidden = cap.hidden || reduced || skipped;
  slip.hidden = false;
  skipBtn.hidden = true;
  if (!reduced) confetti($('.confetti', stage));
  const buttons = slip.querySelectorAll('button');
  buttons[0].focus({ preventScroll: true });
  if (onOpen) onOpen();
  // The first button is the main way out; Escape and any second button are the quiet one.
  const choice = await new Promise((res) => {
    const done = (how) => { document.removeEventListener('keydown', onKey); res(how); };
    const onKey = (e) => { if (e.key === 'Escape') done('later'); };
    document.addEventListener('keydown', onKey);
    buttons.forEach((b, i) => { b.onclick = () => done(i ? 'later' : 'go'); });
  });
  stage.hidden = true;
  slip.hidden = true;
  if (toy) { toy.clearPrize(); toy.setMode(waiting ? 'locked' : 'free'); }
  busy = false;
  return choice;
}
// The card the prize capsule opens to.
function eggCard() {
  let card = $('.egg', stage);
  if (card) card.remove(); // rebuilt each time, so it is always in the current language
  card = el('div', { class: 'slip egg', hidden: true },
    el('div', { class: 'ring-art' }, el('i', { class: 'key-art' }), el('i', { class: 'pen-art' })),
    el('p', { class: 'slip-label' }, t('egg.title')),
    el('p', {}, t('egg.body')),
    el('button', { class: 'btn', type: 'button' }, t('egg.go')),
    el('button', { class: 'link', type: 'button' }, t('egg.later')));
  $('.slip', stage).after(card);
  return card;
}

window.GS.onLang(() => {
  describe();
  showSound();
  if (toy) toy.setLabels(labels());
  if (chip && chip.dataset.said) chip.replaceChildren(el('span', {}, t(chip.dataset.said)));
  else if (chip) chip.replaceChildren(el('i', {}), el('span', {}, el('b', {}, t('tilt.title')), el('small', {}, t('tilt.sub'))));
});

window.Gacha = {
  setCount,
  hop,
  play,
  buzz,
  colors: COLORS,
  isBusy: () => busy,
  makeToken,
  // While a person still has a token to drop in, the machine waits with its handle locked.
  // onLockedHint is called when they try the handle anyway.
  setWaiting(on, onLockedHint) {
    waiting = Boolean(on);
    onLocked = on ? onLockedHint || null : null;
    if (!on) token = null;
    if (toy && !busy) toy.setMode(waiting ? 'locked' : 'free');
  },
  nudgeToken() { if (token) token.nudge(); },
  // Where the coin slot and the handle are on the page right now (null until the 3D machine has loaded).
  points: () => (toy ? toy.points() : null),
  // The back of the machine as it stands: its door, which face is showing, what it wears, and where each thing
  // a finger can go for is on the page. Tests use it.
  back: () => (toy ? { state: toy.back.state(), facing: toy.facing(), look: toy.look(), card: toy.card(), spots: toy.back.spots() } : null),
  // How many pictures of the machine have been drawn so far. Tests use it to prove an idle machine costs nothing.
  frames: () => (toy ? toy.frames() : 0),
};
})();
