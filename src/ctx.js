/* Shared mutable context, populated by main.js once the renderer exists.
   Modules import this instead of threading parameters everywhere. */
export const ctx = {
  THREE: null,
  renderer: null,
  scene: null,
  camera: null,
  controls: null,
  composer: null,
  bloom: null,
  groundMat: null,
  reduced: false,
};