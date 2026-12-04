import * as THREE from 'three';
import { ctx } from './ctx.js';
import { M } from './materials.js';
import { CFG } from './config.js';

/* ================================================================
   RADIANCE CASCADES (Sannikov / GGG, Path of Exile 2)
   2D light field over the shrine grounds: per-cascade gather with
   visibility, top-down cone merging (4x branch, bilinear probes),
   final pass integrates irradiance into a texture the ground samples.
   Emitters are exactly the sources that visibly glow: lanterns,
   lattice windows (per hour), and the open doorway.
   ================================================================ */
export const RC = {
  EXT: CFG.rc.EXT, P0: CFG.rc.P0, S0: CFG.rc.S0, NC: CFG.rc.NC, L0: CFG.rc.L0, on: true,
};
export const state = RC;
const RC_SIZE = RC.P0 * RC.S0;

const EM_MAX = 8;
const emPos = [], emCol = [];
for (let i = 0; i < EM_MAX; i++) { emPos.push(new THREE.Vector4(0, 0, 1, 0)); emCol.push(new THREE.Vector3()); }
function setEmitter(i, x, z, sigma, inten, col) {
  emPos[i].set(x, z, sigma, inten);
  emCol[i].set(col[0], col[1], col[2]);
}
/* slots: 0,1 lanterns · 2,3 front lattice windows · 4 doorway · 5-7 spare */
const lanternOn = [true, true];
let lanternBase = 1.0, windowI = CFG.rc.winInt * 0.35, doorOpen = false;
const LANT_COL = [1.0, 0.56, 0.25], WIN_COL = [1.0, 0.62, 0.32], DOOR_COL = [1.0, 0.6, 0.29];

function refreshEmitters() {
  setEmitter(0, -5.2, 6.6, CFG.rc.sigmaL, CFG.rc.lanternInt * (lanternOn[0] ? lanternBase : 0), LANT_COL);
  setEmitter(1, 5.2, 6.6, CFG.rc.sigmaL, CFG.rc.lanternInt * (lanternOn[1] ? lanternBase : 0), LANT_COL);
  setEmitter(2, -2.05, 3.4, CFG.rc.sigmaW, windowI, WIN_COL);
  setEmitter(3, 2.05, 3.4, CFG.rc.sigmaW, windowI, WIN_COL);
  setEmitter(4, 0, 3.2, CFG.rc.sigmaD, doorOpen ? CFG.rc.doorInt : 0, DOOR_COL);
}
refreshEmitters();

export function setHour(p) {
  lanternBase = p.lantern;
  windowI = CFG.rc.winInt * p.windows;
  refreshEmitters();
}
export function lanternToggle(i) {
  lanternOn[i] = !lanternOn[i];
  refreshEmitters();
  return lanternOn[i];
}
export function setDoor(open) { doorOpen = open; refreshEmitters(); }
export function setOn(on) {
  RC.on = on;
  for (const s of groundShaders) s.uniforms.uRCOn.value = on ? 1 : 0;
}

/* occluder footprints (2D walls for the light field) */
const occData = new Uint8Array(256 * 256);
function stamp(f) {
  const x0 = Math.max(0, Math.floor((f.x - f.hw + RC.EXT / 2) / RC.EXT * 256));
  const x1 = Math.min(255, Math.ceil((f.x + f.hw + RC.EXT / 2) / RC.EXT * 256));
  const z0 = Math.max(0, Math.floor((f.z - f.hh + RC.EXT / 2) / RC.EXT * 256));
  const z1 = Math.min(255, Math.ceil((f.z + f.hh + RC.EXT / 2) / RC.EXT * 256));
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) occData[z * 256 + x] = 255;
}
let occTex;
export function initCascades(footprints) {
  for (const f of footprints) stamp(f);
  occTex = new THREE.DataTexture(occData, 256, 256, THREE.RedFormat);
  occTex.needsUpdate = true;
  occTex.magFilter = occTex.minFilter = THREE.NearestFilter;
  gatherMat.uniforms.uOcc.value = occTex;
}

