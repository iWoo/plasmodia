// The part every preview page needs: buttons and sliders for its choices, remembered when the page reloads, and a button that
// copies them as a message for Claude. What's special about this page is in page.js.
//
// A choice: { title, first, options: { id: 'Name' } }           buttons, one per option
//       or  { title, first, min, max, step, unit }              a slider
// first: what Claude suggests to start from (so the message can say what was changed). Nothing here is in the game yet.
// Also, if wanted:  config: 'windmill.cost'   the setting's name in src/game/config.ts, so Claude knows where it goes
//                   play: (now) => {}         a sound to hear when it's changed; adds a play button
//                   own: true                 the page draws it itself (such as cards to press) and calls set()
//                   group: 'Name'             a heading here and in the message, above the first choice that has it

export function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

/** `title` and `folder` start the message. `changed`: called with all the choices, at the start and after each change. `also`: more lines for the message. */
export function makeChoices({ title, folder, choices, changed, also = () => [] }) {
  const KEY = `preview.${folder}`;
  const first = Object.fromEntries(Object.entries(choices).map(([id, c]) => [id, c.first]));
  const valid = (c, v) => (c.options ? Object.hasOwn(c.options, v) : typeof v === 'number' && v >= c.min && v <= c.max);
  const now = { ...first };
  try {
    // (Only what still exists: the page may have changed since.)
    for (const [id, v] of Object.entries(JSON.parse(localStorage.getItem(KEY)) ?? {})) if (choices[id] && valid(choices[id], v)) now[id] = v;
  } catch {
    // (Nothing remembered, or not allowed to: start with the first choices.)
  }

  const say = (c, v) => (c.options ? c.options[v] : `${v}${c.unit ?? ''}`);
  const message = () =>
    [`${title} (${folder}), my choices:`, ...Object.entries(choices).map(([id, c], n, all) => `${c.group && c.group !== all[n - 1]?.[1].group ? `\n${c.group}:\n` : ''}- ${c.title}${c.config ? ` [${c.config}]` : ''}: ${say(c, now[id])}${now[id] === first[id] ? '' : ` (suggested: ${say(c, first[id])})`}`), ...also()].join('\n');

  const refresh = [];
  const text = el('pre');
  function show() {
    for (const f of refresh) f();
    changed(now);
    text.textContent = message();
  }
  function set(id, value, play = true) {
    now[id] = value;
    try {
      localStorage.setItem(KEY, JSON.stringify(now));
    } catch {
      // (Not remembered: everything else still works.)
    }
    show();
    if (play) choices[id].play?.(now);
  }

  const rows = Object.entries(choices).filter(([, c]) => !c.own).map(([id, c]) => {
    const row = el('div', { className: 'choice' }, el('span', { textContent: c.title }));
    if (c.options) {
      for (const [option, name] of Object.entries(c.options)) {
        const b = el('button', { type: 'button', textContent: name, onclick: () => set(id, option) });
        refresh.push(() => {
          b.classList.toggle('picked', now[id] === option);
          b.setAttribute('aria-pressed', now[id] === option);
        });
        row.append(b);
      }
    } else {
      const slider = el('input', { type: 'range', min: c.min, max: c.max, step: c.step, ariaLabel: c.title });
      const value = el('span');
      slider.oninput = () => set(id, Number(slider.value), false);
      // (A sound only once the slider is let go.)
      slider.onchange = () => c.play?.(now);
      refresh.push(() => {
        slider.value = now[id];
        value.textContent = say(c, now[id]);
      });
      row.append(slider, value);
    }
    if (c.play) row.append(el('button', { type: 'button', textContent: '▶', ariaLabel: `Play: ${c.title}`, onclick: () => c.play(now) }));
    return c.group ? [el('h2', { textContent: c.group }), row] : [row];
  });

  const COPY = 'Copy my choices for Claude';
  const copy = el('button', { type: 'button', id: 'copy', textContent: COPY });
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(message());
      copy.textContent = 'Copied!';
      setTimeout(() => (copy.textContent = COPY), 1500);
    } catch {
      prompt('Copy this:', message());
    }
  };
  const reset = el('button', { type: 'button', textContent: 'Back to the suggestions' });
  reset.onclick = () => {
    Object.assign(now, first);
    try {
      localStorage.removeItem(KEY);
    } catch {
      // (Nothing was remembered.)
    }
    show();
  };
  document.querySelector('#choices').append(...rows.flat(), el('div', { className: 'done' }, copy, reset), el('h2', { textContent: 'What gets copied' }), text);
  // (On the next step, so the page can use what this returns.)
  queueMicrotask(show);
  return { now, set };
}
