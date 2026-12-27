// Every page in the Plasmodia Research Lab. Add new ones here, then make their pictures: npm run lab-thumbs
// (The build stops if a folder in previews/ isn't listed, or a picture is missing.)
//
// id: also the picture's name, thumbs/<id>.webp.  group: 'edit' (changes the game) or 'compare' (designs to try).
// added: the day it was made, for sorting by newest.

export const GROUPS = {
  edit: { title: 'Edit the game', about: 'Change something, press the copy button, and paste the result into the chat with Claude.' },
  compare: { title: 'Compare designs', about: 'Variations to try and choose from. All are kept, the chosen ones marked.' },
};

export const PAGES = [
  { id: 'localization', group: 'edit', title: 'Localization', href: '../localization.html', added: '2026-12-26', about: "The game's text, English and French side by side, with notes, warnings and a length check." },
  { id: 'tuning', group: 'edit', title: 'Tuning', href: '../tuning.html', added: '2026-12-21', about: 'Every number and colour in the game, with sliders: costs, timers, weather, looks.' },
  { id: 'chip-rack', group: 'compare', title: 'Chip rack', href: '../previews/chip-rack/index.html', added: '2026-12-27', about: 'A turning rack of circuit boards for fitting chips, with specially shaped slots and six ways to change building.' },
  { id: 'welcome-rings', group: 'compare', title: 'Welcome screen', href: '../previews/welcome-rings/index.html', added: '2026-12-26', about: 'Find the real signal among the weak ones, then bring its two rings together until they snap into one.' },
  { id: 'boot-console', group: 'compare', title: 'Startup log', href: '../previews/boot-console/index.html', added: '2026-12-25', about: 'The console while the planet loads in, second by second, with clicks and beeps to mix.' },
  { id: 'resource-bar', group: 'compare', title: 'Resource bar', href: '../previews/resource-bar/index.html', added: '2026-12-25', about: 'Amounts, storage, and the next income counting down. The chosen look, and earlier styles below it.' },
  { id: 'build-bar', group: 'compare', title: 'Build bar', href: '../previews/build-bar/index.html', added: '2026-12-25', about: 'Six ways to show what you can build, are saving for, or need storage for.' },
  { id: 'sounds', group: 'compare', title: 'Sounds', href: '../previews/sounds/index.html', added: '2026-12-24', about: 'Every short sound, to hear, tune and swap, and to try in a small scene.' },
  { id: 'land-zoom', group: 'compare', title: 'Zoomed-out land', href: '../previews/land-zoom/index.html', added: '2026-12-24', about: 'Four ways to draw the land from far away, with a speed test for your device.' },
  { id: 'slime-zoom', group: 'compare', title: 'Zoomed-out slime', href: '../previews/slime-zoom/index.html', added: '2026-12-24', about: 'Seven ways to draw slime at different zooms.' },
  { id: 'tally', group: 'compare', title: 'Expedition tally', href: '../previews/tally/index.html', added: '2026-12-24', about: 'How the statistics count up after an expedition, and five earlier ideas.' },
];
