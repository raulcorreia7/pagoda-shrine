import * as THREE from 'three';
import { ctx } from './ctx.js';
import { M, TEX, makeCanvasTex } from './materials.js';
import { CFG } from './config.js';
import { setHour as rcSetHour } from './cascades.js';
import { setHourGlow } from './pagoda.js';
import { A } from './audio.js';
let pondMesh = null;
const _sd = new THREE.Vector3();
let petalMat = null, petalsUserOn = true;
export const propRefs = { torii: null, basin: null };
let dragonBoost = 0;

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const dummy = new THREE.Object3D();

/* ---------------- sky / lights ---------------- */
let skyDome, skyTex, skyCanvas, sun, hemi, stars, starMat, moon, sunMesh, fireflies, fireflyMat;
const mists = [];
let terrain;

const skyStops = {
  dawn:  [[0, '#1a2440'], [0.35, '#4a5878'], [0.5, '#d8a080'], [0.62, '#8a6a58'], [1, '#3a2c26']],
  dusk:  [[0, '#0c1424'], [0.30, '#263450'], [0.42, '#6b5a63'], [0.50, '#cf8355'], [0.60, '#7a4c34'], [1, '#2a1c16']],
  night: [[0, '#050a18'], [0.40, '#101c34'], [0.50, '#2a3a58'], [0.62, '#20283c'], [1, '#141a28']],
};
function drawSky(stops) {
  const g = skyCanvas.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  for (const [o, c] of stops) grad.addColorStop(o, c);
  g.fillStyle = grad; g.fillRect(0, 0, 16, 512);
  skyTex.needsUpdate = true;
}

export const PRESETS = {
  dawn:  { sunCol: 0xffd7b0, sunInt: 2.2, hemi: [0xa8b8d8, 0x44503c, 0.45], bodyCol: 0xffe0b8, bodyS: 1.0, bodyB: 1.7, sunOp: 1, moonOp: 0.35, moonS: 0.9, moonB: 1.1,
           stars: 0.12, moon: false, lantern: 0.45, windows: 0.0, exposure: 1.1, fireflies: 0.0, mist: 0.14, groundTint: 0xd8d8d2, petalOp: 1 },
  dusk:  { sunCol: 0xffcf9c, sunInt: 2.8, hemi: [0x93a7cc, 0x3c4636, 0.45], bodyCol: 0xffd2a0, bodyS: 1.05, bodyB: 1.8, sunOp: 1, moonOp: 0.25, moonS: 0.85, moonB: 1.1,
           stars: 0.22, moon: false, lantern: 1.0, windows: 0.35, exposure: 1.1, fireflies: 0.35, mist: 0.10, groundTint: 0xffffff, petalOp: 0 },
  night: { sunCol: 0x9fb8e8, sunInt: 0.9, hemi: [0x30405e, 0x1a2018, 0.3], bodyCol: 0xffd2a0, bodyS: 1.05, bodyB: 1.2, sunOp: 0, moonOp: 1, moonS: 0.8, moonB: 1.15,
           stars: 1.0, moon: true, lantern: 1.7, windows: 1.0, exposure: 1.15, fireflies: 1.0, mist: 0.07, groundTint: 0x707a88, petalOp: 0.7 },
};
let currentHour = 'dusk';

/* Hour changes interpolate every value over ~2.5 s instead of snapping. */
const mkState = (p) => ({
  sunCol: new THREE.Color(p.sunCol), sunInt: p.sunInt,
  hemi: [new THREE.Color(p.hemi[0]), new THREE.Color(p.hemi[1]), p.hemi[2]],
  stops: skyStops[p === PRESETS.dawn ? 'dawn' : p === PRESETS.night ? 'night' : 'dusk'].map(([o, c]) => [o, new THREE.Color(c)]),
  fog: new THREE.Color({ dawn: 0x8a7a72, dusk: 0x9c6f55, night: 0x1c2438 }[Object.keys(PRESETS).find(k => PRESETS[k] === p)]),
  stars: p.stars, moon: p.moon, fireflies: p.fireflies, mist: p.mist,
  bodyCol: new THREE.Color(p.bodyCol), bodyS: p.bodyS,
  bodyB: p.bodyB, sunOp: p.sunOp, moonOp: p.moonOp,
  moonS: p.moonS, moonB: p.moonB, petalOp: p.petalOp,
  groundTint: new THREE.Color(p.groundTint), exposure: p.exposure,
  lantern: p.lantern, windows: p.windows,
});
const hourCur = mkState(PRESETS.dusk);
const hourFrom = mkState(PRESETS.dusk);
let hourTo = 'dusk', hourMix = 1;
const _hc = new THREE.Color(), _hv = new THREE.Vector3();
let dayT = 0.73, dayGoal = 0.73;
const DAY_SPEED = 1 / 240;   // one full celestial day ≈ 4 min

