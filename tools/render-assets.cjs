// Re-renders the pictures in site/assets from the live 3D machine: the still poster shown before the 3D
// machine loads, the social sharing cards and the phone home-screen icon. Only needed when the machine's
// look changes. Needs Playwright (npm i --no-save playwright) and the dev server running (npm run dev).
//   node tools/render-assets.cjs
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const base = process.env.BASE || 'http://localhost:4173';
const out = (name) => path.join(__dirname, '..', 'site', 'assets', name);
const words = (code) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'i18n', `${code}.json`), 'utf8'));

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

  // 1. The machine on a clear background, once per language (the display card carries words).
  async function machine(pathname, width) {
    const page = await browser.newPage({ viewport: { width: 900, height: 1000 }, deviceScaleFactor: 2, bypassCSP: true });
    await page.goto(base + pathname, { waitUntil: 'networkidle' });
    await page.waitForSelector('#machine.live');
    await page.addStyleTag({ content: `html,body{background:none!important} .machine{width:${width}px!important;max-width:none!important} .machine .poster{display:none}` });
    await page.waitForTimeout(2500);
    const png = await page.locator('#machine').screenshot({ omitBackground: true });
    await page.close();
    return png;
  }
  // ?bare leaves out the floor shadow, so the still picture sits well on light and dark pages alike.
  const shotEn = await machine('/?bare=1', 420);
  const shotZh = await machine('/zh-tw?bare=1', 420);

  const tool = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  // PNG to WebP, done by the browser so no image library is needed.
  const toWebp = (png) => tool.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.88).split(',')[1];
  }, 'data:image/png;base64,' + png.toString('base64'));
  // One still per language, because the display card and the price tag carry words.
  fs.writeFileSync(out('machine.webp'), Buffer.from(await toWebp(shotEn), 'base64'));
  fs.writeFileSync(out('machine-zh-tw.webp'), Buffer.from(await toWebp(shotZh), 'base64'));

  // 2. Social cards, 1200 x 630.
  async function card(file, png, d, fontLink) {
    await tool.setContent(`<!doctype html><html><head><meta charset="utf-8">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@600;800&display=swap">
      ${fontLink ? `<link rel="stylesheet" href="${fontLink}">` : ''}
      <style>
        body{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;color:#29204D;background-color:#E7EAFC;
          background-image:radial-gradient(rgba(41,32,77,.075) 2.4px,transparent 2.9px),radial-gradient(rgba(41,32,77,.075) 1.5px,transparent 2px),linear-gradient(180deg,#E7EAFC 20%,#FFF1DE);background-size:64px 64px,40px 40px,100% 100%;background-position:0 0,20px 30px,0 0;
          font-family:Nunito,'Chiron GoRound TC',sans-serif}
        .mark{position:absolute;left:76px;top:64px;display:flex;align-items:center;gap:14px;font:600 34px Fredoka,'Chiron GoRound TC',sans-serif;color:#C22F3B}
        .mark i{width:34px;height:34px;border-radius:50%;background:linear-gradient(#EEF1FF 50%,#EF6567 50%);box-shadow:0 0 0 3px rgba(41,32,77,.18)}
        h1{position:absolute;left:76px;top:168px;width:600px;margin:0;font:700 ${d.size}px/1.04 Fredoka,'Chiron GoRound TC',sans-serif;letter-spacing:-.5px}
        p{position:absolute;left:76px;top:${d.subTop}px;width:560px;margin:0;font-weight:600;font-size:31px;line-height:1.35;color:#5A5480}
        .free{position:absolute;left:76px;bottom:66px;font:600 28px Fredoka,'Chiron GoRound TC',sans-serif;color:#fff;background:#CC323E;padding:12px 28px;border-radius:99px;box-shadow:0 6px 0 #AF2934}
        img{position:absolute;right:56px;top:-34px;height:700px}
      </style></head><body>
      <div class="mark"><i></i>Gacha Santa</div><h1>${d.title}</h1><p>${d.sub}</p><div class="free">${d.free}</div>
      <img src="data:image/png;base64,${png.toString('base64')}"></body></html>`, { waitUntil: 'networkidle' });
    await tool.evaluate(() => document.fonts.ready);
    await tool.waitForTimeout(300);
    await tool.screenshot({ path: out(file) });
  }
  const en = words('en');
  const zh = words('zh-TW');
  await card('og.png', shotEn, { title: en['hero.title'], sub: en['og.desc'].split('. ')[0] + '.', free: 'Free, no account needed', size: 92, subTop: 388 });
  await card('og-zh-tw.png', shotZh, { title: zh['hero.title'].replace('抽籤', '<br>抽籤'), sub: zh['og.desc'].split('。')[0] + '。', free: '免費、免註冊', size: 96, subTop: 392 },
    'https://fonts.googleapis.com/css2?family=Chiron+GoRound+TC:wght@400;700&display=swap');

  // 3. Home-screen icon, 180 x 180.
  await tool.setViewportSize({ width: 180, height: 180 });
  await tool.setContent(`<body style="margin:0;width:180px;height:180px;background:#E7EAFC;display:grid;place-items:center">${fs.readFileSync(out('favicon.svg'), 'utf8').replace('<svg ', '<svg width="132" height="132" ')}</body>`);
  await tool.screenshot({ path: out('apple-touch-icon.png') });

  await browser.close();
  console.log('Wrote machine.webp, machine-zh-tw.webp, og.png, og-zh-tw.png and apple-touch-icon.png to site/assets/');
})();
