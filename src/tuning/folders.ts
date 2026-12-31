// How the manual puts this game's long lists of settings in folders (devtools/folders.ts).

import type { FolderRules } from '../devtools/folders';

const all = (list: string, ids: string) => ids.split(' ').map((id) => `${list}.${id}`);

export const FOLDERS: FolderRules = {
  groups: [
    { title: 'The station', paths: all('buildings', 'command salvager lab climate') },
    { title: 'Generators', paths: all('buildings', 'solar mine water bio geo') },
    { title: 'Storage', paths: all('buildings', 'battery depot tank silo') },
    { title: 'Restoring the planet', paths: all('buildings', 'scrubber soilRemediator lakeRestorer siphon') },
    { title: 'Storage', paths: all('techs', 'storage1 storage2 storage3 storage4') },
    { title: 'Drones', paths: all('techs', 'droneRange1 droneRange2 droneRange3 droneSpeed1 droneSpeed2 droneCarry1 droneCarry2') },
    { title: 'Power, heat and cold', paths: all('techs', 'geothermal climate polar1 polar2') },
    { title: 'Restoring the planet', paths: all('techs', 'airChemistry soilEcology waterTreatment planetaryClimate circulation') },
  ],
  parts: [
    { title: 'Price and time', match: /^(cost|upgradeCost|costGrowth|upgradeGrowth|buildTime|researchCost|researchTime)\b/ },
    { title: 'What it makes and uses', match: /^(produces|upkeep|stores|storesPerTier|shot|terrain|rainBonus|recoveryBonus)\b/ },
  ],
  rest: 'How it works',
  looks: /^(siphonBeam|orbiterCircle|climateCircle|slime\.(look|far|spill|threads|twigs|surge)|drones\.sparks|thermal\.(anchors|opacity)|terrain\.(colors|waterLook|pollutedWater|far))\b|\.(light|look|progressColor|hintAlpha|okColor|badColor|shadowHeight)(\.|$)|^salvage\.far\./,
};
