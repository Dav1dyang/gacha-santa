// Gacha Santa, the 3D capsule station (three.js).
// The shape follows the tall single-column capsule machines: a flat cap, a bowed clear window over the
// capsules, a seam, then a coin unit, a big round handle and a round capsule door, with the name down the
// side. It is drawn soft and matte like a clay toy, in strawberry red with a floppy Santa hat.
// This file only draws and simulates; play.js decides what happens when.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ---------- models ----------
// The solid shapes are modelled in Blender (tools/blender) and arrive in one small file, /models.glb.
// It is read once, before anything is drawn, and shared by the machine and by the loose capsule.
// Only the shapes are taken from it: colors, faces and labels are still made here, where they can change,
// and every part that moves is still put in its place by the numbers in this file (docs/models.md lists
// the parts, and which of them are built standing where they belong).
// SHAPES names every shape the page draws. A file that lacks one is refused whole, before anything is
// built, so the still picture stays up instead of the machine failing halfway through a reveal.
export const SHAPES = [
  'body', 'feet', 'chamber', 'lining', 'bin_floor', 'flats', 'trim_cream', 'trim_coral', 'clear_trim', 'card_paper', 'slip_paper', 'screws',
  'lamp_seat', 'lamp', 'funnel', 'return_btn', 'cap_star', 'cap_heart', 'cap_square', 'cap_dish', 'service_door', 'service_trim', 'service_paper',
  'lock', 'lock_keyhole', 'shell_glass', 'shell_beads', 'shell_cheek', 'hat_cone', 'hat_trim', 'door_flap', 'door_pull',
  'dial_knob', 'dial_grip', 'dial_glow', 'coin',
  'capsule_base', 'capsule_lid', 'capsule_roll', 'capsule_hero_base', 'capsule_hero_lid', 'capsule_hero_roll', 'capsule_pen',
];
// WORKS names the shapes behind the service door. They come in a second file, /works.glb, which nobody
// fetches until a door is about to open. Like the first, it is refused whole if it lacks a shape.
export const WORKS = ['bay_liner', 'bay_fittings', 'bay_bulb', 'socket', 'plug', 'switch_plug', 'gear_big', 'gear_mid', 'gear_small', 'pawl', 'bell', 'loose_screw', 'latch', 'key', 'key_ring'];
const shapes = new Map();
export const loadModels = (bytes) => readShapes(bytes, SHAPES, 'models.glb');
export const loadWorks = (bytes) => readShapes(bytes, WORKS, 'works.glb');
async function readShapes(bytes, names, file) {
  const gltf = await new GLTFLoader().parseAsync(bytes, '');
  const p = new THREE.Vector3();
  const found = new Map();
  const undone = new WeakSet();
  gltf.scene.traverse((node) => {
    if (!node.isMesh) return;
    // The file stores positions as small whole numbers stretched to fill their range, and each mesh's node
    // carries the stretch (see tools/pack-models.mjs). Undo it once, so a shape can hang from any object.
    // (Once per mesh: two objects that share a mesh share its numbers too.)
    if (!undone.has(node.geometry)) {
      const from = node.geometry.attributes.position;
      const to = new THREE.Float32BufferAttribute(from.count * 3, 3);
      node.updateMatrix();
      for (let i = 0; i < from.count; i++) { p.fromBufferAttribute(from, i).applyMatrix4(node.matrix); to.setXYZ(i, p.x, p.y, p.z); }
      node.geometry.setAttribute('position', to);
      node.geometry.computeBoundingBox();
      node.geometry.computeBoundingSphere();
      undone.add(node.geometry);
    }
    found.set(node.name.replace(/^GS_/, ''), node.geometry);
  });
  const missing = names.filter((name) => !found.has(name));
  if (missing.length) throw new Error(`${file} lacks ${missing.join(', ')}`);
  for (const name of names) shapes.set(name, found.get(name));
}
const shape = (name) => { const geo = shapes.get(name); if (!geo) throw new Error(`no shape called "${name}" has been read`); return geo; };

// One palette for the machine and the page (see the color notes in site/style.css).
// Capsules: six pastel hues spaced around the wheel at similar lightness and strength, so no one color shouts.
// (Pink rather than red, so a capsule never disappears against the red body.)
const COLORS = ['#F59AB9', '#FAD86F', '#80BDFB', '#80DAAC', '#BD9FF2', '#F9A870'];
const BODY = 0xef6567; // strawberry red: the hat
const WHITE = 0xe7dece; // the body: warm white molded plastic, a step deeper than it began (0xefe8dc), so it does not fade into the light page
const WHITE_LO = 0xddd3c4;
const CORAL = 0xef7068; // the lid and the ring the dial sits in
const STEEL = 0xc9ccd2;
const MINT = 0x80daac;
const CREAM = 0xfff1de;
const SNOW = 0xfff8ee;
const PLUM = 0x3b1f47; // the darkest tone on the machine: a warm violet instead of black
const INK_CSS = '#29204D';
// The lamp's wire can be plugged into five sockets, and the socket sets the color a free machine's lamp rests at.
// No red and no green: the lamp keeps those for a token.
const LAMP_COLORS = { off: '#EDE7DC', amber: '#F9A04A', pink: '#F59AB9', periwinkle: '#9FA8F7', butter: '#FAD86F' };

// The machine is a tall square column. BIN is the inside of its upper half, where capsules live.
const W = 1.6;
const D = 1.6;
const BASE = 0.14; // height of the little feet
const LOW_H = 2.24; // lower half, with the handle and the coin unit
const TOP_H = 1.44; // upper half, with the capsules
const SEAM = BASE + LOW_H;
const BIN = { x: W / 2 - 0.1, zBack: -D / 2 + 0.1, zFront: D / 2 + 0.04, floor: SEAM + 0.02, top: SEAM + TOP_H - 0.02 };
const SHELL = 0.62; // how much of the upper half's depth is clear shell rather than wall
const HAT_TILT = -0.22;
const MAX_BALLS = 24;
const G = 9.5;
// Where things sit on the front panel.
const FRONT = 0.83;
const DIAL = { x: 0.2, y: 1.12 };
const SLOT = { x: -0.2, y: 1.88 };
const CHUTE = { x: -0.38, y: 0.58 };

// ---------- materials ----------
// The look is soft clay: matte and rounded, with a faint grain you can almost feel, a velvet sheen at the
// edges, and warm light. The grain is a small mottled picture used as a bump map.
let grainTex = null;
function grain() {
  if (grainTex) return grainTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { // soft light and dark freckles; drawn wrapped so the picture tiles
    const x = Math.random() * 128, y = Math.random() * 128, r = 1 + Math.random() * 3.5;
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.1)';
    for (const [ox, oy] of [[0, 0], [128, 0], [-128, 0], [0, 128], [0, -128]]) { g.beginPath(); g.arc(x + ox, y + oy, r, 0, Math.PI * 2); g.fill(); }
  }
  grainTex = new THREE.CanvasTexture(c);
  grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping;
  grainTex.repeat.set(5.6, 5.6); // the models' UVs are in scene units (one square is 2.56 of them), so a freckle is one size on every part
  return grainTex;
}
const clay = (color, extra) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.82, metalness: 0, sheen: 0.7, sheenRoughness: 0.55, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.65), bumpMap: grain(), bumpScale: 0.6, ...extra });
const fuzz = (color) => clay(color, { roughness: 1, sheen: 1, sheenRoughness: 0.8, bumpScale: 1.4 });
const satin = (color, extra) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.4, ...extra });
const flat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
const solid = (mesh, cast = true) => { mesh.castShadow = cast; mesh.receiveShadow = true; return mesh; };
// Light shared by both scenes: warm from above, a violet bounce from below so shadows are colored instead of
// grey, and a cool rim from behind that picks out the edges.
function light(scene, renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps the pastels true while letting highlights roll off softly
  renderer.toneMappingExposure = 1.24;
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0xe4dcff, 1.25));
  const rim = new THREE.DirectionalLight(0xdfe4ff, 0.8);
  rim.position.set(4.5, 3.5, -4);
  scene.add(rim);
  const sun = new THREE.DirectionalLight(0xfff1e0, 1.6);
  sun.position.set(-3.2, 6.5, 5.5);
  scene.add(sun);
  return sun;
}

// A tiny sleepy face: two eyes, a smile and blush. squash evens out stretched textures.
function face(g, x, y, s, squash = 1) {
  g.save();
  g.translate(x, y);
  g.scale(squash, 1);
  g.fillStyle = INK_CSS;
  for (const side of [-1, 1]) { g.beginPath(); g.arc(side * s * 1.15, 0, s * 0.3, 0, Math.PI * 2); g.fill(); }
  g.beginPath(); g.arc(0, s * 0.12, s * 0.42, 0.25, Math.PI - 0.25); g.lineWidth = s * 0.16; g.lineCap = 'round'; g.strokeStyle = INK_CSS; g.stroke();
  g.fillStyle = 'rgba(255,110,120,.5)';
  for (const side of [-1, 1]) { g.beginPath(); g.ellipse(side * s * 1.95, s * 0.55, s * 0.5, s * 0.3, 0, 0, Math.PI * 2); g.fill(); }
  g.restore();
}

// ---------- capsules: a clear top over a colored bottom with a tiny face, and a rolled paper slip inside ----------
// Shared by the machine and by the capsule that rolls loose over the page. The shapes come from Blender in
// two sizes: a light one for the pile in the window, and a finer one (big) for the capsule you crack open.
// Each capsule is three pieces and three draws: the clear lid, the bowl (with its seam band and the tray
// that closes it), and the slip. Where things sit in the two pictures below is set by the UVs in
// tools/blender/capsule.py; the numbers here match the ones there.
function capsuleKit(big = false) {
  const lod = big ? 'capsule_hero_' : 'capsule_';
  const clearTop = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.24, roughness: 0.05, clearcoat: 1, envMapIntensity: 2.4, depthWrite: false });
  const picture = (size, paint) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    paint(c.getContext('2d'), size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false; // the model's UVs count down from the top of the picture, as the canvas does
    tex.anisotropy = 4;
    return tex;
  };
  // The slip of paper: candy stripes, the same ones the reveal card wears. Under the sheet in the same
  // picture are its two rolled ends and the red of the ribbon it is tied with.
  const paperMat = new THREE.MeshStandardMaterial({ roughness: 0.9, map: picture(big ? 256 : 128, (g, s) => {
    g.fillStyle = '#FFF8EE'; g.fillRect(0, 0, s, s);
    g.save(); g.beginPath(); g.rect(0, 0, s, s * 0.7); g.clip();
    g.fillStyle = '#FFC9D6';
    const step = s / 6, lean = s * 0.7 * (2 / 0.7 / 3); // six stripes round the roll, slanting so they meet themselves at the seam
    for (let k = 0; k < 11; k++) { const x = (k + 0.255) * step; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + step * 0.49, 0); g.lineTo(x + step * 0.49 - lean, s * 0.7); g.lineTo(x - lean, s * 0.7); g.closePath(); g.fill(); }
    g.restore();
    for (const x of [0.14, 0.4]) {
      const shade = g.createRadialGradient(s * x, s * 0.86, 0, s * x, s * 0.86, s * 0.12); shade.addColorStop(0, '#F1DCCB'); shade.addColorStop(1, '#FFF8EE'); g.fillStyle = shade; g.fillRect(s * (x - 0.13), s * 0.73, s * 0.26, s * 0.26);
      // Seen end on, a rolled sheet is a spiral: the edge of the paper winding in to the middle.
      g.beginPath();
      for (let i = 0; i <= 60; i++) { const a = (i / 60) * Math.PI * 5.2 + (x > 0.3 ? 2 : 0), rr = s * (0.012 + 0.088 * (i / 60)); g[i ? 'lineTo' : 'moveTo'](s * x + Math.cos(a) * rr, s * 0.86 + Math.sin(a) * rr); }
      g.lineWidth = Math.max(1, s * 0.011); g.lineCap = 'round'; g.strokeStyle = '#E2C2AC'; g.stroke();
    }
    g.fillStyle = '#EF6567'; g.fillRect(s * 0.58, s * 0.77, s * 0.42, s * 0.23);
  }) });
  // The prize capsule wears a star where the others have a face, and carries a stubby paint marker instead
  // of a slip. The marker's three colors are painted on its corners in Blender.
  const penMat = satin(0xffffff, { vertexColors: true });
  const colorMats = new Map();
  function colorMat(hex, star) {
    const key = hex + (star ? '*' : '');
    if (colorMats.has(key)) return colorMats.get(key);
    // The picture is a flat view of the bowl centered on the face, so the face is drawn as it should look.
    const mat = satin(0xffffff, { map: picture(big ? 512 : 256, (g, s) => {
      g.fillStyle = hex; g.fillRect(0, 0, s, s);
      g.fillStyle = '#FFF3E6'; g.fillRect(0, s * 0.89, s * 0.34, s * 0.11); // the seam band and the tray take their cream from this corner
      if (star) {
        g.save(); g.translate(s * 0.5, s * 0.432);
        g.beginPath();
        for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2; const rr = s * (i % 2 ? 0.084 : 0.174); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
        g.closePath(); g.lineJoin = 'round'; g.lineWidth = s * 0.034; g.strokeStyle = '#FAD86F'; g.stroke(); g.fillStyle = '#FAD86F'; g.fill();
        g.restore();
        face(g, s * 0.5, s * 0.451, s * 0.036);
      } else face(g, s * 0.5, s * 0.44, s * 0.092);
    }) });
    colorMats.set(key, mat);
    return mat;
  }
  function capsule(hex, r, star = false) {
    const g = new THREE.Group();
    const roll = new THREE.Mesh(shape(star ? 'capsule_pen' : lod + 'roll'), star ? penMat : paperMat); // the paper, leaning inside the clear half
    roll.position.set(0.05, 0.3, 0);
    roll.rotation.set(0.25, 0, -0.5);
    const lid = new THREE.Mesh(shape(lod + 'lid'), clearTop);
    lid.renderOrder = 2;
    const base = solid(new THREE.Mesh(shape(lod + 'base'), colorMat(hex, star)));
    g.add(base, roll, lid);
    g.userData.parts = { lid, base, roll };
    g.scale.setScalar(r);
    g.renderOrder = 2;
    return g;
  }
  return { capsule };
}

