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
const buzz = (pattern) => { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch {} };
const frame = $('#machine');
const canvas = $('#toy');
const stage = $('#stage');

function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') n.className = v;
    else n[k] = v;
  }
  n.append(...kids);
  return n;
}

// ---------- sound: tiny synth blips, no audio files ----------
let muted = false;
try { muted = localStorage.getItem('gs:mute') === '1'; } catch {}
let actx = null;
function blip(freq, dur, type, vol, slideTo, delay) {
  if (muted) return;
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const at = actx.currentTime + (delay || 0);
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    gain.gain.setValueAtTime(vol, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(actx.destination);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  } catch {}
}
const sfx = {
  tick: () => blip(1250, 0.035, 'square', 0.03),
  tap: () => blip(620, 0.07, 'triangle', 0.09, 420),
  drop: () => blip(210, 0.16, 'sine', 0.22, 80),
  pop: () => { blip(523, 0.12, 'triangle', 0.12); blip(784, 0.14, 'triangle', 0.12, 0, 0.09); blip(1047, 0.28, 'triangle', 0.12, 0, 0.19); },
  coin: () => { blip(2350, 0.09, 'sine', 0.13); blip(3500, 0.16, 'sine', 0.09, 0, 0.05); blip(180, 0.09, 'sine', 0.2, 90, 0.2); },
  click: () => blip(880, 0.03, 'square', 0.05),
  locked: () => { blip(170, 0.05, 'square', 0.07); blip(150, 0.05, 'square', 0.07, 0, 0.09); },
  jingle: () => { blip(1760, 0.14, 'sine', 0.08); blip(2349, 0.2, 'sine', 0.07, 0, 0.09); },
};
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
    sfx.tap();
  });
}
showSound();

// ---------- the 3D machine, loaded after the page has painted ----------
// Until it arrives, and on devices without WebGL, a still picture of the machine stands in
// and the reveal runs from the button alone.
let toy = null;
let shown = 0;
let onTurn = null;
let waiting = false; // true while this person still has a token to drop in
let onLocked = null;
let token = null; // the token button currently on the page, if any
const labels = () => ({ sign: t('machine.plate'), price: t('machine.price'), rule: t('machine.rule') });
const describe = () => canvas.setAttribute('aria-label', shown ? t('machine.count', { n: shown }) : t('machine.label'));
async function loadToy() {
  try {
    const probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;
    const mod = await import('/toy3d.js');
    // ?bare draws the machine without its floor shadow; tools/render-assets.cjs uses it for the still poster.
    toy = mod.createToy(canvas, { reduced, labels: labels(), bare: new URLSearchParams(location.search).has('bare') });
    toy.setCount(shown, false);
    toy.setMode(waiting ? 'locked' : 'free');
    toy.on('turn', (gain) => { if (onTurn) onTurn(gain); });
    toy.on('detent', () => { buzz(6); sfx.tick(); });
    toy.on('poke', () => { buzz(8); sfx.tap(); });
    toy.on('coin', () => { buzz(18); sfx.coin(); });
    // A locked handle only rattles: remind them where the token goes.
    toy.on('locked', () => { buzz([18, 40, 18]); sfx.locked(); if (onLocked) onLocked(); });
    // The small parts answer a tap. Tapping the slot while a token is waiting drops it in.
    toy.on('fidget', (part) => {
      buzz(8);
      if (part === 'slot' && token && !busy) return token.go(false);
      if (part === 'hat') return sfx.jingle();
      if (part === 'door') return sfx.tap();
      sfx.click();
    });
    frame.classList.add('live');
    offerTilt();
  } catch {
    toy = null;
  }
}
if (window.requestIdleCallback) requestIdleCallback(loadToy, { timeout: 1200 });
else setTimeout(loadToy, 150);

function setCount(count, animate) {
  const grew = count > shown;
  shown = count;
  describe();
  if (!toy) return;
  toy.setCount(count, animate);
  if (animate && grew) sfx.drop();
}
// One capsule jumps, so people can see which capsule is whose.
function hop(i) {
  if (toy) toy.hop(i);
  sfx.tap();
  buzz(8);
}

