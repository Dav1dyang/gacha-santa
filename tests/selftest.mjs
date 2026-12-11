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
  for (const name of ['BAY_CAP', 'BAY_COIN']) {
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