/* ---------------- passes ---------------- */
const quadGeo = new THREE.PlaneGeometry(2, 2);
const quadScene = new THREE.Scene();
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quadMesh = new THREE.Mesh(quadGeo, null);
quadScene.add(quadMesh);
function blit(material, target) {
  quadMesh.material = material;
  ctx.renderer.setRenderTarget(target);
  ctx.renderer.render(quadScene, quadCam);
  ctx.renderer.setRenderTarget(null);
}

const gatherMat = new THREE.ShaderMaterial({
  uniforms: {
    uOcc: { value: null },
    uE: { value: emPos },
    uEC: { value: emCol },
    uS: { value: RC.S0 }, uD: { value: RC.S0 * RC.S0 }, uL: { value: RC.L0 },
    uP: { value: RC.P0 }, uExt: { value: RC.EXT },
  },
  vertexShader: `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    precision highp float; precision highp sampler2D;
    uniform sampler2D uOcc;
    uniform vec4 uE[${EM_MAX}];
    uniform vec3 uEC[${EM_MAX}];
    uniform float uS, uD, uL, uP, uExt;
    void main() {
      ivec2 tc = ivec2(gl_FragCoord.xy);
      ivec2 probe = tc / int(uS);
      ivec2 local = tc - probe * int(uS);
      int di = local.x + local.y * int(uS);
      float ang = 6.2831853 * (float(di) + 0.5) / uD;
      vec2 dir = vec2(cos(ang), sin(ang));
      float t0 = float(di) * uL;
      if (t0 > uExt * 0.75) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      vec2 p = (vec2(probe) + 0.5) / uP * uExt - uExt * 0.5;
      float vis = 1.0;
      vec2 uv0 = p / uExt + 0.5;
      if (texture2D(uOcc, uv0).r > 0.5) vis = 0.0;   // probes inside geometry get no light
      for (int k = 0; k < 10; k++) {
        vec2 q = p + dir * (t0 + uL * (float(k) + 0.5) / 10.0);
        vec2 uv = q / uExt + 0.5;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
        if (texture2D(uOcc, uv).r > 0.5) { vis = 0.0; break; }
      }
      vec3 rad = vec3(0.0);
      if (vis > 0.0) {
        for (int i = 0; i < ${EM_MAX}; i++) {
          float inten = uE[i].w;
          if (inten <= 0.001) continue;
          vec2 rel = uE[i].xy - p;
          float dp = dot(rel, dir);
          if (dp <= 0.0) continue;                  // light behind this cone slice
          float t = clamp(dp, t0, t0 + uL);
          vec2 cp = p + dir * t;
          float d = length(uE[i].xy - cp);
          float dP = length(rel);
          float att = ${CFG.rc.falloff} / (${CFG.rc.falloff} + dP * dP);      // ~unity within 2.5 m, inverse-square-ish
          float sig = max(uE[i].z, 0.05);
          rad += uEC[i] * inten * att * exp(-(d * d) / (sig * sig));
        }
      }
      gl_FragColor = vec4(rad * vis, vis);
    }`,
  depthTest: false, depthWrite: false,
});

const mergeMat = new THREE.ShaderMaterial({
  uniforms: { uSrc: { value: null }, uDst: { value: null }, uSd: { value: 4 }, uPsrc: { value: 16 } },
  vertexShader: `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    precision highp float; precision highp sampler2D;
    uniform sampler2D uSrc, uDst;
    uniform float uSd, uPsrc;
    vec4 mergeI(vec4 a, vec4 b) { return vec4(a.rgb + b.rgb * a.a, a.a * b.a); }
    void main() {
      ivec2 tc = ivec2(gl_FragCoord.xy);
      vec4 dest = texelFetch(uDst, tc, 0);
      int Sd = int(uSd);
      int Ss = Sd * 2;
      int pSrc = int(uPsrc);
      ivec2 probe = tc / Sd;
      ivec2 local = tc - probe * Sd;
      int di = local.x + local.y * Sd;
      vec2 destCenter = (vec2(probe) + 0.5) * float(Sd);
      vec2 baseCoord = destCenter / float(Ss) - vec2(0.5, 0.5);
      vec2 ratio = fract(baseCoord);
      ivec2 baseIdx = ivec2(floor(baseCoord));
      vec4 w = vec4((1.0-ratio.x)*(1.0-ratio.y), ratio.x*(1.0-ratio.y),
                    (1.0-ratio.x)*ratio.y, ratio.x*ratio.y);
      vec4 merged = vec4(0.0);
      for (int d = 0; d < 4; d++) {
        vec4 radiance = vec4(0.0);
        for (int b = 0; b < 4; b++) {
          ivec2 bo = ivec2(b & 1, b >> 1);
          ivec2 bIdx = clamp(baseIdx + bo, ivec2(0), ivec2(pSrc - 1));
          int bdi = di * 4 + d;
          ivec2 bt = bIdx * Ss + ivec2(bdi % Ss, bdi / Ss);
          radiance += mergeI(dest, texelFetch(uSrc, bt, 0)) * w[b];
        }
        merged += radiance / 4.0;
      }
      gl_FragColor = merged;
    }`,
  depthTest: false, depthWrite: false,
});

