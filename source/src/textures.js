import * as THREE from 'three';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(canvas, { repeat = null, anisotropy = 8, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function createAsphaltTexture() {
  const W = 768;
  const H = 1024;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3a3c46';
  ctx.fillRect(0, 0, W, H);

  const rng = mulberry32(4117);
  for (let i = 0; i < 16000; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const s = rng() * 2.2 + 0.4;
    const v = Math.floor(46 + rng() * 42);
    ctx.fillStyle = `rgba(${v},${v + 1},${v + 5},${0.14 + rng() * 0.25})`;
    ctx.fillRect(x, y, s, s);
  }
  for (let i = 0; i < 60; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const g = ctx.createLinearGradient(x, y, x + rng() * 120 - 60, y + rng() * 220);
    g.addColorStop(0, 'rgba(20,20,26,0)');
    g.addColorStop(0.5, 'rgba(20,20,26,0.16)');
    g.addColorStop(1, 'rgba(20,20,26,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 55, y, 130, 230);
  }

  const edge = 0.058 * W;
  const yellow = '#f2bb46';
  const white = '#e9e1cd';

  ctx.globalAlpha = 0.94;
  ctx.fillStyle = white;
  ctx.fillRect(edge - 5, 0, 11, H);
  ctx.fillRect(W - edge - 6, 0, 11, H);

  ctx.fillStyle = yellow;
  ctx.fillRect(W * 0.5 - 11, 0, 8, H);
  ctx.fillRect(W * 0.5 + 4, 0, 8, H);

  ctx.fillStyle = white;
  const dash = H * 0.3;
  const gap = H * 0.2;
  for (const x of [W * 0.25, W * 0.75]) {
    for (let y = -gap; y < H + dash; y += dash + gap) {
      ctx.fillRect(x - 4, y, 8, dash);
    }
  }

  for (let i = 0; i < 240; i++) {
    const x = rng() * W;
    const y = rng() * H;
    ctx.fillStyle = 'rgba(60,60,68,0.35)';
    ctx.fillRect(x, y, 4 + rng() * 14, 1 + rng() * 3);
  }
  ctx.globalAlpha = 1;
  return toTexture(c, { repeat: [1, 1], anisotropy: 16 });
}

export function createConcreteTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c9bfb4';
  ctx.fillRect(0, 0, 512, 512);
  const rng = mulberry32(909);
  for (let i = 0; i < 7000; i++) {
    const v = 170 + Math.floor(rng() * 50);
    ctx.fillStyle = `rgba(${v},${v - 5},${v - 10},${0.1 + rng() * 0.2})`;
    ctx.fillRect(rng() * 512, rng() * 512, 1 + rng() * 3, 1 + rng() * 3);
  }
  ctx.strokeStyle = 'rgba(95,88,84,0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * 128);
    ctx.lineTo(512, i * 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i * 128, 0);
    ctx.lineTo(i * 128, 512);
    ctx.stroke();
  }
  return toTexture(c, { repeat: [1, 1], anisotropy: 8 });
}

export function createSandTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, '#eac492');
  g.addColorStop(0.5, '#e3b784');
  g.addColorStop(1, '#d9a977');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  const rng = mulberry32(3041);
  for (let i = 0; i < 12000; i++) {
    const shade = rng();
    ctx.fillStyle =
      shade > 0.5
        ? `rgba(255,235,200,${0.08 + rng() * 0.18})`
        : `rgba(120,86,56,${0.06 + rng() * 0.18})`;
    ctx.fillRect(rng() * 512, rng() * 512, 1 + rng() * 2.5, 1 + rng() * 2.5);
  }
  for (let i = 0; i < 18; i++) {
    ctx.strokeStyle = `rgba(133,96,64,${0.08 + rng() * 0.1})`;
    ctx.lineWidth = 1.5 + rng() * 2;
    const y = rng() * 512;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const yy = y + Math.sin((x / 512) * Math.PI * 2 + i) * 9;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  return toTexture(c, { repeat: [4, 4], anisotropy: 8 });
}

export function createCheckerTexture(cols = 12, rows = 3) {
  const W = 1024;
  const H = 256;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const cw = W / cols;
  const ch = H / rows;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f7f2e7' : '#16161d';
      ctx.fillRect(x * cw, y * ch, cw + 1, ch + 1);
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 0, W, 14);
  return toTexture(c, { anisotropy: 8 });
}

