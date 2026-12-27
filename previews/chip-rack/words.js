// The page's example words, in both languages: only for this preview (the game's own are in its language files).
export const WORDS = {
  en: {
    solar: 'Solar Panel', mine: 'Mine', water: 'Water Generator', bio: 'Bioreactor', salvager: 'Salvager', geo: 'Geothermal Generator',
    cluster: ['Cluster Chip', '+32% output (with 4 neighbours)'], learning: ['Learning Chip', '+40% output (fully learned)'],
    armoured: ['Armoured Chip', '+100% hit points, -20% output'], efficient: ['Efficient Chip', '-30% upkeep, -10% output'],
    insulated: ['Insulated Chip', 'Full speed in the cold, -10% upkeep'], heatshield: ['Heat Shield Chip', 'No damage from heat, -10% upkeep'],
    core: ['Fusion Core', '+100% output, +50% upkeep'], lens: ['Field Lens', '+30% range, +20% output'],
    crystal: ['Overclock Crystal', '+60% output, -25% hit points'], twin: ['Twin Processor', '-40% upkeep, +50% storage'],
    output: 'Output', upkeep: 'Upkeep', hp: 'Hit points', storage: 'Storage', range: 'Range', cold: 'Cold-proof', heat: 'Heat-proof',
    total: 'All chips together', none: 'No chips fitted', yes: 'yes', na: 'N/A',
    empty: 'Empty slot', locked: 'Locked slot', special: 'Special slot', takes: 'Takes only', notOpen: 'Not available yet.', later: 'Opens later.',
    wrong: "doesn't fit a slot of this shape", hint: 'Pick a chip, then a slot it fits.', picked: 'Tap a glowing slot to fit it.', counted: 'A second one of the same kind adds nothing here.',
  },
  fr: {
    solar: 'Panneau solaire', mine: 'Mine', water: "Condenseur d'eau", bio: 'Bioréacteur', salvager: 'Récupérateur', geo: 'Centrale géothermique',
    cluster: ['Puce de réseau', '+32\u00a0% de production (avec 4 voisins)'], learning: ["Puce d'apprentissage", '+40\u00a0% de production (tout appris)'],
    armoured: ['Puce blindée', '+100\u00a0% de points de vie, -20\u00a0% de production'], efficient: ['Puce économe', "-30\u00a0% d'entretien, -10\u00a0% de production"],
    insulated: ['Puce isolante', "Pleine vitesse dans le froid, -10\u00a0% d'entretien"], heatshield: ['Puce pare-chaleur', "Aucun dégât de chaleur, -10\u00a0% d'entretien"],
    core: ['Cœur de fusion', "+100\u00a0% de production, +50\u00a0% d'entretien"], lens: ['Lentille de champ', '+30\u00a0% de portée, +20\u00a0% de production'],
    crystal: ['Cristal de surcadence', '+60\u00a0% de production, -25\u00a0% de points de vie'], twin: ['Processeur double', "-40\u00a0% d'entretien, +50\u00a0% de stockage"],
    output: 'Production', upkeep: 'Entretien', hp: 'Points de vie', storage: 'Stockage', range: 'Portée', cold: 'Antifroid', heat: 'Pare-chaleur',
    total: 'Total des puces', none: 'Aucune puce installée', yes: 'oui', na: 'n.d.',
    empty: 'Emplacement vide', locked: 'Emplacement verrouillé', special: 'Emplacement spécial', takes: 'Accepte seulement', notOpen: 'Pas encore disponible.', later: "S'ouvre plus tard.",
    wrong: "n'entre pas dans un emplacement de cette forme", hint: "Choisir une puce, puis un emplacement à sa forme.", picked: "Toucher un emplacement éclairé pour l'installer.", counted: "Une deuxième de la même sorte n'ajoute rien ici.",
  },
};