export function createToy(canvas, { reduced = false, labels = {}, bare = false, fixedRes = false } = {}) {
  let R = 0.2; // capsule radius; setCount sizes it to the party
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  let res = Math.min(window.devicePixelRatio || 1, 2); // drawn sharpness; a slow phone steps it down (see frame)
  renderer.setPixelRatio(res);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // shadows are redrawn only on frames where something moved

  const scene = new THREE.Scene();
  const sun = light(scene, renderer);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 5.4, bottom: -1, near: 1, far: 18 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 6;

  const camera = new THREE.PerspectiveCamera(26, 0.8, 0.1, 50);
  camera.position.set(0, 4.5, 11.6);
  camera.lookAt(0, 2.22, 0);

  const rig = new THREE.Group(); // the whole machine; it turns a little toward the pointer or the tilt
  scene.add(rig);
  const BASE_TURN = -0.36;
  rig.rotation.y = BASE_TURN;

  // ---------- materials and small builders ----------
  const part = (name, mat, cast = true) => solid(new THREE.Mesh(shape(name), mat), cast); // a shape from the model file
  const add = (mesh, x, y, z, parent = rig) => { mesh.position.set(x, y, z); parent.add(mesh); return mesh; };

  // ---------- body: one tall, narrow column, like the capsule machines it is modeled on ----------
  // Lower half: the works. Upper half: a chamber open at the front, closed by a bowed clear window.
  const red = clay(BODY);
  const white = satin(WHITE, { roughness: 0.55, clearcoat: 0.25 });
  const steel = satin(STEEL, { roughness: 0.35, metalness: 0.6 });
  const trim = fuzz(SNOW);
  const lower = add(part('body', white), 0, BASE + LOW_H / 2, 0);
  add(part('feet', satin(WHITE_LO, { roughness: 0.55, clearcoat: 0.25 })), 0, 0, 0);
  // The chamber: walls that make a U seen from above (the arms stop short of the front, where the clear
  // shell takes over) under the band that closes the top. One piece. The coral lid sits on it, flush with
  // the body, so the window bulges out from under it; the wide ring the dial sits in is the same piece.
  const chamber = add(part('chamber', white, false), 0, 0, 0); // it casts no shadow: otherwise the capsules would sit in the dark
  const coralTrim = add(part('trim_coral', satin(CORAL, { roughness: 0.5, clearcoat: 0.3 }), false), 0, 0, 0);
  const bodyParts = [lower, chamber, coralTrim];
  const lining = new THREE.MeshStandardMaterial({ color: 0xf8d9cf, roughness: 1, side: THREE.DoubleSide }); // a pale tint of the lid's coral, so the window stays part of the machine
  add(new THREE.Mesh(shape('lining'), lining), 0, 0, 0).receiveShadow = true;
  // the lid's little lock button, laid on its back with its face to the front; a tap turns it about its own axis
  const lock = add(part('lock', steel), 0.52, SEAM + TOP_H + 0.14, D / 2 + 0.03);
  lock.rotation.x = Math.PI / 2;
  lock.add(new THREE.Mesh(shape('lock_keyhole'), flat(PLUM)));
  // Everything that is a flat patch of plain color, in one piece with its colors painted on: the three air
  // holes in the side, the vent slots in the back, the dark inside of the exit, and the part lines.
  add(new THREE.Mesh(shape('flats'), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })), 0, 0, 0);
  // The cream fittings that never move: the pill the coin unit sits on,
  // the raised lip round the exit and the scoop tray under it.
  add(part('trim_cream', clay(CREAM)), 0, 0, 0);

  // ---------- the container: one clear shell, flat at the sides and bowed outward at the front like a visor ----------
  // Clear plastic is drawn the way it looks in life: almost invisible face-on, milkier where it turns away,
  // with bright molded edges and soft reflections lying on the curve.
  const WIN_H = TOP_H - 0.02;
  const WIN_Y = SEAM + TOP_H / 2;
  const BOW = 0.26; // how far the front bulges
  const WIN_R = ((WIN_H * WIN_H) / 4 + BOW * BOW) / (2 * BOW);
  const WIN_A = Math.asin(WIN_H / 2 / WIN_R);
  const WIN_Z = D / 2 - WIN_R * Math.cos(WIN_A);
  const GX = W / 2 - 0.012; // the shell sits just inside the body's outline
  const glass = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { tint: { value: new THREE.Color(0xe9edff) }, base: { value: 0.1 }, edge: { value: 0.6 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: [
      'uniform vec3 tint; uniform float base; uniform float edge; varying vec3 vN; varying vec3 vV;',
      'void main(){',
      '  float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);',
      '  gl_FragColor = vec4(mix(tint, vec3(1.0), f), base + f * edge);',
      '  #include <colorspace_fragment>',
      '}',
    ].join('\n'),
  });
  const shell = new THREE.Group();
  add(shell, 0, WIN_Y, 0);
  shell.add(new THREE.Mesh(shape('shell_glass'), glass)); // the bowed front and the two flat sides
  // The far side is never seen from outside, so it is backed with lining: otherwise the page shows through it.
  const farSide = new THREE.Mesh(shape('shell_cheek'), lining);
  farSide.position.set(-GX + 0.006, 0, WIN_Z);
  shell.add(farSide);
  const hideFarSide = () => { farSide.position.x = (Math.sin(rig.rotation.y) > 0 ? 1 : -1) * (GX - 0.006); }; // it swaps sides when the machine is turned around
  // molded edges: a soft clear rod along every edge of the shell, bright at its rims
  const bead = glass.clone();
  bead.uniforms.tint.value = new THREE.Color(0xffffff);
  bead.uniforms.base.value = 0.3;
  bead.uniforms.edge.value = 0.7;
  shell.add(new THREE.Mesh(shape('shell_beads'), bead));
  // reflections painted onto the curve itself, so they bend with it
  const shine = document.createElement('canvas');
  shine.width = 512; // runs bottom to top of the window
  shine.height = 384; // runs left to right
  {
    const g = shine.getContext('2d');
    g.translate(512, 0);
    g.rotate(Math.PI / 2); // from here on: x across the window (0..384), y down it (0..512)
    const top = g.createLinearGradient(0, 0, 0, 90);
    top.addColorStop(0, 'rgba(255,255,255,.45)'); top.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = top; g.fillRect(0, 0, 384, 90);
    const low = g.createLinearGradient(0, 512, 0, 420);
    low.addColorStop(0, 'rgba(255,255,255,.35)'); low.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = low; g.fillRect(0, 420, 384, 92);
    g.filter = 'blur(5px)';
    for (const [x, w, a] of [[40, 46, 0.6], [102, 15, 0.48]]) { // two slanted streaks down the left
      g.fillStyle = `rgba(255,255,255,${a})`;
      g.beginPath(); g.moveTo(x + 56, 180); g.lineTo(x + 56 + w, 180); g.lineTo(x + w, 430); g.lineTo(x, 430); g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.6)'; // a soft window-shaped glint on the right, clear of the display card
    g.beginPath(); g.roundRect(300, 190, 40, 64, 14); g.fill();
    g.filter = 'none';
  }
  const shineTex = new THREE.CanvasTexture(shine);
  shineTex.colorSpace = THREE.SRGBColorSpace;
  const shineGeo = new THREE.CylinderGeometry(WIN_R + 0.004, WIN_R + 0.004, GX * 2 - 0.06, 48, 1, true, -WIN_A, WIN_A * 2);
  shineGeo.rotateZ(Math.PI / 2);
  const shineMesh = new THREE.Mesh(shineGeo, new THREE.MeshBasicMaterial({ map: shineTex, transparent: true, depthWrite: false }));
  shineMesh.position.z = WIN_Z;
  shell.add(shineMesh);
  shell.traverse((o) => { if (o.isMesh) o.renderOrder = o === shineMesh ? 5 : o.material === bead ? 4 : 3; });
  // the floor of the container
  const binFloor = add(new THREE.Mesh(shape('bin_floor'), new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true })), 0, 0, 0);
  binFloor.receiveShadow = true;
  // the hole the capsules leave by, usually buried under them: a shallow dish in the floor, its tones painted on
  const HOLE = { x: 0, z: 0.14 };

  // ---------- printed art: display card, stickers, decals ----------
  function art(w, h, paint, scale = 256) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale);
    c.height = Math.round(h * scale);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    mesh.renderOrder = 8;
    mesh.repaint = () => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); paint(g, c.width, c.height); tex.needsUpdate = true; };
    mesh.touch = (fn) => { fn(c.getContext('2d')); tex.needsUpdate = true; }; // add to the picture without repainting it all
    mesh.repaint();
    return mesh;
  }
  const FONT = "'Fredoka','Chiron GoRound TC','PingFang TC',sans-serif";
  const pill = (g, x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
  const fitText = (g, text, maxW, size, weight = 600) => {
    let s = size;
    do { g.font = `${weight} ${s}px ${FONT}`; s -= 2; } while (g.measureText(text).width > maxW && s > 10);
  };
  const miniCapsule = (g, x, y, r, color) => { // clear top, colored bottom with a face
    g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.fillStyle = 'rgba(221,228,255,.9)'; g.fill();
    g.beginPath(); g.arc(x, y, r, 0, Math.PI); g.fillStyle = color; g.fill();
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.lineWidth = Math.max(2, r * 0.1); g.strokeStyle = 'rgba(41,32,77,.16)'; g.stroke();
    face(g, x, y + r * 0.36, r * 0.2);
  };

  // Paper the page paints: a sheet from the model file whose picture is a canvas. Unlike the stickers it is
  // lit like the rest of the machine, so a bend or a lifted corner shows.
  function paper(geo, w, h, paint, scale = 400) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale);
    c.height = Math.round(h * scale);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false; // the model's UVs count down from the top of the picture, as the canvas does
    tex.anisotropy = 4;
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 })); // a little of its own light, so print stays bright in the shade
    mesh.repaint = () => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); paint(g, c.width, c.height); tex.needsUpdate = true; };
    mesh.repaint();
    return mesh;
  }
  const spark = (g, x, y, r, color) => { g.fillStyle = color; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, d = i % 2 ? r * 0.36 : r; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fill(); };
  const burst = (g, x, y, r, text) => { // the price, in a star the way a real card shouts it
    g.save(); g.translate(x, y); g.rotate(-0.2);
    g.fillStyle = '#80DAAC'; g.beginPath(); for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, d = i % 2 ? r * 0.82 : r; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); g.fill();
    g.fillStyle = INK_CSS; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, text, r * 1.3, r * 0.62, 700); g.fillText(text, 0, r * 0.04);
    g.restore();
  };
  const headline = (g, w, y, band, fill, ink) => { // the name of the series, on a band across the card
    g.fillStyle = fill; g.fillRect(0, y, w, band);
    const text = labels.sign || 'SECRET SANTA';
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, text, w * 0.86, band * 0.56, 700); g.fillText(text, w / 2, y + band / 2 + 2);
  };
  // The display card: a printed paper hanging inside the front of the window, the way a real machine
  // shows what is in it. It hangs from under the lid, clear of where the capsules rest, so a party of two
  // or three is never hidden. A machine's card is swapped when the series changes, so there is more than one.
  const CARD = { w: 0.62, h: 0.74, x: -0.34, y: SEAM + TOP_H - 0.03 - 0.74, gap: 0.035, tilt: -0.03 }; // y is its bottom edge
  const cardZ = (y) => WIN_Z + Math.sqrt((WIN_R - CARD.gap) ** 2 - (y - WIN_Y) ** 2); // the curve of the glass, a little way inside it
  const CARDS = [
    (g, w, h) => { // the line-up: every color you might get
      g.fillStyle = '#FFFDF6'; g.fillRect(0, 0, w, h);
      headline(g, w, 0, h * 0.2, '#EF7068', '#FFFDF6');
      COLORS.forEach((c, i) => miniCapsule(g, w * (0.2 + (i % 3) * 0.3), h * (i > 2 ? 0.66 : 0.4), w * 0.125, c));
      [[0.35, 0.27, 0.03, '#FAD86F'], [0.65, 0.53, 0.026, '#F59AB9'], [0.07, 0.53, 0.022, '#80BDFB'], [0.93, 0.29, 0.022, '#80DAAC']].forEach(([x, y, r, c]) => spark(g, w * x, h * y, w * r, c));
      burst(g, w * 0.78, h * 0.87, w * 0.15, labels.price || 'FREE');
      g.fillStyle = 'rgba(41,32,77,.5)'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `600 ${Math.round(h * 0.05)}px ${FONT}`; g.fillText('No.1225', w * 0.07, h * 0.9);
    },
    (g, w, h) => { // the tree: capsules for baubles
      g.fillStyle = '#EAF7F0'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#80DAAC';
      for (const [top, low, half] of [[0.08, 0.36, 0.2], [0.22, 0.54, 0.29], [0.38, 0.72, 0.38]]) { g.beginPath(); g.moveTo(w * 0.5, h * top); g.lineTo(w * (0.5 + half), h * low); g.lineTo(w * (0.5 - half), h * low); g.closePath(); g.fill(); }
      g.fillStyle = '#C9A27E'; g.fillRect(w * 0.44, h * 0.72, w * 0.12, h * 0.06);
      spark(g, w * 0.5, h * 0.075, w * 0.07, '#FAD86F');
      [[0.5, 0.29, 0], [0.38, 0.47, 1], [0.62, 0.47, 2], [0.28, 0.65, 4], [0.5, 0.63, 5], [0.72, 0.65, 0]].forEach(([x, y, c]) => miniCapsule(g, w * x, h * y, w * 0.075, COLORS[c]));
      headline(g, w, h * 0.8, h * 0.2, '#EF7068', '#FFFDF6');
    },
    (g, w, h) => { // the mystery: who did you get?
      g.fillStyle = '#EFE9FB'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(189,159,242,.35)';
      for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(w * (((i * 37) % 100) / 100), h * (((i * 61) % 100) / 100), w * 0.018, 0, Math.PI * 2); g.fill(); }
      headline(g, w, 0, h * 0.2, '#BD9FF2', '#FFFDF6');
      const x = w * 0.5, y = h * 0.56, r = w * 0.3;
      g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.fillStyle = 'rgba(255,255,255,.92)'; g.fill();
      g.beginPath(); g.arc(x, y, r, 0, Math.PI); g.fillStyle = '#F59AB9'; g.fill();
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.lineWidth = w * 0.02; g.strokeStyle = 'rgba(41,32,77,.18)'; g.stroke();
      g.fillStyle = '#BD9FF2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${Math.round(r * 0.9)}px ${FONT}`; g.fillText('?', x, y - r * 0.42);
      face(g, x, y + r * 0.4, r * 0.2);
      burst(g, w * 0.8, h * 0.88, w * 0.14, labels.price || 'FREE');
    },
  ];
  let cardNo = 0;
  const card = paper(shape('card_paper'), CARD.w, CARD.h, (g, w, h) => CARDS[cardNo](g, w, h));
  // The card is bent to the glass, so it leaves the way a real one does: sliding up along the curve and out
  // at the top. That is a turn about the curve's own axis, which is where its rail sits.
  const cardRail = add(new THREE.Group(), 0, WIN_Y, WIN_Z);
  add(card, CARD.x, CARD.y - WIN_Y, cardZ(CARD.y) - WIN_Z, cardRail).rotation.z = CARD.tilt; // a touch crooked, as if a hand set it there
  // What has slid past the top of the window is inside the lid, so it is not drawn. The cut follows the machine as it turns.
  const LID_LINE = new THREE.Plane(new THREE.Vector3(0, -1, 0), SEAM + TOP_H - 0.004);
  const lidLine = LID_LINE.clone();
  renderer.localClippingEnabled = true;
  card.material.clippingPlanes = [lidLine];
  card.onBeforeRender = () => { lidLine.copy(LID_LINE).applyMatrix4(rig.matrixWorld); };
  // The clear holders: the rail the card hangs from, and the little cover over the price slip.
  const clearTrim = add(new THREE.Mesh(shape('clear_trim'), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, roughness: 0.08, clearcoat: 1, envMapIntensity: 2, depthWrite: false })), 0, 0, 0);
  clearTrim.renderOrder = 9; // over the price slip it covers
  // Which card is in the holder, and how far up the glass it has slid (in radians of the curve; about 0.8
  // takes it all the way out). The look sheet sets it directly.
  const CARD_OUT = 0.8;
  const showCard = (n = 0, slide = 0) => { cardNo = ((n % CARDS.length) + CARDS.length) % CARDS.length; card.repaint(); cardRail.rotation.x = -slide; kick(); };
  // A tap on the card changes it for the next one, the way the card on a real machine is changed when the
  // series does: it slides up the glass and out under the lid, and the next comes down in its place. It is
  // something to fiddle with and nothing more: the same three cards for everybody, starting from the first,
  // and nothing is kept or sent.
  let cardMoving = false;
  function swapCard() {
    if (cardMoving) return;
    cardMoving = true;
    tween(230, (k) => { cardRail.rotation.x = -CARD_OUT * k * k; })
      .then(() => { cardNo = (cardNo + 1) % CARDS.length; card.repaint(); return tween(330, (k) => { cardRail.rotation.x = -CARD_OUT * (1 - k) ** 3; }); })
      .then(() => { cardRail.rotation.x = 0; cardMoving = false; });
  }
  card.geometry.computeBoundingBox();
  const cardMid = card.geometry.boundingBox.getCenter(new THREE.Vector3()); // the middle of the paper, for tests that tap it

  // a floppy Santa hat perched on the lid
  const hat = new THREE.Group();
  const cone = part('hat_cone', red, false); // the hat casts no shadow, to keep it off the capsules
  const fur = part('hat_trim', trim, false); // the brim and the bobble
  hat.add(cone, fur);
  hat.scale.setScalar(0.6);
  add(hat, 0.2, SEAM + TOP_H + 0.22, 0.2).rotation.z = HAT_TILT;

  // "one turn each" sticker, slapped on a little crooked like a real one
  const sticker = art(0.29, 0.29, (g, w, h) => {
    g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 3, 0, Math.PI * 2); g.fillStyle = '#80DAAC'; g.fill();
    g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 9, 0, Math.PI * 2); g.lineWidth = 2; g.setLineDash([5, 5]); g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke(); g.setLineDash([]);
    g.fillStyle = INK_CSS;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const lines = String(labels.rule || '1 turn\neach').split('\n');
    lines.forEach((line, i) => { fitText(g, line, w * 0.64, h * 0.24, 700); g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * h * 0.24); });
  });
  add(sticker, -0.5, 1.4, D / 2 + 0.004).rotation.z = -0.14;
  // the maker's slip: a little paper stuck on the front panel, one corner lifting
  const plate = paper(shape('slip_paper'), 0.24, 0.3, (g, w, h) => {
    g.fillStyle = '#FFFDF6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#FAD86F'; g.fillRect(0, 0, w, h * 0.2);
    g.setLineDash([4, 4]); g.strokeStyle = 'rgba(41,32,77,.3)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(w * 0.08, h * 0.26); g.lineTo(w * 0.92, h * 0.26); g.stroke(); g.setLineDash([]);
    miniCapsule(g, w * 0.5, h * 0.52, w * 0.2, COLORS[2]);
    g.fillStyle = INK_CSS; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, 'No.1225', w * 0.8, h * 0.15); g.fillText('No.1225', w / 2, h * 0.85);
  });
  add(plate, -0.5, 1.02, D / 2 + 0.003).rotation.z = 0.09;
  // the name down the side on its own panel, the way real machines wear theirs
  const sideName = art(1.2, 0.4, (g, w, h) => {
    pill(g, 1, 1, w - 2, h - 2, h * 0.16, '#FFF6EA');
    g.lineWidth = 2; g.strokeStyle = 'rgba(120,96,80,.22)'; g.beginPath(); g.roundRect(1, 1, w - 2, h - 2, h * 0.16); g.stroke();
    g.fillStyle = '#EF7068';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, 'GACHA SANTA', w * 0.86, h * 0.56, 700);
    g.fillText('GACHA SANTA', w / 2, h / 2 + 4);
  });
  sideName.rotation.set(0, Math.PI / 2, 0);
  sideName.rotateZ(-Math.PI / 2); // reads top to bottom, like the real machines
  add(sideName, W / 2 + 0.003, 0.9, 0.3);

  // soft violet-tinted contact shadow on the floor (parts of the machine also cast real shadows on each other)
  const darkPage = matchMedia('(prefers-color-scheme: dark)'); // a violet shadow would glow on a dark page
  const shadow = art(3.8, 3, (g, w, h) => {
    g.translate(w / 2, h / 2);
    g.scale(1, h / w);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    const tone = darkPage.matches ? ['rgba(4,2,16,.55)', 'rgba(4,2,16,.25)', 'rgba(4,2,16,0)'] : ['rgba(64,44,120,.3)', 'rgba(64,44,120,.13)', 'rgba(64,44,120,0)'];
    grad.addColorStop(0, tone[0]);
    grad.addColorStop(0.45, tone[1]);
    grad.addColorStop(0.85, tone[2]);
    g.fillStyle = grad;
    g.fillRect(-w / 2, -w / 2, w, w);
  }, 64);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 0;
  shadow.position.set(0, -0.07, 0.05);
  if (!bare) scene.add(shadow); // bare: the machine alone, for the still poster
  darkPage.addEventListener('change', () => { shadow.repaint(); kick(); });

  // ---------- the back: a service door, shut and locked, and a vent above it ----------
  // Nothing on the page points at it. Drag the machine sideways and it turns around.
  // The door hangs on the left as you face the back and stands proud of the body. A visitor sees the door,
  // its two hinges and its keyhole. The notes people write are on the paper on its inside.
  const BACK = -D / 2;
  const DOOR = { y: BASE + LOW_H / 2, t: 0.07, gap: 0.006, hinge: 0.73, keyhole: [-0.43, 0.79], lock: 2.6, lockOut: 0.015 }; // tools/blender/machine.py has the same numbers
  const BAY = { d: 0.4 };
  const BOARD = { w: 1.24, h: 1.6, scale: 300 };
  const doorSwing = new THREE.Group(); // stands on the line the door swings about: turn it about y and the door opens
  add(doorSwing, DOOR.hinge, DOOR.y, BACK - DOOR.gap - DOOR.t);
  doorSwing.add(part('service_door', clay(CREAM)), part('service_trim', steel, false));
  // The door's lock is the lid's little lock drawn larger, its face to the back and the slot of its keyhole hanging down.
  const doorLock = add(part('lock', steel), -DOOR.hinge + DOOR.keyhole[0], DOOR.keyhole[1], -DOOR.lockOut, doorSwing);
  doorLock.rotation.set(-Math.PI / 2, Math.PI, 0);
  doorLock.scale.setScalar(DOOR.lock);
  doorLock.add(new THREE.Mesh(shape('lock_keyhole'), flat(PLUM)));
  let paintBoard = () => {};
  // The notes are inked on a clear sheet that lies on the cream inside of the door. The sheet is a shape from
  // the model file whose picture fills it, so a finger on it can be read as a place on the picture. It carries
  // a hairline round its edge, like the margin of a pad.
  const board = art(BOARD.w, BOARD.h, (g, w, h) => {
    g.globalAlpha = 1; g.lineWidth = 3; g.strokeStyle = 'rgba(120,96,80,.3)';
    g.beginPath(); g.roundRect(5, 5, w - 10, h - 10, 20); g.stroke();
    paintBoard(g, w, h);
  }, BOARD.scale);
  board.geometry.dispose();
  board.geometry = shape('service_paper');
  board.material.map.flipY = false; // the model's UVs count down from the top of the picture, as the canvas does
  doorSwing.add(board);
  add(part('screws', steel, false), 0, 0, 0); // the screws on the side and front, and the door's two hinges
  const HOME_POS = new THREE.Vector3(0, 4.5, 11.6);
  const HOME_LOOK = new THREE.Vector3(0, 2.22, 0);
  const stand = (across, up, off) => [new THREE.Vector3(across, up, D / 2 + off), new THREE.Vector3(across, up, 0)]; // square-on to the back: where the camera is, and what it looks at
  const CAMS = {
    home: [HOME_POS, HOME_LOOK],
    shut: stand(0, DOOR.y + 0.1, 3.95), // close on the shut door, its keyhole in sight
    bay: stand(0, DOOR.y, 3.85), // closer still, on the works
    door: stand(-2 * DOOR.hinge, DOOR.y - 0.13, 3.9), // across to the door lying open, its inside to the room
  };

  // ---------- coin unit: lamp, slot, price label and return button on one long pill ----------
  const ledMat = new THREE.MeshStandardMaterial({ color: 0xfff8ee, roughness: 0.4, emissive: 0x000000 });
  add(part('lamp_seat', clay(SNOW)), -0.42, SLOT.y, FRONT + 0.03);
  const lamp = add(part('lamp', ledMat, false), -0.42, SLOT.y, FRONT + 0.045);
  const funnel = add(part('funnel', steel), SLOT.x, SLOT.y, FRONT + 0.04); // chunky lips that slope in to guide the coin
  add(new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.3), flat(PLUM)), 0, 0, 0.012, funnel); // the slit lies at the bottom of the lips, which breathe while they wait for a token
  const slotAt = add(new THREE.Object3D(), 0, 0, 0.038, funnel); // where a finger and a token aim: the opening, level with the lips
  const slotGlow = art(0.42, 0.72, (g, w, h) => {
    g.lineWidth = w * 0.09; g.strokeStyle = '#FFF2B8';
    g.beginPath(); g.roundRect(w * 0.14, h * 0.1, w * 0.72, h * 0.8, w * 0.26); g.stroke();
  }, 128);
  slotGlow.material.opacity = 0;
  add(slotGlow, SLOT.x, SLOT.y, FRONT + 0.08);
  const tag = art(0.34, 0.16, (g, w, h) => { // the price slip under its clear cover: this machine is free
    pill(g, 1, 1, w - 2, h - 2, h * 0.16, '#FFFDF6');
    pill(g, 5, 5, w - 10, h - 10, h * 0.12, '#80DAAC');
    g.fillStyle = INK_CSS;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, labels.price || 'FREE', w * 0.76, h * 0.62, 700);
    g.fillText(labels.price || 'FREE', w / 2, h / 2 + 1);
  });
  add(tag, 0.14, SLOT.y, FRONT + 0.034);
  const returnBtn = add(part('return_btn', clay(MINT)), 0.44, SLOT.y, FRONT + 0.035);
  // The caps it can wear. The round one is the one it has always worn; each of the others sits on the same seat.
  const CAPS = { dome: returnBtn.geometry, star: shape('cap_star'), heart: shape('cap_heart'), square: shape('cap_square'), dish: shape('cap_dish') };
  // picture instructions under the window: coin, turn, capsule
  const steps = art(1.1, 0.13, (g, w, h) => {
    pill(g, 1, 1, w - 2, h - 2, h / 2 - 1, '#FFF6EA');
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(120,96,80,.22)'; g.beginPath(); g.roundRect(1, 1, w - 2, h - 2, h / 2 - 1); g.stroke();
    const y = h / 2, r = h * 0.3;
    g.lineWidth = h * 0.09; g.lineCap = 'round'; g.lineJoin = 'round';
    const chevron = (x) => { g.strokeStyle = '#EF6567'; g.beginPath(); g.moveTo(x - r * 0.35, y - r * 0.6); g.lineTo(x + r * 0.35, y); g.lineTo(x - r * 0.35, y + r * 0.6); g.stroke(); };
    g.beginPath(); g.arc(w * 0.2, y, r, 0, Math.PI * 2); g.fillStyle = '#FAD86F'; g.fill(); g.strokeStyle = '#D2A02A'; g.stroke(); // coin
    chevron(w * 0.35);
    g.strokeStyle = '#29204D'; g.beginPath(); g.arc(w * 0.5, y, r, 0.6, Math.PI * 1.75); g.stroke(); // turn
    g.fillStyle = '#29204D'; g.beginPath(); g.moveTo(w * 0.5 + r * 1.25, y - r * 1.05); g.lineTo(w * 0.5 + r * 0.2, y - r * 1.0); g.lineTo(w * 0.5 + r * 0.95, y - r * 0.15); g.closePath(); g.fill();
    chevron(w * 0.65);
    g.beginPath(); g.arc(w * 0.8, y, r, Math.PI, 0); g.fillStyle = '#DDE4FF'; g.fill(); // capsule
    g.beginPath(); g.arc(w * 0.8, y, r, 0, Math.PI); g.fillStyle = '#F59AB9'; g.fill();
    g.beginPath(); g.arc(w * 0.8, y, r, 0, Math.PI * 2); g.strokeStyle = 'rgba(41,32,77,.35)'; g.lineWidth = h * 0.05; g.stroke();
  });
  add(steps, 0, SEAM - 0.2, D / 2 + 0.004);

  // soft contact shadows under the raised parts, so they sit on the body instead of floating
  const contact = (w, h, strength) => art(w, h, (g, cw, ch) => {
    g.translate(cw / 2, ch / 2);
    g.scale(1, ch / cw);
    const grad = g.createRadialGradient(0, 0, cw * 0.2, 0, 0, cw / 2);
    grad.addColorStop(0, `rgba(104,78,66,${strength})`);
    grad.addColorStop(0.62, `rgba(104,78,66,${strength * 0.55})`);
    grad.addColorStop(1, 'rgba(104,78,66,0)');
    g.fillStyle = grad;
    g.fillRect(-cw / 2, -cw / 2, cw, cw);
  }, 96);
  add(contact(1.24, 1.24, 0.26), DIAL.x + 0.02, DIAL.y - 0.05, D / 2 + 0.002);
  add(contact(0.84, 0.94, 0.22), CHUTE.x + 0.02, CHUTE.y - 0.08, D / 2 + 0.002);
  add(contact(1.56, 0.74, 0.22), 0.02, SLOT.y - 0.05, D / 2 + 0.002);

  // ---------- chute: an arched exit with a swinging tinted door, over a scoop tray ----------
  const flapHinge = new THREE.Group();
  add(flapHinge, CHUTE.x, CHUTE.y + 0.18, FRONT + 0.01);
  const mouth = add(new THREE.Object3D(), CHUTE.x, CHUTE.y - 0.03, FRONT + 0.25); // where a capsule comes to rest in the doorway
  const flap = new THREE.Mesh(shape('door_flap'), new THREE.MeshPhysicalMaterial({ color: 0xc9b8c4, transparent: true, opacity: 0.42, roughness: 0.08, clearcoat: 1, envMapIntensity: 2, depthWrite: false, side: THREE.DoubleSide })); // a shallow clear dome
  flap.position.y = -0.18;
  flap.renderOrder = 7;
  flapHinge.add(flap);
  const pull = part('door_pull', clay(CREAM)); // the finger lip along the bottom edge of the flap
  pull.position.set(0, -0.41, 0.012);
  flapHinge.add(pull);

  // ---------- the handle ----------
  const glow = new THREE.Mesh(shape('dial_glow'), new THREE.MeshBasicMaterial({ color: 0xfff2b8, transparent: true, opacity: 0 }));
  add(glow, DIAL.x, DIAL.y, FRONT + 0.005);
  const dial = new THREE.Group();
  add(dial, DIAL.x, DIAL.y, FRONT);
  // the knob with its rounded rim, then the chunky bar you turn it by; the arrows stand on the coral ring round it
  dial.add(part('dial_knob', clay(SNOW)), part('dial_grip', clay(CREAM)));

  const { capsule } = capsuleKit();

  // ---------- the token ----------
  const coin = new THREE.Group();
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xffd35a, roughness: 0.38, metalness: 0.35, clearcoat: 0.4, envMapIntensity: 2 });
  coin.add(part('coin', gold)); // the disc, a raised rim on both faces and a star standing proud of each
  coin.visible = false;
  rig.add(coin);
  const coinTone = (kind) => gold.color.set(kind === 'mint' ? 0x6fd3a2 : 0xffd35a); // the stray token is mint, a person's own is gold

  // ---------- physics: spheres in a box ----------
  const balls = [];
  const grav = new THREE.Vector3(0, -G, 0);
  const asleepAt = grav.clone();
  let running = false;
  let calm = 0;
  let lastT = 0;
  const axis = new THREE.Vector3();
  const q = new THREE.Quaternion();
  function contain(b) {
    if (b.p.y < BIN.floor + R) { b.p.y = BIN.floor + R; if (b.v.y < 0) b.v.y *= -0.3; b.v.x *= 0.985; b.v.z *= 0.985; }
    if (b.p.y > BIN.top - R) { b.p.y = BIN.top - R; if (b.v.y > 0) b.v.y *= -0.3; }
    if (b.p.x < -BIN.x + R) { b.p.x = -BIN.x + R; if (b.v.x < 0) b.v.x *= -0.3; }
    if (b.p.x > BIN.x - R) { b.p.x = BIN.x - R; if (b.v.x > 0) b.v.x *= -0.3; }
    if (b.p.z < BIN.zBack + R) { b.p.z = BIN.zBack + R; if (b.v.z < 0) b.v.z *= -0.3; }
    if (b.p.z > BIN.zFront - R) { b.p.z = BIN.zFront - R; if (b.v.z > 0) b.v.z *= -0.3; }
  }
  function step(dt) {
    for (const b of balls) {
      b.v.addScaledVector(grav, dt).multiplyScalar(0.995);
      b.p.addScaledVector(b.v, dt);
      // roll: turn around the axis that lies across the direction of travel
      axis.set(b.v.z, 0, -b.v.x);
      const speed = axis.length();
      if (speed > 0.001) { q.setFromAxisAngle(axis.divideScalar(speed), (speed * dt) / R * 0.35); b.mesh.quaternion.premultiply(q); }
    }
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        for (let j = i + 1; j < balls.length; j++) {
          const c = balls[j];
          let dx = c.p.x - a.p.x;
          let dy = c.p.y - a.p.y;
          let dz = c.p.z - a.p.z;
          let d = Math.hypot(dx, dy, dz);
          if (d >= 2 * R) continue;
          if (d < 0.0001) { dx = 0.0001; dy = 0; dz = 0; d = 0.0001; }
          const nx = dx / d, ny = dy / d, nz = dz / d;
          const push = (2 * R - d) / 2;
          a.p.x -= nx * push; a.p.y -= ny * push; a.p.z -= nz * push;
          c.p.x += nx * push; c.p.y += ny * push; c.p.z += nz * push;
          const vn = (c.v.x - a.v.x) * nx + (c.v.y - a.v.y) * ny + (c.v.z - a.v.z) * nz;
          if (vn < 0) {
            if (vn < -1.1) knock = Math.max(knock, Math.min(1, -vn / 5)); // a real collision, worth a sound
            const jn = -0.62 * vn;
            a.v.x -= jn * nx; a.v.y -= jn * ny; a.v.z -= jn * nz;
            c.v.x += jn * nx; c.v.y += jn * ny; c.v.z += jn * nz;
          }
        }
        contain(a);
      }
    }
  }
  const place = (b) => b.mesh.position.copy(b.p);
  let knock = 0; // hardest capsule-on-capsule hit since the last sound
  let lastKnock = 0;

  // ---------- drawing on demand ----------
  // mode: 'free' (a toy to fiddle with), 'locked' (waiting for a token), 'open' (token in, handle turns)
  let mode = 'free';
  let look = { lamp: 'off', cap: 'dome' }; // what the machine wears: the lamp's color at rest, and the cap on the coin return
  let lampOut = false; // the lamp's plug is in a hand: until it is seated the lamp is dark
  let inside = null; // the works behind the door, once they are fitted
  let backState = 'shut'; // the door: 'shut', 'keyed' (the key is in the lock), 'open', or 'moving' between them
  let flight = null; // the door's move in progress, if any: whatever is asked next waits for it
  let hand = null; // the part a finger is carrying in the bay: the lamp's plug, or a spare cap
  let gearDrag = null; // a finger turning a gear
  let keyDrag = null; // a finger turning the key
  let swipe = null; // a sideways drag across the open bay
  let finger = null; // the pointer that owns the gesture in progress: a second finger neither joins it nor ends it
  let camNow = 'home'; // where the camera stands: see CAMS
  let lens = 1; // how far its lens is zoomed in
  let turnGoal = BASE_TURN;
  let tiltGoal = 0;
  let dialAngle = 0; // degrees turned so far
  let rattle = 0; // radians of play in a locked handle
  const anims = new Set(); // functions (dt) => keepGoing
  let raf = 0;
  let idle = 0;
  const setDial = () => { dial.rotation.z = (-dialAngle * Math.PI) / 180 - rattle; if (inside && inside.bay.visible) setGears(); };
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.033, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    let again = false;
    if (running) {
      const before = balls.map((b) => b.p.clone());
      step(dt / 2);
      step(dt / 2);
      let moved = 0;
      balls.forEach((b, i) => { moved = Math.max(moved, b.p.distanceTo(before[i])); place(b); });
      if (knock && now - lastKnock > 60) { emit('clack', knock); lastKnock = now; }
      knock = 0;
      calm = moved < 0.0035 ? calm + 1 : 0;
      if (calm > 45 || now > restBy) { running = false; asleepAt.copy(grav); balls.forEach((b) => b.v.set(0, 0, 0)); } else again = true;
    }
    for (const fn of [...anims]) { if (fn(dt) === false) anims.delete(fn); else again = true; }
    const dy = turnGoal - rig.rotation.y;
    const dx = tiltGoal - rig.rotation.x;
    if (Math.abs(dy) > 0.0008 || Math.abs(dx) > 0.0008) {
      const k = reduced ? 1 : Math.min(1, dt * 7);
      rig.rotation.y += dy * k;
      rig.rotation.x += dx * k;
      hideFarSide();
      again = !reduced;
    }
    if (Math.abs(wob) > 0.0005 || Math.abs(wobV) > 0.005) { wobV += (-110 * wob - 8 * wobV) * dt; wob += wobV * dt; rig.rotation.z = wob; again = true; } else if (wob) { wob = 0; rig.rotation.z = 0; }
    // The waiting lamp and the ready ring pulse slowly; that alone is drawn at a gentle rate to spare the battery.
    let pulse = false;
    if (mode === 'locked' && !reduced) {
      const beat = 0.5 + 0.5 * Math.sin(now / 240);
      slotGlow.material.opacity = 0.35 + 0.6 * beat;
      funnel.scale.setScalar(1 + 0.05 * beat);
      ledMat.emissiveIntensity = 0.7 + 0.9 * beat;
      pulse = true;
    } else if (mode === 'open' && !reduced) {
      glow.material.opacity = 0.55 + 0.4 * Math.sin(now / 210);
      pulse = true;
    }
    renderer.shadowMap.needsUpdate = shade || again;
    shade = false;
    renderer.render(scene, camera);
    // A phone that cannot keep up gets a slightly softer picture instead of a stuttering one.
    if (again && !fixedRes && res > 1) {
      const took = performance.now() - now;
      slow = took > 26 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 24) { slow = 0; res = Math.max(1, res - 0.5); renderer.setPixelRatio(res); resize(); }
    }
    if (again) kick();
    else if (pulse && !idle) idle = setTimeout(() => { idle = 0; kick(true); }, 70);
  }
  let shade = true; // redraw the shadows on the next frame
  let slow = 0;
  let wob = 0; // the machine rocks on its feet when knocked, then settles
  let wobV = 0;
  function nudge(dir, power) { if (reduced) return; wobV += dir * power; kick(); }
  let paused = false;
  let restBy = 0; // capsules are put to rest by this time even if they are still jiggling
  function kick(soft) { if (!soft) shade = true; if (!raf && !paused) raf = requestAnimationFrame(frame); }
  function wake() { calm = 0; restBy = performance.now() + 5000; if (reduced) return kick(); if (!running) { running = true; lastT = performance.now(); } kick(); }
  // Drawing 3D competes with the keyboard on a phone, so the machine holds still while someone is typing.
  function setPaused(on) {
    if (paused === Boolean(on)) return;
    paused = Boolean(on);
    if (paused && (hand || gearDrag || keyDrag)) dropHold(false);
    if (paused) { pausedAt = performance.now(); if (raf) cancelAnimationFrame(raf); raf = 0; clearTimeout(idle); idle = 0; } else { skew += performance.now() - pausedAt; lastT = performance.now(); kick(); }
  }
  let pausedAt = 0;
  let skew = 0; // time spent paused so far, so an animation picks up where it stopped instead of jumping to its end
  // A short eased animation. draw(k) gets 0..1; resolves when done.
  function tween(ms, draw) {
    return new Promise((res) => {
      if (reduced) { draw(1); kick(); return res(); }
      const began = performance.now() - skew; // wall-clock time, so a slow phone drops frames instead of running in slow motion
      anims.add(() => {
        const k = Math.min(1, (performance.now() - skew - began) / ms);
        draw(k);
        if (k >= 1) { res(); return false; }
        return true;
      });
      kick();
    });
  }

  // The works are small things close together. On a narrow phone the lens comes in further on them, so that
  // neighbouring sockets and caps stay a finger apart (44 px, down to a phone 320 px wide).
  function lensFor(name) { return name === 'bay' ? THREE.MathUtils.clamp(393 / (canvas.clientHeight || 393), 1, 1.19) : 1; }
  function resize() {
    const w = canvas.clientWidth || 300;
    const h = canvas.clientHeight || 375;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (camNow === 'bay') { lens = lensFor('bay'); camera.zoom = lens; }
    camera.updateProjectionMatrix();
    if (hand || gearDrag || keyDrag) dropHold(false);
    kick();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // ---------- pointer: turn the handle, fiddle with the small parts, poke capsules ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmp = new THREE.Vector3();
  const handlers = {};
  // Everybody who asked to hear of a thing is told, in the order they asked.
  const emit = (name, arg) => { for (const fn of handlers[name] || []) fn(arg); };
  const toNdc = (ev) => { const r = canvas.getBoundingClientRect(); ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); return r; };
  const onScreen = (obj, rect) => { obj.getWorldPosition(tmp).project(camera); return { x: rect.left + ((tmp.x + 1) / 2) * rect.width, y: rect.top + ((1 - tmp.y) / 2) * rect.height }; };
  const hits = (list) => ray.intersectObjects(list, true).length > 0;
  // Fingers are blunt and the machine is small on a phone: the handle and the slot answer a touch anywhere
  // within a generous circle around them, measured on the screen.
  const tmp2 = new THREE.Vector3();
  function within(obj, reach, ev, rect) {
    const c = onScreen(obj, rect);
    obj.getWorldPosition(tmp2).add(tmp.set(reach, 0, 0).applyQuaternion(rig.quaternion)).project(camera);
    const edgeX = rect.left + ((tmp2.x + 1) / 2) * rect.width;
    return Math.hypot(ev.clientX - c.x, ev.clientY - c.y) <= Math.max(22, Math.abs(edgeX - c.x));
  }
  // Small parts that answer a tap, the way you would fiddle with a real machine while you wait.
  // The lamp does a job: red while a token is waited for, green once it is in. Those colors are fixed. What a
  // free machine's lamp shows is a matter of taste: the color of the socket its wire is plugged into, and the
  // same color when it blinks. (Unplugged, in somebody's hand, it is dark.)
  const lampNow = () => {
    const rest = mode === 'free' && !lampOut && look.lamp !== 'off' ? LAMP_COLORS[look.lamp] : null;
    ledMat.color.set(mode === 'locked' ? 0xff6b6f : mode === 'open' ? 0x7df0b4 : rest || (lampOut ? 0xbfb8ac : 0xfff8ee));
    ledMat.emissive.set(mode === 'locked' ? 0xff2d3d : mode === 'open' ? 0x1fd67f : rest || 0x000000);
    ledMat.emissiveIntensity = mode === 'free' ? (rest ? 0.5 : 0) : 1.4;
  };
  const blink = () => tween(520, (k) => { const on = Math.sin(k * Math.PI * 3) > 0; ledMat.emissive.set(on ? (look.lamp === 'off' ? 0xffc94a : LAMP_COLORS[look.lamp]) : 0x000000); ledMat.emissiveIntensity = on ? 1.6 : 0; }).then(() => { lampNow(); kick(); });
  const fidgets = [
    { name: 'return', parts: [returnBtn], act() { tween(220, (k) => { returnBtn.position.z = FRONT + 0.035 - Math.sin(k * Math.PI) * 0.03; }); } },
    { name: 'door', parts: [flap, pull], act() { tween(700, (k) => { flapHinge.rotation.x = -Math.sin(k * Math.PI) * 0.75 * (1 - k * 0.4); }); } },
    // The lock sits on the lid's edge, in front of the hat's brim, and the test below takes the first part a finger's line passes through: so it is asked first.
    { name: 'lock', parts: [lock], act() { tween(360, (k) => { lock.rotation.y = Math.sin(k * Math.PI) * 0.9; }); } },
    { name: 'hat', parts: [cone, fur], act() { tween(900, (k) => { hat.rotation.z = HAT_TILT + Math.sin(k * Math.PI * 5) * 0.25 * (1 - k); }); } },
    { name: 'lamp', parts: [lamp], act() { if (mode === 'free') blink(); } },
    { name: 'sticker', parts: [sticker], act() { tween(520, (k) => { sticker.rotation.z = -0.14 + Math.sin(k * Math.PI * 4) * 0.22 * (1 - k); }); } },
  ];
  let drag = null;
  let turning = null; // a sideways drag on the body turns the whole machine around
  let cardTap = null; // a finger came down on the display card: where
  let inking = false; // the back is being written on
  let pen = false;
  const boardPoint = () => { const hit = ray.intersectObject(board, false)[0]; return hit ? { x: hit.uv.x, y: hit.uv.y } : null; };
  const startTurn = (ev, rect) => {
    if (mode === 'open') return; // a token is in: the machine stays put until the capsule is out
    turning = { x: ev.clientX, w: rect.width, moved: false };
    try { canvas.setPointerCapture(ev.pointerId); } catch {}
  };
  canvas.style.touchAction = 'pan-y';
  const held = () => pen || keyDrag || hand || gearDrag || swipe || turning || drag || cardTap;
  canvas.addEventListener('pointerdown', (ev) => {
    if (finger !== null) {
      // A gesture is under way. Another finger is not part of it. If the finger that began it has been lost
      // without a word (the canvas no longer holds it), the gesture is called off and this touch starts afresh.
      let alive = false;
      try { alive = canvas.hasPointerCapture(finger); } catch {}
      if (alive) return;
      letGo({ type: 'pointercancel', pointerId: finger });
    }
    down(ev);
    if (held()) finger = ev.pointerId;
  });
  function down(ev) {
    const rect = toNdc(ev);
    ray.setFromCamera(ndc, camera);
    if (inking) {
      const at = boardPoint();
      if (at) { ev.preventDefault(); try { canvas.setPointerCapture(ev.pointerId); } catch {} pen = true; emit('ink', { ...at, phase: 'start' }); }
      return;
    }
    if (facing() === 'back') {
      if (backState === 'open') return insideDown(ev, rect); // the door stands open: fingers go to the works
      if (backState === 'moving') return;
      // The keyhole answers a touch. What happens next is for the page to say: it knows who holds a key.
      // With the key already in the lock, a finger can turn it.
      if (within(doorLock, 0.13, ev, rect)) {
        ev.preventDefault();
        if (backState !== 'keyed') return emit('keyhole');
        try { canvas.setPointerCapture(ev.pointerId); } catch {}
        const c = onScreen(doorLock, rect);
        keyDrag = { last: Math.atan2(ev.clientY - c.y, ev.clientX - c.x), x: c.x, y: c.y, net: 0, swept: 0 };
        return;
      }
      if (hits(bodyParts)) { nudge(ndc.x < 0 ? 1 : -1, 0.3); emit('body'); } // otherwise it is a machine to knock on and turn
      startTurn(ev, rect);
      return;
    }
    if (within(dial, 0.42, ev, rect)) {
      ev.preventDefault();
      try { canvas.setPointerCapture(ev.pointerId); } catch {}
      const c = onScreen(dial, rect);
      drag = { last: Math.atan2(ev.clientY - c.y, ev.clientX - c.x), tick: 0, stopped: false, swept: 0 };
      canvas.style.cursor = 'grabbing';
      if (mode !== 'locked') emit('grab');
      return;
    }
    if (within(slotAt, 0.2, ev, rect)) { if (mode === 'free') blink(); emit('fidget', 'slot'); return; }
    for (const f of fidgets) {
      if (hits(f.parts)) { f.act(); emit('fidget', f.name); return; }
    }
    // The display card hangs inside the glass, behind everything asked above. A tap changes it, and that is
    // settled when the finger lifts: a sideways drag that begins on the card still turns the machine.
    if (hits([card])) { cardTap = { x: ev.clientX, y: ev.clientY }; try { canvas.setPointerCapture(ev.pointerId); } catch {} startTurn(ev, rect); return; }
    // The coin return is a very small button, smaller still under some caps: a touch that lands on nothing else, close by, is taken as meant for it.
    if (within(returnBtn, 0.07, ev, rect)) { fidgets[0].act(); emit('fidget', 'return'); return; }
    const side = ndc.x < 0 ? 1 : -1; // a knock on the left tips the machine to the right
    if (hits([shell])) {
      // a tap on the window: the capsules under the finger jump, the rest shiver, the machine rocks a hair
      for (const b of balls) {
        tmp.copy(b.p).applyMatrix4(rig.matrixWorld).project(camera);
        const d = Math.hypot(tmp.x - ndc.x, (tmp.y - ndc.y) * (rect.height / rect.width));
        if (d < 0.3) { const f = (0.3 - d) * 14; b.v.x += (tmp.x - ndc.x) * f * 3; b.v.y += 2.2 + f; b.v.z += (Math.random() - 0.5) * 2; }
        else { b.v.x += (Math.random() - 0.5) * 0.9; b.v.y += 0.5 + Math.random() * 0.7; }
      }
      wake();
      nudge(side, 0.12);
      emit('glass');
      startTurn(ev, rect);
      return;
    }
    if (hits(bodyParts)) { jostle(0.12); nudge(side, 0.35); emit('body'); startTurn(ev, rect); }
  }
  canvas.addEventListener('pointermove', (ev) => {
    if (finger !== null && ev.pointerId !== finger) return;
    if (pen) {
      toNdc(ev);
      ray.setFromCamera(ndc, camera);
      const at = boardPoint();
      if (at) emit('ink', { ...at, phase: 'move' });
      return;
    }
    if (keyDrag) { // the key turns with the finger, stiffer and stiffer, and near the quarter it gives
      const a = Math.atan2(ev.clientY - keyDrag.y, ev.clientX - keyDrag.x);
      let d = a - keyDrag.last;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      keyDrag.last = a;
      keyDrag.net += d;
      keyDrag.swept += Math.abs(d);
      const far = Math.min(1, Math.abs(keyDrag.net) / (QUARTER * 1.1));
      setKey(QUARTER * 0.86 * Math.sin((far * Math.PI) / 2));
      kick();
      if (far >= 1) { keyDrag = null; if (backState === 'keyed') openBack(); }
      return;
    }
    if (hand || gearDrag || swipe) return insideMove(ev);
    if (turning) {
      const dx = ev.clientX - turning.x;
      if (!turning.moved && Math.abs(dx) < 14) return;
      turning.moved = true;
      dragTurn = (dx / turning.w) * 3.4;
      aim();
      return;
    }
    if (drag) {
      const c = onScreen(dial, canvas.getBoundingClientRect());
      const a = Math.atan2(ev.clientY - c.y, ev.clientX - c.x);
      let d = a - drag.last;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      drag.last = a;
      drag.swept += Math.abs(d);
      if (mode === 'locked') { // a locked handle gives about twenty degrees, stiffer and stiffer, then hits its stop
        const room = 1 - Math.min(1, Math.abs(rattle) / 0.4);
        rattle = THREE.MathUtils.clamp(rattle + d * (0.2 + 0.8 * room), -0.4, 0.4);
        if (Math.abs(rattle) > 0.3 && !drag.stopped) { drag.stopped = true; nudge(Math.sign(rattle), 0.3); jostle(0.15); emit('locked'); }
        setDial();
        kick();
        return;
      }
      spin((d * 180) / Math.PI);
      drag.tick += Math.abs(d);
      if (drag.tick > Math.PI / 4) { drag.tick = 0; jostle(0.45); emit('detent'); }
      emit('turn', Math.abs(d) / (Math.PI * 4));
      return;
    }
    const rect = toNdc(ev);
    ray.setFromCamera(ndc, camera);
    if (inking) { canvas.style.cursor = boardPoint() ? 'crosshair' : ''; return; }
    if (facing() === 'back') { canvas.style.cursor = backState === 'open' ? (under(ev, rect) ? 'pointer' : '') : backState !== 'moving' && within(doorLock, 0.13, ev, rect) ? 'pointer' : 'grab'; return; }
    canvas.style.cursor = within(dial, 0.42, ev, rect) ? 'grab' : within(slotAt, 0.2, ev, rect) || fidgets.some((f) => hits(f.parts)) || hits([shell]) ? 'pointer' : '';
  });
  function letGo(ev) {
    if (finger !== null && ev && ev.pointerId !== finger) return; // somebody else's finger
    finger = null;
    if (pen) { pen = false; emit('ink', { phase: 'end' }); return; }
    if (keyDrag) { // a tap on the key turns it; a turn begun and let go springs back
      const k = keyDrag, from = inside.key.rotation.z;
      keyDrag = null;
      if (backState !== 'keyed') return; // the key has left the lock since the finger went down
      if (ev && ev.type === 'pointerup' && k.swept < 0.2) openBack(); else tween(200, (t) => { if (backState === 'keyed') setKey(from * (1 - t)); });
      return;
    }
    if (hand || gearDrag || swipe) return insideUp(ev);
    // A tap on the handle, with no dragging round, gives it a flick. (A touch that turned into a scroll does not count.)
    if (drag && mode !== 'locked' && drag.swept < 0.25 && ev && ev.type === 'pointerup') flick();
    if (cardTap) {
      const tap = cardTap;
      cardTap = null;
      if (ev && ev.type === 'pointerup' && !(turning && turning.moved) && Math.hypot(ev.clientX - tap.x, ev.clientY - tap.y) < 12) { swapCard(); emit('fidget', 'card'); }
    }
    if (turning) {
      // Past a fifth of the way round it carries on to the other face; less than that and it swings back.
      if (turning.moved && Math.abs(dragTurn) > 0.7) {
        turnBase += Math.sign(dragTurn) * Math.PI * Math.max(1, Math.round(Math.abs(dragTurn) / Math.PI));
        emit('face', facing());
        if (facing() === 'front') { steady = false; camTo('home'); if (backState === 'keyed') closeBack(); } // turned away: it steps back, and a key left in the lock comes out
      }
      dragTurn = 0;
      turning = null;
      aim();
    }
    if (drag && mode === 'locked' && !drag.stopped) emit('locked'); // even a light touch gets an answer
    drag = null;
    canvas.style.cursor = '';
    if (rattle) { const from = rattle; tween(260, (k) => { rattle = from * (1 - k) * Math.cos(k * 9); setDial(); }).then(() => { rattle = 0; setDial(); kick(); }); }
  }
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointercancel', letGo);
  canvas.addEventListener('lostpointercapture', (ev) => { if (ev.pointerId === finger) letGo({ type: 'pointercancel', pointerId: finger }); }); // after a pointerup this finds nothing left to do
  if (!reduced && matchMedia('(pointer: fine)').matches) {
    addEventListener('pointermove', (ev) => { lean((ev.clientX / innerWidth) * 2 - 1, (ev.clientY / innerHeight) * 2 - 1); }, { passive: true });
  }

  // ---------- what play.js can ask for ----------
  function spin(deg) { dialAngle += deg; setDial(); kick(); }
  // One tap on the handle is half a turn, the way a flick of the wrist would be. Quick taps add up.
  let owed = 0; // degrees still to turn
  function flick() {
    if (reduced) { spin(180); emit('detent'); emit('turn', 0.25); return; }
    const going = owed > 0;
    owed += 180;
    if (going) return;
    let teeth = 0;
    let then = performance.now();
    anims.add(() => {
      const now = performance.now(); // real time, so a slow phone finishes the turn just as soon
      const dt = Math.min(0.12, (now - then) / 1000);
      then = now;
      const step = Math.min(owed, (150 + owed * 2.8) * dt); // quick off the mark, easing to a stop
      owed -= step;
      spin(step);
      teeth += step;
      if (teeth >= 45) { teeth -= 45; jostle(0.45); emit('detent'); }
      emit('turn', step / 720);
      return owed > 0.01;
    });
    kick();
  }
  // Which way the machine faces: its resting angle, plus a lean toward the pointer or the tilt, plus any drag in progress.
  let turnBase = 0; // a multiple of half a turn: even is the front, odd is the back
  let dragTurn = 0;
  let steady = false; // square-on and still, for writing on the back
  let leanX = 0, leanY = 0;
  let deep = false; // a tilted phone turns the machine further than a passing mouse does
  const facing = () => (Math.abs(Math.round(turnBase / Math.PI)) % 2 ? 'back' : 'front');
  function aim() {
    turnGoal = turnBase + dragTurn + (steady ? 0 : BASE_TURN + leanX * (deep ? 0.36 : 0.2));
    tiltGoal = steady ? 0 : leanY * (deep ? 0.15 : 0.07);
    kick();
  }
  function lean(x, y) { leanX = THREE.MathUtils.clamp(x, -1, 1); leanY = THREE.MathUtils.clamp(y, -1, 1); aim(); }
  // The camera has a few places to stand. It walks from where it is to the one asked for.
  const camPos = HOME_POS.clone();
  const camLook = HOME_LOOK.clone();
  function camTo(name, ms = 650) {
    if (camNow === name) return Promise.resolve();
    camNow = name;
    const p0 = camPos.clone(), l0 = camLook.clone(), [p1, l1] = CAMS[name], z0 = lens;
    return tween(ms, (k) => {
      if (camNow !== name) return; // it has since been sent somewhere else
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      camera.position.copy(camPos.lerpVectors(p0, p1, e));
      camera.lookAt(camLook.lerpVectors(l0, l1, e));
      const z1 = lensFor(name); // asked for each time: the page may be resized while the camera is on its way
      if (z0 !== z1 || lens !== z1) { lens = z0 + (z1 - z0) * e; camera.zoom = lens; camera.updateProjectionMatrix(); }
    });
  }
  // Turn to show one face. square: come in close and square-on to the back.
  function showFace(side, square = false) {
    const back = side === 'back';
    if ((facing() === 'back') !== back) { turnBase += turnBase > 0 ? -Math.PI : Math.PI; emit('face', facing()); }
    steady = back && square;
    aim();
    return camTo(steady ? 'shut' : 'home');
  }
  // The same, as the page asks for it. A door that is open is closed up before the machine turns to the front,
  // so whatever needs the front (a reveal, above all) only has to ask for the front.
  function turnTo(side, square = false) {
    if (flight) return flight.then(() => turnTo(side, square));
    if (backState === 'shut') return showFace(side, square);
    return side === 'back' ? Promise.resolve() : closeBack().then(() => showFace('front'));
  }
  // While on, touches on the paper inside the door are reported as 'ink' (x and y from 0 to 1).
  function setInk(on) { inking = Boolean(on) && backState === 'open'; pen = false; canvas.style.touchAction = inking ? 'none' : 'pan-y'; }
  function jostle(power) {
    for (const b of balls) { b.v.x += (Math.random() - 0.5) * 3.4 * power; b.v.y += Math.random() * 3 * power; b.v.z += (Math.random() - 0.5) * 2.4 * power; }
    wake();
  }
  // One capsule per person who has not opened theirs yet. Each capsule knows whose it is (id = their place in
  // the list), so when a name is tapped the right capsule hops, and when someone opens theirs it is that one that goes.
  function setCount(count, animate, gone = []) {
    const want = [];
    for (let i = 0; i < count && want.length < MAX_BALLS; i++) if (!gone.includes(i)) want.push(i);
    const n = want.length;
    // Few people get chunkier capsules, so the window never looks empty; a big party gets smaller ones that all fit.
    const size = THREE.MathUtils.clamp(0.3 - 0.006 * n, 0.2, 0.27);
    const resized = balls.length > 0 && Math.abs(size - R) > 0.001;
    R = size;
    if (resized) balls.forEach((b) => b.mesh.scale.setScalar(R));
    let dropped = false;
    for (let k = balls.length - 1; k >= 0; k--) {
      if (want.includes(balls[k].id)) continue;
      const [out] = balls.splice(k, 1);
      // someone else opened theirs: it slips away down the hole. (On a first load there is nothing to show.)
      if (settled && !reduced) take(out); else rig.remove(out.mesh);
      dropped = true;
    }
    let fresh = 0;
    for (const id of want) {
      if (balls.some((b) => b.id === id)) continue;
      const mesh = capsule(COLORS[id % COLORS.length], R);
      mesh.rotation.set((id * 1.7) % 3, (id * 2.3) % 3, (id * 0.9) % 3);
      rig.add(mesh);
      const p = new THREE.Vector3((((id * 53) % 100) / 100 - 0.5) * 1.1, BIN.top - R - 0.05 - ((id * 29) % 30) / 100, (((id * 37) % 100) / 100 - 0.5) * 0.9);
      balls.push({ p, v: new THREE.Vector3(), mesh, id });
      fresh++;
    }
    if ((fresh || resized) && (!animate || reduced)) {
      const keep = grav.clone();
      grav.set(0, -G, 0);
      for (let k = 0; k < 600; k++) step(1 / 120);
      knock = 0; // settling out of sight makes no sound
      // settle with the colored halves mostly showing, each at its own tilt
      balls.forEach((b, i) => { b.v.set(0, 0, 0); b.mesh.rotation.set(-0.38 + ((i * 37) % 17) / 17 * 0.3, 0.36 + (((i * 29) % 13) / 13 - 0.5) * 0.9, (((i * 53) % 19) / 19 - 0.5) * 0.4); }); // faces toward the viewer
      grav.copy(keep);
    }
    settled = settled || n > 0;
    balls.forEach(place);
    if ((fresh && animate) || dropped || resized) wake(); else kick();
  }
  let settled = false; // true once the machine has been filled for the first time
  // A capsule leaves the pile: it slides to the hole in the floor and drops through it.
  function take(b) {
    const from = b.p.clone();
    const size = b.mesh.scale.x;
    emit('clack', 0.7);
    jostle(0.35);
    return tween(560, (k) => {
      const a = Math.min(1, k / 0.55);
      const slide = a * a * (3 - 2 * a);
      const fall = Math.max(0, (k - 0.55) / 0.45);
      b.mesh.position.set(from.x + (HOLE.x - from.x) * slide, from.y + (BIN.floor + size - from.y) * slide - fall * fall * size * 2.8, from.z + (HOLE.z - from.z) * slide);
      b.mesh.rotation.x += 0.1;
      b.mesh.scale.setScalar(size * (1 - 0.25 * fall));
    }).then(() => { rig.remove(b.mesh); wake(); });
  }
  function hop(i) {
    const b = balls.find((one) => one.id === i);
    if (!b) return;
    b.v.y += 3.6;
    b.v.x += (Math.random() - 0.5) * 1.2;
    b.v.z += 0.6;
    wake();
  }
  // Phone gravity in screen terms: x right, y down, z toward the viewer. Units of g.
  function setGravity(x, y, z) {
    const side = facing() === 'back' ? -1 : 1; // seen from behind, left and right swap
    grav.set(side * THREE.MathUtils.clamp(x, -3, 3) * G, -THREE.MathUtils.clamp(y, -3, 3) * G, side * THREE.MathUtils.clamp(z, -3, 3) * G);
    // The machine turns as the phone does, the way a real thing held in the hand would: lean it left and right
    // to see round its sides, tip it back to look down on its cap. How far back the phone is usually held
    // drifts to the centre, so it works lying on a sofa as well as standing up.
    const pitch = Math.atan2(-z, Math.max(0.2, y));
    if (pitchRest === null) pitchRest = pitch;
    pitchRest += (pitch - pitchRest) * 0.012;
    const px = THREE.MathUtils.clamp(x * 1.6, -1, 1);
    const py = THREE.MathUtils.clamp((pitch - pitchRest) * 2.2, -1, 1);
    // A hand is never perfectly still: ignore the tremble, so a held phone does not redraw the machine forever.
    if (Math.abs(px - leanAt.x) > 0.04 || Math.abs(py - leanAt.y) > 0.04) { leanAt.x = px; leanAt.y = py; deep = true; lean(px, py); }
    if (!running && grav.distanceTo(asleepAt) > 0.8) wake();
    if (backState === 'open') { screwLean = THREE.MathUtils.clamp(x, -1, 1); if (Math.abs(screwLean) > 0.05 && !screwPinned()) roll(); }
  }
  const leanAt = { x: 0, y: 0 };
  let pitchRest = null;
  // A shaken phone throws the capsules the other way, the way loose things lurch in a shaken box.
  // x right, y up, z toward the viewer, in m/s2 with gravity already taken out.
  function shake(x, y, z) {
    const k = 0.055;
    for (const b of balls) {
      const own = 0.6 + Math.random() * 0.8; // each capsule takes the jolt a little differently
      b.v.x = THREE.MathUtils.clamp(b.v.x - x * k * own + (Math.random() - 0.5) * 0.5, -7, 7);
      b.v.y = THREE.MathUtils.clamp(b.v.y - y * k * own + Math.random() * 0.5, -7, 7);
      b.v.z = THREE.MathUtils.clamp(b.v.z - z * k * own + (Math.random() - 0.5) * 0.5, -7, 7);
    }
    nudge(x < 0 ? 1 : -1, Math.min(0.5, Math.hypot(x, y) * 0.02));
    wake();
  }
  function setMode(next) {
    mode = next;
    slotGlow.material.opacity = 0;
    funnel.scale.setScalar(1);
    glow.material.opacity = next === 'open' && reduced ? 0.8 : 0;
    lampNow();
    if (next === 'locked' && reduced) slotGlow.material.opacity = 0.9;
    kick();
  }
  // Where the coin slot and the handle are on the page, so a token dragged over the page knows where to go.
  function points() {
    rig.updateMatrixWorld();
    const rect = canvas.getBoundingClientRect();
    const doorAt = onScreen(mouth, rect);
    mouth.getWorldPosition(tmp2).add(tmp.set(0.185, 0, 0).applyQuaternion(rig.quaternion)).project(camera);
    const doorSize = Math.abs(rect.left + ((tmp2.x + 1) / 2) * rect.width - doorAt.x);
    return { slot: { ...onScreen(slotAt, rect), size: rect.height * 0.047 }, dial: onScreen(dial, rect), door: { ...doorAt, size: doorSize }, ret: onScreen(returnBtn, rect), card: (() => { card.localToWorld(tmp.copy(cardMid)).project(camera); return { x: rect.left + ((tmp.x + 1) / 2) * rect.width, y: rect.top + ((1 - tmp.y) / 2) * rect.height }; })(), keyhole: onScreen(doorLock, rect) };
  }
  const slotPoint = () => points().slot;
  // The token turns edge-on, slips into the slot and unlocks the handle. Resolves once it is in.
  async function insertCoin(kind) {
    coinTone(kind);
    coin.visible = true;
    const from = new THREE.Vector3(SLOT.x + 0.18, SLOT.y + 0.16, FRONT + 0.75);
    const mouth = new THREE.Vector3(SLOT.x, SLOT.y, FRONT + 0.16);
    await tween(360, (k) => {
      const e = 1 - (1 - k) * (1 - k);
      coin.position.lerpVectors(from, mouth, e);
      coin.rotation.set(0, (Math.PI / 2) * e, Math.PI * 2 * e);
    });
    emit('coin');
    await tween(240, (k) => { coin.position.z = mouth.z - k * k * 0.26; });
    coin.visible = false;
    setMode('open');
  }
  // The return button hands the token back: it slides out of the slot and the handle locks again.
  async function ejectCoin() {
    coinTone();
    const mouth = new THREE.Vector3(SLOT.x, SLOT.y, FRONT + 0.16);
    coin.visible = true;
    coin.rotation.set(0, Math.PI / 2, 0);
    await tween(200, (k) => { coin.position.set(mouth.x, mouth.y, mouth.z - 0.26 + k * 0.26); });
    emit('coin');
    await tween(300, (k) => { coin.position.set(mouth.x + 0.25 * k, mouth.y - 0.9 * k * k, mouth.z + 0.5 * k); coin.rotation.z = k * 5; });
    coin.visible = false;
    setMode('locked');
  }
  // Shaken hard enough, the machine coughs up a token somebody left in the coin return.
  // Resolves with the point on the page where it comes loose.
  async function spit() {
    coinTone('mint');
    fidgets[0].act();
    coin.visible = true;
    emit('coin');
    const from = returnBtn.position;
    await tween(420, (k) => {
      coin.position.set(from.x + 0.16 * k, from.y + 0.22 * Math.sin(k * Math.PI) - 0.2 * k * k, FRONT + 0.1 + 0.55 * k);
      coin.rotation.set(0, Math.PI / 2 * (1 - k), k * 7);
    });
    rig.updateMatrixWorld();
    const at = onScreen(coin, canvas.getBoundingClientRect());
    coin.visible = false;
    kick();
    return at;
  }
  // The capsule comes out the way a real one does. id: whose capsule it is. That one slides to the hole in the
  // floor of the window and drops through; a moment later it rolls down inside the body, pushes the clear door
  // open and stops in the doorway. Resolves when it is there.
  let prize = null;
  function drop(hex, star = false, id = -1) {
    clearPrize();
    const at = balls.findIndex((b) => b.id === id);
    const mine = capsule(hex, 0.185, star);
    prize = mine;
    mine.visible = false;
    mine.renderOrder = 6;
    rig.add(mine);
    const inside = at >= 0 ? take(balls.splice(at, 1)[0]).then(() => tween(180, () => {})) : Promise.resolve(); // a beat while it rattles down
    return inside.then(() => {
      if (prize !== mine) return null; // cleared before it arrived
      mine.visible = true;
      emit('thud');
      return tween(820, (k) => {
        if (prize !== mine) return;
        const e = 1 - Math.pow(1 - k, 2.4);
        const z = 0.5 + 0.58 * e; // from inside the body, through the porthole, to the doorway
        const hopUp = Math.abs(Math.sin(e * Math.PI * 2.5)) * 0.035 * (1 - e); // it bounces down the last of the ramp
        mine.position.set(CHUTE.x, CHUTE.y - 0.03 + 0.09 * (1 - e) + hopUp, z);
        mine.rotation.set(-2.5 + (z - 0.5) / 0.185, 0.3, 0.2); // rolling: it turns exactly as far as it travels
        flapHinge.rotation.x = -THREE.MathUtils.clamp((z - 0.6) / 0.36, 0, 1) * 1.15; // and pushes the door open itself
      });
    });
  }
  // The capsule is taken, and the door swings shut behind it with a little bounce.
  function clearPrize() {
    if (prize) { rig.remove(prize); prize = null; }
    const from = flapHinge.rotation.x;
    if (Math.abs(from) > 0.01) tween(460, (k) => { flapHinge.rotation.x = from * (1 - k) * Math.cos(k * 7); });
    kick();
  }
  // The machine turns its own handle two full turns.
  function autoSpin(ms) {
    const from = dialAngle;
    return tween(ms, (k) => {
      const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      dialAngle = from + 720 * ease;
      setDial();
    });
  }
  // ---------- the back door, and the works behind it ----------
  // Behind the door is a bay with the works in it. Their shapes come in the second file, which is fetched only
  // for somebody who has a key, so the works are fitted the first time the door is about to open, and only once
  // loadWorks() has read that file. Everything in the bay hangs from one object that stands on the bay's back
  // wall and faces the back, so the places below read as you see them from behind the machine: across to the
  // right, up from the ground, out toward you. A fourth number is the angle a part rests at.
  const PLACES = { // tools/blender/works.py has the same numbers (npm test fails while they disagree)
    socket_off: [-0.43, 0.575, 0.11], // the lamp's five sockets, in a row along the floor
    socket_amber: [-0.215, 0.575, 0.11],
    socket_pink: [0, 0.575, 0.11],
    socket_periwinkle: [0.215, 0.575, 0.11],
    socket_butter: [0.43, 0.575, 0.11],
    plug: [-0.43, 0.63, 0.11], // its tip, seated in the first socket
    gear_big: [-0.35, 1.1, 0.03, 0.2443],
    gear_mid: [-0.0847, 1.15, 0.03, 0.4191],
    gear_small: [0.1118, 1.101, 0.03, 0.1043],
    pawl: [-0.1406, 1.4156, 0.085, -2.1817],
    coin: [0.39, 1.065, 0.058],
    bell: [0.4125, 1.87, 0.13],
    loose_screw: [0.075, 1.44, 0.11],
    switch: [-0.3475, 1.9475, 0.15], // the seat on the switch, where the cap in use sits
    switch_plug: [-0.455, 1.9475, 0.095], // the tip of the switch's plug, in the switch's left side
    seat_dome: [-0.1125, 1.9475, 0.08], // where each cap waits in the tray while another is in use
    seat_star: [0.1225, 1.9475, 0.08],
    seat_heart: [-0.3475, 1.7125, 0.08],
    seat_square: [-0.1125, 1.7125, 0.08],
    seat_dish: [0.1225, 1.7125, 0.08],
    lamp_ring: [0.556, 0.87, 0.24], // where the lamp's wire leaves the bay, in the right wall
  };
  const BAY_CAP = 1.75; // how many times larger than on the front a cap is drawn in the bay, where it has to be pinched
  const BAY_COIN = 1.12; // and the coin
  const PLUG_TALL = 0.265; // from the tip of the plug's pin to the top of its neck, where its wire begins (works.py has the same number)
  const TEETH = { big: 14, mid: 10, small: 8 }; // the gears mesh, so each turns the next by the ratio of their teeth
  const CAP_NAMES = Object.keys(CAPS);
  const LAMP_NAMES = Object.keys(LAMP_COLORS);
  const QUARTER = Math.PI / 2;
  const KEY_AT = [-DOOR.hinge + DOOR.keyhole[0], DOOR.keyhole[1], -DOOR.lockOut - 0.025 * DOOR.lock]; // the key pushed home in the lock, measured from the door's hinge line
  const REACH = 0.11; // how near a place a carried part must be before it leans in, and is taken when let go
  const plugSeat = (name) => { const at = PLACES['socket_' + name]; return [at[0], at[1] + PLACES.plug[1] - PLACES.socket_off[1], at[2]]; };
  const capSeat = (name) => (name === look.cap ? PLACES.switch : PLACES['seat_' + name]);
  function fitInside() {
    if (inside) return inside;
    if (!shapes.has('bay_liner')) return null; // the second file has not been read
    const bay = new THREE.Group();
    add(bay, 0, 0, BACK + BAY.d);
    bay.rotation.y = Math.PI;
    bay.visible = false;
    const warm = { emissive: new THREE.Color(0xffd7a0), emissiveIntensity: 0.14 }; // the bay's own small light, on top of the room's
    const brass = new THREE.MeshPhysicalMaterial({ color: 0xe3b23c, roughness: 0.3, metalness: 0.7, clearcoat: 0.3, envMapIntensity: 2 });
    const set = (mesh, at = [0, 0, 0], parent = bay) => { add(mesh, at[0], at[1], at[2], parent); if (at[3]) mesh.rotation.z = at[3]; return mesh; };
    // The lining carries the glow of the bay's light, painted on in the model, so no lamp is added to the room.
    const liner = set(part('bay_liner', satin(0xffffff, { vertexColors: true, roughness: 0.9, clearcoat: 0, ...warm, emissiveIntensity: 0.3 }), false));
    const fittings = set(part('bay_fittings', satin(0xffffff, { vertexColors: true, ...warm }), false));
    set(part('bay_bulb', flat('#FFEDC2'), false));
    const halo = art(0.5, 0.5, (g, w, h) => {
      const fade = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      fade.addColorStop(0, 'rgba(255,226,160,.4)'); fade.addColorStop(1, 'rgba(255,226,160,0)');
      g.fillStyle = fade; g.fillRect(0, 0, w, h);
    }, 96);
    halo.material.blending = THREE.AdditiveBlending;
    set(halo, [PLACES.bell[0], 2.02, 0.31]);
    const sockets = {};
    for (const name of LAMP_NAMES) sockets[name] = set(part('socket', satin(LAMP_COLORS[name], { vertexColors: true, ...warm }), false), PLACES['socket_' + name]);
    const snow = satin(SNOW, warm);
    const plug = set(part('plug', snow, false), PLACES.plug);
    set(part('switch_plug', snow, false), PLACES.switch_plug);
    // The lamp's wire is drawn here and not modelled, because its plug can be carried: see hang().
    const wire = new THREE.Mesh(new THREE.BufferGeometry(), satin(PLUM, { roughness: 0.6, clearcoat: 0 }));
    bay.add(wire);
    const gears = {
      big: set(part('gear_big', satin(0xffffff, { vertexColors: true, ...warm }), false), PLACES.gear_big), // coral, its ratchet a shade darker: painted on in Blender
      mid: set(part('gear_mid', satin(0xfad86f, warm), false), PLACES.gear_mid),
      small: set(part('gear_small', satin(0x9fa8f7, warm), false), PLACES.gear_small),
    };
    const pawl = set(part('pawl', satin(MINT, warm), false), PLACES.pawl);
    const chuteCoin = set(new THREE.Mesh(shape('coin'), gold), PLACES.coin);
    chuteCoin.scale.setScalar(BAY_COIN);
    const bell = set(part('bell', brass, false), PLACES.bell);
    const screw = set(part('loose_screw', steel, false), PLACES.loose_screw);
    // the caps: the one in use on the switch, the others in their seats in the tray
    const caps = {};
    for (const name of CAP_NAMES) { caps[name] = set(new THREE.Mesh(CAPS[name], returnBtn.material), capSeat(name)); caps[name].scale.setScalar(BAY_CAP); }
    // A small picture of the coin return as it looks from the front, so a change of cap shows without turning the machine round.
    const picture = art(0.16, 0.13, (g, w, h) => {
      pill(g, 2, 2, w - 4, h - 4, h * 0.2, '#FFF6EA');
      g.lineWidth = 2; g.strokeStyle = 'rgba(120,96,80,.28)'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, h * 0.2); g.stroke();
      const x = w / 2, y = h / 2, r = h * 0.3;
      g.beginPath();
      if (look.cap === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.55 : r * 1.15; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
      else if (look.cap === 'heart') { g.moveTo(x, y + r); g.bezierCurveTo(x - r * 1.6, y - r * 0.1, x - r * 0.8, y - r * 1.35, x, y - r * 0.5); g.bezierCurveTo(x + r * 0.8, y - r * 1.35, x + r * 1.6, y - r * 0.1, x, y + r); }
      else if (look.cap === 'square') g.roundRect(x - r * 0.92, y - r * 0.92, r * 1.84, r * 1.84, r * 0.4);
      else g.arc(x, y, r, 0, Math.PI * 2);
      g.fillStyle = '#80DAAC'; g.fill();
      g.lineJoin = 'round'; g.lineWidth = Math.max(2, h * 0.05); g.strokeStyle = '#4FA57C'; g.stroke();
      if (look.cap === 'dish') { g.beginPath(); g.arc(x, y, r * 0.55, 0, Math.PI * 2); g.stroke(); }
    }, 512);
    set(picture, [-0.47, 1.352, 0.012]);
    // on the door: the latch behind the lock, and the key, which waits out of sight until it is wanted
    const latch = set(part('latch', steel, false), [KEY_AT[0], KEY_AT[1], DOOR.t], doorSwing);
    const key = new THREE.Group();
    add(key, KEY_AT[0], KEY_AT[1], KEY_AT[2], doorSwing);
    key.rotation.y = Math.PI; // its bow stands out behind the machine
    key.add(part('key', brass, false));
    const ring = add(part('key_ring', steel, false), 0, -0.035, 0.155, key);
    add(new THREE.Mesh(shape('capsule_pen'), satin(0xffffff, { vertexColors: true })), 0, -0.39, 0, ring).scale.setScalar(0.36); // the marker: its colors are painted on in Blender
    key.visible = false;
    // the things in the bay a finger can go for
    const things = [{ kind: 'plug', name: 'plug', obj: plug }];
    for (const name of LAMP_NAMES) things.push({ kind: 'socket', name, obj: sockets[name] });
    for (const name of CAP_NAMES) things.push({ kind: 'cap', name, obj: caps[name] });
    for (const name of Object.keys(gears)) things.push({ kind: 'gear', name, obj: gears[name] });
    things.push({ kind: 'coin', name: 'coin', obj: chuteCoin }, { kind: 'bell', name: 'bell', obj: bell }, { kind: 'screw', name: 'screw', obj: screw });
    inside = { bay, liner, fittings, sockets, plug, wire, gears, pawl, coin: chuteCoin, bell, screw, caps, picture, latch, key, ring, things };
    // A finger that has hold of a part, a gear or the key keeps it: the page must not scroll away under it.
    // The canvas lets a touch scroll the page up and down (touch-action), and that is settled when the finger
    // lands, before anyone knows what it landed on. So it is said here instead, when the touch begins, which is
    // just after the pointer came down and took hold. Only a key holder ever gets this listener.
    canvas.addEventListener('touchstart', (ev) => { if ((hand || gearDrag || keyDrag) && ev.cancelable) ev.preventDefault(); }, { passive: false });
    setKey(0);
    dress(false);
    return inside;
  }
  // The lamp's wire runs from the plug's neck to the ring in the right wall and droops in front of the sockets.
  // It is laid again whenever the plug moves. Slack goes back into the wall, so it never hangs over the sockets.
  const wireCurve = new THREE.CatmullRomCurve3([]);
  const hungAt = new THREE.Vector3(NaN, NaN, NaN);
  function hang() {
    const it = inside, p = it.plug.position, r = PLACES.lamp_ring;
    if (hungAt.distanceToSquared(p) < 1e-10) return; // the plug has not moved, so the wire lies as it did
    hungAt.copy(p);
    const top = p.y + PLUG_TALL - 0.01, span = Math.max(0.05, r[0] - p.x), near = Math.min(1, span / 0.986);
    const low = Math.max(0.745, Math.min(top, r[1]) - 0.1);
    wireCurve.points = [[p.x, top, p.z], [p.x + 0.03, top + 0.035, p.z + 0.07], [p.x + 0.16 * near, top + 0.01, p.z + 0.14], [p.x + span * 0.44, low, 0.27], [p.x + span * 0.74, low, 0.27],
      [Math.max(p.x + span * 0.78, r[0] - 0.076), r[1] - 0.04, 0.26], [r[0] - 0.006, r[1], r[2]]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    it.wire.geometry.dispose();
    it.wire.geometry = new THREE.TubeGeometry(wireCurve, 24, 0.02, 6, false);
  }
  // The socket the lamp is plugged into is lit. While a part is in the hand the bay dims, and if that part is
  // the lamp's plug, every socket glows in its own color to say where it could go.
  function lightBay(held = false, glow = false) {
    const it = inside;
    for (const name of LAMP_NAMES) {
      const m = it.sockets[name].material, on = !lampOut && name === look.lamp && name !== 'off';
      m.emissive.set(glow || on ? LAMP_COLORS[name] : 0xffd7a0);
      m.emissiveIntensity = on ? 0.75 : glow ? 0.5 : 0.14;
    }
    it.liner.material.emissiveIntensity = held ? 0.16 : 0.3;
    it.fittings.material.emissiveIntensity = held ? 0.06 : 0.14;
    kick();
  }
  // Put every part that can be moved where the look says it belongs. With animate, a part that is somewhere
  // else hops over, lifting off the wall on its way. Resolves when all are home.
  let dressing = 0; // counts the calls: one still on its way stops moving things when the next begins
  let lastDress = Promise.resolve();
  const dressed = async () => { for (;;) { const d = lastDress; await d; if (d === lastDress) return; } }; // every move begun so far is over
  function dress(animate) { const going = dressNow(animate); lastDress = going; return going; }
  function dressNow(animate) {
    const it = inside, moves = [], turn = ++dressing;
    const go = (obj, at) => { if (Math.abs(obj.position.x - at[0]) + Math.abs(obj.position.y - at[1]) + Math.abs(obj.position.z - at[2]) > 0.002) moves.push([obj, obj.position.clone(), at]); };
    go(it.plug, plugSeat(look.lamp));
    for (const name of CAP_NAMES) go(it.caps[name], capSeat(name));
    const land = (k) => {
      if (turn !== dressing) return;
      for (const [obj, from, at] of moves) obj.position.set(from.x + (at[0] - from.x) * k, from.y + (at[1] - from.y) * k, from.z + (at[2] - from.z) * k + Math.sin(k * Math.PI) * 0.12);
      hang();
    };
    const settle = () => { if (turn === dressing) { it.picture.repaint(); lightBay(); } };
    if (!animate || !moves.length) { land(1); settle(); return Promise.resolve(); }
    return tween(300, (k) => land(k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2)).then(settle);
  }
  // The gears are on the handle's shaft, so they stand wherever the handle on the front has been turned to.
  function setGears() {
    const { gears, pawl } = inside, a = (dialAngle * Math.PI) / 180 + rattle;
    gears.big.rotation.z = PLACES.gear_big[3] + a;
    gears.mid.rotation.z = PLACES.gear_mid[3] - (a * TEETH.big) / TEETH.mid;
    gears.small.rotation.z = PLACES.gear_small[3] + (a * TEETH.big) / TEETH.small;
    const tooth = (((a / (Math.PI / 6)) % 1) + 1) % 1; // how far the ratchet has come round to its next tooth: it has twelve
    pawl.rotation.z = PLACES.pawl[3] - 0.1 * tooth; // the catch rides up each tooth and drops off its end
  }
  // Turning a gear turns the handle on the front. A handle that is waiting for a token is locked, and so are they.
  function gearTurn(deg) {
    if (mode !== 'locked') return spin(deg);
    if (rattle) return;
    rattle = 0.3 * (deg < 0 ? -1 : 1);
    setDial();
    nudge(Math.sign(rattle), 0.2);
    emit('locked');
    const from = rattle;
    tween(260, (k) => { rattle = from * (1 - k) * Math.cos(k * 9); setDial(); }).then(() => { rattle = 0; setDial(); kick(); });
  }
  // The loose screw lies in its dish and slides to whichever side the phone leans, as far as the rim.
  const SCREW_ROOM = 0.07;
  let screwAt = 0, screwV = 0, screwLean = 0, rolling = false;
  // Against the rim, with the phone leaning that way: it has nowhere to go, so a phone held at a steady tilt draws nothing.
  const screwPinned = () => Math.abs(screwAt) >= SCREW_ROOM - 0.0005 && screwLean * screwAt > 0;
  function roll() {
    if (rolling || reduced || !inside) return;
    rolling = true;
    anims.add((dt) => {
      screwV += (screwLean * 1.2 - screwV * 2.5) * dt;
      screwAt += screwV * dt;
      if (Math.abs(screwAt) >= SCREW_ROOM) {
        screwAt = SCREW_ROOM * Math.sign(screwAt);
        if (Math.abs(screwV) > 0.1) emit('works', 'rim');
        screwV *= -0.35;
        if (Math.abs(screwV) < 0.02 && screwPinned()) screwV = 0; // too slow to bounce: it lies against the rim
      }
      inside.screw.position.x = PLACES.loose_screw[0] + screwAt;
      inside.screw.rotation.x = screwAt * 45; // it turns over as it goes
      const still = Math.abs(screwV) < 0.004 && (Math.abs(screwLean) < 0.03 || screwPinned());
      if (still || backState !== 'open') rolling = false;
      return rolling;
    });
    kick();
  }

  // Where a thing is on the page just now: its middle, and how wide and tall it is drawn, in CSS pixels.
  const box = new THREE.Box3();
  const mid = new THREE.Vector3();
  const span3 = new THREE.Vector3();
  function spot(obj, rect) {
    box.setFromObject(obj);
    box.getCenter(mid);
    box.getSize(span3);
    tmp.copy(mid).project(camera);
    const x = rect.left + ((tmp.x + 1) / 2) * rect.width, y = rect.top + ((1 - tmp.y) / 2) * rect.height;
    tmp.set(mid.x + span3.x / 2, mid.y + span3.y / 2, mid.z).project(camera);
    return { x, y, w: Math.abs(rect.left + ((tmp.x + 1) / 2) * rect.width - x) * 2, h: Math.abs(rect.top + ((1 - tmp.y) / 2) * rect.height - y) * 2 };
  }
  // Every thing a finger can go for at the back, by name, in page pixels. The tests use it.
  function spots() {
    const rect = canvas.getBoundingClientRect(), out = {};
    rig.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    out.keyhole = spot(doorLock, rect);
    out.paper = spot(board, rect);
    // For the works, w and h are the area that answers a finger (never less than 44 px: see under()); drawn is the size on screen.
    if (inside) for (const thing of inside.things) { const at = spot(thing.obj, rect); out[(thing.kind === thing.name ? '' : thing.kind + '_') + thing.name] = { x: at.x, y: at.y, w: Math.max(44, at.w), h: Math.max(44, at.h), drawn: [at.w, at.h] }; }
    return out;
  }
  // Fingers are blunt: a thing answers a touch anywhere on it, and a small thing a little way round it too.
  let seen = null; // where each thing is on the canvas: measured once, and again only after a frame has been drawn or the canvas has changed size
  function under(ev, rect) {
    const frameNow = renderer.info.render.frame;
    if (!seen || seen.frame !== frameNow || seen.w !== rect.width || seen.h !== rect.height) {
      seen = { frame: frameNow, w: rect.width, h: rect.height, at: inside.things.map((thing) => { const s = spot(thing.obj, rect); return { thing, x: s.x - rect.left, y: s.y - rect.top, w: s.w, h: s.h }; }) };
    }
    const x = ev.clientX - rect.left, y = ev.clientY - rect.top;
    let best = null, score = 1;
    for (const s of seen.at) {
      const d = Math.max(Math.abs(x - s.x) / Math.max(22, s.w / 2), Math.abs(y - s.y) / Math.max(22, s.h / 2));
      if (d <= score) { best = s.thing; score = d; }
    }
    return best;
  }
  // Where the finger's line meets an upright sheet standing this far out from the bay's back wall, in the bay's own terms.
  const sheet = new THREE.Plane();
  const sheetHit = new THREE.Vector3();
  function bayPoint(out) {
    const { bay } = inside;
    bay.updateWorldMatrix(true, false);
    sheet.setFromNormalAndCoplanarPoint(tmp.set(0, 0, 1).transformDirection(bay.matrixWorld), tmp2.set(0, 0, out).applyMatrix4(bay.matrixWorld));
    return ray.ray.intersectPlane(sheet, sheetHit) ? bay.worldToLocal(sheetHit) : null;
  }
  // The place a carried part is nearest to, if it is near any: a socket for the plug, the switch for a cap.
  // A plug held to the switch, or a cap held to a socket, is the wrong kind: it will not go in.
  function nearSeat(part, u, v) {
    const seats = LAMP_NAMES.map((name) => ({ name, at: plugSeat(name), wrong: part !== 'lamp' })).concat({ name: 'switch', at: PLACES.switch, wrong: part !== 'cap' });
    let best = null;
    for (const seat of seats) { seat.d = Math.hypot(u - seat.at[0], v - seat.at[1]); if (seat.d < REACH && (!best || seat.d < best.d)) best = seat; }
    return best;
  }
  function insideDown(ev, rect) {
    if (hand || gearDrag) return;
    const thing = under(ev, rect);
    if (!thing) {
      if (ray.intersectObject(board, false).length) { emit('inside', 'door'); return; } // the paper inside the door: the page may want to write on it
      swipe = { x: ev.clientX, w: rect.width }; // nothing in particular: a sideways drag asks to close up
      try { canvas.setPointerCapture(ev.pointerId); } catch {}
      return;
    }
    ev.preventDefault();
    try { canvas.setPointerCapture(ev.pointerId); } catch {}
    const { kind, name, obj } = thing;
    if (kind === 'plug' || (kind === 'cap' && name !== look.cap)) { // lifted: the plug from its socket, or a spare cap from its seat
      const p = obj.position, at = bayPoint(p.z);
      hand = { part: kind === 'plug' ? 'lamp' : 'cap', name, obj, home: p.clone(), x: ev.clientX, y: ev.clientY, moved: false, off: at ? [p.x - at.x, p.y - at.y] : [0, 0], goal: null };
      lightBay(true, kind === 'plug');
      tween(120, (k) => { if (hand && hand.obj === obj && !hand.moved) { p.z = hand.home.z + 0.05 * k; hang(); } });
      emit('lift', hand.part);
    } else if (kind === 'socket') seatPart('lamp', name);
    else if (kind === 'cap') { tween(200, (k) => { obj.position.z = PLACES.switch[2] - Math.sin(k * Math.PI) * 0.035; }); emit('works', 'cap'); } // the one in use: it presses in
    else if (kind === 'gear') { const c = spot(obj, rect); gearDrag = { name, x: c.x, y: c.y, last: Math.atan2(ev.clientY - c.y, ev.clientX - c.x), swept: 0, tick: 0 }; }
    else if (kind === 'coin') { tween(460, (k) => { obj.position.y = PLACES.coin[1] + Math.sin(k * Math.PI) * 0.09; obj.rotation.z = k * Math.PI * 2; }); emit('works', 'coin'); }
    else if (kind === 'bell') { tween(1100, (k) => { obj.rotation.z = Math.sin(k * Math.PI * 6) * 0.4 * (1 - k); }); emit('works', 'bell'); }
    else if (kind === 'screw') { screwV += screwAt > 0 ? -0.5 : 0.5; roll(); emit('works', 'screw'); }
  }
  function insideMove(ev) {
    if (swipe) { if (Math.abs(ev.clientX - swipe.x) > Math.max(48, swipe.w * 0.22)) { swipe = null; emit('inside', 'shut'); } return; }
    toNdc(ev);
    ray.setFromCamera(ndc, camera);
    if (gearDrag) {
      const a = Math.atan2(ev.clientY - gearDrag.y, ev.clientX - gearDrag.x);
      let d = a - gearDrag.last;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      gearDrag.last = a;
      gearDrag.swept += Math.abs(d);
      // On the screen a turn to the right is the other way round from the bay's own, and each gear turns its neighbour backward.
      const share = { big: 1, mid: -TEETH.mid / TEETH.big, small: TEETH.small / TEETH.big }[gearDrag.name];
      gearTurn((-d * share * 180) / Math.PI);
      gearDrag.tick += Math.abs(d * share);
      if (mode !== 'locked' && gearDrag.tick > Math.PI / 6) { gearDrag.tick = 0; emit('detent'); } // one tooth of the ratchet
      return;
    }
    if (!hand) return;
    if (!hand.moved) {
      if (Math.hypot(ev.clientX - hand.x, ev.clientY - hand.y) < 8) return;
      hand.moved = true;
      if (hand.part === 'lamp') { lampOut = true; lampNow(); lightBay(true, true); } // out of its socket: the lamp on the front goes dark, on this screen only
      emit('pull', hand.part);
    }
    const out = hand.home.z + 0.09, at = bayPoint(out);
    if (!at) { hand.goal = null; return; }
    // The part cannot be carried out of the bay, so it is drawn at the edge. Which seat it is over is judged by
    // where the finger really is: let go outside the bay, it is over nothing and goes home.
    const fu = at.x + hand.off[0], fv = at.y + hand.off[1];
    let u = THREE.MathUtils.clamp(fu, -0.5, 0.5), v = THREE.MathUtils.clamp(fv, 0.62, 2.02);
    hand.goal = nearSeat(hand.part, fu, fv);
    if (hand.goal) { const k = 1 - hand.goal.d / REACH; u += (hand.goal.at[0] - u) * k * 0.7; v += (hand.goal.at[1] + (hand.part === 'lamp' ? 0.07 : 0) - v) * k * 0.5; } // it leans in
    hand.obj.position.set(u, v, out);
    if (hand.part === 'lamp') hang();
    kick();
  }
  function insideUp(ev) {
    swipe = null;
    const released = ev && ev.type === 'pointerup';
    if (gearDrag) { const g = gearDrag; gearDrag = null; if (released && g.swept < 0.2) { if (mode === 'locked') gearTurn(1); else flick(); } return; } // a tap on a gear flicks the handle round
    if (!hand) return;
    if (released && hand.moved && typeof ev.clientX === 'number') insideMove(ev); // judged by where it is let go, not by the last place it was seen
    const h = hand;
    if (released && !h.moved && h.part === 'cap') { hand = null; return void seatPart('cap', h.name); } // a tap on a spare cap puts it on
    if (released && h.moved && h.goal && !h.goal.wrong) { hand = null; return void seatPart(h.part, h.part === 'lamp' ? h.goal.name : h.name); }
    if (released && h.moved && h.goal) { // the wrong kind of place: it wobbles, pops out, and goes back
      const from = h.obj.position.clone(), seats = seating.lamp + seating.cap;
      hand = null; // out of the hand at once, so no other finger can carry it on while it wobbles
      return void tween(240, (k) => { if (hand || seats !== seating.lamp + seating.cap) return; h.obj.position.x = from.x + Math.sin(k * Math.PI * 4) * 0.018 * (1 - k); if (h.part === 'lamp') hang(); })
        .then(() => { if (!hand && seats === seating.lamp + seating.cap) putBack(h.part); });
    }
    handHome(); // let go over nothing, or the finger was lost: it goes back where it was
  }
  // Whatever a finger is doing at the back is called off: a part goes home, a key half turned springs back.
  function dropHold(animate = true) {
    if (keyDrag) {
      keyDrag = null;
      if (inside && backState === 'keyed') { const from = inside.key.rotation.z; if (animate) tween(200, (t) => { if (backState === 'keyed') setKey(from * (1 - t)); }); else setKey(0); }
    }
    handHome(animate);
  }
  // Whatever is in the hand goes back where it came from. Nothing was sent, so nothing has changed for anybody.
  function handHome(animate = true) {
    gearDrag = null;
    swipe = null;
    if (!hand) return;
    const part = hand.part;
    hand = null;
    putBack(part, animate);
  }
  function putBack(part, animate = true) {
    lampOut = false;
    lampNow();
    lightBay();
    dress(animate);
    emit('home', part);
  }
  // A plug goes into a socket, or a cap onto the switch: carried there by a finger, or because the page asked
  // (its plain buttons do). The machine on this screen wears it at once. The page hears 'seat', and it is the
  // page that tells the server, and puts things back with setLook() if the server says no.
  function seatPart(part, value) {
    if (backState !== 'open' || hand || !(part === 'lamp' ? LAMP_COLORS[value] : part === 'cap' && CAPS[value])) return Promise.resolve(false);
    const turn = ++seating[part];
    if (landed[part] === turn - 1) before[part] = look[part]; // nothing of this part is in the air: this is where it starts from
    const from = before[part];
    emit('choose', { part, value }); // on its way: the page holds it over whatever else it is told meanwhile
    lampOut = false;
    look = { ...look, [part]: value };
    returnBtn.geometry = CAPS[look.cap];
    lampNow();
    const obj = part === 'lamp' ? inside.plug : inside.caps[value], axis = part === 'lamp' ? 'y' : 'z';
    if (obj.userData.full === undefined) obj.userData.full = obj.scale[axis]; // its size at rest, noted before it is ever squashed
    const full = obj.userData.full;
    dress(true);
    const landing = reports.then(dressed); // parts chosen one after another report in the order they were chosen
    reports = landing;
    return landing.then(() => {
      if (turn !== seating[part]) { obj.scale[axis] = full; return false; } // chosen again before this one landed: the later choice is the one that reports
      landed[part] = turn;
      emit(from === value ? 'home' : 'seat', from === value ? part : { part, value, from }); // home: it went back in where it was
      return tween(170, (k) => { obj.scale[axis] = full * (1 - 0.18 * Math.sin(k * Math.PI)); }).then(() => true); // it squashes as it seats
    });
  }
  const seating = { lamp: 0, cap: 0 }; // how many times each part has been seated so far
  let reports = Promise.resolve();
  const landed = { lamp: 0, cap: 0 }; // the last of those to have landed and been reported
  const before = {}; // what each part wore before the choices that are still in the air
  // What the machine wears: the lamp's color at rest, and the cap on the coin return. The same for everybody:
  // the page is told by the server, and tells this. A value that is not one of the choices counts as the plain one.
  function setLook(next = {}) {
    look = { lamp: LAMP_COLORS[next.lamp] ? next.lamp : 'off', cap: CAPS[next.cap] ? next.cap : 'dome' };
    returnBtn.geometry = CAPS[look.cap];
    lampNow();
    if (inside && !hand) dress(backState === 'open');
    kick();
  }

  // The door. The key slides into the lock, turns a quarter and throws the latch; the door swings right round
  // on its hinges and lies open beside the machine, its inside to the room; the camera comes in on the works.
  const setDoor = (k) => { doorSwing.rotation.y = -Math.PI * k; };
  function setKey(a) { const it = inside; it.key.rotation.z = a; it.ring.rotation.z = -a; it.latch.rotation.z = Math.PI - a; } // the ring and the marker go on hanging straight down; the latch turns with the key
  // One move of the door at a time. While it lasts the door is 'moving', and whatever is asked next waits for
  // it. A move that fails leaves the door as it was said to be before, not stuck half way for good.
  function during(run) {
    const was = backState;
    backState = 'moving';
    const going = run().catch((err) => { backState = was; throw err; }).finally(() => { if (flight === going) flight = null; });
    flight = going;
    return going;
  }
  const keySlide = (ms, far) => tween(ms, (k) => { const off = far(k); inside.key.position.set(KEY_AT[0] - 0.2 * off, KEY_AT[1] - 0.28 * off, KEY_AT[2] - 0.6 * off); });
  async function keyIn() {
    setKey(0);
    inside.key.visible = true;
    await keySlide(400, (k) => Math.pow(1 - k, 2));
    emit('back', 'key');
  }
  async function keyOut() {
    await keySlide(320, (k) => k * k);
    inside.key.visible = false;
  }
  // The key goes into the lock. Asked again with the key already there, it turns and the door opens.
  function keyTap() {
    if (backState === 'keyed') return openBack();
    if (flight || backState !== 'shut' || mode === 'open' || !fitInside()) return Promise.resolve(false);
    return during(async () => { await showFace('back', true); await keyIn(); backState = 'keyed'; return true; });
  }
  // Opens the door, key and all. Resolves true once it stands open, false if it cannot be opened just now.
  function openBack() {
    if (flight) return flight.then(() => backState === 'open');
    if (backState === 'open') return Promise.resolve(true);
    if (mode === 'open' || !fitInside()) return Promise.resolve(false); // a token is in the machine, or the works have not arrived
    const keyed = backState === 'keyed';
    return during(async () => {
      await showFace('back', true);
      if (!keyed) await keyIn();
      const from = inside.key.rotation.z;
      await tween(240, (k) => setKey(from + (QUARTER - from) * k * k));
      emit('back', 'latch');
      nudge(1, 0.12);
      inside.bay.visible = true;
      setGears();
      await tween(950, (k) => setDoor(1 - Math.pow(1 - k, 3) + 0.03 * Math.sin(k * Math.PI * 3) * (1 - k))); // with a little weight, and it settles
      await camTo('bay', 520);
      backState = 'open';
      emit('back', 'open');
      return true;
    });
  }
  // Closes it up: any part in the hand goes home, the door swings shut and latches, the key comes out, and the
  // machine steps back and turns to the front.
  function closeBack() {
    if (flight) return flight.then(closeBack);
    if (backState === 'keyed') { dropHold(false); return during(async () => { await keyOut(); backState = 'shut'; }); }
    if (backState !== 'open') return Promise.resolve();
    dropHold(false);
    setInk(false);
    return during(async () => {
      await camTo('shut', 480);
      await tween(720, (k) => setDoor(k < 0.8 ? 1 - Math.pow(k / 0.8, 2) : 0.02 * Math.sin(((k - 0.8) / 0.2) * Math.PI))); // it bumps shut
      setDoor(0);
      inside.bay.visible = false;
      emit('back', 'latch');
      nudge(-1, 0.14);
      await tween(220, (k) => setKey(QUARTER * (1 - k)));
      await keyOut();
      backState = 'shut';
      emit('back', 'shut');
      await showFace('front');
    });
  }
  // A locked door, tried without a key: it shakes in its frame.
  function rattleDoor() {
    if (backState !== 'shut') return;
    nudge(1, 0.25);
    tween(320, (k) => { setDoor(0.012 * Math.abs(Math.sin(k * Math.PI * 3)) * (1 - k)); doorLock.rotation.z = Math.sin(k * Math.PI * 4) * 0.12 * (1 - k); });
  }
  const back = {
    state: () => backState, // 'shut', 'keyed' (the key is in the lock), 'open', or 'moving' between them
    key: keyTap, open: openBack, close: closeBack, rattle: rattleDoor, seat: seatPart, spots,
    // With the door open the camera looks at the works, or across at the inside of the door, where the notes are.
    view: (name) => (backState === 'open' ? camTo(name === 'door' ? 'door' : 'bay', 520) : Promise.resolve()),
  };
  function setLabels(next) { Object.assign(labels, next); card.repaint(); tag.repaint(); sticker.repaint(); plate.repaint(); sideName.repaint(); kick(); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setLabels({}));

  return { setCount, hop, jostle, shake, spin, autoSpin, drop, clearPrize, setMode, setPaused, slotPoint, points, insertCoin, ejectCoin, spit, nudge, setGravity, setLabels, showCard, card: () => cardNo, face: turnTo, facing, setInk, setLook, look: () => ({ ...look }), back,
    // The note paper inside the door: its size in pixels, paint(fn) to redraw it all, touch(fn) to add to it.
    board: { w: Math.round(BOARD.w * BOARD.scale), h: Math.round(BOARD.h * BOARD.scale), paint(fn) { paintBoard = fn; board.repaint(); kick(); }, touch(fn) { board.touch(fn); kick(); } }, on: (name, fn) => { (handlers[name] = handlers[name] || []).push(fn); }, colors: COLORS, kick, frames: () => renderer.info.render.frame };
}