const finalMat = new THREE.ShaderMaterial({
  uniforms: { uSrc: { value: null } },
  vertexShader: `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    precision highp float; precision highp sampler2D;
    uniform sampler2D uSrc;
    void main() {
      ivec2 tc = ivec2(gl_FragCoord.xy);   // one texel per cascade-0 probe
      vec3 irr = vec3(0.0);
      for (int d = 0; d < 16; d++) irr += texelFetch(uSrc, tc * 4 + ivec2(d % 4, d / 4), 0).rgb;
      gl_FragColor = vec4(irr, 1.0);
    }`,
  depthTest: false, depthWrite: false,
});

const rtOpts = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false };
const gathered = [], mergedRT = [];
for (let i = 0; i < RC.NC; i++) {
  gathered.push(new THREE.WebGLRenderTarget(RC_SIZE, RC_SIZE, rtOpts));
  mergedRT.push(new THREE.WebGLRenderTarget(RC_SIZE, RC_SIZE, rtOpts));
}
export const lightField = new THREE.WebGLRenderTarget(32, 32, { ...rtOpts, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
export const debugRTs = { gathered, mergedRT };

export function runCascades() {
  for (let i = 0; i < RC.NC; i++) {
    const S = RC.S0 << i;
    gatherMat.uniforms.uS.value = S;
    gatherMat.uniforms.uD.value = S * S;
    gatherMat.uniforms.uL.value = RC.L0 * (1 << i);
    gatherMat.uniforms.uP.value = RC.P0 >> i;
    blit(gatherMat, gathered[i]);
  }
  for (let i = RC.NC - 2; i >= 0; i--) {
    mergeMat.uniforms.uSd.value = RC.S0 << i;
    mergeMat.uniforms.uPsrc.value = RC.P0 >> (i + 1);
    mergeMat.uniforms.uDst.value = gathered[i].texture;
    mergeMat.uniforms.uSrc.value = (i === RC.NC - 2) ? gathered[i + 1].texture : mergedRT[i + 1].texture;
    blit(mergeMat, mergedRT[i]);
  }
  finalMat.uniforms.uSrc.value = mergedRT[0].texture;
  blit(finalMat, lightField);
}

/* ---------------- ground ingress ---------------- */
const groundShaders = [];
export function attachGroundIngress(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLF = { value: lightField.texture };
    shader.uniforms.uRCOn = { value: RC.on ? 1 : 0 };
    shader.uniforms.uExt = { value: RC.EXT };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n varying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n varying vec3 vWPos;\n uniform sampler2D uLF;\n uniform float uRCOn;\n uniform float uExt;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec2 luv = vWPos.xz / uExt + 0.5;
          if (uRCOn > 0.5 && all(greaterThan(luv, vec2(0.0))) && all(lessThan(luv, vec2(1.0)))) {
            reflectedLight.indirectDiffuse += texture2D(uLF, luv).rgb * diffuseColor.rgb;
          }
        }`);
    groundShaders.push(shader);
  };
  material.customProgramCacheKey = () => 'rc-ground';
}