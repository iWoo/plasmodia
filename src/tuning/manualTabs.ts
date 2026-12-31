// The manual's tabs, one for each group of mechanics; each has its own file in manual/. Numbers come from CONFIG wherever there is
// one, so the text stays true when they're tuned; when a RULE changes, change its text there too.
// It's online: nothing private or secret, and ||spoilers|| covered (spoilers.ts).
// Settings that only change how things look aren't here: they're on the tuning page and in the Look window.

import { topicOf, type ManualTab } from '../devtools/manualPage';
import { ECONOMY } from './manual/economy';
import { ORBITER } from './manual/orbiter';
import { PLANET } from './manual/planet';
import { RECOVERY } from './manual/recovery';
import { RESEARCH } from './manual/research';
import { SALVAGE } from './manual/salvage';
import { SLIME } from './manual/slime';
import { WEATHER } from './manual/weather';

export const TABS: ManualTab[] = [WEATHER, ECONOMY, SALVAGE, SLIME, RECOVERY, RESEARCH, ORBITER, PLANET];

/** Where the manual describes a setting, for the tuning page's links. */
export function manualLink(path: string) {
  const at = topicOf(TABS, path);
  return at && { name: `Manual: ${at.tab.title}`, href: `./manual.html#${at.tab.id}/${at.topic.id}` };
}