export function applyHour(name) {
  if (!PRESETS[name]) return PRESETS[currentHour];
  hourFrom.sunCol.copy(hourCur.sunCol); hourFrom.sunInt = hourCur.sunInt;
  hourFrom.hemi[0].copy(hourCur.hemi[0]); hourFrom.hemi[1].copy(hourCur.hemi[1]); hourFrom.hemi[2] = hourCur.hemi[2];
  hourFrom.stops = hourCur.stops.map(([o, c]) => [o, c.clone()]);
  hourFrom.fog.copy(hourCur.fog);
  hourFrom.stars = hourCur.stars; hourFrom.moon = hourCur.moon;
  hourFrom.bodyCol.copy(hourCur.bodyCol); hourFrom.bodyS = hourCur.bodyS;
  hourFrom.bodyB = hourCur.bodyB; hourFrom.sunOp = hourCur.sunOp; hourFrom.moonOp = hourCur.moonOp;
  hourFrom.moonS = hourCur.moonS; hourFrom.moonB = hourCur.moonB; hourFrom.petalOp = hourCur.petalOp;
  hourFrom.fireflies = hourCur.fireflies; hourFrom.mist = hourCur.mist;
  hourFrom.groundTint.copy(hourCur.groundTint); hourFrom.exposure = hourCur.exposure;
  hourFrom.lantern = hourCur.lantern; hourFrom.windows = hourCur.windows;
  hourTo = name;
  hourMix = 0;
  dayGoal = { dawn: 0.27, dusk: 0.73, night: 0.0 }[name];
  currentHour = name;
  return PRESETS[name];
}
function stepHour(dt) {
  const dd = ((dayGoal - dayT + 0.5) % 1 + 1) % 1 - 0.5;
  dayT = (dayT + dd * Math.min(1, dt / 2.5) + dt * DAY_SPEED) % 1;
  if (hourMix >= 1) return;
  hourMix = Math.min(1, hourMix + dt / 2.5);
  const k = smoothstep(0, 1, hourMix);
  const to = PRESETS[hourTo];
  const fromStops = hourFrom.stops, toStops = skyStops[hourTo];
  hourCur.sunCol.copy(hourFrom.sunCol).lerp(_hc.set(to.sunCol), k);
  sun.color.copy(hourCur.sunCol);
  hourCur.sunInt = hourFrom.sunInt + (to.sunInt - hourFrom.sunInt) * k;
  sun.intensity = hourCur.sunInt;
  for (let i = 0; i < 3; i++) {
    if (i < 2) hourCur.hemi[i].copy(hourFrom.hemi[i]).lerp(_hc.set(to.hemi[i]), k);
    else hourCur.hemi[2] = hourFrom.hemi[2] + (to.hemi[2] - hourFrom.hemi[2]) * k;
  }
  hemi.color.copy(hourCur.hemi[0]); hemi.groundColor.copy(hourCur.hemi[1]); hemi.intensity = hourCur.hemi[2];
  for (let i = 0; i < hourCur.stops.length; i++) {
    hourCur.stops[i][1].copy(fromStops[i][1]).lerp(_hc.set((toStops[i] || toStops[toStops.length - 1])[1]), k);
  }
  drawSky(hourCur.stops.map(([o, c]) => [o, '#' + c.getHexString()]));
  hourCur.fog.copy(hourFrom.fog).lerp(_hc.set({ dawn: 0x8a7a72, dusk: 0x9c6f55, night: 0x1c2438 }[hourTo]), k);
  ctx.scene.fog.color.copy(hourCur.fog);
  hourCur.stars = hourFrom.stars + (to.stars - hourFrom.stars) * k;
  starMat.opacity = hourCur.stars;
  hourCur.fireflies = hourFrom.fireflies + (to.fireflies - hourFrom.fireflies) * k;
  fireflyMat.uniforms.uNight.value = hourCur.fireflies;
  hourCur.mist = hourFrom.mist + (to.mist - hourFrom.mist) * k;
  for (const m of mists) m.material.opacity = hourCur.mist;
  hourCur.groundTint.copy(hourFrom.groundTint).lerp(_hc.set(to.groundTint), k);
  M.ground.color.copy(hourCur.groundTint);
  hourCur.exposure = hourFrom.exposure + (to.exposure - hourFrom.exposure) * k;
  ctx.renderer.toneMappingExposure = hourCur.exposure;
  hourCur.lantern = hourFrom.lantern + (to.lantern - hourFrom.lantern) * k;
  hourCur.windows = hourFrom.windows + (to.windows - hourFrom.windows) * k;
  hourCur.bodyCol.copy(hourFrom.bodyCol).lerp(_hc.set(to.bodyCol), k);
  hourCur.bodyS = hourFrom.bodyS + (to.bodyS - hourFrom.bodyS) * k;
  hourCur.bodyB = hourFrom.bodyB + (to.bodyB - hourFrom.bodyB) * k;
  hourCur.sunOp = hourFrom.sunOp + (to.sunOp - hourFrom.sunOp) * k;
  hourCur.moonOp = hourFrom.moonOp + (to.moonOp - hourFrom.moonOp) * k;
  hourCur.moonS = hourFrom.moonS + (to.moonS - hourFrom.moonS) * k;
  hourCur.moonB = hourFrom.moonB + (to.moonB - hourFrom.moonB) * k;
  hourCur.petalOp = hourFrom.petalOp + (to.petalOp - hourFrom.petalOp) * k;
  rcSetHour({ lantern: hourCur.lantern, windows: hourCur.windows });
  setHourGlow({ lantern: hourCur.lantern, windows: hourCur.windows });
  A.setNight(hourTo === 'night');
  sun.shadow.needsUpdate = true;
}

export function hourActive() { return hourMix < 1; }

export function setPetalsUser(on) { petalsUserOn = on; }

/* ---------------- terrain ---------------- */
export function terrainH(x, z) {
  const r = Math.hypot(x, z);
  let h = Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.05 - 0.7) * 1.9
        + Math.sin(x * 0.11 - 2.1) * Math.sin(z * 0.09 + 0.6) * 0.8
        + Math.cos(x * 0.023) * Math.cos(z * 0.027 + 2.2) * 2.6;
  h *= smoothstep(16, 40, r);
  const pd = Math.hypot(x - 13, z + 4);
  h += -1.15 * (1 - smoothstep(2.5, 6.0, pd));
  return h;
}

function buildTerrain() {
  const geo = new THREE.PlaneGeometry(240, 240, 110, 110);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const moss = new THREE.Color(0.22, 0.29, 0.19);
  const dry = new THREE.Color(0.36, 0.32, 0.22);
  const gravel = new THREE.Color(0.55, 0.52, 0.46);
  const mud = new THREE.Color(0.34, 0.31, 0.25);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, terrainH(x, z));
    const r = Math.hypot(x, z);
    const n = Math.sin(x * 0.7) * Math.sin(z * 0.63) * 0.5 + 0.5;
    c.copy(moss).lerp(dry, n * 0.6);
    const plaza = 1 - smoothstep(8.5, 11, r);
    c.lerp(gravel, plaza * 0.8);
    if (Math.abs(x) < 1.7 && z > 4 && z < 18) c.lerp(gravel, 0.85);   // approach path
    const pd = Math.hypot(x - 13, z + 4);
    c.lerp(mud, (1 - smoothstep(5.0, 7.0, pd)) * 0.6);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, M.ground);
  mesh.receiveShadow = true;
  return mesh;
}

/* ---------------- vegetation & props ---------------- */
function scatter(list, count, rMin, rMax, avoid) {
  let guard = 0;
  while (list.length < count && guard++ < count * 40) {
    const a = Math.random() * Math.PI * 2;
    const r = rMin + Math.random() * (rMax - rMin);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (avoid(x, z)) continue;
    list.push([x, z]);
  }
  return list;
}
const avoidProps = (x, z) =>
  Math.hypot(x, z) < 9.5 ||                                   // plaza
  (Math.abs(x) < 2.2 && z > 3 && z < 19) ||                    // path
  Math.hypot(x - 13, z + 4) < 7.5;                             // pond

function instanced(geo, mat, xfs, shadows = true) {
  const im = new THREE.InstancedMesh(geo, mat, xfs.length);
  xfs.forEach((m, k) => im.setMatrixAt(k, m));
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = shadows;
  im.receiveShadow = shadows;
  return im;
}

