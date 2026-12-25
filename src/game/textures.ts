import * as THREE from 'three';

export interface PlanetTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface TextureLibrary {
  planets: PlanetTextureSet[];
  ringMaps: THREE.CanvasTexture[];
  glowMap: THREE.CanvasTexture;
  skyMap: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function createPlanetSet(
  palette: { base: string; mid: string; light: string; dark: string; accent: string },
  style: 'banded' | 'cratered' | 'ridged' | 'crystalline' | 'swirl',
  seed: number,
  maxAniso: number
): PlanetTextureSet {
  const w = 512;
  const h = 256;
  const rng = seededRandom(seed);

  const [colCanvas, cCtx] = makeCanvas(w, h);
  const [bumpCanvas, bCtx] = makeCanvas(w, h);
  const [roughCanvas, rCtx] = makeCanvas(w, h);

  // Base gradient fill
  const grad = cCtx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, palette.dark);
  grad.addColorStop(0.25, palette.mid);
  grad.addColorStop(0.52, palette.base);
  grad.addColorStop(0.78, palette.mid);
  grad.addColorStop(1, palette.dark);
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  rCtx.fillStyle = style === 'crystalline' ? '#8c8c8c' : '#c0c0c0';
  rCtx.fillRect(0, 0, w, h);

  // Horizontal latitude bands for gas/layered feel
  const bandCount = style === 'banded' ? 28 : 14;
  for (let i = 0; i < bandCount; i++) {
    const y = rng() * h;
    const bh = (style === 'banded' ? 4 : 8) + rng() * (style === 'banded' ? 18 : 24);
    const pick = rng();
    cCtx.globalAlpha = 0.14 + rng() * 0.24;
    cCtx.fillStyle = pick < 0.35 ? palette.light : pick < 0.7 ? palette.dark : palette.accent;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) {
      const wave = Math.sin((x / w) * Math.PI * 2 * (1 + (i % 3)) + i) * (style === 'swirl' ? 9 : 4);
      cCtx.lineTo(x, y + wave);
    }
    for (let x = w; x >= 0; x -= 32) {
      const wave = Math.sin((x / w) * Math.PI * 2 * (1 + (i % 3)) + i) * (style === 'swirl' ? 9 : 4);
      cCtx.lineTo(x, y + bh + wave);
    }
    cCtx.closePath();
    cCtx.fill();

    // Sync subtle bump & roughness
    bCtx.globalAlpha = 0.18;
    bCtx.fillStyle = pick < 0.5 ? '#a8a8a8' : '#585858';
    bCtx.fillRect(0, y, w, bh * 0.7);

