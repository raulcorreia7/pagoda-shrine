# 五重塔 · Shrine Grounds

An interactive five-story pagoda (gojū-no-tō) shrine scene in the browser: procedural low-poly
models, a gust-driven wind field, dispersive pond waves, and PoE2-style radiance cascades
(Sannikov / GGX ground-light cascades) pooling lantern, window and doorway light onto the terrain.

## Run

No build step. Serve the folder and open it:

```sh
python3 -m http.server 8123
# http://localhost:8123
```

(or any static server; ES modules + import map, three.js from CDN)

## Interact

- **Drag** orbit, **scroll** zoom, view presets: Gate / Front / Sōrin / Pond
- **Hours**: Dawn / Dusk / Night — every value (sun, sky, fog, stars, fireflies, mist,
  exposure, lanterns, window glow, cascades) interpolates over ~2.5 s
- **Click**: lanterns (light/snuff), sanctuary doors, fūrin wind chime, hōju jewel,
  torii gate, tsukubai basin, pond (ripples + splash), dragon
- **Toggles**: cascades, bloom, petals, auto-orbit, sound, wind, dragon

## Architecture

`src/` ES modules: `config` (all tunables), `ctx` (shared handles), `materials` (canvas-generated
textures + registry), `world` (terrain, water, wind, particles, dragon, hour transitions),
`pagoda` (five stories, doors, fūrin, sorin), `cascades` (radiance cascade passes + ground
ingress), `entities` (interaction registry), `interact` (raycast + entity dispatch),
`audio` (WebAudio synthesis), `ui`, `main` (renderer, composer, adaptive DPR, tick).

Performance notes: static shadow map refreshed on a throttle, cascade field at 12 Hz,
sway at 30 Hz with precomputed heights, hover raycast throttled, instanced grass/bamboo/
pines/petals/splash, adaptive pixel ratio targeting 60 fps.

## Credit

Scene, code, and interactions woven with **Qwen4 35B A3B NVFP4**. The same credit
line appears in the UI (bottom-left; top-right on narrow screens).