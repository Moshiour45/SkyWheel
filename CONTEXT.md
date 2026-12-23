# SkyWheel — Project Context

## Inspiration & Reference
- **Source Video**: https://youtu.be/8JgklFfu6uU?t=4762 (xQc livestream featuring the 3D physics-based *"Mouse on a Cheese Wheel"* sky platformer).
- **Core Concept**: A cute white mouse wearing a red scarf balancing atop a giant rolling Swiss cheese wheel while navigating narrow wooden bridges, ramps, and floating sky platforms surrounded by clouds.
- **Tone & Feel**: Playful, colorful, tactile physics-based balance platforming where steering too hard or landing poorly risks tipping/wiping out, paired with responsive camera aiming and charge-to-hop jumping.

## Goals & Constraints
- **Platform**: 100% browser-based (runs smoothly in modern desktop browsers).
- **Budget**: Free to build and host (outside the user's Google AI Pro subscription):
  - Open-source web stack (`Vite` + `TypeScript` + `Three.js` + `Rapier3D`).
  - Procedural 3D meshes, textures, and Web Audio sound effects (no paid asset packs or paid backend services required).
  - Static build output (`vite build`) deployable for free on GitHub Pages, Vercel, or Netlify.

## Current Tech Stack & Repo State
- **Build / Tooling**: Vite 6, TypeScript 5.7 (`strict` mode) — see `package.json`, `tsconfig.json`, `vite.config.ts`.
- **Rendering & Physics**: `three` (`^0.172.0`) and `@dimforge/rapier3d-compat` (`^0.14.0`).
- **UI Scaffolded (`index.html`)**:
  - **Title Overlay**: `Click to Roll` start screen with control guide (`Mouse` aim camera/direction, `W`/`S` roll forward/reverse, `A`/`D` steer without tipping, `Space` hold & release to hop, `T` physics tuning, `R` respawn, `M` mute).
  - **HUD**: Section indicator (`Start Plaza`), run timer, wipeout counter, mute/respawn/tune buttons, checkpoint/wipeout banner, radial cheese-wedge jump charge gauge, fading hints bar.
  - **Live Physics Tuning Panel**: Sidebar (`T`) with adjustable physics controls, `Reset Defaults`, and `Restart Run`.
  - **Victory Overlay**: `Gouda Job!` finish summary with `Roll Again`.
- **Pending Implementation**: `npm install`, `src/style.css`, `src/main.ts`, and game modules (physics, mouse + scarf + cheese wheel character, sky/clouds environment, wooden obstacle course & checkpoints, camera, audio, HUD/tuning bindings).
