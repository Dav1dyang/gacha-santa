// Plays a whole party against the API with in-memory storage: create, join, draw, reveal, rescue link, delete.
//   npm test
process.env.SANTA_MEM = '1';
process.env.SELFTEST_KEY = 'local';
const { default: handler } = await import('../api/santa.js');

// A request is given either as the words in its address (query) or as the address itself (url). With a url it
// looks as it does on the server and in dev.mjs: the address as it was sent, and the words read out of it.
function call(method, { query = {}, url = '', body = {}, ip = '203.0.113.9', headers = {} } = {}) {
  return new Promise((resolve) => {
    const req = { method, query, body, headers: { host: 'localhost', 'x-real-ip': ip, ...headers } };
    if (url) Object.assign(req, { url, query: Object.fromEntries(new URL(url, 'http://localhost').searchParams) });
    const res = {
      code: 200,
      headers: {},
      setHeader(name, value) { this.headers[name.toLowerCase()] = String(value); },
      status(code) { this.code = code; return this; },
      json(data) { resolve({ status: this.code, data, headers: this.headers }); },
      end() { resolve({ status: this.code, data: null, headers: this.headers }); },
    };
    handler(req, res);
  });
}

let failed = 0;
const check = (name, ok) => { console.log(`${ok ? 'pass' : 'FAIL'}  ${name}`); if (!ok) failed++; };

const self = await call('GET', { query: { selftest: 'local' } });
for (const step of self.data.steps || []) check(step.name, step.ok);
check('self-test ran', self.status === 200 && Array.isArray(self.data.steps) && self.data.steps.length > 10);

const wrongKey = await call('GET', { query: { selftest: 'nope' } });
check('self-test needs the key', !wrongKey.data.steps);

// Anyone can start a party, and it gets a friendly address.
const made = await call('POST', { body: { action: 'create', title: 'Test party', name: 'Ana' } });
check('create needs no host code', made.status === 200 && /^[a-z]+-[a-z]+-[a-z]+-[0-9]{2}$/.test(made.data.party.id));
const id = made.data.party.id;
const seen = await call('POST', { body: { action: 'state', p: id } });
check('a stranger sees names only', seen.status === 200 && seen.data.players.length === 1 && !seen.data.me && !JSON.stringify(seen.data).includes(made.data.token));
const gone = await call('POST', { body: { action: 'destroy', p: id, pid: made.data.pid, token: made.data.token } });
check('creator can delete', gone.status === 200);

// One network cannot make parties without limit.
let blocked = null;
for (let i = 0; i < 12 && !blocked; i++) {
  const r = await call('POST', { ip: '198.51.100.7', body: { action: 'create', title: 'Flood', name: 'Bot' } });
  if (r.status === 429) blocked = r; else await call('POST', { body: { action: 'destroy', p: r.data.party.id, pid: r.data.pid, token: r.data.token } });
}
check('party creation is rate limited per network', Boolean(blocked) && blocked.data.error.code === 'slow_down');

// Guessing addresses gets slowed down too.
let guessBlocked = false;
for (let i = 0; i < 40 && !guessBlocked; i++) {
  const r = await call('POST', { ip: '198.51.100.99', body: { action: 'state', p: `jolly-otter-mochi-${String(i).padStart(2, '0')}` } });
  guessBlocked = r.status === 429;
}
check('guessing party addresses is rate limited per network', guessBlocked);
const fine = await call('POST', { ip: '203.0.113.50', body: { action: 'state', p: 'jolly-otter-mochi-00' } });
check('other networks are not affected', fine.status === 404);