export function createGlowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.35)') {
  const c = makeCanvas(160, 160);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(80, 80, 0, 80, 80, 80);
  g.addColorStop(0, inner);
  g.addColorStop(0.22, mid);
  g.addColorStop(0.55, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 160, 160);
  return toTexture(c, { anisotropy: 2 });
}

export function createFoamTexture() {
  const W = 256;
  const H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  const data = img.data;
  const TAU = Math.PI * 2;
  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const s1 = Math.sin(TAU * (v * 4 + 0.1 * Math.sin(TAU * u * 2) + 0.02 * Math.sin(TAU * u * 5 + 1.2)));
      const s2 = Math.sin(TAU * (v * 9 + u * 0.35 + 0.08 * Math.sin(TAU * u * 3)));
      const s3 = Math.sin(TAU * (v * 2 + 0.06 * Math.sin(TAU * u)));
      const streak = Math.pow(Math.max(0, s1 - 0.34) / 0.66, 1.6);
      const bubbles = Math.pow(Math.max(0, s2 - 0.62) / 0.38, 2.0) * 0.55;
      const wash = Math.pow(Math.max(0, s3 - 0.2) / 0.8, 1.2) * 0.34;
      const edge = smooth(0, 0.3, u) * (1 - smooth(0.7, 1, u));
      const grain = 0.55 + 0.45 * Math.sin(TAU * (u * 3 + v * 5 + 0.3));
      let alpha = (streak * 0.95 + bubbles + wash) * edge * grain;
      alpha = Math.pow(Math.min(1, alpha), 0.9);
      const i = (y * W + x) * 4;
      data[i] = 255;
      data[i + 1] = 251;
      data[i + 2] = 245;
      data[i + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createPalmFrondTexture(variant = 0) {
  const W = 256;
  const H = 1024;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const rng = mulberry32(1200 + variant * 97);
  const palettes = [
    ['#315039', '#467243', '#6b9b52', '#27432f'],
    ['#385a3c', '#4f7b46', '#82a95a', '#2d4a34'],
    ['#2f4a3f', '#447059', '#649778', '#263d36'],
  ];
  const pal = palettes[variant % palettes.length];
  const cx = W / 2;

  for (let side = -1; side <= 1; side += 2) {
    const count = 40;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const y = H - 42 - t * (H - 92);
      const len = (1 - Math.pow(t, 1.6) * 0.72) * (118 + 20 * Math.sin(t * 3.1));
      const angle = (0.96 - t * 0.48) * (0.92 + rng() * 0.12);
      const ex = cx + side * Math.cos(angle) * len * -1 * -1;
      const ey = y - Math.sin(angle) * len + t * 26;
      const w = 11 - t * 3.5;
      const grad = ctx.createLinearGradient(cx, y, ex, ey);
      grad.addColorStop(0, pal[3]);
      grad.addColorStop(0.45, pal[rng() > 0.5 ? 0 : 1]);
      grad.addColorStop(1, pal[2]);
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(4, w);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + side * 3, y);
      ctx.quadraticCurveTo(
        cx + side * len * 0.45,
        y - len * 0.45 + rng() * 8,
        cx + side * len * 0.96,
        y - len * 0.8 + t * 38 + rng() * 6
      );
      ctx.stroke();
    }
  }

  const stemGrad = ctx.createLinearGradient(0, H - 45, 0, 36);
  stemGrad.addColorStop(0, '#71804a');
  stemGrad.addColorStop(1, '#3f5638');
  ctx.strokeStyle = stemGrad;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, H - 28);
  ctx.quadraticCurveTo(cx + 4, H * 0.55, cx, 34);
  ctx.stroke();

  const tex = toTexture(c, { anisotropy: 4 });
  return tex;
}

const FONT_STACKS = {
  script: '"Brush Script MT", "Snell Roundhand", "Apple Chancery", "Segoe Script", cursive',
  deco: '"Futura", "Avenir Next Condensed", "Trebuchet MS", "Arial Narrow", sans-serif',
  heavy: '"Avenir Next Condensed", "Futura", "Impact", "Arial Narrow", sans-serif',
  serif: '"Didot", "Bodoni 72", "Times New Roman", serif',
};