    rCtx.globalAlpha = 0.22;
    rCtx.fillStyle = pick < 0.5 ? '#969696' : '#d8d8d8';
    rCtx.fillRect(0, y, w, bh * 0.8);
  }
  cCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  rCtx.globalAlpha = 1;

  // Surface landmarks (craters, storms, crystalline facets, ridges)
  if (style === 'cratered' || style === 'ridged') {
    const count = style === 'cratered' ? 36 : 22;
    for (let i = 0; i < count; i++) {
      const cx = rng() * w;
      const cy = 20 + rng() * (h - 40);
      const r = 5 + rng() * 20;
      const rim = cCtx.createRadialGradient(cx - r * 0.18, cy - r * 0.18, r * 0.15, cx, cy, r);
      rim.addColorStop(0, palette.dark);
      rim.addColorStop(0.68, palette.mid);
      rim.addColorStop(0.86, palette.light);
      rim.addColorStop(1, 'rgba(0,0,0,0)');
      cCtx.globalAlpha = 0.34;
      cCtx.fillStyle = rim;
      cCtx.beginPath();
      cCtx.ellipse(cx, cy, r * 1.15, r * 0.85, 0, 0, Math.PI * 2);
      cCtx.fill();

      const bRim = bCtx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      bRim.addColorStop(0, '#2a2a2a');
      bRim.addColorStop(0.7, '#5c5c5c');
      bRim.addColorStop(0.9, '#e0e0e0');
      bRim.addColorStop(1, 'rgba(128,128,128,0)');
      bCtx.globalAlpha = 0.55;
      bCtx.fillStyle = bRim;
      bCtx.beginPath();
      bCtx.ellipse(cx, cy, r * 1.15, r * 0.85, 0, 0, Math.PI * 2);
      bCtx.fill();

      rCtx.globalAlpha = 0.35;
      rCtx.fillStyle = '#e8e8e8';
      rCtx.beginPath();
      rCtx.ellipse(cx, cy, r, r * 0.8, 0, 0, Math.PI * 2);
      rCtx.fill();
    }
  } else if (style === 'banded' || style === 'swirl') {
    // Great storm ovals
    for (let i = 0; i < 6; i++) {
      const cx = rng() * w;
      const cy = 48 + rng() * (h - 96);
      const rx = 16 + rng() * 24;
      const ry = 8 + rng() * 12;
      const sGrad = cCtx.createRadialGradient(cx, cy, 2, cx, cy, rx);
      sGrad.addColorStop(0, palette.light);
      sGrad.addColorStop(0.45, palette.accent);
      sGrad.addColorStop(0.85, palette.dark);
      sGrad.addColorStop(1, 'rgba(0,0,0,0)');
      cCtx.globalAlpha = 0.55;
      cCtx.fillStyle = sGrad;
      cCtx.beginPath();
      cCtx.ellipse(cx, cy, rx, ry, (rng() - 0.5) * 0.15, 0, Math.PI * 2);
      cCtx.fill();
    }
  } else if (style === 'crystalline') {
    // Faceted tectonic plates / icy continents
    for (let i = 0; i < 28; i++) {
      const cx = rng() * w;
      const cy = 18 + rng() * (h - 36);
      const r = 10 + rng() * 26;
      const sides = 5 + Math.floor(rng() * 3);
      cCtx.globalAlpha = 0.24;
      cCtx.fillStyle = i % 2 === 0 ? palette.light : palette.accent;
      cCtx.beginPath();
      for (let k = 0; k < sides; k++) {
        const ang = (k / sides) * Math.PI * 2 + rng() * 0.3;
        const px = cx + Math.cos(ang) * r * (0.7 + rng() * 0.45);
        const py = cy + Math.sin(ang) * r * 0.65;
        if (k === 0) cCtx.moveTo(px, py);
        else cCtx.lineTo(px, py);
      }
      cCtx.closePath();
      cCtx.fill();

      rCtx.globalAlpha = 0.32;
      rCtx.fillStyle = i % 2 === 0 ? '#3a3a3a' : '#b8b8b8';
      rCtx.fill();
    }
  }

  // Subtle fine surface grain
  cCtx.globalAlpha = 0.08;
  for (let i = 0; i < 420; i++) {
    cCtx.fillStyle = rng() > 0.5 ? '#ffffff' : '#000000';
    cCtx.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 1 + rng() * 2);
  }
  cCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  rCtx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = maxAniso;

  return { map, bumpMap, roughnessMap };
}

