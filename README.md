# 🧀 SkyWheel

**SkyWheel** is a 3D browser-based endless physics platformer where a scarf-wearing mouse carves, balances, hops, and pulls off mid-air stunts atop a giant rolling Swiss cheese wheel high above the clouds.

Built with **Three.js**, **Rapier3D**, **TypeScript**, **Vite**, and **Tailwind CSS v4** — with **100% procedural 3D meshes, canvas textures, sky shaders, and Web Audio sound/music** (zero external media downloads required).

---

## ✨ Features

### 🎯 Natural Rolling-Wheel Carving Physics
- **True Balance & Centrifugal Carving**: Speed-sensitive yaw-rate steering with automatic bank-into-turn lean, momentum-preserving lateral carving, speed-scaled gyroscopic roll damping, and crowned tread collision geometry.
- **Wheel-Fall Recovery vs. Sky-Fall Game Over**: Tipping off the cheese wheel triggers a comical tumble-and-remount recovery (`-150 pts`, streak reset) while keeping your run alive. Only falling from the sky ends the run.
- **Live Physics Tuning Drawer (`T`)**: Real-time sliders for torque, steer rate, lean intensity, carve grip, gyro stability, jump charge, gravity, and camera assist.

### 🌤️ Endless Tiered Skyway & Escalating Obstacles
- **Easy Onboarding → Endless Mastery**: Starts wide and gap-free on **Start Plaza** (`10m`) and **Breeze Boardwalk** (`7.5m → 6.5m`), then smoothly escalates through **Sunny Sky Steps**, **Cloud Bridges**, **Skyway Gauntlet**, and **Nimbus Mastery**.
- **Rich Procedural Obstacles**: Escalating multi-height sky ramps, sweeping curved banked wooden tracks with rolling barrels, spinning log bridges, butter boost slicks, trampoline cracker launch pads, moving cloud-ferry platforms, swinging bell/ladle pendulums, hinged seesaws, and knockable bowling alleys.
- **500m Signature Landmark Set-Pieces**: Deterministically cycles **Sky Circus Ring Run** (`500m`, 5 glowing hoops + fireworks), **Mega Butter Highway** (`1000m`), and **Giant Kitchen Counter** (`1500m`).
- **Dynamic Sky Biomes & Weather**: Transitions seamlessly from **Sunlit Morning** (`0m`) → **Golden Sunset** (`250m`) → **Cotton-Candy Twilight** (`600m`) → **Starry Aurora** (`1000m+`), accompanied by telegraphed crosswind gusts (with wind ribbons & scarf physics) and **Golden Cheese Rain** bonus frenzies.

### 🤸 Stunts, Clutch Power-Ups & Progression
- **Mid-Air Tricks**: Pull off **360° Cheese Spins** and **Backflips** mid-air (chainable off Cracker Bounce Pads) for style points — stick the landing cleanly or risk a wobbly landing!
- **Rare Clutch Power-Ups**:
  - ☂️ **Cocktail Umbrella**: 1-use auto-rescue that pops open when you fall from the sky and floats you safely back onto the course.
  - 🧲 **Cheese Magnet (8s)**: Pulls nearby golden cheese wedges straight into your wheel.
  - 🧀 **Mega Gouda (7s)**: Oversized, ultra-stable golden wheel with boosted top speed.
- **Missions & Mouse Ranks**: 3 always-active bite-sized missions grant XP across **10 Mouse Ranks** (*Apprentice Nibbler → Grand Fromage*), adding up to **`+45%`** permanent base score multiplier.
- **Mouse Wardrobe**: Unlock 5 procedural cheese skins (*Classic Swiss, Sharp Cheddar, Sky Bleu, Crimson Gouda, Birthday Wheel*), 4 3D hats (*Bare Ears, Sky Goggles, Chef Toque, Cheese Crown*), and 5 scarf styles.

### 🏆 Competitive & Audio Polish
- **Classic Skyway & Daily Skyway**: Play randomized endless runs or compete on a deterministic daily course seeded by UTC date (`YYYY-MM-DD`).
- **Personal Best Ghost & Shareable Run Cards**: Race a translucent golden silhouette of your own best run and copy a one-click score summary on Game Over.
- **Daily & All-Time Leaderboard**: Top 20 local/rival boards with editable player tag and optional remote backend sync via `VITE_LEADERBOARD_URL`.
- **Adaptive Procedural Web Audio**: Dynamic 124 BPM soundtrack that layers bass, marimba melody, and sparkle arpeggios as your streak climbs (`1.0x → 3.0x`), plus procedural SFX for rolling, hops, squeaks, strikes, tricks, and weather.
- **Desktop & Mobile Ready**: Full mouse/keyboard support on PC (with touchscreen-laptop guard so touch controls stay hidden on desktop browsers) and dedicated virtual joystick + morphing `HOP → TRICK` button on phones/tablets.

---

## 🎮 Controls

### Desktop (Keyboard & Mouse)
| Input | Action |
| :--- | :--- |
| `Mouse` | Aim camera & look around (click canvas for pointer lock, or click-drag) |
| `Scroll Wheel` | Zoom camera in / out |
| `W` / `S` or `↑` / `↓` | Roll forward / brake & reverse |
| `A` / `D` or `←` / `→` | Carve & steer |
| `Space` (hold & release) | Charge & hop |
| `Q` / `E` (or `Space` mid-air) | Mid-air 360° Cheese Spin / Backflip |
| `T` | Toggle Live Physics Tuning drawer |
| `R` | Restart run |
| `M` | Toggle audio mute |

### Mobile / Tablet (Touch)
| Input | Action |
| :--- | :--- |
| **Left Thumb Stick** | Roll, reverse, and carve |
| **Right `HOP` Button** | Hold & release to jump (morphs into **`TRICK`** while airborne) |
| **Drag Screen** | Orbit camera |
| **Pinch** | Zoom camera |

