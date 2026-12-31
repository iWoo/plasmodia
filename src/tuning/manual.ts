// This game's manual (manual.html: on the dev server, and published with the game). Its text is in manualTabs.ts; the page itself is devtools/manualPage.ts.

import { manualPage } from '../devtools/manualPage';
import { TABS } from './manualTabs';
import { TUNING } from './options';

manualPage({
  tuning: TUNING,
  above: [TUNING.home!, { name: 'Tuning', href: './tuning.html' }],
  intro: 'How the game works, one tab for each group of mechanics. The numbers in the text are the game’s own, read from its settings. Edits made here and on the Tuning page are the same: change either, then press "Copy for Claude" and paste into the chat.',
  tabs: TABS,
});
