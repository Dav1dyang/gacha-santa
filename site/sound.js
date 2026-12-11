// Gacha Santa sounds. Every effect is synthesized in the browser from filtered noise and a few sine tones,
// shaped to sound like plastic, a ratchet, a coin and a small bell. No audio files to download or license.
(() => {
'use strict';
function make(ctx) {
  const out = ctx.createGain();
  out.gain.value = 1.7; // phone speakers are small
  out.connect(ctx.destination);
  // One second of white noise, reused for every knock and click.
  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const rand = (a, b) => a + Math.random() * (b - a);
  // A quick rise, then an even fade: the shape of something being struck.
  function shape(gain, at, vol, attack, dur) {
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vol, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + dur);
  }
  // A pitched ring: { type, vol, to (slide to this pitch), delay, attack }
  function tone(freq, dur, o = {}) {
    const at = ctx.currentTime + (o.delay || 0);
    const attack = o.attack || 0.003;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + attack + dur);
    shape(gain, at, o.vol || 0.1, attack, dur);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + attack + dur + 0.03);
  }
  // A burst of filtered noise: { filter, freq, to (sweep the filter to this pitch), q, vol, delay, attack }.
  // This is what makes a knock sound like a thing, and a sweep sound like something moving.
  function noise(dur, o = {}) {
    const at = ctx.currentTime + (o.delay || 0);
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = hiss;
    src.loop = true;
    filter.type = o.filter || 'bandpass';
    filter.frequency.setValueAtTime(o.freq || 1000, at);
    if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, at + dur);
    filter.Q.value = o.q || 1;
    shape(gain, at, o.vol || 0.1, o.attack || 0.002, dur);
    src.connect(filter).connect(gain).connect(out);
    src.start(at, Math.random() * 0.5);
    src.stop(at + (o.attack || 0.002) + dur + 0.04);
  }
  return {
    // one tooth of the handle's ratchet
    tick() { noise(0.012, { filter: 'highpass', freq: 2600, vol: 0.16 }); tone(rand(1500, 1900), 0.02, { type: 'triangle', vol: 0.05 }); },
    // a fingertip on hollow plastic
    tap() { noise(0.035, { freq: rand(800, 1100), q: 2.5, vol: 0.22 }); tone(rand(300, 360), 0.07, { to: 210, vol: 0.12 }); },
    // two capsules knocking together; strength 0..1
    clack(strength = 0.5) { noise(0.02, { freq: rand(1700, 2500), q: 2, vol: 0.04 + 0.12 * strength }); tone(rand(850, 1150), 0.03, { vol: 0.02 + 0.03 * strength }); },
    // a small button
    click() { noise(0.01, { filter: 'highpass', freq: 1800, vol: 0.12 }); tone(700, 0.025, { type: 'triangle', vol: 0.05 }); },
    // the handle hitting its stop, twice
    locked() { for (const delay of [0, 0.09]) { noise(0.05, { filter: 'lowpass', freq: 420, vol: 0.3, delay }); tone(118, 0.07, { type: 'triangle', vol: 0.16, delay }); } },
    // a coin: a bright ring of several pitches at once, then it rattles down inside and lands
    coin() {
      noise(0.008, { filter: 'highpass', freq: 5200, vol: 0.2 });
      for (const [f, vol, dur] of [[2637, 0.11, 0.32], [3951, 0.08, 0.26], [5274, 0.05, 0.2], [6840, 0.03, 0.14]]) tone(f * rand(0.995, 1.005), dur, { vol, attack: 0.001 });
      noise(0.03, { freq: 1700, q: 3, vol: 0.1, delay: 0.11 });
      noise(0.03, { freq: 1300, q: 3, vol: 0.08, delay: 0.17 });
      noise(0.07, { filter: 'lowpass', freq: 500, vol: 0.3, delay: 0.24 });
      tone(140, 0.12, { to: 90, vol: 0.2, delay: 0.24 });
    },
    // a capsule tumbling into the tray: knock, bounce, settle
    drop() { for (const [delay, v] of [[0, 1], [0.13, 0.55], [0.22, 0.3]]) { noise(0.04, { freq: rand(600, 800), q: 2, vol: 0.28 * v, delay }); tone(rand(170, 200), 0.1, { to: 120, vol: 0.22 * v, delay }); } },
    // the capsule pops open, then a small bell runs up four notes
    pop() {
      noise(0.03, { freq: 1400, q: 1.2, vol: 0.35 });
      tone(380, 0.07, { to: 950, vol: 0.14 });
      [1046.5, 1318.5, 1568, 2093].forEach((f, i) => { const delay = 0.1 + i * 0.085; tone(f, 0.7, { vol: 0.1, delay, attack: 0.002 }); tone(f * 2.76, 0.25, { vol: 0.025, delay, attack: 0.002 }); });
      noise(0.5, { filter: 'highpass', freq: 7000, vol: 0.025, delay: 0.1 });
    },
    // a fingernail on the clear window
    glass() { noise(0.006, { filter: 'highpass', freq: 4500, vol: 0.12 }); for (const [f, vol, dur] of [[2093, 0.07, 0.12], [3136, 0.05, 0.09], [4699, 0.03, 0.06]]) tone(f * rand(0.99, 1.01), dur, { vol, attack: 0.001 }); },
    // knuckles on the hollow body
    knock() { noise(0.05, { filter: 'lowpass', freq: 380, vol: 0.34 }); tone(rand(150, 180), 0.11, { to: 110, vol: 0.2 }); noise(0.02, { freq: 900, q: 2, vol: 0.06 }); },
    // a soft press for the page's own buttons
    press() { noise(0.012, { freq: 900, q: 1.5, vol: 0.07 }); tone(rand(400, 440), 0.045, { to: 300, vol: 0.07 }); },
    // the spring under the coin return button
    spring() { noise(0.01, { filter: 'highpass', freq: 2200, vol: 0.1 }); tone(250, 0.13, { to: 560, type: 'triangle', vol: 0.09 }); tone(560, 0.09, { to: 380, type: 'triangle', vol: 0.05, delay: 0.12 }); },
    // the lamp, tapped: two small beeps
    beep() { for (const delay of [0, 0.12]) tone(1760, 0.06, { type: 'triangle', vol: 0.07, delay }); },
    // a sticker flicked with a fingernail
    flick() { noise(0.03, { freq: 3200, to: 5200, q: 5, vol: 0.3 }); tone(900, 0.05, { to: 1500, vol: 0.09, delay: 0.01 }); },
    // the lock button on the cap, turned
    latch() { noise(0.014, { filter: 'highpass', freq: 2000, vol: 0.13 }); noise(0.02, { freq: 700, q: 3, vol: 0.14, delay: 0.07 }); tone(520, 0.03, { type: 'triangle', vol: 0.05, delay: 0.07 }); },
    // the clear door swinging open and clapping shut
    flap() { noise(0.09, { freq: 500, to: 1400, q: 1, vol: 0.07, attack: 0.03 }); noise(0.03, { freq: 1200, q: 2.5, vol: 0.2, delay: 0.42 }); tone(260, 0.06, { to: 190, vol: 0.1, delay: 0.42 }); },
    // something moving through the air: a token on its way to the slot, a capsule floating up
    whoosh() { noise(0.22, { freq: 500, to: 2400, q: 0.8, vol: 0.2, attack: 0.08 }); },
    // the whole machine turning on its feet: a low drag, then two feet landing
    swivel() { noise(0.34, { filter: 'lowpass', freq: 240, to: 620, vol: 0.2, attack: 0.1 }); for (const delay of [0.4, 0.47]) { noise(0.03, { filter: 'lowpass', freq: 420, vol: 0.22, delay }); tone(130, 0.06, { to: 95, vol: 0.12, delay }); } },
    // a small coin hitting something hard; strength 0..1
    ting(strength = 0.5) { noise(0.005, { filter: 'highpass', freq: 5000, vol: 0.06 + 0.1 * strength }); for (const [f, vol, dur] of [[3520, 0.07, 0.16], [5274, 0.045, 0.12], [7040, 0.02, 0.08]]) tone(f * rand(0.99, 1.01), dur, { vol: vol * (0.5 + strength), attack: 0.001 }); },
    // the cap coming off a marker
    uncap() { noise(0.012, { freq: 1500, q: 2, vol: 0.2 }); tone(480, 0.05, { to: 1250, vol: 0.14 }); },
    // a felt tip squeaking across a board; speed 0..1. Called over and over while a line is drawn.
    scribble(speed = 0.5) { noise(0.05, { freq: rand(2300, 3400), q: 3.5, vol: 0.12 + 0.22 * speed, attack: 0.012 }); },
    // a line taken back
    erase() { noise(0.07, { freq: 2600, to: 900, q: 2, vol: 0.3, attack: 0.02 }); },
    // out of ink: a dry squeak
    dry() { noise(0.06, { freq: 4200, q: 9, vol: 0.4, attack: 0.01 }); noise(0.05, { freq: 3800, q: 9, vol: 0.3, delay: 0.1, attack: 0.01 }); },
    // a note saved: two bright notes
    chime() { [1568, 2093].forEach((f, i) => { tone(f, 0.5, { vol: 0.1, delay: i * 0.12, attack: 0.002 }); tone(f * 2.76, 0.18, { vol: 0.02, delay: i * 0.12, attack: 0.002 }); }); },
    // the prize capsule opens: a pop, then a longer, brighter run than an ordinary capsule gets
    sparkle() {
      noise(0.03, { freq: 1400, q: 1.2, vol: 0.32 });
      tone(380, 0.07, { to: 950, vol: 0.13 });
      [1318.5, 1568, 2093, 2637, 3136, 4186].forEach((f, i) => { const delay = 0.1 + i * 0.07; tone(f, 0.75, { vol: 0.085, delay, attack: 0.002 }); tone(f * 2.76, 0.22, { vol: 0.02, delay, attack: 0.002 }); });
      noise(0.7, { filter: 'highpass', freq: 7500, vol: 0.03, delay: 0.1 });
    },
    // the brass bell in the works, struck once: lower and longer than the one on the hat
    bell() { [880, 1320, 2217, 2960].forEach((f, i) => tone(f * rand(0.995, 1.005), 0.9 - i * 0.15, { vol: 0.09 / (i + 1) + 0.01, attack: 0.001 })); noise(0.02, { filter: 'highpass', freq: 4000, vol: 0.08 }); },
    // a key dragged through paint; speed 0..1. Called over and over while a line is scratched.
    scrape(speed = 0.5) { noise(0.045, { filter: 'highpass', freq: rand(5200, 6800), q: 0.8, vol: 0.1 + 0.14 * speed, attack: 0.008 }); },
    // the bell on the Santa hat
    jingle() { for (const delay of [0, 0.11, 0.2]) { [2217, 3322, 4434, 5870].forEach((f, i) => tone(f * rand(0.99, 1.01), 0.22, { vol: 0.05 / (i + 1) + 0.01, delay, attack: 0.001 })); noise(0.05, { filter: 'highpass', freq: 6500, vol: 0.06, delay }); } },
  };
}
window.GachaSound = { make };
})();