---

## ⭐ Scoring & Rules

| Action / Event | Base Points |
| :--- | :--- |
| Forward progress | `+10 pts / meter` |
| Step / platform / ramp cleared | `+50 pts` (`+85 pts` after a sky gap) |
| Segment milestone gate | `+150 pts` |
| Golden cheese wedge | `+100 pts` |
| Bowling pin knocked down | `+40 pts` |
| **Bowling Strike** (all 6 pins) | `+300 pts` |
| **Mid-Air Trick** (clean landing) | `+150 pts` (`+350 pts` double trick) |
| **Circus Hoop** cleared | `+100 pts` |
| **Close Call** (edge ride or `>38°` tilt save) | `+75 pts` |
| **Rolling Barrel Dodge** | `+60 pts` |
| **Cracker Bounce / Butter Boost** | `+40 pts` / `+25 pts` |
| **Tumble off cheese wheel** | `-150 pts` (floored at `0`, resets streak, run continues) |
| **Fall from sky** | **Game Over** (unless saved by a 1-use Cocktail Umbrella) |

- **Clean-Roll Streak**: Consecutive cleared steps, wedges, and milestones build a multiplier from **`1.0x`** up to **`3.0x` (Fever Mode)**.
- **Mouse Rank Bonus**: Permanent `+5%` base score boost per Mouse Rank (up to `+45%` at Rank 10).

---

## 🛠️ Tech Stack

- **Runtime & Build**: [Vite 6](https://vite.dev/) + [TypeScript 5.7](https://www.typescriptlang.org/) (`strict` mode)
- **3D Rendering**: [Three.js](https://threejs.org/) (`^0.172.0`) with custom GLSL sky/aurora shaders and procedural Canvas PBR textures
- **Physics Engine**: [Rapier3D](https://rapier.rs/) (`@dimforge/rapier3d-compat ^0.14.0`, fixed 60Hz/120Hz substepping)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/) (`@tailwindcss/vite`)
- **Audio**: Native Web Audio API procedural synthesis (zero audio asset files)

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** `18+` (recommended `20+` or `22+`)
- **npm** `9+`

### Local Development
```bash
# 1. Clone the repository
git clone https://github.com/Moshiour45/SkyWheel.git
cd SkyWheel

# 2. Install dependencies
npm install

# 3. Start the Vite dev server
npm run dev
```

Open the local URL printed by Vite (default: `http://localhost:5173`).

### Production Build & Preview
```bash
# Type-check and build static bundle into dist/
npm run build

# Preview the production build locally
npm run preview
```

### Optional: Remote Global Leaderboard Endpoint
By default, SkyWheel runs 100% client-side using `localStorage` plus curated rival scores. To connect a remote leaderboard backend, set:

```bash
VITE_LEADERBOARD_URL=https://your-leaderboard-endpoint.example.com/scores
```

`src/leaderboard.ts` automatically fetches (`GET ?scope=daily|allTime&date=YYYY-MM-DD`) and posts (`POST` JSON `{ tag, score, distanceMeters, mode, dateKey }`) when configured, and gracefully falls back to local storage if offline.

---

## 📁 Project Structure

```text
SkyWheel/
├── index.html            # Responsive Title, HUD, Game Over, Wardrobe, Leaderboard & Tuning markup
├── package.json          # Scripts & dependencies (Three.js, Rapier3D, Vite, Tailwind v4)
├── tsconfig.json         # Strict TypeScript compiler configuration
├── vite.config.ts        # Vite + Tailwind plugin config
└── src/
    ├── main.ts           # Main fixed-timestep game loop, scoring engine, weather director & state machine
    ├── types.ts          # Shared TypeScript contracts, physics config & tuning slider specs
    ├── physics.ts        # Rapier3D wheel controller (carving, balance PD, stunts, umbrella rescue, wind)
    ├── course.ts         # Streaming endless course manager, chunk lifecycle, event & safe-recovery tracking
    ├── courseChunks.ts   # Procedural chunk builders (escalating ramps, banked tracks, 500m landmarks, props)
    ├── character.ts      # Articulated mouse + cheese wheel rig, scarf physics, stunt/umbrella FX & PB Ghost
    ├── environment.ts    # Sky/aurora GLSL shader, biome transitions, infinite cloud sea & pooled particles
    ├── camera.ts         # Turn-tracking third-person chase camera with pointer lock, touch orbit & FX punches
    ├── textures.ts       # Procedural Canvas PBR textures & unlockable cheese wheel skins
    ├── audio.ts          # Web Audio API SFX synthesizer & 3-layer adaptive procedural music engine
    ├── progression.ts    # Profile persistence, cosmetics catalog, missions, Mouse Ranks, Daily Seed & Ghost I/O
    ├── leaderboard.ts    # Daily & All-Time Top 20 leaderboard with local persistence & optional remote sync
    ├── ui.ts             # DOM bindings for HUD, popups, banners, Wardrobe, Leaderboard & Tuning drawer
    ├── mobile.ts         # Mobile/tablet virtual joystick, morphing HOP/TRICK button & desktop-guard detection
    └── style.css         # Tailwind v4 theme, keyframes, jump gauge & sleek custom scrollbars
```

---

## ☁️ Deployment

SkyWheel builds to a pure static site (`dist/`), so it can be deployed for free on **Vercel**, **Netlify**, **Cloudflare Pages**, or **GitHub Pages**:
- **Build Command**: `npm run build`
- **Output Directory**: `dist`

---

## 📄 Inspiration

Inspired by the viral *"Mouse on a Cheese Wheel"* 3D sky-platformer concept — reimagined as an open-source, zero-cost, cross-device endless browser arcade game.