function createRingTexture(primaryHex: string, secondaryHex: string, seed: number, maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 32);
  const rng = seededRandom(seed);
  ctx.clearRect(0, 0, 512, 32);
  for (let x = 0; x < 512; x++) {
    const t = x / 512;
    const edgeFade = Math.sin(t * Math.PI);
    const gap = Math.sin(t * 28 + seed) > 0.72 || Math.abs(t - 0.58) < 0.035;
    const alpha = gap ? 0.05 : edgeFade * (0.35 + rng() * 0.45);
    ctx.fillStyle = t < 0.5 ? primaryHex : secondaryHex;
    ctx.globalAlpha = alpha;
    ctx.fillRect(x, 0, 1, 32);
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createGlowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.28, 'rgba(255, 232, 158, 0.68)');
  g.addColorStop(0.62, 'rgba(130, 110, 220, 0.22)');
  g.addColorStop(1, 'rgba(29, 20, 64, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCosmicSkyTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#0c0820');
  grad.addColorStop(0.32, '#171038');
  grad.addColorStop(0.54, '#241852');
  grad.addColorStop(0.75, '#19113c');
  grad.addColorStop(1, '#0b071d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft painterly nebula clouds matching the Orbit Hop palette
  const nebulae = [
    { x: 220, y: 210, r: 220, c: 'rgba(79, 209, 197, 0.14)' },
    { x: 540, y: 265, r: 280, c: 'rgba(183, 148, 246, 0.18)' },
    { x: 820, y: 195, r: 210, c: 'rgba(244, 124, 168, 0.12)' },
    { x: 370, y: 310, r: 200, c: 'rgba(255, 138, 101, 0.11)' },
    { x: 960, y: 290, r: 210, c: 'rgba(246, 196, 83, 0.08)' },
  ];
  for (const n of nebulae) {
    const ng = ctx.createRadialGradient(n.x, n.y, 10, n.x, n.y, n.r);
    ng.addColorStop(0, n.c);
    ng.addColorStop(1, 'rgba(24, 16, 54, 0)');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle distant pinpoint stars baked into sky dome
  const rng = seededRandom(909);
  for (let i = 0; i < 480; i++) {
    const sx = rng() * 1024;
    const sy = rng() * 512;
    const sr = rng() < 0.85 ? 0.65 : 1.35;
    ctx.fillStyle = rng() < 0.2 ? '#ffe6a8' : rng() < 0.45 ? '#a9f3eb' : '#d8d0ff';
    ctx.globalAlpha = 0.22 + rng() * 0.62;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createTextureLibrary(renderer: THREE.WebGLRenderer): TextureLibrary {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const planets: PlanetTextureSet[] = [
    createPlanetSet(
      { base: '#ff8a65', mid: '#e06346', light: '#ffc7a6', dark: '#7b2c2a', accent: '#f6c453' },
      'cratered',
      101,
      maxAniso
    ),
    createPlanetSet(
      { base: '#4fd1c5', mid: '#2c9b9a', light: '#b5f5ec', dark: '#134959', accent: '#80e5ff' },
      'crystalline',
      202,
      maxAniso
    ),
    createPlanetSet(
      { base: '#b794f6', mid: '#805ad5', light: '#e9d8fd', dark: '#37216b', accent: '#f47ca8' },
      'banded',
      303,
      maxAniso
    ),
    createPlanetSet(
      { base: '#f6c453', mid: '#d6972c', light: '#fff1b5', dark: '#6d4414', accent: '#ff8a65' },
      'swirl',
      404,
      maxAniso
    ),
    createPlanetSet(
      { base: '#f47ca8', mid: '#cc4b7e', light: '#ffd1e3', dark: '#5e1d3c', accent: '#b794f6' },
      'ridged',
      505,
      maxAniso
    ),
  ];

  const ringMaps = [
    createRingTexture('#ffd6b8', '#ff8a65', 11, maxAniso),
    createRingTexture('#a7f3ec', '#4fd1c5', 22, maxAniso),
    createRingTexture('#e2d4ff', '#b794f6', 33, maxAniso),
    createRingTexture('#fff0b3', '#f6c453', 44, maxAniso),
    createRingTexture('#ffccd9', '#f47ca8', 55, maxAniso),
  ];

  const glowMap = createGlowTexture();
  const skyMap = createCosmicSkyTexture(maxAniso);

  return {
    planets,
    ringMaps,
    glowMap,
    skyMap,
    dispose() {
      for (const p of planets) {
        p.map.dispose();
        p.bumpMap.dispose();
        p.roughnessMap.dispose();
      }
      for (const r of ringMaps) r.dispose();
      glowMap.dispose();
      skyMap.dispose();
    },
  };
}