// An open page asks about its party every few seconds, and each read from storage is counted against the
// plan. A page that says which revision it is showing (have) is answered from what the server remembers when
// that is at least as new, so people watching one party share one storage read per poll tick.
{
  const { testing: disk, readGame, createGame, writeGame, deleteGame } = await import('../lib/store.js');
  const { createHash } = await import('node:crypto');
  const post = (body, ip = '203.0.113.70') => call('POST', { ip, body });
  // What a request cost in storage reads, and what it answered.
  const cost = async (fn) => { const before = disk.reads(); const out = await fn(); return { reads: disk.reads() - before, out }; };
  const ana = await post({ action: 'create', title: 'Watched', name: 'Ana' });
  const W = ana.data.party.id;
  const A = { p: W, pid: ana.data.pid, token: ana.data.token };
  const keyOf = async (name) => { const j = await post({ action: 'join', p: W, name, email: `${name}@example.com` }); return { p: W, pid: j.data.pid, token: j.data.token, rev: j.data.rev }; };
  const B = await keyOf('Bo');
  const C = await keyOf('Cy');
  check('every change adds one to the revision', ana.data.rev === 1 && B.rev === 2 && C.rev === 3);
  const ask = (who, have) => post({ action: 'state', p: W, pid: who && who.pid, token: who && who.token, have });

  const first = await cost(() => ask(B));
  check('a page that does not say what it shows is answered from storage, as before', first.reads === 1 && first.out.data.rev === 3 && first.out.data.me.name === 'Bo');
  const crowd = await cost(() => Promise.all([A, B, C, null, null, A, B, C].map((who) => ask(who, 3))));
  check('eight people asking about one party cost no extra storage read', crowd.reads === 0 && crowd.out.every((r) => r.status === 200 && r.data.players.length === 3));
  check('each of them is still answered as themselves', crowd.out[0].data.me.name === 'Ana' && crowd.out[1].data.me.name === 'Bo' && crowd.out[3].data.me === null);
  check('a visitor answered from memory sees no private data', !JSON.stringify(crowd.out[3].data).includes('example.com') && !crowd.out[3].data.match);
  disk.tick();
  const next = await cost(async () => [await ask(A, 3), await ask(B, 3), await ask(C, 3), await ask(null, 3)]);
  check('after a poll tick the party is read once, for everyone', next.reads === 1);
  // The same when they all ask at the same moment and storage takes a while: the others wait for the first one's answer.
  disk.tick();
  disk.slow(20);
  const herd = await cost(() => Promise.all([A, B, C, null, null, A, B, C].map((who) => ask(who, 3))));
  disk.slow(0);
  check('eight pages asking at the same moment still cost one read', herd.reads === 1 && herd.out.every((r) => r.status === 200 && r.data.rev === 3) && herd.out[1].data.me.name === 'Bo');

  // A change made on this server is in the very next answer. A read that was asked before the change and is
  // slow to come back must not put the older copy over it.
  disk.slow(40);
  const slowRead = ask(B);
  disk.slow(0);
  await post({ action: 'settings', ...A, title: 'Renamed here' });
  check('a slow read answers with what storage held when it asked', (await slowRead).data.rev === 3);
  const here = await cost(() => ask(B, 3));
  check('a change made on this server shows at once, with no storage read', here.reads === 0 && here.out.data.party.title === 'Renamed here' && here.out.data.rev === 4);

  // A change made on another server instance: this one's memory is now behind storage.
  disk.elsewhere(W, (g) => { g.title = 'Renamed elsewhere'; });
  const ahead = await cost(() => ask(B, 5));
  check('a page is never answered with something older than it shows', ahead.reads === 1 && ahead.out.data.party.title === 'Renamed elsewhere' && ahead.out.data.rev === 5);
  disk.elsewhere(W, (g) => { g.title = 'Renamed again'; });
  const late = await cost(() => ask(C, 5));
  check('a change made elsewhere can be one poll tick late', late.reads === 0 && late.out.data.rev === 5);
  disk.tick();
  const caught = await cost(() => ask(C, 5));
  check('and no later than that', caught.reads === 1 && caught.out.data.party.title === 'Renamed again' && caught.out.data.rev === 6);

  // Someone signs up on another instance, and their page asks this one. The remembered copy has never heard of them.
  const dee = { p: W, pid: 'pdee00000', token: 'dee-token' };
  const sha = (s) => createHash('sha256').update(s).digest('hex');
  disk.elsewhere(W, (g) => g.players.push({ id: dee.pid, name: 'Dee', wish: '', email: '', th: sha(dee.token), th2: '', host: false, owner: false, seen: '', joinedAt: 1 }));
  const newcomer = await cost(() => ask(dee, 0));
  check('a key the remembered copy does not know is checked in storage before it is refused', newcomer.reads === 1 && !newcomer.out.data.authFailed && newcomer.out.data.me.name === 'Dee');
  const wrong = await cost(() => ask({ pid: A.pid, token: 'nope' }, 7));
  check('a wrong key is refused, and only after storage was asked', wrong.reads === 1 && wrong.out.data.authFailed === true && !wrong.out.data.me);

  // A change always starts from storage, whatever the request says it has.
  disk.elsewhere(W, (g) => { g.budget = 'Set elsewhere'; });
  const edit = await post({ action: 'me', ...B, wish: 'tea', have: 0 });
  check('a change is never built on the remembered copy', edit.status === 200 && edit.data.party.budget === 'Set elsewhere' && edit.data.me.wish === 'tea' && edit.data.rev === 9);
  const looked = await readGame(W, { have: 0 });
  const refusal = await writeGame(W, looked.data, looked.etag).then(() => null, (e) => e);
  check('and the store refuses to write a remembered copy back', looked.remembered === true && refusal && /remembered copy/.test(refusal.message) && (await readGame(W)).data.rev === 9);

  // Who is asking is worked out on every request, so an answer from memory is the answer storage would give.
  const everyone = [A, B, C, dee, null];
  const quick = await cost(() => Promise.all(everyone.map((who) => ask(who, 9))));
  const truth = await Promise.all(everyone.map((who) => ask(who)));
  check('before the draw, an answer from memory is word for word what storage answers', quick.reads === 0 && quick.out[1].data.me.wish === 'tea' &&
    quick.out.every((r, i) => r.data.rev === 9 && JSON.stringify(r.data) === JSON.stringify(truth[i].data)));

  // Matches: never said from memory. The page that learns of the draw on its quick poll is answered from storage.
  await post({ action: 'cohost', ...A, target: B.pid, on: true });
  const drew = await post({ action: 'draw', ...A });
  const told = await cost(() => Promise.all(everyone.map((who) => ask(who, drew.data.rev))));
  const names = told.out.slice(0, 4).map((r) => r.data.match && r.data.match.name);
  const record = (await readGame(W)).data;
  const owed = (who) => record.players.find((p) => p.id === record.pairs[who.pid]).name;
  check('a match is never said from memory: each person is told their own, and only after storage was asked', told.reads === 4 && new Set(names).size === 4 &&
    [A, B, C, dee].every((who, i) => told.out[i].data.me.id === who.pid && names[i] === owed(who)) && !told.out[4].data.match && !told.out[4].data.me);
  check('a visitor answered from memory gets the public part and nothing more', Object.keys(told.out[4].data).sort().join() === 'authFailed,emailEnabled,match,me,party,players,rev' &&
    told.out[4].data.players.every((p) => Object.keys(p).sort().join() === 'host,id,name,opened,owner'));
  // An organizer replaces Cy's link on another instance. Memory still knows the old one, but a match is only said from storage.
  disk.elsewhere(W, (g) => { g.players.find((p) => p.id === C.pid).th = sha('replaced'); });
  const old = await ask(C, drew.data.rev);
  check('after the draw, a link replaced elsewhere is refused at once', old.data.authFailed === true && !old.data.match && !old.data.me);

  // Memory is never the one to say a party is gone, and a party that is gone does not linger in it.
  const absent = 'jolly-otter-mochi-98';
  const miss = await cost(async () => [await post({ action: 'state', p: absent, have: 0 }), await post({ action: 'state', p: absent, have: 0 })]);
  check('a party that is not there is looked for in storage every time', miss.reads === 2 && miss.out.every((r) => r.status === 404));
  disk.elsewhere(W);
  const ghost = await ask(null, drew.data.rev + 1);
  disk.tick();
  const lost = await ask(null, drew.data.rev + 1);
  check('a party deleted elsewhere is gone within one poll tick', ghost.status === 200 && lost.status === 404 && lost.data.error.code === 'no_party');
  const eve = await post({ action: 'create', title: 'Short lived', name: 'Eve' });
  const E = { p: eve.data.party.id, pid: eve.data.pid, token: eve.data.token };
  await post({ action: 'destroy', ...E });
  check('a party deleted on this server is gone at once', (await post({ action: 'state', ...E, have: 1 })).status === 404);
  const gone = 'merry-robin-yuzu-12';
  await createGame(gone, { players: [] });
  disk.elsewhere(gone);
  const found = await readGame(gone);
  const back = await cost(() => readGame(gone, { have: 1 }));
  check('once storage has said a party is gone, memory does not bring it back', found === null && back.out === null && back.reads === 1);

  // A copy is trusted for one tick from the moment storage was asked, not from the moment the answer came.
  const fay = await post({ action: 'create', title: 'Slow storage', name: 'Fay' });
  const F = { p: fay.data.party.id, pid: fay.data.pid, token: fay.data.token };
  const realNow = Date.now;
  let jump = 0;
  Date.now = () => realNow() + jump;
  disk.tick();
  disk.slow(30);
  const crawl = post({ action: 'state', ...F });
  jump = 7990; // the answer takes almost a whole tick to come back
  await crawl;
  disk.slow(0);
  const stale = await cost(() => post({ action: 'state', ...F, have: 1 }));
  Date.now = realNow;
  check('an answer that was slow to come is not trusted for longer because of it', stale.reads === 1 && stale.out.data.rev === 1);

  // Before the draw, a link an organizer replaced on another instance works until the tick ends, and shows only what it already could.
  await post({ action: 'state', ...F });
  disk.elsewhere(F.p, (g) => { g.players[0].th = sha('replaced'); });
  const kept = await cost(() => post({ action: 'state', ...F, have: 1 }));
  disk.tick();
  const cut = await post({ action: 'state', ...F, have: 1 });
  check('before the draw, a link replaced elsewhere stops within one poll tick', kept.reads === 0 && kept.out.data.me.name === 'Fay' && !kept.out.data.match && cut.data.authFailed === true && !cut.data.me);

  // The site's own records (the note board is one) are not parties: what is stored for them stays as it was.
  await createGame('_probe', { notes: [] });
  const own = await readGame('_probe');
  await writeGame('_probe', own.data, own.etag);
  const again = await cost(async () => [await readGame('_probe', { have: 0 }), await readGame('_probe', { have: 0 })]);
  check('a record that is not a party gets no revision and is never remembered', again.reads === 2 && again.out.every((r) => !r.remembered && Object.keys(r.data).join() === 'notes'));
  await deleteGame('_probe');
}

// The note board on the back of the machine: one shared picture, small on purpose.
const line = (color, pts) => String(color) + Buffer.from(pts).toString('base64url');
const wallOf = async () => (await call('GET', { query: { wall: '1' } })).data.notes;
check('the board starts empty', (await wallOf()).length === 0);
const note = await call('POST', { ip: '203.0.113.60', body: { action: 'wall', strokes: [line(1, [10, 10, 60, 40, 120, 30])] } });
check('anyone can leave a note', note.status === 200 && note.data.id && note.data.secret);
const shown = await wallOf();
check('the board shows the note and nothing about who left it', shown.length === 1 && shown[0].id === note.data.id && Object.keys(shown[0]).sort().join() === 'id,s');
const edited = await call('POST', { ip: '203.0.113.60', body: { action: 'wall', id: note.data.id, secret: note.data.secret, strokes: [line(2, [5, 5, 9, 9])] } });
check('its maker can change it', edited.status === 200 && (await wallOf())[0].s[0].startsWith('2'));
const stolen = await call('POST', { ip: '203.0.113.61', body: { action: 'wall', id: note.data.id, secret: 'guess', strokes: [line(0, [1, 1, 200, 200])] } });
const after = await wallOf();
check('nobody else can change it (they just add their own)', stolen.status === 200 && after.length === 2 && after[0].s[0].startsWith('2'));
const scribble = [];
for (let i = 0; i < 40; i++) scribble.push(line(0, [0, 0, 255, 255, 0, 255, 255, 0]));
check('a note with too much ink is refused', (await call('POST', { ip: '203.0.113.62', body: { action: 'wall', strokes: scribble } })).status === 400);
check('a note that is not lines is refused', (await call('POST', { ip: '203.0.113.62', body: { action: 'wall', strokes: ['<script>'] } })).status === 400);
let noteBlocked = false;
for (let i = 0; i < 8 && !noteBlocked; i++) noteBlocked = (await call('POST', { ip: '203.0.113.63', body: { action: 'wall', strokes: [line(3, [i, i, 50, 50])] } })).status === 429;
check('one network cannot fill the board', noteBlocked);
check('wiping the board needs the key', (await call('POST', { body: { action: 'wall-clean', key: 'nope' } })).status === 403);
process.env.WALL_KEY = 'local-wall';
const one = await call('POST', { body: { action: 'wall-clean', key: 'local-wall', id: after[1].id } });
check('the owner can take one note down', one.status === 200 && !(await wallOf()).some((n) => n.id === after[1].id));
const taken = await call('POST', { ip: '203.0.113.60', body: { action: 'wall', id: note.data.id, secret: note.data.secret, strokes: [] } });
check('a maker can take their own note down', taken.status === 200 && !(await wallOf()).some((n) => n.id === note.data.id));
await call('POST', { body: { action: 'wall-clean', key: 'local-wall' } });
check('the owner can wipe the board', (await wallOf()).length === 0);

