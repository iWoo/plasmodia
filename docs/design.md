# Game design notes

The plan for the game: what is built, and what is decided but not built yet. Tuning numbers live in `src/game/config.ts`, not here.

## The game
A sci-fi idle/incremental colony builder: colonize and terraform an alien planet on a 255×255 tile grid.
- Many resources and layers of progression feed a deep tech tree of choices.
- Tech starts out grounded in human technology and ends in exotic alien technology.
- Short tower-defense interludes.
- No progress while the game is closed, until upgrades unlock offline progress.

## Built
- **Resources:** Energy, Metal, Water, Food.
- **Command Module:** the colony starts with one in the middle of the map. It makes 0.25/s of every resource. It can't be built or upgraded.
- **Producers:** Solar Panel (energy), Mine (metal), Water Generator (water), Bio-Generator (food).
  - Each new one of a kind costs more than the last.
  - Each can be upgraded through tiers. Every tier makes more, but upgrade prices grow faster than output.
- **Camera:** the mouse wheel zooms around the pointer. Drag or WASD moves the map.
- **Slime mould (hazard):**
  - Vents appear at random, never near the start, and more appear over time. Each vent's patch spreads very slowly, one tile at a time.
  - Nothing can be built on slime.
  - A building touching slime loses hit points.
  - At 0 HP it is **overgrown**: covered and switched off.
  - After 5 minutes it starts being **consumed**: a second countdown, after which it is **destroyed** and its tile stays slime.
  - The Command Module can be damaged too (500 HP).
  - **There is no way to remove slime or restore a building yet.**

## Decided, not built yet
### Research Laboratory and computer chips (next)
- **The lab:** a Research Laboratory building opens a window for fitting chips into *building types* (all Mines, all Solar Panels...).
- **Chip effects:** a chip changes one thing for its type, such as resource yield, the cost of buildings of that type, or durability (hit points).
- **Slots:** every building type starts with **1 chip slot**. More slots unlock through player achievements.
- **Getting chips:** both ways.
  - Basic chips are **researched in the lab** (resources, and probably time).
  - Rarer, stronger chips are **found as random rewards**, e.g. from tower-defense waves or other events.

### Later
- **Saving and loading,** then the tech-tree upgrade that unlocks offline progress.
- **Tower-defense interludes.**
- **Deeper tech tree:** more resources, buildings and tech layers, from human to alien tech.

## Open questions
- **Slime removal:** what system removes slime and brings overgrown or consumed buildings back? Tech, a building, tower defense?
- **Achievements:** which ones unlock extra chip slots?
- **Chip details:** how long does researching a chip take? How random are found chips' strengths?
