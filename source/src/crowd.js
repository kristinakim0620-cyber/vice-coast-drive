import * as THREE from 'three';
import { ROAD_HALF_WIDTH, SIDEWALK_WIDTH } from './track.js';
import { createCharacterKit, makeLook } from './peopleModel.js';

const PIVOT_Y = 0.95;
const PED_COUNT = 180;
const GROUND_Y = 0.125;
const PED_RADIUS = 0.34;
const GRAVITY = 9.81;
const MIN_LAT = 9.0;
const MAX_LAT = 10.12;
const OBSTACLE_PAD = 0.38;

const SCREAMS = {
  zh: ['啊——!', '快跑!!', '救命啊!', 'NOOO!', 'WAAAH!', '别过来!'],
  en: ['AAAH!', 'RUN!!', 'HELP!', 'NOOO!', 'WAAAH!', 'GET AWAY!'],
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function angleDelta(to, from) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Local points relative to the pelvis pivot, used to keep tumbling bodies above the pavement.
const FLOOR_POINTS = [
  [0, 0.78, 0],
  [0.13, -0.9, 0],
  [-0.13, -0.9, 0],
  [0.5, 0.6, 0.2],
  [-0.5, 0.6, 0.2],
  [0.24, 0.12, 0.2],
  [-0.24, 0.12, 0.2],
];

function createScreamTexture(text, accent) {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.save();
  ctx.translate(192, 68);
  ctx.rotate((Math.random() - 0.5) * 0.07);
  ctx.fillStyle = 'rgba(255, 250, 238, 0.96)';
  ctx.strokeStyle = '#1a1026';
  ctx.lineWidth = 9;
  ctx.beginPath();
  const w = 166;
  const h = 49;
  const r = 22;
  ctx.moveTo(-w + r, -h);
  ctx.lineTo(w - r, -h);
  ctx.quadraticCurveTo(w, -h, w, -h + r);
  ctx.lineTo(w, h - r);
  ctx.quadraticCurveTo(w, h, w - r, h);
  ctx.lineTo(-24, h);
  ctx.lineTo(-52, h + 34);
  ctx.lineTo(-46, h);
  ctx.lineTo(-w + r, h);
  ctx.quadraticCurveTo(-w, h, -w, h - r);
  ctx.lineTo(-w, -h + r);
  ctx.quadraticCurveTo(-w, -h, -w + r, -h);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.font = '900 54px "Avenir Next Condensed", "Arial Narrow", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#1a1026';
  ctx.strokeText(text, 0, 1);
  ctx.fillStyle = accent;
  ctx.fillText(text, 0, 1);
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

export function createCrowd(scene, track, options = {}) {
  const L = track.length;
  const obstacles = options.obstacles || [];
  const startS = options.startS ?? track.startS;
  const gridS = options.gridS ?? track.gridS;
  const count = Math.min(PED_COUNT, options.count || PED_COUNT);
  const rng = mulberry32(19860615);
  const rr = (a, b) => a + (b - a) * rng();
  const pick = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];

  const group = new THREE.Group();
  group.name = 'crowd';
  scene.add(group);

  // ------------------------------------------------------------ scream bubbles
  let currentLang = options.lang === 'en' ? 'en' : 'zh';
  const bubbleTexturesByLang = {
    zh: SCREAMS.zh.map((text, i) => createScreamTexture(text, i % 2 === 0 ? '#ff3f6c' : '#1a2a78')),
    en: SCREAMS.en.map((text, i) => createScreamTexture(text, i % 2 === 0 ? '#ff3f6c' : '#1a2a78')),
  };
  const bubblePool = [];
  const BUBBLES = 18;
  for (let i = 0; i < BUBBLES; i++) {
    const mat = new THREE.SpriteMaterial({
      map: bubbleTexturesByLang[currentLang][i % 6],
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.9, 0.8, 1);
    sprite.visible = false;
    sprite.renderOrder = 6;
    group.add(sprite);
    bubblePool.push({ sprite, mat });
  }

  // ------------------------------------------------------------ spawn points
  const points = [];
  const isClear = (x, z, pad) => {
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const dx = x - o.x;
      const dz = z - o.z;
      const min = o.r + pad;
      if (dx * dx + dz * dz < min * min) return false;
    }
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz < 0.72 * 0.72) return false;
    }
    return true;
  };
  const tryPoint = (s, side, latMin, latMax) => {
    const p = track.sampleAt(((s % L) + L) % L);
    const latAbs = rr(latMin, latMax);
    const lat = side * latAbs;
    const x = p.x + p.lx * lat;
    const z = p.z + p.lz * lat;
    if (!isClear(x, z, OBSTACLE_PAD)) return false;
    const dirX = -side * p.lx;
    const dirZ = -side * p.lz;
    points.push({
      s: ((s % L) + L) % L,
      lat,
      x,
      z,
      lx: p.lx,
      lz: p.lz,
      yaw: Math.atan2(dirX, dirZ) + rr(-0.28, 0.28),
    });
    return true;
  };
  const addCluster = (sCenter, side, target, spread = 2.4, latMin = MIN_LAT, latMax = MAX_LAT) => {
    let placed = 0;
    let tries = 0;
    while (placed < target && tries < target * 28) {
      tries++;
      if (tryPoint(sCenter + rr(-spread, spread), side, latMin, latMax)) placed++;
    }
    return placed;
  };

  // Cluster layout: raw numbers for smash mode, a sparser even spread for normal-mode spectators.
  const startClusters = Math.max(0, options.startClusters ?? 9);
  const startClusterSize = Math.max(1, options.startClusterSize ?? 4);
  const startSpacing = options.startSpacing ?? 11.5;
  const startSpread = options.startSpread ?? 2.3;
  const restClusters = Math.max(0, options.restClusters ?? 48);
  const restClusterSize = Math.max(1, options.restClusterSize ?? 3);
  const restOffset = options.restStartOffset ?? 128;
  const restStart = gridS + restOffset;
  const restSpan = Math.max(60, L - restOffset - 14);
  const restSpread = options.restSpread ?? 2.5;
  for (let i = 0; i < startClusters && points.length < count; i++) {
    addCluster(gridS + 13 + i * startSpacing, i % 2 === 0 ? 1 : -1, Math.min(startClusterSize, count - points.length), startSpread, MIN_LAT, MAX_LAT - 0.1);
  }
  for (let i = 0; i < restClusters && points.length < count; i++) {
    const s = restStart + (i / restClusters) * restSpan;
    addCluster(s, i % 2 === 0 ? 1 : -1, Math.min(restClusterSize, count - points.length), restSpread);
  }
  // Fill any gaps caused by obstacles, spread evenly around the remaining loop.
  let fillGuard = 0;
  while (points.length < count && fillGuard++ < 200) {
    const s = rr(0, L);
    const side = rng() < 0.5 ? 1 : -1;
    tryPoint(s, side, MIN_LAT, MAX_LAT);
  }
  const pedCount = Math.min(count, points.length);
  points.length = pedCount;

  // ------------------------------------------------------------ pedestrians
  const peds = [];
  for (let i = 0; i < pedCount; i++) {
    const p = points[i];
    const look = makeLook(rng, { beach: false });
    peds.push({
      id: i,
      look,
      initS: p.s,
      initLat: p.lat,
      initX: p.x,
      initZ: p.z,
      initYaw: p.yaw,
      s: p.s,
      lat: p.lat,
      x: p.x,
      z: p.z,
      yawCurrent: p.yaw,
      baseYaw: p.yaw,
      groundY: GROUND_Y,
      scale: look.build.height,
      phase: rr(0, Math.PI * 2),
      cheerFreq: rr(2.2, 3.3),
      style: i % 3,
      fleeSpeed: rr(4.6, 6.3),
      state: 'cheer',
      stateT: 0,
      screamT: 0,
      cheerBoost: 0,
      fleeDelay: 0,
      fleeT: 0,
      fleeDur: 1,
      startX: p.x,
      startZ: p.z,
      targetX: p.x,
      targetZ: p.z,
      targetS: p.s,
      targetLat: p.lat,
      cowerT: 0,
      pos: new THREE.Vector3(p.x, GROUND_Y + PIVOT_Y, p.z),
      vel: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      angVel: new THREE.Vector3(),
      origin: new THREE.Vector3(p.x, GROUND_Y, p.z),
      lastIndex: 0,
      flightDist: 0,
      hitSpeedKmh: 0,
      restT: 0,
      downT: 0,
      ragdollT: 0,
      finalDistance: 0,
      settling: false,
      landYaw: p.yaw,
      rollSign: 1,
    });
  }
  for (const p of peds) {
    p.lastIndex = Math.floor((p.s / L) * track.count) % track.count;
  }

  const kit = createCharacterKit(group, Math.max(1, pedCount));
  for (let i = 0; i < pedCount; i++) kit.setLook(i, peds[i].look);

  // ------------------------------------------------------------ simulation state
  const stats = {
    hits: 0,
    maxDistance: 0,
    totalDistance: 0,
    lastDistance: 0,
    lastSpeedKmh: 0,
    fleeing: 0,
    ragdolls: 0,
    down: 0,
  };
  let prevCarX = null;
  let prevCarZ = null;
  let lastHitTime = -10;

  // scratch objects
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const tmpQuat2 = new THREE.Quaternion();
  const tmpVec = new THREE.Vector3();
  const tmpVec2 = new THREE.Vector3();
  const tmpAxis = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();
  const tmpPos = new THREE.Vector3();
  const mRoot = new THREE.Matrix4();
  const mPart = new THREE.Matrix4();
  const mWorld = new THREE.Matrix4();
  const mPivot = new THREE.Matrix4().makeTranslation(0, -PIVOT_Y, 0);
  const qLimb = new THREE.Quaternion();
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vShoulderL = new THREE.Vector3(0.235, 1.31, 0);
  const vShoulderR = new THREE.Vector3(-0.235, 1.31, 0);
  const vHipL = new THREE.Vector3(0.105, 0.82, 0);
  const vHipR = new THREE.Vector3(-0.105, 0.82, 0);
  const vHandL = new THREE.Vector3();
  const vHandR = new THREE.Vector3();
  const vFootL = new THREE.Vector3();
  const vFootR = new THREE.Vector3();
  const vTorsoPos = new THREE.Vector3();
  const vHeadPos = new THREE.Vector3();
  const vHairPos = new THREE.Vector3();
  const vPivotPos = new THREE.Vector3();
  const screamers = [];

  function faceRoadYaw(ped) {
    const p = track.sampleAt(ped.s);
    const side = Math.sign(ped.lat) || 1;
    return Math.atan2(-side * p.lx, -side * p.lz);
  }

  function triggerFlee(ped, car, vx, vz, delay = 0) {
    if (ped.state === 'ragdoll' || ped.state === 'down') return;
    const p = track.sampleAt(ped.s);
    const along = vx * p.tx + vz * p.tz;
    const dirS = along >= 0 ? 1 : -1;
    const runDist = rr(7.5, 12.5);
    const targetS = (((ped.s + dirS * runDist) % L) + L) % L;
    const latAbs = Math.min(MAX_LAT, Math.max(Math.abs(ped.lat) + rr(0.12, 0.7), MIN_LAT - 0.05));
    const targetLat = Math.sign(ped.lat || 1) * latAbs;
    const tp = track.sampleAt(targetS);
    const targetX = tp.x + tp.lx * targetLat;
    const targetZ = tp.z + tp.lz * targetLat;
    const dist = Math.hypot(targetX - ped.x, targetZ - ped.z);
    ped.state = 'flee';
    ped.stateT = 0;
    ped.fleeDelay = delay;
    ped.fleeT = 0;
    ped.fleeDur = Math.max(0.65, (dist / ped.fleeSpeed) * 1.24);
    ped.startX = ped.x;
    ped.startZ = ped.z;
    ped.targetX = targetX;
    ped.targetZ = targetZ;
    ped.targetS = targetS;
    ped.targetLat = targetLat;
    ped.screamT = Math.max(ped.screamT, rr(1.15, 1.75));
  }

  function shouldPanic(ped, car, speed, fwdX, fwdZ, dist, dx, dz) {
    if (speed < 2.0 || dist > 30) return false;
    if (dist < 6.3 && speed > 2.6) return true;
    const along = dx * fwdX + dz * fwdZ;
    if (along < -0.8) return false;
    const lateral = Math.abs(dx * fwdZ - dz * fwdX);
    const ttc = Math.max(0, along) / Math.max(speed, 0.1);
    const horizon = 1.35 + Math.min(1.05, speed * 0.03);
    const reach = 2.75 + speed * 0.065;
    return ttc < horizon && lateral < reach;
  }

  function launchPed(ped, car, fwdX, fwdZ, latSide, atX, atZ, elapsed) {
    const speed = Math.abs(car.v);
    const sideX = Math.cos(car.heading);
    const sideZ = -Math.sin(car.heading);
    const rx = atX - car.x;
    const rz = atZ - car.z;
    let lvx = fwdX * car.v * 0.78 + sideX * latSide * (1.2 + speed * 0.16) + rx * 0.18;
    let lvz = fwdZ * car.v * 0.78 + sideZ * latSide * (1.2 + speed * 0.16) + rz * 0.18;
    const vh = Math.min(21, 1.8 + speed * 0.5);
    const hl = Math.hypot(lvx, lvz) || 1;
    lvx = (lvx / hl) * vh;
    lvz = (lvz / hl) * vh;
    const vy = Math.min(8.2, 2.25 + speed * 0.155);

    ped.state = 'ragdoll';
    ped.stateT = 0;
    ped.ragdollT = 0;
    ped.restT = 0;
    ped.downT = 0;
    ped.x = atX;
    ped.z = atZ;
    ped.pos.set(atX, ped.groundY + PIVOT_Y * ped.scale, atZ);
    ped.origin.set(atX, ped.groundY, atZ);
    ped.vel.set(lvx, vy, lvz);
    ped.quat.setFromEuler(tmpEuler.set(0, ped.yawCurrent, 0));
    ped.angVel.set(sideX * latSide, (rng() - 0.5) * 1.1, sideZ * latSide).normalize().multiplyScalar(2.8 + speed * 0.16 + rng() * 2.2);
    ped.angVel.x += (rng() - 0.5) * 2.2;
    ped.angVel.z += (rng() - 0.5) * 2.2;
    ped.screamT = Math.max(ped.screamT, 0.75);
    ped.flightDist = 0;
    ped.hitSpeedKmh = speed * 3.6;
    ped.finalDistance = 0;
    ped.settling = false;
    ped.landYaw = ped.yawCurrent + (rng() - 0.5) * 1.1;
    ped.rollSign = rng() < 0.5 ? -1 : 1;
    ped.lastIndex = Math.floor((ped.s / L) * track.count) % track.count;

    stats.hits += 1;
    stats.lastSpeedKmh = speed * 3.6;
    stats.lastDistance = 0;
    lastHitTime = elapsed;
    car.v *= 1 - Math.min(0.075, 0.006 + speed * 0.0011);
    return { id: ped.id, x: atX, z: atZ, speedKmh: Math.round(speed * 3.6), vx: lvx, vz: lvz, vy };
  }

  function respawnPed(ped, car) {
    let chosen = null;
    for (let tries = 0; tries < 36; tries++) {
      const cand = points[Math.floor(rng() * pedCount)];
      const dCar = Math.hypot(cand.x - car.x, cand.z - car.z);
      if (dCar < 48) continue;
      let free = true;
      for (let j = 0; j < peds.length; j++) {
        const other = peds[j];
        if (other === ped || other.state === 'down') continue;
        const dx = other.x - cand.x;
        const dz = other.z - cand.z;
        if (dx * dx + dz * dz < 0.62 * 0.62) {
          free = false;
          break;
        }
      }
      if (!free) continue;
      chosen = cand;
      break;
    }
    if (!chosen) chosen = points[ped.id % pedCount];
    ped.initS = chosen.s;
    ped.initLat = chosen.lat;
    ped.initX = chosen.x;
    ped.initZ = chosen.z;
    ped.initYaw = chosen.yaw;
    ped.s = chosen.s;
    ped.lat = chosen.lat;
    ped.x = chosen.x;
    ped.z = chosen.z;
    ped.baseYaw = chosen.yaw;
    ped.yawCurrent = chosen.yaw;
    ped.state = 'cheer';
    ped.stateT = 0;
    ped.screamT = 0;
    ped.fleeT = 0;
    ped.cowerT = 0;
    ped.restT = 0;
    ped.downT = 0;
    ped.ragdollT = 0;
    ped.settling = false;
    ped.vel.set(0, 0, 0);
    ped.angVel.set(0, 0, 0);
    ped.quat.identity();
    ped.lastIndex = Math.floor((ped.s / L) * track.count) % track.count;
  }

  function ragdollFloorOffset(quat, scale) {
    let minY = Infinity;
    for (let i = 0; i < FLOOR_POINTS.length; i++) {
      const p = FLOOR_POINTS[i];
      const y = tmpVec.set(p[0], p[1], p[2]).applyQuaternion(quat).y;
      if (y < minY) minY = y;
    }
    return 0.075 - minY * scale;
  }

  function updateRagdoll(ped, dt, car) {
    ped.ragdollT += dt;
    ped.vel.y -= GRAVITY * dt;
    const drag = Math.exp(-0.12 * dt);
    ped.vel.x *= drag;
    ped.vel.z *= drag;
    ped.pos.x += ped.vel.x * dt;
    ped.pos.y += ped.vel.y * dt;
    ped.pos.z += ped.vel.z * dt;

    const wl = ped.angVel.length();
    if (wl > 1e-4) {
      tmpAxis.copy(ped.angVel).multiplyScalar(1 / wl);
      tmpQuat.setFromAxisAngle(tmpAxis, wl * dt);
      ped.quat.premultiply(tmpQuat).normalize();
    }

    const proj = track.nearest(ped.pos.x, ped.pos.z, ped.lastIndex, 96);
    ped.lastIndex = proj.index;
    if (proj.lat < -10.9) {
      const corr = -10.9 - proj.lat;
      ped.pos.x += proj.lx * corr;
      ped.pos.z += proj.lz * corr;
      const vn = ped.vel.x * proj.lx + ped.vel.z * proj.lz;
      if (vn < 0) {
        ped.vel.x -= 1.35 * vn * proj.lx;
        ped.vel.z -= 1.35 * vn * proj.lz;
        ped.vel.x *= 0.62;
        ped.vel.z *= 0.62;
        ped.angVel.multiplyScalar(0.72);
      }
    } else if (proj.lat > 23) {
      const corr = proj.lat - 23;
      ped.pos.x -= proj.lx * corr;
      ped.pos.z -= proj.lz * corr;
      const vn = ped.vel.x * proj.lx + ped.vel.z * proj.lz;
      if (vn > 0) {
        ped.vel.x -= 1.3 * vn * proj.lx;
        ped.vel.z -= 1.3 * vn * proj.lz;
      }
    }

    const groundY = Math.abs(proj.lat) > ROAD_HALF_WIDTH + 0.04 ? 0.125 : 0.03;
    let floorY = groundY + ragdollFloorOffset(ped.quat, ped.scale);
    if (ped.pos.y < floorY) {
      ped.pos.y = floorY;
      if (ped.vel.y < -1.4) {
        ped.vel.y = -ped.vel.y * 0.34;
        ped.vel.x *= 0.72;
        ped.vel.z *= 0.72;
        ped.angVel.multiplyScalar(0.66);
      } else {
        ped.vel.y = 0;
      }
      const friction = Math.exp(-dt * (ped.vel.y > 0.3 ? 0.45 : 3.1));
      ped.vel.x *= friction;
      ped.vel.z *= friction;
      ped.angVel.multiplyScalar(Math.exp(-dt * 2.3));
    }

    const grounded = ped.pos.y <= floorY + 0.02 && ped.vel.y <= 0.25;
    if (grounded && !ped.settling && ped.vel.length() < 3.0) ped.settling = true;
    if (ped.settling) {
      tmpQuat.setFromEuler(tmpEuler.set(ped.rollSign * Math.PI * 0.5, ped.landYaw, 0, 'YXZ'));
      ped.quat.slerp(tmpQuat, Math.min(1, dt * 3.8));
      ped.angVel.multiplyScalar(Math.exp(-dt * 6.5));
      floorY = groundY + ragdollFloorOffset(ped.quat, ped.scale);
      ped.pos.y = floorY;
      ped.vel.y = 0;
    }

    const dist = Math.hypot(ped.pos.x - ped.origin.x, ped.pos.z - ped.origin.z);
    if (dist > ped.flightDist) {
      ped.flightDist = dist;
      if (ped.flightDist > stats.maxDistance) stats.maxDistance = ped.flightDist;
      stats.lastDistance = ped.flightDist;
    }

    const speed = ped.vel.length();
    if (ped.pos.y <= floorY + 0.015 && speed < 0.6 && ped.angVel.length() < 0.65) ped.restT += dt;
    else ped.restT = 0;
    if (ped.restT > 0.95) {
      ped.state = 'down';
      ped.stateT = 0;
      ped.downT = 0;
      ped.finalDistance = ped.flightDist;
      stats.totalDistance += ped.flightDist;
    }
    void car;
  }

  function updatePose(ped, elapsed) {
    const s = ped.scale;
    const isRagdoll = ped.state === 'ragdoll' || ped.state === 'down';
    let bob = 0;
    let leanX = 0;
    let rollZ = 0;
    let crouch = 1;

    if (isRagdoll) {
      mRoot.compose(ped.pos, ped.quat, tmpScale.set(s, s, s));
      mRoot.multiply(mPivot);
    } else {
      if (ped.state === 'cheer') {
        const t = elapsed * ped.cheerFreq + ped.phase;
        const boost = ped.cheerBoost;
        const waveAmp = 0.11 + boost * 0.09;
        bob = Math.abs(Math.sin(t * 1.65)) * (0.035 + boost * 0.08);
        rollZ = Math.sin(t * 0.95) * 0.05;
        leanX = -0.035;
        vHandL.set(0.36 + waveAmp * Math.sin(t * 2.8 + 0.5), 1.88 + (0.12 + boost * 0.08) * Math.sin(t * 2.8), 0.06 + 0.06 * Math.cos(t * 2.1));
        vHandR.set(-0.36 + waveAmp * Math.sin(t * 2.8 + 2.5), 1.86 + (0.12 + boost * 0.08) * Math.sin(t * 2.8 + 1.9), 0.05 - 0.06 * Math.cos(t * 2.1));
        vFootL.set(0.125, 0.085, 0);
        vFootR.set(-0.125, 0.085, 0);
      } else if (ped.state === 'flee') {
        const t = elapsed * (9.5 + ped.fleeSpeed * 0.65) + ped.phase;
        const stride = Math.sin(t);
        const moving = ped.fleeT > 0;
        bob = moving ? Math.abs(Math.sin(t)) * 0.055 : 0.025 + 0.02 * Math.abs(Math.sin(t * 1.5));
        leanX = 0.17;
        rollZ = Math.sin(t) * 0.055;
        vHandL.set(0.34 + 0.13 * Math.sin(t * 1.4), 1.88 + 0.13 * Math.sin(t + 0.6), 0.05 + 0.15 * stride);
        vHandR.set(-0.34 + 0.13 * Math.sin(t * 1.2 + 1.7), 1.86 + 0.13 * Math.cos(t * 0.9), 0.05 - 0.15 * stride);
        const swing = moving ? stride : 0;
        vFootL.set(0.125, 0.085 + Math.max(0, swing) * 0.24, swing * 0.33);
        vFootR.set(-0.125, 0.085 + Math.max(0, -swing) * 0.24, -swing * 0.33);
      } else {
        const tremble = Math.sin(elapsed * 27 + ped.phase) * 0.012;
        crouch = 0.87;
        leanX = 0.06 + tremble;
        rollZ = Math.sin(elapsed * 31 + ped.phase * 2) * 0.025;
        vHandL.set(0.18, 1.66, 0.1);
        vHandR.set(-0.18, 1.66, 0.1);
        vFootL.set(0.13, 0.085, 0);
        vFootR.set(-0.13, 0.085, 0);
      }
      tmpQuat.setFromEuler(tmpEuler.set(leanX, ped.yawCurrent, rollZ, 'YXZ'));
      mRoot.compose(tmpPos.set(ped.x, ped.groundY + bob, ped.z), tmpQuat, tmpScale.set(s, s * crouch, s));
    }

    if (isRagdoll) {
      const t = elapsed * 9.5 + ped.phase;
      const fl = Math.sin(t);
      const fr = Math.sin(t * 1.17 + 2.1);
      vHandL.set(0.48 + 0.22 * fl, 1.55 + 0.18 * fr, 0.24 + 0.2 * fl);
      vHandR.set(-0.48 + 0.22 * fr, 1.6 + 0.18 * fl, 0.1 - 0.2 * fr);
      vFootL.set(0.28 + 0.16 * fl, 0.2 + 0.12 * fr, 0.18 + 0.12 * fl);
      vFootR.set(-0.28 + 0.16 * fr, 0.2 + 0.12 * fl, -0.1 - 0.12 * fr);
    }

    let headPitch = 0;
    let headRoll = 0;
    if (ped.state === 'cower') headPitch = 0.14;
    else if (isRagdoll) {
      headPitch = Math.sin(elapsed * 6.2 + ped.phase) * 0.25;
      headRoll = Math.sin(elapsed * 5.1 + ped.phase * 1.7) * 0.2;
    }
    kit.pose(ped.id, mRoot, { handL: vHandL, handR: vHandR, footL: vFootL, footR: vFootR, headPitch, headRoll });
  }

  function updateBubbles(elapsed, car) {
    screamers.length = 0;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (p.screamT > 0) {
        p.distToCar = Math.hypot(p.x - car.x, p.z - car.z);
        screamers.push(p);
      }
    }
    if (screamers.length > 1) screamers.sort((a, b) => a.distToCar - b.distToCar);
    const max = Math.min(BUBBLES, screamers.length);
    for (let i = 0; i < BUBBLES; i++) {
      const b = bubblePool[i];
      if (i < max) {
        const p = screamers[i];
        const distFade = p.distToCar > 42 ? Math.max(0, 1 - (p.distToCar - 42) / 10) : 1;
        b.sprite.visible = true;
        b.sprite.position.set(p.x, p.groundY + 2.1 + 0.08 * Math.sin(elapsed * 13 + p.id), p.z);
        b.mat.opacity = Math.min(1, p.screamT * 2.4) * distFade;
      } else if (b.sprite.visible) {
        b.sprite.visible = false;
        b.mat.opacity = 0;
      }
    }
  }

  // ------------------------------------------------------------ main update
  function update(dt, elapsed, car, interactive = true) {
    if (dt <= 0) return [];
    const hits = [];
    const speed = Math.abs(car.v);
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    const dirSign = car.v < 0 ? -1 : 1;
    const fwdX = fx * dirSign;
    const fwdZ = fz * dirSign;
    const vx = fx * car.v;
    const vz = fz * car.v;
    let fleeing = 0;
    let ragdolls = 0;
    let down = 0;

    if (interactive && speed > 2.0) {
      const newlyPanicked = [];
      for (let i = 0; i < peds.length; i++) {
        const p = peds[i];
        if (p.state !== 'cheer' && p.state !== 'cower') continue;
        const dx = p.x - car.x;
        const dz = p.z - car.z;
        const dist = Math.hypot(dx, dz);
        if (!shouldPanic(p, car, speed, fwdX, fwdZ, dist, dx, dz)) continue;
        triggerFlee(p, car, vx, vz, 0);
        newlyPanicked.push(p);
      }
      if (newlyPanicked.length) {
        for (let i = 0; i < peds.length; i++) {
          const p = peds[i];
          if (p.state !== 'cheer' && p.state !== 'cower') continue;
          const dc = Math.hypot(p.x - car.x, p.z - car.z);
          if (dc > 30) continue;
          for (let j = 0; j < newlyPanicked.length; j++) {
            const q = newlyPanicked[j];
            if (q === p) continue;
            const dx = p.x - q.x;
            const dz = p.z - q.z;
            if (dx * dx + dz * dz < 6.2 * 6.2) {
              triggerFlee(p, car, vx, vz, rr(0.02, 0.26));
              break;
            }
          }
        }
      }
    }

    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (p.screamT > 0) p.screamT = Math.max(0, p.screamT - dt);
      p.cheerBoost = 0;

      if (p.state === 'cheer') {
        const dx = car.x - p.x;
        const dz = car.z - p.z;
        const dist = Math.hypot(dx, dz);
        p.cheerBoost = Math.max(0, 1 - dist / 24);
        const targetYaw = dist < 30 ? Math.atan2(dx, dz) : p.baseYaw;
        p.yawCurrent += angleDelta(targetYaw, p.yawCurrent) * Math.min(1, dt * 3.8);
      } else if (p.state === 'flee') {
        if (p.fleeDelay > 0) {
          p.fleeDelay -= dt;
        } else {
          p.fleeT += dt / p.fleeDur;
        }
        const t = Math.min(1, Math.max(0, p.fleeT));
        const e = t * t * (3 - 2 * t);
        p.x = p.startX + (p.targetX - p.startX) * e;
        p.z = p.startZ + (p.targetZ - p.startZ) * e;
        const movingYaw = Math.atan2(p.targetX - p.startX, p.targetZ - p.startZ);
        p.yawCurrent += angleDelta(movingYaw, p.yawCurrent) * Math.min(1, dt * 8);
        if (t >= 1) {
          p.s = p.targetS;
          p.lat = p.targetLat;
          p.x = p.targetX;
          p.z = p.targetZ;
          p.state = 'cower';
          p.stateT = 0;
          p.cowerT = rr(2.2, 4.4);
        }
      } else if (p.state === 'cower') {
        p.stateT += dt;
        p.cowerT -= dt;
        const dx = car.x - p.x;
        const dz = car.z - p.z;
        const dist = Math.hypot(dx, dz);
        const yawToCar = Math.atan2(dx, dz);
        p.yawCurrent += angleDelta(yawToCar, p.yawCurrent) * Math.min(1, dt * 4);
        if (p.cowerT <= 0 && dist > 15) {
          p.state = 'cheer';
          p.baseYaw = faceRoadYaw(p);
          p.yawCurrent = p.baseYaw;
        }
      } else if (p.state === 'ragdoll') {
        updateRagdoll(p, dt, car);
      } else if (p.state === 'down') {
        p.downT += dt;
        p.stateT += dt;
        const dc = Math.hypot(p.pos.x - car.x, p.pos.z - car.z);
        if ((p.downT > 3.4 && dc > 14) || p.downT > 7.5) respawnPed(p, car);
      }
    }

    if (interactive && prevCarX !== null && speed > 0.6) {
      const moved = Math.hypot(car.x - prevCarX, car.z - prevCarZ);
      const sweep = moved > 0.02 && moved < 4 ? 3 : 1;
      for (let i = 0; i < peds.length; i++) {
        const p = peds[i];
        if (p.state === 'ragdoll' || p.state === 'down') continue;
        const px = p.x;
        const pz = p.z;
        if (Math.abs(px - car.x) > 12 || Math.abs(pz - car.z) > 12) continue;
        for (let k = 1; k <= sweep; k++) {
          const cx = sweep === 1 ? car.x : prevCarX + (car.x - prevCarX) * (k / sweep);
          const cz = sweep === 1 ? car.z : prevCarZ + (car.z - prevCarZ) * (k / sweep);
          const dx = px - cx;
          const dz = pz - cz;
          const u = dx * fx + dz * fz;
          const w = dx * Math.cos(car.heading) - dz * Math.sin(car.heading);
          const cu = clamp(u, -2.36, 2.36);
          const cw = clamp(w, -0.98, 0.98);
          const du = u - cu;
          const dw = w - cw;
          if (du * du + dw * dw < PED_RADIUS * PED_RADIUS) {
            const latSide = Math.abs(w) > 0.05 ? Math.sign(w) : rng() < 0.5 ? -1 : 1;
            const hit = launchPed(p, car, fwdX, fwdZ, latSide, px, pz, elapsed);
            hits.push(hit);
            break;
          }
        }
      }
    }

    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (p.state === 'flee') fleeing++;
      else if (p.state === 'ragdoll') ragdolls++;
      else if (p.state === 'down') down++;
      updatePose(p, elapsed);
    }
    kit.endFrame();
    updateBubbles(elapsed, car);

    stats.fleeing = fleeing;
    stats.ragdolls = ragdolls;
    stats.down = down;
    prevCarX = car.x;
    prevCarZ = car.z;
    void lastHitTime;
    return hits;
  }

  function clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }

  function reset() {
    stats.hits = 0;
    stats.maxDistance = 0;
    stats.totalDistance = 0;
    stats.lastDistance = 0;
    stats.lastSpeedKmh = 0;
    stats.fleeing = 0;
    stats.ragdolls = 0;
    stats.down = 0;
    prevCarX = null;
    prevCarZ = null;
    for (const p of peds) {
      p.s = p.initS;
      p.lat = p.initLat;
      p.x = p.initX;
      p.z = p.initZ;
      p.baseYaw = p.initYaw;
      p.yawCurrent = p.initYaw;
      p.state = 'cheer';
      p.stateT = 0;
      p.screamT = 0;
      p.cheerBoost = 0;
      p.fleeDelay = 0;
      p.fleeT = 0;
      p.cowerT = 0;
      p.restT = 0;
      p.downT = 0;
      p.ragdollT = 0;
      p.flightDist = 0;
      p.finalDistance = 0;
      p.vel.set(0, 0, 0);
      p.angVel.set(0, 0, 0);
      p.quat.identity();
      p.pos.set(p.x, GROUND_Y + PIVOT_Y, p.z);
      p.origin.set(p.x, GROUND_Y, p.z);
      p.lastIndex = Math.floor((p.s / L) * track.count) % track.count;
    }
    for (const b of bubblePool) {
      b.sprite.visible = false;
      b.mat.opacity = 0;
    }
  }

  function getStats() {
    return {
      hits: stats.hits,
      maxDistance: Number(stats.maxDistance.toFixed(2)),
      totalDistance: Number(stats.totalDistance.toFixed(2)),
      lastDistance: Number(stats.lastDistance.toFixed(2)),
      lastSpeedKmh: Math.round(stats.lastSpeedKmh),
      fleeing: stats.fleeing,
      ragdolls: stats.ragdolls,
      down: stats.down,
      peds: pedCount,
    };
  }

  function setLanguage(lang) {
    currentLang = lang === 'en' ? 'en' : 'zh';
    bubblePool.forEach((b, i) => {
      const tex = bubbleTexturesByLang[currentLang][i % 6];
      if (b.mat.map !== tex) {
        b.mat.map = tex;
        b.mat.needsUpdate = true;
      }
    });
  }

  return {
    group,
    peds,
    count: pedCount,
    update,
    reset,
    getStats,
    triggerFlee,
    setLanguage,
    _stats: stats,
  };
}
