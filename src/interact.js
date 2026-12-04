import * as THREE from 'three';
import { ctx } from './ctx.js';
import { R } from './pagoda.js';
import { TEX } from './materials.js';
import * as cascades from './cascades.js';
import { A } from './audio.js';
import { toast } from './ui.js';
import { worldRefs, spawnRipple, propRefs, stirDragon } from './world.js';
import { register, entityFor } from './entities.js';

const tip = document.getElementById('tip');
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let interactive = [];
let downX = 0, downY = 0, lastChime = 0, jewelSpin = 0;

const handlers = {
  chime(hit) {
    const now = performance.now();
    if (now - lastChime < 900) return;
    lastChime = now;
    A.chime();
    R.chimeVel = (R.chimeVel || 0) + 2.4;
    burst(R.chimePos.x, R.chimePos.y - 0.5, R.chimePos.z);
    toast('風鈴 rings over the grounds');
  },
  lantern(hit) {
    const gi = R.lanterns.indexOf(hit.kindObj);
    const on = cascades.lanternToggle(gi);
    R.lanterns[gi].userData.on = on;   // pagoda flame eases toward this state
    A.pluck(on ? 700 : 380);
    toast(on ? '灯篭 lit' : '灯篭 snuffed');
  },
  door() {
    R.doorOpen = !R.doorOpen;
    cascades.setDoor(R.doorOpen);
    A.creak();
    toast(R.doorOpen ? 'the sanctuary opens' : 'the sanctuary closes');
  },
  water(hit) {
    spawnRipple(hit.point.x, hit.point.z);
    A.plop();
    toast('the pond answers');
  },
  jewel() {
    jewelSpin = 1;
    A.shimmer();
    toast('宝珠 blessed');
  },
  torii() {
    A.bonsho();
    const p = new THREE.Vector3();
    propRefs.torii.getWorldPosition(p);
    burst(p.x, p.y + 3.2, p.z);
    toast('the torii sounds the boundary');
  },
  basin() {
    A.plop();
    const p = new THREE.Vector3();
    propRefs.basin.getWorldPosition(p);
    burst(p.x, p.y + 0.4, p.z);
    toast('the tsukubai overflows');
  },
  dragon() {
    stirDragon();
    A.shimmer();
    toast('the dragon stirs — it remembers you');
  },
};

function collect() {
  const defs = [
    [worldRefs.pond, 'water', 'Pond — click to ripple'],
    [propRefs.torii, 'torii', 'Torii — click to sound the boundary'],
    [propRefs.basin, 'basin', 'Tsukubai — click to scoop'],
    [worldRefs.dragon && worldRefs.dragon.group, 'dragon', 'Shenron — click to stir'],
    ...R.lanterns.map(l => [l, 'lantern', '灯篭 — click to light or snuff']),
    [R.door, 'door', 'Sanctuary doors — click to open'],
    [R.chime, 'chime', 'Fūrin — click to ring'],
    [R.jewel, 'jewel', 'Hōju — click to bless'],
  ];
  interactive = [];
  for (const [object, kind, label] of defs) {
    if (!object) continue;
    object.userData.kind = kind;
    object.userData.label = label;
    interactive.push(object);
    register({ object, kind, label, onInteract: handlers[kind] });
  }
}

export function pick(cx, cy) {
  pointer.set(cx / window.innerWidth * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
  ray.setFromCamera(pointer, ctx.camera);
  const hits = ray.intersectObjects(interactive, true);
  for (const h of hits) {
    let o = h.object;
    while (o && !o.userData.kind) o = o.parent;
    if (o) { h.kindObj = o; return h; }
  }
  return null;
}

/* petal burst on the fūrin */
const BN = 60;
const bPos = new Float32Array(BN * 3), bVel = new Float32Array(BN * 3);
const bLife = new Float32Array(BN);
const burstGeo = new THREE.BufferGeometry();
burstGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
const burstPts = new THREE.Points(burstGeo, new THREE.PointsMaterial({
  size: 0.3, map: TEX.petal, transparent: true, opacity: 0.95, depthWrite: false, color: 0xffc9d8,
}));
burstPts.visible = false;
let burstT = -1;
function burst(x, y, z) {
  for (let i = 0; i < BN; i++) {
    bPos[i * 3] = x; bPos[i * 3 + 1] = y; bPos[i * 3 + 2] = z;
    const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI - Math.PI / 2;
    const sp = 1.2 + Math.random() * 2.2;
    bVel[i * 3] = Math.cos(a) * Math.cos(e) * sp;
    bVel[i * 3 + 1] = Math.sin(e) * sp * 0.6 + 1.2;
    bVel[i * 3 + 2] = Math.sin(a) * Math.cos(e) * sp;
    bLife[i] = 1;
  }
  burstT = 0;
  burstPts.visible = true;
}

export function initInteract() {
  collect();
  ctx.scene.add(burstPts);
  const canvas = ctx.renderer.domElement;

  let moveT = 0;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') { tip.style.display = 'none'; return; }
    const now = performance.now();
    if (now - moveT < 33) return;   // hover raycast at 30 Hz; pointerup stays full rate
    moveT = now;
    const hit = pick(e.clientX, e.clientY);
    canvas.style.cursor = hit ? 'pointer' : '';
    if (hit) {
      tip.style.display = 'block';
      tip.style.left = (e.clientX + 14) + 'px';
      tip.style.top = (e.clientY + 12) + 'px';
      tip.textContent = hit.kindObj.userData.label;
    } else tip.style.display = 'none';
  });
  canvas.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;   // orbit drag, not a click
    const hit = pick(e.clientX, e.clientY);
    if (!hit) return;
    const ent = entityFor(hit.kindObj);
    if (ent && ent.onInteract) ent.onInteract(hit);
  });
}

export function update(dt) {
  if (jewelSpin > 0) {
    jewelSpin = Math.max(0, jewelSpin - dt * 0.5);
    R.jewel.rotation.y += dt * 9 * jewelSpin;
  }
  if (burstT >= 0) {
    burstT += dt;
    const p = burstGeo.attributes.position.array;
    let alive = 0;
    for (let i = 0; i < BN; i++) {
      if (bLife[i] <= 0) continue;
      alive++;
      bVel[i * 3 + 1] -= 3.2 * dt;
      p[i * 3] += bVel[i * 3] * dt;
      p[i * 3 + 1] += bVel[i * 3 + 1] * dt;
      p[i * 3 + 2] += bVel[i * 3 + 2] * dt;
      if (p[i * 3 + 1] < 0.05) bLife[i] = 0;
    }
    burstGeo.attributes.position.needsUpdate = true;
    if (!alive || burstT > 4) { burstT = -1; burstPts.visible = false; }
  }
}