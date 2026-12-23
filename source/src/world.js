import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ROAD_HALF_WIDTH,
  SIDEWALK_WIDTH,
  BARRIER_OFFSET,
  ROAD_TEXTURE_LENGTH,
} from './track.js';
import * as TX from './textures.js';
import { createEnvironmentMaps, SKY_PALETTES, SUN_DIR, SHADE_SHIFT } from './sky.js';

const HALF = ROAD_HALF_WIDTH;
const WALK = SIDEWALK_WIDTH;
const X_MIN = -334;
const X_MAX = 270;
const Z_MAX = 267;
const BEACH_START = HALF + WALK + 0.35;
const BEACH_END_PAD = 1.3;
const BEACH_MAX = 136;

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_SPHERE = new THREE.SphereGeometry(1, 10, 8);
const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function M(px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz, 'XYZ');
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(px, py, pz), _q, _s.set(sx, sy, sz));
}

function pre(base, local) {
  return base ? new THREE.Matrix4().multiplyMatrices(base, local) : local;
}

function stripGeometry(geom) {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  g.morphAttributes = {};
  return g;
}

class Batch {
  constructor() {
    this.map = new Map();
  }
  add(mat, geom, matrix = null) {
    const g = stripGeometry(geom);
    if (matrix) g.applyMatrix4(matrix);
    if (!this.map.has(mat)) this.map.set(mat, []);
    this.map.get(mat).push(g);
  }
  build(parent, special = {}) {
    const meshes = [];
    for (const [mat, list] of this.map) {
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = mat.userData.castShadow !== undefined ? mat.userData.castShadow : !mat.transparent;
      mesh.receiveShadow = mat.userData.receiveShadow !== undefined ? mat.userData.receiveShadow : !mat.transparent;
      if (mat.userData.renderOrder !== undefined) mesh.renderOrder = mat.userData.renderOrder;
      if (mat === special.sortTop) mesh.renderOrder = 1;
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.map.clear();
    return meshes;
  }
}

function makeFrame(track, s, side, absOffset, y = 0) {
  const p = track.sampleAt(s);
  const x = p.x + p.lx * side * absOffset;
  const z = p.z + p.lz * side * absOffset;
  const rotY = p.heading - side * Math.PI * 0.5;
  const local = M(x, y, z, 0, rotY, 0);
  return { x, z, heading: p.heading, rotY, matrix: local, lx: p.lx, lz: p.lz, tx: p.tx, tz: p.tz };
}

function makeBeachRibbons(track) {
  const n = track.count;
  const shoreDistAt = (i) => {
    const lx = track.tz[i];
    const lz = -track.tx[i];
    let d = Infinity;
    if (lx > 0.0001) d = Math.min(d, (X_MAX - track.x[i]) / lx);
    if (lx < -0.0001) d = Math.min(d, (X_MIN - track.x[i]) / lx);
    if (lz > 0.0001) d = Math.min(d, (Z_MAX - track.z[i]) / lz);
    return d;
  };

  const shore = new Float32Array(n);
  const rawWidth = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const d = shoreDistAt(i);
    shore[i] = d;
    const valid = d < BEACH_MAX && d > 18;
    rawWidth[i] = valid ? Math.max(0, d - BEACH_END_PAD - BEACH_START) : 0;
  }

  const active = new Uint8Array(n);
  for (let i = 0; i < n; i++) active[i] = rawWidth[i] > 2.2 ? 1 : 0;
  for (let pass = 0; pass < 3; pass++) {
    const copy = active.slice();
    for (let i = 0; i < n; i++) {
      const a = copy[(i - 1 + n) % n] + copy[i] + copy[(i + 1) % n];
      if (a < 2) active[i] = 0;
    }
  }
  const runs = [];
  let current = null;
  for (let k = 0; k <= n; k++) {
    const i = k % n;
    const on = k < n && active[i];
    if (on) {
      if (!current) current = { start: i, indices: [] };
      current.indices.push(i);
    } else if (current) {
      runs.push(current);
      current = null;
    }
  }

  const FOAM_SPECS = [
    { inner: 1.5, outer: -0.25, y: -0.468, phase: 0.0, alpha: 0.95 },
    { inner: 4.9, outer: 3.5, y: -0.484, phase: 1.9, alpha: 0.64 },
    { inner: 8.6, outer: 7.1, y: -0.5, phase: 3.6, alpha: 0.46 },
  ];
  const beachPositions = [];
  const beachUV = [];
  const beachIndices = [];
  const foamPos = FOAM_SPECS.map(() => []);
  const foamUv = FOAM_SPECS.map(() => []);
  const foamIdx = FOAM_SPECS.map(() => []);
  const wetPositions = [];
  const wetUV = [];
  const wetIndices = [];
  const outerOffset = new Float32Array(n);

  for (const run of runs) {
    const len = run.indices.length;
    if (len < 8) continue;
    const cols = 7;
    const base = beachPositions.length / 3;
    for (let k = 0; k < len; k++) {
      const i = run.indices[k];
      const edge = Math.min(1, k / 16, (len - 1 - k) / 16);
      const taper = edge * edge * (3 - 2 * edge);
      const w = rawWidth[i] * taper;
      outerOffset[i] = w > 0.5 ? BEACH_START + w : 0;
      for (let c = 0; c < cols; c++) {
        const t = c / (cols - 1);
        const off = BEACH_START + w * t;
        const y = 0.065 - 0.6 * Math.pow(t, 1.22) + Math.sin(k * 0.19 + c * 1.3) * 0.035 * t;
        beachPositions.push(track.x[i] + track.tz[i] * off, y, track.z[i] - track.tx[i] * off);
        beachUV.push(off / 13, (i * track.step) / 13);
      }
      if (k < len - 1) {
        for (let c = 0; c < cols - 1; c++) {
          const a = base + k * cols + c;
          const b = a + 1;
          const d = a + cols;
          const e = d + 1;
          beachIndices.push(a, d, b, b, d, e);
        }
      }

      // darker wet sand near the waterline
      const wetBase = wetPositions.length / 3;
      for (let c = 0; c < 3; c++) {
        const t = 0.8 + c * 0.1;
        const off = BEACH_START + w * t;
        const y = 0.065 - 0.6 * Math.pow(t, 1.22) + Math.sin(k * 0.19 + c * 1.3) * 0.035 * t + 0.012;
        wetPositions.push(track.x[i] + track.tz[i] * off, y, track.z[i] - track.tx[i] * off);
        wetUV.push(off / 9, (i * track.step) / 9);
      }
      if (k < len - 1) {
        for (let c = 0; c < 2; c++) {
          const a = wetBase + c;
          const b = a + 1;
          const d = a + 3;
          const e = d + 1;
          wetIndices.push(a, d, b, b, d, e);
        }
      }

      for (let f = 0; f < FOAM_SPECS.length; f++) {
        const fs = FOAM_SPECS[f];
        const fa = Math.max(0.15, w - fs.inner);
        const fb = Math.max(fa + 0.65, w - fs.outer);
        const offA = BEACH_START + fa;
        const offB = BEACH_START + fb;
        const yFoam = fs.y + 0.008 * Math.sin(k * 0.45 + f * 1.1);
        const pos = foamPos[f];
        const uv = foamUv[f];
        const idx = foamIdx[f];
        const baseIndex = pos.length / 3;
        const uvV = (i * track.step) / 9 + f * 0.37;
        pos.push(
          track.x[i] + track.tz[i] * offA, yFoam, track.z[i] - track.tx[i] * offA,
          track.x[i] + track.tz[i] * offB, yFoam, track.z[i] - track.tx[i] * offB
        );
        uv.push(0, uvV, 1, uvV);
        if (k < len - 1) {
          idx.push(baseIndex, baseIndex + 1, baseIndex + 2, baseIndex + 1, baseIndex + 3, baseIndex + 2);
        }
      }
    }
  }

  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(beachPositions, 3));
  bg.setAttribute('uv', new THREE.Float32BufferAttribute(beachUV, 2));
  bg.setIndex(beachIndices);
  bg.computeVertexNormals();

  const foamGeometries = FOAM_SPECS.map((fs, f) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(foamPos[f], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(foamUv[f], 2));
    g.setIndex(foamIdx[f]);
    g.computeVertexNormals();
    return g;
  });

  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wetPositions, 3));
  wg.setAttribute('uv', new THREE.Float32BufferAttribute(wetUV, 2));
  wg.setIndex(wetIndices);
  wg.computeVertexNormals();
  return { beachGeometry: bg, foamGeometries, foamSpecs: FOAM_SPECS, wetGeometry: wg, outerOffset };
}

