import * as THREE from 'three';
import { ctx } from './ctx.js';
import { M } from './materials.js';
import { CFG } from './config.js';

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const dummy = new THREE.Object3D();

/* storey dimensions live in config.js */
const S = CFG.pagoda.S;
const PODIUM_TOP = CFG.pagoda.PODIUM_TOP;

export const R = {
  lanterns: [], chime: null, chimePos: new THREE.Vector3(),
  doorHinge: null, doorOpen: false, jewel: null, doorLight: null,
  footprints: [], roofMeta: [], lanternBase: 1.0,
};

/* concave swept roof: square plan, Chebyshev-radius falloff,
   eave kick-up, corner flare (sumi-mune) */
function roofTopGeometry(W, H, r0) {
  const RS = 18, TS = 72;
  const pos = [], uv = [], idx = [];
  const yOf = (r, cn) => {
    const t1 = smoothstep(0.58, 1, r);
    return H * Math.pow(1 - r, 1.62) + H * (0.17 * t1 * t1 + 0.52 * t1 * t1 * Math.pow(cn, 2.2));
  };
  for (let i = 0; i <= RS; i++) {
    const r = r0 + (1 - r0) * i / RS;
    for (let j = 0; j <= TS; j++) {
      const th = j / TS * Math.PI * 2;
      const c = Math.cos(th), s = Math.sin(th);
      const m = Math.max(Math.abs(c), Math.abs(s));
      const cn = Math.min(Math.abs(c), Math.abs(s)) / m;
      const rad = r * W / m;
      pos.push(rad * c, yOf(r, cn), rad * s);
      uv.push(j / TS * 72, (r - r0) / (1 - r0));
    }
  }
  const w = TS + 1;
  for (let i = 0; i < RS; i++) for (let j = 0; j < TS; j++) {
    const a = i * w + j;
    idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function roofRimGeometry(W, H) {
  const TS = 72, thick = 0.17;
  const pos = [], idx = [];
  for (let j = 0; j <= TS; j++) {
    const th = j / TS * Math.PI * 2;
    const c = Math.cos(th), s = Math.sin(th);
    const m = Math.max(Math.abs(c), Math.abs(s));
    const cn = Math.min(Math.abs(c), Math.abs(s)) / m;
    const rad = W / m;
    const yT = H * (0.17 + 0.52 * Math.pow(cn, 2.2));
    pos.push(rad * c, yT, rad * s, rad * c, yT - thick, rad * s);
  }
  for (let j = 0; j < TS; j++) {
    const a = j * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function initPagoda(scene) {
  const pagoda = new THREE.Group();
  scene.add(pagoda);

  const pillarXf = [], bracketXf = [], balusterXf = [], railXf = [], latticeXf = [], winBackXf = [], silXf = [];
  const faceAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  let y = PODIUM_TOP;

  for (let i = 0; i < 5; i++) {
    const st = S[i];
    const base = i === 0 ? PODIUM_TOP : y - 0.28;
    const top = base + st.h;
    const hw = st.hw;

    const t = CFG.pagoda.WALL_T;
    const mkWall = (w, h, d, x, yy, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.plaster);
      m.position.set(x, yy, z);
      m.castShadow = m.receiveShadow = true;
      pagoda.add(m);
    };
    if (i === 0) {
      // front wall split around the door and the two window openings: real see-through
      mkWall(hw * 2, st.h, t, 0, base + st.h / 2, -hw + t / 2);
      mkWall(t, st.h, hw * 2, -hw + t / 2, base + st.h / 2, 0);
      mkWall(t, st.h, hw * 2, hw - t / 2, base + st.h / 2, 0);
      const wy0 = base + 1.395, wy1 = base + 2.345;
      for (const s of [-1, 1]) {
        mkWall(0.325, st.h, t, s * 2.7375, base + st.h / 2, hw - t / 2);
        mkWall(0.675, st.h, t, s * 1.1875, base + st.h / 2, hw - t / 2);
        mkWall(1.05, wy0 - base, t, s * 2.05, (base + wy0) / 2, hw - t / 2);
        mkWall(1.05, base + st.h - wy1, t, s * 2.05, (wy1 + base + st.h) / 2, hw - t / 2);
      }
      mkWall(1.7, st.h - 2.3, t, 0, base + 2.3 + (st.h - 2.3) / 2, hw - t / 2);
    } else {
      mkWall(hw * 2, st.h, hw * 2, 0, base + st.h / 2, 0);
    }

    const ring = i === 0
      ? [[-hw, -hw], [0, -hw], [hw, -hw], [hw, 0], [hw, hw], [-0.98, hw], [0.98, hw], [-hw, hw], [-hw, 0]]
      : [[-hw, -hw], [0, -hw], [hw, -hw], [hw, 0], [hw, hw], [0, hw], [-hw, hw], [-hw, 0]];
    for (const [px, pz] of ring) {
      dummy.position.set(px, base + st.h / 2, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.085, st.h, 0.085);
      dummy.updateMatrix();
      pillarXf.push(dummy.matrix.clone());
    }

    const band = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.42, 0.2, hw * 2 + 0.42), M.woodDark);
    band.position.y = top - 0.14;
    band.castShadow = band.receiveShadow = true;
    pagoda.add(band);

    for (const a of faceAngles) {
      const dx = Math.sin(a), dz = Math.cos(a);
      const tx = Math.cos(a), tz = -Math.sin(a);
      const n = Math.max(2, Math.floor((hw * 2) / 0.42));
      for (let k = 0; k < n; k++) {
        const off = -hw + (k + 0.5) * (hw * 2 / n);
        dummy.position.set(dx * (hw + 0.10) + tx * off, top - 0.30, dz * (hw + 0.10) + tz * off);
        dummy.rotation.set(0, a, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bracketXf.push(dummy.matrix.clone());
      }
    }

    if (i > 0) {
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.5, 0.13, hw * 2 + 0.5), M.woodDark);
      ledge.position.y = top + 0.06;
      ledge.castShadow = ledge.receiveShadow = true;
      pagoda.add(ledge);
      for (const a of faceAngles) {
        const dx = Math.sin(a), dz = Math.cos(a);
        const tx = Math.cos(a), tz = -Math.sin(a);
        const n = Math.max(2, Math.floor((hw * 2) / 0.5));
        for (let k = 0; k < n; k++) {
          const off = -hw + (k + 0.5) * (hw * 2 / n);
          dummy.position.set(dx * (hw + 0.22) + tx * off, top + 0.40, dz * (hw + 0.22) + tz * off);
          dummy.rotation.set(0, a, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          balusterXf.push(dummy.matrix.clone());
        }
        for (const ry of [top + 0.42, top + 0.64]) {
          dummy.position.set(dx * (hw + 0.22), ry, dz * (hw + 0.22));
          dummy.rotation.set(0, a, 0);
          dummy.scale.set(hw * 2 + 0.44, 1, 1);
          dummy.updateMatrix();
          railXf.push(dummy.matrix.clone());
        }
      }
    }

    for (let f = 0; f < 4; f++) {
      const a = faceAngles[f];
      const dx = Math.sin(a), dz = Math.cos(a);
      const tx = Math.cos(a), tz = -Math.sin(a);
      const offs = (i === 0 && f === 0) ? [-2.05, 2.05] : [-hw * 0.42, hw * 0.42];
      for (const off of offs) {
        dummy.position.set(dx * (hw + 0.015) + tx * off, base + st.h * 0.55, dz * (hw + 0.015) + tz * off);
        dummy.rotation.set(0, a, 0);
        dummy.scale.set(1.05, 0.95, 1);
        dummy.updateMatrix();
        latticeXf.push(dummy.matrix.clone());
        if (i > 0 || f !== 0) {   // lit-room depth slice behind the lattice; door face has real openings
          dummy.position.set(dx * (hw + 0.006) + tx * off, base + st.h * 0.55, dz * (hw + 0.006) + tz * off);
          dummy.scale.set(1.05, 0.95, 1);
          dummy.updateMatrix();
          winBackXf.push(dummy.matrix.clone());
          dummy.position.set(dx * (hw + 0.010) + tx * (off + (Math.random() - 0.5) * 0.3), base + st.h * 0.55, dz * (hw + 0.010) + tz * (off + (Math.random() - 0.5) * 0.3));
          dummy.scale.set(0.4 + Math.random() * 0.3, 0.55 + Math.random() * 0.3, 1);
          dummy.updateMatrix();
          silXf.push(dummy.matrix.clone());
        }
      }
    }

    const W = hw + st.ov;
    const hole = (i < 4 ? S[i + 1].hw : 0.24) - 0.10;
    const r0 = Math.max(0.06, hole / W);
    const roof = new THREE.Mesh(roofTopGeometry(W, st.rh, r0), M.roof);
    roof.position.y = top - 0.06;
    roof.castShadow = roof.receiveShadow = true;
    pagoda.add(roof);
    const rim = new THREE.Mesh(roofRimGeometry(W, st.rh), M.woodDark);
    rim.position.y = top - 0.06;
    rim.castShadow = true;
    pagoda.add(rim);
    R.roofMeta.push({ base: top - 0.06, W, rh: st.rh, r0 });
    y = top - 0.06;
  }

  /* hip ridge caps + onigawara corner tiles */
  {
    const capXf = [], capTileXf = [];
    const yOf = (H, r, cn) => {
      const t1 = smoothstep(0.58, 1, r);
      return H * Math.pow(1 - r, 1.62) + H * (0.17 * t1 * t1 + 0.52 * t1 * t1 * Math.pow(cn, 2.2));
    };
    const up = new THREE.Vector3(0, 1, 0);
    for (const rm of R.roofMeta) {
      const W = rm.W, H = rm.rh, r0 = rm.r0;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const p0 = new THREE.Vector3(sx * r0 * W, rm.base + yOf(H, r0, 1), sz * r0 * W);
        const p1 = new THREE.Vector3(sx * W, rm.base + yOf(H, 1, 1), sz * W);
        const dir = p1.clone().sub(p0);
        const len = dir.length();
        dummy.position.copy(p0).add(p1).multiplyScalar(0.5);
        dummy.quaternion.setFromUnitVectors(up, dir.normalize());
        dummy.scale.set(1, len, 1);
        dummy.updateMatrix();
        capXf.push(dummy.matrix.clone());
        dummy.position.set(p1.x, p1.y + 0.05, p1.z);
        dummy.quaternion.identity();
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        capTileXf.push(dummy.matrix.clone());
      }
    }
    instance(new THREE.CylinderGeometry(0.055, 0.055, 1, 6), M.woodDark, capXf, false);
    instance(new THREE.CylinderGeometry(0.13, 0.16, 0.09, 10), M.roof, capTileXf, false);
  }

  function instance(geo, mat, xfs, shadows = true) {
    const im = new THREE.InstancedMesh(geo, mat, xfs.length);
    xfs.forEach((m, k) => im.setMatrixAt(k, m));
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = shadows;
    im.receiveShadow = shadows;
    pagoda.add(im);
  }
  instance(new THREE.CylinderGeometry(1, 1, 1, 10), M.wood, pillarXf);
  instance(new THREE.BoxGeometry(0.17, 0.24, 0.30), M.wood, bracketXf, false);
  instance(new THREE.BoxGeometry(0.06, 0.55, 0.06), M.woodDark, balusterXf, false);
  instance(new THREE.BoxGeometry(1, 0.055, 0.07), M.woodDark, railXf, false);
  instance(new THREE.PlaneGeometry(1, 1), M.lattice, latticeXf, false);
  instance(new THREE.PlaneGeometry(1, 1), M.winBack, winBackXf, false);
  instance(new THREE.PlaneGeometry(1, 1), M.silo, silXf, false);

  /* podium + steps + path */
  const podium = new THREE.Mesh(new THREE.BoxGeometry(8.6, PODIUM_TOP, 8.6), M.stoneDark);
  podium.position.y = PODIUM_TOP / 2;
  podium.castShadow = podium.receiveShadow = true;
  scene.add(podium);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.18, 9.0), M.stone);
  trim.position.y = CFG.pagoda.trimY;
  trim.castShadow = trim.receiveShadow = true;
  scene.add(trim);
  [[2.4, 0.875, 4.58], [2.8, 0.525, 5.14], [3.2, 0.175, 5.70]].forEach(([w, yy, z]) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, 0.56), M.stone);
    s.position.set(0, yy, z);
    s.castShadow = s.receiveShadow = true;
    scene.add(s);
  });

  /* interior room: floor, altar, candles — revealed by the open door */
  {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 5.6), M.woodDark);
    floor.position.y = CFG.pagoda.interiorFloorY;
    floor.receiveShadow = true;
    pagoda.add(floor);
    const altar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.72, 0.6), M.wood);
    altar.position.set(0, PODIUM_TOP + 0.48, -2.1);
    altar.castShadow = true;
    pagoda.add(altar);
    const incense = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), M.gold);
    incense.position.set(0, PODIUM_TOP + 0.95, -2.1);
    pagoda.add(incense);
    for (const cx of [-0.55, 0.55]) {
      const candle = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M.glow);
      candle.position.set(cx, PODIUM_TOP + 0.95, -2.1);
      pagoda.add(candle);
    }
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.6), M.woodDark);
    panel.position.set(0, PODIUM_TOP + 1.5, -2.84);
    const cordL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 5), M.woodDark);
    cordL.position.set(0, PODIUM_TOP + 2.75, -1.2);
    pagoda.add(cordL);
    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 8), M.woodDark);
    lampShade.position.set(0, PODIUM_TOP + 2.38, -1.2);
    pagoda.add(lampShade);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), M.glow);
    lamp.position.set(0, PODIUM_TOP + 2.24, -1.2);
    pagoda.add(lamp);
    pagoda.add(panel);
  }
  /* entrance: hinged doors, kasuga lintel, lit interior */
  R.doorHinge = new THREE.Group();
  R.doorHinge.position.set(-0.85, PODIUM_TOP, S[0].hw + 0.015);
  pagoda.add(R.doorHinge);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.3), M.door);
  door.position.set(0.85, 1.17, 0);
  door.userData = { kind: 'door', label: '戸 とびら — click to open' };
  R.doorHinge.add(door);
  R.door = door;
  const kasuga = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.07, 0.6), M.woodDark);
  kasuga.position.set(0, PODIUM_TOP + 2.46, S[0].hw + 0.14);
  kasuga.rotation.x = 0.22;
  kasuga.castShadow = true;
  pagoda.add(kasuga);
  R.doorLight = new THREE.PointLight(0xff9a4a, 0, 7, 2);
  R.doorLight.position.set(0, PODIUM_TOP + 1.5, S[0].hw - 0.9);
  pagoda.add(R.doorLight);

  /* sōrin finial */
  const apex = R.roofMeta[4].base + S[4].rh * Math.pow(1 - 0.06, 1.62);
  const sorin = new THREE.Group();
  sorin.position.y = apex;
  pagoda.add(sorin);
  const sorinBase = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.36, 0.26, 20), M.gold);
  sorinBase.position.y = 0.1; sorinBase.castShadow = true; sorin.add(sorinBase);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 10), M.gold);
  shaft.position.y = 1.75; shaft.castShadow = true; sorin.add(shaft);
  const discXf = [];
  for (const [r, yy] of [[0.30, 0.28], [0.24, 0.36], [0.19, 0.44]]) {
    dummy.position.set(0, apex + yy, 0); dummy.rotation.set(0, 0, 0);
    dummy.scale.set(r, 0.06, r); dummy.updateMatrix();
    discXf.push(dummy.matrix.clone());
  }
  instance(new THREE.CylinderGeometry(1, 1, 1, 20), M.gold, discXf);
  const ringXf = [];
  for (let k = 0; k < 9; k++) {
    dummy.position.set(0, apex + 0.8 + k * 0.21, 0);
    dummy.rotation.set(Math.PI / 2, 0, 0);
    const s = 0.32 - k * 0.02;
    dummy.scale.set(s, s, s); dummy.updateMatrix();
    ringXf.push(dummy.matrix.clone());
  }
  instance(new THREE.TorusGeometry(1, 0.14, 10, 26), M.gold, ringXf);
  R.jewel = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), M.gold);
  R.jewel.position.y = 3.18;
  R.jewel.castShadow = true;
  R.jewel.userData = { kind: 'jewel', label: '宝珠 ほうじゅ — click to bless' };
  sorin.add(R.jewel);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 10), M.gold);
  flame.position.y = 3.5;
  sorin.add(flame);

  /* stone lanterns */
  function makeLantern(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const add = (geo, mat, yy, ry = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.y = yy; m.rotation.y = ry;
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      return m;
    };
    add(new THREE.CylinderGeometry(0.42, 0.52, 0.22, 8), M.stoneDark, 0.11);
    add(new THREE.CylinderGeometry(0.13, 0.15, 0.95, 10), M.stone, 0.70);
    add(new THREE.CylinderGeometry(0.34, 0.28, 0.12, 8), M.stoneDark, 1.23);
    add(new THREE.BoxGeometry(0.62, 0.5, 0.62), M.stone, 1.55);
    add(new THREE.CylinderGeometry(0.08, 0.56, 0.3, 4), M.stoneDark, 1.95, Math.PI / 4);
    add(new THREE.SphereGeometry(0.09, 10, 8), M.stoneDark, 2.16);
    for (const [wx, wz, wy] of [[0.315, 0, Math.PI / 2], [-0.315, 0, -Math.PI / 2], [0, 0.315, 0], [0, -0.315, Math.PI]]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), M.glow);
      win.position.set(wx, 1.55, wz);
      win.rotation.y = wy;
      g.add(win);
    }
    const light = new THREE.PointLight(0xff8f3f, 6, 9, 2);
    light.position.y = 1.55;
    g.add(light);
    g.userData = { kind: 'lantern', label: '灯篭 とおろう — click to light', light, on: true };
    R.lanterns.push(g);
    scene.add(g);
  }
  makeLantern(-5.2, 6.6);
  makeLantern(5.2, 6.6);

  /* wind chime under the top eave */
  R.chime = new THREE.Group();
  {
    const r5 = R.roofMeta[4];
    const th = Math.PI * 0.75;
    const c = Math.cos(th), s = Math.sin(th);
    const m = Math.max(Math.abs(c), Math.abs(s));
    const cn = Math.min(Math.abs(c), Math.abs(s)) / m;
    const rad = r5.W / m;
    const yEdge = r5.base + r5.rh * (0.17 + 0.52 * Math.pow(cn, 2.2));
    R.chime.position.set(rad * c, yEdge, rad * s);
    R.chimePos.copy(R.chime.position);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 6), M.woodDark);
    cord.position.y = -0.25; R.chime.add(cord);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), M.gold);
    bell.position.y = -0.55;
    bell.userData = { kind: 'chime', label: '風鈴 ふうりん — click to ring' };
    R.chime.add(bell);
    const hitSphere = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6),
      new THREE.MeshBasicMaterial({ visible: false }));
    hitSphere.position.y = -0.55;
    hitSphere.userData = { kind: 'chime', label: '風鈴 ふうりん — click to ring' };
    R.chime.add(hitSphere);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.3, 0.015), M.plaster);
    strip.position.y = -0.82; R.chime.add(strip);
  }
  pagoda.add(R.chime);

  /* occluder footprints for the radiance cascades */
  R.footprints.push({ x: 0, z: 0, hw: 4.3, hh: 4.3 });
  for (let i = 0; i < 5; i++) R.footprints.push({ x: 0, z: 0, hw: S[i].hw, hh: S[i].hw });
  R.footprints.push({ x: -7.6, z: 3.6, hw: 1.6, hh: 1.6 });
  R.footprints.push({ x: -2.6, z: 12.5, hw: 0.35, hh: 0.35 });
  R.footprints.push({ x: 2.6, z: 12.5, hw: 0.35, hh: 0.35 });
}

