import * as THREE from 'three';

export const ROAD_HALF_WIDTH = 7.5;
export const SIDEWALK_WIDTH = 3.4;
export const BARRIER_OFFSET = 7.5 + 0.62;
export const WALL_LIMIT = ROAD_HALF_WIDTH - 0.95;
export const SAMPLE_COUNT = 1600;
export const ROAD_TEXTURE_LENGTH = 16;
export const WORLD_SCALE = 1.12;

export const ZONES = [
  { id: 'A', start: 0.0, end: 0.3, name: '海滨大道', enName: 'Ocean Boulevard', en: 'OCEAN BOULEVARD', color: '#ffb36b' },
  { id: 'B', start: 0.3, end: 0.6, name: '霓虹街区', enName: 'Neon District', en: 'NEON DISTRICT', color: '#ff62b6' },
  { id: 'C', start: 0.6, end: 1.0, name: '滨水回程', enName: 'Bayway Return', en: 'BAYWAY RETURN', color: '#56e0d2' },
];

export const CHECKPOINT_FRACTIONS = [0.15, 0.29, 0.43, 0.56, 0.69, 0.84];
export const START_FRACTION = 0.022;
export const GRID_BACK = 9;

const ROUTE_POINTS = [
  [-252, 126],
  [-254, 58],
  [-266, 0],
  [-278, -58],
  [-270, -108],
  [-248, -146],
  [-210, -174],
  [-160, -186],
  [-102, -194],
  [-42, -198],
  [22, -198],
  [82, -186],
  [134, -158],
  [174, -112],
  [194, -58],
  [202, 0],
  [200, 58],
  [180, 112],
  [140, 154],
  [88, 180],
  [32, 190],
  [-24, 186],
  [-74, 196],
  [-122, 208],
  [-166, 200],
  [-204, 178],
  [-238, 156],
];

function wrapS(s, length) {
  return ((s % length) + length) % length;
}

export function wrapDelta(a, length) {
  return ((a + length * 1.5) % length) - length * 0.5;
}

export function angleDiff(a, b) {
  let d = (a - b + Math.PI) % (Math.PI * 2);
  if (d < 0) d += Math.PI * 2;
  return d - Math.PI;
}

export class Track {
  constructor() {
    const pts = ROUTE_POINTS.map(([x, z]) => new THREE.Vector3(x * WORLD_SCALE, 0, z * WORLD_SCALE));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
    this.length = this.curve.getLength();
    this.count = SAMPLE_COUNT;
    this.step = this.length / this.count;

    this.x = new Float32Array(this.count);
    this.z = new Float32Array(this.count);
    this.tx = new Float32Array(this.count);
    this.tz = new Float32Array(this.count);
    this.heading = new Float32Array(this.count);
    this.curvature = new Float32Array(this.count);

    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < this.count; i++) {
      const t = i / this.count;
      const p = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t).setY(0).normalize();
      this.x[i] = p.x;
      this.z[i] = p.z;
      this.tx[i] = tan.x;
      this.tz[i] = tan.z;
      this.heading[i] = Math.atan2(tan.x, tan.z);
    }

    for (let i = 0; i < this.count; i++) {
      const a = this.heading[(i - 3 + this.count) % this.count];
      const b = this.heading[(i + 3) % this.count];
      const d = angleDiff(b, a);
      this.curvature[i] = d / (6 * this.step);
    }

    this.startS = START_FRACTION * this.length;
    this.gridS = wrapS(this.startS - GRID_BACK, this.length);

    this.checkpoints = CHECKPOINT_FRACTIONS.map((fraction, i) => {
      const s = fraction * this.length;
      const sample = this.sampleAt(s);
      return {
        index: i,
        s,
        fraction,
        x: sample.x,
        z: sample.z,
        heading: sample.heading,
        tx: sample.tx,
        tz: sample.tz,
      };
    });

    this.zones = ZONES.map((zone) => ({
      ...zone,
      startS: zone.start * this.length,
      endS: zone.end * this.length,
    }));
    void up;
  }

  normS(s) {
    return wrapS(s, this.length);
  }

  sampleAt(s) {
    const ss = wrapS(s, this.length);
    const f = (ss / this.length) * this.count;
    const i = Math.floor(f) % this.count;
    const j = (i + 1) % this.count;
    const t = f - Math.floor(f);
    let tx = this.tx[i] + (this.tx[j] - this.tx[i]) * t;
    let tz = this.tz[i] + (this.tz[j] - this.tz[i]) * t;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    return {
      x: this.x[i] + (this.x[j] - this.x[i]) * t,
      z: this.z[i] + (this.z[j] - this.z[i]) * t,
      tx,
      tz,
      lx: tz,
      lz: -tx,
      heading: Math.atan2(tx, tz),
    };
  }

  poseAt(s, lat = 0) {
    const p = this.sampleAt(s);
    return {
      x: p.x + p.lx * lat,
      z: p.z + p.lz * lat,
      heading: p.heading,
      s: wrapS(s, this.length),
      tx: p.tx,
      tz: p.tz,
      lx: p.lx,
      lz: p.lz,
    };
  }

  worldPoint(s, offset = 0, y = 0) {
    const p = this.sampleAt(s);
    return new THREE.Vector3(p.x + p.lx * offset, y, p.z + p.lz * offset);
  }

  zoneAt(s) {
    const t = wrapS(s, this.length) / this.length;
    if (t < 0.3) return 0;
    if (t < 0.6) return 1;
    return 2;
  }

  zoneAtNormalized(t) {
    if (t < 0.3) return 0;
    if (t < 0.6) return 1;
    return 2;
  }

  curvatureAt(s) {
    const idx = Math.floor(wrapS(s, this.length) / this.length * this.count) % this.count;
    return this.curvature[idx];
  }

  averageCurvature(s, span = 24) {
    let sum = 0;
    const n = 12;
    for (let i = 0; i < n; i++) {
      sum += Math.abs(this.curvatureAt(s + (i / (n - 1)) * span));
    }
    return sum / n;
  }

  nearest(x, z, hintIndex = null, window = 46) {
    let best = null;
    const n = this.count;
    let startI = 0;
    let endI = n - 1;
    let wrapMode = false;
    if (hintIndex !== null && hintIndex >= 0) {
      startI = hintIndex - window;
      endI = hintIndex + window;
      wrapMode = true;
    }
    let bestD2 = Infinity;
    for (let k = startI; k <= endI; k++) {
      const i = wrapMode ? ((k % n) + n) % n : k;
      const j = (i + 1) % n;
      const ax = this.x[i];
      const az = this.z[i];
      const bx = this.x[j];
      const bz = this.z[j];
      const abx = bx - ax;
      const abz = bz - az;
      const apx = x - ax;
      const apz = z - az;
      const ab2 = abx * abx + abz * abz || 1;
      let t = (apx * abx + apz * abz) / ab2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + abx * t;
      const pz = az + abz * t;
      const dx = x - px;
      const dz = z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        const i2 = (i + 1) % n;
        let tx = this.tx[i] + (this.tx[i2] - this.tx[i]) * t;
        let tz = this.tz[i] + (this.tz[i2] - this.tz[i]) * t;
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl;
        tz /= tl;
        const lx = tz;
        const lz = -tx;
        best = {
          index: i,
          s: wrapS(i * this.step + t * this.step, this.length),
          cx: px,
          cz: pz,
          tx,
          tz,
          lx,
          lz,
          lat: dx * lx + dz * lz,
          dist: Math.sqrt(d2),
        };
      }
    }
    return best;
  }
}