let pineBase = [], pineIMs = [];
let bambooBase = [], bambooIM = null;
const treeGroups = [];
function buildVegetation(group) {
  const pineXf = { trunk: [], c1: [], c2: [], c3: [] };
  pineBase = [];
  const pines = [[-14, 6], [-11, -9], [21, -2], [23, -9], [-18, -3], [26, 12], [-6, 18]];
  for (const [x, z] of pines) {
    const s = 0.8 + Math.random() * 0.6, rot = Math.random() * 3;
    const y0 = terrainH(x, z);
    pineBase.push({ x, z, s, rot, y0, ph0: Math.random() * 6 });
    dummy.position.set(x, y0 + 0.8 * s, z); dummy.rotation.set(0, rot, 0);
    dummy.scale.set(s, s, s); dummy.updateMatrix();
    pineXf.trunk.push(dummy.matrix.clone());
    for (const [key, y, r] of [['c1', 2.2, 1.5], ['c2', 3.4, 1.15], ['c3', 4.5, 0.8]]) {
      dummy.position.set(x, y0 + y * s, z); dummy.rotation.set(0, rot + 0.4, 0);
      dummy.scale.set(r * s, r * s * 1.45, r * s); dummy.updateMatrix();
      pineXf[key].push(dummy.matrix.clone());
    }
  }
  pineIMs = [
    instanced(new THREE.CylinderGeometry(0.14, 0.2, 1.6, 7), M.bark, pineXf.trunk),
    instanced(new THREE.ConeGeometry(1, 1.45, 7), M.pine, pineXf.c1),
    instanced(new THREE.ConeGeometry(1, 1.45, 7), M.pine, pineXf.c2),
    instanced(new THREE.ConeGeometry(1, 1.45, 7), M.pine, pineXf.c3),
  ];
  for (const im of pineIMs) { im.frustumCulled = false; group.add(im); }

  const shrubXf = [];
  for (const [x, z] of scatter([], 46, 10, 32, avoidProps)) {
    dummy.position.set(x, terrainH(x, z) + 0.25, z);
    dummy.rotation.set(0, Math.random() * 3, 0);
    const s = 0.5 + Math.random() * 0.8;
    dummy.scale.set(s, s * 0.62, s); dummy.updateMatrix();
    shrubXf.push(dummy.matrix.clone());
  }
  const shrubIM = instanced(new THREE.IcosahedronGeometry(0.55, 0), M.moss, shrubXf);
  shrubIM.frustumCulled = false;
  group.add(shrubIM);

  const rockXf = [];
  for (const [x, z] of scatter([], 34, 8, 30, avoidProps)) {
    dummy.position.set(x, terrainH(x, z) + 0.12, z);
    dummy.rotation.set(Math.random(), Math.random() * 3, Math.random());
    const s = 0.4 + Math.random() * 0.9;
    dummy.scale.set(s, s * 0.7, s); dummy.updateMatrix();
    rockXf.push(dummy.matrix.clone());
  }
  const rockIM = instanced(new THREE.IcosahedronGeometry(0.35, 0), M.rock, rockXf);
  rockIM.frustumCulled = false;
  group.add(rockIM);

  // pond rim rocks
  const rimXf = [];
  for (let k = 0; k < 15; k++) {
    const a = k / 15 * Math.PI * 2 + 0.2;
    const x = 13 + Math.cos(a) * 5.9, z = -4 + Math.sin(a) * 5.9;
    dummy.position.set(x, terrainH(x, z) + 0.15, z);
    dummy.rotation.set(Math.random(), Math.random() * 3, Math.random());
    const s = 0.5 + Math.random() * 0.5;
    dummy.scale.set(s, s * 0.75, s); dummy.updateMatrix();
    rimXf.push(dummy.matrix.clone());
  }
  const rimIM = instanced(new THREE.IcosahedronGeometry(0.4, 0), M.rock, rimXf);
  rimIM.frustumCulled = false;
  group.add(rimIM);

  // bamboo cluster
  bambooBase = [];
  const bambooXf = [];
  for (let k = 0; k < 26; k++) {
    const x = -9 + (Math.random() - 0.5) * 3.4, z = 12 + (Math.random() - 0.5) * 3.4;
    const s = 0.8 + Math.random() * 0.5, ph = Math.random() * 6;
    bambooBase.push({ x, z, y: terrainH(x, z) + 2.3, s, ph });
    dummy.position.set(x, terrainH(x, z) + 2.3, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, s, 1); dummy.updateMatrix();
    bambooXf.push(dummy.matrix.clone());
  }
  bambooIM = instanced(new THREE.CylinderGeometry(0.05, 0.06, 4.6, 6), M.bamboo, bambooXf);
  bambooIM.frustumCulled = false;
  group.add(bambooIM);

  // stepping stones along the approach
  const stepXf = [];
  for (let k = 0; k < 8; k++) {
    const x = (k % 2 ? 0.35 : -0.35), z = 6.2 + k * 1.5;
    dummy.position.set(x, 0.05, z); dummy.rotation.set(0, Math.random(), 0);
    dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    stepXf.push(dummy.matrix.clone());
  }
  group.add(instanced(new THREE.CylinderGeometry(0.42, 0.46, 0.1, 8), M.stone, stepXf));
}

/* ---------------- sakura tree, torii, basin ---------------- */
function buildShrineProps(group) {
  const tree = new THREE.Group();
  treeGroups.push(tree);
  tree.position.set(-7.6, 0, 3.6);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 2.8, 8), M.bark);
  trunk.position.y = 1.4; trunk.castShadow = true; tree.add(trunk);
  const brGeo = new THREE.CylinderGeometry(0.07, 0.13, 1.7, 6);
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * Math.PI * 2 + 0.4;
    const b = new THREE.Mesh(brGeo, M.bark);
    b.position.set(Math.cos(a) * 0.7, 3.1, Math.sin(a) * 0.7);
    b.rotation.set(Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8);
    b.castShadow = true; tree.add(b);
  }
  const bloomXf = [];
  for (let k = 0; k < 80; k++) {
    const a = Math.random() * Math.PI * 2, rr = Math.pow(Math.random(), 0.6) * 2.0;
    dummy.position.set(Math.cos(a) * rr, 3.5 + (Math.random() - 0.3) * 1.5, Math.sin(a) * rr);
    dummy.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    const s = 0.6 + Math.random() * 0.7;
    dummy.scale.set(s, s * 0.75, s); dummy.updateMatrix();
    bloomXf.push(dummy.matrix.clone());
  }
  tree.add(instanced(new THREE.IcosahedronGeometry(0.55, 0), M.blossom, bloomXf));
  group.add(tree);

  const torii = new THREE.Group();
  torii.position.set(0, 0, 12.5);
  const pil = new THREE.CylinderGeometry(0.26, 0.3, 4.2, 12);
  for (const x of [-2.6, 2.6]) {
    const p = new THREE.Mesh(pil, M.wood);
    p.position.set(x, 2.1, 0); p.castShadow = p.receiveShadow = true; torii.add(p);
  }
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.26, 0.3), M.wood);
  nuki.position.y = 3.1; nuki.castShadow = true; torii.add(nuki);
  const gaku = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.14), M.lacquer);
  gaku.position.y = 3.62; torii.add(gaku);
  const shimaki = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.24, 0.4), M.wood);
  shimaki.position.y = 4.06; shimaki.castShadow = true; torii.add(shimaki);
  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.3, 0.5), M.lacquer);
  kasagi.position.y = 4.34; kasagi.castShadow = true; torii.add(kasagi);
  for (const s of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 0.5), M.lacquer);
    tip.position.set(s * 3.85, 4.42, 0); tip.rotation.z = s * 0.16; torii.add(tip);
  }
  group.add(torii);
  propRefs.torii = torii;

  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 0.55, 10), M.stoneDark);
  basin.position.set(4.7, 0.28, 5.2); basin.castShadow = basin.receiveShadow = true;
  group.add(basin);
  propRefs.basin = basin;
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), M.water);
  water.rotation.x = -Math.PI / 2; water.position.set(4.7, 0.52, 5.2);
  group.add(water);
}

