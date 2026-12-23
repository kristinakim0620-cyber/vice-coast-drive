import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

const SKINS = ['#f2c7a5', '#e6ac88', '#c98c63', '#a86c49', '#805133', '#f6d5bc', '#d79c76', '#94603f'];
const HAIRS = ['#1c1410', '#2c1d15', '#452b1b', '#6f4626', '#a56c38', '#c1934f', '#7f7d80', '#963f27', '#cfa96c'];
const EYES = ['#3a2419', '#2a1c14', '#5b3b24', '#3f6b78', '#4f7c5a', '#2d3d5c'];
const SHIRTS = ['#d9c7b0', '#efe7da', '#b2c7bc', '#d98f7a', '#c96b78', '#d7b26a', '#7f9bb8', '#5c7b8a', '#3c4a5a', '#e6d3a3', '#a87554', '#8f7fa8', '#df8aa0', '#3c8c89', '#f2efe5', '#9e3f48', '#e7b04b', '#f08a6a', '#4f8fa0'];
const OVERSHIRTS = ['#e9e0d2', '#7d9ab0', '#c98470', '#3d5968', '#cdb78a', '#8e7aa6', '#a35a45', '#34403c', '#cfc5b4', '#5f8992'];
const PANTS = ['#2f4560', '#3a566f', '#1f232b', '#365c78', '#4d5b52', '#e9e6de', '#3f6659', '#6f8ba4', '#2e2a34', '#5a4b46', '#8a3f4f', '#446b7a', '#7a5b4f'];
const SHOES = ['#f4f1ea', '#24262e', '#e8dccb', '#3aa7a1', '#d7b26a', '#b56d4c', '#55739e', '#c4b6a2'];
const DRESS = ['#c97483', '#d9ae6a', '#3e9995', '#7f83b0', '#d17958', '#ece4d8', '#e8c06a', '#7e5a6e', '#e38f9f'];
const LIP_TONES = ['#a95755', '#b66a62', '#97494f', '#c07f71', '#8e4448'];
const METALS = ['#d4a64f', '#d4a64f', '#c9cdd4', '#d99b7e'];

export function makeLook(rng, opts = {}) {
  const rr = (a, b) => a + (b - a) * rng();
  const pick = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];
  const beach = Boolean(opts.beach);
  const sunbather = Boolean(opts.sunbather);
  const feminine = rng() < 0.52;
  const skin = pick(SKINS);
  const hair = pick(HAIRS);
  const eye = pick(EYES);
  const shirtless = beach && !feminine && rng() < (sunbather ? 0.32 : 0.2);
  const makeup = feminine ? rr(0.35, 0.95) : rr(0.05, 0.3);
  const lipBase = pick(LIP_TONES);

  const build = {
    height: rr(0.94, 1.04) * (feminine ? 0.975 : 1.0),
    shoulder: feminine ? rr(0.84, 0.96) : rr(0.96, 1.08),
    hip: feminine ? rr(0.99, 1.12) : rr(0.93, 1.03),
    depth: feminine ? rr(0.9, 1.02) : rr(0.94, 1.09),
    limb: feminine ? rr(0.86, 0.98) : rr(0.92, 1.06),
  };

  let hairStyle;
  if (feminine) hairStyle = rng() < 0.2 ? 0 : rng() < 0.38 ? 1 : rng() < 0.85 ? 2 : 3;
  else hairStyle = rng() < 0.78 ? 0 : rng() < 0.55 ? 1 : rng() < 0.8 ? 2 : 3;

  const skirt = feminine && rng() < (beach ? 0.42 : 0.3);
  const dressColor = skirt ? pick(DRESS) : null;
  const shirt = shirtless ? skin : skirt ? dressColor : pick(SHIRTS);
  let sleeves;
  if (shirtless) sleeves = 0;
  else if (skirt) sleeves = rng() < 0.55 ? 0 : 1;
  else if (beach) sleeves = rng() < 0.5 ? 0 : rng() < 0.85 ? 1 : 2;
  else sleeves = rng() < 0.24 ? 0 : rng() < 0.8 ? 1 : 2;

  const overshirtChance = skirt ? 0 : feminine ? (beach ? 0.16 : 0.24) : beach ? 0.34 : 0.46;
  const overshirt = rng() < overshirtChance ? pick(OVERSHIRTS) : null;
  const overshirtSleeves = overshirt ? (beach ? 1 : rng() < 0.5 ? 1 : 2) : 0;
  const necklaces = rng() < (feminine ? (beach ? 0.35 : 0.5) : beach ? 0.14 : 0.22);
  const earrings = rng() < (feminine ? 0.48 : 0.06);
  const metal = pick(METALS);
  const pants = pick(PANTS);
  const pantsCoverage = skirt ? 0 : beach ? (rng() < 0.72 ? 0 : 1) : rng() < 0.48 ? 0 : 1;
  const lipMix = new THREE.Color(skin).lerp(new THREE.Color(lipBase), 0.3 + makeup * 0.62);
  const sunglassChance = beach ? (sunbather ? 0.52 : 0.4) : 0.26;
  const browColor = new THREE.Color(hair).multiplyScalar(0.76);
  const skinIndex = Math.max(0, SKINS.indexOf(skin));

  return {
    feminine,
    faceVariant: skinIndex + (feminine && makeup > 0.42 ? 8 : 0),
    faceSlot: 0,
    shirt,
    overshirt,
    overshirtSleeves,
    necklaces,
    earrings,
    metal,
    pants,
    skin,
    hair,
    eye,
    lip: `#${lipMix.getHexString()}`,
    brow: `#${browColor.getHexString()}`,
    shoes: pick(SHOES),
    sleeves,
    skirtColor: dressColor,
    pantsCoverage,
    hairStyle,
    sunglasses: rng() < sunglassChance,
    brim: sunbather && rng() < 0.22,
    build,
    headScale: rr(0.98, 1.06),
    shirtless,
    lipStrength: makeup,
  };
}

function trs(px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
  return new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(sx, sy, sz));
}