export function createNeonSignTexture(text, opts = {}) {
  const {
    color = '#ff4fb0',
    sub = '',
    style = 'script',
    width = 1024,
    height = 256,
    transparent = true,
    bg = '#090b20',
    border = true,
    fill = '#fff5fb',
    textColor = null,
    sizeScale = 1,
    italic = style === 'script' || style === 'heavy',
    weight = 700,
  } = opts;
  const c = makeCanvas(width, height);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, width, height);

  if (!transparent) {
    ctx.fillStyle = bg;
    roundRect(ctx, 6, 6, width - 12, height - 12, Math.min(34, height * 0.16));
    ctx.fill();
    if (border) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 6;
      ctx.shadowColor = color;
      ctx.shadowBlur = 20;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.32)';
      ctx.lineWidth = 2;
      roundRect(ctx, 20, 20, width - 40, height - 40, Math.min(24, height * 0.12));
      ctx.stroke();
    }
  }

  const family = FONT_STACKS[style] || FONT_STACKS.deco;
  const hasSub = Boolean(sub);
  const mainH = hasSub ? height * 0.58 : height * 0.74;
  let fontSize = mainH * sizeScale;
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${fontSize}px ${family}`;
  let tw = ctx.measureText(text).width;
  const maxW = width * 0.86;
  if (tw > maxW) {
    fontSize *= maxW / tw;
    ctx.font = `${italic ? 'italic ' : ''}${weight} ${fontSize}px ${family}`;
    tw = ctx.measureText(text).width;
  }
  const baseY = hasSub ? height * 0.53 : height * 0.5;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  const passes = [
    { blur: 36, width: 14, color, alpha: 0.9 },
    { blur: 16, width: 7, color, alpha: 0.9 },
    { blur: 4, width: 2.5, color: '#ffffff', alpha: 0.95 },
  ];
  for (const pass of passes) {
    ctx.save();
    ctx.globalAlpha = pass.alpha;
    ctx.shadowColor = color;
    ctx.shadowBlur = pass.blur;
    ctx.strokeStyle = pass.color;
    ctx.lineWidth = pass.width;
    ctx.strokeText(text, width / 2, baseY);
    ctx.restore();
  }
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.fillStyle = textColor || fill;
  ctx.fillText(text, width / 2, baseY);
  ctx.restore();

  if (hasSub) {
    const subSize = height * 0.16;
    ctx.font = `600 ${subSize}px ${FONT_STACKS.deco}`;
    const subTw = ctx.measureText(sub).width;
    let subFont = subSize;
    if (subTw > width * 0.74) {
      subFont *= (width * 0.74) / subTw;
    }
    ctx.font = `600 ${subFont}px ${FONT_STACKS.deco}`;
    ctx.fillStyle = '#fff1e7';
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    try {
      ctx.letterSpacing = '5px';
    } catch {
      /* ignore */
    }
    ctx.fillText(sub, width / 2, height * 0.82);
    ctx.shadowBlur = 0;
  }

  return toTexture(c, { anisotropy: 8 });
}

export function createMuralTexture(variant = 0) {
  const W = 1024;
  const H = 768;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const rng = mulberry32(730 + variant * 131);
  const themes = [
    { bg: '#7a4fbd', a: '#f7a35c', b: '#f7e8c7', c: '#55c7c1', d: '#e55a8f', word: 'VICE COAST' },
    { bg: '#ef6a62', a: '#f7d36b', b: '#2d8390', c: '#f8ead8', d: '#6c4eb5', word: 'NEON TIDE' },
    { bg: '#1f8b93', a: '#ff8f6b', b: '#ffe3a8', c: '#7052b8', d: '#f5538f', word: 'LUNA AZUL' },
  ];
  const th = themes[variant % themes.length];
  ctx.fillStyle = th.bg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = th.a;
  ctx.beginPath();
  ctx.arc(W * 0.72, H * 0.33, 155, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = th.b;
  ctx.beginPath();
  ctx.arc(W * 0.72, H * 0.33, 112, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = th.d;
  ctx.beginPath();
  ctx.arc(W * 0.72, H * 0.33, 76, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i % 2 === 0 ? th.b : th.c;
    ctx.globalAlpha = 0.82;
    ctx.beginPath();
    const y0 = H * 0.63 + i * 27;
    ctx.moveTo(0, y0);
    for (let x = 0; x <= W; x += 32) {
      ctx.lineTo(x, y0 + Math.sin(x * 0.018 + i * 1.25) * 19);
    }
    ctx.lineTo(W, y0 + 26);
    for (let x = W; x >= 0; x -= 32) {
      ctx.lineTo(x, y0 + 26 + Math.sin(x * 0.018 + i * 1.25) * 19);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#1a2f3b';
  const px = 120;
  const py = H * 0.78;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.quadraticCurveTo(px - 40, H * 0.52, px - 18, H * 0.28);
  ctx.quadraticCurveTo(px - 6, H * 0.53, px + 9, py);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 9; i++) {
    const ang = -2.8 + i * 0.47;
    const len = 125 + rng() * 64;
    ctx.strokeStyle = i % 2 ? '#1a2f3b' : '#123d3a';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px - 18, H * 0.29);
    ctx.quadraticCurveTo(
      px - 18 + Math.cos(ang) * len * 0.62,
      H * 0.29 + Math.sin(ang) * len * 0.7 - 40,
      px - 18 + Math.cos(ang) * len,
      H * 0.29 + Math.sin(ang) * len + 40
    );
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(W * 0.5, H * 0.5);
  ctx.rotate(-0.035);
  ctx.font = 'italic 900 152px "Avenir Next Condensed", "Futura", "Impact", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#182038';
  ctx.strokeText(th.word, 0, -24);
  ctx.fillStyle = '#fff0d8';
  ctx.fillText(th.word, 0, -24);
  ctx.restore();

  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = [th.b, th.d, th.c, '#ffffff'][i % 4];
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    const x = rng() * W;
    const y = rng() * H * 0.36;
    ctx.arc(x, y, 4 + rng() * 12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(255,255,255,0.08)');
  shade.addColorStop(1, 'rgba(10,10,30,0.22)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  return toTexture(c, { anisotropy: 8 });
}

export function createTowerTexture(seed = 1) {
  const W = 256;
  const H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const rng = mulberry32(seed * 757 + 19);
  const base = ctx.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#6d6597');
  base.addColorStop(1, '#3a3d6a');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  const cols = 8;
  const rows = 26;
  const cw = W / cols;
  const ch = H / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = rng() < 0.36;
      if (lit) {
        ctx.fillStyle = rng() > 0.35 ? '#ffd89a' : '#ffb47a';
        ctx.globalAlpha = 0.65 + rng() * 0.35;
      } else {
        ctx.fillStyle = rng() > 0.5 ? '#2b315d' : '#434a7d';
        ctx.globalAlpha = 0.85;
      }
      ctx.fillRect(col * cw + cw * 0.2, r * ch + ch * 0.22, cw * 0.6, ch * 0.52);
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(10,12,40,0.28)';
  for (let col = 1; col < cols; col++) ctx.fillRect(col * cw - 1, 0, 2, H);
  return toTexture(c, { anisotropy: 4 });
}

export function createArrowTexture(direction = 'straight') {
  const W = 256;
  const H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(244,235,211,0.9)';
  ctx.strokeStyle = 'rgba(30,30,38,0.3)';
  ctx.lineWidth = 6;
  const drawArrow = (dx, dy, { straight = false } = {}) => {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(Math.atan2(dx, -dy));
    ctx.beginPath();
    if (straight) {
      ctx.moveTo(-26, 160);
      ctx.lineTo(-26, -30);
      ctx.lineTo(-78, -30);
      ctx.lineTo(0, -165);
      ctx.lineTo(78, -30);
      ctx.lineTo(26, -30);
      ctx.lineTo(26, 160);
    } else {
      ctx.moveTo(-24, 160);
      ctx.lineTo(-24, -25);
      ctx.quadraticCurveTo(-24, -80, 26, -80);
      ctx.lineTo(26, -118);
      ctx.lineTo(104, -55);
      ctx.lineTo(26, 8);
      ctx.lineTo(26, -34);
      ctx.quadraticCurveTo(24, -34, 24, -25);
      ctx.lineTo(24, 160);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  if (direction === 'left') drawArrow(-1, 0);
  else if (direction === 'right') drawArrow(1, 0);
  else {
    drawArrow(0, -1, { straight: true });
  }
  return toTexture(c, { anisotropy: 8 });
}

export function createBannerTexture(text, sub = '', color = '#ff4fb0', bg = '#0b0d22') {
  const W = 768;
  const H = 192;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#11142e');
  g.addColorStop(0.5, '#1b1436');
  g.addColorStop(1, '#11142e');
  ctx.fillStyle = g;
  ctx.fillRect(8, 8, W - 16, H - 16);
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.strokeRect(12, 12, W - 24, H - 24);
  ctx.shadowBlur = 0;
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f8f1df' : '#161622';
    ctx.fillRect(22 + i * 25, 22, 25, 24);
    ctx.fillRect(W - 47 - i * 25, H - 46, 25, 24);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 900 104px "Avenir Next Condensed", "Futura", "Impact", sans-serif';
  ctx.fillStyle = '#fff4e4';
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.fillText(text, W / 2, sub ? H * 0.44 : H * 0.52);
  ctx.shadowBlur = 0;
  if (sub) {
    ctx.font = '600 30px "Futura", "Avenir Next Condensed", sans-serif';
    ctx.fillStyle = color;
    try {
      ctx.letterSpacing = '8px';
    } catch {
      /* ignore */
    }
    ctx.fillText(sub, W / 2, H * 0.77);
  }
  return toTexture(c, { anisotropy: 8 });
}

export function createLicensePlateTexture() {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2ead9';
  roundRect(ctx, 4, 4, 504, 248, 22);
  ctx.fill();
  ctx.strokeStyle = '#c74a5a';
  ctx.lineWidth = 12;
  roundRect(ctx, 14, 14, 484, 228, 16);
  ctx.stroke();
  ctx.fillStyle = '#1b2b4a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 40px "Futura", "Arial Narrow", sans-serif';
  ctx.fillText('SUNSHINE STATE', 256, 60);
  ctx.font = 'italic 900 128px "Avenir Next Condensed", "Futura", sans-serif';
  ctx.fillText('VICE 86', 256, 156);
  return toTexture(c, { anisotropy: 8 });
}

export function createCockpitGaugeTexture() {
  const c = makeCanvas(512, 256);
  return { canvas: c, ctx: c.getContext('2d'), texture: toTexture(c, { anisotropy: 4 }) };
}

export function drawCockpitGauge(gauge, kmh, gear, cpText) {
  const { ctx, canvas, texture } = gauge;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#090c1a');
  bg.addColorStop(1, '#151a31');
  ctx.fillStyle = bg;
  roundRect(ctx, 0, 0, W, H, 34);
  ctx.fill();
  ctx.strokeStyle = '#2fe0d0';
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 5;
  roundRect(ctx, 6, 6, W - 12, H - 12, 28);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ff6aa8';
  ctx.font = '700 26px "SF Mono", "Menlo", monospace';
  ctx.fillText('VICE COAST', 28, 46);

  ctx.fillStyle = '#fff4e6';
  ctx.font = 'italic 900 132px "Avenir Next Condensed", "Futura", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(kmh)).padStart(2, '0'), 218, 176);

  ctx.fillStyle = '#8fb6c9';
  ctx.font = '600 24px "Futura", sans-serif';
  ctx.fillText('KM/H', 218, 216);

  ctx.fillStyle = gear === 'R' ? '#ff6a7c' : '#48f0d8';
  ctx.font = '800 78px "SF Mono", "Menlo", monospace';
  ctx.fillText(gear, 400, 154);
  ctx.fillStyle = '#ffd37c';
  ctx.font = '700 26px "SF Mono", "Menlo", monospace';
  ctx.fillText(cpText, 400, 210);

  ctx.fillStyle = '#ffb15a';
  for (let i = 0; i < 12; i++) {
    ctx.globalAlpha = i < Math.round((kmh / 180) * 12) ? 0.95 : 0.16;
    roundRect(ctx, 28 + i * 18, 224, 10, 9, 3);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  texture.needsUpdate = true;
}
