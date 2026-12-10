// Gacha Santa, the 3D capsule station (three.js).
// Modeled on a real Japanese capsule machine: a clear bin with a display card, a boxy cabinet, a big
// ratcheting handle, a coin unit with a slot, a lamp and a return button, and a chute with a flap door.
// This file only draws and simulates; play.js decides what happens when.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const COLORS = ['#EC5A5F', '#FFC94A', '#62AEEA', '#6FD2AC', '#A98BF0', '#FF9F6B'];
const CHERRY = 0xd6363f;
const CHERRY_LO = 0xa8222f;
const BUTTER = 0xffc94a;
const CREAM = 0xfff6e0;
const INK = 0x1f2347;

// Bin interior (where capsules live), in world units. The cabinet is 2 wide and 1.6 deep.
const R = 0.2;
const BIN = { x: 0.9, zBack: -0.7, zFront: 0.7, floor: 1.42, top: 2.84 };
const MAX_BALLS = 24;
const G = 9.5;
// Where things sit on the front panel.
const FRONT = 0.83;
const DIAL = { x: -0.4, y: 0.76 };
const SLOT = { x: 0.21, y: 1.03 };
const CHUTE = { x: 0.42, y: 0.5 };

export function createToy(canvas, { reduced = false, labels = {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc4cdf0, 1.05));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-3.2, 6.5, 5.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 4.2, bottom: -1, near: 1, far: 16 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 5;
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(26, 0.8, 0.1, 50);
  camera.position.set(0, 2.62, 9.15);
  camera.lookAt(0, 1.68, 0);

  const rig = new THREE.Group(); // the whole machine; it turns a little toward the pointer or the tilt
  scene.add(rig);
  const BASE_TURN = -0.36;
  rig.rotation.y = BASE_TURN;

  // ---------- materials and small builders ----------
  const plastic = (color, extra) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.25, ...extra });
  const matte = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...extra });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xf4f6fc, roughness: 0.3, metalness: 0.72, envMapIntensity: 3.2 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.32, metalness: 0.7, envMapIntensity: 3 });
  const dark = matte(0x1a1426);
  const solid = (mesh, cast = true) => { mesh.castShadow = cast; mesh.receiveShadow = true; return mesh; };
  const box = (w, h, d, r, mat) => solid(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat));
  const disc3 = (r, h, mat, seg = 32) => { const m = solid(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat)); m.rotation.x = Math.PI / 2; return m; };
  const add = (mesh, x, y, z, parent = rig) => { mesh.position.set(x, y, z); parent.add(mesh); return mesh; };

  // ---------- cabinet ----------
  const red = plastic(CHERRY);
  const redLo = plastic(CHERRY_LO);
  add(box(2, 1.36, 1.6, 0.14, red), 0, 0.74, 0);
  add(box(2.06, 0.14, 1.66, 0.07, redLo), 0, 0.1, 0); // kick plate
  const lid = add(box(2.04, 0.17, 1.64, 0.08, red, false), 0, 2.945, 0);
  lid.castShadow = false; // otherwise the capsules would sit in the dark
  add(box(2.02, 0.05, 1.62, 0.024, redLo), 0, 2.85, 0).castShadow = false; // lid lip
  add(box(1.94, 0.08, 1.54, 0.03, redLo), 0, 1.4, 0); // bin seat
  for (const [x, z] of [[-0.82, 0.62], [0.82, 0.62], [-0.82, -0.62], [0.82, -0.62]]) {
    add(solid(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.1, 20), matte(INK))), x, 0, z);
  }
  // front panel: a cream plate set in a darker frame, held by four screws
  add(box(1.8, 1.1, 0.04, 0.12, redLo), 0, 0.76, 0.79);
  add(box(1.72, 1.02, 0.05, 0.1, plastic(CREAM, { roughness: 0.55, clearcoat: 0.2 })), 0, 0.76, 0.8);
  for (const [x, y] of [[-0.78, 1.2], [0.78, 1.2], [-0.78, 0.32], [0.78, 0.32]]) {
    const screw = add(disc3(0.03, 0.02, chrome, 14), x, y, FRONT);
    const cut = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.008, 0.004), dark);
    cut.position.y = 0.011;
    cut.rotation.y = x * y * 3;
    screw.add(cut);
  }
  // lid lock, like the one an attendant opens to refill the bin
  const lock = add(disc3(0.06, 0.05, chrome, 24), 0, 2.945, 0.83);
  const keyhole = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 0.05), dark);
  keyhole.position.y = 0.022;
  lock.add(keyhole);
  // cooling slots on the side
  for (const y of [0.5, 0.62, 0.74]) add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.045, 0.52), matte(0x7d1822)), 1.0, y, -0.1);

  // ---------- clear bin ----------
  const binGeo = new RoundedBoxGeometry(1.9, 1.5, 1.5, 5, 0.12);
  const glassBack = new THREE.MeshPhysicalMaterial({ color: 0xbfd3fb, transparent: true, opacity: 0.3, roughness: 0.1, side: THREE.BackSide, depthWrite: false });
  const glassFront = new THREE.MeshPhysicalMaterial({ color: 0xe6efff, transparent: true, opacity: 0.15, roughness: 0.03, clearcoat: 1, envMapIntensity: 2.4, depthWrite: false });
  add(new THREE.Mesh(binGeo, glassBack), 0, 2.13, 0).renderOrder = 1;
  add(new THREE.Mesh(binGeo, glassFront), 0, 2.13, 0).renderOrder = 3;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.86, 1.46, 1.46)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
  add(edges, 0, 2.13, 0).renderOrder = 4;
  const binFloor = add(new THREE.Mesh(new THREE.PlaneGeometry(1.84, 1.44), matte(0xf3d9dc)), 0, BIN.floor + 0.002, 0);
  binFloor.rotation.x = -Math.PI / 2;
  binFloor.receiveShadow = true;
  // two soft streaks of reflected light on the front pane
  for (const [x, w, o] of [[-0.56, 0.2, 0.26], [-0.28, 0.07, 0.2]]) {
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.86), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, depthWrite: false }));
    streak.geometry.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0.32, 0, 0, 0));
    add(streak, x, 1.94, 0.754).renderOrder = 5;
  }

  // ---------- printed art: display card, stickers, decals ----------
  function art(w, h, paint, scale = 256) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale);
    c.height = Math.round(h * scale);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    mesh.renderOrder = 8;
    mesh.repaint = () => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); paint(g, c.width, c.height); tex.needsUpdate = true; };
    mesh.repaint();
    return mesh;
  }
  const FONT = "'Fredoka','Chiron GoRound TC','PingFang TC',sans-serif";
  const pill = (g, x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
  const fitText = (g, text, maxW, size, weight = 600) => {
    let s = size;
    do { g.font = `${weight} ${s}px ${FONT}`; s -= 2; } while (g.measureText(text).width > maxW && s > 10);
  };
  const miniCapsule = (g, x, y, r, color) => {
    g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.fillStyle = color; g.fill();
    g.beginPath(); g.arc(x, y, r, 0, Math.PI); g.fillStyle = '#FFFDF8'; g.fill();
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.lineWidth = Math.max(2, r * 0.12); g.strokeStyle = 'rgba(31,35,71,.22)'; g.stroke();
    g.beginPath(); g.arc(x - r * 0.35, y - r * 0.45, r * 0.16, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.8)'; g.fill();
  };

  // display card in the top of the bin, where a real machine shows what is inside
  const card = art(1.72, 0.5, (g, w, h) => {
    pill(g, 0, 0, w, h, h * 0.12, '#FFC94A');
    pill(g, h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14, h * 0.08, '#FFF6E0');
    const text = labels.sign || 'SECRET SANTA';
    g.fillStyle = '#B0252F';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, text, w * 0.62, h * 0.46, 700);
    g.fillText(text, w * 0.4, h * 0.5 + 2);
    COLORS.slice(0, 3).forEach((c, i) => miniCapsule(g, w * (0.79 + i * 0.065), h * (i === 1 ? 0.42 : 0.6), h * 0.15, c));
  });
  add(card, 0, 2.55, 0.69);
  add(new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.5, 0.02), matte(0xe9dcc0)), 0, 2.55, 0.675);

  // Santa hat tossed on the corner of the lid
  const hat = new THREE.Group();
  const cone = solid(new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.36, 24), matte(CHERRY, { roughness: 0.75 })));
  cone.position.y = 0.2;
  const brim = solid(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.055, 10, 24), matte(0xffffff, { roughness: 0.95 })));
  brim.rotation.x = Math.PI / 2;
  brim.position.y = 0.04;
  const pom = solid(new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 10), matte(0xffffff, { roughness: 0.95 })));
  pom.position.set(0.02, 0.4, 0);
  hat.add(cone, brim, pom);
  add(hat, 0.7, 3.03, 0.42).rotation.z = -0.3;

  // "one turn each" sticker, slapped on the glass a little crooked like a real one
  const sticker = art(0.38, 0.38, (g, w, h) => {
    g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 3, 0, Math.PI * 2); g.fillStyle = '#62AEEA'; g.fill();
    g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 9, 0, Math.PI * 2); g.lineWidth = 2; g.setLineDash([5, 5]); g.strokeStyle = 'rgba(255,255,255,.7)'; g.stroke(); g.setLineDash([]);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const lines = String(labels.rule || '1 turn\neach').split('\n');
    lines.forEach((line, i) => { fitText(g, line, w * 0.66, h * 0.24, 700); g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * h * 0.24); });
  });
  add(sticker, 0.7, 2.12, 0.756).rotation.z = -0.16;
  // maker's plate in the corner of the front panel
  const plate = art(0.5, 0.09, (g, w, h) => {
    pill(g, 1, 1, w - 2, h - 2, 5, '#D5D9E6');
    g.fillStyle = '#4A4F73';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, 'GACHA SANTA  No.1225', w * 0.88, h * 0.6);
    g.fillText('GACHA SANTA  No.1225', w / 2, h / 2 + 1);
  }, 400);
  add(plate, 0, 0.1, 0.832);

  // soft contact shadow on the floor (parts of the machine also cast real shadows on each other)
  const shadow = art(3.6, 2.9, (g, w, h) => {
    g.translate(w / 2, h / 2);
    g.scale(1, h / w);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    grad.addColorStop(0, 'rgba(31,35,71,.34)');
    grad.addColorStop(0.45, 'rgba(31,35,71,.15)');
    grad.addColorStop(0.85, 'rgba(31,35,71,0)');
    g.fillStyle = grad;
    g.fillRect(-w / 2, -w / 2, w, w);
  }, 64);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 0;
  shadow.position.set(0, -0.05, 0.05);
  scene.add(shadow);

  // ---------- coin unit: slot, lamp, price label, return button ----------
  add(box(0.7, 0.38, 0.05, 0.05, chrome), 0.42, 1.03, FRONT);
  add(box(0.64, 0.32, 0.02, 0.035, matte(0x2b2f52, { roughness: 0.5, metalness: 0.3 })), 0.42, 1.03, FRONT + 0.022);
  const funnel = add(box(0.11, 0.29, 0.035, 0.03, brass), SLOT.x, SLOT.y, FRONT + 0.035); // brass lips that guide the coin
  const slit = add(new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.235, 0.02), new THREE.MeshBasicMaterial({ color: 0x07080f })), SLOT.x, SLOT.y, FRONT + 0.046);
  const slotGlow = art(0.3, 0.46, (g, w, h) => {
    g.lineWidth = w * 0.09; g.strokeStyle = '#FFC94A';
    g.beginPath(); g.roundRect(w * 0.14, h * 0.1, w * 0.72, h * 0.8, w * 0.2); g.stroke();
  }, 128);
  slotGlow.material.opacity = 0;
  add(slotGlow, SLOT.x, SLOT.y, FRONT + 0.06);
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x5b6088, roughness: 0.3, emissive: 0x000000 });
  add(new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 10), ledMat), 0.37, 1.15, FRONT + 0.03);
  add(disc3(0.036, 0.012, chrome, 20), 0.37, 1.15, FRONT + 0.03);
  const tag = art(0.34, 0.15, (g, w, h) => { // this machine is free
    pill(g, 2, 2, w - 4, h - 4, h / 2, '#FFC94A');
    g.fillStyle = '#8A1F2B';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, labels.price || 'FREE', w * 0.78, h * 0.62, 700);
    g.fillText(labels.price || 'FREE', w / 2, h / 2 + 1);
  });
  add(tag, 0.555, 1.1, FRONT + 0.036);
  const arrow = art(0.12, 0.1, (g, w, h) => { // a little arrow pointing at the slot
    g.fillStyle = '#FFC94A';
    g.beginPath(); g.moveTo(w * 0.1, h * 0.5); g.lineTo(w * 0.55, h * 0.1); g.lineTo(w * 0.55, h * 0.36); g.lineTo(w * 0.92, h * 0.36); g.lineTo(w * 0.92, h * 0.64); g.lineTo(w * 0.55, h * 0.64); g.lineTo(w * 0.55, h * 0.9); g.closePath(); g.fill();
  });
  add(arrow, 0.345, 0.98, FRONT + 0.036);
  const returnBtn = add(disc3(0.055, 0.05, chrome, 24), 0.6, 0.95, FRONT + 0.035);
  add(new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.012, 8, 28), matte(0x14162b)), 0.6, 0.95, FRONT + 0.034);

  // ---------- chute with a swinging flap ----------
  add(box(0.72, 0.48, 0.05, 0.08, matte(0x3a1420)), CHUTE.x, CHUTE.y, 0.815);
  add(new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.36), new THREE.MeshBasicMaterial({ color: 0x1c0a11 })), CHUTE.x, CHUTE.y + 0.01, 0.842);
  add(box(0.76, 0.07, 0.16, 0.03, redLo), CHUTE.x, 0.25, 0.88); // tray lip
  const flapHinge = new THREE.Group();
  add(flapHinge, CHUTE.x, 0.72, 0.86);
  const rod = solid(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 12), chrome));
  rod.rotation.z = Math.PI / 2;
  flapHinge.add(rod);
  const flap = box(0.66, 0.42, 0.028, 0.012, new THREE.MeshPhysicalMaterial({ color: 0xffc4ca, transparent: true, opacity: 0.4, roughness: 0.06, clearcoat: 1, envMapIntensity: 2, depthWrite: false }));
  flap.castShadow = false;
  flap.position.set(0, -0.215, 0);
  flap.renderOrder = 7;
  flapHinge.add(flap);
  const pull = box(0.22, 0.05, 0.055, 0.02, plastic(0xffffff));
  pull.position.set(0, -0.37, 0.03);
  flapHinge.add(pull);

  // ---------- the handle ----------
  add(new THREE.Mesh(new THREE.RingGeometry(0.36, 0.45, 48), matte(0x3a1420)), DIAL.x, DIAL.y, FRONT - 0.002);
  add(solid(new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.04, 12, 56), redLo)), DIAL.x, DIAL.y, FRONT);
  const glow = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.022, 10, 56), new THREE.MeshBasicMaterial({ color: BUTTER, transparent: true, opacity: 0 }));
  add(glow, DIAL.x, DIAL.y, FRONT + 0.005);
  const dial = new THREE.Group();
  add(dial, DIAL.x, DIAL.y, FRONT);
  const knurl = solid(new THREE.Mesh(new THREE.CylinderGeometry(0.385, 0.385, 0.07, 40, 1), plastic(0xe6e2d6, { flatShading: true, clearcoat: 0 })));
  knurl.rotation.x = Math.PI / 2;
  knurl.position.z = 0.03;
  const face = disc3(0.36, 0.11, plastic(0xffffff, { roughness: 0.3 }), 48);
  face.position.z = 0.035;
  const decal = art(0.7, 0.7, (g, w) => { // printed arrows: this way round
    g.translate(w / 2, w / 2);
    g.strokeStyle = '#D6363F'; g.fillStyle = '#D6363F'; g.lineWidth = w * 0.045; g.lineCap = 'round';
    for (const a of [0.55, 0.55 + Math.PI]) {
      g.beginPath(); g.arc(0, 0, w * 0.37, a, a + 1.25); g.stroke();
      const e = a + 1.25;
      g.save(); g.translate(Math.cos(e) * w * 0.37, Math.sin(e) * w * 0.37); g.rotate(e + Math.PI / 2);
      g.beginPath(); g.moveTo(w * 0.075, 0); g.lineTo(-w * 0.02, -w * 0.06); g.lineTo(-w * 0.02, w * 0.06); g.closePath(); g.fill(); g.restore();
    }
  });
  decal.position.z = 0.092;
  const grip = box(0.7, 0.18, 0.17, 0.08, plastic(BUTTER, { roughness: 0.28 }));
  grip.position.z = 0.15;
  const cap = disc3(0.05, 0.03, chrome, 20);
  cap.position.z = 0.24;
  dial.add(knurl, face, decal, grip, cap);
  const dialParts = [knurl, face, grip, cap];

  // ---------- capsules ----------
  const topGeo = new THREE.SphereGeometry(1, 30, 15, 0, Math.PI * 2, 0, Math.PI / 2);
  const botGeo = new THREE.SphereGeometry(1, 30, 15, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const bandGeo = new THREE.TorusGeometry(1.0, 0.045, 8, 40);
  const white = plastic(0xfffdf8, { roughness: 0.28, clearcoat: 0.8 });
  const bandMat = plastic(0xf1ece0, { roughness: 0.5, clearcoat: 0 });
  const colorMats = new Map();
  const colorMat = (hex) => { if (!colorMats.has(hex)) colorMats.set(hex, plastic(hex, { roughness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.12 })); return colorMats.get(hex); };
  function capsule(hex, r) {
    const g = new THREE.Group();
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.rotation.x = Math.PI / 2;
    g.add(solid(new THREE.Mesh(topGeo, colorMat(hex))), solid(new THREE.Mesh(botGeo, white)), band);
    g.scale.setScalar(r);
    g.renderOrder = 2;
    return g;
  }

  // ---------- the token ----------
  const coin = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xffcf4d, roughness: 0.3, metalness: 0.7, envMapIntensity: 3 });
  coin.add(disc3(0.1, 0.02, gold, 40));
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2; const rr = i % 2 ? 0.026 : 0.06; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
  const starGeo = new THREE.ExtrudeGeometry(star, { depth: 0.006, bevelEnabled: false });
  for (const side of [1, -1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.01, 8, 40), gold);
    rim.position.z = side * 0.01;
    const s = new THREE.Mesh(starGeo, gold);
    s.position.z = side > 0 ? 0.01 : -0.016;
    coin.add(rim, s);
  }
  coin.visible = false;
  rig.add(coin);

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

  // ---------- drawing on demand ----------
  // mode: 'free' (a toy to fiddle with), 'locked' (waiting for a token), 'open' (token in, handle turns)
  let mode = 'free';
  let turnGoal = BASE_TURN;
  let tiltGoal = 0;
  let dialAngle = 0; // degrees turned so far
  let rattle = 0; // radians of play in a locked handle
  const anims = new Set(); // functions (dt) => keepGoing
  let raf = 0;
  let idle = 0;
  const setDial = () => { dial.rotation.z = (-dialAngle * Math.PI) / 180 - rattle; };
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
      calm = moved < 0.0035 ? calm + 1 : 0;
      if (calm > 45) { running = false; asleepAt.copy(grav); balls.forEach((b) => b.v.set(0, 0, 0)); } else again = true;
    }
    for (const fn of [...anims]) { if (fn(dt) === false) anims.delete(fn); else again = true; }
    const dy = turnGoal - rig.rotation.y;
    const dx = tiltGoal - rig.rotation.x;
    if (Math.abs(dy) > 0.0008 || Math.abs(dx) > 0.0008) { rig.rotation.y += dy * Math.min(1, dt * 7); rig.rotation.x += dx * Math.min(1, dt * 7); again = true; }
    // The waiting lamp and the ready ring pulse slowly; that alone is drawn at a gentle rate to spare the battery.
    let pulse = false;
    if (mode === 'locked' && !reduced) {
      const beat = 0.5 + 0.5 * Math.sin(now / 240);
      slotGlow.material.opacity = 0.35 + 0.6 * beat;
      ledMat.emissiveIntensity = 0.7 + 0.9 * beat;
      pulse = true;
    } else if (mode === 'open' && !reduced) {
      glow.material.opacity = 0.55 + 0.4 * Math.sin(now / 210);
      pulse = true;
    }
    renderer.render(scene, camera);
    if (again) kick();
    else if (pulse && !idle) idle = setTimeout(() => { idle = 0; kick(); }, 70);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  function wake() { calm = 0; if (reduced) return kick(); if (!running) { running = true; lastT = performance.now(); } kick(); }
  // A short eased animation. draw(k) gets 0..1; resolves when done.
  function tween(ms, draw) {
    return new Promise((res) => {
      if (reduced) { draw(1); kick(); return res(); }
      const began = performance.now(); // wall-clock time, so a slow phone drops frames instead of running in slow motion
      anims.add(() => {
        const k = Math.min(1, (performance.now() - began) / ms);
        draw(k);
        if (k >= 1) { res(); return false; }
        return true;
      });
      kick();
    });
  }

  function resize() {
    const w = canvas.clientWidth || 300;
    const h = canvas.clientHeight || 375;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    kick();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // ---------- pointer: turn the handle, fiddle with the small parts, poke capsules ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmp = new THREE.Vector3();
  const handlers = {};
  const emit = (name, arg) => { if (handlers[name]) handlers[name](arg); };
  const toNdc = (ev) => { const r = canvas.getBoundingClientRect(); ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); return r; };
  const onScreen = (obj, rect) => { obj.getWorldPosition(tmp).project(camera); return { x: rect.left + ((tmp.x + 1) / 2) * rect.width, y: rect.top + ((1 - tmp.y) / 2) * rect.height }; };
  const hits = (list) => ray.intersectObjects(list, true).length > 0;
  // Small parts that answer a tap, the way you would fiddle with a real machine while you wait.
  const fidgets = [
    { name: 'slot', parts: [funnel, slit], act() {} },
    { name: 'return', parts: [returnBtn], act() { tween(220, (k) => { returnBtn.position.z = FRONT + 0.035 - Math.sin(k * Math.PI) * 0.028; }); } },
    { name: 'flap', parts: [flap, pull], act() { tween(700, (k) => { flapHinge.rotation.x = -Math.sin(k * Math.PI) * 0.75 * (1 - k * 0.4); }); } },
    { name: 'hat', parts: [cone, brim, pom], act() { tween(900, (k) => { hat.rotation.z = -0.3 + Math.sin(k * Math.PI * 5) * 0.28 * (1 - k); }); } },
    { name: 'lock', parts: [lock], act() { tween(360, (k) => { lock.rotation.y = Math.sin(k * Math.PI) * 0.9; }); } },
  ];
  let drag = null;
  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', (ev) => {
    const rect = toNdc(ev);
    ray.setFromCamera(ndc, camera);
    if (hits(dialParts)) {
      ev.preventDefault();
      try { canvas.setPointerCapture(ev.pointerId); } catch {}
      const c = onScreen(dial, rect);
      drag = { last: Math.atan2(ev.clientY - c.y, ev.clientX - c.x), tick: 0 };
      canvas.style.cursor = 'grabbing';
      emit(mode === 'locked' ? 'locked' : 'grab');
      return;
    }
    for (const f of fidgets) {
      if (hits(f.parts)) { f.act(); emit('fidget', f.name); return; }
    }
    // poke: capsules near the finger jump away from it
    let hit = false;
    for (const b of balls) {
      tmp.copy(b.p).applyMatrix4(rig.matrixWorld).project(camera);
      const d = Math.hypot(tmp.x - ndc.x, (tmp.y - ndc.y) * (rect.height / rect.width));
      if (d < 0.3) { const f = (0.3 - d) * 14; b.v.x += (tmp.x - ndc.x) * f * 3; b.v.y += 2.2 + f; b.v.z += (Math.random() - 0.5) * 2; hit = true; }
    }
    if (hit) { wake(); emit('poke'); }
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (drag) {
      const c = onScreen(dial, canvas.getBoundingClientRect());
      const a = Math.atan2(ev.clientY - c.y, ev.clientX - c.x);
      let d = a - drag.last;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      drag.last = a;
      if (mode === 'locked') { // a locked handle only gives a little, like the real thing
        rattle = THREE.MathUtils.clamp(rattle + d * 0.5, -0.2, 0.2);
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
    toNdc(ev);
    ray.setFromCamera(ndc, camera);
    canvas.style.cursor = hits(dialParts) ? 'grab' : fidgets.some((f) => hits(f.parts)) ? 'pointer' : '';
  });
  const letGo = () => {
    drag = null;
    canvas.style.cursor = '';
    if (rattle) { const from = rattle; tween(260, (k) => { rattle = from * (1 - k) * Math.cos(k * 9); setDial(); }).then(() => { rattle = 0; setDial(); kick(); }); }
  };
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointercancel', letGo);
  if (!reduced && matchMedia('(pointer: fine)').matches) {
    addEventListener('pointermove', (ev) => { lean((ev.clientX / innerWidth) * 2 - 1, (ev.clientY / innerHeight) * 2 - 1); }, { passive: true });
  }

  // ---------- what play.js can ask for ----------
  function spin(deg) { dialAngle += deg; setDial(); kick(); }
  function lean(x, y) { turnGoal = BASE_TURN + THREE.MathUtils.clamp(x, -1, 1) * 0.16; tiltGoal = THREE.MathUtils.clamp(y, -1, 1) * 0.05; kick(); }
  function jostle(power) {
    for (const b of balls) { b.v.x += (Math.random() - 0.5) * 3.4 * power; b.v.y += Math.random() * 3 * power; b.v.z += (Math.random() - 0.5) * 2.4 * power; }
    wake();
  }
  function setCount(count, animate) {
    const n = Math.min(count, MAX_BALLS);
    const dropped = balls.length > n;
    while (balls.length > n) rig.remove(balls.pop().mesh);
    let fresh = 0;
    while (balls.length < n) {
      const i = balls.length;
      const mesh = capsule(COLORS[i % COLORS.length], R);
      mesh.rotation.set((i * 1.7) % 3, (i * 2.3) % 3, (i * 0.9) % 3);
      rig.add(mesh);
      const p = new THREE.Vector3((((i * 53) % 100) / 100 - 0.5) * 1.2, BIN.top - R - 0.05 - ((i * 29) % 30) / 100, (((i * 37) % 100) / 100 - 0.5) * 0.9);
      balls.push({ p, v: new THREE.Vector3(), mesh });
      fresh++;
    }
    if (fresh && (!animate || reduced)) {
      const keep = grav.clone();
      grav.set(0, -G, 0);
      for (let k = 0; k < 600; k++) step(1 / 120);
      // settle with the colored halves mostly showing, each at its own tilt
      balls.forEach((b, i) => { b.v.set(0, 0, 0); b.mesh.rotation.set(((i * 37) % 17) / 17 * 1.5 - 0.35, (i * 2.3) % 6, ((i * 53) % 19) / 19 * 1.6 - 0.8); });
      grav.copy(keep);
    }
    balls.forEach(place);
    if ((fresh && animate) || dropped) wake(); else kick();
  }
  function hop(i) {
    const b = balls[i];
    if (!b) return;
    b.v.y += 3.6;
    b.v.x += (Math.random() - 0.5) * 1.2;
    b.v.z += 0.6;
    wake();
  }
  // Phone gravity in screen terms: x right, y down, z toward the viewer. Units of g.
  function setGravity(x, y, z) {
    grav.set(THREE.MathUtils.clamp(x, -3, 3) * G, -THREE.MathUtils.clamp(y, -3, 3) * G, THREE.MathUtils.clamp(z, -3, 3) * G);
    lean(x * 1.4, 0);
    if (!running && grav.distanceTo(asleepAt) > 0.8) wake();
  }
  function setMode(next) {
    mode = next;
    slotGlow.material.opacity = 0;
    glow.material.opacity = next === 'open' && reduced ? 0.8 : 0;
    ledMat.color.set(next === 'locked' ? 0xff4d5a : next === 'open' ? 0x4be39a : 0x5b6088);
    ledMat.emissive.set(next === 'locked' ? 0xff2d3d : next === 'open' ? 0x1fd67f : 0x000000);
    ledMat.emissiveIntensity = next === 'free' ? 0 : 1.4;
    if (next === 'locked' && reduced) slotGlow.material.opacity = 0.9;
    kick();
  }
  // Where the coin slot and the handle are on the page, so a token dragged over the page knows where to go.
  function points() {
    rig.updateMatrixWorld();
    const rect = canvas.getBoundingClientRect();
    return { slot: { ...onScreen(slit, rect), size: rect.height * 0.047 }, dial: onScreen(dial, rect) };
  }
  const slotPoint = () => points().slot;
  // The token turns edge-on, slips into the slot and unlocks the handle. Resolves once it is in.
  async function insertCoin() {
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
  // A capsule rolls out through the flap and sits in the tray. Resolves when it has landed.
  let prize = null;
  function drop(hex) {
    clearPrize();
    const mine = capsule(hex, 0.21);
    prize = mine;
    prize.renderOrder = 6;
    rig.add(prize);
    return tween(900, (k) => {
      if (prize !== mine) return; // cleared before it landed
      const t = Math.min(1, k / 0.78);
      const ease = 1 - (1 - t) * (1 - t);
      prize.position.set(CHUTE.x, 0.5 + Math.abs(Math.sin(t * Math.PI * 2)) * 0.05 * (1 - t), 0.6 + 0.52 * ease);
      prize.rotation.set(-2.2 + ease * 2.6, 0.3, 0.25);
      flapHinge.rotation.x = k >= 1 ? 0 : -Math.sin(k * Math.PI) * 1.1;
    });
  }
  function clearPrize() { if (prize) { rig.remove(prize); prize = null; kick(); } }
  // The machine turns its own handle two full turns.
  function autoSpin(ms) {
    const from = dialAngle;
    return tween(ms, (k) => {
      const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      dialAngle = from + 720 * ease;
      setDial();
    });
  }
  function setLabels(next) { Object.assign(labels, next); card.repaint(); tag.repaint(); sticker.repaint(); plate.repaint(); kick(); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setLabels({}));

  return { setCount, hop, jostle, spin, autoSpin, drop, clearPrize, setMode, slotPoint, points, insertCoin, setGravity, setLabels, on: (name, fn) => { handlers[name] = fn; }, colors: COLORS, kick };
}