// The key and the pen (docs/proposal-key-and-pen.md), server half. The board read and write that the page in
// production uses must keep answering exactly as they do above; everything here is added beside them.
{
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const BOARD_CACHE = 'public, max-age=0, s-maxage=20, stale-while-revalidate=120';
  const post = (ip, body) => call('POST', { ip, body });
  const wipe = () => post('203.0.113.9', { action: 'wall-clean', key: 'local-wall' });

  // A scratch from the key is one more color in the same format, under the same limits.
  const scratch = await post('198.51.100.20', { action: 'wall', strokes: [line(4, [10, 10, 60, 40, 120, 30])] });
  check('a scratch is taken like any other line', scratch.status === 200 && scratch.data.id && scratch.data.secret && Object.keys(scratch.data).sort().join() === 'id,secret');
  const mixed = await post('198.51.100.20', { action: 'wall', id: scratch.data.id, secret: scratch.data.secret, strokes: [line(4, [5, 5, 9, 9]), line(1, [20, 20, 40, 40])] });
  check('pen lines and scratches share one note', mixed.status === 200 && same(mixed.data, { id: scratch.data.id }) && same((await wallOf())[0].s.map((l) => l[0]), ['4', '1']));
  check('a color that does not exist is refused', (await post('198.51.100.21', { action: 'wall', strokes: [line(5, [10, 10, 60, 40])] })).status === 400);
  const scratches = (n) => Array.from({ length: n }, () => line(4, [0, 0, 255, 255, 0, 255, 255, 0]));
  const tooLong = await post('198.51.100.21', { action: 'wall', strokes: scratches(40) });
  check('scratches count toward the same length of line', tooLong.status === 400 && tooLong.data.error.code === 'bad_note');
  const tooMany = await post('198.51.100.21', { action: 'wall', strokes: Array.from({ length: 41 }, () => line(4, [1, 1, 2, 2])) });
  check('a note of more than 40 lines is refused, scratches or not', tooMany.status === 400 && tooMany.data.error.code === 'bad_note');
  check('a refused note changes nothing', (await wallOf()).length === 1);
  const rubbed = await post('198.51.100.20', { action: 'wall', id: scratch.data.id, secret: scratch.data.secret, strokes: [] });
  check('its maker can rub a scratch out', rubbed.status === 200 && same(rubbed.data, { id: null }) && (await wallOf()).length === 0);
  // The write the page in production sends, pen colors only, is answered in the same three shapes as ever.
  const penNew = await post('198.51.100.23', { action: 'wall', strokes: [line(0, [10, 10, 60, 40]), line(3, [1, 1, 9, 9])] });
  const penEdit = await post('198.51.100.23', { action: 'wall', id: penNew.data.id, secret: penNew.data.secret, strokes: [line(2, [5, 5, 9, 9])] });
  const penRead = await call('GET', { query: { wall: '1' } });
  const penGone = await post('198.51.100.23', { action: 'wall', id: penNew.data.id, secret: penNew.data.secret, strokes: [] });
  check('the old board write answers as before', Object.keys(penNew.data).sort().join() === 'id,secret' && same(penEdit.data, { id: penNew.data.id }) && same(penGone.data, { id: null })
    && same(penRead.data, { notes: [{ id: penNew.data.id, s: [line(2, [5, 5, 9, 9])] }] }) && (await wallOf()).length === 0);

  // 61 scratched notes from 61 networks: the board keeps the newest 60.
  const ids = [];
  for (let i = 0; i < 61; i++) { const r = await post(`198.51.101.${i}`, { action: 'wall', strokes: [line(4, [i, i, 90, 90])] }); if (r.status === 200 && r.data.id) ids.push(r.data.id); }
  const full = await wallOf();
  check('the board still keeps 60 notes and the oldest gives way', ids.length === 61 && new Set(ids).size === 61 && full.length === 60 && !full.some((n) => n.id === ids[0]) && full[0].id === ids[1] && full[59].id === ids[60]);

  // The same notes under the names a page built for the door will use.
  const oldRead = await call('GET', { query: { wall: '1' } });
  const newRead = await call('GET', { query: { door: '1' } });
  check('the old board read is cached as before', oldRead.status === 200 && oldRead.headers['cache-control'] === BOARD_CACHE && Object.keys(oldRead.data).join() === 'notes');
  check('the door read is the same read', newRead.status === 200 && same(newRead.data, oldRead.data) && newRead.headers['cache-control'] === BOARD_CACHE);
  await wipe();
  const viaDoor = await post('198.51.100.22', { action: 'door', strokes: [line(4, [3, 3, 30, 30]), line(0, [8, 8, 80, 80])] });
  check('the door write is the same write', viaDoor.status === 200 && viaDoor.data.id && viaDoor.data.secret && same((await wallOf()).map((n) => n.id), [viaDoor.data.id]));
  const viaWall = await post('198.51.100.22', { action: 'wall', id: viaDoor.data.id, secret: viaDoor.data.secret, strokes: [line(2, [1, 1, 7, 7])] });
  check('a note left through one name can be changed through the other', viaWall.status === 200 && same((await call('GET', { query: { door: '1' } })).data.notes, [{ id: viaDoor.data.id, s: [line(2, [1, 1, 7, 7])] }]));
  let doorBlocked = false;
  for (let i = 0; i < 12 && !doorBlocked; i++) doorBlocked = (await post('198.51.100.22', { action: i % 2 ? 'door' : 'wall', id: viaDoor.data.id, secret: viaDoor.data.secret, strokes: [line(4, [i, i, 50, 50])] })).status === 429;
  check('both names count against one limit per network', doorBlocked);
  await wipe();
  check('the board is empty again', (await wallOf()).length === 0);
}

