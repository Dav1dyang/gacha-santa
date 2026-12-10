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
  // A burst of filtered noise: { filter, freq, q, vol, delay }. This is what makes a knock sound like a thing.
  function noise(dur, o = {}) {
    const at = ctx.currentTime + (o.delay || 0);
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = hiss;
    src.loop = true;
    filter.type = o.filter || 'bandpass';
    filter.frequency.value = o.freq || 1000;
    filter.Q.value = o.q || 1;
    shape(gain, at, o.vol || 0.1, 0.002, dur);
    src.connect(filter).connect(gain).connect(out);
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.04);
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
    // the bell on the Santa hat
    jingle() { for (const delay of [0, 0.11, 0.2]) { [2217, 3322, 4434, 5870].forEach((f, i) => tone(f * rand(0.99, 1.01), 0.22, { vol: 0.05 / (i + 1) + 0.01, delay, attack: 0.001 })); noise(0.05, { filter: 'highpass', freq: 6500, vol: 0.06, delay }); } },
  };
}
window.GachaSound = { make };
})();
