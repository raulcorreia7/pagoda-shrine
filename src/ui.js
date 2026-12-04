import * as THREE from 'three';
import { ctx } from './ctx.js';
import * as cascades from './cascades.js';
import { A } from './audio.js';
import { worldRefs } from './world.js';
import { setWind, setDragon } from './world.js';

const $ = (id) => document.getElementById(id);
export function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 2700);
}

const VIEWS = {
  wide:  { pos: [15.5, 8.8, 19.5], tgt: [0, 7.4, 0] },
  front: { pos: [0, 6.2, 23.5], tgt: [0, 6.4, 0] },
  sorin: { pos: [5.6, 17.6, 8.0], tgt: [0, 15.2, 0] },
  pond:  { pos: [19.5, 5.2, 8.5], tgt: [12.5, 0.5, -3.5] },
};
let tween = null;
export function updateUI(dt) {
  if (!tween) return;
  tween.t += dt;
  const k = THREE.MathUtils.smoothstep(Math.min(1, tween.t / tween.dur), 0, 1);
  ctx.camera.position.lerpVectors(tween.p0, tween.p1, k);
  ctx.controls.target.lerpVectors(tween.t0, tween.t1, k);
  if (tween.t >= tween.dur) tween = null;
}

export function initUI(setHour) {
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
    const v = VIEWS[b.dataset.view];
    tween = {
      t: 0, dur: 1.4,
      p0: ctx.camera.position.clone(), p1: new THREE.Vector3(...v.pos),
      t0: ctx.controls.target.clone(), t1: new THREE.Vector3(...v.tgt),
    };
    A.ui();
  }));
  document.querySelectorAll('[data-hour]').forEach(b => b.addEventListener('click', () => {
    setHour(b.dataset.hour);
    document.querySelectorAll('[data-hour]').forEach(x => x.classList.toggle('on', x === b));
    A.ui();
  }));

  const spin = $('tgSpin');
  spin.addEventListener('click', () => {
    ctx.controls.autoRotate = !ctx.controls.autoRotate;
    spin.classList.toggle('on', ctx.controls.autoRotate);
  });
  if (ctx.reduced) { ctx.controls.autoRotate = false; spin.classList.remove('on'); }
  $('tgWind').addEventListener('click', (e) => {
    const on = !e.currentTarget.classList.contains('on');
    e.currentTarget.classList.toggle('on', on);
    setWind(on);
  });
  $('tgDragon').addEventListener('click', (e) => {
    const on = !e.currentTarget.classList.contains('on');
    e.currentTarget.classList.toggle('on', on);
    setDragon(on);
  });

  $('tgRC').addEventListener('click', (e) => {
    const on = !cascades.state.on;
    cascades.setOn(on);
    e.currentTarget.classList.toggle('on', on);
  });
  $('tgBloom').addEventListener('click', (e) => {
    ctx.bloom.enabled = !ctx.bloom.enabled;
    e.currentTarget.classList.toggle('on', ctx.bloom.enabled);
  });
  $('tgPetals').addEventListener('click', (e) => {
    worldRefs.petalsPts.visible = !worldRefs.petalsPts.visible;
    e.currentTarget.classList.toggle('on', worldRefs.petalsPts.visible);
  });
  $('tgSound').addEventListener('click', (e) => {
    A.ensure();
    const muted = A.toggleMute();
    e.currentTarget.classList.toggle('on', !muted);
  });
  const coarse = matchMedia('(pointer: coarse)').matches;
  $('uiFold').addEventListener('click', () => document.body.classList.toggle('folded'));
  if (coarse) {
    if (matchMedia('(max-width: 720px)').matches) document.body.classList.add('folded');
    ctx.bloom.enabled = false;          // mobile GPUs: bloom is the first cut
    $('tgBloom').classList.remove('on');
    $('hint').textContent = 'drag to orbit · pinch to zoom · tap the lanterns, doors, fūrin & hōjū';
  }
}