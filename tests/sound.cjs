// Renders every sound effect offline and checks that each one is audible, short, and never clips.
// Needs Playwright and the dev server (see tests/e2e.cjs).   node tests/sound.cjs
const { chromium } = require('playwright');
const base = process.env.BASE || 'http://localhost:4173';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  const rows = await page.evaluate(async () => {
    const names = Object.keys(window.GachaSound.make(new OfflineAudioContext(1, 44100, 44100)));
    const out = [];
    for (const name of names) {
      const ctx = new OfflineAudioContext(1, 44100 * 2, 44100);
      window.GachaSound.make(ctx)[name]();
      const data = (await ctx.startRendering()).getChannelData(0);
      let peak = 0, last = 0, sum = 0;
      for (let i = 0; i < data.length; i++) { const v = Math.abs(data[i]); if (v > peak) peak = v; if (v > 0.003) last = i; sum += v * v; }
      out.push({ name, peak: +peak.toFixed(3), ms: Math.round(last / 44.1), rms: +Math.sqrt(sum / Math.max(1, last)).toFixed(4) });
    }
    return out;
  });
  let failed = 0;
  for (const r of rows) {
    const ok = r.peak > 0.03 && r.peak < 0.98 && r.ms > 5 && r.ms < 1300;
    if (!ok) failed++;
    console.log(`${ok ? 'pass' : 'FAIL'}  ${r.name.padEnd(9)} peak ${r.peak}  lasts ${r.ms} ms`);
  }
  await browser.close();
  console.log(failed ? `\n${failed} sound(s) out of range` : '\nAll sounds in range');
  process.exit(failed ? 1 : 0);
})();
