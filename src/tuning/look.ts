// The Look window's tabs for this game (the tab on the right edge, or on phones Options → Look settings; the window itself is
// devtools/LookPanel.tsx), and the parts of CONFIG each shows. Describe new settings in descriptions.ts.

import { lookSettings } from '../devtools/look';
import { CONFIG } from '../game/config';
import configSource from '../game/config.ts?raw';
import { SECTIONS, describe } from './descriptions';
import { HINTS } from './hints';
import { PREVIEW_ONLY } from './previewOnly';

export const LOOK = lookSettings({
  config: CONFIG,
  source: configSource,
  file: 'src/game/config.ts',
  build: __BUILD__,
  hints: HINTS,
  sections: SECTIONS,
  describe,
  previewOnly: PREVIEW_ONLY,
  tabs: [
    {
      title: 'Nebula',
      note: 'Seen on the globe (zoom all the way out). Shape changes take a few seconds to show: the nebula is made again in the background.',
      parts: ['sky.nebula'],
    },
    {
      title: 'Console',
      note: 'The Command Center\'s console: click the Command Center to see it. Its old-TV look (CRT) shows while the switch is on.',
      parts: ['console'],
    },
    {
      title: 'Sun & lens',
      note: 'Seen on the globe: the sun, its glow and flares, and the lens flare and frost when the sun is near the planet\'s edge.',
      parts: ['sun'],
    },
    {
      title: 'Slime',
      note: 'The slime\'s branching tubes, the fine threads near its growing edge, and the surges of fluid along the tubes (zoom in close to see threads and surges). Branch and thread changes redraw the slime\'s tubes. "Far" is how it looks zoomed out.',
      parts: ['slime.far', 'slime.twigs', 'slime.threads', 'slime.surge'],
    },
    {
      title: 'Land',
      note: 'How the land and the wrecks on it look at the 4px and 8px zooms: one flat colour for each tile, and wrecks made of flat blocks. It repaints at once.',
      parts: ['terrain.far', 'salvage.far'],
    },
    {
      title: 'Water',
      note: 'The colour of all the lakes and rivers, at every zoom and on the globe. Close up, it repaints a piece at a time.',
      parts: ['terrain.waterLook', 'terrain.pollutedWater'],
    },
    {
      title: 'Haze',
      note: 'The haze of polluted air: a layer round the planet from orbit, and a tint over the land close up. It thins out as the Atmosphere recovers.',
      parts: ['haze'],
    },
    {
      title: 'Sky events (spoiler)',
      note: 'Seen on the globe (drag down to see a pole). Set "Hold" to 1 to keep it on while you tune, and back to 0 before you copy your changes.',
      parts: ['aurora'],
    },
    {
      title: 'Ice',
      note: 'Ice and snow on the map. "Shift" warms (more) or cools (less) the whole planet: watch the ice melt back or grow, a step every few seconds (press F for 20x time). Colours repaint at once.',
      parts: ['ice'],
    },
    {
      title: 'Thermal',
      note: 'Thermal View: click the temperature readout (under the resources) to see it. Each anchor pins a colour (1 = the coldest in the list) to a temperature; the colours in between spread out evenly. It repaints within a second.',
      parts: ['thermal'],
    },
    {
      title: 'Interface',
      note: 'The resources\' bars along the top, the clock, the statistics round the planet in far orbit, the globe\'s idle fade, the build bar along the bottom (zoom in from the globe to see it) and the tooltips. Sizes are pixels at 100% interface size.',
      parts: ['ui'],
    },
  ],
});
