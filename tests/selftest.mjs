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

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
