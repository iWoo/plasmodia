// Checks the language files (src/lang/), as part of npm run build. Stops when:
// - a text can't be read (a missing bracket), or an English one has no note for the translator;
// - a translation has lost an inserted value such as {count}, or has a name the English doesn't;
// - the English a translation was made from isn't kept (made-from/), so nobody could tell when it's out of date.
// Texts not translated yet are only counted: until then, the English shows.
// (Names the code asks for are checked by TypeScript: src/lang/text.ts.)

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const folder = process.argv[2] ?? 'src/lang';
const problems = [];
const read = (file) => {
  try {
    return JSON.parse(readFileSync(join(folder, file), 'utf8'));
  } catch (e) {
    console.error(`Language files: ${file} can't be read: ${e.message}`);
    process.exit(1);
  }
};
const formatjs = (...args) => {
  try {
    execFileSync(process.execPath, ['node_modules/@formatjs/cli/bin/formatjs', ...args], { stdio: 'pipe' });
  } catch (e) {
    problems.push(`${e.stdout ?? ''}${e.stderr ?? ''}`.trim() || e.message);
  }
};

const source = read('en.json');
for (const [name, text] of Object.entries(source)) {
  if (!text.defaultMessage) problems.push(`en.json: ${name} has no defaultMessage`);
  if (!text.description) problems.push(`en.json: ${name} has no description (the note for the translator)`);
}

// The tool compares plain files (only names and texts), so it gets copies like that.
const plain = mkdtempSync(join(tmpdir(), 'lang-'));
try {
  const english = Object.fromEntries(Object.entries(source).map(([name, text]) => [name, text.defaultMessage ?? '']));
  writeFileSync(join(plain, 'en.json'), JSON.stringify(english));
  formatjs('compile', join(plain, 'en.json'), '--out-file', join(plain, 'read', 'en.json'));
  for (const file of readdirSync(folder).filter((f) => f.endsWith('.json') && f !== 'en.json')) {
    const texts = read(file);
    writeFileSync(join(plain, file), JSON.stringify(texts));
    formatjs('compile', join(plain, file), '--out-file', join(plain, 'read', file));
    formatjs('verify', '--source-locale', 'en', '--structural-equality', '--extra-keys', join(plain, 'en.json'), join(plain, file));
    // (Text around a number may have non-breaking spaces; the instructions for writing it can't: 36.3% would show as 0.363.)
    for (const [name, text] of Object.entries(texts)) if (/\{\w+,[^{}]*\u00a0/.test(text)) problems.push(`${file}: ${name} has a non-breaking space inside { }, where only ordinary ones work`);
    const madeFrom = read(join('made-from', file));
    for (const name of new Set([...Object.keys(texts), ...Object.keys(madeFrom)])) if (!texts[name] || !madeFrom[name]) problems.push(`${file} and made-from/${file} must have the same names: see ${name}`);
    const recheck = Object.keys(texts).filter((name) => madeFrom[name] !== english[name]).length;
    const missing = Object.keys(english).filter((name) => !texts[name]).length;
    console.log(`Language files: ${file} has ${Object.keys(english).length - missing} of ${Object.keys(english).length} texts${recheck ? `, ${recheck} to check again: the English changed` : ''}`);
  }
} finally {
  rmSync(plain, { recursive: true, force: true });
}

if (problems.length) {
  console.error(`Language files: something is wrong.\n\n${problems.join('\n\n')}`);
  process.exit(1);
}
