import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ctx } from './ctx.js';
import { M } from './materials.js';
import { initWorld, applyHour, updateWorld, worldRefs, hourActive } from './world.js';
import { initPagoda, R, setHourGlow, update as pagodaUpdate } from './pagoda.js';
import * as cascades from './cascades.js';
import { initInteract, update as interactUpdate, pick } from './interact.js';
import { updateEntities } from './entities.js';
import { initUI, updateUI } from './ui.js';
import { A } from './audio.js';
import { CFG } from './config.js';

/* ---------------- renderer ---------------- */
const canvas = document.getElementById('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: false, powerPreference: 'high-performance' });
} catch (e) {
  document.getElementById('fail').style.display = 'grid';
  throw e;
}
let dpr = window.devicePixelRatio;   // max resolution on load, mobile included
renderer.setPixelRatio(dpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const coarse = matchMedia('(pointer: coarse)').matches;
renderer.shadowMap.autoUpdate = !coarse;
renderer.shadowMap.needsUpdate = true;
renderer.setClearColor(0x283654);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x9c6f55, 50, 180);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 700);
camera.position.set(15.5, 8.8, 19.5);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 7.4, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 6;
controls.maxDistance = 80;
controls.maxPolarAngle = 1.52;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.55;
controls.addEventListener('start', () => {
  controls.autoRotate = false;
  document.getElementById('tgSpin').classList.remove('on');
});

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (reduced) controls.autoRotate = false;

Object.assign(ctx, { THREE, renderer, scene, camera, controls, reduced });

/* ---------------- composer: bloom + grade ---------------- */
const composer = new EffectComposer(renderer,
  new THREE.WebGLRenderTarget(window.innerWidth * dpr, window.innerHeight * dpr,
    { samples: 4, type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.25, 0.4, 1.1);
composer.addPass(bloom);
const gradePass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.42 }, uSat: { value: 1.06 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uVig, uSat;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, uSat);
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - uVig * dot(d, d) * 2.2;
      gl_FragColor = c;
    }`,
});
composer.addPass(gradePass);
composer.addPass(new OutputPass());
composer.setSize(window.innerWidth, window.innerHeight);
Object.assign(ctx, { composer, bloom });

/* ---------------- world / pagoda / cascades ---------------- */
initWorld(scene);
initPagoda(scene);
cascades.initCascades(R.footprints);
cascades.attachGroundIngress(M.ground);
cascades.attachGroundIngress(M.gravel);

/* browsers require one user gesture before audio: accept any of them */
for (const ev of ['pointerdown', 'wheel', 'keydown', 'touchstart']) {
  window.addEventListener(ev, () => A.ensure(), { once: true });
}

function applyHourName(name) {
  const p = applyHour(name);
  cascades.setHour(p);
  setHourGlow(p);
  A.setNight(name === 'night');
}
initUI(applyHourName);
applyHourName('dusk');
if (reduced) worldRefs.petalsPts.visible = false;

initInteract();

/* ---------------- loop ---------------- */
const clock = new THREE.Clock();
let frames = 0, acc = 0;
let ema = 60, goodStreak = 0;
let lastAdapt = -99, downSteps = 0;
let shadowAcc = 0, rcAcc = 0;
/* guards: context loss must not blank the canvas; prime a frame after tab switches */
canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { clock.getDelta(); composer.render(); }
});
const SHRINE = window.SHRINE = { THREE, ctx, cascades, R, A, pick, fps: 0, worldRefs };

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  updateUI(dt);
  controls.update();
  updateWorld(t, dt, camera, reduced);
  pagodaUpdate(t, dt);
  interactUpdate(dt);
  updateEntities(t, dt);
  if (coarse) {
    shadowAcc += dt;
    if (hourActive() || shadowAcc > 0.05) { renderer.shadowMap.needsUpdate = true; shadowAcc = 0; }
  }
  rcAcc += dt;
  if (cascades.state.on && rcAcc > 1 / 12) { cascades.runCascades(); rcAcc = 0; }
  composer.render();
  frames++; acc += dt;
  if (acc >= 1) {
    const fps = Math.round(frames / acc);
    SHRINE.fps = fps;
    const el = document.getElementById('fps');
    if (el) el.textContent = fps + ' fps';
    ema = ema * 0.85 + fps * 0.15;
    if (t - lastAdapt > 4 && downSteps < 2) {
      if (ema < CFG.perf.targetFps - 5 && dpr > CFG.perf.minDPR) {
        dpr = Math.max(CFG.perf.minDPR, dpr - CFG.perf.step);
        renderer.setPixelRatio(dpr);
        composer.setPixelRatio(dpr);
        downSteps++;
        lastAdapt = t;
      }
    }
    frames = 0; acc = 0;
  }
}
tick();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});