import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { WALL_LIMIT, ROAD_HALF_WIDTH, wrapDelta, angleDiff } from './track.js';
import * as TX from './textures.js';

const UP = new THREE.Vector3(0, 1, 0);

function mesh(parent, geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function beamMesh(parent, geometry, material, a, b) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(geometry, material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  m.scale.y = len;
  parent.add(m);
  return m;
}

export class Car {
  constructor(scene, track) {
    this.track = track;
    this.group = new THREE.Group();
    this.group.name = 'player-car';
    scene.add(this.group);

    this.exterior = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.exterior.add(this.bodyGroup);
    this.interior = new THREE.Group();
    this.interior.visible = false;
    this.group.add(this.exterior, this.interior);

    this.x = 0;
    this.z = 0;
    this.heading = 0;
    this.v = 0;
    this.steer = 0;
    this.wheelSpin = 0;
    this.lastIndex = 0;
    this.trackS = 0;
    this.lat = 0;
    this.wheelbase = 2.7;
    this.maxSpeed = 47.5;
    this.maxReverse = -13.5;
    this.engineAccel = 12.2;
    this.halfWidth = 0.95;
    this.latLimit = WALL_LIMIT;
    this.lift = 0;
    this.wheelRadius = 0.355;
    this.cockpitEye = new THREE.Vector3(0.34, 1.16, 0.1);
    this.cockpitLook = new THREE.Vector3(0.34, 1.035, 18);
    this.view = 'chase';

    this._buildMaterials();
    this._buildExterior();
    this._buildInterior();
    this._buildLights();
  }

  _buildMaterials() {
    const envMat = (opts) => new THREE.MeshPhysicalMaterial(opts);
    this.mats = {
      paint: envMat({ color: 0xf7f2e9, roughness: 0.3, metalness: 0.28, clearcoat: 0.85, clearcoatRoughness: 0.14 }),
      paintRed: envMat({ color: 0xc61f3b, roughness: 0.34, metalness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.18 }),
      stripeRed: envMat({ color: 0xbe1c36, roughness: 0.35, metalness: 0.2, clearcoat: 0.65 }),
      black: new THREE.MeshStandardMaterial({ color: 0x10121a, roughness: 0.48, metalness: 0.3 }),
      blackMatte: new THREE.MeshStandardMaterial({ color: 0x0b0c11, roughness: 0.86, metalness: 0.08 }),
      glass: envMat({ color: 0x0d1f2f, roughness: 0.06, metalness: 0.72, clearcoat: 1, clearcoatRoughness: 0.04 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xe1e5ea, roughness: 0.16, metalness: 0.96 }),
      rim: new THREE.MeshStandardMaterial({ color: 0xcfd4da, roughness: 0.24, metalness: 0.92 }),
      tire: new THREE.MeshStandardMaterial({ color: 0x0d0e12, roughness: 0.93, metalness: 0.02 }),
      headlight: new THREE.MeshStandardMaterial({ color: 0xfff2d4, roughness: 0.25, metalness: 0.2, emissive: 0xffe1a8, emissiveIntensity: 1.2 }),
      fog: new THREE.MeshStandardMaterial({ color: 0xffd578, roughness: 0.3, metalness: 0.1, emissive: 0xffb340, emissiveIntensity: 1.1 }),
      tail: new THREE.MeshStandardMaterial({ color: 0xff3344, roughness: 0.3, metalness: 0.1, emissive: 0xff162c, emissiveIntensity: 1.4 }),
      deepRed: new THREE.MeshStandardMaterial({ color: 0x8e1422, roughness: 0.32, metalness: 0.15, emissive: 0xc41228, emissiveIntensity: 0.85 }),
      amber: new THREE.MeshStandardMaterial({ color: 0xffa42a, roughness: 0.3, metalness: 0.1, emissive: 0xff8a12, emissiveIntensity: 1.0 }),
      reverse: new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.3, metalness: 0.1, emissive: 0xfff7e6, emissiveIntensity: 0.05 }),
      brakeSteel: new THREE.MeshStandardMaterial({ color: 0x4a4d57, roughness: 0.42, metalness: 0.86 }),
      caliper: new THREE.MeshStandardMaterial({ color: 0xc61f3b, roughness: 0.38, metalness: 0.35 }),
      louver: new THREE.MeshStandardMaterial({ color: 0x1c2130, roughness: 0.4, metalness: 0.38 }),
      plate: new THREE.MeshBasicMaterial({ map: TX.createLicensePlateTexture(), toneMapped: true }),
      interiorDark: new THREE.MeshStandardMaterial({ color: 0x0b0c13, roughness: 0.92, metalness: 0.04 }),
      interiorMid: new THREE.MeshStandardMaterial({ color: 0x181b27, roughness: 0.74, metalness: 0.18 }),
      interiorAccent: new THREE.MeshStandardMaterial({ color: 0x2fc6c0, roughness: 0.45, metalness: 0.2, emissive: 0x1fb8b2, emissiveIntensity: 0.75 }),
      screen: new THREE.MeshBasicMaterial({ color: 0x67e9e6, toneMapped: false }),
      mirrorGlass: new THREE.MeshStandardMaterial({ color: 0x243b63, roughness: 0.08, metalness: 0.9, envMapIntensity: 0.8 }),
    };
  }

  _buildExterior() {
    const B = this.bodyGroup;
    const m = this.mats;

    // Lower wedge body
    {
      const shape = new THREE.Shape();
      const pts = [
        [-2.28, 0.34], [-2.32, 0.55], [-2.24, 0.8], [-1.55, 0.86], [-0.85, 0.87], [0.55, 0.85],
        [0.92, 0.8], [1.75, 0.72], [2.1, 0.65], [2.3, 0.55], [2.3, 0.4], [2.18, 0.27],
        [1.55, 0.24], [-1.6, 0.25], [-2.15, 0.28],
      ];
      shape.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.72, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.065, bevelSegments: 3, curveSegments: 4 });
      geo.translate(0, 0, -0.86);
      geo.rotateY(-Math.PI / 2);
      const body = mesh(B, geo, m.paint);
      body.name = 'body-shell';
    }

    // Glass canopy
    {
      const shape = new THREE.Shape();
      const pts = [[-1.22, 0.83], [0.88, 0.83], [0.28, 1.235], [-0.42, 1.24], [-1.05, 1.03]];
      shape.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.24, bevelEnabled: true, bevelThickness: 0.075, bevelSize: 0.05, bevelSegments: 2, curveSegments: 3 });
      geo.translate(0, 0, -0.62);
      geo.rotateY(-Math.PI / 2);
      mesh(B, geo, m.glass).name = 'glass-canopy';
    }

    // Roof panel and pillars
    mesh(B, new RoundedBoxGeometry(1.12, 0.065, 0.76, 3, 0.03), m.paint, 0, 1.262, -0.075, 0.02, 0, 0);
    for (const sx of [-1, 1]) {
      const a = new THREE.Vector3(sx * 0.61, 1.25, 0.23);
      const b = new THREE.Vector3(sx * 0.76, 0.87, 0.84);
      beamMesh(B, new THREE.CylinderGeometry(0.034, 0.042, 1, 6), m.black, a, b);
      const c = new THREE.Vector3(sx * 0.62, 1.24, -0.42);
      const d = new THREE.Vector3(sx * 0.73, 0.88, -1.16);
      beamMesh(B, new THREE.CylinderGeometry(0.03, 0.04, 1, 6), m.paint, c, d);
    }

    // Hood stripes sit on the beveled hood skin and continue onto the rear deck
    for (const sx of [-1, 1]) {
      mesh(B, new THREE.BoxGeometry(0.16, 0.018, 1.02), m.stripeRed, sx * 0.17, 0.821, 1.4, 0.105, 0, 0);
      mesh(B, new THREE.BoxGeometry(0.15, 0.018, 0.55), m.stripeRed, sx * 0.17, 0.937, -1.55, -0.086, 0, 0);
    }
    // hood vents
    for (const sx of [-0.48, 0.48]) {
      mesh(B, new THREE.BoxGeometry(0.24, 0.02, 0.075), m.black, sx, 0.843, 1.25, 0.096, 0, 0);
      mesh(B, new THREE.BoxGeometry(0.24, 0.02, 0.075), m.black, sx, 0.863, 1.04, 0.096, 0, 0);
    }

    // Front fascia
    mesh(B, new THREE.BoxGeometry(1.28, 0.165, 0.09), m.black, 0, 0.475, 2.315);
    for (let i = 0; i < 4; i++) mesh(B, new THREE.BoxGeometry(1.06, 0.018, 0.03), m.blackMatte, 0, 0.42 + i * 0.038, 2.367);
    mesh(B, new RoundedBoxGeometry(1.88, 0.135, 0.12, 2, 0.035), m.paintRed, 0, 0.585, 2.285);
    mesh(B, new RoundedBoxGeometry(1.92, 0.075, 0.44, 2, 0.03), m.paintRed, 0, 0.268, 2.12);
    mesh(B, new THREE.BoxGeometry(1.72, 0.055, 0.28), m.black, 0, 0.225, 2.2);
    for (const sx of [-1, 1]) {
      mesh(B, new THREE.BoxGeometry(0.24, 0.18, 0.07), m.black, sx * 0.78, 0.46, 2.318);
      mesh(B, new THREE.BoxGeometry(0.28, 0.08, 0.055), m.black, sx * 0.54, 0.475, 2.36);
      mesh(B, new RoundedBoxGeometry(0.2, 0.095, 0.06, 2, 0.025), m.fog, sx * 0.54, 0.475, 2.388);
      mesh(B, new THREE.BoxGeometry(0.11, 0.055, 0.06), m.fog, sx * 0.86, 0.62, 2.315);
      // pop-up headlight pods
      mesh(B, new RoundedBoxGeometry(0.44, 0.065, 0.32, 2, 0.03), m.paint, sx * 0.56, 0.704, 1.95, 0.14, 0, 0);
      mesh(B, new THREE.BoxGeometry(0.37, 0.048, 0.03), m.headlight, sx * 0.56, 0.712, 2.115, 0.14, 0, 0);
      mesh(B, new THREE.BoxGeometry(0.42, 0.02, 0.05), m.black, sx * 0.56, 0.682, 2.108, 0.14, 0, 0);
      // side mirrors
      mesh(B, new RoundedBoxGeometry(0.22, 0.115, 0.16, 2, 0.04), m.paint, sx * 1.01, 0.93, 0.52);
      mesh(B, new THREE.BoxGeometry(0.13, 0.035, 0.07), m.black, sx * 0.91, 0.89, 0.53);
    }
    // low front splitter, corner intakes and amber fender markers
    mesh(B, new RoundedBoxGeometry(1.8, 0.045, 0.26, 2, 0.018), m.black, 0, 0.195, 2.28);
    for (const sx of [-1, 1]) {
      mesh(B, new RoundedBoxGeometry(0.34, 0.085, 0.06, 2, 0.02), m.black, sx * 0.74, 0.345, 2.34, 0, 0, sx * 0.06);
      mesh(B, new THREE.BoxGeometry(0.02, 0.13, 0.3), m.blackMatte, sx * 0.9, 0.44, 2.17);
      mesh(B, new RoundedBoxGeometry(0.035, 0.055, 0.16, 2, 0.012), m.amber, sx * 0.948, 0.54, 1.72);
    }

    // Side strakes and sills
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        mesh(B, new THREE.BoxGeometry(0.035, 0.052, 1.3), i < 2 ? m.black : m.stripeRed, sx * 0.945, 0.52 + i * 0.075, -0.32);
      }
      mesh(B, new THREE.BoxGeometry(0.045, 0.14, 1.5), m.paintRed, sx * 0.94, 0.36, -0.1);
      mesh(B, new THREE.BoxGeometry(0.04, 0.28, 0.72), m.black, sx * 0.94, 0.69, -0.78);
      // shoulder line, door seams, handle and rocker lip
      mesh(B, new THREE.BoxGeometry(0.03, 0.035, 0.9), m.black, sx * 0.948, 0.81, -0.1);
      for (const dz of [0.62, -0.52]) {
        mesh(B, new THREE.BoxGeometry(0.014, 0.43, 0.018), m.blackMatte, sx * 0.936, 0.59, dz);
      }
      mesh(B, new RoundedBoxGeometry(0.05, 0.038, 0.18, 2, 0.015), m.chrome, sx * 0.952, 0.79, 0.1);
      mesh(B, new RoundedBoxGeometry(0.04, 0.045, 0.15, 2, 0.014), m.tail, sx * 0.94, 0.56, -1.74);
      mesh(B, new THREE.BoxGeometry(0.05, 0.055, 2.08), m.black, sx * 0.925, 0.275, 0.0);
    }
    // chrome fuel filler on the left rear quarter
    {
      mesh(B, new THREE.CylinderGeometry(0.078, 0.078, 0.024, 18), m.chrome, -0.938, 0.625, -1.08, 0, 0, Math.PI / 2);
      mesh(B, new THREE.CylinderGeometry(0.056, 0.056, 0.028, 18), m.black, -0.94, 0.625, -1.08, 0, 0, Math.PI / 2);
    }

    // Rear lamp panel: deep black bezel with segmented 80s lenses
    mesh(B, new RoundedBoxGeometry(1.72, 0.25, 0.1, 3, 0.035), m.black, 0, 0.612, -2.335);
    mesh(B, new THREE.BoxGeometry(1.5, 0.012, 0.03), m.chrome, 0, 0.742, -2.388);
    for (const sx of [-1, 1]) {
      // outer three-rib tail lamp
      mesh(B, new RoundedBoxGeometry(0.46, 0.16, 0.04, 3, 0.02), m.chrome, sx * 0.52, 0.632, -2.378);
      mesh(B, new RoundedBoxGeometry(0.43, 0.132, 0.036, 2, 0.018), m.tail, sx * 0.52, 0.632, -2.394);
      for (let i = 0; i < 3; i++) mesh(B, new THREE.BoxGeometry(0.39, 0.013, 0.022), m.blackMatte, sx * 0.52, 0.593 + i * 0.039, -2.416);
      // inner deep-red block
      mesh(B, new RoundedBoxGeometry(0.18, 0.16, 0.04, 3, 0.02), m.chrome, sx * 0.205, 0.632, -2.378);
      mesh(B, new RoundedBoxGeometry(0.158, 0.132, 0.036, 2, 0.018), m.deepRed, sx * 0.205, 0.632, -2.394);
      mesh(B, new THREE.BoxGeometry(0.13, 0.014, 0.022), m.blackMatte, sx * 0.205, 0.632, -2.416);
      // amber corner marker + low reverse lamp
      mesh(B, new RoundedBoxGeometry(0.07, 0.13, 0.035, 2, 0.016), m.amber, sx * 0.81, 0.632, -2.39);
      mesh(B, new RoundedBoxGeometry(0.13, 0.058, 0.03, 2, 0.014), m.reverse, sx * 0.205, 0.507, -2.392);
    }
    for (let i = 0; i < 3; i++) mesh(B, new THREE.BoxGeometry(0.19, 0.016, 0.03), m.blackMatte, 0, 0.575 + i * 0.04, -2.412);

    // Colour-keyed rear bumper, black valance and recessed plate
    mesh(B, new RoundedBoxGeometry(1.9, 0.19, 0.26, 3, 0.055), m.paint, 0, 0.345, -2.265);
    mesh(B, new RoundedBoxGeometry(1.84, 0.13, 0.2, 2, 0.04), m.black, 0, 0.225, -2.31);
    for (const sx of [-1, 1]) {
      mesh(B, new RoundedBoxGeometry(0.15, 0.04, 0.022, 2, 0.01), m.tail, sx * 0.74, 0.335, -2.416);
    }
    mesh(B, new RoundedBoxGeometry(0.57, 0.295, 0.028, 2, 0.01), m.chrome, 0, 0.41, -2.405);
    mesh(B, new RoundedBoxGeometry(0.54, 0.265, 0.024, 2, 0.008), m.black, 0, 0.41, -2.411);
    mesh(B, new THREE.PlaneGeometry(0.5, 0.25), m.plate, 0, 0.41, -2.423, 0, Math.PI, 0);

    // quad exhaust tips with rolled lips
    for (const sx of [-0.52, -0.36, 0.36, 0.52]) {
      const ex = mesh(B, new THREE.CylinderGeometry(0.056, 0.06, 0.24, 14), m.chrome, sx, 0.25, -2.355, Math.PI / 2, 0, 0);
      ex.castShadow = false;
      const lip = mesh(B, new THREE.TorusGeometry(0.06, 0.01, 7, 18), m.chrome, sx, 0.25, -2.473);
      lip.castShadow = false;
      mesh(B, new THREE.CircleGeometry(0.046, 14), m.blackMatte, sx, 0.25, -2.478, 0, Math.PI, 0);
    }
    mesh(B, new THREE.BoxGeometry(1.68, 0.1, 0.2), m.black, 0, 0.205, -2.3);
    for (const sx of [-0.6, -0.2, 0.2, 0.6]) mesh(B, new THREE.BoxGeometry(0.035, 0.12, 0.28), m.blackMatte, sx, 0.195, -2.34);

    // raised rear wing with endplates, sitting clear of the deck
    mesh(B, new RoundedBoxGeometry(1.7, 0.055, 0.32, 3, 0.025), m.paint, 0, 0.995, -2.05, -0.05, 0, 0);
    for (const sx of [-1, 1]) {
      mesh(B, new THREE.BoxGeometry(0.07, 0.11, 0.18), m.black, sx * 0.62, 0.94, -2.03);
      mesh(B, new RoundedBoxGeometry(0.035, 0.12, 0.32, 2, 0.012), m.paint, sx * 0.86, 0.995, -2.05, -0.05, 0, 0);
    }
    // rear louver slats follow the two facets of the sloping engine glass
    for (const lz of [-1.12, -0.95, -0.78, -0.61, -0.45]) {
      const onSteep = lz < -1.05;
      const slope = onSteep ? 0.2 / 0.17 : 0.21 / 0.63;
      const glassY = onSteep ? 0.83 + (lz + 1.22) * slope : 1.03 + (lz + 1.05) * slope;
      mesh(B, new THREE.BoxGeometry(1.06, 0.028, 0.14), m.louver, 0, glassY + 0.038, lz, -Math.atan(slope), 0, 0);
    }
    // thin chrome trim along the rear deck edge
    mesh(B, new THREE.BoxGeometry(1.34, 0.016, 0.025), m.chrome, 0, 0.938, -1.3, -0.014, 0, 0);
    // thin chrome rocker exhaust trim / door sill stripe
    for (const sx of [-1, 1]) mesh(B, new THREE.BoxGeometry(0.045, 0.035, 2.0), m.chrome, sx * 0.945, 0.75, 0.1);

    // Wheels
    const specs = [
      { name: 'FL', x: 0.87, z: 1.4, side: 1, front: true },
      { name: 'FR', x: -0.87, z: 1.4, side: -1, front: true },
      { name: 'RL', x: 0.87, z: -1.4, side: 1, front: false },
      { name: 'RR', x: -0.87, z: -1.4, side: -1, front: false },
    ];
    this.frontPivots = [];
    this.spinGroups = [];
    const tireGeo = new THREE.TorusGeometry(0.272, 0.085, 12, 32);
    tireGeo.rotateY(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.214, 0.214, 0.2, 28);
    rimGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.24, 18);
    hubGeo.rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.048, 0.37, 0.062);
    const barrelGeo = new THREE.TorusGeometry(0.198, 0.026, 8, 28);
    barrelGeo.rotateY(Math.PI / 2);
    const lipGeo = new THREE.TorusGeometry(0.21, 0.018, 8, 28);
    lipGeo.rotateY(Math.PI / 2);
    const discGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.022, 24);
    discGeo.rotateZ(Math.PI / 2);
    const capGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.036, 16);
    capGeo.rotateZ(Math.PI / 2);
    const caliperGeo = new RoundedBoxGeometry(0.045, 0.065, 0.17, 2, 0.02);
    const archGeo = new THREE.TorusGeometry(0.402, 0.026, 7, 24, Math.PI);
    for (const sp of specs) {
      const pivot = new THREE.Group();
      pivot.position.set(sp.x, 0.355, sp.z);
      const spin = new THREE.Group();
      pivot.add(spin);
      const tire = new THREE.Mesh(tireGeo, m.tire);
      tire.castShadow = true;
      tire.receiveShadow = true;
      spin.add(tire);
      const side = sp.side;
      const rim = mesh(spin, rimGeo, m.rim);
      rim.castShadow = false;
      const barrel = mesh(spin, barrelGeo, m.rim, side * 0.075, 0, 0);
      barrel.castShadow = false;
      const lip = mesh(spin, lipGeo, m.chrome, side * 0.101, 0, 0);
      lip.castShadow = false;
      const hub = mesh(spin, hubGeo, m.chrome);
      hub.castShadow = false;
      const disc = mesh(spin, discGeo, m.brakeSteel, side * 0.055, 0, 0);
      disc.castShadow = false;
      const caliper = mesh(spin, caliperGeo, m.caliper, side * 0.082, 0.105, 0.0);
      caliper.castShadow = false;
      const outerX = side * 0.106;
      for (let k = 0; k < 5; k++) {
        const spoke = mesh(spin, spokeGeo, m.rim, outerX, 0, 0, 0, 0, 0);
        spoke.rotation.x = (k / 5) * Math.PI * 2;
        spoke.castShadow = false;
      }
      const cap = mesh(spin, capGeo, m.chrome, side * 0.136, 0, 0);
      cap.castShadow = false;
      // black wheel arch trim
      const arch = mesh(B, archGeo, m.black, side * 0.929, 0.36, sp.z, 0, Math.PI / 2, 0);
      arch.castShadow = false;
      if (sp.front) this.frontPivots.push(pivot);
      this.spinGroups.push(spin);
      this.exterior.add(pivot);
    }

    // Soft contact shadow
    {
      const tex = TX.createGlowTexture('rgba(0,0,0,0.92)', 'rgba(0,0,0,0.55)');
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.72, depthWrite: false, toneMapped: false });
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 5.8), mat);
      blob.rotation.x = -Math.PI / 2;
      blob.position.set(0, 0.055, 0.02);
      blob.renderOrder = 2;
      this.exterior.add(blob);
      this.shadowBlob = blob;
    }

    // underside
    mesh(B, new THREE.BoxGeometry(1.66, 0.08, 3.7), m.blackMatte, 0, 0.225, 0);
  }

  _buildInterior() {
    const I = this.interior;
    const m = this.mats;

    // low-profile dashboard top and face
    mesh(I, new THREE.BoxGeometry(1.68, 0.1, 0.46), m.interiorDark, 0, 0.905, 0.67, 0.06, 0, 0).castShadow = false;
    mesh(I, new THREE.BoxGeometry(1.6, 0.22, 0.14), m.interiorMid, 0, 0.795, 0.84, -0.06, 0, 0).castShadow = false;
    mesh(I, new THREE.BoxGeometry(1.6, 0.22, 0.1), m.interiorDark, 0, 0.61, 0.85, 0, 0, 0).castShadow = false;
    mesh(I, new THREE.BoxGeometry(0.78, 0.012, 0.02), m.interiorAccent, -0.2, 0.962, 0.5, 0.055, 0, 0).castShadow = false;

    // instrument binnacle + live gauge
    mesh(I, new THREE.BoxGeometry(0.4, 0.2, 0.07), m.interiorDark, 0.34, 0.975, 0.765, 0.08, 0, 0).castShadow = false;
    mesh(I, new THREE.BoxGeometry(0.44, 0.03, 0.22), m.interiorMid, 0.34, 1.085, 0.69, 0.14, 0, 0).castShadow = false;
    this.gauge = TX.createCockpitGaugeTexture();
    this.gaugeMat = new THREE.MeshBasicMaterial({ map: this.gauge.texture, toneMapped: false });
    this.gaugeMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.155), this.gaugeMat);
    this.gaugeMesh.position.set(0.34, 0.985, 0.705);
    this.gaugeMesh.rotation.set(0.06, Math.PI, 0);
    I.add(this.gaugeMesh);

    // centre console with small screen
    mesh(I, new THREE.BoxGeometry(0.25, 0.24, 0.76), m.interiorDark, 0, 0.76, 0.43, 0, 0, 0).castShadow = false;
    mesh(I, new THREE.BoxGeometry(0.19, 0.105, 0.022), m.screen, 0, 0.855, 0.385, -0.3, 0, 0).castShadow = false;

    // steering column and wheel (sits low in the frame)
    const wheelCenter = new THREE.Vector3(0.34, 0.825, 0.6);
    beamMesh(I, new THREE.CylinderGeometry(0.034, 0.04, 1, 8), m.interiorMid, new THREE.Vector3(0.34, 0.75, 0.84), wheelCenter);
    const tilt = new THREE.Group();
    tilt.position.copy(wheelCenter);
    tilt.rotation.x = 0.34;
    const wheelSpin = new THREE.Group();
    tilt.add(wheelSpin);
    mesh(wheelSpin, new THREE.TorusGeometry(0.136, 0.019, 7, 28), m.interiorMid).castShadow = false;
    mesh(wheelSpin, new THREE.CylinderGeometry(0.046, 0.046, 0.05, 14), m.interiorDark, 0, 0, 0, Math.PI / 2, 0, 0).castShadow = false;
    for (const ang of [Math.PI / 2, Math.PI / 2 + (Math.PI * 2) / 3, Math.PI / 2 + (Math.PI * 4) / 3]) {
      const sp = mesh(wheelSpin, new THREE.BoxGeometry(0.032, 0.128, 0.02), m.interiorMid, Math.sin(ang) * 0.072, -Math.cos(ang) * 0.072, 0, 0, 0, ang);
      sp.castShadow = false;
    }
    mesh(wheelSpin, new THREE.BoxGeometry(0.028, 0.062, 0.024), m.paintRed, 0, -0.108, 0.004).castShadow = false;
    I.add(tilt);
    this.steeringSpin = wheelSpin;

    // A-pillars and door sills frame the view without covering the road
    for (const sx of [-1, 1]) {
      const a = new THREE.Vector3(sx * 0.9, 0.9, 0.8);
      const b = new THREE.Vector3(sx * 0.78, 1.255, 0.44);
      beamMesh(I, new THREE.CylinderGeometry(0.021, 0.026, 1, 7), m.interiorDark, a, b);
      mesh(I, new THREE.BoxGeometry(0.08, 0.05, 1.0), m.interiorDark, sx * 0.79, 0.925, 0.1, 0, 0, 0).castShadow = false;
      mesh(I, new THREE.BoxGeometry(0.09, 0.46, 1.15), m.interiorMid, sx * 0.85, 0.7, 0.05, 0, 0, 0).castShadow = false;
    }
    // roof header sits behind the driver's eye so it never blocks the windscreen
    mesh(I, new THREE.BoxGeometry(1.25, 0.06, 0.18), m.interiorDark, 0, 1.305, -0.06, 0.04, 0, 0).castShadow = false;

    // compact rear-view mirror at the top centre of the windscreen
    mesh(I, new RoundedBoxGeometry(0.165, 0.047, 0.032, 2, 0.014), m.interiorDark, 0.2, 1.275, 0.72, 0, 0, 0).castShadow = false;
    mesh(I, new THREE.PlaneGeometry(0.138, 0.031), m.mirrorGlass, 0.2, 1.275, 0.7035, 0, Math.PI, 0).castShadow = false;
    beamMesh(I, new THREE.CylinderGeometry(0.007, 0.009, 1, 6), m.interiorDark, new THREE.Vector3(0.2, 1.335, 0.5), new THREE.Vector3(0.2, 1.297, 0.72));

    // round air vents on the passenger side
    for (const sx of [-1, 1]) {
      mesh(I, new THREE.CylinderGeometry(0.06, 0.065, 0.025, 14), m.interiorAccent, sx * 0.66, 0.89, 0.55, Math.PI / 2, 0, 0).castShadow = false;
    }
  }

  _buildLights() {
    this.headlights = [];
    for (const sx of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff0d2, 0, 60, 0.4, 0.65, 1.25);
      spot.position.set(sx * 0.56, 0.72, 2.02);
      spot.target.position.set(sx * 0.65, 0.08, 24);
      this.group.add(spot);
      this.group.add(spot.target);
      this.headlights.push(spot);
    }
  }

  placeAt(track, s, lat = 0) {
    const p = track.poseAt(s, lat);
    this.x = p.x;
    this.z = p.z;
    this.heading = p.heading;
    this.v = 0;
    this.steer = 0;
    this.wheelSpin = 0;
    this.trackS = p.s;
    this.lat = lat;
    this.lastIndex = Math.floor((p.s / track.length) * track.count) % track.count;
    this.syncVisual(0, false);
  }

  setView(view) {
    this.view = view;
    const cockpit = view === 'cockpit';
    this.exterior.visible = !cockpit;
    this.interior.visible = cockpit;
  }

  step(dt, input, track) {
    const throttle = Boolean(input.throttle);
    const brake = Boolean(input.brake);
    const handbrake = Boolean(input.handbrake);
    const steerInput = input.steer || 0;
    const absV = Math.abs(this.v);
    let maxSteer = 0.55 / (1 + absV * 0.2);
    maxSteer = Math.max(maxSteer, 0.055);
    if (absV < 0.25) maxSteer = 0.55;
    let targetSteer = steerInput * maxSteer;
    if (handbrake) targetSteer *= 1.14;
    const steerRate = Math.abs(targetSteer) > Math.abs(this.steer) ? 3.4 : 4.8;
    this.steer += Math.max(-steerRate * dt, Math.min(steerRate * dt, targetSteer - this.steer));

    let collided = false;
    let impact = 0;

    if (handbrake) {
      const dec = 19 * dt;
      if (this.v > 0) this.v = Math.max(0, this.v - dec);
      else this.v = Math.min(0, this.v + dec);
    } else if (brake) {
      if (this.v > 0.35) {
        this.v = Math.max(0, this.v - 25 * dt);
      } else {
        this.v -= 8.8 * Math.max(0.25, 1 + this.v / this.maxReverse * 0.55) * dt;
        this.v = Math.max(this.maxReverse, this.v);
      }
    } else if (throttle) {
      if (this.v < -0.25) {
        this.v = Math.min(0, this.v + 22 * dt);
      } else {
        const f = Math.max(0, this.v / this.maxSpeed);
        this.v += this.engineAccel * (1 - f * f * 0.68) * dt;
      }
    } else {
      // engine braking / coasting
      const drag = (0.45 + 0.0023 * this.v * this.v) * dt;
      if (this.v > 0) this.v = Math.max(0, this.v - drag);
      else if (this.v < 0) this.v = Math.min(0, this.v + drag);
    }

    if (throttle && !handbrake && !brake && this.v > 0) {
      const f = this.v / this.maxSpeed;
      this.v -= 0.0021 * this.v * this.v * dt * (0.6 + f);
    }
    if (!throttle && !brake && !handbrake) {
      const idleDrag = (0.34 + 0.0019 * this.v * this.v) * dt;
      if (this.v > 0) this.v = Math.max(0, this.v - idleDrag);
      else if (this.v < 0) this.v = Math.min(0, this.v + idleDrag);
    }
    if (this.v > this.maxSpeed) this.v += (this.maxSpeed - this.v) * Math.min(1, dt * 5);
    if (absV < 0.08 && !throttle && !brake) this.v = 0;

    // steering -> yaw (flips naturally in reverse)
    const vAbs = Math.abs(this.v);
    let yawRate = 0;
    if (vAbs > 0.04) {
      const grip = 1 - 0.24 * Math.min(1, vAbs / this.maxSpeed);
      const hbBoost = handbrake ? 1.42 : 1;
      yawRate = (this.v / this.wheelbase) * Math.tan(this.steer * (handbrake ? 1.25 : 1)) * grip * hbBoost;
    }
    this.heading += yawRate * dt;

    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    let nx = this.x + fx * this.v * dt;
    let nz = this.z + fz * this.v * dt;
    const proj = track.nearest(nx, nz, this.lastIndex, 48);
    const limit = this.latLimit;
    let lat = proj.lat;
    let finalS = proj.s;

    if (Math.abs(lat) > limit) {
      const side = Math.sign(lat);
      const latVel = this.v * (fx * proj.lx + fz * proj.lz) * side;
      collided = true;
      impact = Math.abs(latVel);
      const clamped = side * limit;
      nx = proj.cx + proj.lx * clamped;
      nz = proj.cz + proj.lz * clamped;
      if (latVel > 0) {
        const loss = Math.min(0.72, 0.022 * latVel + 0.012 * Math.abs(this.v));
        this.v *= 1 - loss;
        if (impact > 14) this.v *= 0.74;
      }
      // steer the nose parallel to the barrier to avoid getting stuck
      const fx2 = Math.sin(this.heading);
      const fz2 = Math.cos(this.heading);
      const dotT = fx2 * proj.tx + fz2 * proj.tz;
      // Prefer sliding forward along the barrier; only align tail-first when clearly reversing.
      const forwardAng = Math.atan2(proj.tx, proj.tz);
      const targetAng = dotT < -0.25 ? Math.atan2(-proj.tx, -proj.tz) : forwardAng;
      const dh = angleDiff(targetAng, this.heading);
      const nudge = Math.max(-0.26, Math.min(0.26, dh)) * Math.min(1, 0.3 + impact * 0.07);
      this.heading += nudge;
      this.steer *= 0.5;
      lat = clamped;
      finalS = proj.s;
      this.lastIndex = proj.index;
    } else {
      this.lastIndex = proj.index;
    }

    this.x = nx;
    this.z = nz;
    this.lat = lat;
    this.trackS = finalS;
    this.wheelSpin += (this.v / this.wheelRadius) * dt;

    // safety: if lookup ever loses the track, project globally
    if (!Number.isFinite(this.x) || !Number.isFinite(this.z) || proj.dist > 30) {
      const gp = track.nearest(this.x, this.z, null, 0);
      if (gp) {
        this.x = gp.cx + gp.lx * THREE.MathUtils.clamp(gp.lat, -limit, limit);
        this.z = gp.cz + gp.lz * THREE.MathUtils.clamp(gp.lat, -limit, limit);
        this.trackS = gp.s;
        this.lastIndex = gp.index;
      }
    }

    this.syncVisual(dt, brake || handbrake);
    return { collided, impact, s: this.trackS, lat: this.lat };
  }

  syncVisual(dt, braking) {
    const liftTarget = Math.abs(this.lat) > ROAD_HALF_WIDTH + 0.04 ? 0.11 : 0;
    this.lift = dt > 0 ? this.lift + (liftTarget - this.lift) * Math.min(1, dt * 10) : liftTarget;
    this.group.position.set(this.x, this.lift, this.z);
    this.group.rotation.y = this.heading;
    for (const p of this.frontPivots) p.rotation.y = this.steer;
    for (const s of this.spinGroups) s.rotation.x = this.wheelSpin;
    if (this.steeringSpin) this.steeringSpin.rotation.z = -this.steer * 2.4;
    const roll = THREE.MathUtils.clamp(-this.steer * Math.min(1, Math.abs(this.v) / 25) * 0.05, -0.055, 0.055);
    const targetRoll = roll;
    if (dt > 0) this.bodyGroup.rotation.z += (targetRoll - this.bodyGroup.rotation.z) * Math.min(1, dt * 8);
    else this.bodyGroup.rotation.z = targetRoll;
    void braking;
  }

  updateLights(nightT, braking, reversing, kmh, gear, cpText) {
    const t = nightT;
    const m = this.mats;
    m.headlight.emissiveIntensity = THREE.MathUtils.lerp(0.9, 4.2, t);
    m.fog.emissiveIntensity = THREE.MathUtils.lerp(0.8, 3.0, t);
    m.tail.emissiveIntensity = THREE.MathUtils.lerp(0.9, 2.4, t) + (braking ? 2.4 : 0);
    m.reverse.emissiveIntensity = reversing ? 2.8 : 0.04;
    const spot = THREE.MathUtils.lerp(3, 105, t);
    for (const h of this.headlights) h.intensity = spot;
    if (this.view === 'cockpit') {
      TX.drawCockpitGauge(this.gauge, kmh, gear, cpText);
    }
  }
}