/* ---------------- fireflies / mist / birds / petals ---------------- */
function buildFireflies(group) {
  const N = 70;
  const pos = new Float32Array(N * 3), phase = new Float32Array(N);
  const spots = scatter([], N, 9, 26, (x, z) => Math.hypot(x, z) < 9);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = spots[i][0];
    pos[i * 3 + 1] = 0.5 + Math.random() * 2.2;
    pos[i * 3 + 2] = spots[i][1];
    phase[i] = Math.random() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  fireflyMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uNight: { value: 0.35 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      varying float vBlink;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.31 + aPhase) * 0.7;
        p.y += sin(uTime * 0.23 + aPhase * 2.0) * 0.35;
        p.z += cos(uTime * 0.27 + aPhase) * 0.7;
        vBlink = pow(0.5 + 0.5 * sin(uTime * 1.9 + aPhase * 7.0), 3.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        if (mv.z > 0.0) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
        else { gl_PointSize = clamp(150.0 / -mv.z, 0.0, 64.0); gl_Position = projectionMatrix * mv; }
      }`,
    fragmentShader: `
      uniform float uNight;
      varying float vBlink;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float a = smoothstep(0.5, 0.0, length(d)) * vBlink * uNight;
        gl_FragColor = vec4(1.0, 0.82, 0.5, a);
      }`,
  });
  fireflies = new THREE.Points(geo, fireflyMat);
  group.add(fireflies);
}

function buildMist(group) {
  const geo = new THREE.PlaneGeometry(30, 8);
  for (let k = 0; k < 5; k++) {
    const m = new THREE.Mesh(geo, M.mist.clone());
    const a = k / 5 * Math.PI * 2 + 0.6;
    m.position.set(Math.cos(a) * 26, 1.6, Math.sin(a) * 26);
    m.rotation.y = a + Math.PI / 2;
    m.userData.spin = 0.008 + Math.random() * 0.01;
    mists.push(m);
    group.add(m);
  }
}

const birds = [];
function buildBirds(group) {
  const bodyGeo = new THREE.ConeGeometry(0.09, 0.6, 4);
  bodyGeo.rotateX(Math.PI / 2);
  const wingGeo = new THREE.BoxGeometry(0.55, 0.02, 0.14);
  const mat = new THREE.MeshBasicMaterial({ color: 0x1a2030 });
  for (let k = 0; k < 3; k++) {
    const b = new THREE.Group();
    b.add(new THREE.Mesh(bodyGeo, mat));
    const wl = new THREE.Mesh(wingGeo, mat); wl.position.x = -0.3; b.add(wl);
    const wr = new THREE.Mesh(wingGeo, mat); wr.position.x = 0.3; b.add(wr);
    b.userData = { r: 24 + k * 4, h: 15 + k * 3, sp: 0.10 + k * 0.03, ph: k * 2.1, wl, wr };
    birds.push(b);
    group.add(b);
  }
}

let petalsPts, petalGeo;
const PN = 160;
const pPos = new Float32Array(PN * 3);
const pBaseX = new Float32Array(PN), pBaseZ = new Float32Array(PN);
const pSpeed = new Float32Array(PN), pPhase = new Float32Array(PN), pAmp = new Float32Array(PN);
function buildPetals(group) {
  for (let i = 0; i < PN; i++) {
    pBaseX[i] = (Math.random() - 0.5) * 34;
    pBaseZ[i] = (Math.random() - 0.5) * 34;
    pPos[i * 3] = pBaseX[i];
    pPos[i * 3 + 1] = 0.2 + Math.random() * 18;
    pPos[i * 3 + 2] = pBaseZ[i];
    pSpeed[i] = 0.55 + Math.random() * 0.7;
    pPhase[i] = Math.random() * Math.PI * 2;
    pAmp[i] = 0.4 + Math.random() * 0.8;
  }
  petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  petalMat = new THREE.PointsMaterial({
    size: 0.32, map: TEX.petal, transparent: true, opacity: 0.85, depthWrite: false,
  });
  petalsPts = new THREE.Points(petalGeo, petalMat);
  petalsPts.renderOrder = 1;
  group.add(petalsPts);
}

/* ---------------- init & per-frame ---------------- */
export function initWorld(scene) {
  skyCanvas = document.createElement('canvas');
  skyCanvas.width = 16; skyCanvas.height = 512;
  skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skyTex.wrapS = skyTex.wrapT = THREE.ClampToEdgeWrapping;
  skyDome = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
  scene.add(skyDome);

  hemi = new THREE.HemisphereLight(0x93a7cc, 0x3c4636, 0.4);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xffcf9c, 2.8);
  sun.position.set(34, 26, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.set(CFG.shadow.mapSize, CFG.shadow.mapSize);
  sun.shadow.camera.left = CFG.shadow.bounds.left; sun.shadow.camera.right = CFG.shadow.bounds.right;
  sun.shadow.camera.top = CFG.shadow.bounds.top;  sun.shadow.camera.bottom = CFG.shadow.bounds.bottom;
  sun.shadow.camera.near = CFG.shadow.near;  sun.shadow.camera.far = CFG.shadow.far;
  sun.shadow.bias = CFG.shadow.bias;
  sun.shadow.normalBias = CFG.shadow.normalBias;
  scene.add(sun);
  sun.target.position.set(0, 5, 0);
  scene.add(sun.target);

  terrain = buildTerrain();
  scene.add(terrain);

  const plaza = new THREE.Mesh(new THREE.CircleGeometry(9.5, 48), M.gravel);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.045;
  {
    const curbXf = [];
    for (let k = 0; k < 40; k++) {
      const a = k / 40 * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 9.7, 0.1, Math.sin(a) * 9.7);
      dummy.rotation.set(0, a, 0);
      const s = 0.5 + (k % 3) * 0.12;
      dummy.scale.set(s, s * 0.6, s);
      dummy.updateMatrix();
      curbXf.push(dummy.matrix.clone());
    }
    const curb = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.35, 0), M.rock, curbXf.length);
    curbXf.forEach((m, k) => curb.setMatrixAt(k, m));
    curb.instanceMatrix.needsUpdate = true;
    curb.castShadow = curb.receiveShadow = true;
    scene.add(curb);
  }
  plaza.receiveShadow = true;
  scene.add(plaza);

  pondMesh = new THREE.Mesh(new THREE.CircleGeometry(5.6, 40), M.water);
  pondMesh.userData = { kind: 'water', label: '池 いけ — click for ripples' };
  pondMesh.rotation.x = -Math.PI / 2;
  pondMesh.receiveShadow = true;
  pondMesh.position.set(13, -0.55, -4);
  scene.add(pondMesh);
  attachWaterShader(M.water);

  const hillGeo = new THREE.ConeGeometry(1, 1, 5);
  [[-95, -60, 34, 16], [-40, -105, 44, 22], [55, -95, 30, 14],
   [105, -30, 38, 18], [85, 70, 26, 11], [-90, 55, 30, 12]].forEach(([x, z, r, h], i) => {
    const m = new THREE.Mesh(hillGeo, M.hill);
    m.position.set(x, h / 2 - 1, z);
    m.scale.set(r, h, r);
    m.rotation.y = i * 0.7;
    scene.add(m);
  });

  buildVegetation(scene);
  buildShrineProps(scene);
  buildFireflies(scene);
  buildMist(scene);
  buildBirds(scene);
  buildPetals(scene);
  buildWind(scene);
  buildDragon(scene);
  buildFloaters(scene);
  buildRipples(scene);
  buildGrass(scene);
  buildSplash(scene);

  const sp = new Float32Array(500 * 3);
  for (let i = 0; i < 500; i++) {
    const a = Math.random() * Math.PI * 2, e = 0.12 + Math.random() * 1.25, r = 290;
    sp[i * 3] = Math.cos(a) * Math.cos(e) * r;
    sp[i * 3 + 1] = Math.sin(e) * r;
    sp[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  starMat = new THREE.PointsMaterial({ color: 0xfff4e0, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  moon = new THREE.Mesh(new THREE.SphereGeometry(13, 20, 16),
    new THREE.MeshBasicMaterial({ color: 0xf5f7fa, fog: false, transparent: true }));
  moon.position.set(-180, 68, -104);
  moon.visible = true;
  scene.add(moon);
  sunMesh = new THREE.Mesh(new THREE.SphereGeometry(13, 20, 16),
    new THREE.MeshBasicMaterial({ color: 0xffd2a0, fog: false, transparent: true }));
  scene.add(sunMesh);
}

export function updateWorld(t, dt, camera, reduced) {
  stepHour(dt);
  updateWind(t, dt);
  {
    const se = Math.sin((dayT - 0.25) * Math.PI * 2) * 1.07;
    const sa = (dayT - 0.25) * Math.PI * 2 + 0.564;
    const me = Math.sin((dayT + 0.25) * Math.PI * 2) * 0.30;
    const ma = (dayT + 0.25) * Math.PI * 2 + 2.10;
    const cs = Math.cos(se), ss = Math.sin(se), cm = Math.cos(me), sm = Math.sin(me);
    _sd.set(Math.cos(sa) * cs, ss, Math.sin(sa) * cs);
    sunMesh.position.copy(_sd).multiplyScalar(330);
    sunMesh.scale.setScalar(hourCur.bodyS);
    sunMesh.material.color.copy(hourCur.bodyCol);
    sunMesh.material.color.multiplyScalar(hourCur.bodyB);
    sunMesh.material.opacity = hourCur.sunOp * smoothstep(-0.03, 0.06, ss);
    sunMesh.visible = sunMesh.material.opacity > 0.01;
    _sd.set(Math.cos(ma) * cm, sm, Math.sin(ma) * cm);
    moon.position.copy(_sd).multiplyScalar(330);
    moon.scale.setScalar(hourCur.moonS);
    moon.material.color.setHex(0xe8f0ff).multiplyScalar(hourCur.moonB);
    moon.material.opacity = hourCur.moonOp * smoothstep(-0.02, 0.05, sm);
    moon.visible = moon.material.opacity > 0.01;
    // the directional light follows whichever body is up (moonlight once the sun sets)
    if (ss > 0.02) sun.position.copy(_sd.set(Math.cos(sa) * cs, ss, Math.sin(sa) * cs).multiplyScalar(60));
    else if (sm > 0.02) sun.position.copy(_sd.set(Math.cos(ma) * cm, sm, Math.sin(ma) * cm).multiplyScalar(60));
    else sun.position.set(0, 60, 0);
    petalMat.opacity = hourCur.petalOp * 0.85;
    petalsPts.visible = petalsUserOn && hourCur.petalOp > 0.02;
  }
  updateDragon(t, dt);
  updateWaterFx(t);
  updateFloaters(t, dt);
  updateRipples(dt);
  updateSway(t);
  updateSplash(dt);
  fireflyMat.uniforms.uTime.value = t;
  for (const b of birds) {
    const u = b.userData;
    const a = t * u.sp + u.ph;
    b.position.set(Math.cos(a) * u.r, u.h + Math.sin(t * 0.5 + u.ph) * 0.8, Math.sin(a) * u.r);
    b.rotation.y = -a;
    const flap = Math.sin(t * 6 + u.ph) * 0.55;
    u.wl.rotation.z = flap; u.wr.rotation.z = -flap;
  }
  for (const m of mists) {
    m.lookAt(camera.position);
    m.position.x += Math.sin(t * 0.05 + m.position.z) * dt * 0.3;
  }
  if (!reduced && petalsPts.visible) {
    const p = petalGeo.attributes.position.array;
    for (let i = 0; i < PN; i++) {
      let yy = p[i * 3 + 1] - pSpeed[i] * dt;
      if (yy < 0.1) {
        yy = 16 + Math.random() * 3;
        pBaseX[i] = (Math.random() - 0.5) * 34;
        pBaseZ[i] = (Math.random() - 0.5) * 34;
      }
      p[i * 3 + 1] = yy;
      // advection downwind + gust-scaled flutter
      const g = windGust(t);
      pBaseX[i] += CFG.wind.dir[0] * CFG.wind.speed * 0.22 * g * dt;
      pBaseZ[i] += CFG.wind.dir[2] * CFG.wind.speed * 0.22 * g * dt;
      if (pBaseX[i] > 17) pBaseX[i] -= 34; else if (pBaseX[i] < -17) pBaseX[i] += 34;
      if (pBaseZ[i] > 17) pBaseZ[i] -= 34; else if (pBaseZ[i] < -17) pBaseZ[i] += 34;
      p[i * 3] = pBaseX[i] + Math.sin(t * 0.7 + pPhase[i]) * pAmp[i] * g;
      p[i * 3 + 2] = pBaseZ[i] + Math.cos(t * 0.55 + pPhase[i] * 1.7) * pAmp[i] * 0.7 * g;
    }
    petalGeo.attributes.position.needsUpdate = true;
  }
}

export const worldRefs = {
  get petalsPts() { return petalsPts; },
  get sun() { return sun; },
  get bodies() { return { sun: sunMesh, moon }; },
  get pond() { return pondMesh; },
  get dragon() { return dragon; },
  get torii() { return propRefs.torii; },
  get basin() { return propRefs.basin; },
};

/* ---------------- wind: drifting ribbons + gust streaks ---------------- */
const windRibbons = [], windStreaks = [];
let windDir = new THREE.Vector3(0, 0, 1);
function buildWind(group) {
  windDir = new THREE.Vector3(...CFG.wind.dir).normalize();
  const rnd = (a, b) => a + Math.random() * (b - a);
  const side = new THREE.Vector3().crossVectors(windDir, new THREE.Vector3(0, 1, 0)).normalize();
  for (let k = 0; k < CFG.wind.ribbons; k++) {
    const pts = [];
    const base = new THREE.Vector3(rnd(-30, 30), rnd(3, 12), rnd(-30, 30));
    for (let s = 0; s <= 6; s++) {
      pts.push(base.clone()
        .addScaledVector(windDir, s * 3.2)
        .addScaledVector(side, Math.sin(s * 1.1 + k) * 1.4)
        .add(new THREE.Vector3(0, Math.sin(s * 0.9 + k * 2) * 0.5, 0)));
    }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, rnd(0.04, 0.08), 5);
    const m = new THREE.Mesh(geo, M.wind.clone());
    m.userData = { sp: rnd(0.7, 1.3), ph: rnd(0, 6) };
    windRibbons.push(m);
    group.add(m);
  }
  const pos = new Float32Array(CFG.wind.streaks * 3);
  const vel = new Float32Array(CFG.wind.streaks * 3);
  for (let i = 0; i < CFG.wind.streaks; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 68;
    pos[i * 3 + 1] = 0.6 + Math.random() * 13.4;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 68;
    const sp = 0.6 + Math.random() * 0.8;
    vel[i * 3] = windDir.x * sp; vel[i * 3 + 2] = windDir.z * sp;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, M.windPt);
  pts.userData.vel = vel;
  pts.frustumCulled = false;
  windStreaks.push(pts);
  group.add(pts);
}
function updateWind(t, dt) {
  for (const m of windRibbons) {
    m.position.addScaledVector(windDir, m.userData.sp * CFG.wind.speed * dt);
    if (m.position.x > 36) m.position.x -= 72;
    if (m.position.x < -36) m.position.x += 72;
    m.material.opacity = CFG.wind.opacity * (0.65 + 0.35 * Math.sin(t * 0.5 + m.userData.ph));
  }
  for (const pts of windStreaks) {
    const arr = pts.geometry.attributes.position.array;
    const vel = pts.userData.vel;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] += vel[i] * CFG.wind.speed * dt;
      arr[i + 1] += Math.sin(t * 1.3 + i) * dt * 0.25;
      arr[i + 2] += vel[i + 2] * CFG.wind.speed * dt;
      if (arr[i] > 34) arr[i] -= 68; else if (arr[i] < -34) arr[i] += 68;
      if (arr[i + 2] > 34) arr[i + 2] -= 68; else if (arr[i + 2] < -34) arr[i + 2] += 68;
    }
    pts.geometry.attributes.position.needsUpdate = true;
  }
}
export function setWind(on) {
  for (const m of windRibbons) m.visible = on;
  for (const p of windStreaks) p.visible = on;
}

/* ---------------- water: ripple shader, floaters, click ripples ---------------- */
let waterShader = null;
function attachWaterShader(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uWind = { value: new THREE.Vector2(...CFG.wind.dir) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n varying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n varying vec3 vWPos;\n uniform float uTime;\n uniform vec2 uWind;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float w = length(uWind);
          vec2 wd = uWind / max(w, 0.001);
          float p1 = dot(vWPos.xz, wd) * 2.1 + uTime * 1.6;
          float p2 = dot(vWPos.xz, vec2(-wd.y, wd.x)) * 3.3 - uTime * 1.1;
          float p3 = (vWPos.x + vWPos.z) * 4.7 + uTime * 1.9;
          vec2 grad = vec2(
            cos(p1) * 2.1 * wd.x + cos(p2) * 3.3 * (-wd.y) + cos(p3) * 4.7,
            cos(p1) * 2.1 * wd.y + cos(p2) * 3.3 * (wd.x) + cos(p3) * 4.7);
          normal = normalize(normal + vec3(grad.x, 0.0, grad.y) * 0.07);
        }`);
    waterShader = shader;
  };
  mat.customProgramCacheKey = () => 'water-ripple';
}
/* gust field: slow-breathing wind factor shared by sway, waves and petals */
function windGust(t) {
  return Math.max(0.15, 0.55 + 0.45 * (0.6 * Math.sin(t * 0.31) + 0.4 * Math.sin(t * 0.73 + 1.7)));
}
function waveH(x, z, t) {
  const g = windGust(t);
  // two deep-water components: phase speed from the dispersion relation omega = sqrt(g*k)
  const k1 = Math.hypot(0.72, 0.32), w1 = Math.sqrt(9.8 * k1);
  const k2 = Math.hypot(0.16, 0.72), w2 = Math.sqrt(9.8 * k2);
  return 0.055 * g * Math.sin(0.72 * x + 0.32 * z - w1 * t)
       + 0.032 * g * Math.sin(0.16 * x - 0.72 * z - w2 * t + 1.3);
}
function updateWaterFx(t) {
  if (waterShader) waterShader.uniforms.uTime.value = t;
}

