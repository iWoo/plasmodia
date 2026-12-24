// Reads the descriptions (the /** ... */ comments) out of config.ts, so the tuning page can show them.
// Keys are setting paths like "slime.startVents". Fields described in an interface (like a
// building's "cost") are stored as "*.cost" and used for every building.

export function readDocs(source: string): Map<string, string> {
  const docs = new Map<string, string>();
  const stack: string[] = []; // which nested object of CONFIG we're inside
  let pending: string[] = []; // the comment just read, waiting for the setting below it
  let comment: string[] | null = null; // a comment over several lines, still being read
  let inInterface = false;
  let inConfig = false;
  let lastDoc = ''; // in an interface, a field right below a described one shares its description

  for (const raw of source.split('\n')) {
    const line = raw.trim();

    if (comment) {
      comment.push(line.replace(/\*\/$/, '').replace(/^\*\s?/, ''));
      if (line.endsWith('*/')) {
        pending = comment;
        comment = null;
      }
      continue;
    }
    if (line.startsWith('/**')) {
      const body = line.slice(3);
      if (body.endsWith('*/')) pending = [body.slice(0, -2)];
      else comment = [body];
      continue;
    }
    if (line === '' || line.startsWith('//')) {
      lastDoc = '';
      continue;
    }

    if (/^export interface \w+/.test(line)) {
      inInterface = true;
      lastDoc = '';
      pending = [];
      continue;
    }
    if (line.startsWith('export const CONFIG')) {
      inConfig = true;
      pending = [];
      continue;
    }

    const key = line.match(/^(\w+)\??:\s*(.*)$/);
    if (inInterface) {
      if (line.startsWith('}')) inInterface = false;
      else if (key) {
        lastDoc = pending.length ? tidy(pending) : lastDoc;
        if (lastDoc) docs.set('*.' + key[1], lastDoc);
      }
    } else if (inConfig) {
      if (line.startsWith('}')) {
        if (stack.length === 0) inConfig = false;
        else stack.pop();
      } else if (key) {
        const path = [...stack, key[1]].join('.');
        if (pending.length) docs.set(path, tidy(pending));
        if (key[2] === '{') stack.push(key[1]);
      }
    }
    pending = [];
  }
  return docs;
}

function tidy(lines: string[]): string {
  return lines.map((l) => l.trim()).filter(Boolean).join(' ');
}
