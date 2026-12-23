import * as THREE from 'three';

export const SKY_PALETTES = {
  dusk: {
    top: 0x1b1152,
    mid: 0x743b98,
    horizon: 0xffb26f,
    low: 0xff7c7e,
    cloudLit: 0xffa9bd,
    cloudDark: 0x543874,
    sun: 0xffb66c,
    moon: 0xcfe0ff,
    seaDeep: 0x064d76,
    seaShallow: 0x18b9b0,
    seaReflect: 0xff8b95,
    seaSpec: 0xffd48a,
    fog: 0xee9a8e,
    hemiSky: 0xffc2b4,
    hemiGround: 0x403354,
    hemiIntensity: 1.18,
    sunColor: 0xffb27d,
    sunIntensity: 2.65,
    fogDensity: 0.00125,
    exposure: 1.02,
    cloudAmount: 0.62,
  },
  night: {
    top: 0x03051a,
    mid: 0x0b1140,
    horizon: 0x3e2c72,
    low: 0x191840,
    cloudLit: 0x4c3d7d,
    cloudDark: 0x0b0d28,
    sun: 0xff8a6a,
    moon: 0xd7e2ff,
    seaDeep: 0x03122e,
    seaShallow: 0x0b3d59,
    seaReflect: 0x1a2458,
    seaSpec: 0xc9dcff,
    fog: 0x121333,
    hemiSky: 0x5363a8,
    hemiGround: 0x121326,
    hemiIntensity: 0.68,
    sunColor: 0x9cb4ff,
    sunIntensity: 0.72,
    fogDensity: 0.00145,
    exposure: 1.06,
    cloudAmount: 0.35,
  },
};

const FOG_MIN_DENSITY = 0.00115;