function cleanGeometry(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  }
  g.morphAttributes = {};
  return g;
}

function mergeParts(parts) {
  const list = parts.map(([geo, matrix]) => {
    const g = cleanGeometry(geo);
    if (matrix) g.applyMatrix4(matrix);
    return g;
  });
  const merged = mergeGeometries(list, false);
  merged.computeBoundingSphere();
  return merged;
}

function cleanUV(geo, constUV = null) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  const count = g.attributes.position.count;
  if (constUV || !g.attributes.uv) {
    const uv = new Float32Array(count * 2);
    const u = constUV ? constUV[0] : 0.04;
    const v = constUV ? constUV[1] : 0.04;
    for (let i = 0; i < count; i++) {
      uv[i * 2] = u;
      uv[i * 2 + 1] = v;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  g.morphAttributes = {};
  return g;
}

function mergePartsUV(parts) {
  const list = parts.map(([geo, matrix, constUV]) => {
    const g = cleanUV(geo, constUV);
    if (matrix) g.applyMatrix4(matrix);
    return g;
  });
  const merged = mergeGeometries(list, false);
  merged.computeBoundingSphere();
  return merged;
}

// Closed, smooth vertical loft used for torso, hips and skirt.
function loftClosed(rings, seg = 12) {
  const pos = [];
  const idx = [];
  for (const [t, rx, rz, zo] of rings) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU;
      pos.push(Math.cos(a) * rx, t, Math.sin(a) * rz + zo);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < seg; i++) {
      const i2 = (i + 1) % seg;
      const a = r * seg + i;
      const b = r * seg + i2;
      const c = (r + 1) * seg + i;
      const d = (r + 1) * seg + i2;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Open-front outer shell for an unbuttoned shirt / light jacket.
function loftOpenFront(rings, cols = 13, gap = 0.36) {
  const a0 = Math.PI / 2 + gap;
  const a1 = Math.PI / 2 + TAU - gap;
  const pos = [];
  const idx = [];
  for (const [t, rx, rz, zo] of rings) {
    for (let i = 0; i < cols; i++) {
      const a = a0 + ((a1 - a0) * i) / (cols - 1);
      pos.push(Math.cos(a) * rx, t, Math.sin(a) * rz + zo);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = r * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function makeTorsoGeometry() {
  return loftClosed([
    [0.0, 0.412, 0.468, 0.0],
    [0.14, 0.406, 0.46, 0.0],
    [0.36, 0.405, 0.445, 0.0],
    [0.6, 0.458, 0.5, 0.014],
    [0.8, 0.5, 0.5, 0.006],
    [0.92, 0.485, 0.4, -0.008],
    [0.97, 0.36, 0.3, -0.012],
    [1.0, 0.255, 0.225, -0.014],
  ]);
}

function makeHipGeometry() {
  return loftClosed([
    [0.0, 0.25, 0.31, 0.0],
    [0.3, 0.35, 0.4, 0.0],
    [0.62, 0.36, 0.42, 0.0],
    [0.85, 0.32, 0.39, 0.0],
    [1.0, 0.27, 0.35, 0.0],
  ]);
}

function makeSkirtGeometry() {
  return loftClosed([
    [0.0, 0.68, 0.74, 0.01],
    [0.45, 0.6, 0.64, 0.006],
    [0.8, 0.5, 0.53, 0.0],
    [1.0, 0.36, 0.42, 0.0],
  ]);
}

function makeOvershirtGeometry() {
  return loftOpenFront([
    [0.012, 0.452, 0.512, 0.0],
    [0.14, 0.446, 0.505, 0.0],
    [0.36, 0.44, 0.482, 0.0],
    [0.6, 0.492, 0.535, 0.014],
    [0.8, 0.535, 0.535, 0.006],
    [0.92, 0.515, 0.43, -0.008],
    [0.972, 0.39, 0.32, -0.012],
  ], 13, 0.36);
}

// Sculpted head: one continuous deformed sphere for cranium, brow, eye sockets, nose, cheeks,
// lips and jaw, with separate smooth ears and neck in the same skin material.
function makeHeadGeometry() {
  const g = new THREE.SphereGeometry(1, 18, 12);
  g.rotateY(-Math.PI / 2);
  const pos = g.attributes.position;
  const exp = Math.exp;
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i);
    const sy = pos.getY(i);
    const sz = pos.getZ(i);
    const bot = Math.max(0, -sy);
    const front = Math.max(0, sz);
    const y = sy >= 0 ? sy * 0.114 : sy * 0.124;
    const cheekBand = exp(-Math.pow((sy + 0.05) / 0.24, 2));
    const jawBand = exp(-Math.pow((sy + 0.58) / 0.22, 2));
    const rx = 0.085 * (1 - 0.14 * bot * bot) * (1 + 0.045 * cheekBand + 0.045 * jawBand);
    const rz = 0.098 * (1 - 0.12 * bot * bot);
    let X = sx * rx;
    let Z = sz * rz;
    let Y = y;
    if (front > 0) {
      const eye = exp(-Math.pow((Math.abs(sx) - 0.41) / 0.17, 2) - Math.pow((sy - 0.13) / 0.11, 2));
      Z -= 0.007 * eye * front;
      const brow = exp(-Math.pow((Math.abs(sx) - 0.38) / 0.28, 2) - Math.pow((sy - 0.31) / 0.09, 2));
      Z += 0.006 * brow * front;
      const noseBridge = exp(-Math.pow(sx / 0.095, 2) - Math.pow((sy + 0.1) / 0.17, 2));
      const noseTip = exp(-Math.pow(sx / 0.13, 2) - Math.pow((sy + 0.24) / 0.085, 2));
      const nostril = exp(-Math.pow((Math.abs(sx) - 0.5) / 0.16, 2) - Math.pow((sy + 0.27) / 0.07, 2));
      Z += (0.02 * noseBridge + 0.013 * noseTip + 0.005 * nostril) * front;
      const cheek = exp(-Math.pow((Math.abs(sx) - 0.57) / 0.2, 2) - Math.pow((sy + 0.12) / 0.16, 2));
      Z += 0.006 * cheek * front;
      X += Math.sign(sx) * 0.008 * cheek * Math.abs(sx);
      const mouth = exp(-Math.pow(sx / 0.22, 2) - Math.pow((sy + 0.43) / 0.07, 2));
      Z += 0.005 * mouth * front;
      const chin = exp(-Math.pow(sx / 0.27, 2) - Math.pow((sy + 0.72) / 0.12, 2));
      Z += 0.009 * chin * front;
      Y -= 0.004 * chin;
    } else {
      Z *= 0.96;
    }
    pos.setXYZ(i, X, Y, Z);
  }
  g.computeVertexNormals();
  const earL = new THREE.SphereGeometry(1, 7, 5);
  const earR = new THREE.SphereGeometry(1, 7, 5);
  const neck = new THREE.CylinderGeometry(0.047, 0.055, 0.18, 9, 1, true);
  return mergePartsUV([
    [g, null, null],
    [earL, trs(0.083, 0.0, -0.006, 0, 0.15, 0.05, 0.015, 0.031, 0.021), [0.04, 0.04]],
    [earR, trs(-0.083, 0.0, -0.006, 0, -0.15, -0.05, 0.015, 0.031, 0.021), [0.04, 0.04]],
    [neck, trs(0, -0.205, -0.014, 0.08, 0, 0), [0.04, 0.04]],
  ]);
}

function makeHairGeometries() {
  const S = (w, h) => new THREE.SphereGeometry(1, w, h);
  const cap = new THREE.SphereGeometry(1, 10, 6, 0, TAU, 0, Math.PI * 0.54);
  const front = [S(8, 5), trs(0, 0.076, 0.056, 0.08, 0, 0, 0.079, 0.036, 0.052)];
  const shortParts = [
    [cap, trs(0, 0.03, -0.01, -0.08, 0, 0, 0.098, 0.108, 0.108)],
    front,
    [S(8, 5), trs(0.018, 0.078, 0.018, 0.06, 0, -0.22, 0.082, 0.04, 0.072)],
    [S(8, 5), trs(0, -0.014, -0.054, 0, 0, 0, 0.08, 0.066, 0.05)],
    [S(6, 4), trs(0.08, -0.018, -0.016, 0, 0, 0, 0.016, 0.04, 0.03)],
    [S(6, 4), trs(-0.08, -0.018, -0.016, 0, 0, 0, 0.016, 0.04, 0.03)],
  ];
  const bobParts = [
    [cap, trs(0, 0.032, -0.01, -0.08, 0, 0, 0.101, 0.11, 0.11)],
    front,
    [S(8, 6), trs(0, -0.05, -0.035, 0, 0, 0, 0.096, 0.112, 0.075)],
    [S(7, 5), trs(0.084, -0.046, -0.002, 0, 0, 0.08, 0.028, 0.095, 0.056)],
    [S(7, 5), trs(-0.084, -0.046, -0.002, 0, 0, -0.08, 0.028, 0.095, 0.056)],
    [S(7, 5), trs(0.073, -0.086, 0.027, 0.1, 0, 0.14, 0.02, 0.065, 0.032)],
    [S(7, 5), trs(-0.073, -0.086, 0.027, 0.1, 0, -0.14, 0.02, 0.065, 0.032)],
  ];
  const longParts = [
    [cap, trs(0, 0.032, -0.01, -0.08, 0, 0, 0.101, 0.11, 0.11)],
    front,
    [S(8, 6), trs(0, -0.07, -0.045, 0, 0, 0, 0.094, 0.115, 0.07)],
    [S(8, 6), trs(0, -0.13, -0.17, 0.04, 0, 0, 0.084, 0.15, 0.036)],
    [S(8, 6), trs(0.015, -0.255, -0.172, -0.04, 0, 0.08, 0.07, 0.12, 0.032)],
    [S(7, 5), trs(0.086, -0.055, -0.014, 0, 0, 0.05, 0.026, 0.115, 0.04)],
    [S(7, 5), trs(-0.086, -0.055, -0.014, 0, 0, -0.05, 0.026, 0.115, 0.04)],
    [S(7, 5), trs(0.076, -0.075, 0.028, 0.1, 0, 0.12, 0.019, 0.088, 0.03)],
    [S(7, 5), trs(-0.076, -0.075, 0.028, 0.1, 0, -0.12, 0.019, 0.088, 0.03)],
  ];
  const bunParts = [
    [cap, trs(0, 0.03, -0.008, -0.08, 0, 0, 0.097, 0.106, 0.106)],
    front,
    [S(8, 6), trs(0, 0.086, -0.092, 0, 0, 0, 0.054, 0.052, 0.05)],
    [S(8, 5), trs(0, -0.012, -0.054, 0, 0, 0, 0.08, 0.065, 0.05)],
    [S(6, 4), trs(0.081, -0.018, -0.016, 0, 0, 0, 0.016, 0.04, 0.029)],
    [S(6, 4), trs(-0.081, -0.018, -0.016, 0, 0, 0, 0.016, 0.04, 0.029)],
    [S(7, 5), trs(0.073, -0.078, 0.016, 0.08, 0, 0.18, 0.018, 0.07, 0.028)],
    [S(7, 5), trs(-0.073, -0.078, 0.016, 0.08, 0, -0.18, 0.018, 0.07, 0.028)],
  ];
  return [mergeParts(shortParts), mergeParts(bobParts), mergeParts(longParts), mergeParts(bunParts)];
}

function makeShoeGeometry() {
  return mergeParts([
    [new THREE.BoxGeometry(1, 1, 1), trs(0, -0.34, 0.02, 0, 0, 0, 0.88, 0.26, 1.9)],
    [new THREE.SphereGeometry(1, 8, 6), trs(0, 0.02, -0.06, 0, 0, 0, 0.43, 0.4, 0.8)],
    [new THREE.SphereGeometry(1, 7, 5), trs(0, 0.02, 0.42, 0, 0, 0, 0.4, 0.32, 0.55)],
  ]);
}

function makeNecklaceGeometry() {
  const pts = [
    new THREE.Vector3(-0.064, 1.425, 0.04),
    new THREE.Vector3(-0.06, 1.35, 0.102),
    new THREE.Vector3(-0.03, 1.292, 0.136),
    new THREE.Vector3(0, 1.272, 0.148),
    new THREE.Vector3(0.03, 1.292, 0.136),
    new THREE.Vector3(0.06, 1.35, 0.102),
    new THREE.Vector3(0.064, 1.425, 0.04),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const chain = new THREE.TubeGeometry(curve, 22, 0.0042, 5, false);
  const pendant = new THREE.SphereGeometry(1, 8, 6);
  const cross = new THREE.BoxGeometry(1, 1, 1);
  return mergeParts([
    [chain, null],
    [pendant, trs(0, 1.25, 0.151, 0, 0, 0, 0.012, 0.018, 0.008)],
    [cross, trs(0, 1.256, 0.158, 0, 0, 0, 0.005, 0.026, 0.005)],
    [cross, trs(0, 1.258, 0.159, 0, 0, 0, 0.018, 0.005, 0.005)],
  ]);
}

function makeEarringGeometry() {
  const hoop = new THREE.TorusGeometry(0.019, 0.0038, 5, 11);
  const stud = new THREE.SphereGeometry(1, 6, 4);
  return mergeParts([
    [hoop, trs(0.087, -0.046, -0.006, 0, 0.15, 0)],
    [hoop, trs(-0.087, -0.046, -0.006, 0, -0.15, 0)],
    [stud, trs(0.086, -0.02, -0.004, 0, 0, 0, 0.006, 0.006, 0.006)],
    [stud, trs(-0.086, -0.02, -0.004, 0, 0, 0, 0.006, 0.006, 0.006)],
  ]);
}

const FACE_BROWS = ['#2b1b13', '#332016', '#3b2418', '#241610'];

function makeFaceVariants() {
  const list = [];
  for (let tier = 0; tier < 2; tier++) {
    for (let i = 0; i < SKINS.length; i++) {
      const skin = SKINS[i];
      const skinC = new THREE.Color(skin);
      const lipBase = new THREE.Color(LIP_TONES[(i + tier * 2) % LIP_TONES.length]);
      const lip = skinC.clone().lerp(lipBase, tier ? 0.72 : 0.42);
      list.push({
        skin,
        brow: FACE_BROWS[i % FACE_BROWS.length],
        eye: EYES[(i + tier * 2) % EYES.length],
        lip: `#${lip.getHexString()}`,
        glam: tier === 1,
        liner: tier === 1 ? 1.0 : 0.72,
        blush: tier === 1 ? 0.16 : 0.075,
        lipScale: tier === 1 ? 1.06 : 0.94,
        freckles: i === 1 || i === 5 || (tier === 0 && i === 3),
      });
    }
  }
  return list;
}

function rgbOf(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a, b, t) {
  const A = rgbOf(a);
  const B = rgbOf(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function createFaceTexture(v, index) {
  const W = 1024;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const clamp1 = (x) => Math.max(-1, Math.min(1, x));
  const PY = (sy) => (Math.acos(clamp1(sy)) / Math.PI) * H;
  const PX = (sx, sy) => {
    const z = Math.sqrt(Math.max(0.0001, 1 - sx * sx - sy * sy));
    return (0.5 + Math.atan2(sx, z) / TAU) * W;
  };
  const P = (sx, sy) => [PX(sx, sy), PY(sy)];
  const mirror = (pt, s) => (s > 0 ? pt : [W - pt[0], pt[1]]);
  const rgba = (hex, a) => {
    const [r, g, b] = rgbOf(hex);
    return `rgba(${r},${g},${b},${a})`;
  };
  const soft = (x, y, rx, ry, hex, alpha) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const grd = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    grd.addColorStop(0, rgba(hex, alpha));
    grd.addColorStop(0.55, rgba(hex, alpha * 0.55));
    grd.addColorStop(1, rgba(hex, 0));
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.restore();
  };
  const seeded = (n) => {
    let a = (index + 1) * 7919 + n * 131;
    return () => {
      a = (a * 1664525 + 1013904223) >>> 0;
      return a / 4294967296;
    };
  };

  ctx.fillStyle = v.skin;
  ctx.fillRect(0, 0, W, H);

  // Subtle facial contours and complexion variation.
  soft(PX(0, 0.4), PY(0.4), 125, 46, '#fff0dc', 0.12);
  soft(PX(0, -0.88), PY(-0.88), 150, 34, '#6f3c28', 0.12);
  for (const s of [-1, 1]) {
    soft(mirror(P(0.62, -0.05), s)[0], PY(-0.05), 42, 34, '#ffe8d0', 0.11);
    soft(mirror(P(0.68, -0.24), s)[0], PY(-0.24), 42, 58, '#733c28', 0.1);
    soft(mirror(P(0.56, -0.2), s)[0], PY(-0.2), 58, 44, '#cf5f5c', v.blush);
    soft(mirror(P(0.8, 0.16), s)[0], PY(0.16), 42, 64, '#763f2b', 0.085);
  }

  // Nose shadow, highlight and nostrils.
  for (const s of [-1, 1]) {
    const a = mirror(P(0.11, 0.02), s);
    const b = mirror(P(0.2, -0.2), s);
    const d = mirror(P(0.19, -0.31), s);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.quadraticCurveTo(b[0], b[1], d[0], d[1]);
    ctx.strokeStyle = 'rgba(72,40,27,0.2)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.stroke();
    soft(d[0] - s * 2, PY(-0.328), 16, 7, '#3a1d13', 0.46);
  }
  soft(W / 2, PY(-0.17), 11, 62, '#fff0dd', 0.2);
  soft(W / 2, PY(-0.38), 34, 9, '#4d2a1b', 0.22);
  soft(W / 2, PY(-0.24), 14, 12, '#fff1df', 0.17);

  // Eyebrows: arched, tapering toward the temples.
  for (const s of [-1, 1]) {
    const inner = mirror(P(0.1, 0.305), s);
    const ctrl = mirror(P(0.34, 0.395), s);
    const outer = mirror(P(0.64, 0.315), s);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(inner[0], inner[1]);
    ctx.quadraticCurveTo(ctrl[0], ctrl[1], outer[0], outer[1]);
    ctx.strokeStyle = rgba(v.brow, 0.94);
    ctx.lineWidth = v.glam ? 12.5 : 10.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ctrl[0] - s * 14, ctrl[1] + 1.5);
    ctx.quadraticCurveTo((ctrl[0] + outer[0]) / 2, ctrl[1] + 1, outer[0], outer[1]);
    ctx.strokeStyle = rgba(v.brow, 0.96);
    ctx.lineWidth = v.glam ? 7 : 5.5;
    ctx.stroke();
    ctx.restore();
  }

  // Eyes: almond sclera, coloured iris, pupil, catch-light, liner, lashes and crease.
  for (const s of [-1, 1]) {
    const center = mirror(P(0.41, 0.13), s);
    const ex = center[0];
    const ey = PY(0.13);
    const dir = s;
    const hw = 35;
    const hh = 15.5;
    const innerX = ex - dir * hw;
    const outerX = ex + dir * hw;
    const upper = () => {
      ctx.beginPath();
      ctx.moveTo(innerX, ey + 3);
      ctx.bezierCurveTo(ex - dir * hw * 0.45, ey - hh * 1.22, ex + dir * hw * 0.42, ey - hh * 1.3, outerX, ey - 2);
      ctx.bezierCurveTo(ex + dir * hw * 0.42, ey + hh * 0.98, ex - dir * hw * 0.36, ey + hh * 1.02, innerX, ey + 3);
      ctx.closePath();
    };
    soft(ex, ey, hw * 1.55, hh * 3.0, '#5c2f20', 0.13);
    upper();
    ctx.fillStyle = '#f3ede2';
    ctx.fill();
    ctx.save();
    upper();
    ctx.clip();
    const irisR = 18.5;
    const ix = ex + dir * 1.5;
    const iy = ey - 0.5;
    const gIris = ctx.createRadialGradient(ix, iy, irisR * 0.2, ix, iy, irisR);
    gIris.addColorStop(0, mixHex(v.eye, '#ffffff', 0.32));
    gIris.addColorStop(0.62, v.eye);
    gIris.addColorStop(1, mixHex(v.eye, '#000000', 0.55));
    ctx.fillStyle = gIris;
    ctx.beginPath();
    ctx.arc(ix, iy, irisR, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#110a07';
    ctx.beginPath();
    ctx.arc(ix, iy, irisR * 0.44, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.arc(ix - dir * 4.5, iy - 6, 4.2, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Upper eyeliner with an outer wing.
    ctx.beginPath();
    ctx.moveTo(innerX + dir * 2, ey + 2.5);
    ctx.bezierCurveTo(ex - dir * hw * 0.45, ey - hh * 1.22, ex + dir * hw * 0.42, ey - hh * 1.3, outerX, ey - 2);
    ctx.strokeStyle = 'rgba(24,13,10,0.94)';
    ctx.lineWidth = 5.6 * v.liner;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(outerX - dir * 2, ey - 2);
    ctx.quadraticCurveTo(outerX + dir * 7, ey - 5, outerX + dir * 13, ey - 9 * v.liner);
    ctx.lineWidth = 3.6 * v.liner;
    ctx.stroke();
    // Lower lash line and eyelid crease.
    ctx.beginPath();
    ctx.moveTo(outerX - dir * 2, ey + 1);
    ctx.quadraticCurveTo(ex, ey + hh * 0.96, innerX + dir * 9, ey + 4.5);
    ctx.strokeStyle = 'rgba(40,22,16,0.32)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(innerX - dir * 4, ey - hh * 1.5);
    ctx.quadraticCurveTo(ex, ey - hh * 2.35, outerX + dir * 4, ey - hh * 1.55);
    ctx.strokeStyle = 'rgba(84,46,31,0.34)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    // Lashes at the outer corner.
    for (let k = 0; k < 3; k++) {
      const bx = outerX - dir * (4 + k * 7);
      const by = ey - hh * (1.05 - k * 0.18);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + dir * (3 + k), by - 6, bx + dir * (6 + k * 2), by - 10 - k * 1.5);
      ctx.strokeStyle = 'rgba(24,13,10,0.78)';
      ctx.lineWidth = 2.3;
      ctx.stroke();
    }
  }

  // Lips: defined cupid's bow, darker upper lip, fuller lower lip.
  {
    const cx = W / 2;
    const ly = PY(-0.45);
    const lw = 43 * v.lipScale;
    const topCol = mixHex(v.lip, '#4a1f26', 0.28);
    const lowCol = mixHex(v.lip, '#ffb0a2', 0.14);
    ctx.beginPath();
    ctx.moveTo(cx - lw, ly - 1);
    ctx.bezierCurveTo(cx - lw * 0.64, ly - 15, cx - lw * 0.26, ly - 16, cx, ly - 5);
    ctx.bezierCurveTo(cx + lw * 0.26, ly - 16, cx + lw * 0.64, ly - 15, cx + lw, ly - 1);
    ctx.bezierCurveTo(cx + lw * 0.45, ly + 6, cx - lw * 0.45, ly + 6, cx - lw, ly - 1);
    ctx.closePath();
    ctx.fillStyle = topCol;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - lw * 0.94, ly + 1);
    ctx.bezierCurveTo(cx - lw * 0.52, ly + 25, cx + lw * 0.52, ly + 25, cx + lw * 0.94, ly + 1);
    ctx.bezierCurveTo(cx + lw * 0.44, ly + 6, cx - lw * 0.44, ly + 6, cx - lw * 0.94, ly + 1);
    ctx.closePath();
    ctx.fillStyle = lowCol;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - lw * 0.92, ly);
    ctx.quadraticCurveTo(cx, ly + 6, cx + lw * 0.92, ly);
    ctx.strokeStyle = 'rgba(70,25,32,0.55)';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.stroke();
    soft(cx, ly + 13, lw * 0.36, 6, '#fff4ea', 0.26);
  }

  if (v.freckles) {
    const r = seeded(3);
    ctx.fillStyle = 'rgba(112,66,42,0.18)';
    for (let n = 0; n < 24; n++) {
      const s = n % 2 === 0 ? 1 : -1;
      const sx = (0.14 + r() * 0.42) * s;
      const sy = -0.2 + r() * 0.22;
      const pt = P(sx, sy);
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], 0.8 + r() * 1.2, 0, TAU);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createCharacterKit(parent, capacity) {
  const clothMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.02 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.02 });
  const overshirtMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide });
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0.08 });
  const jewelryMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.24, metalness: 0.9 });
  const glassesMat = new THREE.MeshStandardMaterial({ color: 0x141821, roughness: 0.14, metalness: 0.5 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide });

  const geometries = {
    torso: makeTorsoGeometry(),
    hips: makeHipGeometry(),
    skirt: makeSkirtGeometry(),
    overshirt: makeOvershirtGeometry(),
    head: makeHeadGeometry(),
    hair: makeHairGeometries(),
    shoe: makeShoeGeometry(),
    necklace: makeNecklaceGeometry(),
    earring: makeEarringGeometry(),
    glasses: mergeParts([
      [new THREE.SphereGeometry(1, 6, 4), trs(0.038, 0.016, 0.093, 0, 0, 0, 0.038, 0.021, 0.008)],
      [new THREE.SphereGeometry(1, 6, 4), trs(-0.038, 0.016, 0.093, 0, 0, 0, 0.038, 0.021, 0.008)],
      [new THREE.BoxGeometry(1, 1, 1), trs(0, 0.019, 0.095, 0, 0, 0, 0.02, 0.006, 0.006)],
      [new THREE.BoxGeometry(1, 1, 1), trs(0.08, 0.019, 0.036, 0, 0.35, 0, 0.008, 0.006, 0.12)],
      [new THREE.BoxGeometry(1, 1, 1), trs(-0.08, 0.019, 0.036, 0, -0.35, 0, 0.008, 0.006, 0.12)],
    ]),
    hat: mergeParts([
      [new THREE.CylinderGeometry(0.066, 0.155, 0.017, 14, 1), trs(0, 0.106, 0.0, 0.05, 0, 0)],
      [new THREE.CylinderGeometry(0.058, 0.08, 0.068, 12, 1, true), trs(0, 0.14, 0.0, 0.05, 0, 0)],
    ]),
    limb: new THREE.CylinderGeometry(1, 0.86, 1, 6, 1),
    joint: new THREE.SphereGeometry(1, 6, 5),
    hand: (() => {
      return mergeParts([
        [new THREE.SphereGeometry(1, 7, 5), trs(0, 0, 0, 0, 0, 0, 0.42, 0.5, 0.32)],
        [new THREE.SphereGeometry(1, 5, 4), trs(0.55, -0.1, 0.18, 0.2, 0, 0.35, 0.32, 0.42, 0.32)],
      ]);
    })(),
  };

  const allMeshes = [];
  const makeInstanced = (geo, mat, count) => {
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    allMeshes.push(mesh);
    return mesh;
  };

  const zeroMat = new THREE.Matrix4().compose(new THREE.Vector3(0, -80, 0), new THREE.Quaternion(), new THREE.Vector3(0, 0, 0));
  const torsoMesh = makeInstanced(geometries.torso, clothMat, capacity);
  const hipsMesh = makeInstanced(geometries.hips, clothMat, capacity);
  const skirtMesh = makeInstanced(geometries.skirt, skirtMat, capacity);
  const overshirtMesh = makeInstanced(geometries.overshirt, overshirtMat, capacity);
  const faceVariants = makeFaceVariants();
  const headVariantMeshes = faceVariants.map((variant, vi) => {
    const tex = createFaceTexture(variant, vi);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0.02 });
    const mesh = makeInstanced(geometries.head, mat, capacity);
    mesh.count = 0;
    return mesh;
  });
  const headVariantCounts = new Array(faceVariants.length).fill(0);
  const glassesMesh = makeInstanced(geometries.glasses, glassesMat, capacity);
  const hatMesh = makeInstanced(geometries.hat, hatMat, capacity);
  const earringMesh = makeInstanced(geometries.earring, jewelryMat, capacity);
  const necklaceMesh = makeInstanced(geometries.necklace, jewelryMat, capacity);
  const limbMesh = makeInstanced(geometries.limb, clothMat, capacity * 8);
  const jointMesh = makeInstanced(geometries.joint, clothMat, capacity * 4);
  const handMesh = makeInstanced(geometries.hand, skinMat, capacity * 2);
  const shoeMesh = makeInstanced(geometries.shoe, clothMat, capacity * 2);
  const hairMeshes = geometries.hair.map((g) => makeInstanced(g, hairMat, capacity));

  for (const mesh of allMeshes) {
    for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, zeroMat);
  }

  const looks = new Array(capacity).fill(null);
  const color = new THREE.Color();

  function setColor(mesh, index, hex) {
    mesh.setColorAt(index, color.set(hex));
  }

  function setLook(index, look) {
    looks[index] = look;
    const variant = Math.max(0, Math.min(headVariantMeshes.length - 1, look.faceVariant | 0));
    look.faceVariant = variant;
    look.faceSlot = headVariantCounts[variant]++;
    headVariantMeshes[variant].count = look.faceSlot + 1;
    headVariantMeshes[variant].setMatrixAt(look.faceSlot, zeroMat);
    setColor(torsoMesh, index, look.shirt);
    setColor(hipsMesh, index, look.skirtColor ? look.skin : look.pants);
    if (look.overshirt) setColor(overshirtMesh, index, look.overshirt);
    if (look.skirtColor) setColor(skirtMesh, index, look.skirtColor);
    if (look.necklaces) setColor(necklaceMesh, index, look.metal);
    if (look.earrings) setColor(earringMesh, index, look.metal);
    const overUpper = look.overshirt && look.overshirtSleeves >= 1 ? look.overshirt : null;
    const overLower = look.overshirt && look.overshirtSleeves >= 2 ? look.overshirt : null;
    const upperColor = overUpper || (look.sleeves >= 1 ? look.shirt : look.skin);
    const lowerColor = overLower || (look.sleeves >= 2 ? look.shirt : look.skin);
    setColor(limbMesh, index * 8 + 0, upperColor);
    setColor(limbMesh, index * 8 + 1, upperColor);
    setColor(limbMesh, index * 8 + 2, lowerColor);
    setColor(limbMesh, index * 8 + 3, lowerColor);
    const thighColor = look.skirtColor ? look.skin : look.pants;
    const calfColor = !look.skirtColor && look.pantsCoverage === 1 ? look.pants : look.skin;
    setColor(limbMesh, index * 8 + 4, thighColor);
    setColor(limbMesh, index * 8 + 5, thighColor);
    setColor(limbMesh, index * 8 + 6, calfColor);
    setColor(limbMesh, index * 8 + 7, calfColor);
    setColor(jointMesh, index * 4 + 0, upperColor);
    setColor(jointMesh, index * 4 + 1, upperColor);
    setColor(jointMesh, index * 4 + 2, thighColor);
    setColor(jointMesh, index * 4 + 3, thighColor);
    setColor(handMesh, index * 2, look.skin);
    setColor(handMesh, index * 2 + 1, look.skin);
    setColor(shoeMesh, index * 2, look.shoes);
    setColor(shoeMesh, index * 2 + 1, look.shoes);
    if (look.brim) setColor(hatMesh, index, look.shirt);
    const chosenHair = hairMeshes[look.hairStyle] || hairMeshes[0];
    setColor(chosenHair, index, look.hair);
    for (const mesh of [torsoMesh, hipsMesh, skirtMesh, overshirtMesh, earringMesh, necklaceMesh, limbMesh, jointMesh, handMesh, shoeMesh, hatMesh, ...hairMeshes]) {
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  const tmpEuler = new THREE.Euler();
  const qIdent = new THREE.Quaternion();
  const qHead = new THREE.Quaternion();
  const qTmp = new THREE.Quaternion();
  const qShoe = new THREE.Quaternion();
  const vPos = new THREE.Vector3();
  const vScale = new THREE.Vector3();
  const vTmp = new THREE.Vector3();
  const vBend = new THREE.Vector3();
  const vShL = new THREE.Vector3();
  const vShR = new THREE.Vector3();
  const vElL = new THREE.Vector3();
  const vElR = new THREE.Vector3();
  const vWrL = new THREE.Vector3();
  const vWrR = new THREE.Vector3();
  const vHipL = new THREE.Vector3();
  const vHipR = new THREE.Vector3();
  const vKneeL = new THREE.Vector3();
  const vKneeR = new THREE.Vector3();
  const vAnkL = new THREE.Vector3();
  const vAnkR = new THREE.Vector3();
  const mPart = new THREE.Matrix4();
  const mWorld = new THREE.Matrix4();
  const mHead = new THREE.Matrix4();
  const mHeadWorld = new THREE.Matrix4();
  const ZERO = new THREE.Matrix4().compose(new THREE.Vector3(0, -80, 0), new THREE.Quaternion(), new THREE.Vector3(0, 0, 0));

  function solveIK(start, target, a, b, bendX, bendY, bendZ, outJoint, outEnd) {
    vTmp.subVectors(target, start);
    let d = vTmp.length();
    if (d < 1e-5) {
      vTmp.set(0, -1, 0);
      d = 1e-5;
    }
    vTmp.multiplyScalar(1 / d);
    const maxD = a + b - 0.002;
    const minD = Math.abs(a - b) + 0.002;
    const reach = Math.min(maxD, Math.max(minD, d));
    outEnd.copy(start).addScaledVector(vTmp, Math.min(d, maxD));
    const x = (reach * reach + a * a - b * b) / (2 * reach);
    const h = Math.sqrt(Math.max(0, a * a - x * x));
    vBend.set(bendX, bendY, bendZ);
    vBend.addScaledVector(vTmp, -vBend.dot(vTmp));
    if (vBend.lengthSq() < 1e-6) {
      vBend.set(0, 0, 1).addScaledVector(vTmp, -vTmp.z);
      if (vBend.lengthSq() < 1e-6) vBend.set(1, 0, 0);
    }
    vBend.normalize();
    outJoint.copy(start).addScaledVector(vTmp, x).addScaledVector(vBend, h);
  }

  function setLimb(inst, rootMat, a, b, radius) {
    vTmp.subVectors(b, a);
    const len = vTmp.length() || 0.001;
    vTmp.multiplyScalar(1 / len);
    qTmp.setFromUnitVectors(UP, vTmp);
    vPos.addVectors(a, b).multiplyScalar(0.5);
    mPart.compose(vPos, qTmp, vScale.set(radius, len + radius * 0.2, radius));
    mWorld.multiplyMatrices(rootMat, mPart);
    limbMesh.setMatrixAt(inst, mWorld);
  }

  function setPart(mesh, idx, rootMat, pos, quat, sx, sy, sz) {
    mPart.compose(pos, quat, vScale.set(sx, sy, sz));
    mWorld.multiplyMatrices(rootMat, mPart);
    mesh.setMatrixAt(idx, mWorld);
  }

  function pose(index, rootMat, p) {
    const look = looks[index];
    if (!look) return;
    const b = look.build;
    const sh = b.shoulder;
    const hp = b.hip;
    const dp = b.depth;
    const limb = b.limb;
    const tw = 0.47 * sh;
    const td = 0.285 * dp;
    const hipSx = tw * hp;
    const hipSz = td * (0.95 + 0.05 * dp);

    // Continuous outfit: torso hem sits over the hips; no separate belly band can poke through.
    setPart(torsoMesh, index, rootMat, vPos.set(0, 0.86, 0), qIdent, tw, 0.56, td);
    if (look.skirtColor) {
      skirtMesh.setMatrixAt(index, ZERO);
      setPart(skirtMesh, index, rootMat, vPos.set(0, 0.55, 0), qIdent, hipSx, 0.39, hipSz);
      hipsMesh.setMatrixAt(index, ZERO);
    } else {
      skirtMesh.setMatrixAt(index, ZERO);
      setPart(hipsMesh, index, rootMat, vPos.set(0, 0.74, 0), qIdent, hipSx, 0.18, hipSz);
    }
    if (look.overshirt) setPart(overshirtMesh, index, rootMat, vPos.set(0, 0.86, 0), qIdent, tw, 0.56, td);
    else overshirtMesh.setMatrixAt(index, ZERO);
    if (look.necklaces) necklaceMesh.setMatrixAt(index, rootMat);
    else necklaceMesh.setMatrixAt(index, ZERO);

    // Head, face, hair and accessories all share one head matrix.
    const hs = look.headScale;
    const headYaw = p.headYaw || 0;
    const headPitch = p.headPitch || 0;
    const headRoll = p.headRoll || 0;
    qHead.setFromEuler(tmpEuler.set(headPitch, headYaw, headRoll, 'YXZ'));
    mHead.compose(vPos.set(0, 1.585, 0), qHead, vScale.set(hs, hs, hs));
    mHeadWorld.multiplyMatrices(rootMat, mHead);
    headVariantMeshes[look.faceVariant].setMatrixAt(look.faceSlot, mHeadWorld);
    const hairTarget = hairMeshes[look.hairStyle] || hairMeshes[0];
    for (const hm of hairMeshes) {
      if (hm === hairTarget) hm.setMatrixAt(index, mHeadWorld);
      else hm.setMatrixAt(index, ZERO);
    }
    if (look.sunglasses) glassesMesh.setMatrixAt(index, mHeadWorld);
    else glassesMesh.setMatrixAt(index, ZERO);
    if (look.brim) hatMesh.setMatrixAt(index, mHeadWorld);
    else hatMesh.setMatrixAt(index, ZERO);
    if (look.earrings) earringMesh.setMatrixAt(index, mHeadWorld);
    else earringMesh.setMatrixAt(index, ZERO);

    // Shoulders and two-bone arms.
    const sx = 0.235 * sh - 0.03;
    const sy = 1.375;
    vShL.set(sx, sy, 0);
    vShR.set(-sx, sy, 0);
    solveIK(vShL, p.handL, 0.29, 0.27, 1, -0.22, -0.3, vElL, vWrL);
    solveIK(vShR, p.handR, 0.29, 0.27, -1, -0.22, -0.3, vElR, vWrR);
    setLimb(index * 8 + 0, rootMat, vShL, vElL, 0.047 * limb);
    setLimb(index * 8 + 1, rootMat, vShR, vElR, 0.047 * limb);
    setLimb(index * 8 + 2, rootMat, vElL, vWrL, 0.04 * limb);
    setLimb(index * 8 + 3, rootMat, vElR, vWrR, 0.04 * limb);
    setPart(jointMesh, index * 4 + 0, rootMat, vElL, qIdent, 0.044 * limb, 0.044 * limb, 0.044 * limb);
    setPart(jointMesh, index * 4 + 1, rootMat, vElR, qIdent, 0.044 * limb, 0.044 * limb, 0.044 * limb);
    vTmp.subVectors(vWrL, vElL).normalize();
    vWrL.addScaledVector(vTmp, 0.036);
    setPart(handMesh, index * 2, rootMat, vWrL, qIdent, 0.036, 0.05, 0.032);
    vTmp.subVectors(vWrR, vElR).normalize();
    vWrR.addScaledVector(vTmp, 0.036);
    setPart(handMesh, index * 2 + 1, rootMat, vWrR, qIdent, 0.036, 0.05, 0.032);

    // Hips and two-bone legs.
    const hx = 0.09 * hp;
    vHipL.set(hx, 0.875, 0);
    vHipR.set(-hx, 0.875, 0);
    solveIK(vHipL, p.footL, 0.4, 0.41, 0.18, 0, 1, vKneeL, vAnkL);
    solveIK(vHipR, p.footR, 0.4, 0.41, -0.18, 0, 1, vKneeR, vAnkR);
    setLimb(index * 8 + 4, rootMat, vHipL, vKneeL, 0.07 * limb);
    setLimb(index * 8 + 5, rootMat, vHipR, vKneeR, 0.07 * limb);
    setLimb(index * 8 + 6, rootMat, vKneeL, vAnkL, 0.052 * limb);
    setLimb(index * 8 + 7, rootMat, vKneeR, vAnkR, 0.052 * limb);
    setPart(jointMesh, index * 4 + 2, rootMat, vKneeL, qIdent, 0.058 * limb, 0.058 * limb, 0.058 * limb);
    setPart(jointMesh, index * 4 + 3, rootMat, vKneeR, qIdent, 0.058 * limb, 0.058 * limb, 0.058 * limb);
    qShoe.setFromEuler(tmpEuler.set(0, 0.1, 0, 'YXZ'));
    vPos.set(vAnkL.x, vAnkL.y - 0.045, vAnkL.z + 0.04);
    setPart(shoeMesh, index * 2, rootMat, vPos, qShoe, 0.088, 0.084, 0.15);
    qShoe.setFromEuler(tmpEuler.set(0, -0.1, 0, 'YXZ'));
    vPos.set(vAnkR.x, vAnkR.y - 0.045, vAnkR.z + 0.04);
    setPart(shoeMesh, index * 2 + 1, rootMat, vPos, qShoe, 0.088, 0.084, 0.15);
  }

  function endFrame() {
    for (const mesh of allMeshes) mesh.instanceMatrix.needsUpdate = true;
  }

  return { setLook, pose, endFrame, meshes: allMeshes, capacity };
}
