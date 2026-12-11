// Shrinks the GLB that Blender writes into the one phones download. No dependencies.
//   node tools/pack-models.mjs models.raw.glb site/assets/models.glb
//
// Blender stores every number as a 32 bit float. This rewrites them as small whole numbers (the glTF
// extension KHR_mesh_quantization, which three.js reads without any decoder): positions and UVs as 16 bit,
// normals as 8 bit, indices as 16 bit, and vertices that end up identical are merged. The server's own
// gzip or brotli does the rest. Nothing here needs WebAssembly, which the site's security headers forbid.
//
// Squeezing a position into 16 bits means stretching each mesh to fill the number range, and the stretch is
// written on the mesh's own node as a scale and an offset. That is why tools/blender never puts a position
// or a turn on a mesh object (they go on a parent empty), and why site/toy3d.js undoes the stretch as it loads.
import fs from 'node:fs';
import zlib from 'node:zlib';

const [, , input, output] = process.argv;
if (!input || !output) { console.error('usage: node tools/pack-models.mjs in.glb out.glb'); process.exit(1); }

// ---------- read ----------
const file = fs.readFileSync(input);
if (file.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB file');
let json = null;
let bin = null;
for (let at = 12; at < file.length;) {
  const size = file.readUInt32LE(at);
  const kind = file.readUInt32LE(at + 4);
  const body = file.subarray(at + 8, at + 8 + size);
  if (kind === 0x4e4f534a) json = JSON.parse(body.toString('utf8'));
  else if (kind === 0x004e4942) bin = body;
  at += 8 + size;
}
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const READ = { 5120: ['getInt8', 1, 127], 5121: ['getUint8', 1, 255], 5122: ['getInt16', 2, 32767], 5123: ['getUint16', 2, 65535], 5125: ['getUint32', 4, 1], 5126: ['getFloat32', 4, 1] };
function read(index) {
  const acc = json.accessors[index];
  const view = json.bufferViews[acc.bufferView];
  const [fn, bytes, top] = READ[acc.componentType];
  const width = WIDTH[acc.type];
  const stride = view.byteStride || bytes * width;
  const data = new DataView(bin.buffer, bin.byteOffset + (view.byteOffset || 0) + (acc.byteOffset || 0));
  const out = new Float64Array(acc.count * width);
  for (let i = 0; i < acc.count; i++) for (let k = 0; k < width; k++) {
    const v = data[fn](i * stride + k * bytes, true);
    out[i * width + k] = acc.normalized ? v / top : v;
  }
  return { data: out, width, count: acc.count };
}

// ---------- rewrite ----------
const forbidden = (json.extensionsUsed || []).filter((e) => /transmission|volume|draco|meshopt/.test(e));
if (forbidden.length) throw new Error(`the page cannot afford these: ${forbidden.join(', ')}`);
if ((json.images || []).length) throw new Error('images are not shipped in the model file; the page paints its own');
const chunks = [];
let length = 0;
const views = [];
const accessors = [];
function store(typed, type, componentType, normalized, target, extra = {}) {
  const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
  const pad = (4 - (length % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); length += pad; }
  const width = WIDTH[type];
  const stride = typed.byteLength / (extra.count || typed.length / width);
  views.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, target, ...(target === 34962 && stride !== typed.BYTES_PER_ELEMENT * width ? { byteStride: stride } : {}) });
  chunks.push(bytes);
  length += bytes.length;
  accessors.push({ bufferView: views.length - 1, componentType, count: extra.count || typed.length / width, type, ...(normalized ? { normalized: true } : {}), ...(extra.min ? { min: extra.min, max: extra.max } : {}) });
  return accessors.length - 1;
}
const users = new Map(); // mesh number -> the nodes that show it
(json.nodes || []).forEach((node, i) => { if (node.mesh !== undefined) users.set(node.mesh, [...(users.get(node.mesh) || []), i]); });
const rows = [];
json.meshes.forEach((mesh, m) => {
  if (mesh.primitives.length !== 1) throw new Error(`${mesh.name}: one material per mesh, please (it has ${mesh.primitives.length})`);
  const prim = mesh.primitives[0];
  const pos = read(prim.attributes.POSITION);
  const nor = read(prim.attributes.NORMAL);
  const uv = prim.attributes.TEXCOORD_0 !== undefined ? read(prim.attributes.TEXCOORD_0) : null;
  const col = prim.attributes.COLOR_0 !== undefined ? read(prim.attributes.COLOR_0) : null;
  const index = read(prim.indices).data;
  for (const n of users.get(m) || []) {
    const node = json.nodes[n];
    if (node.matrix || node.translation || node.rotation || node.scale) throw new Error(`${node.name}: a mesh object must not be moved or turned; hang it from an empty instead`);
  }
  // the box the mesh lives in, and the cube it is stretched from
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.count; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos.data[i * 3 + k]); hi[k] = Math.max(hi[k], pos.data[i * 3 + k]); }
  const mid = lo.map((v, k) => (v + hi[k]) / 2);
  const half = Math.max(...lo.map((v, k) => (hi[k] - v) / 2)) || 1;
  if (uv) for (const v of uv.data) if (v < -1e-6 || v > 1 + 1e-6) throw new Error(`${mesh.name}: UVs must stay inside the 0..1 square`);
  // one key per vertex; equal keys are the same vertex
  const keep = new Map();
  const remap = new Uint32Array(pos.count);
  const P = [], N = [], T = [], C = [];
  for (let i = 0; i < pos.count; i++) {
    const p = [0, 1, 2].map((k) => Math.round(((pos.data[i * 3 + k] - mid[k]) / half) * 32767));
    const n = [0, 1, 2].map((k) => Math.round(nor.data[i * 3 + k] * 127));
    const t = uv ? [0, 1].map((k) => Math.round(Math.min(1, Math.max(0, uv.data[i * 2 + k])) * 65535)) : [];
    const c = col ? [0, 1, 2, 3].map((k) => (k < col.width ? Math.round(Math.min(1, Math.max(0, col.data[i * col.width + k])) * 65535) : 65535)) : [];
    const key = [...p, ...n, ...t, ...c].join(',');
    let id = keep.get(key);
    if (id === undefined) { id = keep.size; keep.set(key, id); P.push(...p); N.push(...n, 0); T.push(...t); C.push(...c); }
    remap[i] = id;
  }
  const count = keep.size;
  if (count > 65535) throw new Error(`${mesh.name}: too many vertices for 16 bit indices`);
  const tris = [];
  for (let i = 0; i < index.length; i += 3) { // a triangle that collapsed to a line or a point is dropped
    const a = remap[index[i]], b = remap[index[i + 1]], c = remap[index[i + 2]];
    if (a !== b && b !== c && a !== c) tris.push(a, b, c);
  }
  const p16 = Int16Array.from(P);
  const pMin = [0, 1, 2].map((k) => Math.min(...p16.filter((_, i) => i % 3 === k)));
  const pMax = [0, 1, 2].map((k) => Math.max(...p16.filter((_, i) => i % 3 === k)));
  // positions are stored three 16 bit numbers at a time, padded to four so every vertex starts on a 4 byte line
  const padded = new Int16Array(count * 4);
  for (let i = 0; i < count; i++) padded.set(p16.subarray(i * 3, i * 3 + 3), i * 4);
  const before = views.reduce((a, v) => a + v.byteLength, 0);
  // min and max are given as the stored whole numbers: a reader applies "normalized" to them as well
  prim.attributes = {
    POSITION: store(padded, 'VEC3', 5122, true, 34962, { count, min: pMin, max: pMax }),
    NORMAL: store(Int8Array.from(N), 'VEC3', 5120, true, 34962, { count }),
    ...(uv ? { TEXCOORD_0: store(Uint16Array.from(T), 'VEC2', 5123, true, 34962) } : {}),
    ...(col ? { COLOR_0: store(Uint16Array.from(C), 'VEC4', 5123, true, 34962) } : {}),
  };
  prim.indices = store(Uint16Array.from(tris), 'SCALAR', 5123, false, 34963);
  for (const n of users.get(m) || []) Object.assign(json.nodes[n], { translation: mid, scale: [half, half, half] });
  rows.push({ mesh: mesh.name, triangles: tris.length / 3, vertices: count, 'was vertices': pos.count, bytes: views.reduce((a, v) => a + v.byteLength, 0) - before });
});