export const SUN_DIR = new THREE.Vector3(-0.74, 0.07, 0.48).normalize();
export const MOON_DIR = new THREE.Vector3(0.42, 0.42, -0.55).normalize();
export const SHADE_SHIFT = 0.34;

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const SKY_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uLow;
  uniform vec3 uCloudLit;
  uniform vec3 uCloudDark;
  uniform vec3 uSunColor;
  uniform vec3 uMoonColor;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform float uTime;
  uniform float uNight;
  uniform float uCloudAmount;
  varying vec3 vDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = p * 2.03 + vec2(13.1, 7.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;

    vec3 col;
    if (h >= 0.0) {
      col = mix(uHorizon, uMid, smoothstep(0.0, 0.2, h));
      col = mix(col, uTop, smoothstep(0.14, 0.68, h));
    } else {
      col = mix(uHorizon, uLow, smoothstep(0.0, -0.1, h));
    }

    float sd = max(dot(d, uSunDir), 0.0);
    vec3 dusk = col;
    dusk += uSunColor * (pow(sd, 7.0) * 0.17 + pow(sd, 46.0) * 0.38);
    dusk += vec3(1.0, 0.42, 0.23) * pow(sd, 2.2) * 0.08;
    float disc = smoothstep(0.9980, 0.9989, sd);
    dusk += uSunColor * disc * 1.15;

    vec2 p = d.xz / (max(d.y, 0.0) + 0.21);
    float t = uTime * 0.0075;
    float n1 = fbm(p * vec2(0.95, 1.3) + vec2(t, 0.14 * t));
    float n2 = fbm(p * vec2(2.0, 2.5) + vec2(-t * 1.4, 0.5));
    float field = n1 * 0.74 + n2 * 0.26;
    float lo = 0.5 - uCloudAmount * 0.2;
    float cover = smoothstep(lo, lo + 0.22, field);
    float band = smoothstep(0.008, 0.1, h) * (1.0 - smoothstep(0.6, 0.95, h) * 0.66);
    float cloud = cover * band;
    vec3 cloudDusk = mix(uCloudDark, uCloudLit, smoothstep(lo + 0.02, lo + 0.3, field + 0.18 * pow(sd, 2.5)));
    vec3 duskFinal = mix(dusk, cloudDusk, cloud * 0.86);

    vec2 uv = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0))) * vec2(150.0, 110.0);
    vec2 cell = floor(uv);
    vec2 fc = fract(uv) - 0.5;
    float rnd = hash21(cell);
    float star = step(0.9915, rnd) * smoothstep(0.34, 0.02, length(fc));
    star *= 0.6 + 0.4 * sin(uTime * 2.2 + rnd * 80.0);

    float sm = max(dot(d, uMoonDir), 0.0);
    vec3 night = col;
    night += vec3(0.68, 0.78, 1.0) * star * 1.3 * smoothstep(0.02, 0.2, h);
    night += uMoonColor * (pow(sm, 26.0) * 0.07 + pow(sm, 180.0) * 0.34);
    float moonDisc = smoothstep(0.99955, 0.99984, sm);
    night += uMoonColor * moonDisc * 1.5;
    night += vec3(0.42, 0.28, 0.5) * pow(1.0 - abs(h), 5.0) * 0.16 * smoothstep(0.16, 0.0, abs(h));
    vec3 cloudNight = mix(vec3(0.025, 0.032, 0.095), vec3(0.16, 0.15, 0.34), smoothstep(lo + 0.04, lo + 0.32, field));
    night = mix(night, cloudNight, cloud * 0.72);

    vec3 fin = mix(duskFinal, night, uNight);
    gl_FragColor = vec4(fin, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const SEA_VERT = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorld;
  varying float vSwell;

  float swellHeight(vec2 p, float t) {
    return sin(p.x * 0.042 + t * 0.72) * 0.12
      + sin(p.y * 0.06 + p.x * 0.026 - t * 0.92) * 0.085
      + sin((p.x + p.y) * 0.11 + t * 1.25) * 0.04;
  }

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float swell = swellHeight(wp.xz, uTime);
    wp.y += swell;
    vSwell = swell;
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SEA_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uReflect;
  uniform vec3 uSpec;
  uniform vec3 uFog;
  uniform vec3 uLightDir;
  uniform float uTime;
  varying vec3 vWorld;
  varying float vSwell;

  float wave(vec2 p, float t) {
    return sin(p.x * 0.085 + p.y * 0.012 + t * 1.15) * 0.085
      + sin(p.y * 0.13 + p.x * 0.05 - t * 1.45) * 0.06
      + sin((p.x + p.y) * 0.27 + t * 1.9) * 0.022;
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorld);
    vec2 p = vWorld.xz;
    float t = uTime;
    float h0 = wave(p, t);
    float hx = wave(p + vec2(2.2, 0.0), t);
    float hz = wave(p + vec2(0.0, 2.2), t);
    vec3 n = normalize(vec3(-(hx - h0) * 3.5, 1.0, -(hz - h0) * 3.5));

    float fres = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 3.4);
    float slow = sin(p.x * 0.028 + t * 0.13 + sin(p.y * 0.026) * 1.8) * 0.5 + 0.5;
    float slow2 = sin(p.y * 0.044 - p.x * 0.018 + t * 0.09 + 1.4) * 0.5 + 0.5;
    float shallow = clamp(0.24 + slow * 0.36 + slow2 * 0.22, 0.0, 1.0);
    // crests pick up lighter teal, troughs go deep blue
    float crest = smoothstep(0.02, 0.125, h0);
    vec3 base = mix(uDeep, uShallow, shallow);
    base = mix(base, uShallow * 1.18, clamp(vSwell * 3.4, 0.0, 1.0) * 0.32);
    base = mix(base, uShallow * 1.12, crest * 0.34);
    base *= 0.8 + 0.27 * (1.0 - crest);
    vec3 col = mix(base, uReflect, fres * 0.4);

    vec3 R = reflect(-V, n);
    float s = max(dot(R, uLightDir), 0.0);
    col += uSpec * (pow(s, 260.0) * 2.1 + pow(s, 30.0) * 0.15);

    float spark1 = sin(p.x * 0.82 + t * 2.2) * sin(p.y * 1.12 - t * 1.65);
    float spark2 = sin(p.x * 0.34 - p.y * 0.57 + t * 1.1) * sin(p.y * 0.73 + t * 0.8);
    float spark = smoothstep(0.58, 0.97, spark1 * 0.55 + spark2 * 0.45);
    col += uSpec * spark * (0.03 + pow(s, 5.0) * 0.45);

    // rolling breaker bands and whitecaps that travel with the swell
    float train = sin(p.x * 0.075 + p.y * 0.028 - t * 1.18 + sin(p.y * 0.045 + t * 0.35) * 1.6);
    float breaker = smoothstep(0.5, 0.94, train);
    float capNoise = 0.5 + 0.5 * sin(p.x * 0.82 + p.y * 1.07 + t * 2.6 + sin(p.y * 0.41 - t * 1.2) * 2.2);
    float whitecap = smoothstep(0.7, 0.97, train * 0.58 + capNoise * 0.42) * smoothstep(0.005, 0.085, h0);
    float dist = length(cameraPosition - vWorld);
    float dfade = 1.0 - smoothstep(420.0, 1900.0, dist);
    float foam = clamp(breaker * 0.14 + whitecap * 0.72, 0.0, 0.85);
    col = mix(col, vec3(0.93, 0.98, 0.96), foam * 0.56 * (0.35 + 0.65 * dfade));

    // thin bright glints / foam flecks on the swell
    float fleck = smoothstep(0.88, 0.99, h0 * 8.0) * smoothstep(0.2, 0.9, slow);
    col += vec3(0.95, 0.98, 0.95) * fleck * 0.22;

    float fog = smoothstep(520.0, 2500.0, dist);
    col = mix(col, uFog, fog);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function makeSkyUniforms(night = 0, cloudAmount = 0.6) {
  const p = night > 0.5 ? SKY_PALETTES.night : SKY_PALETTES.dusk;
  return {
    uTop: { value: new THREE.Color(p.top) },
    uMid: { value: new THREE.Color(p.mid) },
    uHorizon: { value: new THREE.Color(p.horizon) },
    uLow: { value: new THREE.Color(p.low) },
    uCloudLit: { value: new THREE.Color(p.cloudLit) },
    uCloudDark: { value: new THREE.Color(p.cloudDark) },
    uSunColor: { value: new THREE.Color(p.sun) },
    uMoonColor: { value: new THREE.Color(p.moon) },
    uSunDir: { value: SUN_DIR.clone() },
    uMoonDir: { value: MOON_DIR.clone() },
    uTime: { value: 0 },
    uNight: { value: night },
    uCloudAmount: { value: cloudAmount },
  };
}

