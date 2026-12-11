// Plays a whole party against the API with in-memory storage: create, join, draw, reveal, rescue link, delete.
//   npm test
process.env.SANTA_MEM = '1';
process.env.SELFTEST_KEY = 'local';
const { default: handler } = await import('../api/santa.js');

function call(method, { query = {}, body = {}, ip = '203.0.113.9' } = {}) {
  return new Promise((resolve) => {
    const req = { method, query, body, headers: { host: 'localhost', 'x-real-ip': ip } };
    const res = {
      code: 200,
      setHeader() {},
      status(code) { this.code = code; return this; },
      json(data) { resolve({ status: this.code, data }); },
      end() { resolve({ status: this.code, data: null }); },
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
process.env.WALL_OFF = '1';
check('the board can be switched off', (await call('POST', { ip: '203.0.113.64', body: { action: 'wall', strokes: [line(0, [1, 1, 9, 9])] } })).status === 403 && (await call('GET', { query: { wall: '1' } })).data.off === true);
delete process.env.WALL_OFF;

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
