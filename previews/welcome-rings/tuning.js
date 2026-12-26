// The sliders for the modem's ending: the Sounds page's own controls and rules (tune.js), kept for each ending.
import { CONTROLS, NEEDS, REVERBS, SPEAKERS, real } from '../sounds/tune.js';
import { ENDINGS } from './endings.js';

const KEPT = 'plasmodia.preview.endTunings';
const $ = (id) => document.getElementById(id);
let kept = {};
try {
  kept = JSON.parse(localStorage.getItem(KEPT) ?? '{}') ?? {};
} catch {
  // Storage blocked, or damaged: as made.
}
export const tuningOf = (id) => real(kept[id] ?? {});
/** Every ending that's been changed, for the text that's copied. */
export const allTunings = () => Object.keys(ENDINGS).filter((id) => Object.keys(tuningOf(id)).length).map((id) => `${ENDINGS[id].name} [${id}] ${JSON.stringify(tuningOf(id))}`);

/** `which()`: the ending being tuned. `hear(original)`: plays it. `changed()`: its tuning has changed. */
export function createTuning(which, hear, changed) {
  const row = (name, about, ...fields) => {
    const label = Object.assign(document.createElement('label'), { title: about });
    label.append(Object.assign(document.createElement('span'), { textContent: name }), ...fields);
    $('knobs').append(label);
    return label;
  };
  const sliders = CONTROLS.map((c) => {
    const input = Object.assign(document.createElement('input'), { type: 'range', min: c.min, max: c.max, step: c.step, value: c.off });
    const text = document.createElement('span');
    // (Dragging changes the number; letting go plays it.)
    input.oninput = () => change(c.id, Number(input.value));
    input.onchange = () => hear(false);
    return { c, input, text, label: row(c.name, c.about, input, text) };
  });
  const pick = (id, name, about, options) => {
    const select = document.createElement('select');
    select.append(...Object.entries(options).map(([value, text]) => new Option(text, value)));
    select.onchange = () => {
      change(id, select.value);
      hear(false);
    };
    return { select, label: row(name, about, select) };
  };
  const speaker = pick('speaker', 'Speaker', "What it's heard through", Object.fromEntries(Object.entries(SPEAKERS).map(([id, { name }]) => [id, name])));
  const kind = pick('reverbKind', 'Reverb kind', 'What kind of place or machine makes the reverb (does nothing without Reverb)', REVERBS);

  function save(id, changes) {
    if (Object.keys(changes).length) kept[id] = changes;
    else delete kept[id];
    try {
      localStorage.setItem(KEPT, JSON.stringify(kept));
    } catch {
      // Not kept, then.
    }
    changed();
  }
  function change(id, value) {
    // (Controls that need another one first stay where they are until it's on.)
    const waiting = { ...Object.fromEntries(sliders.filter((s) => NEEDS[s.c.id]).map((s) => [s.c.id, Number(s.input.value)])), reverbKind: kind.select.value };
    save(which(), real({ ...tuningOf(which()), ...waiting, [id]: value }));
    show(id);
  }
  /** `moving`: the slider being dragged, which already is where it should be. */
  function show(moving) {
    const now = tuningOf(which());
    const n = Object.keys(now).length;
    for (const { c, input, text, label } of sliders) {
      if (c.id !== moving && !(NEEDS[c.id] && moving && now[c.id] === undefined)) input.value = now[c.id] ?? c.off;
      text.textContent = `${input.value}${c.unit ?? ''}`;
      label.classList.toggle('changed', now[c.id] !== undefined);
    }
    speaker.select.value = now.speaker ?? 'made';
    if (!moving || now.reverb) kind.select.value = now.reverbKind ?? 'hall';
    speaker.label.classList.toggle('changed', now.speaker !== undefined);
    kind.label.classList.toggle('changed', now.reverbKind !== undefined);
    $('tuneName').textContent = `Tuning: ${ENDINGS[which()].name}`;
    $('tuneNote').textContent = `${ENDINGS[which()].about}. ${n ? `${n} change${n === 1 ? '' : 's'}` : 'As made'}.`;
    $('hearFirst').disabled = $('tuneReset').disabled = !n;
  }
  $('hearTuned').onclick = () => hear(false);
  $('hearFirst').onclick = () => hear(true);
  $('tuneReset').onclick = () => {
    save(which(), {});
    show();
    hear(false);
  };
  $('tuneFold').onclick = () => {
    $('tuneFold').textContent = $('tuning').classList.toggle('folded') ? 'Show sliders' : 'Hide sliders';
  };
  return { show };
}
