import * as THREE from 'three';

/* ---------- procedural canvas textures (no external assets) ---------- */
export function makeCanvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.anisotropy = Math.min(8, opts.aniso || 4);
  return t;
}

/* value-noise grayscale, used as bump maps so flat materials catch light */
function noiseCanvas(size, blobs, contrast) {
  return makeCanvasTex(size, size, (g) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
    for (let i = 0; i < blobs; i++) {
      const x = Math.random() * size, y = Math.random() * size;
      const r = 2 + Math.random() * size * 0.12;
      const v = 128 + (Math.random() - 0.5) * contrast;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(${v|0},${v|0},${v|0},0.55)`);
      grad.addColorStop(1, 'rgba(128,128,128,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }, { data: true });
}

export const TEX = {
  roof: makeCanvasTex(64, 256, (g, w, h) => {
    g.fillStyle = '#4a5670'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2b3345'; g.fillRect(0, 0, 5, h);          // rib seam
    g.fillStyle = '#66748e'; g.fillRect(5, 0, 4, h);          // rib highlight
    g.fillStyle = '#3a4459'; g.fillRect(9, 0, 2, h);          // rib shadow
    for (let y = 0; y < h; y += 32) {                          // tile courses
      g.fillStyle = 'rgba(15,20,32,0.30)'; g.fillRect(0, y, w, 2);
      g.fillStyle = 'rgba(150,165,195,0.10)'; g.fillRect(0, y + 2, w, 1);
    }
    for (let i = 0; i < 240; i++) {                            // speckle
      const v = 60 + Math.random() * 40;
      g.fillStyle = `rgba(${v},${v + 8},${v + 20},0.10)`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }),
  lattice: makeCanvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#221812'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#7e4030'; g.lineWidth = 5;
    for (let x = 16; x < w; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 16; y < h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = '#8a4a33'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
  }),
  door: makeCanvasTex(128, 192, (g, w, h) => {
    g.fillStyle = '#6d2c1f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#57221a';
    g.fillRect(10, 12, 50, 80); g.fillRect(68, 12, 50, 80);
    g.fillRect(10, 104, 50, 72); g.fillRect(68, 104, 50, 72);
    g.fillStyle = '#d9a441';
    g.beginPath(); g.arc(56, 100, 4, 0, 7); g.fill();
    g.beginPath(); g.arc(72, 100, 4, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
  }),
  plasterBump: noiseCanvas(128, 260, 60),
  stoneBump: noiseCanvas(128, 320, 110),
  latticeAlpha: makeCanvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff'; g.lineWidth = 5;
    for (let x = 16; x < w; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 16; y < h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
  }, { data: true }),
  plazaFade: makeCanvasTex(256, 256, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, w * 0.18, w / 2, h / 2, w * 0.5);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.75, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  }, { data: true, clamp: true }),
  streak: makeCanvasTex(64, 64, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.8)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.8)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath(); g.ellipse(w / 2, h / 2, w / 2, h / 6, 0, 0, 7); g.fill();
  }, { clamp: true }),
  woodGrain: makeCanvasTex(64, 256, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) {
      const v = 128 + Math.sin(y * 0.35) * 18 + (Math.random() - 0.5) * 26;
      g.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`;
      g.fillRect(0, y, w, 2);
    }
  }, { data: true }),
  halo: makeCanvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.22, 'rgba(255,255,255,0.5)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.16)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, { clamp: true }),
  gravelRing: makeCanvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8c8c8c'; g.fillRect(0, 0, w, h);
    for (let r = 6; r < w * 0.75; r += 7) {                    // raked concentric rings
      g.strokeStyle = r % 14 ? 'rgba(255,255,255,0.30)' : 'rgba(0,0,0,0.30)';
      g.lineWidth = 2.5;
      g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke();
    }
    for (let i = 0; i < 500; i++) {
      const v = 110 + Math.random() * 60;
      g.fillStyle = `rgba(${v},${v},${v},0.12)`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }, { data: true }),
  mist: makeCanvasTex(128, 64, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.save(); g.translate(w / 2, h / 2); g.scale(1, 0.42); g.translate(-w / 2, -h / 2);
    g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, 7); g.fill();
    g.restore();
  }, { clamp: true }),
  petal: makeCanvasTex(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,196,214,0.95)');
    grad.addColorStop(0.55, 'rgba(252,158,190,0.60)');
    grad.addColorStop(1, 'rgba(244,132,168,0)');
    g.fillStyle = grad;
    g.beginPath(); g.ellipse(32, 32, 30, 21, 0.6, 0, 7); g.fill();
  }, { clamp: true }),
};

