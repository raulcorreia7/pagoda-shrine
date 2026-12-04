/* Single source of truth for tuning values.
   Everything aesthetic or structural lives here so scenes stay tweakable
   without hunting through module code. */

export const CFG = {
  pagoda: {
    // half-width, storey height, roof overhang, roof rise (storey 1..5)
    S: [
      { hw: 2.90, h: 3.40, ov: 1.70, rh: 1.50 },
      { hw: 2.50, h: 2.30, ov: 1.55, rh: 1.38 },
      { hw: 2.15, h: 2.10, ov: 1.45, rh: 1.26 },
      { hw: 1.80, h: 1.95, ov: 1.38, rh: 1.16 },
      { hw: 1.45, h: 1.80, ov: 1.42, rh: 1.55 },
    ],
    PODIUM_TOP: 1.05,
    WALL_T: 0.14,
    door: { w: 1.7, h: 2.3 },
    win: { w: 1.05, h: 0.95 },
    trimY: 0.90,          // podium cap moulding; stays below the podium top (no coplanar z-fight)
    interiorFloorY: 1.13, // clears the podium top surface
  },

  shadow: {
    mapSize: 2048,
    // tight around the pagoda: texel ~1.4 cm, kills acne while orbiting
    bounds: { left: -16, right: 16, top: 22, bottom: -6 },
    near: 4, far: 120,
    bias: -0.00025,
    normalBias: 0.018,
  },

  rc: {
    EXT: 64, P0: 32, S0: 4, NC: 6, L0: 2,
    lanternInt: 4.0, winInt: 1.2, doorInt: 2.0,
    sigmaL: 1.2, sigmaW: 2.2, sigmaD: 1.8,
    falloff: 6.25,        // (2.5 m)^2 inverse-square knee
  },

  wind: {
    ribbons: 5, streaks: 140,
    dir: [0.82, 0, 0.36],
    speed: 2.4, opacity: 0.12, streakOpacity: 0.34,
  },

  dragon: {
    bodyR: 1.05, radius: 62, height: 30,
    speed: 0.045, span: 1.6,
  },

  perf: {
    maxDPR: 2, minDPR: 1, step: 0.5,
    targetFps: 58,        // hysteresis band around 60
  },
};