# HOLLOW SIGNAL

An original rain-soaked cybernoir 2.5D action platformer built with **three.js**.

## Run

```bash
npm install
npm run dev
```

Open the printed URL. `?play` skips the title screen, `?autoplay` runs the attract-mode bot.

## Controls

| Action | Keyboard / Mouse | Gamepad |
|---|---|---|
| Move | A / D | Left stick / D-pad |
| Jump / double-jump / climb ledge | W / Space | A |
| Slide (while running; slide-kicks trip enemies) | S | LT / D-pad down |
| Dodge roll (i-frames) | Shift | B |
| Katana combo (4 hits, air plunge, cuts bullets) | J / LMB | X |
| Hand-to-hand combo (jab, cross, roundhouse) | K / RMB | Y |
| Pistol | L | RT / RB |
| Finisher on staggered / downed enemy | F | LB |

Timing a katana swing into an enemy blade parries it, and slashing into bullets deflects them back.

## Tech

* Custom HDR pipeline: MSAA half-float scene target, depth-aware bokeh DOF, bloom, ACES grade, lens dirt, chromatic aberration, refractive lens blood, letterboxing, radial blur.
* Rain-soaked streets: planar reflections with roughness mips and vertical streaking, puddle masks, analytic rain ripples, GPU rain lit by every street lamp, splashes, lamp-lit ground mist and light shafts.
* Procedural pose layer over Mixamo skeletons (rig-agnostic limb aiming), so attacks, finishers, slides, climbing and reactions are authored as data.
* Verlet ragdolls, decapitation via skinned clone bone-collapse, arterial blood fountains, blood pools that spread, gore chunks, shell casings, sparks, slash trails.
* Fully procedural WebAudio sound design and music.

## Credits

* Environment models and textures: [Poly Haven](https://polyhaven.com) (CC0).
* Character models and locomotion clips: three.js example assets (Xbot, Soldier; Mixamo).
* `npm run fetch-assets` re-downloads the CC0 assets.