/* ---------- material registry ---------- */
export const M = {
  plaster:  new THREE.MeshStandardMaterial({ color: 0xf0e7d5, roughness: 0.95, bumpMap: TEX.plasterBump, bumpScale: 0.6 }),
  wood:     new THREE.MeshStandardMaterial({ color: 0xa23d2b, roughness: 0.62, bumpMap: TEX.woodGrain, bumpScale: 0.25 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x6f2a1e, roughness: 0.7, side: THREE.DoubleSide, bumpMap: TEX.woodGrain, bumpScale: 0.25 }),
  lacquer:  new THREE.MeshStandardMaterial({ color: 0x241c1a, roughness: 0.45 }),
  stone:    new THREE.MeshStandardMaterial({ color: 0x8d8779, roughness: 1, bumpMap: TEX.stoneBump, bumpScale: 0.8 }),
  stoneDark:new THREE.MeshStandardMaterial({ color: 0x767061, roughness: 1, bumpMap: TEX.stoneBump, bumpScale: 0.8 }),
  gravel:   new THREE.MeshStandardMaterial({ color: 0x8d8779, roughness: 1, bumpMap: TEX.gravelRing, bumpScale: 1.2, alphaMap: TEX.plazaFade, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }),
  gold:     new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.85, roughness: 0.3, emissive: 0x2a1c05, envMapIntensity: 1.4 }),
  roof:     new THREE.MeshStandardMaterial({ map: TEX.roof, roughness: 0.8, metalness: 0.08, side: THREE.DoubleSide }),
  ground:   new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
  water:    new THREE.MeshStandardMaterial({ color: 0x1d4a55, roughness: 0.14, metalness: 0, envMapIntensity: 1.1, transparent: true, opacity: 0.66, depthWrite: false }),
  lattice:  new THREE.MeshStandardMaterial({ map: TEX.lattice, roughness: 0.9, emissive: 0xff9a4a, emissiveMap: TEX.lattice, emissiveIntensity: 0, alphaMap: TEX.latticeAlpha, alphaTest: 0.5 }),
  winBack:  new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 1, emissive: 0xff9a4a, emissiveIntensity: 0 }),
  silo:     new THREE.MeshBasicMaterial({ color: 0x140c08 }),
  wind:     new THREE.MeshBasicMaterial({ color: 0xcfe2ee, transparent: true, opacity: 0.20, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
  windPt:   new THREE.PointsMaterial({ color: 0xd8e8f2, size: 0.55, map: TEX.streak, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending }),
  dragon:   new THREE.MeshStandardMaterial({ color: 0x2c6e4e, roughness: 0.5, emissive: 0x0c3a26, emissiveIntensity: 0.9, transparent: true, opacity: 0.92, fog: false }),
  dragonMane: new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.6, emissive: 0x664f2a, emissiveIntensity: 0.35, fog: false }),
  dragonEye:  new THREE.MeshBasicMaterial({ color: 0xff7a4a, fog: false }),
  dragonBelly: new THREE.MeshStandardMaterial({ color: 0xe8d8a8, roughness: 0.6, fog: false }),
  door:     new THREE.MeshStandardMaterial({ map: TEX.door, roughness: 0.8, side: THREE.DoubleSide }),
  glow:     new THREE.MeshStandardMaterial({ color: 0x1a0f08, emissive: 0xff8f3f, emissiveIntensity: 2.2, roughness: 1 }),
  interior: new THREE.MeshStandardMaterial({ color: 0x120a06, emissive: 0xff9a4a, emissiveIntensity: 1.4, roughness: 1 }),
  blossom:  new THREE.MeshStandardMaterial({ color: 0xf2b8c8, roughness: 1, flatShading: true }),
  bark:     new THREE.MeshStandardMaterial({ color: 0x4a3628, roughness: 1 }),
  pine:     new THREE.MeshStandardMaterial({ color: 0x2e4632, roughness: 1, flatShading: true }),
  moss:     new THREE.MeshStandardMaterial({ color: 0x3a5230, roughness: 1, flatShading: true }),
  grass:    new THREE.MeshStandardMaterial({ color: 0x5a7a44, roughness: 1 }),
  bamboo:   new THREE.MeshStandardMaterial({ color: 0x7d9b5a, roughness: 0.8 }),
  rock:     new THREE.MeshStandardMaterial({ color: 0x6d6a63, roughness: 1, flatShading: true }),
  hill:     new THREE.MeshBasicMaterial({ color: 0x2b3450 }),
  mist:     new THREE.MeshBasicMaterial({ map: TEX.mist, transparent: true, opacity: 0.10, depthWrite: false }),
};