/* floating lanterns + lily pads: bob on the waves, drift with the wind */
const floaters = [];
function buildFloaters(group) {
  for (const [x, z] of [[11.5, -2.5], [14.5, -5.5], [12.5, -6.5]]) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.16, 8), M.stoneDark));
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), M.glow);
    glow.position.y = 0.16;
    g.add(glow);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.18, 6), M.stoneDark);
    roof.position.y = 0.34;
    g.add(roof);
    g.position.set(x, -0.32, z);
    floaters.push(g);
    group.add(g);
  }
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * Math.PI * 2 + 0.7;
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.34 + (k % 3) * 0.1, 12), M.moss);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(13 + Math.cos(a) * 3.4, -0.5, -4 + Math.sin(a) * 3.4);
    pad.userData.lily = true;
    floaters.push(pad);
    group.add(pad);
  }
}
function updateFloaters(t, dt) {
  const wd = CFG.wind.dir;
  for (const f of floaters) {
    if (f.userData.lily) {
      f.position.y = -0.5 + waveH(f.position.x, f.position.z, t) * 2.2;
      continue;
    }
    f.position.x += wd[0] * 0.12 * dt;
    f.position.z += wd[2] * 0.12 * dt;
    const dx = f.position.x - 13, dz = f.position.z + 4;
    const d = Math.hypot(dx, dz);
    if (d > 4.4) {
      f.position.x -= dx / d * dt;
      f.position.z -= dz / d * dt;
    }
    f.position.y = -0.32 + waveH(f.position.x, f.position.z, t) * 2.6;
    f.rotation.z = Math.sin(t * 1.1 + f.position.x) * 0.08;
    f.rotation.x = Math.cos(t * 0.9 + f.position.z) * 0.08;
  }
}

