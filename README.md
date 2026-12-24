# Filament Heliostat

A complete, polished **2D grid-based strategy and territory-enclosure puzzle game** set inside an underground futuristic cryogenic research facility.

Control a glowing boundary wheel across cryogenic planimeter lattices to trace closed filaments, compute exact enclosed areas via exterior BFS flood-fill, activate frost-valve arrays, dodge brittle frost fractures, manipulate switches and dynamic barriers, survive timed EMP lockdowns, and stabilize the **Heliostat Core** across six handcrafted levels.

---

## Features

- **Exact Planimeter Territory Calculation:** Uses a true exterior BFS flood-fill across un-walled lattice edges (cross-verified against the Shoelace formula in automated tests).
- **6 Unique Playable Levels:** Progressively escalating grids (`6×6` → `12×12`) with distinct mechanics, obstacles, valve networks, switches, fracture hazards, and EMP timings.
- **Interactive Switches & Dynamic Barriers:** Glowing conduit tethers connect switches directly to the barriers they control.
- **Timed EMP Lockdown System:** Delta-time loop-driven countdown (pauses cleanly when the game pauses) with warning phase, expanding shockwave animation, and temporary locking of the most recently used switch.
- **Frost Fracture Hazards:** Cracked-ice junctions that penalize energy and reset your active filament trace.
- **Scoring & 3-Star Progression:** Fair point breakdown for territory completion, valve activation, energy efficiency, zero fracture hits, and zero restarts.
- **Procedural Web Audio Engine:** Ambient cryogenic drone and responsive SFX synthesized via Web Audio API with zero external audio dependencies and automatic user-gesture unlocking.
- **Persistent Progress (`LocalStorage`):** Saves unlocked levels, completed levels, best scores, highest star ratings, energy totals, and settings—with safe corruption recovery and confirmed progress reset.
- **Desktop & Mobile Responsive:** Full keyboard support plus on-screen D-pad, Switch/Anchor buttons, and direct tap/click on adjacent lattice nodes.

---

## Six Playable Levels

| Level | Name | Grid | Difficulty | Target Territory | Valves | Key Mechanics |
| :--- | :--- | :---: | :--- | :--- | :---: | :--- |
| 1 | **Frost Ignition** | 6×6 | Easy | 9 cells | 1 | Guided 5-step tutorial, basic boundary tracing |
| 2 | **Valve Network** | 7×7 | Easy–Med | 8 & 10 cells | 2 | Dual territories, switch `S1` & dynamic barrier `B1` |
| 3 | **Fractured Ice** | 8×8 | Medium | 12 cells (cross) | 3 | Brittle frost fractures, inner cryo-pillars |
| 4 | **Electromagnetic Lockdown** | 9×9 | Med–Hard | 16 cells | 4 | Timed EMP pulse, switch locking, 3 dynamic barriers |
| 5 | **The Planimeter Maze** | 10×10 | Hard | 20 & 12 cells | 5 | Dual targets, dense fractures, faster EMP cycle |
| 6 | **Heliostat Core** | 12×12 | Expert | 24 & 16 cells | 6 | All mechanics combined + final Core node `(6,6)` |

---

## Controls

### Keyboard
- **Arrow Keys / WASD:** Move the boundary wheel (stepping back onto the previous node undoes the last segment).
- **Space:** Interact with a switch when standing on it, or toggle **Anchor (Trace / Reposition)** mode.
- **E:** Toggle an adjacent or current switch.
- **R:** Restart the current level (works while playing, paused, or on game over).
- **ESC:** Pause or resume the simulation (freezes EMP timers).

### Touch / Mouse
- Tap any adjacent grid vertex to move the boundary wheel.
- Tap an adjacent or current switch diamond to toggle it.
- Enable **Show On-Screen Touch Controls** in **Settings** (or automatically on coarse-pointer mobile devices).

---

## Scoring System

| Achievement | Points |
| :--- | :---: |
| Complete each target territory | 500 |
| Activate each required valve | 100 |
| Energy efficiency bonus | Up to 300 |
| No fracture penalty | 150 |
| No restart bonus | 100 |

- **1 Star:** Complete the level.
- **2 Stars:** Complete efficiently (`≥ 18%` energy remaining or zero fracture hits).
- **3 Stars:** Complete with `≥ 32%` energy remaining and zero fracture hits.

---

## Project Structure

```text
filament-heliostat/
├── index.html          # Main application layout, HUD, modals, touch controls
├── style.css           # Futuristic cryogenic theme & responsive layout
├── README.md           # Documentation
├── src/
│   ├── main.js         # Entry point, settings, storage & event wiring
│   ├── game.js         # Core loop, state machine, level & input orchestration
│   ├── renderer.js     # Responsive DPR-aware HTML5 Canvas renderer & FX
│   ├── grid.js         # Reusable W×H cell / (W+1)×(H+1) vertex lattice engine
│   ├── player.js       # Rotating boundary wheel entity
│   ├── territory.js    # BoundaryTracer & exact BFS flood-fill TerritoryManager
│   ├── collision.js    # Movement, barrier & fracture collision validator
│   ├── obstacles.js    # ValveNetwork & FractureSystem
│   ├── switches.js     # Interactive switches & dynamic barriers
│   ├── emp.js          # Timed EMP pulse & switch lockdown manager
│   ├── levels.js       # Structured config for all 6 unique levels
│   ├── scoring.js      # Score calculation & star rating engine
│   ├── audio.js        # Procedural Web Audio API sound engine
│   ├── storage.js      # LocalStorage persistence with corruption fallback
│   └── ui.js           # Menu, level grid, modals & toast notifications
├── assets/
│   ├── images/
│   ├── sounds/
│   └── fonts/
└── tests/
    ├── grid.test.js
    ├── territory.test.js
    ├── collision.test.js
    ├── levels.test.js
    └── run-tests.html  # In-browser ES module test runner
```

---

## Running Locally

Because the game uses native ES modules (`type="module"`), serve the directory over HTTP:

```bash
# Python 3
python -m http.server 8080

# Or Node.js
npx serve .
```

Then open:
- Game: `http://localhost:8080/index.html`
- Automated Test Suite: `http://localhost:8080/tests/run-tests.html`

---

## Deployment

This is a zero-build static web app compatible with **GitHub Pages**, **Netlify**, **Vercel**, or **Cloudflare Pages**:
1. Push the repository to GitHub.
2. In GitHub → **Settings → Pages**, select branch `main` and folder `/ (root)`.
3. Visit the published GitHub Pages URL once deployed.

---

## License

Released as **Filament Heliostat v1.0.0**.