// ---------- the capsule that leaves the machine ----------
// One 3D capsule drawn on a clear canvas that covers the whole window. It falls out of the machine's door,
// bounces off whatever page elements it meets, then floats to the middle to be cracked open.
// Positions are in CSS pixels, measured like the page: x to the right, y down.
export function createLoose(canvas, { reduced = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  light(scene, renderer);
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -3000, 3000);
  camera.position.z = 1000;
  const { capsule } = capsuleKit(true);
  let W = 1, H = 1;
  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    renderer.setSize(W, H, false);
    camera.right = W;
    camera.bottom = -H;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', () => { resize(); if (cap) { pos.x = Math.min(W - r, Math.max(r, pos.x)); pos.y = Math.min(H - r, pos.y); } });
  resize();

  let cap = null; // the capsule group, or null when nothing is out
  let parts = null;
  let state = 'idle'; // 'fall' | 'float' | 'idle'
  let r = 20;
  const pos = { x: 0, y: 0 };
  const vel = { x: 0, y: 0 };
  const pull = { x: 0, y: 1 }; // which way is down, in g; a tilted phone changes it
  let roll = 0, turn = 0; // how far it has rolled, and a little tumble
  let rock = 0, rockV = 0; // it rocks when tapped
  let swellBy = 0;
  let still = 0;
  let rects = () => [];
  let onHit = null;
  let restDone = null;
  let raf = 0;
  let last = 0;
  const anims = new Set();

  function place() {
    cap.position.set(pos.x, -pos.y, 0);
    cap.scale.setScalar(r * (1 + swellBy));
    const held = state === 'float' ? 1 : 0; // once it is floating in front of you, it turns as the phone does
    sway.x += (sway.tx - sway.x) * 0.14;
    sway.y += (sway.ty - sway.y) * 0.14;
    cap.rotation.set(0.16 + sway.y * held, turn + sway.x * held, roll + rock);
  }
  const sway = { x: 0, y: 0, tx: 0, ty: 0 };
  function collide() {
    const walls = [[pos.x - r < 0, 1, 0, r - pos.x], [pos.x + r > W, -1, 0, pos.x + r - W], [pos.y + r > H, 0, -1, pos.y + r - H]];
    let touching = false;
    for (const [hit, nx, ny, deep] of walls) if (hit) { bounce(nx, ny, deep, null); touching = true; }
    for (const box of rects()) {
      const cx = Math.max(box.left, Math.min(box.right, pos.x));
      const cy = Math.max(box.top, Math.min(box.bottom, pos.y));
      let dx = pos.x - cx, dy = pos.y - cy;
      let d = Math.hypot(dx, dy);
      if (d >= r) continue;
      if (d < 0.001) { dx = 0; dy = -1; d = 0; pos.y = box.top - r; bounce(0, -1, 0, box.el); } // ended up inside: sit on top
      else bounce(dx / d, dy / d, r - d, box.el);
      touching = true;
    }
    return touching;
  }
  function bounce(nx, ny, deep, el) {
    pos.x += nx * deep;
    pos.y += ny * deep;
    const vn = vel.x * nx + vel.y * ny;
    if (vn >= 0) return;
    vel.x -= 1.42 * vn * nx;
    vel.y -= 1.42 * vn * ny;
    vel.x *= 0.985;
    if (-vn > 140 && onHit) onHit(el, Math.min(1, -vn / 900));
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (!cap) return;
    if (state === 'fall') {
      for (let i = 0; i < 2; i++) { // two small steps, so it cannot tunnel through a thin element
        vel.x += pull.x * 2300 * dt / 2;
        vel.y += pull.y * 2300 * dt / 2;
        pos.x += vel.x * dt / 2;
        pos.y += vel.y * dt / 2;
        const touching = collide();
        if (touching && Math.hypot(vel.x, vel.y) < 45) still += dt / 2; else if (!touching) still = 0;
      }
      roll -= (vel.x / r) * dt;
      turn += (vel.x / r) * dt * 0.25;
      if (still > 0.3 && restDone) { const done = restDone; restDone = null; done(); }
    }
    if (Math.abs(rock) > 0.001 || Math.abs(rockV) > 0.01) { rockV += (-160 * rock - 9 * rockV) * dt; rock += rockV * dt; } else rock = 0;
    for (const fn of [...anims]) if (fn() === false) anims.delete(fn);
    place();
    renderer.render(scene, camera);
    kick();
  }
  function kick() { if (!raf && cap) raf = requestAnimationFrame(frame); }
  function tween(ms, draw) {
    return new Promise((res) => {
      if (reduced) { draw(1); return res(); }
      const began = performance.now();
      anims.add(() => { const k = Math.min(1, (performance.now() - began) / ms); draw(k); if (k >= 1) { res(); return false; } return true; });
      kick();
    });
  }

  return {
    // Let a capsule go at a point. solids() lists the page elements it can land on; hit(el, power) hears each bump.
    launch({ x, y, size, grow = size, color, star = false, vx = 0, vy = 0 }, solids, hit) {
      this.hide();
      cap = capsule(color, 1, star);
      parts = cap.userData.parts;
      scene.add(cap);
      pos.x = x; pos.y = y; vel.x = vx; vel.y = vy;
      r = size; roll = 0; turn = 0.5; rock = 0; rockV = 0; swellBy = 0; still = 0;
      let cache = [], stamp = 0;
      rects = () => { const now = performance.now(); if (now - stamp > 200) { stamp = now; cache = solids(); } return cache; }; // the page may scroll under it
      onHit = hit;
      state = 'fall';
      canvas.hidden = false;
      last = performance.now();
      if (grow > size) tween(420, (k) => { if (state === 'fall') r = size + (grow - size) * (1 - (1 - k) * (1 - k)); }); // it comes toward you as it leaves the machine
      kick();
    },
    // Resolves when it has come to rest on something.
    rested() { return new Promise((res) => { restDone = res; }); },
    setGravity(x, y) {
      pull.x = Math.max(-1.5, Math.min(1.5, x));
      pull.y = Math.max(-1.5, Math.min(1.5, y));
      sway.tx = Math.max(-0.6, Math.min(0.6, x * 0.9));
      sway.ty = Math.max(-0.35, Math.min(0.35, (0.8 - y) * 0.7));
    },
    // Float to a point and grow to a size, turning to face front.
    center({ x, y, size }) {
      if (!cap) return Promise.resolve();
      state = 'float';
      const from = { x: pos.x, y: pos.y, r, roll, turn };
      const turns = Math.round(from.roll / (Math.PI * 2)) * Math.PI * 2; // settle upright by the shortest way round
      return tween(520, (k) => {
        const e = 1 - Math.pow(1 - k, 3);
        pos.x = from.x + (x - from.x) * e;
        pos.y = from.y + (y - from.y) * e - Math.sin(k * Math.PI) * 26;
        r = from.r + (size - from.r) * e;
        roll = from.roll + (turns - from.roll) * e;
        turn = from.turn * (1 - e);
      }).then(() => { roll = 0; });
    },
    // A tap or a shake makes it rock; swell(0..1) fattens it as it gets close to opening.
    rock(power, side) { rockV += (side || (Math.random() < 0.5 ? -1 : 1)) * power * 5; kick(); },
    swell(p) { swellBy = 0.12 * p; kick(); },
    // The clear half flies off, the colored half drops away and the paper jumps up.
    open() {
      if (!cap) return Promise.resolve();
      state = 'float';
      const { lid, base, roll: paper } = parts;
      return tween(460, (k) => {
        const e = 1 - (1 - k) * (1 - k);
        lid.position.set(-0.5 * e, 2.6 * e, 0);
        lid.rotation.z = 0.9 * e;
        lid.scale.setScalar(1 - 0.5 * k * k);
        base.position.y = -2.4 * k * k;
        base.scale.setScalar(1 - 0.4 * k * k);
        paper.position.y = 0.3 + 0.9 * e;
        paper.rotation.set(0.25 * (1 - e), 0, -0.5 * (1 - e));
        paper.scale.setScalar((1 + 0.7 * e) * (k > 0.75 ? Math.max(0.01, 1 - (k - 0.75) * 4) : 1));
      });
    },
    hide() {
      if (cap) scene.remove(cap);
      cap = null;
      parts = null;
      state = 'idle';
      restDone = null;
      anims.clear();
      canvas.hidden = true;
    },
    get out() { return Boolean(cap); },
  };
}