// ---------- write ----------
json.accessors = accessors;
json.bufferViews = views;
json.buffers = [{ byteLength: length }];
json.extensionsUsed = [...new Set([...(json.extensionsUsed || []), 'KHR_mesh_quantization'])];
json.extensionsRequired = [...new Set([...(json.extensionsRequired || []), 'KHR_mesh_quantization'])];
delete json.textures; delete json.samplers; delete json.images;
json.asset = { version: '2.0', generator: 'Gacha Santa: tools/blender, tools/pack-models.mjs' };
let text = Buffer.from(JSON.stringify(json));
text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
let body = Buffer.concat(chunks);
body = Buffer.concat([body, Buffer.alloc((4 - (body.length % 4)) % 4)]);
const head = Buffer.alloc(12);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + text.length + 8 + body.length, 8);
const part = (kind, data) => { const h = Buffer.alloc(8); h.writeUInt32LE(data.length, 0); h.writeUInt32LE(kind, 4); return Buffer.concat([h, data]); };
const glb = Buffer.concat([head, part(0x4e4f534a, text), part(0x004e4942, body)]);
fs.writeFileSync(output, glb);

console.table(rows);
const sum = (key) => rows.reduce((a, r) => a + r[key], 0);
console.log(`${rows.length} meshes, ${sum('triangles')} triangles, ${sum('vertices')} vertices (${sum('was vertices')} before merging)`);
console.log(`extensions: ${json.extensionsUsed.join(', ')}`);
console.log(`${input}: ${file.length} bytes  ->  ${output}: ${glb.length} bytes, ${zlib.gzipSync(glb, { level: 9 }).length} gzip, ${zlib.brotliCompressSync(glb).length} brotli`);