/* click ripples */
const ripples = [];
function buildRipples(group) {
  for (let k = 0; k < 5; k++) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 40),
      new THREE.MeshBasicMaterial({ color: 0xbfe8ef, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = -0.52;
    m.visible = false;
    m.userData.age = 9;
    ripples.push(m);
    group.add(m);
  }
}
export function spawnRipple(x, z) {
  const r = ripples.find(r => r.userData.age > 1.6) || ripples[0];
  r.userData.age = 0;
  r.position.set(x, -0.52, z);
  r.visible = true;
  spawnSplash(x, z);
}
function updateRipples(dt) {
  for (const r of ripples) {
    if (r.userData.age > 1.6) { r.visible = false; continue; }
    r.userData.age += dt;
    const a = r.userData.age;
    const s = 0.4 + a * 2.6;
    r.scale.set(s, s, s);
    r.material.opacity = 0.55 * Math.max(0, 1 - a / 1.6);
  }
}


/* ---------------- wind-reactive vegetation ---------------- */
let grassIM = null;
const grassBase = [];
function buildGrass(group) {
  const geo = new THREE.ConeGeometry(0.035, 0.55, 4);
  geo.translate(0, 0.275, 0);
  let guard = 0;
  while (grassBase.length < 300 && guard++ < 4000) {
    const a = Math.random() * Math.PI * 2;
    const r = 9.8 + Math.random() * 12;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 2.2 && z > 3 && z < 19) continue;
    if (Math.hypot(x - 13, z + 4) < 7.5) continue;
    grassBase.push({ x, z, y: terrainH(x, z), s: 0.7 + Math.random() * 0.8, ph: Math.random() * 6 });
  }
  grassIM = new THREE.InstancedMesh(geo, M.grass, grassBase.length);
  grassIM.frustumCulled = false;
  grassIM.receiveShadow = true;
  group.add(grassIM);
}
let swayLast = -1;
function updateSway(t) {
  if (t - swayLast < 1 / 30) return;   // sway reads as continuous at 30 Hz
  swayLast = t;
  const w = CFG.wind.speed * 0.02 * windGust(t);
  if (grassIM) {
    for (let i = 0; i < grassBase.length; i++) {
      const g = grassBase[i];
      const a = Math.sin(t * 1.7 + g.ph + g.x * 0.3) * w * 5;
      dummy.position.set(g.x, g.y, g.z);
      dummy.rotation.set(a * 0.5, g.ph, a);
      dummy.scale.set(g.s, g.s, g.s);
      dummy.updateMatrix();
      grassIM.setMatrixAt(i, dummy.matrix);
    }
    grassIM.instanceMatrix.needsUpdate = true;
  }
  if (bambooIM) {
    for (let i = 0; i < bambooBase.length; i++) {
      const b = bambooBase[i];
      const a = Math.sin(t * 1.3 + b.ph) * w * 3;
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(a * 0.4, 0, a);
      dummy.scale.set(1, b.s, 1);
      dummy.updateMatrix();
      bambooIM.setMatrixAt(i, dummy.matrix);
    }
    bambooIM.instanceMatrix.needsUpdate = true;
  }
  for (let k = 0; k < pineBase.length; k++) {
    const p = pineBase[k];
    const a = Math.sin(t * 0.9 + p.ph0) * w * 2;
    const layers = [[2.2, 1.5], [3.4, 1.15], [4.5, 0.8]];
    for (let ci = 0; ci < 3; ci++) {
      const [y, r] = layers[ci];
      dummy.position.set(p.x, p.y0 + y * p.s, p.z);
      dummy.rotation.set(a * 0.5, p.rot + 0.4, a);
      dummy.scale.set(r * p.s, r * p.s * 1.45, r * p.s);
      dummy.updateMatrix();
      pineIMs[ci + 1].setMatrixAt(k, dummy.matrix);
    }
  }
  for (let ci = 1; ci < 4; ci++) pineIMs[ci].instanceMatrix.needsUpdate = true;
  for (const g of treeGroups) g.rotation.z = Math.sin(t * 0.8 + g.position.x) * w * 1.2;
}