// The machine's look: the color of its lamp and the cap on its coin return button, the same for every visitor.
{
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const refused = (r, code) => r.status === 429 && r.data.error.code === code; // told to wait, and for which reason
  const { readGame, writeGame } = await import('../lib/store.js');
  const stored = async () => (await readGame('_wall')).data;
  const tag = async () => (await readGame('_wall')).etag; // changes with every write of the board, whatever was written
  // How many times storage was asked for the board while fn ran. (In memory the store is a Map, and the board is its '_wall'.)
  const touches = async (fn) => {
    const get = Map.prototype.get;
    let n = 0;
    Map.prototype.get = function (key) { if (key === '_wall') n++; return get.call(this, key); };
    try { await fn(); } finally { Map.prototype.get = get; }
    return n;
  };
  // And how many times the board was written.
  const writes = async (fn) => {
    const put = Map.prototype.set;
    let n = 0;
    Map.prototype.set = function (key, value) { if (key === '_wall') n++; return put.call(this, key, value); };
    try { await fn(); } finally { Map.prototype.set = put; }
    return n;
  };
  // The brake, the limit per network and the 60 day rule are all about waiting, so this part runs on a clock that
  // moves only when it is told to. It starts two years back and never catches up with the real one, so nothing
  // it leaves behind (a count against a network, the time on a note) looks recent to whatever runs after it.
  const realNow = Date.now;
  let clock = realNow() - 730 * 864e5;
  Date.now = () => clock;
  const later = (ms) => { clock += ms; };
  const SEC = 1e3, MIN = 60e3, HOUR = 36e5, DAY = 864e5;
  // The whole site has an allowance of changes: 40 saved up, one back every 90 minutes (it has its own part
  // further down). The parts before that are about something else, so each that makes many changes starts from
  // a full allowance. Never called between a change and a wait that is measured from it.
  const refill = () => later(60 * HOUR);
  const LAMPS = ['off', 'amber', 'pink', 'periwinkle', 'butter'];
  const CAPS = ['dome', 'star', 'heart', 'square', 'dish'];
  const LOOK_CACHE = 'public, max-age=0, s-maxage=86400, stale-while-revalidate=600';
  const BOARD_CACHE = 'public, max-age=0, s-maxage=20, stale-while-revalidate=120';
  const set = (ip, part, value) => call('POST', { ip, body: { action: 'look', part, value } });
  const look = () => call('GET', { url: '/api/santa?look=1' });
  const lookNow = async () => (await look()).data;

  const first = await look();
  check('the machine starts with its lamp off and a dome cap', first.status === 200 && same(first.data, { lamp: 'off', cap: 'dome' }));
  check('the network keeps the look for a day and the browser does not keep it', first.headers['cache-control'] === LOOK_CACHE);
  check('one read of the look is one read of storage', (await touches(look)) === 1);
  const odd = await call('GET', { url: '/api/santa?look=1&x=7' });
  let oddOnes = odd.status === 400 && odd.data.error.code === 'bad_request' && odd.headers['cache-control'] === 'no-store';
  // Every one of these would otherwise be a copy of its own at the network, or no copy at all.
  const spellings = ['look=1&x=7', 'look=2', 'look=', 'look', 'look=%31', '%6cook=1', 'look=1&', '&look=1', 'look=1&look=1',
    'look=1&door=1', 'door=1&look=1', 'wall=1&look=1', 'look=1&wall=1', 'selftest=local&look=1'].map((q) => ({ url: `/api/santa?${q}` }));
  const untouched = await touches(async () => {
    const logins = ['Bearer anything', ''].map((authorization) => ({ url: '/api/santa?look=1', headers: { authorization } }));
    for (const ask of [...spellings, { query: { look: ['1', '1'] } }, { query: { look: '1', door: '1' } }, { query: { look: '1' } }, ...logins]) {
      const r = await call('GET', ask);
      oddOnes = oddOnes && r.status === 400 && r.data.error.code === 'bad_request' && r.headers['cache-control'] === 'no-store';
    }
  });
  check('an address with look in it is answered in its one plain spelling only, and storage is not read for the rest', oddOnes && untouched === 0);
  const plainBoard = await call('GET', { url: '/api/santa?wall=1' });
  const plainDoor = await call('GET', { url: '/api/santa?door=1' });
  check('the board is still answered at its own addresses', same(plainBoard.data, { notes: [] }) && plainBoard.headers['cache-control'] === BOARD_CACHE && same(plainDoor.data, { notes: [] }) && plainDoor.headers['cache-control'] === BOARD_CACHE);

  // The allowed values, and nothing else.
  let all = true;
  for (const [i, lamp] of [...LAMPS.slice(1), LAMPS[0]].entries()) { later(6 * SEC); const r = await set(`198.51.102.${i}`, 'lamp', lamp); all = all && r.status === 200 && r.data.lamp === lamp && (await lookNow()).lamp === lamp; }
  check('every lamp color on the list can be set', all);
  all = true;
  for (const [i, cap] of [...CAPS.slice(1), CAPS[0]].entries()) { later(6 * SEC); const r = await set(`198.51.102.${10 + i}`, 'cap', cap); all = all && r.status === 200 && r.data.cap === cap && (await lookNow()).cap === cap; }
  check('every button cap on the list can be set', all);
  refill();
  const bad = [
    { part: 'lamp', value: 'red' }, { part: 'lamp', value: 'green' }, { part: 'lamp', value: 'star' }, { part: 'cap', value: 'pink' },
    { part: 'lamp', value: 'Pink' }, { part: 'lamp', value: ' pink' }, { part: 'lamp', value: '' }, { part: 'lamp' }, { part: 'lamp', value: 2 },
    { part: 'lamp', value: ['pink'] }, { part: 'lamp', value: { pink: true } }, { part: 'lamp', value: null }, { part: 'lamp', value: '#ff66aa' },
    { part: 'lamp', value: 'pink'.repeat(500) }, { part: 'lamp', value: '<b>pink</b>' }, { part: 'color', value: 'pink' }, { part: 'constructor', value: 'pink' },
    { part: '__proto__', value: 'pink' }, { part: 'toString', value: 'pink' }, { part: ['lamp'], value: 'pink' }, { value: 'pink' }, { lamp: 'pink' },
    { lamp: 'pink', cap: 'star' }, {},
  ];
  let refusedAll = true;
  for (const body of bad) { const r = await call('POST', { ip: '198.51.103.1', body: { action: 'look', ...body } }); refusedAll = refusedAll && r.status === 400 && r.data.error.code === 'bad_look'; }
  check('anything that is not on the lists is refused', refusedAll && same(await lookNow(), { lamp: 'off', cap: 'dome' }));
  check('a refused value does not count against the network', (await set('198.51.103.1', 'lamp', 'pink')).status === 200);

  // Last one in stands, and the whole site takes one change every few seconds.
  const behind = await set('198.51.104.2', 'lamp', 'amber');
  check('a change right behind another is told to wait', behind.status === 429 && behind.data.error.code === 'machine_busy' && (await lookNow()).lamp === 'pink');
  check('the wait is for the machine, not for each setting', refused(await set('198.51.104.3', 'cap', 'star'), 'machine_busy'));
  later(4 * SEC);
  check('four seconds is still too soon', refused(await set('198.51.104.2', 'lamp', 'amber'), 'machine_busy'));
  later(SEC + 1);
  const second = await set('198.51.104.2', 'lamp', 'amber');
  check('two changes in a row: the later one stands', second.status === 200 && same(second.data, { lamp: 'amber', cap: 'dome' }) && same(await lookNow(), { lamp: 'amber', cap: 'dome' }));
  later(6 * SEC);
  const pair = await Promise.all([set('198.51.104.4', 'lamp', 'butter'), set('198.51.104.5', 'lamp', 'periwinkle')]);
  const won = pair.find((r) => r.status === 200);
  check('two at the same instant: one is taken, the other is told to wait', pair.map((r) => r.status).sort().join() === '200,429' && pair.find((r) => r.status === 429).data.error.code === 'machine_busy' && (await lookNow()).lamp === won.data.lamp);
  later(6 * SEC);
  const unwritten = await tag();
  later(6 * SEC);
  const again = await set('198.51.104.6', 'lamp', won.data.lamp);
  check('choosing what is already there is fine and writes nothing', again.status === 200 && same(again.data, won.data) && (await tag()) === unwritten);

  // A new note and a change to the look reach storage in the same instant. Whichever is second has to try
  // again, and the note still counts once against its network: a fourth note in ten minutes is taken, whichever
  // of the two got there first.
  let raced = true;
  for (const [n, noteFirst] of [true, false].entries()) {
    const ip = `198.51.110.${n}`;
    const note = () => call('POST', { ip, body: { action: 'door', strokes: [line(4, [n, n, 70, 70])] } });
    const turn = () => set(`198.51.110.${10 + n}`, 'cap', CAPS[1 + n]);
    for (let i = 0; i < 3; i++) raced = raced && (await note()).status === 200;
    later(6 * SEC);
    const both = await Promise.all(noteFirst ? [note(), turn()] : [turn(), note()]);
    raced = raced && both.every((r) => r.status === 200) && (await lookNow()).cap === CAPS[1 + n];
  }
  check('a note that had to try again behind a change to the look is counted once', raced && (await stored()).notes.length === 8);
  check('and a fifth is still one too many', (await call('POST', { ip: '198.51.110.1', body: { action: 'door', strokes: [line(4, [9, 9, 70, 70])] } })).status === 429);
  await call('POST', { body: { action: 'wall-clean', key: 'local-wall' } });

  // About 10 changes in 10 minutes for one network.
  refill();
  let taken = 0;
  let over = null;
  for (let i = 0; i < 11; i++) { later(6 * SEC); const r = await set('198.51.105.1', 'cap', CAPS[1 + (i % 4)]); if (r.status === 200) taken++; else over = r; }
  check('one network gets 10 tries in 10 minutes', taken === 10 && over && over.status === 429 && over.data.error.code === 'slow_down');
  later(6 * SEC);
  check('another network is not held up by that', (await set('198.51.105.2', 'cap', 'dome')).status === 200);
  later(10 * MIN);
  check('and the first network may go on ten minutes later', (await set('198.51.105.1', 'cap', 'heart')).status === 200);
  // It is tries that are counted, since each one reads storage: choosing what is already there ten times uses them up.
  let idleTries = true;
  for (let i = 0; i < 10; i++) idleTries = idleTries && (await set('198.51.105.3', 'cap', 'heart')).status === 200;
  later(6 * SEC);
  const eleventh = await set('198.51.105.3', 'cap', 'star');
  check('a try that changes nothing counts as one of the 10', idleTries && eleventh.status === 429 && eleventh.data.error.code === 'slow_down' && (await lookNow()).cap === 'heart');

  const kept = await stored();
  check('what is stored for the machine is two words and two times', Object.keys(kept).sort().join() === 'look,notes' && Object.keys(kept.look).sort().join() === 'at,cap,full,lamp'
    && typeof kept.look.at === 'number' && typeof kept.look.full === 'number' && !JSON.stringify(kept).includes('198.51.'));

  // The owner's switch for the board closes the machine's back too.
  const open = await lookNow();
  process.env.WALL_OFF = '1';
  later(6 * SEC);
  let shut = null;
  let shutSet = null;
  const whileShut = await touches(async () => { shut = await look(); shutSet = await set('198.51.106.1', 'lamp', 'pink'); });
  check('with the board closed the look reads as the defaults', same(shut.data, { lamp: 'off', cap: 'dome', off: true }) && shut.headers['cache-control'] === LOOK_CACHE);
  check('and nothing can be changed', shutSet.status === 403 && shutSet.data.error.code === 'wall_off');
  check('and storage is left alone', whileShut === 0);
  delete process.env.WALL_OFF;
  check('it is as it was when the board opens again', same(await lookNow(), open));

  // Both settings go back to the defaults 60 days after the last change to either.
  refill();
  await set('198.51.107.1', 'lamp', 'pink');
  later(30 * DAY);
  await set('198.51.107.2', 'cap', 'star');
  later(58 * DAY);
  const twoDaysLeft = await look();
  check('a change to one setting keeps both for another 60 days', same(twoDaysLeft.data, { lamp: 'pink', cap: 'star' }) && twoDaysLeft.headers['cache-control'] === LOOK_CACHE);
  // No copy at the network may outlive the look: what it may keep, and what it may hand out while it fetches a
  // new one, together never run past the 60 days.
  const keptFor = async () => (await look()).headers['cache-control'];
  later(DAY - 5 * MIN);
  const dayAndFiveMinutes = await keptFor();
  later(5 * MIN + 23 * HOUR);
  const anHour = await keptFor();
  later(HOUR - 1500);
  const aSecondAndAHalf = await keptFor();
  later(SEC);
  const lastSecond = await look();
  check('near the end the network may keep its copy only for as long as the look has left', dayAndFiveMinutes === 'public, max-age=0, s-maxage=86400, stale-while-revalidate=300'
    && anHour === 'public, max-age=0, s-maxage=3600' && aSecondAndAHalf === 'public, max-age=0, s-maxage=1');
  check('and in its last second not at all', same(lastSecond.data, { lamp: 'pink', cap: 'star' }) && lastSecond.headers['cache-control'] === 'no-store' && !('vercel-cache-tag' in lastSecond.headers));
  later(SEC / 2);
  const lapsed = await look();
  check('60 days after the last change both are back to the defaults', same(lapsed.data, { lamp: 'off', cap: 'dome' }) && lapsed.headers['cache-control'] === LOOK_CACHE);
  check('a choice made after that does not bring the old one back', same((await set('198.51.107.3', 'cap', 'heart')).data, { lamp: 'off', cap: 'heart' }));

  // The owner's tools: reset both settings, or pin them. Same key as the board's, and neither touches a note.
  const owner = (body) => call('POST', { body: { key: 'local-wall', ...body } });
  const note = await call('POST', { ip: '198.51.108.1', body: { action: 'door', strokes: [line(4, [10, 10, 60, 40]), line(1, [20, 20, 40, 40])] } });
  const notes = async () => (await call('GET', { query: { door: '1' } })).data.notes;
  // The page packs its lines itself (site/egg.js). It must pack them the way these checks do, which is the way
  // the server takes them: a marker line, and a scratch.
  const browser = {};
  new Function('window', (await import('node:fs')).readFileSync(new URL('../site/egg.js', import.meta.url), 'utf8'))(browser);
  const { pack, unpack } = browser.GachaEgg;
  const drawn = [[0, [12, 200, 40, 180, 90, 255, 0, 3]], [4, [5, 5, 250, 250]], [3, [7, 9, 7, 9, 11]]];
  check('the page packs a line the way the server does', drawn.every(([color, pts]) => pack(color, pts) === line(color, pts)));
  check('and reads back what it packed, a scratch included', drawn.every(([color, pts]) => { const back = unpack(pack(color, pts)); return back && back.color === color && back.pts.join() === pts.slice(0, pts.length - (pts.length % 2)).join(); })
    && unpack('5' + pack(0, [1, 2, 3, 4]).slice(1)) === null && unpack(pack(4, [1, 2])) === null);
  const oneNote = await notes();
  later(6 * SEC);
  await set('198.51.108.2', 'lamp', 'butter');
  check('resetting or pinning the look needs the key', (await call('POST', { body: { action: 'look-reset', key: 'nope' } })).status === 403
    && (await call('POST', { body: { action: 'look-pin', on: true } })).status === 403 && same(await lookNow(), { lamp: 'butter', cap: 'heart' }));
  const pinned = await owner({ action: 'look-pin', on: true });
  check('the owner can pin the look as it is', pinned.status === 200 && same(pinned.data, { lamp: 'butter', cap: 'heart', pinned: true }) && same(await lookNow(), { lamp: 'butter', cap: 'heart', pinned: true }));
  later(6 * SEC);
  const held = await set('198.51.108.3', 'lamp', 'pink');
  check('a pinned look refuses every change', held.status === 403 && held.data.error.code === 'look_pinned' && (await set('198.51.108.3', 'cap', 'dome')).status === 403
    && (await set('198.51.108.3', 'lamp', 'butter')).status === 403 && (await lookNow()).lamp === 'butter');
  check('a pin is one more stored flag and nothing else', Object.keys((await stored()).look).sort().join() === 'at,cap,full,lamp,pin');
  check('pinning takes a plain yes or no', (await owner({ action: 'look-pin', on: 'yes' })).status === 400 && (await owner({ action: 'look-pin' })).status === 400);
  const reset = await owner({ action: 'look-reset' });
  check('the owner can reset a pinned look, and it stays pinned', reset.status === 200 && same(reset.data, { lamp: 'off', cap: 'dome', pinned: true }) && same(await lookNow(), { lamp: 'off', cap: 'dome', pinned: true }));
  check('resetting and pinning leave the notes alone', same(await notes(), oneNote) && oneNote.length === 1 && oneNote[0].id === note.data.id);
  const wiped = await owner({ action: 'wall-clean' });
  check('wiping the board with no id still wipes every note, and leaves the look and its pin', wiped.status === 200 && same(wiped.data, { left: 0 }) && (await notes()).length === 0
    && same(await lookNow(), { lamp: 'off', cap: 'dome', pinned: true }));
  const unpinned = await owner({ action: 'look-pin', on: false });
  later(6 * SEC);
  check('unpinned, it can be changed again', unpinned.status === 200 && same(unpinned.data, { lamp: 'off', cap: 'dome' }) && same((await set('198.51.108.3', 'lamp', 'pink')).data, { lamp: 'pink', cap: 'dome' }));
  check('unpinning stores no flag', Object.keys((await stored()).look).sort().join() === 'at,cap,full,lamp');
  process.env.WALL_OFF = '1';
  check('the owner can reset while the board is closed', (await owner({ action: 'look-reset' })).status === 200);
  delete process.env.WALL_OFF;
  check('and that reset holds when it opens', same(await lookNow(), { lamp: 'off', cap: 'dome' }));
  // A pin is part of the look, so it goes when the look does.
  later(6 * SEC);
  await set('198.51.108.4', 'cap', 'dish');
  await owner({ action: 'look-pin', on: true });
  later(60 * DAY - MIN);
  check('a pin holds for 60 days', (await set('198.51.108.5', 'lamp', 'amber')).status === 403 && same(await lookNow(), { lamp: 'off', cap: 'dish', pinned: true }));
  later(MIN);
  check('then the look is back to the defaults and open again', same(await lookNow(), { lamp: 'off', cap: 'dome' }) && same((await set('198.51.108.5', 'lamp', 'amber')).data, { lamp: 'amber', cap: 'dome' }));

  // Servers do not share one clock. A change stamped a little ahead of this server's time is still the look,
  // and the wait before the next change is counted from that stamp. A time further ahead than an honest clock
  // could be is not believed at all.
  const plant = async (look) => { const cur = await readGame('_wall'); cur.data.look = look; await writeGame('_wall', cur.data, cur.etag); };
  later(6 * SEC);
  await plant({ lamp: 'pink', cap: 'star', at: Date.now() + 6 * SEC, pin: true });
  check('a look stamped by a clock a little ahead is the look, pin and all', same(await lookNow(), { lamp: 'pink', cap: 'star', pinned: true }));
  await plant({ lamp: 'pink', cap: 'star', at: Date.now() + 6 * SEC });
  const early = await set('198.51.111.1', 'lamp', 'amber');
  check('the wait is counted from that stamp', early.status === 429 && early.data.error.code === 'machine_busy' && (await lookNow()).lamp === 'pink');
  later(11 * SEC - 1);
  const stillEarly = refused(await set('198.51.111.2', 'lamp', 'amber'), 'machine_busy');
  later(1);
  check('and ends five seconds after it', stillEarly && same((await set('198.51.111.2', 'lamp', 'amber')).data, { lamp: 'amber', cap: 'star' }));
  await plant({ lamp: 'butter', cap: 'heart', at: Date.now() + 10 * MIN, pin: true });
  const tenAhead = await lookNow();
  await plant({ lamp: 'butter', cap: 'heart', at: Date.now() + DAY, pin: true, full: Date.now() + 30 * HOUR });
  const dayAhead = await look();
  check('a time a day ahead is not believed: the look reads as never set', same(tenAhead, { lamp: 'butter', cap: 'heart', pinned: true }) && same(dayAhead.data, { lamp: 'off', cap: 'dome' }) && dayAhead.headers['cache-control'] === LOOK_CACHE);
  const overIt = await set('198.51.111.3', 'cap', 'dish');
  check('and the next choice simply replaces it, allowance time and all', same(overIt.data, { lamp: 'off', cap: 'dish' }) && same((await stored()).look, { lamp: 'off', cap: 'dish', at: Date.now(), full: Date.now() + 90 * MIN }));

  // After a change the network is told to drop its copies of the read. On Vercel the function finds the way to
  // do that in a request context under this name; here a stand-in records what it is asked.
  const CONTEXT = Symbol.for('@vercel/request-context');
  const dropped = [];
  let broken = false;
  const downWith = (extra) => Object.assign(new Error('purge is down, token tok_do_not_log'), { token: 'tok_do_not_log', ...extra });
  globalThis[CONTEXT] = { get: () => ({ purge: { dangerouslyDeleteByTag: async (tag) => { dropped.push(tag); if (broken) throw downWith(broken); } } }) };
  const tagged = await look();
  check('the read is filed under one name at the network', tagged.headers['vercel-cache-tag'] === 'gs-look' && !('vercel-cache-tag' in odd.headers)
    && !('vercel-cache-tag' in (await call('GET', { query: { wall: '1' } })).headers));
  later(6 * SEC);
  await set('198.51.109.1', 'cap', 'square');
  check('a change drops the copies the network holds', same(dropped, ['gs-look']));
  await set('198.51.109.2', 'cap', 'star'); // too soon
  await set('198.51.109.2', 'cap', 'purple'); // not a choice
  later(6 * SEC);
  await set('198.51.109.2', 'cap', 'square'); // already there
  process.env.WALL_OFF = '1';
  await set('198.51.109.2', 'cap', 'star'); // closed
  delete process.env.WALL_OFF;
  check('a change that was refused or changed nothing drops nothing', dropped.length === 1);
  await owner({ action: 'look-pin', on: true });
  await set('198.51.109.2', 'cap', 'star'); // pinned
  await owner({ action: 'look-pin', on: false });
  await owner({ action: 'look-reset' });
  check('the owner tools drop the copies too', same(dropped, ['gs-look', 'gs-look', 'gs-look', 'gs-look']));
  // An owner tool that would change nothing writes nothing.
  later(6 * SEC);
  const idle = await tag();
  const resetAgain = await owner({ action: 'look-reset' });
  const unpinAgain = await owner({ action: 'look-pin', on: false });
  check('an owner tool that would change nothing writes nothing and drops nothing', resetAgain.status === 200 && same(resetAgain.data, { lamp: 'off', cap: 'dome' })
    && unpinAgain.status === 200 && same(unpinAgain.data, { lamp: 'off', cap: 'dome' }) && (await tag()) === idle && dropped.length === 4);
  check('so the next visitor is not told to wait behind it', (await set('198.51.109.4', 'lamp', 'pink')).status === 200);
  later(59 * DAY);
  await owner({ action: 'look-pin', on: false });
  later(DAY);
  check('and it does not start the 60 days again', same(await lookNow(), { lamp: 'off', cap: 'dome' }));
  await owner({ action: 'look-pin', on: true });
  later(59 * DAY);
  await owner({ action: 'look-pin', on: true });
  later(59 * DAY);
  check('pinning again does start them again', same(await lookNow(), { lamp: 'off', cap: 'dome', pinned: true }));
  await owner({ action: 'look-pin', on: false });
  const drops = dropped.length;
  const logged = [];
  const realError = console.error;
  console.error = (...args) => logged.push(args);
  later(6 * SEC);
  broken = { status: 503 };
  const anyway = await set('198.51.109.3', 'lamp', 'periwinkle');
  later(6 * SEC);
  broken = { status: 'tok_do_not_log' };
  const anyhow = await set('198.51.109.3', 'cap', 'heart');
  console.error = realError;
  broken = false;
  check('a change stands even when the network cannot be told', anyway.status === 200 && same(anyway.data, { lamp: 'periwinkle', cap: 'dome' }) && anyhow.status === 200
    && same(await lookNow(), { lamp: 'periwinkle', cap: 'heart' }) && dropped.length === drops + 2);
  check('and the log gets one fixed line and a status number, nothing else the failure carried', same(logged, [['look purge failed', 503], ['look purge failed', 0]]));

  // The whole site's allowance: 40 changes saved up, and one back every 90 minutes. Every stored change is a
  // write to storage, and this is what keeps the look inside the free plan's writes, whoever is asking and from
  // however many networks. What is kept for it is one more time: the moment the allowance is full again.
  const full = async () => (await stored()).look.full;
  const until = (t) => later(t - Date.now());
  const turn = (n, part, value) => set(`198.51.112.${n}`, part, value);
  later(30 * DAY); // long idle, so nothing of an older allowance is left to lean on
  await owner({ action: 'look-pin', on: true });
  await owner({ action: 'look-pin', on: false });
  check('once the allowance is full again, the next change to the look leaves its time out', Object.keys((await stored()).look).sort().join() === 'at,cap,lamp');
  later(6 * SEC);
  const burst = Date.now(); // when the first of the forty is taken
  let forty = true;
  for (let i = 0; i < 40; i++) { if (i) later(6 * SEC); forty = forty && (await turn(i, 'cap', CAPS[1 + (i % 4)])).status === 200; }
  check('the whole site has 40 changes saved up', forty && (await lookNow()).cap === 'dish' && (await full()) === burst + 60 * HOUR);
  const spentTag = await tag();
  const spentDrops = dropped.length;
  const fortyFirst = await turn(40, 'cap', 'dome'); // in the same instant as the fortieth, so the brake would refuse it too
  check('the 41st is refused, and it is the long wait that is named, not the short one', refused(fortyFirst, 'machine_resting'));
  later(6 * SEC);
  const andAgain = await turn(41, 'lamp', 'pink');
  check('a change the allowance refuses writes nothing and drops nothing', refused(andAgain, 'machine_resting') && (await tag()) === spentTag && dropped.length === spentDrops
    && same(await lookNow(), { lamp: 'periwinkle', cap: 'dish' }));
  check('choosing what is already there is still fine, and takes nothing', (await turn(42, 'cap', 'dish')).status === 200 && (await tag()) === spentTag);
  const pinSpent = await owner({ action: 'look-pin', on: true });
  const heldSpent = await turn(43, 'lamp', 'pink');
  const unpinSpent = await owner({ action: 'look-pin', on: false });
  const resetSpent = await owner({ action: 'look-reset' });
  check('the owner tools are not refused by it', pinSpent.status === 200 && unpinSpent.status === 200 && resetSpent.status === 200 && same(await lookNow(), { lamp: 'off', cap: 'dome' }));
  check('and a pinned look still says it is pinned, which is the longer wait of the two', heldSpent.status === 403 && heldSpent.data.error.code === 'look_pinned');
  later(6 * SEC);
  check('and they neither take from it nor give anything back', (await full()) === burst + 60 * HOUR && refused(await turn(43, 'lamp', 'pink'), 'machine_resting'));
  until(burst + 90 * MIN - 1);
  const notYet = await turn(44, 'lamp', 'pink');
  later(1);
  const oneBack = await turn(44, 'lamp', 'pink');
  later(6 * SEC);
  const onlyOne = await turn(45, 'cap', 'star');
  until(burst + 180 * MIN);
  const nextBack = await turn(45, 'cap', 'star');
  check('one comes back 90 minutes after the first was taken, and one more 90 minutes after that', refused(notYet, 'machine_resting') && same(oneBack.data, { lamp: 'pink', cap: 'dome' })
    && refused(onlyOne, 'machine_resting') && same(nextBack.data, { lamp: 'pink', cap: 'star' }));
  // Two different changes reach storage in the same instant, and there is one left. The conditional write puts
  // them in order, the second is judged again against what the first left, and it is the allowance that
  // refuses it.
  until(burst + 270 * MIN);
  let lastTwo = [];
  const lastWrites = await writes(async () => { lastTwo = await Promise.all([turn(46, 'lamp', 'amber'), turn(47, 'cap', 'heart')]); });
  const lastWon = lastTwo.find((r) => r.status === 200);
  check('two at the same instant for the last one: one is taken, one write, and the other is told the machine is resting', lastTwo.map((r) => r.status).sort().join() === '200,429'
    && refused(lastTwo.find((r) => r.status === 429), 'machine_resting') && lastWrites === 1 && (await full()) === burst + 60 * HOUR + 270 * MIN && same(await lookNow(), lastWon.data)
    && (same(lastWon.data, { lamp: 'amber', cap: 'star' }) || same(lastWon.data, { lamp: 'pink', cap: 'heart' })));
  // A time for the allowance that no honest clock could have written is not believed, so a bad value in
  // storage can never lock the machine. Up to ten minutes of difference between clocks is honest.
  later(6 * SEC);
  await plant({ lamp: 'off', cap: 'dome', at: Date.now(), full: Date.now() + 60 * HOUR + 10 * MIN + 6 * SEC });
  later(6 * SEC);
  const aheadButHonest = await turn(48, 'lamp', 'amber');
  await plant({ lamp: 'off', cap: 'dome', at: Date.now() - 6 * SEC, full: Date.now() + 60 * HOUR + 10 * MIN + 1 });
  const notBelieved = await turn(49, 'lamp', 'amber');
  const startedOver = (await full()) === Date.now() + 90 * MIN;
  await plant({ lamp: 'off', cap: 'dome', at: Date.now() - 6 * SEC, full: String(Date.now() + 60 * HOUR) });
  const notANumber = await turn(50, 'lamp', 'butter');
  check('an allowance time further off than an honest clock could put it is not believed', refused(aheadButHonest, 'machine_resting') && same(notBelieved.data, { lamp: 'amber', cap: 'dome' })
    && startedOver && same(notANumber.data, { lamp: 'butter', cap: 'dome' }) && (await full()) === Date.now() + 90 * MIN);
  await plant({ lamp: 'pink', cap: 'star', at: Date.now() - 60 * DAY, full: Date.now() + 30 * HOUR });
  const lapsedWithIt = await turn(51, 'cap', 'heart');
  check('a look that has lapsed takes its allowance time with it', same(lapsedWithIt.data, { lamp: 'off', cap: 'heart' }) && (await full()) === Date.now() + 90 * MIN);
  // The sum the design file gives, tried: somebody asks for a change every ten minutes for 30 days, each time
  // from another network and each time for something that is not there yet.
  later(30 * DAY);
  let lamp = (await lookNow()).lamp;
  let takenIn30 = 0;
  let onlyResting = true;
  const written = await writes(async () => {
    for (let k = 0; k <= 30 * 24 * 6; k++) {
      if (k) later(10 * MIN);
      const want = lamp === 'pink' ? 'amber' : 'pink';
      const r = await set(`198.51.113.${k % 200}`, 'lamp', want);
      if (r.status === 200) { takenIn30++; lamp = want; } else onlyResting = onlyResting && refused(r, 'machine_resting');
    }
  });
  check('asked every ten minutes for 30 days, the site takes 520 changes and writes storage 520 times', takenIn30 === 520 && written === 520 && onlyResting);
  delete globalThis[CONTEXT];

  // The old board is untouched by all of this.
  const board = await call('GET', { query: { wall: '1' } });
  check('the board read knows nothing of the look', same(board.data, { notes: [] }));

  // Put the clock back, and leave no look behind for whatever runs next.
  const cur = await readGame('_wall');
  delete cur.data.look;
  await writeGame('_wall', cur.data, cur.etag);
  check('the clock these checks ran on never caught up with the real one', clock < realNow());
  Date.now = realNow;
}
process.env.WALL_OFF = '1';
check('the board can be switched off', (await call('POST', { ip: '203.0.113.64', body: { action: 'wall', strokes: [line(0, [1, 1, 9, 9])] } })).status === 403 && (await call('GET', { query: { wall: '1' } })).data.off === true);
delete process.env.WALL_OFF;

