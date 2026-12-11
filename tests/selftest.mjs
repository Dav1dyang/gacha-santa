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
  check('pen lines and scratches share one note', mixed.status === 200 && mixed.data.id === scratch.data.id && same((await wallOf())[0].s.map((l) => l[0]), ['4', '1']));
  check('a color that does not exist is refused', (await post('198.51.100.21', { action: 'wall', strokes: [line(5, [10, 10, 60, 40])] })).status === 400);
  const scratches = (n) => Array.from({ length: n }, () => line(4, [0, 0, 255, 255, 0, 255, 255, 0]));
  const tooLong = await post('198.51.100.21', { action: 'wall', strokes: scratches(40) });
  check('scratches count toward the same length of line', tooLong.status === 400 && tooLong.data.error.code === 'bad_note');
  const tooMany = await post('198.51.100.21', { action: 'wall', strokes: Array.from({ length: 41 }, () => line(4, [1, 1, 2, 2])) });
  check('a note of more than 40 lines is refused, scratches or not', tooMany.status === 400 && tooMany.data.error.code === 'bad_note');
  check('a refused note changes nothing', (await wallOf()).length === 1);
  const rubbed = await post('198.51.100.20', { action: 'wall', id: scratch.data.id, secret: scratch.data.secret, strokes: [] });
  check('its maker can rub a scratch out', rubbed.status === 200 && rubbed.data.id === null && (await wallOf()).length === 0);

  // 61 scratched notes from 61 networks: the board keeps the newest 60.
  const ids = [];
  for (let i = 0; i < 61; i++) ids.push((await post(`198.51.101.${i}`, { action: 'wall', strokes: [line(4, [i, i, 90, 90])] })).data.id);
  const full = await wallOf();
  check('the board still keeps 60 notes and the oldest gives way', full.length === 60 && !full.some((n) => n.id === ids[0]) && full[0].id === ids[1] && full[59].id === ids[60]);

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
process.env.WALL_OFF = '1';
check('the board can be switched off', (await call('POST', { ip: '203.0.113.64', body: { action: 'wall', strokes: [line(0, [1, 1, 9, 9])] } })).status === 403 && (await call('GET', { query: { wall: '1' } })).data.off === true);
delete process.env.WALL_OFF;

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
