import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createCharacterKit, makeLook } from './peopleModel.js';

const PIVOT_Y = 0.95;
const GRAVITY = 9.81;
const BALL_RADIUS = 0.22;
const TOWELS = ['#ff6f91', '#2fc6c0', '#ffd166', '#8f7cff', '#ff8a4c', '#6fd3ff', '#f5f1e6', '#ff5a7c', '#57d4a0'];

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

function createBallTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const cols = ['#ff3f5c', '#fff7e8', '#2fc6c0', '#fff7e8', '#ffd166', '#fff7e8'];
  const w = c.width / cols.length;
  for (let i = 0; i < cols.length; i++) {
    ctx.fillStyle = cols[i];
    ctx.fillRect(i * w, 0, w + 1, c.height);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(0, 0, c.width, 10);
  ctx.fillRect(0, c.height - 10, c.width, 10);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createBeachLife(scene, track, options = {}) {
  const beachPoint = options.beachPoint;
  const obstacles = options.obstacles || [];
  const startS = options.startS ?? track.startS;
  const L = track.length;
  const group = new THREE.Group();
  group.name = 'beach-life';
  scene.add(group);

  if (typeof beachPoint !== 'function') {
    return { group, count: 0, update() {}, getStats: () => ({ people: 0, sunbathers: 0, players: 0, balls: 0, towels: 0 }) };
  }

  const rng = mulberry32(19860704);
  const rr = (a, b) => a + (b - a) * rng();
  const pick = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];
  const TAU = Math.PI * 2;

  const ballGroups = [];
  const sunGroups = [];
  const centers = [];
  const farFromGroups = (c, minDist) => {
    for (const g of centers) {
      if (Math.hypot(g.x - c.x, g.z - c.z) < minDist) return false;
    }
    return true;
  };
  const frameAt = (p) => {
    const h = p.heading;
    return { tx: Math.sin(h), tz: Math.cos(h), lx: Math.cos(h), lz: -Math.sin(h) };
  };
  const clearOfProps = (x, z, pad) => {
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const dx = x - o.x;
      const dz = z - o.z;
      const min = o.r + pad;
      if (dx * dx + dz * dz < min * min) return false;
    }
    return true;
  };

  const addBallGroup = (s, frac) => {
    for (const df of [0, -0.05, 0.05, -0.09]) {
      const c = beachPoint(s, frac + df);
      if (!c || !farFromGroups(c, 9) || !clearOfProps(c.x, c.z, 3.2)) continue;
      const f = frameAt(c);
      const radius = rr(2.3, 2.9);
      const rot = rr(0, TAU);
      const g = { center: c, frame: f, players: [], ball: null };
      for (let i = 0; i < 3; i++) {
        const ang = rot + (i * TAU) / 3;
        const along = Math.cos(ang) * radius;
        const out = Math.sin(ang) * radius * 0.82;
        const px = c.x + f.tx * along + f.lx * out;
        const pz = c.z + f.tz * along + f.lz * out;
        g.players.push({
          x: px,
          z: pz,
          groundY: c.y - out * 0.014,
          yaw: Math.atan2(c.x - px, c.z - pz),
          scale: rr(0.92, 1.06),
          phase: rr(0, TAU),
          reach: 0,
          puff: 0,
          style: i,
        });
      }
      ballGroups.push(g);
      centers.push(c);
      return true;
    }
    return false;
  };

  const addSunGroup = (s, frac, count, spreadOut = 1) => {
    for (const df of [0, -0.05, 0.05, 0.08]) {
      const c = beachPoint(s, frac + df);
      if (!c || !farFromGroups(c, 7.5) || !clearOfProps(c.x, c.z, 2.2)) continue;
      const f = frameAt(c);
      const g = { center: c, frame: f, people: [], towels: [] };
      const n = Math.max(1, count);
      const offsets = n === 1 ? [[0, 0]] : n === 2 ? [[-1.2, 0.1], [1.2, 0.5]] : [[-2.4, 0.2], [0, 0.75 * spreadOut], [2.4, 0.4]];
      for (let i = 0; i < n; i++) {
        const [along, out] = offsets[i % offsets.length];
        const tx = c.x + f.tx * along + f.lx * out;
        const tz = c.z + f.tz * along + f.lz * out;
        if (!clearOfProps(tx, tz, 1.15)) continue;
        const ty = c.y - out * 0.015;
        const headToSea = Math.atan2(-f.lx, -f.lz);
        const yaw = headToSea + rr(-0.32, 0.32) + (rng() < 0.2 ? Math.PI : 0) + (rng() < 0.22 ? Math.PI * 0.5 : 0);
        const scale = rr(0.9, 1.06);
        const feetX = Math.sin(yaw) * 0.86 * scale;
        const feetZ = Math.cos(yaw) * 0.86 * scale;
        g.towels.push({ x: tx, z: tz, y: ty + 0.018, yaw, scale });
        g.people.push({
          x: tx + feetX,
          z: tz + feetZ,
          groundY: ty + 0.02,
          yaw,
          scale,
          phase: rr(0, TAU),
          breathe: rr(0.75, 1.25),
          armFreq: rr(0.65, 1.15),
          style: rng() < 0.34 ? 1 : 0,
        });
      }
      sunGroups.push(g);
      centers.push(c);
      return true;
    }
    return false;
  };

  // Zone A (start beach) and zone C (bayfront beach) gathering spots.
  addBallGroup(startS + 55, 0.43);
  addSunGroup(startS + 27, 0.48, 2);
  addSunGroup(startS + 88, 0.45, 3);
  addBallGroup(startS + 124, 0.44);
  addSunGroup(startS + 160, 0.47, 2);
  addSunGroup(startS + 198, 0.43, 3);
  addBallGroup(startS + 230, 0.45);
  addSunGroup(0.658 * L, 0.45, 2);
  addBallGroup(0.7 * L, 0.46);
  addSunGroup(0.742 * L, 0.43, 3);
  addSunGroup(0.785 * L, 0.48, 2);
  addBallGroup(0.832 * L, 0.44);
  addSunGroup(0.872 * L, 0.46, 3);
  addSunGroup(0.91 * L, 0.43, 2);
  addBallGroup(0.948 * L, 0.45);
  addSunGroup(0.982 * L, 0.46, 2);

  // ------------------------------------------------------------ instanced people
  const peds = [];
  const towels = [];
  for (const g of ballGroups) {
    g.players.forEach((pl, idx) => {
      const ped = {
        kind: 'player',
        group: g,
        playerIndex: idx,
        x: pl.x,
        z: pl.z,
        groundY: pl.groundY,
        yaw: pl.yaw,
        scale: pl.scale,
        phase: pl.phase,
        look: makeLook(rng, { beach: true }),
        puff: 0,
      };
      pl.ped = ped;
      peds.push(ped);
    });
  }
  for (const g of sunGroups) {
    for (const t of g.towels) {
      towels.push({ x: t.x, z: t.z, y: t.y, yaw: t.yaw, scale: t.scale, color: pick(TOWELS) });
    }
    g.people.forEach((pl) => {
      peds.push({
        kind: 'sunbathe',
        group: g,
        x: pl.x,
        z: pl.z,
        groundY: pl.groundY,
        yaw: pl.yaw,
        scale: pl.scale,
        phase: pl.phase,
        breathe: pl.breathe,
        armFreq: pl.armFreq,
        style: pl.style,
        look: makeLook(rng, { beach: true, sunbather: true }),
      });
    });
  }

  const capacity = Math.max(1, peds.length);
  peds.forEach((p, i) => {
    p.id = i;
  });
  const kit = createCharacterKit(group, capacity);
  peds.forEach((p, i) => kit.setLook(i, p.look));

  const makeInstanced = (geo, mat, count, dynamic = true) => {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    if (dynamic) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
    return mesh;
  };
  const towelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0 });
  const towelGeo = new RoundedBoxGeometry(1, 1, 1, 1, 0.06);
  const towelMesh = makeInstanced(towelGeo, towelMat, Math.max(1, towels.length), false);
  const ballMat = new THREE.MeshStandardMaterial({ map: createBallTexture(), roughness: 0.52, metalness: 0.02 });
  const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 16, 12);
  const ballMesh = makeInstanced(ballGeo, ballMat, Math.max(1, ballGroups.length));

  const color = new THREE.Color();
  const zeroMat = new THREE.Matrix4().compose(new THREE.Vector3(0, -60, 0), new THREE.Quaternion(), new THREE.Vector3(0, 0, 0));

  // Static towels
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const qLie = new THREE.Quaternion();
  const qTmp = new THREE.Quaternion();
  const tmpPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();
  const mRoot = new THREE.Matrix4();
  const mPart = new THREE.Matrix4();
  const vHandL = new THREE.Vector3();
  const vHandR = new THREE.Vector3();
  const vFootL = new THREE.Vector3();
  const vFootR = new THREE.Vector3();

  towels.forEach((t, i) => {
    tmpQuat.setFromEuler(tmpEuler.set(0, t.yaw, 0));
    tmpPos.set(t.x, t.y, t.z);
    tmpScale.set(0.96 * t.scale, 0.045, 1.95 * t.scale);
    mPart.compose(tmpPos, tmpQuat, tmpScale);
    towelMesh.setMatrixAt(i, mPart);
    towelMesh.setColorAt(i, color.set(t.color));
  });
  if (towelMesh.instanceColor) towelMesh.instanceColor.needsUpdate = true;
  towelMesh.instanceMatrix.needsUpdate = true;
  for (let i = towels.length; i < towelMesh.count; i++) towelMesh.setMatrixAt(i, zeroMat);

  // ------------------------------------------------------------ beach balls
  const handTarget = (pl) => {
    const fx = Math.sin(pl.yaw) * 0.2;
    const fz = Math.cos(pl.yaw) * 0.2;
    return new THREE.Vector3(pl.x + fx, pl.groundY + 1.72 + pl.puff * 0.2, pl.z + fz);
  };
  const launchBall = (g, fromIdx, toIdx) => {
    const b = g.ball;
    const target = handTarget(g.players[toIdx]);
    const T = rr(0.95, 1.26);
    b.from = fromIdx;
    b.target = toIdx;
    b.flightT = 0;
    b.flightDur = T;
    const dx = target.x - b.pos.x;
    const dy = target.y - b.pos.y;
    const dz = target.z - b.pos.z;
    b.vel.set(dx / T, (dy + 0.5 * GRAVITY * T * T) / T, dz / T);
    b.spinAxis.set(rr(-1, 1), rr(-0.35, 0.35), rr(-1, 1)).normalize();
    b.spinRate = rr(4.5, 9);
  };
  for (let i = 0; i < ballMesh.count; i++) ballMesh.setMatrixAt(i, zeroMat);
  ballGroups.forEach((g) => {
    const first = g.players[0];
    const start = handTarget(first);
    g.ball = {
      pos: start.clone(),
      vel: new THREE.Vector3(),
      from: -1,
      target: 1,
      flightT: 0,
      flightDur: 1,
      spinAxis: new THREE.Vector3(1, 0, 0),
      spinAngle: rr(0, TAU),
      spinRate: 6,
      quat: new THREE.Quaternion(),
    };
    launchBall(g, 0, 1);
  });

  const qBall = new THREE.Quaternion();
  const updateBalls = (dt) => {
    for (let i = 0; i < ballGroups.length; i++) {
      const g = ballGroups[i];
      const b = g.ball;
      b.vel.y -= GRAVITY * dt;
      b.pos.addScaledVector(b.vel, dt);
      b.flightT += dt;
      b.spinAngle += b.spinRate * dt;
      const target = handTarget(g.players[b.target]);
      if (b.flightT >= b.flightDur || b.pos.distanceToSquared(target) < 0.17) {
        const receiver = b.target;
        const next = (receiver + 1 + Math.floor(rng() * 2)) % 3;
        b.pos.copy(target);
        launchBall(g, receiver, next);
      }
      qBall.setFromAxisAngle(b.spinAxis, b.spinAngle);
      mPart.compose(b.pos, qBall, tmpScale.set(1, 1, 1));
      ballMesh.setMatrixAt(i, mPart);
    }
    ballMesh.instanceMatrix.needsUpdate = true;
  };

  function posePlayer(ped, elapsed) {
    const g = ped.group;
    const b = g.ball;
    const pl = g.players[ped.playerIndex];
    const t = elapsed * 2.4 + ped.phase;
    let reach = 0;
    if (b.target === ped.playerIndex) reach = Math.max(reach, Math.min(1, Math.max(0, 1 - (b.flightDur - b.flightT) / 0.42)));
    if (b.from === ped.playerIndex) reach = Math.max(reach, Math.min(1, Math.max(0, 1 - b.flightT / 0.22)));
    pl.reach += (reach - pl.reach) * 0.35;
    pl.puff += (reach - pl.puff) * 0.3;
    const r = pl.reach;
    const hop = r * 0.13 + 0.015 * Math.abs(Math.sin(t));
    tmpQuat.setFromEuler(tmpEuler.set(-0.04 + r * 0.08, pl.yaw, Math.sin(t) * 0.03, 'YXZ'));
    mRoot.compose(tmpPos.set(ped.x, ped.groundY + hop, ped.z), tmpQuat, tmpScale.set(ped.scale, ped.scale, ped.scale));
    vHandL.set(0.32 + 0.05 * r, 1.34 + 0.38 * r + 0.05 * Math.sin(t), 0.13 + 0.13 * r);
    vHandR.set(-0.32 + 0.05 * r, 1.36 + 0.38 * r + 0.05 * Math.sin(t + 1.4), 0.13 + 0.13 * r);
    vFootL.set(0.12, 0.085, 0.02);
    vFootR.set(-0.12, 0.085, 0.02);
    kit.pose(ped.id, mRoot, { handL: vHandL, handR: vHandR, footL: vFootL, footR: vFootR, headPitch: -0.08 - r * 0.2 });
  }

  function poseSunbather(ped, elapsed) {
    const t = elapsed * ped.armFreq + ped.phase;
    const breath = Math.sin(elapsed * ped.breathe * 1.5 + ped.phase) * 0.007;
    tmpQuat.setFromEuler(tmpEuler.set(0, ped.yaw, 0));
    qTmp.setFromEuler(tmpEuler.set(-Math.PI * 0.5, 0, 0));
    qLie.copy(tmpQuat).multiply(qTmp);
    mRoot.compose(tmpPos.set(ped.x, ped.groundY + 0.15 + breath, ped.z), qLie, tmpScale.set(ped.scale, ped.scale, ped.scale));
    vHandL.set(0.3 + 0.035 * Math.sin(t * 0.7), 1.6 + 0.03 * Math.sin(t), 0.17 + 0.025 * Math.sin(t * 1.1));
    vHandR.set(-0.43, 1.02 + 0.05 * Math.sin(t * 0.9 + 1.2), 0.13 + 0.06 * Math.sin(t * 0.8 + 0.4));
    vFootL.set(0.135, 0.085, 0.02 * Math.sin(t * 0.5));
    const kneeUp = ped.style === 1 ? 0.2 + 0.025 * Math.sin(t * 0.6) : 0;
    vFootR.set(-0.135, 0.085 + kneeUp * 0.35, kneeUp);
    kit.pose(ped.id, mRoot, { handL: vHandL, handR: vHandR, footL: vFootL, footR: vFootR, headPitch: 0.06 });
  }

  let lastElapsed = 0;
  function update(dt, elapsed) {
    lastElapsed = elapsed;
    updateBalls(dt);
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (p.kind === 'player') posePlayer(p, elapsed);
      else poseSunbather(p, elapsed);
    }
    kit.endFrame();
  }

  function getStats() {
    return {
      people: peds.length,
      sunbathers: peds.filter((p) => p.kind === 'sunbathe').length,
      players: peds.filter((p) => p.kind === 'player').length,
      balls: ballGroups.length,
      towels: towels.length,
      lastElapsed: Number(lastElapsed.toFixed(2)),
    };
  }

  // Place every instanced part once at t = 0 so the first rendered frame is already populated.
  update(0, 0);

  return {
    group,
    peds,
    ballGroups,
    towelCount: towels.length,
    count: peds.length,
    update,
    getStats,
  };
}
