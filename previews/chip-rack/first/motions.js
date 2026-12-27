// How the slots leave and arrive as the wheel turns from one building to the next. Everything follows the wheel's place,
// so it can be stopped half way or turned back.
//
// order: when a slot moves, from 0 (first) to 1 (last).  place: where it is for `d`, how far its own building is from
// the front (-1 or 1: a whole building away). `turn`: how far it is behind the board it's on, in buildings.

const out = (d) => Math.min(1, Math.abs(d) * 2);

export const MOTIONS = {
  one: { name: 'All as one', about: 'The slots stay on their board, and the whole board turns.' },
  lock: {
    name: 'Rows turn', about: 'Each row turns a moment after the one above it, like a combination lock. Made for the column.',
    order: (s) => s.rowShare,
    place: (s, d, turn, look) => ({ spin: turn * look.step }),
  },
  rows: {
    name: 'Rows slide', about: 'Rows slide out to the side one after another, odd and even rows in opposite directions.',
    order: (s) => s.rowShare,
    place: (s, d) => ({ x: (s.row % 2 ? -1 : 1) * Math.sign(d) * out(d) * 170, fade: out(d) }),
  },
  columns: {
    name: 'Columns drop', about: 'Columns drop out of the board from one side to the other, and the next ones rise into place.',
    order: (s) => s.col / 4,
    place: (s, d) => ({ y: out(d) * 130, fade: out(d) }),
  },
  wires: {
    name: 'Along the wires', about: 'Every slot shrinks back up its line into the building, nearest first, and the next ones grow out of it.',
    order: (s) => s.far,
    place: (s, d) => ({ x: s.toIcon.x * out(d), y: s.toIcon.y * out(d), size: 1 - 0.9 * out(d), fade: out(d) ** 2 }),
  },
  flip: {
    name: 'Slots flip', about: 'Slots turn over one by one, corner to corner, like an old station board.',
    order: (s) => (s.rowShare + s.col / 4) / 2,
    place: (s, d) => ({ flip: Math.sign(d) * out(d) * 90, fade: out(d) > 0.95 ? 1 : 0 }),
  },
};