// The 3D shapes come from one file made in Blender (tools/blender, then tools/pack-models.mjs). The page looks
// each shape up by name and refuses a file that lacks one, so the file and the page must agree, and the file
// must stay small enough for a phone: see docs/models.md for where these limits come from.
{
  const fs = await import('node:fs');
  const zlib = await import('node:zlib');
  const glb = fs.readFileSync(new URL('../site/assets/models.glb', import.meta.url));
  const jsonLength = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'));
  const bin = glb.subarray(20 + jsonLength + 8);
  // the same file with its description changed and its numbers kept, to see what the page makes of a bad one
  const remade = (edit, body = bin) => {
    const copy = structuredClone(json);
    edit(copy);
    let text = Buffer.from(JSON.stringify(copy));
    text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
    const head = Buffer.alloc(20), mid = Buffer.alloc(8);
    head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + body.length, 8);
    head.writeUInt32LE(text.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
    mid.writeUInt32LE(body.length, 0); mid.writeUInt32LE(0x004e4942, 4);
    return Buffer.concat([head, text, mid, body]);
  };
  const bytes = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  // The page's own reader, run on the file as shipped: the names it looks up are the objects' (nodes), not the meshes'.
  const { loadModels, loadWorks, SHAPES, WORKS } = await import('../site/toy3d.js');
  const reads = (buf) => loadModels(bytes(buf)).then(() => true, () => false);
  check('the page reads the model file', await reads(glb));
  check('the test can rebuild the file byte for byte', remade(() => {}).equals(glb));
  check('the page refuses a file with a shape missing', !(await reads(remade((j) => { j.nodes.find((n) => n.name === 'GS_capsule_hero_lid').name = 'GS_capsule_hero_lix'; }))));
  check('the page refuses a file cut short', !(await reads(remade(() => {}, bin.subarray(0, bin.length >> 1)))));
  const drawn = json.nodes.filter((n) => n.mesh !== undefined); // every object with a shape, counted one by one: a name or a mesh used twice must show
  const tris = new Map(drawn.map((n) => [n.name.replace(/^GS_/, ''), json.accessors[json.meshes[n.mesh].primitives[0].indices].count / 3]));
  const page = fs.readFileSync(new URL('../site/toy3d.js', import.meta.url), 'utf8');
  const asked = new Set([...page.matchAll(/\b(?:shape|part)\(\s*'([a-z_]+)'/g)].map((m) => m[1]));
  for (const size of ['capsule_', 'capsule_hero_']) for (const half of ['base', 'lid', 'roll']) asked.add(size + half); // looked up as lod + 'base'
  asked.add('capsule_pen');
  const listed = [...SHAPES, ...WORKS]; // the second list is the works behind the service door, which come in their own file (below)
  const unlisted = [...asked].filter((n) => !listed.includes(n)), idle = listed.filter((n) => !asked.has(n));
  check(`every shape the page draws is on its list of shapes${unlisted.length ? ' (not listed: ' + unlisted.join(', ') + ')' : ''}`, unlisted.length === 0);
  check(`the list names nothing the page does not draw${idle.length ? ' (not drawn: ' + idle.join(', ') + ')' : ''}`, idle.length === 0);
  const missing = SHAPES.filter((n) => !tris.has(n)), unused = [...tris.keys()].filter((n) => !SHAPES.includes(n));
  check(`the model file holds every shape on the list${missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''}`, missing.length === 0);
  check(`the model file holds nothing the page does not use${unused.length ? ' (unused: ' + unused.join(', ') + ')' : ''}`, unused.length === 0);
  check('no shape is in the file twice and no mesh is shared by two objects', tris.size === drawn.length && new Set(drawn.map((n) => n.mesh)).size === drawn.length);
  // a reader may trust the stated bounds (to skip drawing what is off screen), so they must be the stored whole numbers
  const bounds = json.meshes.map((m) => json.accessors[m.primitives[0].attributes.POSITION]).flatMap((a) => [...a.min, ...a.max]);
  check('every shape states its bounds as stored whole numbers', bounds.every((v) => Number.isInteger(v) && Math.abs(v) <= 32767) && bounds.some((v) => Math.abs(v) === 32767));
  const sum = (test) => [...tris].filter(([n]) => test(n)).reduce((a, [, t]) => a + t, 0);
  const wire = zlib.brotliCompressSync(glb).length;
  check(`the machine is at most 12,000 triangles (${sum((n) => !n.startsWith('capsule_'))})`, sum((n) => !n.startsWith('capsule_')) <= 12000);
  check(`a capsule in the window is at most 1,300 triangles (${sum((n) => /^capsule_(base|lid|roll)$/.test(n))})`, sum((n) => /^capsule_(base|lid|roll)$/.test(n)) <= 1300);
  check(`the large capsule is at most 5,000 triangles (${sum((n) => n.startsWith('capsule_hero_'))})`, sum((n) => n.startsWith('capsule_hero_')) <= 5000);
  check(`the marker is at most 700 triangles (${tris.get('capsule_pen')})`, tris.get('capsule_pen') <= 700);
  check(`the model file is at most 150 KB as sent (${Math.round(wire / 1024)} KB compressed)`, wire <= 150 * 1024);
  // The works behind the service door are a second file, which only somebody opening the door fetches. The
  // page must draw without it (every check above ran before it was read), and it has a budget of its own.
  const works = fs.readFileSync(new URL('../site/assets/works.glb', import.meta.url));
  const worksJson = JSON.parse(works.subarray(20, 20 + works.readUInt32LE(12)).toString('utf8'));
  const behind = worksJson.nodes.filter((n) => n.mesh !== undefined);
  const worksTris = new Map(behind.map((n) => [n.name.replace(/^GS_/, ''), worksJson.accessors[worksJson.meshes[n.mesh].primitives[0].indices].count / 3]));
  check('the page reads the works file', await loadWorks(bytes(works)).then(() => true, () => false));
  check('the two lists of shapes share no name', SHAPES.every((n) => !WORKS.includes(n)));
  const worksMissing = WORKS.filter((n) => !worksTris.has(n)), worksUnused = [...worksTris.keys()].filter((n) => !WORKS.includes(n));
  check(`the works file holds every shape on its list, and nothing else${worksMissing.length ? ' (missing: ' + worksMissing.join(', ') + ')' : ''}${worksUnused.length ? ' (unused: ' + worksUnused.join(', ') + ')' : ''}`, worksMissing.length === 0 && worksUnused.length === 0 && worksTris.size === behind.length);
  const worksSum = [...worksTris.values()].reduce((a, t) => a + t, 0), worksWire = zlib.brotliCompressSync(works).length;
  check(`the works are at most 5,000 triangles (${worksSum})`, worksSum <= 5000);
  check(`the works file is at most 45 KB as sent (${Math.round(worksWire / 1024)} KB compressed)`, worksWire <= 45 * 1024);
  // Parts that never move (the body's trims, the feet, the chamber) are built standing where they belong, so
  // the measurements they are built to are written twice: in site/toy3d.js and in tools/blender/machine.py.
  // If one changes without the other, the moving parts would shift and the fixed ones would stay behind.
  const blender = fs.readFileSync(new URL('../tools/blender/machine.py', import.meta.url), 'utf8');
  const num = '(-?\\d+(?:\\.\\d+)?)';
  const differ = [];
  for (const name of ['W', 'D', 'BASE', 'LOW_H', 'TOP_H', 'SHELL', 'HAT_TILT', 'FRONT', 'BOW']) {
    const js = page.match(new RegExp(`\\bconst ${name} = ${num};`)), py = blender.match(new RegExp(`^${name} = ${num}$`, 'm'));
    if (!js || !py || Number(js[1]) !== Number(py[1])) differ.push(name);
  }
  for (const name of ['DIAL', 'SLOT', 'CHUTE', 'HOLE']) {
    const js = page.match(new RegExp(`\\bconst ${name} = \\{ \\w: ${num}, \\w: ${num} \\};`)), py = blender.match(new RegExp(`^${name} = \\(${num}, ${num}\\)$`, 'm'));
    if (!js || !py || Number(js[1]) !== Number(py[1]) || Number(js[2]) !== Number(py[2])) differ.push(name);
  }
  // the service door: one line of numbers on the page, several in machine.py
  const door = (page.match(/const DOOR = \{[^}]*\}/) || [''])[0];
  for (const [name, js, py] of [
    ['door thickness', door.match(new RegExp(`\\bt: ${num}`)), blender.match(new RegExp(`^DOOR_W, DOOR_H, DOOR_T = ${num}, ${num}, ${num}$`, 'm'))?.slice(2)],
    ['door gap', door.match(new RegExp(`gap: ${num}`)), blender.match(new RegExp(`^DOOR_GAP = ${num}\\b`, 'm'))],
    ['hinge', door.match(new RegExp(`hinge: ${num}`)), blender.match(new RegExp(`^HINGE_X, HINGE_Y = ${num},`, 'm'))],
    ['keyhole', door.match(new RegExp(`keyhole: \\[${num}, ${num}\\]`)), blender.match(new RegExp(`^KEYHOLE = \\(${num}, ${num}\\)`, 'm'))],
    ['lock size', door.match(new RegExp(`lock: ${num}`)), blender.match(new RegExp(`^LOCK_SCALE = ${num}\\b`, 'm'))],
    ['lock standing out', door.match(new RegExp(`lockOut: ${num}`)), blender.match(new RegExp(`^LOCK_OUT = ${num}\\b`, 'm'))],
    ['bay depth', page.match(new RegExp(`const BAY = \\{ d: ${num} \\}`)), blender.match(new RegExp(`^BAY_W, BAY_H, BAY_D = ${num}, ${num}, ${num}$`, 'm'))?.slice(2)],
    ['note paper', page.match(new RegExp(`const BOARD = \\{ w: ${num}, h: ${num},`)), blender.match(new RegExp(`^BOARD_W, BOARD_H, BOARD_DROP = ${num}, ${num},`, 'm'))],
  ]) if (!js || !py || js.slice(1).map(Number).join() !== py.slice(1).map(Number).join()) differ.push(name);
  // where each thing in the bay rests: one table on the page, one in works.py
  const worksPy = fs.readFileSync(new URL('../tools/blender/works.py', import.meta.url), 'utf8');
  const table = (text, open, row) => Object.fromEntries([...(text.slice(text.indexOf(open)).split(/^\s*\}/m)[0]).matchAll(row)].map((m) => [m[1], m[2].split(',').map(Number).join()]));
  const jsPlaces = table(page, 'const PLACES = {', /^\s+(\w+): \[([^\]]+)\]/gm), pyPlaces = table(worksPy, 'PLACES = {', /^\s+'(\w+)': \(([^)]+)\)/gm);
  for (const name of ['BAY_CAP', 'BAY_COIN', 'PLUG_TALL']) {
    const js = page.match(new RegExp(`\\bconst ${name} = ${num};`)), py = worksPy.match(new RegExp(`^${name} = ${num}$`, 'm'));
    if (!js || !py || Number(js[1]) !== Number(py[1])) differ.push(name);
  }
  const names = new Set([...Object.keys(jsPlaces), ...Object.keys(pyPlaces)]);
  if (!names.size) differ.push('the places in the bay');
  for (const name of names) if (jsPlaces[name] !== pyPlaces[name]) differ.push('the place of ' + name);
  check(`the page and the Blender scripts agree on the machine's measurements${differ.length ? ' (differ or not found: ' + differ.join(', ') + '; change both, then rebuild the models)' : ''}`, differ.length === 0);
}

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