// ---------- phone motion ----------
// Tilt: the capsules fall toward whichever way the phone is leaning, and a shake throws them around.
const DM = window.DeviceMotionEvent;
const mustAsk = Boolean(DM) && typeof DM.requestPermission === 'function';
let tiltOn = false;
let upSign = 0;
let chip = null;
function onTilt(e) {
  const g = e.accelerationIncludingGravity;
  if (!g || g.x == null || !toy) return;
  if (screen.orientation && screen.orientation.angle) return;
  if (!upSign) {
    // Phones disagree on the sign of this reading. Whichever way is down when we first look, call that down.
    if (Math.abs(g.y) < 4) return;
    upSign = g.y > 0 ? 1 : -1;
  }
  const k = upSign / 9.8;
  toy.setGravity(-g.x * k, g.y * k, -(g.z || 0) * k);
}
function startTilt() {
  if (chip) { chip.remove(); chip = null; }
  if (tiltOn || reduced || !DM) return;
  tiltOn = true;
  addEventListener('devicemotion', onTilt);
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
    chip = el('button', { class: 'link', type: 'button' }, t('tilt.chip'));
    chip.onclick = async () => {
      try { if ((await DM.requestPermission()) === 'granted') startTilt(); } catch {}
      if (chip) { chip.remove(); chip = null; }
    };
    frame.after(chip);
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
  if (reduced || !toy) { btn.style.visibility = 'hidden'; return; }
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
async function play({ name, wish, color, viaDrag, onOpen }) {
  if (busy) return;
  busy = true;
  const useMotion = await (askedMotion || motionReady());
  askedMotion = null;
  // With a touch screen or a motion sensor the person does the work; with a mouse it plays by itself.
  const hands = !reduced && Boolean(toy) && (viaDrag || useMotion || touchy);
  const cap = $('.cap-big', stage);
  const slip = $('.slip', stage);
  const skipBtn = $('#stage-skip');
  const mainCard = $('#main');
  let skipped = false;
  let auto = !hands;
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
    poll = setInterval(() => { if (skipped || auto) finish(); }, 60);
    if (finished && cleanup) cleanup();
  });

  $('.slip-name', stage).textContent = name;
  $('#slip-wish').textContent = wish ? t('reveal.hint', { wish }) : t('reveal.nohint');
  cap.style.setProperty('--c', color);
  cap.style.animation = '';
  cap.style.transform = '';
  cap.style.scale = '';
  cap.style.cursor = '';
  cap.classList.remove('open');
  cap.hidden = false;
  slip.hidden = true;
  $('.confetti', stage).replaceChildren();
  skipBtn.hidden = false;
  skipBtn.textContent = t('play.skip');
  skipBtn.onclick = () => { skipped = true; };

  if (!reduced) {
    frame.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // The token drops into the slot, the lamp turns green and the handle unlocks.
    if (toy) await toy.insertCoin();
    if (hands) {
      // Step one: two full turns of the dial drop the capsule. A finger on the dial or a shaken phone both turn it.
      const bar = el('i', {});
      const card = el('div', { class: 'card center' },
        el('h2', {}, t(useMotion ? 'play.spin.title.motion' : 'play.spin.title')),
        el('p', {}, t(useMotion ? 'play.spin.body.motion' : 'play.spin.body')),
        el('div', { class: 'meter' }, bar),
        el('button', { class: 'link', type: 'button', onclick: () => { auto = true; } }, t('play.spin.auto')));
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
      card.remove();
      mainCard.hidden = false;
    }
    if (auto) {
      // The machine turns its own dial: two turns, with the capsules tumbling.
      if (toy) { toy.autoSpin(1500); toy.jostle(1); }
      const rattle = setInterval(() => { if (toy) toy.jostle(0.7); sfx.tick(); }, 190);
      await wait(1550);
      clearInterval(rattle);
    }
    if (toy) toy.drop(color);
    buzz(30);
    sfx.drop();
    await wait(toy ? 1000 : 300);
    stage.hidden = false;
    if (hands && !auto && !skipped) {
      // Step two: crack it open. Each tap is a third of the way; shaking fills the rest. It rocks and swells as it goes.
      const tip = el('p', { class: 'stage-tip' }, t(useMotion ? 'play.crack.motion' : 'play.crack'));
      stage.append(tip);
      skipBtn.textContent = t('play.crack.auto');
      skipBtn.onclick = () => { auto = true; };
      await wait(600);
      cap.style.animation = 'none';
      cap.style.cursor = 'pointer';
      await meter((p) => { cap.style.scale = String(1 + p * 0.12); }, (add) => {
        const tap = () => {
          buzz(12);
          sfx.tap();
          cap.animate([{ transform: 'rotate(-13deg)' }, { transform: 'rotate(10deg)' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(0deg)' }], { duration: 320 });
          add(0.34);
        };
        cap.addEventListener('pointerdown', tap);
        const stop = useMotion ? watchMotion((gain, side) => { cap.style.transform = `rotate(${clamp(side * 2.2, -22, 22)}deg)`; add(gain, side); }) : null;
        return () => { cap.removeEventListener('pointerdown', tap); if (stop) stop(); };
      });
      tip.remove();
    } else {
      await wait(1950);
    }
    cap.classList.add('open');
    buzz([40, 60, 90]);
    if (!skipped) sfx.pop();
    await wait(skipped ? 0 : 380);
  } else {
    stage.hidden = false;
  }
  // The capsule is open.
  cap.hidden = reduced || skipped;
  slip.hidden = false;
  skipBtn.hidden = true;
  if (!reduced) confetti($('.confetti', stage));
  $('#stage-done').focus({ preventScroll: true });
  if (onOpen) onOpen();
  await new Promise((res) => {
    const done = () => { document.removeEventListener('keydown', onKey); res(); };
    const onKey = (e) => { if (e.key === 'Escape') done(); };
    document.addEventListener('keydown', onKey);
    $('#stage-done').onclick = done;
  });
  stage.hidden = true;
  if (toy) { toy.clearPrize(); toy.setMode(waiting ? 'locked' : 'free'); }
  busy = false;
}

window.GS.onLang(() => {
  describe();
  showSound();
  if (toy) toy.setLabels(labels());
  if (chip) chip.textContent = t('tilt.chip');
});

window.Gacha = {
  setCount,
  hop,
  play,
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
};
})();