/* splash droplets for the pond */
const SPL = 80;
const splashPos = new Float32Array(SPL * 3), splashVel = new Float32Array(SPL * 3);
const splashAge = new Float32Array(SPL).fill(9);
let splashPts = null;
function buildSplash(group) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(splashPos, 3));
  splashPts = new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xbfe8ef, size: 0.16, transparent: true, opacity: 0.8, depthWrite: false,
  }));
  splashPts.frustumCulled = false;
  group.add(splashPts);
}
function spawnSplash(x, z) {
  let emitted = 0;
  for (let i = 0; i < SPL && emitted < 24; i++) {
    if (splashAge[i] <= 1.2) continue;
    emitted++;
    const a = Math.random() * Math.PI * 2;
    splashPos[i * 3] = x; splashPos[i * 3 + 1] = -0.5; splashPos[i * 3 + 2] = z;
    splashVel[i * 3] = Math.cos(a) * (0.6 + Math.random());
    splashVel[i * 3 + 1] = 1.6 + Math.random() * 1.4;
    splashVel[i * 3 + 2] = Math.sin(a) * (0.6 + Math.random());
    splashAge[i] = 0;
  }
}
function updateSplash(dt) {
  if (!splashPts) return;
  for (let i = 0; i < SPL; i++) {
    if (splashAge[i] > 1.2) continue;
    splashAge[i] += dt;
    splashVel[i * 3] *= 1 - 1.1 * dt;
    splashVel[i * 3 + 2] *= 1 - 1.1 * dt;
    splashVel[i * 3 + 1] -= 6.5 * dt;
    splashPos[i * 3] += splashVel[i * 3] * dt;
    splashPos[i * 3 + 1] += splashVel[i * 3 + 1] * dt;
    splashPos[i * 3 + 2] += splashVel[i * 3 + 2] * dt;
    if (splashPos[i * 3 + 1] < -0.55) splashAge[i] = 9;
  }
  splashPts.geometry.attributes.position.needsUpdate = true;
}
/* ---------------- spirit dragon: intro swoop, sinuous body, spirit trail ---------------- */
const dragon = { group: null, body: null, mane: null, head: null, legs: [], trail: null };
const DSEG = 150;
const _dp0 = new THREE.Vector3(), _dp1 = new THREE.Vector3(), _dt = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function dragonPath(t) {
  // first seconds: a low sweep across the shrine, then settle into a high background orbit
  const { radius, height, speed } = CFG.dragon;
  if (t < 16) {
    const u = Math.min(1, Math.max(0, (t - 2) / 14));
    return { ang: -8.3 + u * 5.6, r: 26 + u * (radius - 26), y: 9 + u * (height - 9) };
  }
  return { ang: -2.7 + (t - 16) * speed, r: radius, y: height };
}
function dragonPoint(tt, t, out) {
  const { span } = CFG.dragon;
  const p = dragonPath(t);
  const ang = p.ang - tt * span;
  const r = p.r + Math.sin(tt * 7 - t * 0.9) * 2.6;
  out.set(Math.cos(ang) * r,
    p.y + Math.sin(tt * 5.5 - t * 1.2) * 3.0 + Math.sin(tt * 23 - t * 2.0) * 0.35,
    Math.sin(ang) * r);
  return out;
}
function buildDragon(group) {
  const g = new THREE.Group();
  dragon.group = g;
  dragon.body = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), M.dragon, DSEG);
  dragon.body.frustumCulled = false;
  g.add(dragon.body);
  dragon.belly = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), M.dragonBelly, DSEG);
  dragon.belly.frustumCulled = false;
  g.add(dragon.belly);
  dragon.mane = new THREE.InstancedMesh(new THREE.ConeGeometry(0.16, 1.0, 5), M.dragonMane, 26);
  dragon.mane.frustumCulled = false;
  g.add(dragon.mane);
  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 12), M.dragon);
  skull.scale.set(1, 0.9, 1.15);
  head.add(skull);
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.5, 1.5, 10), M.dragon);
  snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.12, 1.35);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), M.dragon);
  nose.position.set(0, 0.02, 2.1);
  head.add(nose);
  for (const s of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.7, 6), M.dragonMane);
    beam.position.set(s * 0.42, 0.95, -0.55); beam.rotation.set(-0.65, 0, s * 0.3);
    head.add(beam);
    const branch = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.9, 5), M.dragonMane);
    branch.position.set(s * 0.62, 1.5, -0.95); branch.rotation.set(-0.9, 0, s * 0.5);
    head.add(branch);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), M.dragonEye);
    eye.position.set(s * 0.52, 0.28, 0.72);
    head.add(eye);
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.004, 3.4, 4), M.dragonMane);
    wh.position.set(s * 0.4, -0.5, -1.1); wh.rotation.set(1.35, 0, s * 0.5);
    head.add(wh);
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.9, 5), M.dragonMane);
    beard.position.set(s * 0.18, -0.75, 1.1); beard.rotation.x = 2.6;
    head.add(beard);
  }
  g.add(head);
  dragon.head = head;
  dragon.legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 1.1, 6), M.dragon);
    upper.position.set(0, -0.5, 0); upper.rotation.x = 0.5;
    leg.add(upper);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), M.dragon);
    foot.position.set(0, -1.0, 0.35);
    leg.add(foot);
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.42, 5), M.dragonMane);
      claw.position.set(c * 0.12, -1.15, 0.55);
      claw.rotation.x = 1.9; claw.rotation.z = c * 0.25;
      leg.add(claw);
    }
    dragon.legs.push(leg);
    g.add(leg);
  }
  const TN = 160;
  const tPos = new Float32Array(TN * 3);
  const tAge = new Float32Array(TN).fill(9);
  const tVel = new Float32Array(TN * 3);
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
  tGeo.setAttribute('aAge', new THREE.BufferAttribute(tAge, 1));
  const tMat = new THREE.ShaderMaterial({
    uniforms: { uSize: { value: 26 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aAge;
      uniform float uSize;
      varying float vA;
      void main() {
        vA = max(0.0, 1.0 - aAge / 1.6);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        if (vA <= 0.0) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
        else { gl_PointSize = clamp(uSize * vA / -mv.z, 0.0, 96.0); gl_Position = projectionMatrix * mv; }
      }`,
    fragmentShader: `
      varying float vA;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float a = smoothstep(0.5, 0.0, length(d)) * vA;
        gl_FragColor = vec4(0.55, 0.95, 0.85, a * 0.8);
      }`,
  });
  dragon.trail = new THREE.Points(tGeo, tMat);
  dragon.trail.frustumCulled = false;
  dragon.trail.userData = { pos: tPos, age: tAge, vel: tVel, n: TN };
  g.add(dragon.trail);
  group.add(g);
}

export function stirDragon() {
  dragonBoost = 1;
  M.dragon.emissiveIntensity = 2.6;
}
function updateDragon(t, dt) {
  if (!dragon.group || !dragon.group.visible) return;
  M.dragon.emissiveIntensity += (0.9 - M.dragon.emissiveIntensity) * Math.min(1, dt * 1.6);
  if (dragonBoost > 0) dragonBoost = Math.max(0, dragonBoost - dt * 0.35);
  const { bodyR } = CFG.dragon;
  for (let i = 0; i < DSEG; i++) {
    const tt = i / (DSEG - 1);
    dragonPoint(tt, t, _dp0);
    dummy.position.copy(_dp0);
    const s = bodyR * (1 - tt * 0.62) * (0.9 + 0.1 * Math.sin(tt * 34 + t * 3));
    dummy.scale.set(s, s * 0.92, s);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    dragon.body.setMatrixAt(i, dummy.matrix);
    dummy.position.y -= 0.42 * s;
    dummy.scale.set(0.62 * s, 0.5 * s, 0.62 * s);
    dummy.updateMatrix();
    dragon.belly.setMatrixAt(i, dummy.matrix);
  }
  dragon.body.instanceMatrix.needsUpdate = true;
  dragon.belly.instanceMatrix.needsUpdate = true;
  for (let k = 0; k < 26; k++) {
    const tt = 0.02 + (k / 25) * 0.24;
    dragonPoint(tt, t, _dp0);
    dragonPoint(tt + 0.02, t, _dp1);
    _dt.subVectors(_dp0, _dp1).normalize();
    dummy.position.copy(_dp0).addScaledVector(_dt, -0.2);
    dummy.position.y += 0.3;
    dummy.quaternion.setFromUnitVectors(_up, _dt);
    const s = 0.7 + 0.5 * Math.abs(Math.sin(k * 1.7));
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    dragon.mane.setMatrixAt(k, dummy.matrix);
  }
  dragon.mane.instanceMatrix.needsUpdate = true;
  for (let li = 0; li < dragon.legs.length; li++) {
    const leg = dragon.legs[li];
    const s = li === 0 ? -1 : 1;
    dragonPoint(0.2, t, _dp0);
    dragonPoint(0.24, t, _dp1);
    _dt.subVectors(_dp1, _dp0).normalize();
    const px = -_dt.z * s, pz = _dt.x * s;
    leg.position.set(_dp0.x + px * 0.9, _dp0.y - 0.55, _dp0.z + pz * 0.9);
    leg.rotation.set(0, Math.atan2(_dt.x, _dt.z), 0);
  }
  dragonPoint(0, t, _dp0);
  dragonPoint(-0.03, t, _dp1);
  dragon.head.position.copy(_dp0);
  dragon.head.lookAt(_dp1);
  const u = dragon.trail.userData;
  const { pos, age, vel, n } = u;
  let emitted = 0;
  for (let i = 0; i < n && emitted < 6; i++) {
    if (age[i] <= 1.6) { age[i] += dt; continue; }
    emitted++;
    dragonPoint(Math.random() * 0.9, t, _dp0);
    pos[i * 3] = _dp0.x + (Math.random() - 0.5) * 0.6;
    pos[i * 3 + 1] = _dp0.y + (Math.random() - 0.5) * 0.6;
    pos[i * 3 + 2] = _dp0.z + (Math.random() - 0.5) * 0.6;
    vel[i * 3] = (Math.random() - 0.5) * 0.6;
    vel[i * 3 + 1] = 0.35 + Math.random() * 0.4;
    vel[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
    age[i] = 0;
  }
  for (let i = 0; i < n; i++) {
    if (age[i] > 1.6) continue;
    pos[i * 3] += vel[i * 3] * dt;
    pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
    pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
  }
  dragon.trail.geometry.attributes.position.needsUpdate = true;
  dragon.trail.geometry.attributes.aAge.needsUpdate = true;
}
export function setDragon(on) {
  if (dragon.group) dragon.group.visible = on;
  if (dragon.trail) dragon.trail.visible = on;
}