export function createWorld(scene, renderer, track, sky, options = {}) {
  const L = track.length;
  const withBarriers = options.barriers !== false;
  const withRaceProps = options.raceProps !== false;
  const obstacles = [];
  const root = new THREE.Group();
  root.name = 'world';
  scene.add(root);

  const batch = new Batch();
  const rng = TX.mulberry32(1986);
  const rr = (a, b) => a + (b - a) * rng();
  const pick = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];

  // ---------------------------------------------------------------- textures
  const glowTex = TX.createGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.38)');
  const asphaltTex = TX.createAsphaltTexture();
  const concreteTex = TX.createConcreteTexture();
  const sandTex = TX.createSandTexture();
  const foamTex = TX.createFoamTexture();
  const checkerTex = TX.createCheckerTexture(14, 3);
  const muralTex = [0, 1, 2].map((v) => TX.createMuralTexture(v));
  const frondTex = [0, 1, 2].map((v) => TX.createPalmFrondTexture(v));

  // ---------------------------------------------------------------- materials
  const C = (hex, rough = 0.85, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, ...extra });
  const basic = (hex, extra = {}) => new THREE.MeshBasicMaterial({ color: hex, ...extra });
  const dynamicEmissive = [];
  const dynamicBasic = [];

  const MAT = {
    asphalt: new THREE.MeshStandardMaterial({
      map: asphaltTex,
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.06,
      emissive: 0x2a2a36,
      emissiveIntensity: 0.2,
      emissiveMap: asphaltTex,
      userData: { castShadow: false, receiveShadow: true },
    }),
    sidewalk: new THREE.MeshStandardMaterial({
      map: concreteTex,
      color: 0xf0e8de,
      roughness: 0.94,
      userData: { castShadow: false, receiveShadow: true },
    }),
    curb: C(0xd9d1c6, 0.92),
    ground: C(0x474842, 0.98),
    lawn: C(0x506b45, 0.97),
    sand: new THREE.MeshStandardMaterial({
      map: sandTex,
      color: 0xfff1de,
      roughness: 0.98,
      userData: { castShadow: false, receiveShadow: true },
    }),
    sandWet: new THREE.MeshStandardMaterial({
      map: sandTex,
      color: 0xb08c72,
      roughness: 0.58,
      metalness: 0.06,
      userData: { castShadow: false, receiveShadow: true },
    }),
    foam: new THREE.MeshBasicMaterial({
      map: foamTex,
      color: 0xfff4e8,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
    rail: C(0x9aa4b2, 0.35, 0.82),
    railDark: C(0x232739, 0.45, 0.72),
    railLight: C(0xe2dfd8, 0.4, 0.55),
    wallCream: C(0xf1e1c8, 0.9),
    wallCoral: C(0xe88a78, 0.86),
    wallCoralCap: C(0xf6b29c, 0.82),
    hedge: C(0x294d3a, 0.96),
    hedgeLight: C(0x3b6947, 0.96),
    wood: C(0x5f4c3e, 0.95),
    bark: C(0x7a6551, 0.98),
    coconut: C(0x5d4634, 0.95),
    dark: C(0x161827, 0.6, 0.15),
    metal: C(0xbfc5cf, 0.3, 0.9),
    chrome: C(0xe7ebf0, 0.16, 0.96),
    white: C(0xf5eee2, 0.8),
    redAccent: C(0xd53a55, 0.66),
    pinkAccent: C(0xf27aa8, 0.7),
    yellowAccent: C(0xf3c960, 0.72),
    tealAccent: C(0x3ab6b1, 0.7),
    navy: C(0x1c2442, 0.72),
    frameDark: C(0x191d32, 0.55, 0.35),
    glass: C(0x153047, 0.15, 0.62, { emissive: 0x0a1d31, emissiveIntensity: 0.3 }),
    shopGlass: C(0x1d4350, 0.16, 0.55, { emissive: 0x0b2230, emissiveIntensity: 0.35 }),
    pool: C(0x18a8b8, 0.12, 0.15, { emissive: 0x12b8cd, emissiveIntensity: 0.9 }),
    poolDeck: C(0xe9dcc6, 0.92),
    windowLitWarm: basic(0xffd188, { toneMapped: false }),
    windowLitCool: basic(0xa8e4ff, { toneMapped: false }),
    windowLitRose: basic(0xff9fc4, { toneMapped: false }),
    lampGlobe: basic(0xffe7c2, { toneMapped: false }),
    neonPink: C(0xff6db8, 0.4, 0.1, { emissive: 0xff2f98, emissiveIntensity: 1.5 }),
    neonCyan: C(0x6ff3ea, 0.4, 0.1, { emissive: 0x22e5dc, emissiveIntensity: 1.5 }),
    neonAmber: C(0xffc66c, 0.4, 0.1, { emissive: 0xff9b30, emissiveIntensity: 1.5 }),
    neonViolet: C(0xb688ff, 0.4, 0.1, { emissive: 0x7d45ff, emissiveIntensity: 1.5 }),
    poolGlow: basic(0x67f7ff, { toneMapped: false }),
    lighthouseCoral: C(0xe66f6f, 0.82),
    lighthouseWhite: C(0xf3eadb, 0.82),
    lighthouseDark: C(0x262c44, 0.6, 0.2),
    windowDark: C(0x1a2c44, 0.2, 0.45, { emissive: 0x081a2c, emissiveIntensity: 0.25 }),
    lampPool: null,
    frondMats: [],
  };

  for (const m of [MAT.neonPink, MAT.neonCyan, MAT.neonAmber, MAT.neonViolet]) {
    dynamicEmissive.push({ mat: m, dusk: 1.25, night: 2.9 });
  }
  dynamicEmissive.push({ mat: MAT.pool, dusk: 0.75, night: 1.9 });
  dynamicEmissive.push({ mat: MAT.asphalt, dusk: 0.2, night: 0.44 });

  {
    const b = new THREE.Color();
    const reg = (mat, duskScale, nightHex) => {
      const base = mat.color.clone();
      dynamicBasic.push({
        mat,
        duskColor: base.clone().multiplyScalar(duskScale),
        nightColor: new THREE.Color(nightHex),
      });
      void b;
    };
    reg(MAT.windowLitWarm, 0.8, 0xffd188);
    reg(MAT.windowLitCool, 0.72, 0xa8e4ff);
    reg(MAT.windowLitRose, 0.74, 0xff9fc4);
    reg(MAT.lampGlobe, 1.0, 0xfff0d2);
    dynamicBasic[dynamicBasic.length - 1].duskColor.setRGB(0.56, 0.42, 0.25);
    reg(MAT.poolGlow, 1.0, 0x67f7ff);
    dynamicBasic[dynamicBasic.length - 1].duskColor.setRGB(0.42, 0.92, 0.96);
  }

  const WALL = {
    coral: C(0xe98b76, 0.88),
    salmon: C(0xf2a38a, 0.88),
    rose: C(0xd97e9c, 0.88),
    cream: C(0xf2e2c2, 0.9),
    butter: C(0xf0cc7c, 0.88),
    mint: C(0x8fd0c0, 0.86),
    teal: C(0x439fa3, 0.82),
    turquoise: C(0x67bdc0, 0.82),
    blue: C(0x7fafd8, 0.86),
    lavender: C(0xb59ad8, 0.88),
    peach: C(0xf1ad7c, 0.88),
    brick: C(0xb75f53, 0.9),
    white: C(0xf4eee5, 0.84),
    pinkLight: C(0xf3b6c2, 0.86),
    deepTeal: C(0x2e7680, 0.84),
  };
  const WALL_KEYS = ['coral', 'salmon', 'rose', 'cream', 'butter', 'mint', 'teal', 'turquoise', 'blue', 'lavender', 'peach', 'white', 'pinkLight'];
  const TRIM = {
    white: C(0xf7f1e7, 0.76),
    cream: C(0xf2e2c4, 0.82),
    coral: C(0xf08d7d, 0.82),
    navy: C(0x1d2745, 0.7),
    teal: C(0x3d8f96, 0.78),
    pink: C(0xf37fa8, 0.8),
    gold: C(0xeac272, 0.72),
  };

  for (const m of [MAT.windowLitWarm, MAT.windowLitCool, MAT.windowLitRose, MAT.lampGlobe, MAT.poolGlow]) {
    m.userData.castShadow = false;
    m.userData.receiveShadow = false;
  }
  MAT.foam.userData.castShadow = false;
  MAT.foam.userData.receiveShadow = false;
  MAT.glass.userData.castShadow = false;
  MAT.shopGlass.userData.castShadow = false;
  MAT.windowDark.userData.castShadow = false;
  for (const k of ['neonPink', 'neonCyan', 'neonAmber', 'neonViolet', 'poolGlow']) {
    MAT[k].userData.castShadow = false;
  }

  // ---------------------------------------------------------------- batch helpers
  function addBox(mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, base = null) {
    batch.add(mat, UNIT_BOX, pre(base, M(x, y, z, rx, ry, rz, w, h, d)));
  }
  function addCyl(mat, rTop, rBot, h, x, y, z, rx = 0, ry = 0, rz = 0, base = null, seg = 10, open = false) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open);
    batch.add(mat, g, pre(base, M(x, y, z, rx, ry, rz)));
  }
  function addSphere(mat, r, x, y, z, base = null, sx = 1, sy = 1, sz = 1, seg = 10) {
    const g = seg === 10 ? UNIT_SPHERE : new THREE.SphereGeometry(1, seg, Math.max(5, Math.floor(seg * 0.65)));
    batch.add(mat, g, pre(base, M(x, y, z, 0, 0, 0, r * sx, r * sy, r * sz)));
  }
  function addCone(mat, r, h, x, y, z, rx = 0, ry = 0, rz = 0, base = null, seg = 12) {
    const g = new THREE.ConeGeometry(r, h, seg, 1, false);
    batch.add(mat, g, pre(base, M(x, y, z, rx, ry, rz)));
  }
  function addCylinderBetween(mat, a, b, rA, rB, radial = 7) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 1e-4) return;
    const g = new THREE.CylinderGeometry(rB, rA, len, radial, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(Y_AXIS, dir.clone().normalize());
    const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    batch.add(mat, g, m);
  }

  // ---------------------------------------------------------------- lighting
  const hemi = new THREE.HemisphereLight(SKY_PALETTES.dusk.hemiSky, SKY_PALETTES.dusk.hemiGround, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(SKY_PALETTES.dusk.sunColor, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -58;
  sun.shadow.camera.right = 58;
  sun.shadow.camera.top = 58;
  sun.shadow.camera.bottom = -58;
  sun.shadow.camera.near = 8;
  sun.shadow.camera.far = 250;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.055;
  scene.add(sun);
  scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0x7f8fe0, 0.28);
  fill.position.set(80, 55, 40);
  scene.add(fill);
  scene.fog = new THREE.FogExp2(SKY_PALETTES.dusk.fog, SKY_PALETTES.dusk.fogDensity);

  // ---------------------------------------------------------------- land plate
  {
    const shape = new THREE.Shape();
    shape.moveTo(X_MIN - 300, -(Z_MAX + 900));
    shape.lineTo(X_MAX + 700, -(Z_MAX + 900));
    shape.lineTo(X_MAX + 700, -Z_MAX);
    shape.lineTo(X_MIN - 300, -Z_MAX);
    shape.closePath();
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    const land = new THREE.Mesh(g, MAT.ground);
    land.position.y = -0.06;
    land.receiveShadow = true;
    root.add(land);
  }

  // ---------------------------------------------------------------- road + sidewalks + curbs
  function ribbonGeometry(offsetLo, offsetHi, y, vLen, startT = 0, endT = 1, uMul = 1) {
    const i0 = Math.floor(startT * track.count);
    const i1 = Math.ceil(endT * track.count);
    const steps = i1 - i0;
    const pos = [];
    const uv = [];
    const idx = [];
    for (let k = 0; k <= steps; k++) {
      const i = ((i0 + k) % track.count + track.count) % track.count;
      const s = (i0 + k) * track.step;
      const lx = track.tz[i];
      const lz = -track.tx[i];
      pos.push(track.x[i] + lx * offsetLo, y, track.z[i] + lz * offsetLo);
      pos.push(track.x[i] + lx * offsetHi, y, track.z[i] + lz * offsetHi);
      uv.push(0, s / vLen, uMul, s / vLen);
      if (k < steps) {
        const a = k * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function addRibbonMesh(offsetLo, offsetHi, y, vLen, mat, startT, endT, uMul, parent = root) {
    const mesh = new THREE.Mesh(ribbonGeometry(offsetLo, offsetHi, y, vLen, startT, endT, uMul), mat);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  {
    const road = new THREE.Mesh(ribbonGeometry(HALF, -HALF, 0.02, ROAD_TEXTURE_LENGTH), MAT.asphalt);
    road.receiveShadow = true;
    root.add(road);

    const walkL = new THREE.Mesh(ribbonGeometry(HALF + WALK, HALF, 0.125, 3.6, 0, 1, 1.2), MAT.sidewalk);
    const walkR = new THREE.Mesh(ribbonGeometry(-HALF, -(HALF + WALK), 0.125, 3.6, 0, 1, 1.2), MAT.sidewalk);
    walkL.receiveShadow = walkR.receiveShadow = true;
    root.add(walkL, walkR);

    const curbL = new THREE.Mesh(ribbonGeometry(HALF + 0.36, HALF, 0.152, 1), MAT.curb);
    const curbR = new THREE.Mesh(ribbonGeometry(-HALF, -(HALF + 0.36), 0.152, 1), MAT.curb);
    curbL.receiveShadow = curbR.receiveShadow = true;
    root.add(curbL, curbR);

    const faceMat = new THREE.MeshStandardMaterial({ color: 0xa9a196, roughness: 0.9, side: THREE.DoubleSide });
    const verticalCurb = (offset) => {
      const pos = [];
      const idx = [];
      for (let k = 0; k <= track.count; k++) {
        const i = k % track.count;
        const lx = track.tz[i];
        const lz = -track.tx[i];
        const x = track.x[i] + lx * offset;
        const z = track.z[i] + lz * offset;
        pos.push(x, 0.021, z, x, 0.152, z);
        if (k < track.count) {
          const a = k * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return new THREE.Mesh(g, faceMat);
    };
    const fL = verticalCurb(HALF);
    const fR = verticalCurb(-HALF);
    fL.receiveShadow = fR.receiveShadow = true;
    root.add(fL, fR);

    addRibbonMesh(-(HALF + WALK), -(HALF + WALK + 62), 0.015, 8, MAT.ground, 0, 1, 4);
    addRibbonMesh(-(HALF + WALK), -(HALF + WALK + 26), 0.028, 6, MAT.lawn, 0.605, 0.992, 3);
    addRibbonMesh(HALF + WALK, HALF + WALK + 9, 0.008, 6, MAT.ground, 0, 1, 2);
  }

  // ---------------------------------------------------------------- beach + foam
  const beachData = makeBeachRibbons(track);
  const foamLayers = [];
  {
    const beach = new THREE.Mesh(beachData.beachGeometry, MAT.sand);
    beach.receiveShadow = true;
    root.add(beach);
    const wet = new THREE.Mesh(beachData.wetGeometry, MAT.sandWet);
    wet.receiveShadow = true;
    root.add(wet);
    beachData.foamGeometries.forEach((geometry, i) => {
      const spec = beachData.foamSpecs[i];
      const mat = i === 0 ? MAT.foam : MAT.foam.clone();
      mat.opacity = spec.alpha * 0.62;
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.renderOrder = 1;
      root.add(mesh);
      foamLayers.push({ mesh, mat, spec });
    });
  }

  // ---------------------------------------------------------------- barriers and guardrails
  const zoneRanges = [
    { zone: 0, i0: 0, i1: Math.round(0.3 * track.count) },
    { zone: 1, i0: Math.round(0.3 * track.count), i1: Math.round(0.6 * track.count) },
    { zone: 2, i0: Math.round(0.6 * track.count), i1: track.count },
  ];

  function addTubeAlong(mat, offset, y, radius, i0, i1, every = 3, radial = 5) {
    const pts = [];
    for (let k = i0; k <= i1; k += every) {
      const i = k % track.count;
      pts.push(new THREE.Vector3(track.x[i] + track.tz[i] * offset, y, track.z[i] - track.tx[i] * offset));
    }
    if (pts.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    const segs = Math.max(8, Math.floor(pts.length * 1.4));
    const g = new THREE.TubeGeometry(curve, segs, radius, radial, false);
    batch.add(mat, g);
  }

  function addBarrierBoxes(mat, offset, y, h, depth, i0, i1, step, skipEvery = 0) {
    for (let k = i0; k < i1; k += step) {
      const i = k % track.count;
      if (skipEvery && Math.floor((k - i0) / step) % skipEvery === 0) continue;
      const k2 = Math.min(i1, k + step);
      const iB = k2 % track.count;
      const ax = track.x[i] + track.tz[i] * offset;
      const az = track.z[i] - track.tx[i] * offset;
      const bx = track.x[iB] + track.tz[iB] * offset;
      const bz = track.z[iB] - track.tx[iB] * offset;
      const mx = (ax + bx) * 0.5;
      const mz = (az + bz) * 0.5;
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      const ry = Math.atan2(dx, dz);
      addBox(mat, depth, h, len + 0.12, mx, y, mz, 0, ry, 0);
    }
  }

  const wallLampPositions = [];
  if (withBarriers) {
    // Zone A: cream seaside wall with coral cap (left) + clipped hedge (right)
    addBarrierBoxes(MAT.wallCream, BARRIER_OFFSET, 0.34, 0.66, 0.36, zoneRanges[0].i0, zoneRanges[0].i1, 2);
    addBarrierBoxes(MAT.wallCoralCap, BARRIER_OFFSET, 0.71, 0.1, 0.52, zoneRanges[0].i0, zoneRanges[0].i1, 2);
    addBarrierBoxes(MAT.hedge, -(BARRIER_OFFSET + 0.42), 0.42, 0.82, 0.72, zoneRanges[0].i0, zoneRanges[0].i1, 2);
    addBarrierBoxes(MAT.hedgeLight, -(BARRIER_OFFSET + 0.42), 0.8, 0.16, 0.6, zoneRanges[0].i0 + 1, zoneRanges[0].i1, 4);
    for (let k = 26; k < zoneRanges[0].i1; k += 26) {
      const i = k % track.count;
      const px = track.x[i] + track.tz[i] * BARRIER_OFFSET;
      const pz = track.z[i] - track.tx[i] * BARRIER_OFFSET;
      addBox(MAT.wallCream, 0.72, 1.1, 0.72, px, 0.55, pz, 0, track.heading[i], 0);
      addBox(MAT.wallCoralCap, 0.9, 0.14, 0.9, px, 1.16, pz, 0, track.heading[i], 0);
      addSphere(MAT.lampGlobe, 0.17, px, 1.38, pz);
      wallLampPositions.push(new THREE.Vector3(px, 1.38, pz));
    }

    // Zone B: dark metal railing with neon strips
    for (let k = zoneRanges[1].i0; k < zoneRanges[1].i1; k += 2) {
      const i = k % track.count;
      const ry = track.heading[i];
      const len = track.step * 2 + 0.08;
      for (const side of [1, -1]) {
        const off = side * BARRIER_OFFSET;
        const px = track.x[i] + track.tz[i] * off;
        const pz = track.z[i] - track.tx[i] * off;
        addBox(side > 0 ? MAT.neonPink : MAT.neonCyan, 0.055, 0.045, len, px, 1.01, pz, 0, ry, 0);
      }
    }
    for (const side of [1, -1]) {
      const off = side * BARRIER_OFFSET;
      addTubeAlong(MAT.railDark, off, 0.99, 0.055, zoneRanges[1].i0, zoneRanges[1].i1, 3, 6);
      addTubeAlong(MAT.railDark, off, 0.52, 0.036, zoneRanges[1].i0, zoneRanges[1].i1, 3, 5);
      for (let k = zoneRanges[1].i0; k <= zoneRanges[1].i1; k += 4) {
        const i = k % track.count;
        const px = track.x[i] + track.tz[i] * off;
        const pz = track.z[i] - track.tx[i] * off;
        addBox(MAT.railDark, 0.11, 1.04, 0.11, px, 0.52, pz, 0, track.heading[i], 0);
      }
    }

    // Zone C: galvanized steel guardrail (left) + concrete low barrier with rail (right)
    addTubeAlong(MAT.rail, BARRIER_OFFSET, 0.82, 0.065, zoneRanges[2].i0, zoneRanges[2].i1, 3, 6);
    addTubeAlong(MAT.rail, BARRIER_OFFSET, 0.62, 0.05, zoneRanges[2].i0, zoneRanges[2].i1, 3, 5);
    addTubeAlong(MAT.rail, -BARRIER_OFFSET, 0.82, 0.06, zoneRanges[2].i0, zoneRanges[2].i1, 3, 6);
    addBarrierBoxes(MAT.curb, -(BARRIER_OFFSET + 0.02), 0.33, 0.5, 0.34, zoneRanges[2].i0, zoneRanges[2].i1, 2);
    for (const side of [1, -1]) {
      const off = side * BARRIER_OFFSET;
      for (let k = zoneRanges[2].i0; k <= zoneRanges[2].i1; k += 4) {
        const i = k % track.count;
        const px = track.x[i] + track.tz[i] * off;
        const pz = track.z[i] - track.tx[i] * off;
        addBox(side > 0 ? MAT.rail : MAT.railDark, 0.12, 0.9, 0.13, px, 0.45, pz, 0, track.heading[i], 0);
      }
    }
  }

  // ---------------------------------------------------------------- street lamps, light pools, halos
  const lampStations = [];
  const lampPositions = [];
  {
    let idx = 0;
    for (let s = 10; s < L - 6; s += 33.5, idx++) {
      const t = s / L;
      const isNeon = t > 0.3 && t < 0.6;
      const side = idx % 2 === 0 ? 1 : -1;
      const frame = makeFrame(track, s, side, BARRIER_OFFSET + 0.3);
      obstacles.push({ x: frame.x, z: frame.z, r: 0.55 });
      const B = frame.matrix;
      addCyl(MAT.frameDark, 0.075, 0.11, 5.9, 0, 2.98, 0, 0, 0, 0, B, 8);
      addCyl(MAT.frameDark, 0.19, 0.25, 0.42, 0, 0.21, 0, 0, 0, 0, B, 10);
      const armPts = [
        new THREE.Vector3(0, 5.82, 0).applyMatrix4(B),
        new THREE.Vector3(0, 6.16, 0.75).applyMatrix4(B),
        new THREE.Vector3(0, 6.2, 1.55).applyMatrix4(B),
        new THREE.Vector3(0, 5.92, 2.3).applyMatrix4(B),
      ];
      for (let q = 0; q < armPts.length - 1; q++) addCylinderBetween(MAT.frameDark, armPts[q], armPts[q + 1], 0.052, 0.05, 6);
      addBox(MAT.frameDark, 0.44, 0.15, 0.62, 0, 5.83, 2.32, 0, 0, 0, B);
      addSphere(MAT.lampGlobe, 0.24, 0, 5.66, 2.32, B, 1.15, 0.95, 1.15, 12);
      if (isNeon) addBox(side > 0 ? MAT.neonCyan : MAT.neonPink, 0.04, 0.6, 0.04, 0.09, 3.2, 0, 0, 0, 0, B);
      addBox(MAT.frameDark, 0.5, 0.08, 0.42, 0, 4.9, 0.22, 0, 0, 0, B);
      const globeWorld = new THREE.Vector3(0, 5.62, 2.32).applyMatrix4(B);
      lampPositions.push(globeWorld.clone());

      if (!MAT.lampPool) {
        MAT.lampPool = new THREE.MeshBasicMaterial({
          map: glowTex,
          color: 0xffc57d,
          transparent: true,
          opacity: 0.4,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
          side: THREE.DoubleSide,
          userData: { castShadow: false, receiveShadow: false, renderOrder: 2 },
        });
      }
      batch.add(MAT.lampPool, UNIT_PLANE, pre(B, M(0, 0.064, 3.45, -Math.PI / 2, 0, 0, 12.5, 15.5, 1)));
      lampStations.push({ s, side, pos: globeWorld.clone() });
    }
  }

  {
    const allGlowPts = [...lampPositions, ...wallLampPositions];
    const ptsGeo = new THREE.BufferGeometry().setFromPoints(allGlowPts);
    MAT.lampHaloMat = new THREE.PointsMaterial({
      map: glowTex,
      color: 0xffc582,
      size: 2.3,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const halos = new THREE.Points(ptsGeo, MAT.lampHaloMat);
    halos.renderOrder = 3;
    root.add(halos);
  }

  const lampPointLights = [];
  for (let i = 0; i < 5; i++) {
    const pl = new THREE.PointLight(0xffbf7a, 0, 52, 1.75);
    scene.add(pl);
    lampPointLights.push(pl);
  }

  // ---------------------------------------------------------------- road arrows, start checker line, grid boxes
  const arrowMats = {
    straight: new THREE.MeshBasicMaterial({ map: TX.createArrowTexture('straight'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, userData: { castShadow: false, receiveShadow: false } }),
    left: new THREE.MeshBasicMaterial({ map: TX.createArrowTexture('left'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, userData: { castShadow: false, receiveShadow: false } }),
    right: new THREE.MeshBasicMaterial({ map: TX.createArrowTexture('right'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, userData: { castShadow: false, receiveShadow: false } }),
  };
  {
    for (let s = track.startS + 22; s < L + track.startS - 20; s += 52) {
      const ss = ((s % L) + L) % L;
      if (Math.abs(ss - track.startS) < 9) continue;
      const curv = track.averageCurvature(ss + 18, 28);
      const dir = curv > 0.09 ? 'left' : curv < -0.09 ? 'right' : 'straight';
      for (const lat of [-1.85, 1.85]) {
        const p = track.sampleAt(ss + (lat > 0 ? 5 : 0));
        const x = p.x + p.lx * lat;
        const z = p.z + p.lz * lat;
        const m = pre(
          M(x, 0.058, z),
          new THREE.Matrix4().multiplyMatrices(
            M(0, 0, 0, 0, p.heading + Math.PI, 0),
            M(0, 0, 0, -Math.PI / 2, 0, 0, 1.9, 4.0, 1)
          )
        );
        batch.add(arrowMats[dir], UNIT_PLANE, m);
      }
    }
    const checkMat = new THREE.MeshBasicMaterial({ map: checkerTex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, userData: { castShadow: false, receiveShadow: false } });
    const startSample = track.sampleAt(track.startS);
    const checkMesh = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 - 0.25, 2.3), checkMat);
    checkMesh.applyMatrix4(pre(M(startSample.x, 0.064, startSample.z), new THREE.Matrix4().multiplyMatrices(M(0, 0, 0, 0, startSample.heading, 0), M(0, 0, 0, -Math.PI / 2, 0, 0))));
    checkMesh.receiveShadow = true;
    root.add(checkMesh);

    const gridMat = new THREE.MeshBasicMaterial({ color: 0xe9e1d0, transparent: true, opacity: 0.72, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, userData: { castShadow: false, receiveShadow: false } });
    const gridPose = track.poseAt(track.gridS);
    for (const lat of [-3.0, 3.0]) {
      const px = gridPose.x + gridPose.lx * lat;
      const pz = gridPose.z + gridPose.lz * lat;
      const gm = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.22), gridMat);
      gm.applyMatrix4(pre(M(px, 0.061, pz), new THREE.Matrix4().multiplyMatrices(M(0, 0, 0, 0, gridPose.heading, 0), M(0, 0, 0, -Math.PI / 2, 0, 0))));
      root.add(gm);
    }
  }

  // ---------------------------------------------------------------- signs
  const signMeshes = [];
  const NEON = [MAT.neonPink, MAT.neonCyan, MAT.neonAmber, MAT.neonViolet];
  const SIGN_COLORS = ['#ff5fb2', '#5ff4e6', '#ffd166', '#b48cff', '#ff8f6b'];
  const SIGN_NAMES = ['RIVIERA', 'SOL Y MAR', 'MOTEL LUNA', 'CASA VERDE', 'EL SOL', 'TIDAL', 'BONITA', 'MARLIN', 'AZUL', 'VICE CLUB'];

  function addSignPlane(text, opts, baseM, x, y, z, widthM, heightM, extra = {}) {
    const tex = TX.createNeonSignTexture(text, opts);
    const transparent = opts.transparent !== false;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent,
      depthWrite: !transparent,
      side: extra.doubleSide === false ? THREE.FrontSide : THREE.DoubleSide,
      toneMapped: false,
      alphaTest: transparent ? 0.01 : 0,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, heightM), mat);
    mesh.applyMatrix4(pre(baseM, M(x, y, z, 0, extra.rotY || 0, 0)));
    mesh.renderOrder = 5;
    mesh.userData.baseColor = new THREE.Color(1, 1, 1);
    root.add(mesh);
    signMeshes.push(mesh);
    return mesh;
  }

  function pickNeon(color, index = 0) {
    if (!color) return NEON[index % NEON.length];
    const c = color.toLowerCase();
    if (c.includes('5f') || c.includes('5ff') || c.includes('4f')) return MAT.neonCyan;
    if (c.includes('d1') || c.includes('c0') || c.includes('cc')) return MAT.neonAmber;
    if (c.includes('b4') || c.includes('8c') || c.includes('ff8')) return MAT.neonViolet;
    return MAT.neonPink;
  }

  function roundedSlabGeometry(w, d, r, thick) {
    const s = new THREE.Shape();
    const x = -w / 2;
    const y = -d / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + d - r);
    s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
    s.lineTo(x + r, y + d);
    s.quadraticCurveTo(x, y + d, x, y + d - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 7 });
    g.rotateX(-Math.PI / 2);
    return g;
  }

  function addCanopy(B, width, y, frontZ, text, signColor, signStyle, neonMat) {
    const depthC = 3.15;
    const trim = TRIM.white;
    const zc = frontZ + depthC / 2;
    addBox(trim, width, 0.3, depthC, 0, y, zc, 0, 0, 0, B);
    addBox(neonMat, width * 0.86, 0.055, 0.07, 0, y - 0.2, frontZ + depthC * 0.58, 0, 0, 0, B);
    addBox(neonMat, width * 0.72, 0.05, 0.055, 0, y - 0.19, frontZ + 0.55, 0, 0, 0, B);
    addBox(neonMat, width + 0.02, 0.07, 0.075, 0, y + 0.1, frontZ + depthC + 0.02, 0, 0, 0, B);
    for (const sx of [-1, 1]) {
      addCyl(MAT.chrome, 0.06, 0.075, y - 0.08, sx * (width / 2 - 0.24), (y + 0.1) / 2, frontZ + depthC - 0.14, 0, 0, 0, B, 8);
      addCyl(MAT.chrome, 0.14, 0.17, 0.16, sx * (width / 2 - 0.24), 0.2, frontZ + depthC - 0.14, 0, 0, 0, B, 10);
    }
    const bulbs = Math.max(6, Math.round(width / 0.55));
    for (let i = 0; i < bulbs; i++) {
      const bx = -width / 2 + 0.28 + (i / (bulbs - 1)) * (width - 0.56);
      addSphere(MAT.lampGlobe, 0.068, bx, y - 0.1, frontZ + depthC - 0.12, B, 1, 1, 1, 6);
    }
    if (text) {
      const sw = Math.min(width * 0.82, 10.4);
      const sh = sw / 4;
      const sy = y + sh / 2 + 0.34;
      const sz = frontZ + depthC - 0.05;
      addBox(MAT.frameDark, sw + 0.34, sh + 0.26, 0.2, 0, sy, sz - 0.13, 0, 0, 0, B);
      addBox(trim, sw + 0.5, 0.12, 0.3, 0, sy + sh / 2 + 0.16, sz - 0.13, 0, 0, 0, B);
      addSignPlane(text, { color: signColor, style: signStyle, transparent: true }, B, 0, sy, sz + 0.02, sw, sh, { doubleSide: true });
    }
  }

  // ---------------------------------------------------------------- generic building
  function addBuilding(spec) {
    const {
      s,
      side,
      width,
      depth,
      floors,
      wall: wallKey = 'coral',
      trim: trimKey = 'white',
      setback = 3.9,
      sign = '',
      signColor = '#ff5fb2',
      signStyle = 'script',
      signSub = '',
      roofSign = false,
      canopy = false,
      mural = null,
      balcony = false,
      neon: neonIdx = 0,
      awning = null,
      extraSetback = 0,
    } = spec;
    const wallMat = WALL[wallKey] || WALL.coral;
    const trimMat = TRIM[trimKey] || TRIM.white;
    const frame = makeFrame(track, s, side, HALF + setback + depth / 2 + extraSetback);
    const B = frame.matrix;
    const Bx = (mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => addBox(mat, w, h, d, x, y, z, rx, ry, rz, B);
    const groundH = 3.9;
    const upperH = 3.05;
    const bodyH = groundH + (floors - 1) * upperH;
    const frontZ = depth / 2;
    const trim2 = trimKey === 'white' ? TRIM.cream : TRIM.white;
    const neonMat = pickNeon(signColor, neonIdx);

    // main mass
    Bx(wallMat, width, bodyH, depth, 0, bodyH / 2, 0);
    // plinth + base band
    Bx(trim2, width + 0.24, 0.46, depth + 0.24, 0, 0.23, 0);
    Bx(trimMat, width + 0.18, 0.18, depth + 0.18, 0, groundH - 0.05, 0);

    // parapet and stepped art-deco crown
    Bx(trimMat, width + 0.3, 0.52, depth + 0.3, 0, bodyH + 0.26, 0);
    const crownH = 0.75 + (floors % 3) * 0.25;
    Bx(trim2, width * 0.46, crownH, depth * 0.54, 0, bodyH + 0.52 + crownH / 2, -0.15);
    Bx(wallMat, width * 0.26, crownH * 0.72, depth * 0.34, 0, bodyH + 0.52 + crownH + crownH * 0.3, -0.15);
    const finH = 1.65 + (floors > 3 ? 0.65 : 0);
    Bx(trimMat, 0.42, finH, 0.36, 0, bodyH + 0.52 + finH / 2, frontZ - 0.2);
    Bx(neonMat, 0.075, finH * 0.76, 0.06, 0, bodyH + 0.52 + finH * 0.42, frontZ);
    // corner pilasters
    for (const sx of [-1, 1]) {
      Bx(trimMat, 0.38, bodyH, 0.28, sx * (width / 2 - 0.22), bodyH / 2, frontZ + 0.04);
    }
    // horizontal floor bands
    for (let f = 1; f < floors; f++) {
      Bx(trimMat, width + 0.12, 0.14, depth + 0.12, 0, groundH + (f - 1) * upperH, 0);
    }

    // Ground floor storefront
    const storeW = width * 0.74;
    Bx(MAT.frameDark, storeW + 0.34, 3.15, 0.16, 0, 1.88, frontZ + 0.02);
    Bx(MAT.shopGlass, storeW, 2.5, 0.08, 0, 1.95, frontZ + 0.115);
    const panels = Math.max(2, Math.round(storeW / 2.5));
    for (let p = 1; p < panels; p++) {
      const px = -storeW / 2 + (p / panels) * storeW;
      Bx(MAT.frameDark, 0.11, 2.56, 0.1, px, 1.95, frontZ + 0.16);
    }
    Bx(MAT.frameDark, storeW, 0.2, 0.1, 0, 0.74, frontZ + 0.16);
    const doorX = width > 17 ? -storeW * 0.24 : storeW * 0.22;
    Bx(trimMat, 1.02, 2.62, 0.14, doorX, 1.68, frontZ + 0.14);
    Bx(MAT.frameDark, 0.74, 2.0, 0.08, doorX, 1.76, frontZ + 0.22);
    Bx(MAT.chrome, 0.44, 0.07, 0.14, doorX, 1.86, frontZ + 0.29);
    // small warm wall sconces by the door
    addSphere(MAT.lampGlobe, 0.095, doorX - 0.78, 2.72, frontZ + 0.24, B, 1, 1.25, 1, 6);
    addSphere(MAT.lampGlobe, 0.095, doorX + 0.78, 2.72, frontZ + 0.24, B, 1, 1.25, 1, 6);

    // Awning
    if (!canopy) {
      const awnCols = awning
        ? awning.map((k) => (k === 'wall' ? wallMat : TRIM[k] || wallMat))
        : [trimMat, wallMat, trimMat];
      const awnW = storeW * 0.98;
      const nSeg = 3;
      for (let i = 0; i < nSeg; i++) {
        const segW = awnW / nSeg;
        Bx(awnCols[i % awnCols.length], segW - 0.02, 0.14, 1.15, -awnW / 2 + segW * (i + 0.5), 3.54, frontZ + 0.6, 0.15, 0, 0);
      }
      Bx(trimMat, awnW, 0.28, 0.07, 0, 3.41, frontZ + 1.14);
      Bx(neonMat, awnW * 0.9, 0.045, 0.055, 0, 3.25, frontZ + 1.03);
    }

    // Upper-floor windows, balconies and side windows
    const bays = Math.max(2, Math.floor((width - 2.1) / 2.8));
    const bayW = (width - 2.2) / bays;
    const upperStart = groundH;
    const firstWinY = upperStart + 2.02;
    const skipMuralFloors = mural !== null && mural !== undefined;
    for (let f = 1; f < floors; f++) {
      if (skipMuralFloors && f <= 2) continue;
      const y = firstWinY + (f - 1) * upperH;
      for (let b = 0; b < bays; b++) {
        const x = -width / 2 + 1.1 + (b + 0.5) * bayW;
        const ww = Math.min(1.5, bayW * 0.5);
        const q = rng();
        const wm = q < 0.24 ? MAT.windowLitWarm : q < 0.3 ? MAT.windowLitCool : q < 0.34 ? MAT.windowLitRose : MAT.glass;
        Bx(wm, ww, 1.46, 0.08, x, y, frontZ + 0.05);
        Bx(MAT.frameDark, ww + 0.24, 0.12, 0.2, x, y - 0.8, frontZ + 0.09);
        Bx(MAT.frameDark, ww + 0.16, 0.1, 0.12, x, y + 0.78, frontZ + 0.07);
        if (ww > 1.3) Bx(MAT.frameDark, 0.075, 1.46, 0.09, x, y, frontZ + 0.1);
        if (spec.shutters && b % 2 === 0) {
          Bx(trimMat, 0.2, 1.5, 0.08, x - ww / 2 - 0.22, y, frontZ + 0.07);
          Bx(trimMat, 0.2, 1.5, 0.08, x + ww / 2 + 0.22, y, frontZ + 0.07);
        }
      }
    }
    if (balcony) {
      for (let f = 1; f < floors; f++) {
        const yb = upperStart + (f - 1) * upperH + 0.08;
        Bx(trimMat, width + 0.36, 0.13, 1.05, 0, yb, frontZ + 0.5);
        Bx(trimMat, width + 0.36, 0.075, 0.075, 0, yb + 0.95, frontZ + 1.0);
        Bx(trimMat, width + 0.36, 0.055, 0.055, 0, yb + 0.53, frontZ + 1.0);
        for (let b = 0; b <= bays; b++) {
          const px = -width / 2 + 0.1 + (b / bays) * (width - 0.2);
          Bx(trimMat, 0.07, 0.95, 0.07, px, yb + 0.5, frontZ + 1.0);
        }
      }
    }
    // side windows
    const sideBays = Math.max(2, Math.floor((depth - 2.2) / 3.5));
    const sideBayD = (depth - 2.4) / sideBays;
    for (let f = 1; f < floors; f++) {
      for (const sx of [-1, 1]) {
        for (let b = 0; b < sideBays; b++) {
          if (skipMuralFloors && f <= 2) continue;
          const z = -depth / 2 + 1.2 + (b + 0.5) * sideBayD;
          const wm = (f + b + (sx > 0 ? 1 : 0)) % 7 === 0 ? MAT.windowLitWarm : MAT.glass;
          Bx(wm, 0.075, 1.38, Math.min(1.55, sideBayD * 0.52), sx * (width / 2 + 0.04), firstWinY + (f - 1) * upperH, z);
        }
      }
    }

    // Ground floor side glazing
    for (const sx of [-1, 1]) {
      Bx(MAT.shopGlass, 0.07, 2.2, depth * 0.55, sx * (width / 2 + 0.02), 1.9, -0.3);
    }

    // Mural
    if (skipMuralFloors) {
      const mh = upperH * 2 - 0.38;
      const mw = Math.min(mh * (4 / 3), width - 2.6);
      const my = upperStart + upperH - 0.12;
      const muralMat = new THREE.MeshStandardMaterial({
        map: muralTex[mural % muralTex.length],
        roughness: 0.86,
        metalness: 0.02,
        emissive: 0xffffff,
        emissiveMap: muralTex[mural % muralTex.length],
        emissiveIntensity: 0.1,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), muralMat);
      plane.applyMatrix4(pre(B, M(0, my, frontZ + 0.075)));
      plane.receiveShadow = true;
      root.add(plane);
      muralMats.push(muralMat);
      Bx(trim2, mw + 0.32, 0.16, 0.16, 0, my + mh / 2 + 0.1, frontZ + 0.12);
      Bx(trim2, mw + 0.32, 0.16, 0.16, 0, my - mh / 2 - 0.1, frontZ + 0.12);
    }

    // Rooftop utilities
    Bx(MAT.metal, rr(1.4, 2.1), 0.62, rr(0.9, 1.3), rr(-width * 0.22, width * 0.22), bodyH + 0.82, rr(-depth * 0.2, 0.0));
    if (floors % 2 === 0) {
      addCyl(MAT.railLight, 0.62, 0.62, 1.4, -width * 0.28, bodyH + 0.52 + 0.92, -depth * 0.18, 0, 0, 0, B, 12);
    }
    addCyl(MAT.frameDark, 0.035, 0.045, 3.2, width * 0.34, bodyH + 0.52 + 1.6, -depth * 0.25, 0, 0, 0, B, 5);

    // Corner planters add depth at street level
    const planterSeed = Math.floor(Math.abs(s) * 11 + width * 5 + floors * 13 + (side > 0 ? 7 : 0));
    for (const sx of [-1, 1]) {
      const px = sx * (width / 2 - 0.72);
      const pz = frontZ + 0.5;
      Bx(trim2, 0.78, 0.56, 0.56, px, 0.4, pz);
      Bx(MAT.frameDark, 0.66, 0.05, 0.44, px, 0.69, pz);
      const wp = new THREE.Vector3(px, 0, pz).applyMatrix4(B);
      addShrub(wp.x, 0.54, wp.z, 0.56, planterSeed + (sx > 0 ? 3 : 9));
    }

    // Signage
    if (sign) {
      const sub = signSub || pick(['OCEAN BOULEVARD', 'VICE COAST', 'OPEN LATE', 'TROPICAL CLUB', 'COCKTAILS · ROOMS']);
      if (canopy) {
        addCanopy(B, Math.min(width * 0.84, 11.2), 4.56, frontZ, sign, signColor, signStyle, neonMat);
      } else if (roofSign) {
        const sw = Math.min(width * 0.82, 13.2);
        const sh = sw / 4;
        const sy = bodyH + 0.52 + sh / 2 + 0.95;
        const sz = frontZ - 0.5;
        Bx(MAT.frameDark, sw + 0.36, sh + 0.3, 0.24, 0, sy, sz - 0.12);
        Bx(trimMat, sw + 0.6, 0.14, 0.44, 0, sy + sh / 2 + 0.2, sz - 0.12);
        for (const sx of [-1, 1]) {
          Bx(MAT.frameDark, 0.14, 1.2, 0.14, sx * (sw * 0.34), bodyH + 0.52 + 0.55, sz - 0.28);
          Bx(MAT.frameDark, 0.14, 0.14, 0.7, sx * (sw * 0.34), bodyH + 0.52 + 1.1, sz - 0.52);
        }
        addSignPlane(sign, { color: signColor, sub, style: signStyle, transparent: false, bg: '#0c0e25', border: true }, B, 0, sy, sz + 0.025, sw, sh, { doubleSide: true });
      } else {
        const sw = Math.min(width * 0.54, 7.2);
        const sh = sw / 4;
        const sy = upperStart + 0.72;
        Bx(MAT.frameDark, sw + 0.36, sh + 0.26, 0.2, 0, sy, frontZ + 0.08);
        addSignPlane(sign, { color: signColor, sub: '', style: signStyle, transparent: true }, B, 0, sy, frontZ + 0.2, sw, sh, { doubleSide: true });
      }
    }
  }

  const muralMats = [];

  // ---------------------------------------------------------------- signature streamlined hotel
  function addStreamlineHotel(spec) {
    const { s, width = 30, depth = 17, floors = 3, side = -1, sign = 'CORAL TIDES', signColor = '#ff6ab5', signStyle = 'script' } = spec;
    const floorH = 3.75;
    const groundY = 0.35;
    const bodyH = floors * floorH;
    const bodyTop = groundY + bodyH;
    const frame = makeFrame(track, s, side, HALF + 4.1 + depth / 2);
    const B = frame.matrix;
    const Bx = (mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => addBox(mat, w, h, d, x, y, z, rx, ry, rz, B);
    const wallMat = WALL.pinkLight;
    const trim = TRIM.cream;
    const coreW = width - 3.6;
    const coreD = depth - 2.9;
    const coreFront = depth / 2 - 1.8;
    const coreZ = -0.45;
    const r = 4.2;
    const slabThick = 0.42;
    const slabGeo = roundedSlabGeometry(width, depth, r, slabThick);
    for (let f = 0; f <= floors; f++) {
      const level = groundY + f * floorH;
      batch.add(trim, slabGeo, pre(B, M(0, level, 0)));
      if (f > 0) {
        const railMat = MAT.railLight;
        Bx(railMat, width - 2 * r - 0.35, 0.075, 0.075, 0, level + 0.95, depth / 2 - 0.13);
        Bx(railMat, width - 2 * r - 0.35, 0.05, 0.05, 0, level + 0.53, depth / 2 - 0.13);
        Bx(railMat, 0.075, 0.075, depth - 2 * r - 0.35, width / 2 - 0.13, level + 0.95, 0);
        Bx(railMat, 0.05, 0.05, depth - 2 * r - 0.35, width / 2 - 0.13, level + 0.53, 0);
        Bx(railMat, 0.075, 0.075, depth - 2 * r - 0.35, -width / 2 + 0.13, level + 0.95, 0);
        Bx(railMat, 0.05, 0.05, depth - 2 * r - 0.35, -width / 2 + 0.13, level + 0.53, 0);
        for (let p = 0; p < 9; p++) {
          const px = -(width / 2 - r - 0.25) + (p / 8) * (width - 2 * r - 0.5);
          Bx(railMat, 0.06, 0.95, 0.06, px, level + 0.48, depth / 2 - 0.13);
        }
      }
    }
    // core mass
    Bx(wallMat, coreW, bodyH, coreD, 0, groundY + bodyH / 2, coreZ);
    // rounded coral corner columns at each end
    for (const sx of [-1, 1]) {
      addCyl(TRIM.coral, 2.3, 2.3, bodyH, sx * (width / 2 - 2.45), groundY + bodyH / 2, depth / 2 - 2.55, 0, 0, 0, B, 18);
    }
    // front columns
    const colCount = 7;
    for (let c = 0; c < colCount; c++) {
      const cx = -width / 2 + 4.6 + (c / (colCount - 1)) * (width - 9.2);
      addCyl(trim, 0.27, 0.3, bodyTop - groundY - 0.35, cx, groundY + (bodyTop - groundY) / 2, coreFront + 0.22, 0, 0, 0, B, 10);
    }
    // glazing ribbons between slabs
    for (let f = 0; f < floors; f++) {
      const y = groundY + f * floorH + 1.68;
      Bx(MAT.glass, coreW - 1.6, 2.25, 0.08, 0, y, coreZ + coreD / 2 + 0.04);
      Bx(MAT.glass, 0.08, 2.25, coreD - 2.0, coreW / 2 + 0.04, y, coreZ);
      Bx(MAT.glass, 0.08, 2.25, coreD - 2.0, -coreW / 2 - 0.04, y, coreZ);
      const litCount = 4;
      for (let i = 0; i < litCount; i++) {
        const lx = -coreW / 2 + 2.0 + (i / (litCount - 1)) * (coreW - 4.0);
        if ((f + i) % 4 !== 0) Bx(f % 2 === 0 ? MAT.windowLitWarm : MAT.windowLitRose, 2.4, 1.5, 0.06, lx, y + 0.15, coreZ + coreD / 2 + 0.09);
      }
      for (let i = 1; i < 6; i++) {
        const mx = -coreW / 2 + (i / 6) * coreW;
        Bx(trim, 0.13, 2.25, 0.12, mx, y, coreZ + coreD / 2 + 0.11);
      }
    }
    // ground floor lobby + entrance canopy
    Bx(MAT.shopGlass, coreW - 3.2, 2.7, 0.09, 0, 1.85, coreZ + coreD / 2 + 0.1);
    Bx(MAT.frameDark, 2.0, 2.8, 0.14, 0, 1.72, coreFront + 0.12);
    Bx(MAT.frameDark, 3.4, 0.24, 2.6, 0, 3.45, coreFront + 1.2);
    Bx(MAT.neonCyan, 3.2, 0.055, 0.06, 0, 3.3, coreFront + 2.42);
    Bx(MAT.neonPink, 0.06, 0.055, 2.2, 1.62, 3.3, coreFront + 1.25);
    Bx(MAT.neonPink, 0.06, 0.055, 2.2, -1.62, 3.3, coreFront + 1.25);
    for (const sx of [-1, 1]) addCyl(MAT.chrome, 0.055, 0.065, 3.35, sx * 1.45, 1.8, coreFront + 2.3, 0, 0, 0, B, 8);
    // roof sign
    const sw = Math.min(width * 0.72, 14.5);
    const sh = sw / 4;
    const sy = bodyTop + 0.42 + sh / 2 + 1.05;
    const sz = coreZ + coreD / 2 - 0.1;
    Bx(MAT.frameDark, sw + 0.36, sh + 0.3, 0.24, 0, sy, sz - 0.13);
    Bx(trim, sw + 0.62, 0.14, 0.44, 0, sy + sh / 2 + 0.2, sz - 0.13);
    for (const sx of [-1, 1]) {
      Bx(MAT.frameDark, 0.14, 1.35, 0.14, sx * (sw * 0.3), bodyTop + 0.42 + 0.62, sz - 0.3);
    }
    addSignPlane(sign, { color: signColor, sub: 'OCEAN BOULEVARD · EST. 1986', style: signStyle, transparent: false, bg: '#160f2c', border: true }, B, 0, sy, sz, sw, sh, { doubleSide: true });
    for (const sx of [-1, 1]) {
      addSphere(MAT.lampGlobe, 0.1, sx * 1.2, 4.86, coreFront + 2.35, B, 1, 1, 1, 6);
    }
  }

  // ---------------------------------------------------------------- pool deck
  const poolLightPositions = [];
  function addPoolDeck(s) {
    const width = 20;
    const depth = 10.2;
    const frame = makeFrame(track, s, -1, HALF + 4.1 + depth / 2, 0.03);
    const B = frame.matrix;
    const Bx = (mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => addBox(mat, w, h, d, x, y, z, rx, ry, rz, B);
    Bx(MAT.poolDeck, width, 0.14, depth, 0, 0.05, 0);
    // low boundary walls + planters
    Bx(TRIM.white, width + 0.5, 0.55, 0.34, 0, 0.3, -depth / 2 - 0.12);
    Bx(TRIM.white, 0.34, 0.55, depth + 0.2, -width / 2 - 0.12, 0.3, 0);
    Bx(TRIM.white, 0.34, 0.55, depth + 0.2, width / 2 + 0.12, 0.3, 0);
    Bx(MAT.hedge, width * 0.42, 0.75, 0.62, -width * 0.24, 0.55, -depth / 2 - 0.36);
    Bx(MAT.hedge, width * 0.42, 0.75, 0.62, width * 0.24, 0.55, -depth / 2 - 0.36);
    // pool basin and water
    const poolW = 11.2;
    const poolD = 4.4;
    const poolZ = -1.2;
    Bx(C(0x225a6c, 0.6, 0.1), poolW + 0.5, 0.14, poolD + 0.5, 0, 0.13, poolZ);
    Bx(MAT.pool, poolW, 0.06, poolD, 0, 0.205, poolZ);
    for (const [w, d, x, z] of [
      [poolW + 0.55, 0.26, 0, poolZ - poolD / 2 - 0.2],
      [poolW + 0.55, 0.26, 0, poolZ + poolD / 2 + 0.2],
      [0.26, poolD + 0.45, -poolW / 2 - 0.2, poolZ],
      [0.26, poolD + 0.45, poolW / 2 + 0.2, poolZ],
    ]) {
      Bx(TRIM.white, w, 0.11, d, x, 0.23, z);
    }
    for (let i = 0; i < 6; i++) {
      const lx = -poolW / 2 + 1.1 + (i / 5) * (poolW - 2.2);
      const lz = poolZ + (i % 2 === 0 ? -1.15 : 1.15);
      addSphere(MAT.poolGlow, 0.12, lx, 0.25, lz, B, 1, 0.7, 1, 8);
      poolLightPositions.push(new THREE.Vector3(lx, 0.25, lz).applyMatrix4(B));
    }
    // lane / pool steps
    Bx(TRIM.teal, 2.2, 0.24, 0.7, -poolW / 2 + 1.3, 0.18, poolZ + poolD / 2 - 0.4);
    Bx(TRIM.teal, 1.5, 0.18, 0.7, -poolW / 2 + 1.95, 0.24, poolZ + poolD / 2 - 0.4);
    // cabanas
    for (const sx of [-1, 1]) {
      const cx = sx * 6.3;
      const cz = 3.0;
      for (const px of [-1.2, 1.2]) {
        for (const pz of [-0.8, 0.8]) addCyl(MAT.wood, 0.06, 0.07, 2.2, cx + px, 1.25, cz + pz, 0, 0, 0, B, 7);
      }
      Bx(TRIM.white, 3.0, 0.12, 2.2, cx, 2.42, cz);
      Bx(TRIM.cream, 3.0, 0.32, 0.09, cx, 2.26, cz + 1.08);
      Bx(MAT.white, 2.25, 0.24, 1.25, cx, 0.56, cz - 0.05);
      Bx(TRIM.pink, 0.12, 1.8, 1.7, cx - 1.18, 1.35, cz - 0.12);
      Bx(TRIM.coral, 0.12, 1.5, 0.8, cx + 1.18, 1.48, cz + 0.55);
      Bx(MAT.white, 0.6, 0.18, 0.42, cx - 0.45, 0.76, cz + 0.35, -0.25, 0, 0);
    }
    // sun loungers
    for (let i = 0; i < 4; i++) {
      const lx = -3.6 + i * 1.75;
      const lz = 2.45;
      Bx(TRIM.white, 0.68, 0.13, 1.8, lx, 0.32, lz, 0, 0.04 * (i - 1.5), 0);
      Bx(i % 2 === 0 ? TRIM.coral : TRIM.teal, 0.58, 0.08, 1.2, lx, 0.42, lz + 0.2, 0, 0.04 * (i - 1.5), 0);
      Bx(i % 2 === 0 ? TRIM.coral : TRIM.teal, 0.58, 1.05, 0.09, lx, 0.66, lz - 0.76, 0.42, 0.04 * (i - 1.5), 0);
    }
    // pool club sign over the entrance walk
    Bx(MAT.frameDark, 6.0, 1.46, 0.18, 0, 2.3, depth / 2 + 2.3, 0, 0, 0);
    Bx(TRIM.white, 6.2, 0.12, 0.3, 0, 3.08, depth / 2 + 2.3, 0, 0, 0);
    for (const sx of [-1, 1]) addCyl(MAT.frameDark, 0.07, 0.08, 2.2, sx * 2.8, 1.1, depth / 2 + 2.3, 0, 0, 0, B, 8);
    addSignPlane('TIDAL POOL CLUB', { color: '#5ff4e6', style: 'heavy', transparent: true }, B, 0, 2.3, depth / 2 + 2.42, 5.35, 1.34, { doubleSide: true });
    for (let i = 0; i < 4; i++) addSphere(MAT.lampGlobe, 0.06, -2.1 + i * 1.4, 3.16, depth / 2 + 2.42, B, 1, 1, 1, 6);
  }

  // ---------------------------------------------------------------- lighthouse landmark
  const extraGlowSprites = [];
  function addLighthouse(s) {
    const frame = makeFrame(track, s, -1, HALF + 16.5, 0.02);
    const B = frame.matrix;
    const topY = 16.2;
    addCyl(MAT.lighthouseWhite, 3.6, 4.2, 1.3, 0, 0.65, 0, 0, 0, 0, B, 18);
    const stripes = 6;
    let y = 1.3;
    let rBot = 3.2;
    let rTop = 2.75;
    for (let i = 0; i < stripes; i++) {
      const h = 2.35;
      const nrTop = rBot - ((rBot - 1.72) / stripes);
      addCyl(i % 2 === 0 ? MAT.lighthouseCoral : MAT.lighthouseWhite, nrTop, rBot, h, 0, y + h / 2, 0, 0, 0, 0, B, 18);
      y += h;
      rBot = nrTop;
      rTop = nrTop;
    }
    // gallery
    addCyl(MAT.lighthouseDark, 2.55, 2.3, 0.34, 0, y + 0.17, 0, 0, 0, 0, B, 18);
    const galleryY = y + 0.34;
    const railRing = new THREE.TorusGeometry(2.4, 0.065, 6, 26);
    batch.add(MAT.railDark, railRing, pre(B, M(0, galleryY + 0.85, 0, Math.PI / 2, 0, 0)));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      addCyl(MAT.railDark, 0.045, 0.045, 0.9, Math.cos(a) * 2.4, galleryY + 0.45, Math.sin(a) * 2.4, 0, 0, 0, B, 5);
    }
    // lantern room
    addCyl(MAT.lighthouseDark, 1.5, 1.55, 0.36, 0, galleryY + 0.18, 0, 0, 0, 0, B, 18);
    addCyl(MAT.glass, 1.28, 1.3, 1.8, 0, galleryY + 1.24, 0, 0, 0, 0, B, 16);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addCyl(MAT.lighthouseDark, 0.055, 0.06, 1.86, Math.cos(a) * 1.34, galleryY + 1.24, Math.sin(a) * 1.34, 0, 0, 0, B, 6);
    }
    addCyl(MAT.lighthouseCoral, 0.18, 1.85, 1.55, 0, galleryY + 2.94, 0, 0, 0, 0, B, 18);
    addSphere(MAT.lighthouseDark, 0.26, 0, galleryY + 3.86, 0, B, 1, 1.1, 1, 10);
    addSphere(MAT.poolGlow, 0.62, 0, galleryY + 1.27, 0, B, 1, 1.1, 1, 14);
    const beaconWorld = new THREE.Vector3(0, galleryY + 1.27, 0).applyMatrix4(B);
    // door and small windows
    addBox(MAT.frameDark, 0.95, 2.0, 0.3, 0, 2.2, 3.08, 0, 0, 0, B);
    for (let i = 0; i < 3; i++) {
      addBox(MAT.windowDark, 0.55, 0.95, 0.25, 0.9 + i * 0.02, 6.0 + i * 4.6, 2.55 - i * 0.28, 0, 0, 0, B);
    }
    // building base for collider record
    const mat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffe6b0, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(beaconWorld);
    sprite.scale.set(6.5, 6.5, 1);
    root.add(sprite);
    extraGlowSprites.push({ sprite, mat, dusk: 0.25, night: 0.85 });
    return { x: frame.x, z: frame.z, r: 4.2 };
  }

  // ---------------------------------------------------------------- zone A buildings
  const lighthouseCollider = addLighthouse(0.748 * L);

  addStreamlineHotel({ s: 0.044 * L, side: -1, width: 30, depth: 17, floors: 3, sign: 'CORAL TIDES', signColor: '#ff6ab5', signStyle: 'script' });
  addPoolDeck(0.0645 * L);

  const A_BUILDINGS = [
    { t: 0.0855, width: 24, depth: 15, floors: 4, wall: 'cream', trim: 'coral', sign: 'CORAL 66', signColor: '#ff5fb2', signStyle: 'heavy', sub: 'HOTEL · POOL · BAR', roofSign: true, balcony: true, shutters: true, awning: ['coral', 'white'] },
    { t: 0.108, width: 18, depth: 13, floors: 2, wall: 'mint', trim: 'white', sign: 'PALMA', signColor: '#4ff2df', signStyle: 'script', awning: ['teal', 'white'] },
    { t: 0.13, width: 24, depth: 15, floors: 3, wall: 'rose', trim: 'white', sign: 'CASA ROSA', signColor: '#ffd166', signStyle: 'script', roofSign: true, balcony: true, awning: ['pink', 'white'] },
    { t: 0.154, width: 22, depth: 14, floors: 3, wall: 'butter', trim: 'white', sign: 'SOLANA', signColor: '#ff6cba', signStyle: 'heavy', balcony: true, shutters: true, awning: ['coral', 'white'] },
    { t: 0.176, width: 17, depth: 12, floors: 2, wall: 'lavender', trim: 'white', sign: 'TIDAL', signColor: '#5ff4e6', signStyle: 'deco', awning: ['teal', 'white'] },
    { t: 0.197, width: 22, depth: 14, floors: 4, wall: 'blue', trim: 'white', sign: 'MAR AZUL', signColor: '#ffcf68', signStyle: 'script', roofSign: true, balcony: true, awning: ['navy', 'white'] },
    { t: 0.217, width: 16, depth: 12, floors: 2, wall: 'peach', trim: 'white', sign: 'CASA LUNA', signColor: '#ff5fb2', signStyle: 'script', awning: ['coral', 'white'] },
    { t: 0.236, width: 20, depth: 13, floors: 3, wall: 'cream', trim: 'teal', sign: 'THE PALMS', signColor: '#ffd166', signStyle: 'deco', roofSign: true, balcony: true, awning: ['teal', 'white'] },
    { t: 0.256, width: 21, depth: 14, floors: 3, wall: 'coral', trim: 'white', sign: 'VISTA MAR', signColor: '#fff0b8', signStyle: 'script', roofSign: true, awning: ['white', 'coral'] },
    { t: 0.276, width: 17, depth: 12, floors: 2, wall: 'mint', trim: 'white', sign: 'MIRAMAR', signColor: '#ff6cba', signStyle: 'deco', shutters: true, awning: ['white', 'teal'] },
    { t: 0.292, width: 15, depth: 12, floors: 3, wall: 'pinkLight', trim: 'white', sign: 'BAHIA', signColor: '#5ff4e6', signStyle: 'script', roofSign: true, balcony: true, awning: ['white', 'pink'] },
  ];
  for (const b of A_BUILDINGS) {
    addBuilding({ ...b, s: b.t * L, side: -1, setback: 4.1, signSub: b.sub });
  }

  // ---------------------------------------------------------------- zone B: dense neon district
  const B_START = 0.303 * L;
  const B_END = 0.597 * L;
  const B_LEFT_SPECS = [
    { width: 18, floors: 5, wall: 'teal', trim: 'white', depth: 14, sign: 'HOTEL LUNA AZUL', signColor: '#ff5db2', signStyle: 'script', canopy: true, balcony: true, signSub: 'BIENVENIDOS' },
    { width: 16, floors: 4, wall: 'coral', trim: 'cream', depth: 13, sign: 'PALMA', signColor: '#5ff4e6', signStyle: 'script', roofSign: true, sub: 'RESTAURANTE · BAR' },
    { width: 18, floors: 4, wall: 'lavender', trim: 'white', depth: 14, sign: 'NEON TIDE', signColor: '#ff6ad5', signStyle: 'heavy', mural: 0, roofSign: true, sub: 'NIGHT CLUB' },
    { width: 15, floors: 3, wall: 'mint', trim: 'white', depth: 12, sign: 'CASA LUNA', signColor: '#ffd166', signStyle: 'script', balcony: true },
  ];
  const B_RIGHT_SPECS = [
    { width: 16, floors: 4, wall: 'salmon', trim: 'white', depth: 13, sign: 'MOTEL SOL', signColor: '#ffc04f', signStyle: 'heavy', roofSign: true, sub: 'VACANCY · COLOR TV' },
    { width: 18, floors: 5, wall: 'blue', trim: 'white', depth: 14, sign: 'CLUB TROPIC', signColor: '#ff5db2', signStyle: 'script', canopy: true, balcony: true, signSub: 'LIVE MUSIC TONIGHT' },
    { width: 15, floors: 3, wall: 'cream', trim: 'teal', depth: 12, sign: 'CORAL 66', signColor: '#5ff4e6', signStyle: 'deco', awning: ['teal', 'white'] },
    { width: 18, floors: 4, wall: 'rose', trim: 'white', depth: 13, sign: 'LA PALMA', signColor: '#ffcc5c', signStyle: 'script', mural: 2, roofSign: true, sub: 'CAFE · HELADOS' },
  ];

  function generateDistrictSide(side, specials) {
    let cursor = B_START;
    let idx = 0;
    let guard = 0;
    while (cursor < B_END - 9.5 && guard++ < 40) {
      let spec;
      if (idx < specials.length) {
        spec = { ...specials[idx] };
      } else {
        const width = Math.round(rr(13, 18.5) * 10) / 10;
        const floors = 3 + Math.floor(rng() * 4);
        const wall = pick(WALL_KEYS);
        const trim = pick(['white', 'white', 'cream', 'coral', 'teal', 'navy', 'gold']);
        const hasSign = rng() < 0.46;
        const name = pick(SIGN_NAMES);
        const color = pick(SIGN_COLORS);
        const style = pick(['script', 'deco', 'heavy']);
        const useMural = hasSign && width >= 15 && rng() < 0.16;
        const useCanopy = hasSign && !useMural && rng() < 0.16;
        spec = {
          width,
          depth: rr(11, 14.5),
          floors,
          wall,
          trim,
          sign: hasSign ? name : '',
          signColor: color,
          signStyle: style,
          roofSign: hasSign && !useCanopy && (rng() < 0.38 || useMural),
          canopy: useCanopy,
          mural: useMural ? Math.floor(rng() * 3) : null,
          balcony: rng() < 0.34,
          shutters: rng() < 0.2,
          awning: [pick(['coral', 'teal', 'navy', 'pink', 'gold', 'white']), 'white', pick(['coral', 'teal', 'navy', 'pink', 'gold'])],
        };
      }
      const width = Math.min(spec.width, B_END - cursor - 0.8);
      if (width < 10.5) break;
      const gap = idx === 0 ? 0.9 : 2.35 + rr(0, 1.5);
      if (idx !== 0) cursor += gap - 2.35 + 2.35;
      const center = cursor + width / 2;
      addBuilding({ ...spec, width, s: center, side, setback: 3.85, signSub: spec.signSub || spec.sub });
      cursor += width + (2.35 + rr(0, 1.5));
      idx++;
    }
  }
  generateDistrictSide(1, B_LEFT_SPECS);
  generateDistrictSide(-1, B_RIGHT_SPECS);

  // ---------------------------------------------------------------- zone C: open bayfront buildings
  addBuilding({ s: 0.625 * L, side: -1, width: 20, depth: 13, floors: 2, wall: 'cream', trim: 'teal', setback: 10.5, sign: 'TIDAL CLUB', signColor: '#5ff4e6', signStyle: 'heavy', roofSign: true, balcony: true, signSub: 'BAYFRONT TERRACE', awning: ['teal', 'white'] });
  addBuilding({ s: 0.872 * L, side: -1, width: 22, depth: 12, floors: 2, wall: 'peach', trim: 'white', setback: 9.5, sign: 'BAYVIEW', signColor: '#ffd166', signStyle: 'deco', roofSign: true, balcony: true, signSub: 'SUNSET LOUNGE', awning: ['white', 'coral'] });
  addBuilding({ s: 0.94 * L, side: -1, width: 24, depth: 13, floors: 3, wall: 'cream', trim: 'coral', setback: 6.2, sign: 'COSTA DORADA', signColor: '#ff6ab5', signStyle: 'script', roofSign: true, balcony: true, signSub: 'HOTEL · PLAYA', awning: ['coral', 'white'] });

  // ---------------------------------------------------------------- beach helpers
  function beachPoint(s, frac) {
    const i = ((Math.round(s / track.step) % track.count) + track.count) % track.count;
    const outer = beachData.outerOffset[i];
    if (!outer) return null;
    const w = outer - BEACH_START;
    if (w < 4) return null;
    const f = Math.min(0.93, Math.max(0.04, frac));
    const off = BEACH_START + w * f;
    const x = track.x[i] + track.tz[i] * off;
    const z = track.z[i] - track.tx[i] * off;
    const y = 0.065 - 0.6 * Math.pow(f, 1.22);
    return { x, z, y, off, outer, frac: f, heading: track.heading[i], i };
  }

  // ---------------------------------------------------------------- palms
  function makeFrondGeometry(length, width, droop) {
    const rows = 10;
    const pos = [];
    const uv = [];
    const idx = [];
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const radial = length * (0.1 * t + 0.9 * Math.pow(t, 0.92));
      const height = length * (0.3 * Math.sin(Math.min(1, t * 1.22) * Math.PI * 0.55) - droop * t * t);
      const halfW = width * 0.5 * (0.3 + 0.86 * Math.sin(Math.PI * Math.min(1, t * 1.03)));
      for (let c = -1; c <= 1; c++) {
        const lateral = c * halfW;
        const fold = Math.abs(c) * length * 0.045;
        pos.push(radial, height - fold, lateral);
        uv.push(c * 0.5 + 0.5, t);
      }
      if (i < rows) {
        const a = i * 3;
        idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  const FROND_GEOS = [
    makeFrondGeometry(4.1, 1.75, 0.78),
    makeFrondGeometry(4.4, 1.9, 0.62),
    makeFrondGeometry(3.8, 1.6, 0.9),
  ];
  const frondMats = frondTex.map((tex) => new THREE.MeshStandardMaterial({
    map: tex,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.9,
    metalness: 0,
    color: 0xf2f5e8,
    userData: { castShadow: false, receiveShadow: true },
  }));
  MAT.frondMats = frondMats;

  function addPalm(x, z, scale, seed, baseY = 0) {
    obstacles.push({ x, z, r: 0.62 * scale });
    const prng = TX.mulberry32(seed * 7919 + 17);
    const h = (7.0 + prng() * 1.9) * scale;
    const leanAngle = prng() * Math.PI * 2;
    const lean = h * (0.05 + prng() * 0.15);
    const pts = [];
    for (let k = 0; k <= 7; k++) {
      const t = k / 7;
      pts.push(new THREE.Vector3(x + Math.cos(leanAngle) * lean * t * t, baseY + h * t, z + Math.sin(leanAngle) * lean * t * t));
    }
    for (let k = 0; k < 7; k++) {
      const t = k / 7;
      const t2 = (k + 1) / 7;
      const rA = (0.29 - 0.14 * t) * scale;
      const rB = (0.29 - 0.14 * t2) * scale;
      addCylinderBetween(MAT.bark, pts[k], pts[k + 1], rA, rB, 7);
    }
    const top = pts[pts.length - 1];
    addSphere(MAT.bark, 0.26 * scale, top.x, top.y - 0.08, top.z, null, 1, 1.15, 1, 7);
    const count = 10 + Math.floor(prng() * 3);
    const startYaw = prng() * Math.PI * 2;
    for (let k = 0; k < count; k++) {
      const yaw = startYaw + (k / count) * Math.PI * 2 + (prng() - 0.5) * 0.35;
      const geoIdx = Math.floor(prng() * FROND_GEOS.length) % FROND_GEOS.length;
      const sF = scale * (0.84 + prng() * 0.34);
      const tilt = (prng() - 0.45) * 0.36;
      const m = pre(
        M(top.x, top.y + 0.02, top.z, 0, yaw, 0),
        M(0, 0, 0, 0, 0, tilt, sF, sF, sF)
      );
      batch.add(frondMats[Math.floor(prng() * frondMats.length)], FROND_GEOS[geoIdx], m);
    }
    for (let k = 0; k < 3; k++) {
      const a = prng() * Math.PI * 2;
      addSphere(MAT.coconut, 0.16 * scale, top.x + Math.cos(a) * 0.28 * scale, top.y - 0.28 * scale, top.z + Math.sin(a) * 0.28 * scale, null, 1, 1.05, 1, 7);
    }
  }

  function addPalmAtStation(s, side, absOffset, scale, seed, y = 0.125) {
    const fr = makeFrame(track, s, side, absOffset, y);
    addPalm(fr.x, fr.z, scale, seed, y);
  }

  // A: ocean-side promenade palms
  {
    let seed = 10;
    for (let s = 8; s < 0.168 * L; s += 17.2) {
      if (Math.abs(s - track.startS) < 6.5) continue;
      if (Math.abs(s - (track.startS + 40)) < 15) continue;
      addPalmAtStation(s + rr(-1.5, 1.5), 1, HALF + 2.25 + rr(-0.15, 0.2), rr(0.86, 1.08), seed++, 0.125);
    }
    // A + B: town-side sidewalk palms
    for (let s = track.startS + 9; s < 0.6 * L; s += 25.5) {
      if (Math.abs(s - track.startS) < 7) continue;
      if (Math.abs(s - 0.0645 * L) < 12) continue;
      const inNeon = s / L > 0.3;
      addPalmAtStation(s + rr(-2, 2), -1, HALF + 2.1 + rr(-0.1, 0.2), inNeon ? rr(0.72, 0.9) : rr(0.82, 1.04), seed++, 0.125);
    }
    // C: bay-side promenade palms
    for (let s = 0.62 * L; s < L - 7; s += 18.6) {
      addPalmAtStation(s + rr(-1.8, 1.8), 1, HALF + 1.85 + rr(-0.1, 0.25), rr(0.84, 1.06), seed++, 0.125);
    }
  }

  // Beach palms along the two coastal runs
  {
    let seed = 200;
    for (let s = track.startS + 62; s < 0.16 * L; s += 23.5) {
      const p = beachPoint(s + rr(-4, 4), rr(0.22, 0.5));
      if (p) addPalm(p.x, p.z, rr(0.96, 1.24), seed++, p.y - 0.08);
    }
    for (let s = 0.665 * L; s < L - 10; s += 25.5) {
      const p = beachPoint(s + rr(-4, 4), rr(0.24, 0.54));
      if (p) addPalm(p.x, p.z, rr(0.92, 1.2), seed++, p.y - 0.08);
    }
  }

  // C: park palms on the town side
  {
    let seed = 400;
    for (let s = 0.645 * L; s < 0.855 * L; s += 17.5) {
      const fr = makeFrame(track, s + rr(-3, 3), -1, HALF + WALK + rr(2.2, 13.5), 0.0);
      addPalm(fr.x, fr.z, rr(0.98, 1.34), seed++, 0.0);
    }
    for (let s = 0.888 * L; s < 0.922 * L; s += 15.0) {
      const fr = makeFrame(track, s + rr(-2, 2), -1, HALF + WALK + rr(2.5, 8.5), 0.0);
      addPalm(fr.x, fr.z, rr(0.92, 1.15), seed++, 0.0);
    }
    for (let s = 0.62 * L; s < 0.6 * L + 20; s += 9) {
      const fr = makeFrame(track, s, -1, HALF + WALK + rr(5.5, 9.5), 0.0);
      addPalm(fr.x, fr.z, rr(0.9, 1.2), seed++, 0.0);
    }
  }

  // Foliage clusters along sidewalks, pool and lighthouse
  function addShrub(x, y, z, scale, seed) {
    const sr = TX.mulberry32(seed * 53 + 11);
    const mats = [MAT.hedge, MAT.hedgeLight, MAT.hedge, MAT.hedgeLight];
    const n = 3 + Math.floor(sr() * 3);
    for (let i = 0; i < n; i++) {
      const a = sr() * Math.PI * 2;
      const rad = sr() * 0.7 * scale;
      addSphere(mats[Math.floor(sr() * mats.length)], (0.35 + sr() * 0.35) * scale, x + Math.cos(a) * rad, y + (0.25 + sr() * 0.25) * scale, z + Math.sin(a) * rad, null, 1.15, 0.82, 1.15, 7);
    }
    if (sr() < 0.34) {
      addSphere(WALL.pinkLight, 0.25 * scale, x + (sr() - 0.5) * 0.9 * scale, y + 0.55 * scale, z + (sr() - 0.5) * 0.9 * scale, null, 1.2, 0.8, 1.2, 7);
    }
  }
  {
    let seed = 700;
    for (let s = 20; s < L - 8; s += 13.5) {
      const side = rng() < 0.5 ? 1 : -1;
      if (side > 0 && s > 0.17 * L && s < 0.6 * L) continue;
      const fr = makeFrame(track, s + rr(-3, 3), side, HALF + WALK + rr(0.7, 2.4), 0.03);
      addShrub(fr.x, 0.0, fr.z, rr(0.7, 1.05), seed++);
    }
    const poolFrame = makeFrame(track, 0.0645 * L, -1, HALF + 4.1 + 10.2 + 0.45, 0.03);
    for (let i = -2; i <= 2; i++) {
      const tile = M(0, 0, 0, 0, 0, 0).multiply(poolFrame.matrix);
      const local = M(i * 4.1, 0, 0).premultiply(poolFrame.matrix);
      addShrub(local.elements[12], 0.0, local.elements[14], rr(0.9, 1.15), seed++);
      void tile;
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addShrub(lighthouseCollider.x + Math.cos(a) * 6.4, 0.0, lighthouseCollider.z + Math.sin(a) * 6.4, rr(0.95, 1.3), seed++);
    }
  }

  // ---------------------------------------------------------------- street furniture: benches, bins, hydrants
  function addBench(B) {
    for (const sx of [-1, 1]) {
      addBox(MAT.frameDark, 0.08, 0.44, 0.5, sx * 0.68, 0.34, 0, 0, 0, 0, B);
      addBox(MAT.frameDark, 0.07, 0.86, 0.07, sx * 0.68, 0.61, -0.29, -0.1, 0, 0, B);
      addBox(MAT.frameDark, 0.07, 0.05, 0.56, sx * 0.68, 0.65, 0.0, 0, 0, 0, B);
    }
    for (let i = 0; i < 4; i++) addBox(MAT.wood, 1.68, 0.045, 0.105, 0, 0.49, -0.17 + i * 0.115, 0, 0, 0, B);
    for (let i = 0; i < 3; i++) addBox(MAT.wood, 1.68, 0.115, 0.042, 0, 0.68 + i * 0.13, -0.3 - i * 0.015, -0.1, 0, 0, B);
    addBox(MAT.railDark, 1.72, 0.04, 0.05, 0, 1.03, -0.345, -0.1, 0, 0, B);
  }
  function addLitterBin(B) {
    addCyl(MAT.frameDark, 0.21, 0.25, 0.66, 0, 0.35, 0, 0, 0, 0, B, 12);
    addCyl(MAT.chrome, 0.265, 0.265, 0.045, 0, 0.7, 0, 0, 0, 0, B, 12);
    addCyl(MAT.dark, 0.195, 0.22, 0.05, 0, 0.755, 0, 0, 0, 0, B, 12);
    addSphere(MAT.frameDark, 0.05, 0, 0.8, 0, B, 1, 1, 1, 8);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      addBox(MAT.railDark, 0.03, 0.44, 0.025, Math.cos(a) * 0.235, 0.38, Math.sin(a) * 0.235, 0, -a + Math.PI / 2, 0, B);
    }
  }
  function addHydrant(B) {
    addCyl(TRIM.coral, 0.18, 0.19, 0.08, 0, 0.04, 0, 0, 0, 0, B, 10);
    addCyl(TRIM.coral, 0.105, 0.14, 0.46, 0, 0.3, 0, 0, 0, 0, B, 10);
    addSphere(TRIM.coral, 0.13, 0, 0.57, 0, B, 1, 0.9, 1, 10);
    addCyl(TRIM.coral, 0.07, 0.07, 0.11, 0, 0.68, 0, 0, 0, 0, B, 8);
    addCyl(TRIM.white, 0.03, 0.03, 0.035, 0, 0.75, 0, 0, 0, 0, B, 8);
    for (const sx of [-1, 1]) {
      addCyl(TRIM.coral, 0.06, 0.065, 0.22, sx * 0.14, 0.44, 0, 0, 0, Math.PI / 2, B, 8);
      addCyl(MAT.chrome, 0.05, 0.055, 0.05, sx * 0.265, 0.44, 0, 0, 0, Math.PI / 2, B, 8);
    }
  }
  {
    const benchStations = [];
    for (let s = track.startS + 24; s < 0.6 * L - 8; s += 48) benchStations.push(s);
    for (const t of [0.64, 0.705, 0.78, 0.86, 0.935]) benchStations.push(t * L);
    for (const s of benchStations) {
      const benchFrame = makeFrame(track, s, -1, HALF + 2.25, 0.125);
      obstacles.push({ x: benchFrame.x, z: benchFrame.z, r: 1.15 });
      addBench(benchFrame.matrix);
      const binFrame = makeFrame(track, s + 1.45, -1, HALF + 2.42, 0.125);
      obstacles.push({ x: binFrame.x, z: binFrame.z, r: 0.45 });
      addLitterBin(binFrame.matrix);
    }
    let hydrantIndex = 0;
    for (let s = 80; s < L - 20; s += 96, hydrantIndex++) {
      const side = hydrantIndex % 2 === 0 ? -1 : 1;
      if (side > 0 && s > 0.17 * L && s < 0.6 * L) continue;
      const hydrantFrame = makeFrame(track, s, side, HALF + 0.86, 0.125);
      obstacles.push({ x: hydrantFrame.x, z: hydrantFrame.z, r: 0.4 });
      addHydrant(hydrantFrame.matrix);
    }
  }

  // ---------------------------------------------------------------- beach umbrellas, loungers, lifeguard towers
  const UMBRELLA_MATS = [TRIM.coral, TRIM.white, TRIM.teal, WALL.butter, WALL.pinkLight];
  function addBeachSet(s, frac, seed) {
    const p = beachPoint(s, frac);
    if (!p) return;
    const pr = TX.mulberry32(seed * 97 + 5);
    const heading = track.heading[p.i] + (pr() - 0.5) * 0.8;
    const B = M(p.x, p.y, p.z, 0, heading, 0);
    const uMat = UMBRELLA_MATS[seed % UMBRELLA_MATS.length];
    addCyl(MAT.frameDark, 0.035, 0.045, 2.45, 0, 1.2, 0, 0, 0, 0, B, 6);
    addCone(uMat, 1.55, 0.58, 0, 2.5, 0, 0, 0, 0, B, 14);
    addSphere(uMat, 0.08, 0, 2.82, 0, B, 1, 1, 1, 6);
    for (const sx of [-1, 1]) {
      addBox(MAT.white, 0.72, 0.14, 1.9, sx * 0.95, 0.25, 0.3, 0, sx * 0.06, 0, B);
      addBox(sx > 0 ? TRIM.coral : TRIM.teal, 0.62, 0.08, 1.15, sx * 0.95, 0.35, 0.52, 0, sx * 0.06, 0, B);
      addBox(sx > 0 ? TRIM.coral : TRIM.teal, 0.62, 1.0, 0.09, sx * 0.95, 0.62, -0.58, -0.42, sx * 0.06, 0, B);
    }
    addBox(MAT.wood, 0.5, 0.42, 0.5, 0, 0.22, 1.55, 0, 0.3, 0, B);
  }
  {
    let seed = 1;
    for (let s = track.startS + 8; s < 0.16 * L; s += 22.5) addBeachSet(s + rr(-4, 4), rr(0.55, 0.84), seed++);
    for (let s = 0.665 * L; s < L - 14; s += 28.5) addBeachSet(s + rr(-4, 4), rr(0.55, 0.84), seed++);
  }

  function addLifeguardTower(s, frac, wallKey, trimKey) {
    const p = beachPoint(s, frac);
    if (!p) return;
    const fr = makeFrame(track, s, 1, p.off, p.y);
    const B = fr.matrix;
    const wallMat = WALL[wallKey] || WALL.coral;
    const roofMat = TRIM[trimKey] || TRIM.white;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addCyl(MAT.wood, 0.09, 0.11, 1.6, sx * 1.25, 0.8, sz * 1.1, 0, 0, 0, B, 7);
      }
    }
    addBox(TRIM.white, 3.4, 0.16, 3.0, 0, 1.66, 0, 0, 0, 0, B);
    addBox(wallMat, 2.7, 1.95, 2.25, 0, 2.72, -0.1, 0, 0, 0, B);
    addBox(MAT.windowDark, 1.55, 0.85, 0.08, -0.2, 2.86, 1.04, 0, 0, 0, B);
    addBox(TRIM.white, 1.75, 0.11, 0.14, -0.2, 2.38, 1.08, 0, 0, 0, B);
    addBox(MAT.windowDark, 0.08, 0.85, 1.15, 1.36, 2.86, -0.1, 0, 0, 0, B);
    // wraparound deck railing
    for (const sx of [-1, 1]) addBox(TRIM.white, 0.07, 0.85, 3.0, sx * 1.66, 2.15, 0, 0, 0, 0, B);
    addBox(TRIM.white, 3.4, 0.07, 0.07, 0, 2.55, 1.46, 0, 0, 0, B);
    addBox(TRIM.white, 0.07, 0.07, 2.8, -1.66, 2.55, 0, 0, 0, 0, B);
    addBox(TRIM.white, 0.07, 0.07, 2.8, 1.66, 2.55, 0, 0, 0, 0, B);
    for (const sx of [-1, 0, 1]) {
      addBox(TRIM.white, 0.06, 0.85, 0.06, sx * 1.55, 2.15, 1.46, 0, 0, 0, B);
      addBox(TRIM.white, 0.06, 0.85, 0.06, sx * 1.55, 2.15, -1.46, 0, 0, 0, B);
    }
    addCone(roofMat, 2.25, 1.15, 0, 4.28, -0.1, 0, Math.PI / 4, 0, B, 4);
    addBox(TRIM.coral, 1.0, 0.1, 3.2, 0, 0.9, 2.78, 0.48, 0, 0, B);
    addBox(TRIM.white, 0.08, 0.85, 3.2, -0.5, 1.38, 2.78, 0.48, 0, 0, B);
    addBox(TRIM.white, 0.08, 0.85, 3.2, 0.5, 1.38, 2.78, 0.48, 0, 0, B);
    addCyl(MAT.frameDark, 0.035, 0.04, 2.6, 1.35, 4.9, -0.8, 0, 0, 0, B, 5);
    addBox(wallMat, 0.05, 0.48, 0.95, 1.38, 5.72, -0.36, 0, 0, 0, B);
  }
  addLifeguardTower(track.startS + 74, 0.62, 'coral', 'white');
  addLifeguardTower(0.112 * L, 0.62, 'teal', 'white');
  addLifeguardTower(0.884 * L, 0.6, 'pinkLight', 'white');

  // ---------------------------------------------------------------- giant VICE letters on the beach (ref 01 homage)
  const viceMat = C(0xf2dedf, 0.6, 0.08, { emissive: 0xff8fb8, emissiveIntensity: 0.28 });
  dynamicEmissive.push({ mat: viceMat, dusk: 0.22, night: 0.58 });
  {
    const p = beachPoint(track.startS + 40, 0.12);
    if (p) {
      const G = new THREE.Matrix4().multiplyMatrices(
        M(p.x - 0.6, p.y + 0.05, p.z + 0.6, 0, Math.PI / 2 - 0.95, 0),
        M(0, 0, 0, 0, 0, 0, 1.04, 1.04, 1.04)
      );
      const letterShapes = [];
      {
        const s = new THREE.Shape();
        const pts = [[-2.3, 8.5], [-0.9, 8.5], [0, 5.0], [0.9, 8.5], [2.3, 8.5], [0.86, 0], [-0.86, 0]];
        s.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
        s.closePath();
        letterShapes.push({ shape: s, x: -8.2, w: 4.6 });
      }
      {
        const s = new THREE.Shape();
        s.moveTo(0, 0); s.lineTo(1.5, 0); s.lineTo(1.5, 8.5); s.lineTo(0, 8.5); s.closePath();
        letterShapes.push({ shape: s, x: -3.1, w: 1.5 });
      }
      {
        const s = new THREE.Shape();
        const pts = [[4.4, 8.5], [0, 8.5], [0, 0], [4.4, 0], [4.4, 2.05], [1.9, 2.05], [1.9, 6.45], [4.4, 6.45]];
        s.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
        s.closePath();
        letterShapes.push({ shape: s, x: -1.1, w: 4.4 });
      }
      {
        const s = new THREE.Shape();
        const pts = [[4.2, 8.5], [0, 8.5], [0, 0], [4.2, 0], [4.2, 2.0], [1.9, 2.0], [1.9, 3.45], [3.7, 3.45], [3.7, 5.3], [1.9, 5.3], [1.9, 6.5], [4.2, 6.5]];
        s.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
        s.closePath();
        letterShapes.push({ shape: s, x: 3.8, w: 4.2 });
      }
      for (const ls of letterShapes) {
        const g = new THREE.ExtrudeGeometry(ls.shape, { depth: 1.15, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, curveSegments: 2 });
        g.translate(0, 0, -0.575);
        batch.add(viceMat, g, pre(G, M(ls.x, 0, 0)));
      }
      // rear truss support
      const Bx = (mat, w, h, d, x, y, z, rz = 0) => addBox(mat, w, h, d, x, y, z, 0, 0, rz, G);
      for (const x of [-8.0, -4.6, -2.3, 1.1, 4.2, 7.9]) Bx(MAT.frameDark, 0.22, 8.7, 0.22, x, 4.35, -0.95);
      for (const y of [1.6, 4.3, 6.9]) Bx(MAT.frameDark, 16.6, 0.16, 0.18, -0.1, y, -0.95);
      for (let i = 0; i < 5; i++) {
        Bx(MAT.frameDark, 4.4, 0.13, 0.15, -6.4 + i * 3.2, 3.0, -0.95, 0.55);
        Bx(MAT.frameDark, 4.4, 0.13, 0.15, -6.4 + i * 3.2, 5.6, -0.95, -0.55);
      }
      // warm uplight halos at the base
      for (const lx of [-5.7, 0.0, 5.4]) {
        const pos = new THREE.Vector3(lx, 0.4, 1.6).applyMatrix4(G);
        const mat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffb6d2, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
        const sp = new THREE.Sprite(mat);
        sp.position.copy(pos);
        sp.scale.set(4.6, 3.4, 1);
        root.add(sp);
        extraGlowSprites.push({ sprite: sp, mat, dusk: 0.2, night: 0.55 });
      }
    }
  }

  // ---------------------------------------------------------------- pool light halos
  let poolHaloMat = null;
  if (poolLightPositions.length) {
    poolHaloMat = new THREE.PointsMaterial({
      map: glowTex,
      color: 0x6ff7ff,
      size: 0.95,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const pts = new THREE.Points(new THREE.BufferGeometry().setFromPoints(poolLightPositions), poolHaloMat);
    pts.renderOrder = 3;
    root.add(pts);
  }

  // ---------------------------------------------------------------- overhead cables in the neon district
  {
    const wireVerts = [];
    const addWire = (pts) => {
      for (let i = 0; i < pts.length - 1; i++) {
        wireVerts.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
      }
    };
    const stations = [];
    for (let t = 0.314; t < 0.592; t += 0.031) stations.push(t * L);
    const spanPts = (s, offAlong, offAbs, yBase, sag) => {
      const p = track.sampleAt(s);
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const u = k / 10;
        const lat = THREE.MathUtils.lerp(offAbs, -offAbs, u);
        pts.push(new THREE.Vector3(p.x + p.lx * lat + p.tx * offAlong, yBase - Math.sin(Math.PI * u) * sag, p.z + p.lz * lat + p.tz * offAlong));
      }
      return pts;
    };
    for (const s of stations) {
      const p = track.sampleAt(s);
      for (const side of [1, -1]) {
        const px = p.x + p.lx * side * (HALF + WALK - 0.42);
        const pz = p.z + p.lz * side * (HALF + WALK - 0.42);
        addCyl(MAT.wood, 0.1, 0.16, 8.65, px, 0.125 + 4.32, pz, 0, 0, 0, null, 7);
        addBox(MAT.wood, 0.14, 0.14, 2.3, px, 8.0, pz, 0, p.heading, 0);
        addBox(MAT.frameDark, 0.42, 0.55, 0.42, px, 6.55, pz, 0, p.heading, 0);
        addBox(MAT.frameDark, 0.6, 0.09, 0.14, px, 8.35, pz, 0, p.heading, 0);
      }
      for (const off of [-0.75, 0, 0.75]) {
        addWire(spanPts(s, off, HALF + WALK - 0.42, 8.16, 1.15 + Math.abs(off) * 0.15));
      }
    }
    for (const side of [1, -1]) {
      for (let i = 0; i < stations.length - 1; i++) {
        for (const off of [-0.75, 0.75]) {
          const pts = [];
          for (let k = 0; k <= 6; k++) {
            const u = k / 6;
            const s = THREE.MathUtils.lerp(stations[i], stations[i + 1], u);
            const p = track.sampleAt(s);
            const lat = side * (HALF + WALK - 0.42);
            const sag = Math.sin(Math.PI * u) * 0.55;
            pts.push(new THREE.Vector3(p.x + p.lx * lat + p.tx * off, 8.12 - sag, p.z + p.lz * lat + p.tz * off));
          }
          addWire(pts);
        }
      }
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
    const wires = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x121424, transparent: true, opacity: 0.78 }));
    root.add(wires);
  }

  // ---------------------------------------------------------------- distant skyline across the bay
  {
    const towerMats = [0, 1, 2, 3].map((k) => new THREE.MeshBasicMaterial({ map: TX.createTowerTexture(k + 1), color: 0xffffff, fog: true, userData: { castShadow: false, receiveShadow: false } }));
    addBox(MAT.dark, 420, 0.9, 112, 440, -0.12, 374, 0, 0.0, 0);
    const rngT = TX.mulberry32(606);
    const towers = [];
    for (let i = 0; i < 22; i++) {
      const row = i < 12 ? 0 : 1;
      const x = 262 + (i % 12) * 28 + (rngT() - 0.5) * 10 + row * 14;
      const z = row === 0 ? 338 + rngT() * 14 : 382 + rngT() * 26;
      towers.push({ x, z, w: 13 + rngT() * 10, d: 13 + rngT() * 10, h: 24 + rngT() * 58 + (row === 0 ? 12 : 0) });
    }
    towers.push({ x: 438, z: 378, w: 25, d: 25, h: 104 });
    towers.push({ x: 396, z: 356, w: 20, d: 20, h: 82 });
    towers.push({ x: 500, z: 356, w: 21, d: 21, h: 88 });
    towers.push({ x: 332, z: 358, w: 18, d: 18, h: 70 });
    for (const t of towers) {
      const mat = towerMats[Math.floor(rngT() * towerMats.length)];
      batch.add(mat, UNIT_BOX, M(t.x, -0.2 + t.h / 2, t.z, 0, 0, 0, t.w, t.h, t.d));
      batch.add(MAT.dark, UNIT_BOX, M(t.x, -0.2 + t.h + 1.2, t.z, 0, 0, 0, t.w * 0.45, 2.4, t.d * 0.45));
      if (t.h > 74) batch.add(MAT.frameDark, UNIT_BOX, M(t.x, -0.2 + t.h + 6, t.z, 0, 0, 0, 0.5, 8, 0.5));
    }
  }

  // ---------------------------------------------------------------- sailboats
  const sailboats = [];
  {
    const hullGeo = (() => {
      const s = new THREE.Shape();
      s.moveTo(3.2, 0);
      s.quadraticCurveTo(1.9, 1.0, 1.4, 0.95);
      s.lineTo(-2.4, 0.9);
      s.lineTo(-2.4, -0.9);
      s.lineTo(1.4, -0.95);
      s.quadraticCurveTo(1.9, -1.0, 3.2, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.62, bevelEnabled: false, curveSegments: 4 });
      g.rotateX(-Math.PI / 2);
      return g;
    })();
    const sailGeo = (() => {
      const s = new THREE.Shape();
      s.moveTo(0, 0.8);
      s.quadraticCurveTo(2.4, 2.4, 2.9, 7.4);
      s.lineTo(0, 7.4);
      s.closePath();
      const g = new THREE.ShapeGeometry(s);
      return g;
    })();
    const sailGeo2 = (() => {
      const s = new THREE.Shape();
      s.moveTo(0, 0.9);
      s.lineTo(-2.2, 6.3);
      s.lineTo(0, 7.2);
      s.closePath();
      return new THREE.ShapeGeometry(s);
    })();
    const hullMat = C(0xf0ebe2, 0.7);
    const sailMats = [C(0xfff0dc, 0.85, 0, { side: THREE.DoubleSide }), C(0xffb6a0, 0.85, 0, { side: THREE.DoubleSide }), C(0xf5d36e, 0.85, 0, { side: THREE.DoubleSide })];
    const specs = [
      [-430, -70, 1.25, 0.7, 0],
      [-486, 92, 1.1, -0.4, 1],
      [-412, 205, 0.95, 2.2, 2],
      [352, 292, 1.0, -1.0, 0],
      [-555, 235, 1.15, 1.4, 1],
      [355, 72, 0.9, 2.7, 2],
    ];
    for (const [x, z, sc, ry, mi] of specs) {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(hullGeo, hullMat);
      hull.position.y = -0.1;
      g.add(hull);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 1.84), C(0x2a7f92, 0.6));
      stripe.position.y = 0.27;
      g.add(stripe);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 7.8, 6), C(0xd9d4c8, 0.5, 0.4));
      mast.position.set(0.2, 4.0, 0);
      g.add(mast);
      const sail = new THREE.Mesh(sailGeo, sailMats[mi % sailMats.length]);
      sail.position.set(0.26, 0.3, 0);
      g.add(sail);
      const sail2 = new THREE.Mesh(sailGeo2, sailMats[(mi + 1) % sailMats.length]);
      sail2.position.set(0.14, 0.35, 0);
      g.add(sail2);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.45, 0.95), C(0xf3ede2, 0.7));
      cabin.position.set(-0.9, 0.52, 0);
      g.add(cabin);
      g.position.set(x, -0.48, z);
      g.rotation.y = ry;
      g.scale.setScalar(sc);
      g.userData = { baseY: -0.48, phase: rng() * Math.PI * 2, rot: ry };
      root.add(g);
      sailboats.push(g);
    }
  }

  // ---------------------------------------------------------------- seagulls
  const birds = [];
  {
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.95, 0.08, 0.28, 0.55, 0, -0.3], 3));
    wingGeo.computeVertexNormals();
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x2c2c3e, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      const wl = new THREE.Mesh(wingGeo, birdMat);
      const wr = new THREE.Mesh(wingGeo, birdMat);
      wr.scale.z = -1;
      g.add(wl, wr);
      const r = rr(18, 44);
      const center = i < 5 ? [-250, 0, 70] : [150, 0, 150];
      g.userData = { wl, wr, cx: center[0] + rr(-19, 19), cz: center[2] + rr(-22, 22), y: rr(15, 27), r, speed: rr(0.1, 0.2) * (i % 2 === 0 ? 1 : -1), phase: rng() * Math.PI * 2, flap: rr(4.5, 6.5) };
      g.scale.setScalar(rr(1.1, 1.8));
      root.add(g);
      birds.push(g);
    }
  }

  // ---------------------------------------------------------------- checkpoint gates
  const gates = [];
  function addCheckpointGate(cp, idx) {
    const p = track.sampleAt(cp.s);
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.heading;
    root.add(g);
    const pOffset = BARRIER_OFFSET + 0.62;
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x15182d, roughness: 0.5, metalness: 0.45 });
    const stripMat = new THREE.MeshStandardMaterial({ color: 0x4a7bb5, emissive: 0x2a5fc0, emissiveIntensity: 0.7, roughness: 0.35, metalness: 0.15, toneMapped: true });
    const unit = UNIT_BOX;
    const addPart = (mat, sx, sy, sz, x, y, z) => {
      const m = new THREE.Mesh(unit, mat);
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    for (const side of [-1, 1]) {
      addPart(baseMat, 0.5, 6.0, 0.62, side * pOffset, 3.12, 0);
      addPart(stripMat, 0.11, 4.74, 0.07, side * pOffset, 3.14, -0.33);
      addPart(stripMat, 0.07, 4.66, 0.1, side * (pOffset - 0.27), 3.14, 0);
      addPart(MAT.lampGlobe, 0.62, 0.16, 0.78, side * pOffset, 6.22, 0);
    }
    addPart(baseMat, pOffset * 2 + 0.5, 0.52, 0.58, 0, 5.62, 0);
    addPart(stripMat, pOffset * 2 - 2.0, 0.07, 0.08, 0, 5.25, -0.33);
    addPart(stripMat, pOffset * 2 - 2.8, 0.055, 0.07, 0, 5.97, -0.2);
    const tex = TX.createBannerTexture(`CHECKPOINT 0${idx + 1}`, track.zones[track.zoneAt(cp.s)].en, track.zones[track.zoneAt(cp.s)].color);
    const bannerMat = new THREE.MeshBasicMaterial({ map: tex, transparent: false, side: THREE.DoubleSide, toneMapped: false, color: 0xffffff });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 2.2), bannerMat);
    banner.position.set(0, 5.62, -0.36);
    banner.rotation.y = Math.PI;
    g.add(banner);

    const marker = new THREE.Group();
    marker.position.set(0, 7.55, 0);
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xffcf70, toneMapped: false });
    const coneGeo = new THREE.ConeGeometry(0.46, 0.92, 4);
    const cone = new THREE.Mesh(coneGeo, markerMat);
    cone.rotation.z = Math.PI;
    cone.rotation.y = Math.PI / 4;
    marker.add(cone);
    const spriteMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffb347, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(3.8, 3.8, 1);
    sprite.position.set(0, 0.25, 0);
    marker.add(sprite);
    marker.visible = false;
    g.add(marker);

    gates.push({ idx, group: g, stripMat, bannerMat, marker, markerMat, spriteMat, active: false, passed: false, s: cp.s });
  }
  const startGroup = new THREE.Group();
  const startLights = [];
  if (withRaceProps) {
    track.checkpoints.forEach((cp, i) => addCheckpointGate(cp, i));

    // ---------------------------------------------------------------- start / finish gantry
    const p = track.sampleAt(track.startS);
    startGroup.position.set(p.x, 0, p.z);
    startGroup.rotation.y = p.heading;
    root.add(startGroup);
    const pOffset = BARRIER_OFFSET + 0.92;
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x15182d, roughness: 0.48, metalness: 0.5 });
    const addPart = (mat, w, h, d, x, y, z) => {
      const m = new THREE.Mesh(UNIT_BOX, mat);
      m.scale.set(w, h, d);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      startGroup.add(m);
      return m;
    };
    for (const side of [-1, 1]) {
      addPart(baseMat, 0.64, 6.9, 0.74, side * pOffset, 3.57, 0);
      addPart(MAT.neonCyan, 0.1, 5.65, 0.08, side * pOffset, 3.55, -0.4);
      addPart(MAT.neonPink, 0.08, 5.56, 0.1, side * (pOffset - 0.35), 3.55, 0);
      addPart(MAT.lampGlobe, 0.8, 0.18, 0.92, side * pOffset, 7.06, 0);
    }
    addPart(baseMat, pOffset * 2 + 0.68, 0.62, 0.7, 0, 4.96, 0);
    addPart(MAT.neonPink, pOffset * 2 - 4.4, 0.075, 0.08, 0, 4.62, -0.4);
    addPart(MAT.neonCyan, pOffset * 2 - 5.0, 0.06, 0.08, 0, 5.34, -0.4);
    // light bridge on top
    addPart(baseMat, 4.4, 0.3, 0.5, 0, 6.52, -0.3);
    for (const x of [-1.25, 0, 1.25]) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x6b5432, toneMapped: false });
      const lampMesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), mat);
      lampMesh.position.set(x, 6.28, -0.55);
      startGroup.add(lampMesh);
      startLights.push(mat);
    }
    const tex = TX.createBannerTexture('VICE COAST', 'START  ·  FINISH  ·  LAP TIMING', '#ff5fb2');
    const bannerMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 2.2), bannerMat);
    banner.position.set(0, 4.96, -0.42);
    banner.rotation.y = Math.PI;
    startGroup.add(banner);
    // pennant string under the light bridge
    const flagMats = [MAT.neonPink, MAT.neonCyan, MAT.neonAmber];
    for (let i = 0; i < 6; i++) {
      const tri = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 3), flagMats[i % 3]);
      tri.position.set(-3.0 + i * 1.2, 6.15, -0.55);
      tri.rotation.x = Math.PI;
      tri.scale.z = 0.22;
      startGroup.add(tri);
    }
  }
  function setStartLights(state) {
    for (const mat of startLights) {
      if (state === 'go') mat.color.setHex(0x4dff9b);
      else if (state === 'count') mat.color.setHex(0xff3d57);
      else mat.color.setHex(0x6b5432);
    }
  }
  setStartLights('idle');

  // ---------------------------------------------------------------- finalize static batches
  for (const m of Object.values(arrowMats)) m.userData.renderOrder = 1;
  if (MAT.lampPool) MAT.lampPool.userData.renderOrder = 2;
  batch.build(root);

  // ---------------------------------------------------------------- environment + lights setup
  const envMaps = createEnvironmentMaps(renderer);
  scene.environment = envMaps.dusk;
  scene.environmentIntensity = 0.86;
  scene.add(fill.target);

  const refs = {
    targetNight: 0,
    nightT: 0,
    elapsed: 0,
    startLightState: 'idle',
    lampPositions,
    gates,
  };
  const shadeDusk = new THREE.Vector3(SUN_DIR.x, SHADE_SHIFT, SUN_DIR.z).normalize();
  const shadeNight = new THREE.Vector3(0.42, 0.48, -0.55).normalize();
  const shadeDir = new THREE.Vector3();
  const tmpColor = new THREE.Color();
  const tmpColor2 = new THREE.Color();

  function setMode(mode) {
    refs.targetNight = mode === 'night' ? 1 : 0;
  }
  function toggleMode() {
    refs.targetNight = refs.targetNight > 0.5 ? 0 : 1;
    return refs.targetNight > 0.5 ? 'night' : 'dusk';
  }
  function setCheckpointProgress(nextIndex, enabled = true) {
    for (const g of gates) {
      g.active = enabled && g.idx === nextIndex;
      g.passed = enabled && g.idx < nextIndex;
    }
  }
  setCheckpointProgress(0, false);

  function update(dt, camera, elapsed, carPos, carForward) {
    refs.elapsed = elapsed;
    const skyState = sky.update(dt, refs.targetNight, camera, elapsed);
    const t = skyState.nightT;
    refs.nightT = t;

    if (scene.fog) {
      scene.fog.color.copy(skyState.fogColor);
      scene.fog.density = skyState.fogDensity;
    }
    renderer.toneMappingExposure = skyState.exposure;
    hemi.color.copy(skyState.hemiSky);
    hemi.groundColor.copy(skyState.hemiGround);
    hemi.intensity = skyState.hemiIntensity;
    sun.color.copy(skyState.sunColor);
    sun.intensity = skyState.sunIntensity;

    shadeDir.copy(shadeDusk).lerp(shadeNight, t).normalize();
    const cx = carPos ? carPos.x : 0;
    const cz = carPos ? carPos.z : 0;
    const fx = carForward ? carForward.x : 1;
    const fz = carForward ? carForward.z : 0;
    sun.position.set(cx + shadeDir.x * 130, shadeDir.y * 130, cz + shadeDir.z * 130);
    sun.target.position.set(cx + fx * 8, 1.2, cz + fz * 8);
    sun.target.updateMatrixWorld();
    fill.position.set(cx + 60, 55, cz - 42);
    fill.target.position.set(cx + fx * 8, 0, cz + fz * 8);
    fill.target.updateMatrixWorld();
    fill.intensity = THREE.MathUtils.lerp(0.3, 0.16, t);

    scene.environment = t > 0.5 ? envMaps.night : envMaps.dusk;
    scene.environmentIntensity = THREE.MathUtils.lerp(0.86, 0.36, t);

    for (const e of dynamicEmissive) {
      e.mat.emissiveIntensity = THREE.MathUtils.lerp(e.dusk, e.night, t);
    }
    for (const e of dynamicBasic) {
      e.mat.color.copy(e.duskColor).lerp(e.nightColor, t);
    }
    for (const mm of muralMats) {
      mm.emissiveIntensity = THREE.MathUtils.lerp(0.08, 0.36, t);
    }
    for (const sm of signMeshes) {
      sm.material.color.setScalar(THREE.MathUtils.lerp(0.86, 1.0, t));
    }

    if (MAT.foam.map) MAT.foam.map.offset.y = -elapsed * 0.115;
    for (let i = 0; i < foamLayers.length; i++) {
      const fl = foamLayers[i];
      const wash = 0.52 + 0.48 * Math.sin(elapsed * 1.12 - fl.spec.phase);
      fl.mat.opacity = fl.spec.alpha * (0.36 + 0.64 * wash) * (1 - 0.26 * t);
      fl.mat.color.setRGB(1.0 - 0.24 * t, 0.97 - 0.24 * t, 0.93 - 0.12 * t);
    }
    if (MAT.lampHaloMat) {
      MAT.lampHaloMat.opacity = THREE.MathUtils.lerp(0.24, 0.92, t);
      MAT.lampHaloMat.size = THREE.MathUtils.lerp(1.8, 2.7, t);
      MAT.lampHaloMat.color.setRGB(1.0, THREE.MathUtils.lerp(0.72, 0.86, t), THREE.MathUtils.lerp(0.42, 0.66, t));
    }
    if (MAT.lampPool) {
      MAT.lampPool.opacity = THREE.MathUtils.lerp(0.12, 0.62, t);
    }
    if (poolHaloMat) {
      poolHaloMat.opacity = THREE.MathUtils.lerp(0.55, 1.0, t);
    }
    for (const eg of extraGlowSprites) {
      eg.mat.opacity = THREE.MathUtils.lerp(eg.dusk, eg.night, t);
    }

    // nearest street-lamp point lights travel with the car
    if (lampPositions.length) {
      const sorted = lampPositions
        .map((p, i) => ({ i, d: (p.x - cx) * (p.x - cx) + (p.z - cz) * (p.z - cz) }))
        .sort((a, b) => a.d - b.d);
      const intensity = THREE.MathUtils.lerp(18, 145, t);
      for (let i = 0; i < lampPointLights.length; i++) {
        const pl = lampPointLights[i];
        const target = sorted[i % sorted.length];
        const lp = target ? lampPositions[target.i] : null;
        if (lp) pl.position.copy(lp);
        pl.intensity = intensity;
        pl.color.setRGB(1.0, THREE.MathUtils.lerp(0.74, 0.8, t), THREE.MathUtils.lerp(0.48, 0.58, t));
      }
    }

    // checkpoint gate visuals
    for (const g of gates) {
      if (g.active) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.4 - g.idx * 0.9);
        g.stripMat.color.setRGB(1.0, 0.82, 0.44);
        g.stripMat.emissive.setHex(0xff8a20);
        g.stripMat.emissiveIntensity = THREE.MathUtils.lerp(2.0, 4.0, t) + pulse * 0.8;
        g.bannerMat.color.setScalar(1.0);
        g.marker.visible = true;
        g.marker.rotation.y += dt * 2.6;
        g.marker.position.y = 7.6 + Math.sin(elapsed * 2.8 + g.idx) * 0.18;
        g.markerMat.color.setHex(0xffc85a);
        g.spriteMat.opacity = THREE.MathUtils.lerp(0.55, 0.95, t) * (0.8 + 0.2 * pulse);
        g.spriteMat.color.setHex(0xffb347);
      } else if (g.passed) {
        g.stripMat.color.setRGB(0.36, 0.78, 0.62);
        g.stripMat.emissive.setHex(0x1fb489);
        g.stripMat.emissiveIntensity = THREE.MathUtils.lerp(0.55, 1.15, t);
        g.bannerMat.color.setScalar(0.58);
        g.marker.visible = false;
        g.spriteMat.opacity = 0;
      } else {
        g.stripMat.color.setRGB(0.32, 0.47, 0.82);
        g.stripMat.emissive.setHex(0x2c5fc2);
        g.stripMat.emissiveIntensity = THREE.MathUtils.lerp(0.5, 0.95, t);
        g.bannerMat.color.setScalar(0.72);
        g.marker.visible = false;
        g.spriteMat.opacity = 0;
      }
    }

    for (const b of sailboats) {
      const u = b.userData;
      b.position.y = u.baseY + Math.sin(elapsed * 0.7 + u.phase) * 0.1;
      b.rotation.z = Math.sin(elapsed * 0.62 + u.phase) * 0.045;
      b.rotation.x = Math.cos(elapsed * 0.5 + u.phase) * 0.028;
      b.rotation.y = u.rot + Math.sin(elapsed * 0.13 + u.phase) * 0.05;
    }
    for (const b of birds) {
      const u = b.userData;
      const a = u.phase + elapsed * u.speed;
      const x = u.cx + Math.cos(a) * u.r;
      const z = u.cz + Math.sin(a) * u.r;
      b.position.set(x, u.y + Math.sin(elapsed * 0.9 + u.phase) * 1.6, z);
      const vx = -Math.sin(a) * u.speed;
      const vz = Math.cos(a) * u.speed;
      b.rotation.y = Math.atan2(vx, vz);
      b.rotation.z = -Math.sign(u.speed) * 0.18;
      const flap = Math.sin(elapsed * u.flap + u.phase) * 0.55;
      u.wr.scale.x = 1;
      u.wr.scale.z = 1;
      u.wl.scale.x = -1;
      u.wr.rotation.z = flap;
      u.wl.rotation.z = -flap;
    }
    void tmpColor;
    void tmpColor2;
    return { nightT: t };
  }

  return {
    root,
    refs,
    setMode,
    toggleMode,
    setCheckpointProgress,
    setStartLights,
    update,
    gates,
    startGroup,
    lighthouseCollider,
    lampPositions,
    obstacles,
    beachPoint,
    material: MAT,
  };
}
