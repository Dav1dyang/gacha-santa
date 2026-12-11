// Plays a whole party in real browsers: an organizer on a desktop, a friend on a phone and a friend whose
// browser is set to Traditional Chinese. Needs Playwright and the dev server:
//   npm i --no-save playwright && npx playwright install chromium
//   npm run dev            (in another terminal)
//   node tests/e2e.cjs
const { chromium } = require('playwright');
const base = process.env.BASE || 'http://localhost:4173';
const shots = process.env.SHOTS || '';

let failed = 0;
const check = (name, ok, extra) => { console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok || extra == null ? '' : '  -> ' + extra}`); if (!ok) failed++; };

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const problems = [];
  const pages = [];
  // If a step throws, say what each page was showing.
  process.on('exit', () => { if (problems.length) console.log('page problems: ' + problems.join(' | ')); });
  async function dumpPages() {
    for (const [label, page] of pages) {
      const text = await page.evaluate(() => document.querySelector('#main').innerText.replace(/\s+/g, ' ').slice(0, 160)).catch(() => '(closed)');
      console.log(`  ${label}: ${text}`);
      if (shots) await page.screenshot({ path: `${shots}/fail-${label.replace(/\W+/g, '-')}.png` }).catch(() => {});
    }
  }
  main().catch(async (e) => { console.error(e.message.split('\n')[0]); await dumpPages(); process.exit(1); });
  async function main() {
  async function person(label, opts) {
    const ctx = await browser.newContext({ deviceScaleFactor: 1, ...opts });
    // Write down every buzz the page asks the phone for, so the checks can tell what a hand would have felt.
    await ctx.addInitScript(() => { window.__buzz = []; Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value(p) { window.__buzz.push([].concat(p).join(',')); return true; } }); });
    const page = await ctx.newPage();
    pages.push([label, page]);
    page.on('pageerror', (e) => problems.push(`${label}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(`${label}: ${m.text()}`); });
    return page;
  }
  const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const felt = (page) => page.evaluate(() => window.__buzz.slice());
  const live = (page) => page.waitForSelector('#machine.live', { timeout: 60000 }); // software rendering in test machines is slow
  const snap = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }); };
  const revealed = async (page) => {
    await page.waitForSelector('#stage .slip:not([hidden])', { timeout: 25000 });
    const name = (await page.textContent('#stage .slip-name')).trim();
    await page.waitForTimeout(700);
    return name;
  };

  // The big capsule is cracked open with three taps (the flat one is an unseen tap target under the 3D one).
  const tapCapsule = async (page) => {
    const box = await page.evaluate(() => { const b = document.querySelector('#stage .cap-big').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    for (let i = 0; i < 4; i++) { await page.mouse.click(box.x, box.y); await page.waitForTimeout(200); }
  };
  // What a phone reports when it is moved: side is the jolt in m/s2.
  const jolt = (page, side) => page.evaluate((a) => window.dispatchEvent(new DeviceMotionEvent('devicemotion', { acceleration: { x: a, y: a * 0.4, z: 0 }, accelerationIncludingGravity: { x: a, y: 9.8, z: 1 }, rotationRate: { alpha: 0, beta: 0, gamma: 0 }, interval: 16 })), side);

  // ---------- organizer on a desktop ----------
  const ana = await person('Ana', { viewport: { width: 1280, height: 820 } });
  await ana.goto(base + '/', { waitUntil: 'networkidle' });
  await live(ana);
  check('home page: headline', (await ana.textContent('h1')).includes('Secret Santa generator'));
  check('home page: no sideways scroll (desktop)', await noOverflow(ana));
  check('home page: the tab keeps the whole title', /Secret Santa.*Gacha Santa/.test(await ana.title()), await ana.title());
  await ana.fill('#main input >> nth=0', 'Friendsmas test');
  await ana.fill('#main input >> nth=1', 'Ana');
  await ana.click('#main form .btn');
  await ana.waitForSelector('#host:not([hidden])');
  const slug = new URL(ana.url()).pathname.slice(1);
  check('party gets a friendly address', /^[a-z]+-[a-z]+-[a-z]+-\d\d$/.test(slug), slug);
  const invite = await ana.inputValue('#host-invite input');
  check('invite link uses that address', invite === `${base}/${slug}`, invite);
  check('the tab names the party', (await ana.title()).includes('Friendsmas test'), await ana.title());
  check('party page asks search engines to stay out', (await ana.locator('meta[name=robots]').getAttribute('content')) === 'noindex');
  check('how-it-works is hidden on a party page', await ana.locator('#about').isHidden());
  await snap(ana, 'e2e-host-waiting');

  // ---------- a friend on a phone ----------
  const ben = await person('Ben', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ben.goto(invite, { waitUntil: 'networkidle' });
  await live(ben);
  check('friend sees the invitation', (await ben.textContent('#main')).includes('Ana invited you'));
  await ben.fill('#main input >> nth=0', 'Ben');
  await ben.fill('#main input >> nth=1', 'tea and socks');
  await ben.click('#main form .btn');
  await ben.waitForSelector('#main details');
  check('phone: no sideways scroll after joining', await noOverflow(ben));
  await snap(ben, 'e2e-phone-waiting');

  // ---------- a friend whose browser speaks Traditional Chinese ----------
  const cy = await person('Cy', { viewport: { width: 1100, height: 800 }, locale: 'zh-TW' });
  await cy.goto(invite, { waitUntil: 'networkidle' });
  await live(cy);
  check('Chinese browser gets Chinese words', (await cy.textContent('#main h2')).includes('把名字丟進來'));
  await cy.fill('#main input >> nth=0', '小西');
  await cy.click('#main form .btn');
  await cy.waitForSelector('#main details');

  // a second "Ben" is refused
  const dup = await person('Dup', { viewport: { width: 390, height: 700 } });
  await dup.goto(invite, { waitUntil: 'networkidle' });
  await dup.fill('#main input >> nth=0', 'ben');
  await dup.click('#main form .btn');
  await dup.waitForSelector('#main .note.bad');
  check('same name twice is refused with a reason', (await dup.textContent('#main .note.bad')).includes('already used'));

  // ---------- the draw ----------
  await ana.waitForFunction(() => document.querySelectorAll('#roster .tag').length === 3, null, { timeout: 15000 });
  check('organizer page fills in by itself', true);
  check('machine holds one capsule each', (await ana.getAttribute('#toy', 'aria-label')).includes('3 capsules'));
  await ana.click('#host-draw .btn');
  await ana.click('#host-draw .row .btn >> nth=0');
  await ana.waitForSelector('#main .token');
  check('organizer gets a token with their initial', (await ana.textContent('#main .token')).trim() === 'A');
  await snap(ana, 'e2e-host-ready');

  // organizer: click the token (mouse). The machine turns its own handle, then the capsule waits to be clicked.
  await ana.click('#main .token');
  await ana.waitForSelector('.stage-tip', { timeout: 40000 });
  check('on a computer the capsule waits for a click', (await ana.textContent('.stage-tip')).includes('Click the capsule') && await ana.locator('#stage .slip').first().isHidden());
  await ana.waitForTimeout(2500);
  check('and it does not open by itself', await ana.locator('#stage .slip').first().isHidden());
  await tapCapsule(ana);
  const anaGot = await revealed(ana);
  await snap(ana, 'e2e-host-reveal');
  await ana.click('#stage-done');
  await ana.waitForSelector('#main .who');
  check('organizer sees one name', ['Ben', '小西'].includes(anaGot), anaGot);
  check('revealed card repeats the name', (await ana.textContent('#main .who')).trim() === anaGot);

  // phone friend: the handle is locked until the token is in
  await ben.reload({ waitUntil: 'networkidle' });
  await live(ben);
  await ben.waitForSelector('#main .token');
  // his home page lists the party and says his capsule is waiting
  const benHome = await ben.context().newPage();
  await benHome.goto(base + '/', { waitUntil: 'networkidle' });
  await benHome.waitForSelector('#parties li.ready');
  check('the home page lists his party and says his capsule is waiting', (await benHome.textContent('#parties li.ready')).includes('Friendsmas test') && (await benHome.textContent('#parties li.ready')).includes('capsule is waiting'));
  check('with one party there is no link to others', await ben.locator('#others').isHidden());
  await benHome.close();
  await ben.bringToFront(); // the party page went to the background while the other tab was open, and a background machine stands still
  const dial = (await ben.evaluate(() => window.Gacha.points())).dial;
  const hint = ben.waitForSelector('.toast', { state: 'attached' }).then((n) => n.textContent());
  await ben.mouse.move(dial.x + 12, dial.y);
  await ben.mouse.down();
  await ben.mouse.move(dial.x, dial.y + 12, { steps: 3 });
  await ben.mouse.up();
  check('locked handle explains itself', (await hint).includes('token'));
  check('still not revealed', await ben.locator('#stage').isHidden());
  // drag the token up onto the machine
  await ben.locator('#main .token').scrollIntoViewIfNeeded();
  const tk = await ben.locator('#main .token').boundingBox();
  const mc = await ben.locator('#machine').boundingBox();
  await ben.mouse.move(tk.x + tk.width / 2, tk.y + tk.height / 2);
  await ben.mouse.down();
  await ben.mouse.move(tk.x + tk.width / 2, tk.y - 60, { steps: 5 });
  await ben.mouse.move(mc.x + mc.width * 0.5, mc.y + mc.height * 0.66, { steps: 8 });
  await snap(ben, 'e2e-phone-dragging');
  await ben.mouse.up();
  await ben.waitForSelector('.meter', { timeout: 20000 });
  check('after the token, the phone asks for a turn of the crank', (await ben.textContent('main')).includes('Turn the crank'));
  await snap(ben, 'e2e-phone-crank');
  // a tap on the handle is half a turn: two taps fill half the meter
  const c = (await ben.evaluate(() => window.Gacha.points())).dial;
  for (let i = 0; i < 2; i++) { await ben.mouse.click(c.x, c.y); await ben.waitForTimeout(300); }
  await ben.waitForFunction(() => parseFloat(document.querySelector('.meter i').style.width) > 49, null, { timeout: 15000 }).catch(() => {});
  await ben.waitForTimeout(400);
  const filled = await ben.evaluate(() => parseFloat(document.querySelector('.meter i').style.width));
  check('tapping the handle turns it half a turn each time', filled > 40 && filled < 60, `${filled}% after two taps`);
  // then turn it with a finger: circles around the dial
  await ben.mouse.move(c.x + 14, c.y);
  await ben.mouse.down();
  for (let i = 1; i <= 2.4 * 16; i++) { const a = (i / 16) * Math.PI * 2; await ben.mouse.move(c.x + Math.cos(a) * 30, c.y + Math.sin(a) * 30); }
  await ben.mouse.up();
  await ben.waitForSelector('#stage:not([hidden])', { timeout: 20000 });
  check('two turns of the handle drop the capsule', true);
  await ben.waitForSelector('.stage-tip');
  await ben.waitForTimeout(700);
  await tapCapsule(ben);
  const benGot = await revealed(ben);
  const benFelt = await felt(ben);
  check('phone: the ratchet ticks and the capsule opening are felt', benFelt.includes('6') && benFelt.includes('40,60,90'), benFelt.join(' '));
  await snap(ben, 'e2e-phone-reveal');
  await ben.click('#stage-done');
  check('phone friend sees one name', ['Ana', '小西'].includes(benGot), benGot);
  check('phone: no sideways scroll after the reveal', await noOverflow(ben));

  // Chinese friend: tap the coin slot on the machine itself
  await cy.reload({ waitUntil: 'networkidle' });
  await live(cy);
  await cy.waitForSelector('#main .token');
  await snap(cy, 'e2e-zh-ready');
  const slot = (await cy.evaluate(() => window.Gacha.points())).slot;
  await cy.mouse.click(slot.x, slot.y);
  await cy.waitForSelector('.stage-tip', { timeout: 40000 });
  await cy.waitForTimeout(700);
  await tapCapsule(cy);
  const cyGot = await revealed(cy);
  await cy.click('#stage-done');
  check('tapping the coin slot also works', ['Ana', 'Ben'].includes(cyGot), cyGot);
  check('everyone is drawn exactly once, nobody draws themselves',
    new Set([anaGot, benGot, cyGot]).size === 3 && anaGot !== 'Ana' && benGot !== 'Ben' && cyGot !== '小西', [anaGot, benGot, cyGot].join(','));
  check('the gift hint travels with the name', anaGot !== 'Ben' || (await ana.textContent('#main .hint')).includes('tea and socks'));

  // ---------- privacy ----------
  const raw = await (await ana.request.post(base + '/api/santa', { data: { action: 'state', p: slug } })).json();
  check('a stranger gets names but no matches or keys', raw.players.length === 3 && !raw.match && !/token|th2|pairs|"to"/.test(JSON.stringify(raw)));
  await dup.goto(invite, { waitUntil: 'networkidle' });
  check('a stranger sees that names are already drawn', (await dup.textContent('#main h2')).includes('already drawn'));
  const mine = await ben.evaluate((id) => JSON.parse(localStorage.getItem('gs:' + id)), slug);
  const other = await person('Other device', { viewport: { width: 800, height: 700 } });
  await other.goto(`${invite}#k=${mine.pid}.${mine.token}`, { waitUntil: 'networkidle' });
  await other.waitForSelector('#main .who');
  check('personal link opens the same capsule on another device', (await other.textContent('#main .who')).trim() === benGot);
  check('the key is removed from the address bar', !other.url().includes('#k='));
  await ana.reload({ waitUntil: 'networkidle' });
  check('organizer desk counts opened capsules', (await ana.textContent('#host-draw')).includes('3 of 3'));

  // ---------- languages and addresses ----------
  const html = await (await ana.request.get(base + '/zh-tw')).text();
  check('Chinese home page is written in Chinese before any script runs', html.includes('<h1 id="title" data-i18n="hero.title">交換禮物抽籤產生器</h1>') && html.includes('lang="zh-Hant-TW"'));
  const home = await person('Visitor', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await home.goto(base + '/', { waitUntil: 'networkidle' });
  check('phone home page: no sideways scroll', await noOverflow(home));
  await home.click('[data-set-lang="zh-TW"]');
  check('language switch changes the page in place', (await home.textContent('h1')).includes('交換禮物抽籤產生器') && home.url().endsWith('/zh-tw'));
  check('display card on the machine follows the language', (await home.getAttribute('#toy', 'aria-label')).includes('扭蛋'));
  const lost = await home.goto(base + '/not-a-real-party', { waitUntil: 'networkidle' });
  check('a mistyped address says so', lost.status() === 404 && (await home.textContent('#main')).includes('找不到'));
  await home.goto(base + '/?p=abc12345', { waitUntil: 'networkidle' });
  await home.waitForFunction(() => document.querySelector('#main h2'));
  check('an old-style link to a deleted party says so', (await home.textContent('#main')).includes('找不到'));

  // ---------- language by place: Taiwan gets Chinese first, a choice made by hand is remembered ----------
  const twCtx = await browser.newContext({ deviceScaleFactor: 1, viewport: { width: 390, height: 844 }, locale: 'en-US', extraHTTPHeaders: { 'x-vercel-ip-country': 'TW' } });
  const tw = await twCtx.newPage();
  pages.push(['Taiwan', tw]);
  await tw.goto(base + '/', { waitUntil: 'networkidle' });
  check('a visitor in Taiwan with an English phone gets the Chinese page', tw.url().endsWith('/zh-tw') && (await tw.textContent('h1')).includes('交換禮物抽籤產生器'), tw.url());
  const twParty = await tw.request.get(`${base}/${slug}`, { maxRedirects: 0 });
  check('and a party link arrives in Chinese too', twParty.status() === 200 && /<html[^>]*\slang="zh-Hant-TW"/.test(await twParty.text()));
  await tw.click('[data-set-lang="en"]');
  await tw.goto(base + '/', { waitUntil: 'networkidle' });
  check('after they switch to English by hand, it stays English', tw.url() === base + '/' && (await tw.textContent('h1')).includes('Secret Santa generator'), tw.url());
  const twEnParty = await tw.request.get(`${base}/${slug}`, { maxRedirects: 0 });
  check('on party links as well', twEnParty.status() === 200 && /<html[^>]*\slang="en"/.test(await twEnParty.text()));
  await twCtx.close();
  pages.pop();
  // ---------- language by browser: one that asks for Traditional Chinese first gets it from the first byte ----------
  const ask = (langs, cookie) => ana.request.get(base + '/', { maxRedirects: 0, headers: { 'accept-language': langs, ...(cookie ? { cookie } : {}) } });
  const pageLang = async (r) => ((await r.text()).match(/<html[^>]*\slang="([^"]+)"/) || [])[1];
  const sentTo = async (langs, cookie) => { const r = await ask(langs, cookie); return r.status() === 307 ? r.headers().location : r.status() === 200 ? await pageLang(r) : r.status(); };
  const partyIn = async (langs) => { const r = await ana.request.get(`${base}/${slug}`, { maxRedirects: 0, headers: { 'accept-language': langs } }); return r.status() === 200 ? pageLang(r) : r.status(); };
  check('a browser set to Traditional Chinese is sent the Chinese page', (await sentTo('zh-TW,zh;q=0.9,en-US;q=0.8')) === '/zh-tw' && (await sentTo('zh-HK')) === '/zh-tw' && (await sentTo('zh-MO,en;q=0.5')) === '/zh-tw' && (await sentTo('zh-Hant')) === '/zh-tw' && (await sentTo('zh-Hant-TW,zh-Hant;q=0.9')) === '/zh-tw' && (await sentTo('zh-tw')) === '/zh-tw' && (await sentTo('zh-TW ;q=1, en;q=0.5')) === '/zh-tw');
  check('a browser that only lists it second stays in English', (await sentTo('en-US,zh-TW;q=0.9')) === 'en' && (await sentTo('ja,en;q=0.8')) === 'en' && (await sentTo('zh-Mong')) === 'en' && (await sentTo('zh-CN,zh;q=0.9')) === 'en');
  check('and a choice made by hand still wins over the browser', (await sentTo('zh-TW,zh;q=0.9', 'gs-lang=en')) === 'en');
  check('party links arrive in Chinese for that browser too, and in English for one that lists it second', (await partyIn('zh-TW,zh;q=0.9')) === 'zh-Hant-TW' && (await partyIn('en-US,zh-TW;q=0.9')) === 'en');
  const usHome = await ana.request.get(base + '/', { maxRedirects: 0 });
  const usParty = await ana.request.get(`${base}/${slug}`, { maxRedirects: 0 });
  check('everywhere else the first page is English', usHome.status() === 200 && (await pageLang(usHome)) === 'en' && usParty.status() === 200 && (await pageLang(usParty)) === 'en');

  // ---------- the parties a device has joined ----------
  // A browser from before the list existed holds only a key per party and a note of the last one it opened.
  const dee = await person('Dee', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await dee.goto(base + '/', { waitUntil: 'networkidle' });
  check('a new visitor sees no list', await dee.locator('#parties').isHidden());
  const made = await dee.evaluate(async () => {
    const post = (b) => fetch('/api/santa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
    const ids = [];
    for (const title of ['Old one', 'Old two', 'Old three', 'Old four with a rather long party name', 'Gone']) {
      const o = await post({ action: 'create', title, name: 'Dee' });
      localStorage.setItem('gs:' + o.party.id, JSON.stringify({ pid: o.pid, token: o.token }));
      if (title === 'Gone') await post({ action: 'destroy', p: o.party.id, pid: o.pid, token: o.token });
      ids.push(o.party.id);
    }
    localStorage.setItem('gs:last', JSON.stringify({ id: ids[0], title: 'Old one' }));
    return ids;
  });
  const keys = () => dee.evaluate((ids) => ids.filter((id) => localStorage.getItem('gs:' + id)).length, made);
  await dee.reload({ waitUntil: 'networkidle' });
  await dee.waitForFunction(() => { const more = document.querySelector('#parties > .link'); return more && more.textContent.includes('4'); });
  check('the page never buzzes before it is touched', (await felt(dee)).length === 0);
  check('parties joined before the list existed show up, three at a time', (await dee.locator('#parties li').count()) === 3 && (await dee.textContent('#parties')).includes('Old one'));
  check('a party that was deleted drops off, and its key with it', (await keys()) === 4 && !(await dee.textContent('#parties')).includes('Gone'));
  check('the old note of the last party is folded into the list', await dee.evaluate(() => localStorage.getItem('gs:last') === null));
  await dee.click('#parties > .link');
  check('"Show all" shows the rest', (await dee.locator('#parties li').count()) === 4);
  check('phone: a press on the page is felt as one small tap', (await felt(dee)).join(' ') === '8', (await felt(dee)).join(' '));
  check('phone: no sideways scroll with a long party name in the list', await noOverflow(dee));
  await snap(dee, 'e2e-parties');
  // forgetting takes two steps
  await dee.click('#parties li >> nth=0 >> .forget');
  check('forgetting asks first, and says the personal link is the only way back', (await keys()) === 4 && (await dee.textContent('#parties .asking')).includes('personal link'));
  await dee.click('#parties .asking .link');
  check('cancel keeps the party', (await keys()) === 4 && (await dee.locator('#parties .asking').count()) === 0);
  await dee.click('#parties li >> nth=0 >> .forget');
  await dee.click('#parties .asking .btn');
  check('"Yes, forget" removes the party and its key from this device', (await keys()) === 3 && (await dee.locator('#parties li').count()) === 3);
  check('phone: letting a party go is felt', (await felt(dee)).includes('24,50,12'), (await felt(dee)).join(' '));
  // a buzz in progress only gives way to a bigger one, so a button never cuts the reveal short
  const order = await dee.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(250);
    window.__buzz.length = 0;
    window.Gacha.buzz('reveal'); window.Gacha.buzz('tap');
    await wait(250);
    window.Gacha.buzz('tap'); window.Gacha.buzz('reveal');
    return window.__buzz.join(' ');
  });
  check('phone: a small buzz never cuts a big one short', order === '40,60,90 8 40,60,90', order);
  // a refused request is not proof that a party is gone
  await dee.route('**/api/santa', (route) => route.fulfill({ status: 429, contentType: 'application/json', body: '{"error":{"code":"slow_down"}}' }));
  await dee.reload({ waitUntil: 'networkidle' });
  await dee.waitForTimeout(600);
  check('a refused or failed check never forgets a party', (await keys()) === 3 && (await dee.locator('#parties li').count()) === 3);
  // A page nobody has touched cannot buzz at all, so touch it first, then let the same check fail once more.
  await dee.click('h1');
  await dee.evaluate(() => { window.__buzz.length = 0; dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
  await dee.waitForTimeout(600);
  check('phone: trouble in the background is not felt', (await felt(dee)).length === 0 && (await keys()) === 3, (await felt(dee)).join(' '));
  // but a refusal of something the person just asked for is
  await dee.fill('#main input >> nth=0', 'No luck');
  await dee.fill('#main input >> nth=1', 'Dee');
  await dee.click('#main form .btn');
  await dee.waitForSelector('#main .note.bad');
  check('phone: a refused request is felt as a double knock', (await felt(dee)).includes('18,40,18'), (await felt(dee)).join(' '));
  await dee.unroute('**/api/santa');
  // a party page has one quiet link to the others
  await dee.click('#parties li >> nth=0 >> a');
  await dee.waitForSelector('#others a');
  check('a party page links to the other parties on this device', (await dee.textContent('#others')).includes('2 other parties') && await dee.locator('#parties').isHidden());
  await dee.click('#others a');
  await dee.waitForSelector('#parties li');
  check('and that link leads back to the list', new URL(dee.url()).pathname === '/' && (await dee.locator('#parties li').count()) === 3);
  // news from the server is seen and heard, never felt: a friend joining does not buzz this phone
  await dee.click('#parties li >> nth=0 >> a');
  await dee.waitForSelector('#roster .tag');
  await dee.click('#roster .tag');
  const oneTap = (await felt(dee)).join(' ');
  const here = await dee.evaluate(() => location.pathname.slice(1) || new URLSearchParams(location.search).get('p'));
  await dee.request.post(base + '/api/santa', { data: { action: 'join', p: here, name: 'Eve', wish: '', email: '' } });
  await dee.waitForFunction(() => document.querySelectorAll('#roster .tag').length === 2, null, { timeout: 20000 });
  check('phone: a friend joining is not felt on this phone', oneTap === '8' && (await felt(dee)).join(' ') === oneTap, `${oneTap} | ${(await felt(dee)).join(' ')}`);
  // "Forget in this browser" means every tab: a party page left open elsewhere lets go of its key too
  const deeHome = await dee.context().newPage();
  await deeHome.goto(base + '/', { waitUntil: 'networkidle' });
  await deeHome.waitForSelector(`#parties li[data-id="${here}"] .forget`);
  await deeHome.click(`#parties li[data-id="${here}"] .forget`);
  await deeHome.click('#parties .asking .btn');
  await deeHome.close();
  await dee.bringToFront();
  await dee.waitForFunction(() => document.querySelector('#roster .tag') && !document.querySelector('#roster .tag.me'), null, { timeout: 20000 });
  check('forgetting a party in one tab closes it in the others', await dee.evaluate((id) => !localStorage.getItem('gs:' + id), here));

  // ---------- personal links in a browser that already remembers someone ----------
  // A personal link becomes this browser's key at once, as it always has.
  const anaParty = new URL(ana.url()).pathname.slice(1) || new URL(ana.url()).searchParams.get('p');
  const anaOwn = await ana.evaluate((id) => localStorage.getItem('gs:' + id), anaParty);
  const anaWho = (await ana.textContent('#main .who')).trim();
  const bens = JSON.parse(await ben.evaluate((id) => localStorage.getItem('gs:' + id), anaParty));
  const bensWho = (await ben.textContent('#main .who')).trim();
  const openLink = async (key) => {
    const fresh = await ana.context().newPage();
    await fresh.goto(`${ana.url().split('#')[0]}#k=${key}`, { waitUntil: 'networkidle' });
    await fresh.waitForSelector('#roster .tag', { timeout: 20000 });
    return fresh;
  };
  const slotOf = (page) => page.evaluate((id) => JSON.parse(localStorage.getItem('gs:' + id)), anaParty);
  let linked = await openLink(`${bens.pid}.${bens.token}`);
  await linked.waitForSelector('#main .who', { timeout: 20000 });
  check("someone else's personal link opens their own capsule, never the remembered person's",
    bensWho !== anaWho && (await linked.textContent('#main .who')).trim() === bensWho && (await linked.textContent('#roster .tag.me')).includes('Ben') && !(await linked.isVisible('#host')) && !linked.url().includes('#k='),
    `${await linked.textContent('#main .who')} | ${bensWho} | ${anaWho}`);
  const nowKept = await slotOf(linked);
  check('and it is now the key this browser remembers', nowKept && nowKept.pid === bens.pid && nowKept.token === bens.token);
  await ana.waitForTimeout(800); // long enough for the other tab's change to reach this one
  check('the page that was already open stays who it was',
    (await ana.textContent('#roster .tag.me')).includes('Ana') && (await ana.textContent('#main .who')).trim() === anaWho && (await ana.isVisible('#host')),
    `${await ana.textContent('#roster .tag.me')} | ${await ana.textContent('#main .who')}`);
  await linked.close();
  // while it stays, it does not write over what the browser now holds for the other person
  await ana.evaluate((id) => { const all = JSON.parse(localStorage.getItem('gs:list') || '{}'); delete all[id]; localStorage.setItem('gs:list', JSON.stringify(all)); }, anaParty);
  const answered = ana.waitForResponse((r) => r.url().includes('/api/santa') && r.request().method() === 'POST', { timeout: 20000 });
  await ana.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await answered;
  await ana.waitForTimeout(400);
  const untouched = await ana.evaluate((id) => [id in JSON.parse(localStorage.getItem('gs:list') || '{}'), JSON.parse(localStorage.getItem('gs:' + id)).pid], anaParty);
  check('and it leaves alone what the browser now remembers for the other person', untouched[0] === false && untouched[1] === bens.pid, JSON.stringify(untouched));
  // a link that does not work: the browser lets go of the key it was given, and the page shows nobody
  await ana.evaluate(([id, v]) => localStorage.setItem('gs:' + id, v), [anaParty, anaOwn]);
  linked = await openLink('pzzzz.nope');
  await linked.waitForFunction((id) => !localStorage.getItem('gs:' + id), anaParty, { timeout: 20000 });
  check('a personal link that does not work opens nobody\'s capsule or desk',
    (await linked.locator('#roster .tag.me').count()) === 0 && (await linked.locator('#main .who').count()) === 0 && !(await linked.isVisible('#host')) && !linked.url().includes('#k='));
  await linked.close();
  // the browser no longer remembers anyone for this party, so the page that was open lets go as well
  await ana.waitForFunction(() => document.querySelector('#roster .tag') && !document.querySelector('#roster .tag.me') && !document.querySelector('#main .who'), null, { timeout: 20000 });
  check('and once the browser remembers nobody, the page that was open shows nobody', !(await ana.isVisible('#host')));
  // put Ana's key back for the checks below, the way opening her own link would
  await ana.evaluate(([id, v]) => localStorage.setItem('gs:' + id, v), [anaParty, anaOwn]);
  await ana.reload({ waitUntil: 'networkidle' });
  await ana.waitForSelector('#host:not([hidden])', { timeout: 20000 });
  await ana.bringToFront();

  // ---------- deleting ----------
  await ana.click('#host details >> nth=0 >> summary');
  await ana.click('#host-details .link');
  await ana.click('#host-details .btn.go');
  await ana.waitForURL(base + '/');
  check('organizer can delete the party and lands on the home page', true);
  await ben.reload({ waitUntil: 'networkidle' });
  await ben.waitForFunction(() => document.querySelector('#main h2'));
  check('friends then see that the party is gone', (await ben.textContent('#main')).includes('could not find'));

  // ---------- a machine nobody is touching costs nothing ----------
  await live(ana);
  await ana.mouse.move(640, 400);
  await ana.waitForTimeout(7000); // the capsules settle
  const drawn = () => ana.evaluate(() => window.Gacha.frames());
  let before = await drawn();
  await ana.waitForTimeout(2000);
  check('an idle machine is not redrawn', (await drawn()) === before, `${(await drawn()) - before} frames in 2 s`);
  // Wake it (a capsule hops), then count the pictures drawn over 40 screen refreshes, without and with scrolling.
  const busyFrames = (scroll) => ana.evaluate((scroll) => new Promise((res) => {
    window.Gacha.hop(0);
    const from = window.Gacha.frames();
    let i = 0;
    const go = () => { if (scroll) scrollBy(0, i < 20 ? 6 : -6); if (++i < 40) requestAnimationFrame(go); else res(window.Gacha.frames() - from); };
    requestAnimationFrame(go);
  }), scroll);
  const moving = await busyFrames(false);
  await ana.waitForTimeout(6500);
  const scrolling = await busyFrames(true);
  check('the machine holds still while the page scrolls', moving > 10 && scrolling <= 3, `${moving} frames when still, ${scrolling} while scrolling`);
  await ana.waitForTimeout(400);

  // ---------- the hidden part: a stray token, a key, a door on the back, and what is behind it ----------
  const backOf = (page) => page.evaluate(() => window.Gacha.back());
  const toastOf = (page) => page.evaluate(() => (document.querySelector('.toast') || {}).textContent || '');
  const said = (page, words) => page.waitForFunction((w) => (document.querySelector('.toast') || {}).textContent === w, words, { timeout: 15000 }).then(() => true, () => false);
  const doorIs = (page, state, facing) => page.waitForFunction(([s, f]) => { const b = window.Gacha.back(); return b && b.state === s && (!f || b.facing === f); }, [state, facing], { timeout: 30000 }).then(() => true, () => false);
  const tapSpot = async (page, name) => { const at = (await backOf(page)).spots[name]; await page.mouse.click(at.x, at.y); };
  // Everything a page asks the server for, and whether it sent a login with it.
  const watch = (page) => { const list = []; page.on('request', (r) => list.push({ url: r.url().replace(base, ''), method: r.method(), login: 'authorization' in r.headers(), body: r.postData() })); return list; };
  const finderCtx = await browser.newContext({ deviceScaleFactor: 1, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await finderCtx.addInitScript(() => { if (window.DeviceMotionEvent) window.DeviceMotionEvent.requestPermission = async () => 'granted'; });
  const finder = await finderCtx.newPage();
  pages.push(['Finder', finder]);
  finder.on('pageerror', (e) => problems.push(`Finder: ${e.message}`));
  finder.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(`Finder: ${m.text()}`); });
  const asked = watch(finder);
  const sent = () => asked.filter((r) => r.method === 'POST').map((r) => r.body);
  const fetched = (what) => asked.filter((r) => r.url.includes(what)).length;
  await finder.goto(base + '/', { waitUntil: 'networkidle' });
  await live(finder);
  await finder.waitForFunction(() => window.GachaEgg && window.Gacha.back(), null, { timeout: 30000 });
  await finder.waitForTimeout(600);
  const looks = asked.filter((r) => r.url.includes('look'));
  check('every page asks once what the machine wears: one exact address, and no login with it', looks.length === 1 && looks[0].url === '/api/santa?look=1' && looks[0].method === 'GET' && !looks[0].login, JSON.stringify(looks));
  check('a visitor is sent nothing of what is behind the door', fetched('works.glb') === 0 && fetched('door=') === 0 && fetched('wall=') === 0);
  check('a machine nobody has changed wears the plain look', JSON.stringify((await backOf(finder)).look) === '{"lamp":"off","cap":"dome"}', JSON.stringify((await backOf(finder)).look));
  // the display card inside the glass: a tap changes it for the next of three, on this screen only
  const cardAt = (await finder.evaluate(() => window.Gacha.points())).card;
  await finder.mouse.click(cardAt.x, cardAt.y);
  await finder.waitForFunction(() => window.Gacha.back().card === 1, null, { timeout: 6000 }).catch(() => {});
  check('a tap on the display card brings the next card down', (await backOf(finder)).card === 1, String((await backOf(finder)).card));
  for (let i = 0; i < 2; i++) { await finder.waitForTimeout(900); await finder.mouse.click(cardAt.x, cardAt.y); }
  await finder.waitForFunction(() => window.Gacha.back().card === 0, null, { timeout: 6000 }).catch(() => {});
  check('three taps go round all three cards', (await backOf(finder)).card === 0, String((await backOf(finder)).card));
  await finder.waitForTimeout(900);
  await finder.mouse.click(cardAt.x, cardAt.y); // left on the second card, to see below that it is not kept
  await finder.waitForFunction(() => window.Gacha.back().card === 1, null, { timeout: 6000 }).catch(() => {});
  check('and nothing is sent for it', (await backOf(finder)).card === 1 && sent().length === 0 && fetched('look=1') === 1, `card ${(await backOf(finder)).card}`);
  await finder.click('.tilt');
  check('the tilt button says what happened', (await finder.textContent('.tilt')).includes('Tilt is on'));
  await jolt(finder, 0);
  for (let i = 0; i < 6; i++) { await jolt(finder, i % 2 ? -10 : 10); await finder.waitForTimeout(120); }
  await finder.waitForTimeout(600);
  check('ordinary shaking only rattles the capsules', (await finder.locator('.stray').count()) === 0);
  for (let i = 0; i < 3; i++) { await jolt(finder, i % 2 ? -26 : 26); await finder.waitForTimeout(340); }
  await finder.waitForSelector('.stray', { timeout: 20000 });
  check('three hard shakes knock a stray token loose', true);
  await finder.waitForTimeout(2500);
  await snap(finder, 'e2e-stray-token');
  await finder.locator('.stray').click({ force: true });
  await finder.waitForSelector('.stage-tip', { timeout: 60000 });
  await finder.waitForTimeout(700);
  await tapCapsule(finder);
  await finder.waitForSelector('#stage .egg:not([hidden])', { timeout: 30000 });
  check('its capsule holds the keys', (await finder.textContent('#stage .egg')).includes('You found the keys'));
  check('and the works are on their way before the door is asked for', fetched('works.glb') === 1);
  check('the key is theirs from that moment: closing the page on the card does not lose it', await finder.evaluate(() => localStorage.getItem('gs:key') === '1' && localStorage.getItem('gs:pen') === '1'));
  await snap(finder, 'e2e-keys');
  await finder.click('#stage .egg .btn');
  check('the key opens the door on the back', await doorIs(finder, 'open', 'back'));
  await finder.waitForTimeout(900);
  check('with the door open, the tools are under the machine', (await finder.locator('.pen-bar.tools button').allTextContents()).join('|') === 'Lamp color|Button|Write|Close it up');
  check('the notes are asked for only now, under the door name', fetched('door=1') === 1 && fetched('wall=') === 0 && fetched('works.glb') === 1);
  const spots = (await backOf(finder)).spots;
  const cramped = Object.entries(spots).filter(([, at]) => Math.min(at.w, at.h) < 44).map(([name]) => name);
  check('every thing in the bay answers a finger over at least 44 px on a phone', Object.keys(spots).length >= 19 && cramped.length === 0, cramped.join(', ') || Object.keys(spots).length + ' things');
  check('the open bay fits a phone', await noOverflow(finder));
  await snap(finder, 'e2e-bay');

  // the lamp: its plug goes into another socket, and that is sent at once
  await tapSpot(finder, 'socket_pink');
  check('a plug in the pink socket: a passing note says the lamp is pink for everybody', await said(finder, 'The lamp is pink now, for everybody.'), await toastOf(finder));
  const pinkAt = Date.now();
  check('one request, with the part and the value and nothing else', sent().length === 1 && sent()[0] === JSON.stringify({ action: 'look', part: 'lamp', value: 'pink' }), sent().join(' '));
  check('the look is not read back afterwards', fetched('look=1') === 1 && (await backOf(finder)).look.lamp === 'pink');
  check('the note is a status, for a screen reader', (await finder.getAttribute('.toast', 'role')) === 'status');
  // too soon after: the machine is busy. The cap stays where it was put, on this screen, until the door closes.
  await tapSpot(finder, 'cap_star');
  check('a second change straight away is asked to wait', await said(finder, 'Give the machine a minute.'), await toastOf(finder));
  check('and stays where it was put, on this screen', (await backOf(finder)).look.cap === 'star');
  // carried by a finger: nothing is sent while the plug is in the hand, or when it is let go over nothing
  let plug = (await backOf(finder)).spots.plug;
  await finder.mouse.move(plug.x, plug.y);
  await finder.mouse.down();
  await finder.mouse.move(plug.x - 30, plug.y - 150, { steps: 6 });
  await finder.waitForTimeout(200);
  await snap(finder, 'e2e-plug-carried');
  await finder.mouse.up();
  await finder.waitForTimeout(700);
  check('a plug let go over nothing goes back to its socket, and nothing is sent', sent().length === 2 && (await backOf(finder)).look.lamp === 'pink', sent().length + ' sent');
  // carried right out of the picture and let go there: it is drawn at the edge of the bay, and still seats nowhere
  plug = (await backOf(finder)).spots.plug;
  const toyBox = await finder.locator('#toy').boundingBox();
  await finder.mouse.move(plug.x, plug.y);
  await finder.mouse.down();
  await finder.mouse.move(plug.x + 20, plug.y - 60, { steps: 4 });
  await finder.mouse.move(toyBox.x + toyBox.width + 60, toyBox.y + toyBox.height + 140, { steps: 8 });
  await finder.waitForTimeout(150);
  await finder.mouse.up();
  await finder.waitForTimeout(800);
  const plugBack = (await backOf(finder)).spots.plug;
  check('a plug let go outside the picture goes back too, and nothing is sent', sent().length === 2 && (await backOf(finder)).look.lamp === 'pink' && Math.hypot(plugBack.x - plug.x, plugBack.y - plug.y) < 4, `${sent().length} sent, plug ${Math.round(plugBack.x - plug.x)},${Math.round(plugBack.y - plug.y)} from where it was`);
  for (const name of ['coin', 'bell', 'screw', 'gear_big']) { await tapSpot(finder, name); await finder.waitForTimeout(150); }
  await finder.waitForTimeout(600);
  check('the rest of the works are only to play with: nothing is sent', sent().length === 2);

  // the paper inside the door: the marker, and the key for a scratch
  await finder.click('.pen-bar.tools [data-k="write"]');
  await finder.waitForSelector('#machine.inking', { timeout: 15000 });
  await finder.waitForTimeout(900);
  const paper = (await backOf(finder)).spots.paper;
  await finder.mouse.move(paper.x - 40, paper.y - 30);
  await finder.mouse.down();
  await finder.mouse.move(paper.x, paper.y + 20, { steps: 6 });
  await finder.mouse.move(paper.x + 40, paper.y - 30, { steps: 6 });
  await finder.mouse.up();
  check('the key is the fifth thing to write with', (await finder.locator('.pen-dot').count()) === 5 && (await finder.getAttribute('.pen-dot.key', 'aria-label')) === 'The key: scratch a line');
  await finder.click('.pen-dot.key');
  await finder.mouse.move(paper.x - 50, paper.y + 60);
  await finder.mouse.down();
  await finder.mouse.move(paper.x + 50, paper.y + 70, { steps: 8 });
  await finder.mouse.up();
  await snap(finder, 'e2e-writing');
  await finder.click('.pen-bar.tools [data-k="done"]');
  check('Done saves the note', await said(finder, 'Your note is inside the door, for whoever has a key.'), await toastOf(finder));
  const posted = JSON.parse(sent()[2] || '{}');
  check('it is sent to the door: a marker line and a scratch', posted.action === 'door' && Array.isArray(posted.strokes) && posted.strokes.length === 2 && posted.strokes[0][0] === '0' && posted.strokes[1][0] === '4', (sent()[2] || '').slice(0, 100));
  const door = await (await finder.request.get(base + '/api/santa?door=1')).json();
  check('the note is inside the door, with no name on it', door.notes.length >= 1 && door.notes.every((n) => Object.keys(n).sort().join() === 'id,s'), JSON.stringify(door).slice(0, 120));
  // closing up: the cap that was asked to wait gets its second try
  await finder.waitForTimeout(Math.max(0, 5300 - (Date.now() - pinkAt)));
  await finder.click('.pen-bar.tools [data-k="close"]');
  check('Close it up shuts the door and turns the machine to the front', await doorIs(finder, 'shut', 'front'));
  await finder.waitForFunction(() => window.Gacha.back().look.cap === 'star', null, { timeout: 8000 }).catch(() => {});
  await finder.waitForTimeout(900);
  check('the change that was asked to wait is sent again on closing', sent().length === 4 && sent()[3] === JSON.stringify({ action: 'look', part: 'cap', value: 'star' }), sent().slice(3).join(' '));
  check('the front wears what the server answered', JSON.stringify((await backOf(finder)).look) === '{"lamp":"pink","cap":"star"}', JSON.stringify((await backOf(finder)).look));
  await snap(finder, 'e2e-front-new-look');
  await finder.reload({ waitUntil: 'networkidle' });
  await live(finder);
  await finder.waitForSelector('.pen-chip');
  check('the key is kept on that phone', (await finder.textContent('.pen-chip')).includes('Open the back'));
  await finder.waitForFunction(() => window.Gacha.back().look.lamp === 'pink', null, { timeout: 8000 }).catch(() => {});
  check('and the machine comes back wearing the same look', JSON.stringify((await backOf(finder)).look) === '{"lamp":"pink","cap":"star"}');
  check('the card swapped by hand was not kept: it is the first card again', (await backOf(finder)).card === 0, String((await backOf(finder)).card));
  check('for somebody who comes back with a key, the works wait until the door is asked for', fetched('works.glb') === 1);

  // the same with a keyboard and no pointer: the plain buttons
  await finder.focus('.pen-chip');
  await finder.keyboard.press('Enter');
  check('with a keyboard: Enter on the button opens the back', await doorIs(finder, 'open', 'back'));
  check('and the works are fetched then', fetched('works.glb') === 2);
  await finder.waitForTimeout(600);
  check('focus lands on the tools', await finder.evaluate(() => Boolean(document.activeElement && document.activeElement.closest('.pen-bar.tools'))));
  await finder.focus('.pen-bar.tools [data-k="lamp"]');
  await finder.keyboard.press('Enter');
  check('Lamp color unfolds five named choices, the worn one marked', (await finder.locator('.pen-row.choices button').allTextContents()).join('|') === 'Off|Amber|Pink|Periwinkle|Butter'
    && (await finder.getAttribute('.pen-bar.tools [data-k="lamp.pink"]', 'aria-pressed')) === 'true' && (await finder.getAttribute('.pen-bar.tools [data-k="lamp"]', 'aria-expanded')) === 'true');
  await finder.focus('.pen-bar.tools [data-k="lamp.butter"]');
  await finder.keyboard.press('Enter');
  check('a choice changes the lamp for everybody', await said(finder, 'The lamp is butter yellow now, for everybody.'), await toastOf(finder));
  check('and focus stays on the choice that was pressed', (await finder.evaluate(() => document.activeElement && document.activeElement.dataset.k)) === 'lamp.butter');
  await finder.focus('.pen-bar.tools [data-k="close"]');
  await finder.keyboard.press('Enter');
  check('Close it up closes it', await doorIs(finder, 'shut', 'front'));
  check('and focus goes back to the button that opened it', (await finder.evaluate(() => document.activeElement && document.activeElement.dataset.k)) === 'open');

  // somebody without a key: the machine turns round, the door is locked, and nothing behind it is sent
  const anaAsked = watch(ana);
  const body = await ana.locator('#toy').boundingBox();
  const anaCard = (await ana.evaluate(() => window.Gacha.points())).card; // the drag begins on the display card
  await ana.mouse.move(anaCard.x, anaCard.y);
  await ana.mouse.down();
  await ana.mouse.move(anaCard.x + body.width * 0.55, anaCard.y, { steps: 8 });
  await ana.mouse.up();
  await ana.waitForFunction(() => window.Gacha.back().facing === 'back', null, { timeout: 15000 }).catch(() => {});
  check('dragging the machine sideways turns it around, and a drag that begins on the card leaves the card as it was', (await backOf(ana)).facing === 'back' && (await backOf(ana)).card === 0, `${(await backOf(ana)).facing}, card ${(await backOf(ana)).card}`);
  await ana.waitForTimeout(1200);
  await snap(ana, 'e2e-back');
  const hole = (await ana.evaluate(() => window.Gacha.points())).keyhole;
  await ana.mouse.click(hole.x, hole.y);
  check('without a key the door is locked, and says so', await said(ana, 'Locked. Somebody has the key.'), await toastOf(ana));
  check('it stays shut, and nothing behind it was sent', (await backOf(ana)).state === 'shut' && !anaAsked.some((r) => /works\.glb|door=|wall=/.test(r.url)), anaAsked.map((r) => r.url).join(' '));
  check('a party page shows no button for the back', (await ana.locator('.pen-chip').count()) === 0);
  await ana.goto(`${base}/${slug}`, { waitUntil: 'networkidle' });
  await live(ana);
  await ana.waitForFunction(() => window.Gacha.back() && window.Gacha.back().look.lamp === 'butter', null, { timeout: 15000 }).catch(() => {});
  check('a party page wears the look everybody shares', /^\/[a-z]+-[a-z]+-[a-z]+-[0-9][0-9]$/.test(new URL(ana.url()).pathname) && JSON.stringify((await backOf(ana)).look) === '{"lamp":"butter","cap":"star"}', new URL(ana.url()).pathname + ' ' + JSON.stringify((await backOf(ana)).look));

  // ---------- the door against a server that answers every way it can ----------
  // A pretend server stands in for the two addresses the door uses, so each refusal can be asked for by name
  // and none of the real machine's allowance is spent. st.look is what it holds; st.script is how the next
  // change requests are answered, in order: {} takes it, { code, status } refuses it, { delay } is slow.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const keyHolder = async (label, { size = [390, 844], st = {} } = {}) => {
    const ctx = await browser.newContext({ deviceScaleFactor: 1, viewport: { width: size[0], height: size[1] }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('gs:pen', '1'); localStorage.setItem('gs:key', '1'); } catch {} if (window.DeviceMotionEvent) window.DeviceMotionEvent.requestPermission = async () => 'granted'; });
    const page = await ctx.newPage();
    pages.push([label, page]);
    page.on('pageerror', (e) => problems.push(`${label}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d|Failed to load resource|ERR_FAILED/.test(m.text())) problems.push(`${label}: ${m.text()}`); });
    Object.assign(st, { look: { lamp: 'off', cap: 'dome' }, posts: [], script: [], lookDelay: 0, off: false, reads: 0, ...st });
    const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) }).catch(() => {});
    await page.route('**/api/santa?look=1', async (route) => { st.reads++; const answer = st.off ? { lamp: 'off', cap: 'dome', off: true } : { ...st.look }; if (st.lookDelay) await sleep(st.lookDelay); json(route, 200, answer); });
    await page.route('**/api/santa?door=1', (route) => json(route, 200, st.off ? { notes: [], off: true } : { notes: [] }));
    await page.route('**/api/santa', async (route) => {
      let b = {};
      try { b = JSON.parse(route.request().postData() || '{}'); } catch {}
      if (route.request().method() !== 'POST' || b.action !== 'look') return route.continue();
      const step = st.script.shift() || {};
      const row = { ...b, at: Date.now() };
      st.posts.push(row);
      if (step.delay) await sleep(step.delay);
      row.answered = Date.now();
      if (step.abort) return route.abort().catch(() => {});
      if (step.code) return json(route, step.status || 429, { error: { code: step.code, message: 'x' } });
      if (step.raw !== undefined) return json(route, 200, step.raw);
      st.look = { ...st.look, [b.part]: b.value };
      json(route, 200, st.look);
    });
    await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
    await live(page);
    await page.waitForFunction(() => window.GachaEgg && window.Gacha.back(), null, { timeout: 30000 });
    await page.waitForTimeout(700);
    return { page, st, ctx, values: () => st.posts.map((r) => r.value).join() };
  };
  const lookNow = async (page) => JSON.stringify((await backOf(page)).look);
  const openUp = async (page) => { await page.click('.pen-bar [data-k="open"]'); const ok = await doorIs(page, 'open', 'back'); await page.waitForTimeout(700); return ok; };
  const closeUp = async (page) => { await page.click('.pen-bar.tools [data-k="close"]'); return doorIs(page, 'shut', 'front'); };

  // each refusal has its own words, and its own outcome
  const rf = await keyHolder('Refused');
  await openUp(rf.page);
  const refuse = async (spot, step) => { rf.st.script = [step]; await tapSpot(rf.page, spot); await rf.page.waitForTimeout(1300); return `${await lookNow(rf.page)} ${await toastOf(rf.page)}`; };
  let got = await refuse('socket_pink', { code: 'machine_resting' });
  check('allowance spent: the choice stays on this screen, and the note says only they can see it', got === '{"lamp":"pink","cap":"dome"} The machine has been changed a lot lately and is resting for an hour or two. Only you can see this change.', got);
  got = await refuse('cap_star', { code: 'bad_look', status: 400 });
  check('a refusal the page has no words for goes back, and is not called a lost connection', got === '{"lamp":"pink","cap":"dome"} The machine did not take that. It is back the way it was.', got);
  got = await refuse('cap_heart', { raw: 'null' });
  check('an answer that is not a look goes back the same way', got === '{"lamp":"pink","cap":"dome"} The machine did not take that. It is back the way it was.', got);
  got = await refuse('cap_square', { abort: true });
  check('no connection goes back and says so', got === '{"lamp":"pink","cap":"dome"} Could not reach the machine. It is back the way it was.', got);
  got = await refuse('cap_dish', { code: 'look_pinned', status: 403 });
  check('a pinned look goes back and says so', got === '{"lamp":"pink","cap":"dome"} The machine is staying as it is for now.', got);
  const askedSoFar = rf.st.posts.length;
  await closeUp(rf.page);
  await rf.page.waitForTimeout(6500);
  check('a resting machine is not asked again on closing, and the front keeps the choice on this screen', rf.st.posts.length === askedSoFar && (await lookNow(rf.page)) === '{"lamp":"pink","cap":"dome"}', `${rf.st.posts.length} asks, ${await lookNow(rf.page)}`);
  await rf.ctx.close();

  // chosen twice quickly, and answers that come back late
  const lt = await keyHolder('Late');
  await openUp(lt.page);
  let at = (await backOf(lt.page)).spots;
  await lt.page.mouse.click(at.socket_amber.x, at.socket_amber.y);
  await lt.page.mouse.click(at.socket_pink.x, at.socket_pink.y); // before the plug has landed in amber
  await said(lt.page, 'The lamp is pink now, for everybody.');
  await lt.page.waitForTimeout(600);
  at = (await backOf(lt.page)).spots;
  check('a second socket chosen before the plug lands: only the later choice is sent', lt.values() === 'pink' && Math.abs(at.plug.x - at.socket_pink.x) < 3, lt.values());
  lt.st.script = [{ delay: 2600, code: 'machine_busy' }];
  await tapSpot(lt.page, 'cap_star');
  await lt.page.waitForTimeout(450);
  await closeUp(lt.page); // the door is shut before the answer comes
  check('"too soon", answered after the door has shut, is still said', await said(lt.page, 'Give the machine a minute.'), await toastOf(lt.page));
  check('and the front wears what they chose meanwhile, on this screen', (await lookNow(lt.page)) === '{"lamp":"pink","cap":"star"}', await lookNow(lt.page));
  for (let i = 0; i < 90 && lt.st.posts.length < 3; i++) await sleep(100);
  const waited = lt.st.posts[2] ? lt.st.posts[2].at - lt.st.posts[1].answered : -1;
  check('the second try goes by itself, once the five seconds are over', lt.values() === 'pink,star,star' && waited >= 5000 && waited < 7500, `${lt.values()} after ${waited} ms`);
  check('and is told to everybody', await said(lt.page, 'The button is a star now, for everybody.'), await toastOf(lt.page));
  await openUp(lt.page);
  lt.st.script = [{ code: 'machine_busy' }, { code: 'machine_busy' }];
  await tapSpot(lt.page, 'cap_heart');
  await lt.page.waitForTimeout(400);
  await closeUp(lt.page);
  for (let i = 0; i < 120 && lt.st.posts.length < 5; i++) await sleep(100);
  check('refused a second time, it goes back and says so', await said(lt.page, 'The machine was still busy. It is back the way it was.') && (await lookNow(lt.page)) === '{"lamp":"pink","cap":"star"}', `${await toastOf(lt.page)} ${await lookNow(lt.page)}`);
  // Write, pressed while the door is swinging shut
  await openUp(lt.page);
  await lt.page.click('.pen-bar.tools [data-k="close"]');
  await lt.page.waitForTimeout(120);
  await lt.page.click('.pen-bar.tools [data-k="write"]', { timeout: 1500 }).catch(() => {});
  await doorIs(lt.page, 'shut', 'front');
  await lt.page.waitForTimeout(900);
  const leftOn = await lt.page.evaluate(() => ({ inking: document.querySelector('#machine').classList.contains('inking'), touch: document.querySelector('#toy').style.touchAction, tools: document.querySelectorAll('.pen-bar.tools').length }));
  check('Write pressed while the door swings shut leaves the paper off and the front its own', !leftOn.inking && leftOn.touch === 'pan-y' && leftOn.tools === 0, JSON.stringify(leftOn));
  await lt.ctx.close();

  // an old refusal that comes in after a newer choice has been taken: the newer one stands, and nothing is tried again
  const od = await keyHolder('Order');
  await openUp(od.page);
  od.st.script = [{ delay: 2600, code: 'machine_busy' }, {}];
  at = (await backOf(od.page)).spots;
  await od.page.mouse.click(at.socket_amber.x, at.socket_amber.y);
  for (let i = 0; i < 30 && od.st.posts.length < 1; i++) await od.page.waitForTimeout(100);
  await od.page.mouse.click(at.socket_pink.x, at.socket_pink.y);
  check('the later choice is answered first, and is said', (await said(od.page, 'The lamp is pink now, for everybody.')) && od.values() === 'amber,pink', od.values());
  await od.page.waitForTimeout(3200); // the refusal of the earlier choice has come in by now
  check('the earlier choice, refused afterwards, changes nothing on the screen', (await lookNow(od.page)) === '{"lamp":"pink","cap":"dome"}' && !(await toastOf(od.page)).includes('Give the machine'), `${await lookNow(od.page)} / ${await toastOf(od.page)}`);
  await closeUp(od.page);
  await od.page.waitForTimeout(6200);
  check('and it is not sent again when the door closes', od.values() === 'amber,pink' && (await lookNow(od.page)) === '{"lamp":"pink","cap":"dome"}', od.values());
  // the same choice pressed twice before the plug has landed is still one choice, and is sent
  await openUp(od.page);
  await od.page.click('.pen-bar [data-k="lamp"]').catch(() => {});
  await od.page.waitForSelector('.pen-bar.tools [data-k="lamp.butter"]', { timeout: 5000 }).catch(() => {});
  const twice = await od.page.evaluate(() => { const b = document.querySelector('.pen-bar.tools [data-k="lamp.butter"]'); if (!b) return false; b.click(); b.click(); return true; });
  await od.page.waitForTimeout(1500);
  check('the same choice pressed twice before it lands is sent once', twice && od.values() === 'amber,pink,butter', `${twice} ${od.values()}`);
  await od.ctx.close();

  // the owner's switch, from each way the page can hear of it
  const sw = await keyHolder('Switch');
  await openUp(sw.page);
  sw.st.script = [{ code: 'wall_off', status: 403 }];
  await tapSpot(sw.page, 'socket_pink');
  check('a change refused because the board is closed says so', await said(sw.page, 'The back is closed for now.'), await toastOf(sw.page));
  check('the door is closed up, and the machine wears the plain look', (await doorIs(sw.page, 'shut', 'front')) && (await lookNow(sw.page)) === '{"lamp":"off","cap":"dome"}', await lookNow(sw.page));
  await sw.page.waitForTimeout(600);
  await sw.page.evaluate(() => document.querySelectorAll('.toast').forEach((n) => n.remove()));
  await sw.page.click('.pen-bar [data-k="open"]');
  await sw.page.waitForTimeout(1500);
  check('and stays locked after that', (await backOf(sw.page)).state === 'shut' && (await toastOf(sw.page)) === 'The back is closed for now.', await toastOf(sw.page));
  await sw.ctx.close();
  const slow = await keyHolder('Slow read', { st: { off: true, lookDelay: 1800 } });
  const slowAsked = watch(slow.page);
  await slow.page.click('.pen-bar [data-k="open"]');
  await slow.page.waitForTimeout(3500);
  check('the door waits for the first read, and stays locked when it says the board is closed', (await backOf(slow.page)).state === 'shut' && (await toastOf(slow.page)) === 'The back is closed for now.' && !slowAsked.some((r) => /works\.glb|door=1/.test(r.url)), `${(await backOf(slow.page)).state} ${await toastOf(slow.page)}`);
  await slow.ctx.close();
  const nt = await keyHolder('Closed notes');
  nt.st.off = true; // closed after this page read the look
  await nt.page.click('.pen-bar [data-k="open"]');
  check('notes that say the board is closed close the door up again', (await said(nt.page, 'The back is closed for now.')) && (await doorIs(nt.page, 'shut', 'front')), `${(await backOf(nt.page)).state} ${await toastOf(nt.page)}`);
  await nt.ctx.close();

  // a phone 320 px wide: things in the bay are still a finger apart, measured and then tapped off-center
  const nar = await keyHolder('Narrow', { size: [320, 568] });
  await openUp(nar.page);
  at = (await backOf(nar.page)).spots;
  const lampNames = ['off', 'amber', 'pink', 'periwinkle', 'butter'];
  const gaps = lampNames.slice(1).map((n, i) => +(at['socket_' + n].x - at['socket_' + lampNames[i]].x).toFixed(1));
  check('320 px wide: neighbouring sockets are at least 44 px apart', Math.min(...gaps) >= 44, gaps.join(' '));
  const narBox = await nar.page.locator('#toy').boundingBox();
  const cut = Object.entries(at).filter(([name]) => !['keyhole', 'paper'].includes(name)).filter(([, a]) => a.x - a.drawn[0] / 2 < narBox.x - 1 || a.x + a.drawn[0] / 2 > narBox.x + narBox.width + 1 || a.y - a.drawn[1] / 2 < narBox.y - 1 || a.y + a.drawn[1] / 2 > narBox.y + narBox.height + 1).map(([name]) => name);
  check('320 px wide: with the camera that close, every part is still in the picture', cut.length === 0, cut.join(', '));
  await snap(nar.page, 'e2e-bay-320');
  await nar.page.touchscreen.tap(at.socket_pink.x + 20, at.socket_pink.y);
  await nar.page.waitForTimeout(1100);
  await nar.page.touchscreen.tap(at.socket_periwinkle.x - 20, at.socket_periwinkle.y);
  await nar.page.waitForTimeout(1100);
  check('320 px wide: a tap 20 px off a socket, toward its neighbour, still gets that socket', nar.values() === 'pink,periwinkle', nar.values());
  await nar.page.click('.pen-bar.tools [data-k="write"]');
  await nar.page.waitForSelector('#machine.inking', { timeout: 15000 });
  const dots = await nar.page.evaluate(() => [...document.querySelectorAll('.pen-dot')].map((d) => { const r = d.getBoundingClientRect(); const hit = (x, y) => document.elementFromPoint(x, y) === d; return hit(r.left - 3, r.top + r.height / 2) && hit(r.right + 3, r.top + r.height / 2) && hit(r.left + r.width / 2, r.top - 3) && hit(r.left + r.width / 2, r.bottom + 3); }));
  check('320 px wide: each of the pen\'s five dots answers a finger 3 px outside it', dots.length === 5 && dots.every(Boolean), JSON.stringify(dots));
  check('320 px wide: no sideways scroll', await noOverflow(nar.page));
  await nar.ctx.close();

  // a phone held at a steady tilt with the door open: the loose screw slides to the rim, and then nothing is drawn
  const tl = await keyHolder('Tilted');
  await tl.page.click('.tilt');
  await tl.page.waitForTimeout(400);
  await openUp(tl.page);
  // Carried by a real touch, not a mouse: the plug is lifted straight up first, which a browser would take for a
  // scroll of the page if the machine let it. A second finger lands and lifts on the way, and changes nothing.
  const pad = await tl.ctx.newCDPSession(tl.page);
  const touches = (type, pts) => pad.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })) });
  await tl.page.evaluate(() => { window.__lost = 0; window.__lifts = 0; const c = document.querySelector('#toy'); c.addEventListener('pointercancel', () => window.__lost++); c.addEventListener('pointerup', () => window.__lifts++); });
  at = (await backOf(tl.page)).spots;
  await touches('touchStart', [[at.plug.x, at.plug.y, 0]]);
  await tl.page.waitForTimeout(160);
  for (let i = 1; i <= 6; i++) { await touches('touchMove', [[at.plug.x + 3 * i, at.plug.y - 14 * i, 0]]); await tl.page.waitForTimeout(30); }
  const over = [at.socket_pink.x, at.socket_pink.y - 40];
  for (let i = 1; i <= 6; i++) { await touches('touchMove', [[at.plug.x + 18 + (over[0] - at.plug.x - 18) * i / 6, at.plug.y - 84 + (over[1] - at.plug.y + 84) * i / 6, 0]]); await tl.page.waitForTimeout(30); }
  // The second finger is a pointer made by hand: the browser's touch emulation cannot lift one finger of two.
  await tl.page.evaluate(([x, y]) => { const c = document.querySelector('#toy'); for (const type of ['pointerdown', 'pointerup']) c.dispatchEvent(new PointerEvent(type, { pointerId: 77, pointerType: 'touch', isPrimary: false, clientX: x, clientY: y, button: 0, buttons: type === 'pointerdown' ? 1 : 0, bubbles: true, cancelable: true })); }, [at.bell.x, at.bell.y]);
  await tl.page.waitForTimeout(500);
  const midway = await tl.page.evaluate(() => `${window.__lost} lost, ${window.__lifts} lifted`);
  const stillHeld = Math.abs((await backOf(tl.page)).spots.plug.x - over[0]) < 12;
  check('by touch: a plug lifted straight up is not taken for a scroll, and a second finger lifting seats nothing', midway === '0 lost, 1 lifted' && stillHeld && tl.values() === '', `${midway}, still held ${stillHeld}, sent "${tl.values()}"`);
  await touches('touchEnd', []);
  check('by touch: the finger that carried it lets go over the pink socket, and that is sent', (await said(tl.page, 'The lamp is pink now, for everybody.')) && tl.values() === 'pink', tl.values());
  const screwWas = (await backOf(tl.page)).spots.screw.x;
  await tl.page.evaluate(() => { window.__lean = setInterval(() => window.dispatchEvent(new DeviceMotionEvent('devicemotion', { acceleration: { x: 0, y: 0, z: 0 }, accelerationIncludingGravity: { x: 3.2, y: 9.3, z: 1 }, rotationRate: { alpha: 0, beta: 0, gamma: 0 }, interval: 16 })), 16); });
  const drawnIn = async (ms) => { const from = await tl.page.evaluate(() => window.Gacha.frames()); await tl.page.waitForTimeout(ms); return (await tl.page.evaluate(() => window.Gacha.frames())) - from; };
  for (let i = 0; i < 25 && (await drawnIn(1000)) > 0; i++); // the capsules in the globe lean over too, and a slow test machine takes a while to let them lie still
  const screwIs = (await backOf(tl.page)).spots.screw.x;
  const drawnSince = await drawnIn(3000);
  await tl.page.evaluate(() => clearInterval(window.__lean));
  check('door open, phone leaning: the loose screw slides', Math.abs(screwIs - screwWas) > 3, `${Math.round(screwWas)} to ${Math.round(screwIs)}`);
  check('held at that tilt, the open machine is not drawn again', drawnSince <= 2, `${drawnSince} pictures in 3 s`); // a machine that had not come to rest would draw dozens
  await tl.ctx.close();

  // somebody's own capsule, asked for while the door is open and the machine has scrolled out of sight
  // (A mouse, not a touch screen: with a mouse the machine turns its own handle, so the capsule comes without a crank.)
  const own = await browser.newContext({ deviceScaleFactor: 1, viewport: { width: 390, height: 560 } });
  await own.addInitScript(() => { try { localStorage.setItem('gs:pen', '1'); localStorage.setItem('gs:key', '1'); } catch {} });
  const fin = await own.newPage();
  pages.push(['Fin', fin]);
  fin.on('pageerror', (e) => problems.push(`Fin: ${e.message}`));
  fin.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(`Fin: ${m.text()}`); });
  await fin.goto(base + '/', { waitUntil: 'networkidle' });
  const finParty = await fin.evaluate(async () => {
    const post = (b) => fetch('/api/santa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
    const o = await post({ action: 'create', title: 'Door party', name: 'Fin' });
    for (const name of ['Gus', 'Hal']) await post({ action: 'join', p: o.party.id, name });
    const drawn = await post({ action: 'draw', p: o.party.id, pid: o.pid, token: o.token });
    localStorage.setItem('gs:' + o.party.id, JSON.stringify({ pid: o.pid, token: o.token }));
    return { id: o.party.id, drawn: !drawn.error };
  });
  await fin.goto(`${base}/${finParty.id}`, { waitUntil: 'networkidle' });
  await live(fin);
  await fin.waitForSelector('#main .token');
  await fin.waitForFunction(() => window.GachaEgg && window.Gacha.back(), null, { timeout: 30000 });
  await fin.locator('#toy').scrollIntoViewIfNeeded();
  await fin.waitForTimeout(500);
  const finBody = await fin.locator('#toy').boundingBox();
  await fin.mouse.move(finBody.x + finBody.width * 0.3, finBody.y + finBody.height * 0.36);
  await fin.mouse.down();
  await fin.mouse.move(finBody.x + finBody.width * 0.85, finBody.y + finBody.height * 0.36, { steps: 8 });
  await fin.mouse.up();
  await fin.waitForFunction(() => window.Gacha.back().facing === 'back', null, { timeout: 15000 }).catch(() => {});
  await fin.waitForTimeout(1200);
  let finHole = (await fin.evaluate(() => window.Gacha.points())).keyhole;
  await fin.mouse.click(finHole.x, finHole.y);
  await doorIs(fin, 'keyed');
  await fin.waitForTimeout(400);
  finHole = (await fin.evaluate(() => window.Gacha.points())).keyhole;
  await fin.mouse.click(finHole.x, finHole.y);
  check('on a party page a key holder opens the door by hand', finParty.drawn && (await doorIs(fin, 'open', 'back')), JSON.stringify(finParty));
  await fin.waitForTimeout(700);
  await fin.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await fin.waitForTimeout(600);
  const outOfSight = await fin.evaluate(() => document.querySelector('#machine').getBoundingClientRect().bottom < 0);
  await fin.evaluate(() => document.querySelector('#main .token').click());
  const cameOut = await fin.waitForSelector('.stage-tip', { timeout: 40000 }).then(() => true, () => false);
  check('their own token, pressed with the door open and the machine out of sight, still brings their capsule', outOfSight && cameOut && (await backOf(fin)).state === 'shut', `out of sight ${outOfSight}, capsule ${cameOut}, door ${(await backOf(fin)).state}`);
  await own.close();

  check('no page errors or blocked resources', problems.length === 0, problems.join(' | '));
  await browser.close();
  console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
  process.exit(failed ? 1 : 0);
  }
})();