function makeSkyMaterial(night = 0, cloudAmount = 0.6) {
  return new THREE.ShaderMaterial({
    uniforms: makeSkyUniforms(night, cloudAmount),
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: true,
  });
}

export function createSky(scene) {
  const material = makeSkyMaterial(0, SKY_PALETTES.dusk.cloudAmount);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(4200, 48, 24), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  scene.add(mesh);

  const seaUniforms = {
    uDeep: { value: new THREE.Color(SKY_PALETTES.dusk.seaDeep) },
    uShallow: { value: new THREE.Color(SKY_PALETTES.dusk.seaShallow) },
    uReflect: { value: new THREE.Color(SKY_PALETTES.dusk.seaReflect) },
    uSpec: { value: new THREE.Color(SKY_PALETTES.dusk.seaSpec) },
    uFog: { value: new THREE.Color(SKY_PALETTES.dusk.fog) },
    uLightDir: { value: new THREE.Vector3(-0.57, 0.2, 0.41).normalize() },
    uTime: { value: 0 },
  };
  const seaMaterial = new THREE.ShaderMaterial({
    uniforms: seaUniforms,
    vertexShader: SEA_VERT,
    fragmentShader: SEA_FRAG,
    fog: false,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(5600, 5600, 160, 160), seaMaterial);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.52;
  sea.frustumCulled = false;
  scene.add(sea);

  const tmpA = new THREE.Color();
  const tmpB = new THREE.Color();
  const blendColor = (target, key, t) => {
    tmpA.setHex(SKY_PALETTES.dusk[key]);
    tmpB.setHex(SKY_PALETTES.night[key]);
    target.copy(tmpA).lerp(tmpB, t);
  };

  const state = {
    fogColor: new THREE.Color(SKY_PALETTES.dusk.fog),
    fogDensity: SKY_PALETTES.dusk.fogDensity,
    hemiSky: new THREE.Color(SKY_PALETTES.dusk.hemiSky),
    hemiGround: new THREE.Color(SKY_PALETTES.dusk.hemiGround),
    hemiIntensity: SKY_PALETTES.dusk.hemiIntensity,
    sunColor: new THREE.Color(SKY_PALETTES.dusk.sunColor),
    sunIntensity: SKY_PALETTES.dusk.sunIntensity,
    exposure: SKY_PALETTES.dusk.exposure,
    nightT: 0,
  };

  function update(dt, targetNight, camera, elapsed) {
    const speed = 1.9;
    state.nightT += Math.sign(targetNight - state.nightT) * Math.min(Math.abs(targetNight - state.nightT), dt * speed);
    const t = state.nightT;

    const u = material.uniforms;
    blendColor(u.uTop.value, 'top', t);
    blendColor(u.uMid.value, 'mid', t);
    blendColor(u.uHorizon.value, 'horizon', t);
    blendColor(u.uLow.value, 'low', t);
    blendColor(u.uCloudLit.value, 'cloudLit', t);
    blendColor(u.uCloudDark.value, 'cloudDark', t);
    blendColor(u.uSunColor.value, 'sun', t);
    blendColor(u.uMoonColor.value, 'moon', t);
    u.uNight.value = t;
    u.uTime.value = elapsed;
    u.uCloudAmount.value = THREE.MathUtils.lerp(SKY_PALETTES.dusk.cloudAmount, SKY_PALETTES.night.cloudAmount, t);

    seaUniforms.uTime.value = elapsed;
    blendColor(seaUniforms.uDeep.value, 'seaDeep', t);
    blendColor(seaUniforms.uShallow.value, 'seaShallow', t);
    blendColor(seaUniforms.uReflect.value, 'seaReflect', t);
    blendColor(seaUniforms.uSpec.value, 'seaSpec', t);
    blendColor(seaUniforms.uFog.value, 'fog', t);

    const duskDir = new THREE.Vector3(-0.72, 0.15, 0.48).normalize();
    const nightDir = new THREE.Vector3(0.38, 0.3, -0.48).normalize();
    seaUniforms.uLightDir.value.copy(duskDir).lerp(nightDir, t).normalize();

    blendColor(state.fogColor, 'fog', t);
    blendColor(state.hemiSky, 'hemiSky', t);
    blendColor(state.hemiGround, 'hemiGround', t);
    blendColor(state.sunColor, 'sunColor', t);
    state.hemiIntensity = THREE.MathUtils.lerp(SKY_PALETTES.dusk.hemiIntensity, SKY_PALETTES.night.hemiIntensity, t);
    state.sunIntensity = THREE.MathUtils.lerp(SKY_PALETTES.dusk.sunIntensity, SKY_PALETTES.night.sunIntensity, t);
    state.fogDensity = Math.max(
      FOG_MIN_DENSITY,
      THREE.MathUtils.lerp(SKY_PALETTES.dusk.fogDensity, SKY_PALETTES.night.fogDensity, t)
    );
    state.exposure = THREE.MathUtils.lerp(SKY_PALETTES.dusk.exposure, SKY_PALETTES.night.exposure, t);

    if (camera) mesh.position.copy(camera.position);
    return state;
  }

  return { mesh, material, sea, seaMaterial, update, state };
}

export function createEnvironmentMaps(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileCubemapShader();
  const maps = {};
  for (const mode of ['dusk', 'night']) {
    const night = mode === 'night' ? 1 : 0;
    const envScene = new THREE.Scene();
    const skyMat = makeSkyMaterial(night, SKY_PALETTES[mode].cloudAmount * 0.7);
    skyMat.uniforms.uTime.value = 4.2;
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), skyMat));
    const floorColor = new THREE.Color(mode === 'night' ? 0x0c1028 : 0x4a3a58);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(58, 24),
      new THREE.MeshBasicMaterial({ color: floorColor, side: THREE.DoubleSide })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -4;
    envScene.add(floor);
    const rt = pmrem.fromScene(envScene, 0.03, 0.1, 300);
    maps[mode] = rt.texture;
    skyMat.dispose();
    floor.geometry.dispose();
    floor.material.dispose();
  }
  pmrem.dispose();
  return maps;
}
