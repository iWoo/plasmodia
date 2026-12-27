// Puts the edits from the localization page ("Copy changes for Claude") in the language files.
//   node tools/apply-texts.mjs <file with the pasted text> [language folder]
// Checks first that every old text still matches: if one doesn't, nothing is changed.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , pasted, folder = 'src/lang'] = process.argv;
const read = (file) => JSON.parse(readFileSync(join(folder, file), 'utf8'));
const changes = JSON.parse(/\[\s*\{[\s\S]*\}\s*\]/.exec(readFileSync(pasted, 'utf8'))?.[0] ?? '[]');
const [english, french, madeFrom] = [read('en.json'), read('fr.json'), read('made-from/fr.json')];

const problems = changes.length ? [] : ['There are no changes in it.'];
for (const { language, name, from, to, english: madeOf } of changes) {
  const text = english[name];
  if (!text) problems.push(`${name}: there is no such text`);
  else if (language === 'en') {
    if (text.defaultMessage !== from) problems.push(`${name}: the English is now "${text.defaultMessage}", not "${from}"`);
    else if (!to) problems.push(`${name}: the English can't be empty`);
    text.defaultMessage = to;
  } else if (language === 'fr') {
    if ((french[name] ?? '') !== from) problems.push(`${name}: the French is now "${french[name] ?? ''}", not "${from}"`);
    // (Written for older English? It goes in, marked to be checked again.)
    if (to) [french[name], madeFrom[name]] = [to, madeOf];
    else [french, madeFrom].forEach((texts) => delete texts[name]);
    if (to && !madeOf) problems.push(`${name}: the English it was written for is missing`);
  } else problems.push(`${name}: unknown language ${language}`);
}
if (problems.length) {
  console.error(`Nothing was changed:\n${problems.join('\n')}`);
  process.exit(1);
}

// (Every file in the English one's order.)
const inOrder = (texts) => Object.fromEntries(Object.keys(english).filter((name) => name in texts).map((name) => [name, texts[name]]));
for (const [file, texts] of [['en.json', english], ['fr.json', inOrder(french)], ['made-from/fr.json', inOrder(madeFrom)]]) writeFileSync(join(folder, file), `${JSON.stringify(texts, null, 2)}\n`);
console.log(`${changes.length} changes made.`);
execFileSync(process.execPath, ['tools/check-lang.mjs', folder], { stdio: 'inherit' });
