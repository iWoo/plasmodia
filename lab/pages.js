// Every page in the Plasmodia Research Lab. Add new ones here, then make their pictures: npm run lab-thumbs
// (The build stops if a folder in previews/ isn't listed, or a picture is missing.)
//
// id: also the picture's name, thumbs/<id>.webp.  group: 'edit' (changes the game), 'compare' (designs to try) or 'story' (to look at).
// added: the day it was made, for sorting by newest.

export const GROUPS = {
  story: { title: 'See how it was made', tag: 'Look and share', about: 'The game through its versions, in pictures.' },
  edit: { title: 'Edit the game', tag: 'Copies changes for Claude', about: 'Change something, press the copy button, and paste the result into the chat with Claude.' },
  compare: { title: 'Compare designs', tag: 'Try and compare', about: 'Variations to try and choose from. All are kept, the chosen ones marked.' },
};

export const PAGES = [
  { id: 'how-it-was-made', group: 'story', title: 'How it was made', href: '../previews/how-it-was-made/index.html', added: '2026-12-28', about: 'Thirteen parts of the game, step by step: what each version looked like and what was wrong with it. Save them as pictures or GIFs.' },
  { id: 'localization', group: 'edit', title: 'Localization', href: '../localization.html', added: '2026-12-26', about: "The game's text, English and French side by side, with notes, warnings and a length check." },
  { id: 'tuning', group: 'edit', title: 'Tuning', href: '../tuning.html', added: '2026-12-21', about: 'Every number and colour in the game, with sliders: costs, timers, weather, looks.' },
  { id: 'manual', group: 'edit', title: 'Tuning / Manual', href: '../manual.html', added: '2026-12-31', about: 'How the game works, a tab for each group of mechanics: weather, buildings, salvage, slime, recovery, research, the orbiter and the planet, with the settings behind each. Spoilers stay covered.' },
  { id: 'topographic', group: 'compare', title: 'Topographic view', href: '../previews/topographic/index.html', added: '2026-12-31', about: 'A map of the heights with contour lines, to see through the haze, and marks for what a building would earn where you point.' },
  { id: 'clouds', group: 'compare', title: 'Clouds', href: '../previews/clouds/index.html', added: '2027-01-01', about: 'A cloud layer that grows as the planet recovers: five patterns from orbit, a clear view of the station close up, lightning, and holes burned by the Thermal Siphons.' },
  { id: 'frozen-lakes', group: 'compare', title: 'Frozen lakes', href: '../previews/frozen-lakes/index.html', added: '2027-01-01', about: 'Five looks for the ice on a lake, so it can be told from ice on land: clear, with snowy shores, broken plates, wind-blown snow and pancakes. The one chosen is in the game.' },
  { id: 'archive', group: 'compare', title: 'Archive', href: '../previews/archive/index.html', added: '2026-12-31', about: 'A room aboard the orbiter to look back: graphs of the recovery and resources, and expeditions side by side. Paste your own history to see it.' },
  { id: 'siphon-beams', group: 'compare', title: 'Siphon beams', href: '../previews/siphon-beams/index.html', added: '2026-12-31', about: "Three ways to point the Thermal Siphons' beams, from close up to far orbit, with one zoom to compare them." },
  { id: 'thermal-siphon', group: 'compare', title: 'Thermal Siphon', href: '../previews/thermal-siphon/index.html', added: '2026-12-30', about: 'Four pictures for the building that beams heat into space: a tall cone on three legs, seen from above.' },
  { id: 'status-card', group: 'compare', title: 'Status card', href: '../previews/status-card/index.html', added: '2026-12-30', about: 'A picture to share with friends: the whole station, the planet, or both, with its totals and your name.' },
  { id: 'typography', group: 'compare', title: 'Typography', href: '../previews/typography/index.html', added: '2026-12-30', about: "34 typefaces on copies of the game's screens, in English and French: one for titles, interface, consoles and numbers, with size, weight and spacing." },
  { id: 'command-center', group: 'compare', title: 'Command Center window', href: '../previews/command-center/index.html', added: '2026-12-29', about: "The Command Center's own window: a console that keeps every message, squares to filter them, an old-TV look, and the order of its parts. The one chosen is in the game." },
  { id: 'upgrade-cards', group: 'compare', title: 'Upgrade cards', href: '../previews/upgrade-cards/index.html', added: '2026-12-29', about: "The Research Laboratory's cards for chips and technologies, in every state: cost, dimming, requirements, sizes and colours." },
  { id: 'pace', group: 'compare', title: 'Pace', href: '../previews/pace/index.html', added: '2026-12-29', about: 'How long a planet takes to restore: set a goal in spins and how hard each part is, and see a curve for each.' },
  { id: 'plant-colours', group: 'compare', title: 'Plant colours', href: '../previews/plant-colours/index.html', added: '2026-12-29', about: 'Plant life returning to a planet under a yellow, a blue-white and a red star: five plant communities, their colours and how they spread.' },
  { id: 'planet-sky', group: 'compare', title: 'Planet and nebula', href: '../previews/planet-sky/index.html', added: '2026-12-28', about: 'The polluted and the restored planet side by side, against the nebula in eight sets of colours, or your own.' },
  { id: 'planet-colours', group: 'compare', title: 'Haze and water', href: '../previews/planet-colours/index.html', added: '2026-12-28', about: 'A polluted planet from orbit and close up, clearing as you watch: colours for the haze and the water.' },
  { id: 'zoom-control', group: 'compare', title: 'Zoom control', href: '../previews/zoom-control/index.html', added: '2026-12-28', about: 'Six ways to show the zoom level and change it. The tether, from the orbiter down to the Command Center, is in the game.' },
  { id: 'orbiter-rooms', group: 'compare', title: 'Rooms of the orbiter', href: '../previews/orbiter-rooms/index.html', added: '2026-12-27', about: 'Six ways to move between Telemetry and the Cortex, how to choose a room, and the trip up from the Command Center.', },
  { id: 'chip-rack', group: 'compare', title: 'Cortex', href: '../previews/chip-rack/index.html', added: '2026-12-27', about: 'Where the orbiter keeps its chips: a turning column of circuit boards, with chip designs and sounds to choose from.' },
  { id: 'welcome-rings', group: 'compare', title: 'Welcome screen', href: '../previews/welcome-rings/index.html', added: '2026-12-26', about: 'What its words say, how the signals glow, and how the stars arrive behind them. Then find the real signal and join its rings.' },
  { id: 'boot-console', group: 'compare', title: 'Startup log', href: '../previews/boot-console/index.html', added: '2026-12-25', about: 'The console while the planet loads in, second by second, with clicks and beeps to mix.' },
  { id: 'resource-bar', group: 'compare', title: 'Resource bar', href: '../previews/resource-bar/index.html', added: '2026-12-25', about: 'Amounts, storage, and the next income counting down. The chosen look, and earlier styles below it.' },
  { id: 'build-bar', group: 'compare', title: 'Build bar', href: '../previews/build-bar/index.html', added: '2026-12-25', about: 'Six ways to show what you can build, are saving for, or need storage for.' },
  { id: 'sounds', group: 'compare', title: 'Sounds', href: '../previews/sounds/index.html', added: '2026-12-24', about: 'Every short sound, to hear, tune and swap, and to try in a small scene.' },
  { id: 'land-zoom', group: 'compare', title: 'Zoomed-out land', href: '../previews/land-zoom/index.html', added: '2026-12-24', about: 'Four ways to draw the land from far away, with a speed test for your device.' },
  { id: 'slime-zoom', group: 'compare', title: 'Zoomed-out slime', href: '../previews/slime-zoom/index.html', added: '2026-12-24', about: 'Seven ways to draw slime at different zooms.' },
  { id: 'tally', group: 'compare', title: 'Expedition tally', href: '../previews/tally/index.html', added: '2026-12-24', about: 'How the statistics count up after an expedition, and five earlier ideas.' },
];