export function setHourGlow(p) {
  R.lanternBase = p.lantern;
  M.winBack.emissiveIntensity = p.windows * 1.6;
}

export function update(t, dt) {
  const fl = 2.2 + Math.sin(t * 7.3) * 0.25 + Math.sin(t * 13.7 + 1.7) * 0.15;
  M.glow.emissiveIntensity = fl;
  for (const l of R.lanterns) {
    const tgt = l.userData.on ? 6 * R.lanternBase : 0;
    const g = (l.userData.g === undefined ? tgt : l.userData.g);
    l.userData.g = g + (tgt - g) * Math.min(1, dt * 5);
    l.userData.light.intensity = l.userData.g * (fl / 2.2);
  }
  // door hinge: damped spring, slight overshoot like a real leaf
  R.doorVel = (R.doorVel || 0) + ((R.doorOpen ? -1.9 : 0) - R.doorHinge.rotation.y) * 42 * dt;
  R.doorVel *= Math.max(0, 1 - 9 * dt);
  R.doorHinge.rotation.y += R.doorVel * dt;
  R.doorLight.intensity += ((R.doorOpen ? 2.6 : 0) - R.doorLight.intensity) * Math.min(1, dt * 6);
  // fūrin: pendulum driven by the gust field, kicked when rung
  const gust = Math.sin(t * 0.31) * 0.6 + Math.sin(t * 0.73 + 1.7) * 0.4;
  R.chimeVel = (R.chimeVel || 0) + (-(9.8 / 0.5) * (R.chimeTh || 0) - 1.6 * (R.chimeVel || 0) + gust * 2.2) * dt;
  R.chimeTh = (R.chimeTh || 0) + R.chimeVel * dt;
  R.chime.rotation.z = R.chimeTh;
  R.chime.rotation.x = R.chimeTh * 0.6;
}