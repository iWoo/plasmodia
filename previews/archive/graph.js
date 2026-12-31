// Draws the graphs on a canvas: in large pixels, or smooth. The words are always sharp.

const INK = { axis: '#24384a', grid: '#122230', words: '#8a96a2', bright: '#ffffff', screen: '#071018', mark: '#ffb050' };
const FONT = '11px ui-monospace, Consolas, monospace';
/** Screen points to a large pixel. */
const PIXEL = 2;

/** A canvas to draw on, in screen points. dots: large pixels. */
export function sheet(canvas, dots) {
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  const sharp = Math.min(3, devicePixelRatio || 1);
  canvas.width = Math.round(w * sharp);
  canvas.height = Math.round(h * sharp);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
  ctx.font = FONT;
  const box = (x, y, bw, bh, color) => {
    ctx.fillStyle = color;
    if (dots) {
      const on = (v) => Math.round(v / PIXEL) * PIXEL;
      ctx.fillRect(on(x), on(y), Math.max(PIXEL, on(x + bw) - on(x)), Math.max(PIXEL, on(y + bh) - on(y)));
    } else ctx.fillRect(x, y, bw, bh);
  };
  return {
    ctx, w, h, box,
    words(text, x, y, { color = INK.words, align = 'left' } = {}) {
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    },
    width: (text) => ctx.measureText(text).width,
    /** points: [x, y]. */
    line(points, color, thick = 2) {
      if (!points.length) return;
      if (!dots) {
        ctx.strokeStyle = color;
        ctx.lineWidth = thick;
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.beginPath();
        points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        return ctx.stroke();
      }
      ctx.fillStyle = color;
      const size = Math.max(PIXEL, thick);
      const dot = (x, y) => ctx.fillRect(x * PIXEL, y * PIXEL, size, size);
      let [px, py] = points[0].map((v) => Math.round(v / PIXEL));
      dot(px, py);
      for (const p of points.slice(1)) {
        const [qx, qy] = p.map((v) => Math.round(v / PIXEL));
        const steps = Math.max(Math.abs(qx - px), Math.abs(qy - py));
        for (let i = 1; i <= steps; i++) dot(Math.round(px + ((qx - px) * i) / steps), Math.round(py + ((qy - py) * i) / steps));
        [px, py] = [qx, qy];
      }
    },
  };
}

/** Round numbers up to about `most`, for the lines behind a graph. */
export function ticks(most, count) {
  const rough = most / count;
  const ten = 10 ** Math.floor(Math.log10(rough || 1));
  const step = ten * [1, 2, 5, 10].find((k) => k * ten >= rough);
  return Array.from({ length: Math.floor(most / step + 1e-9) + 1 }, (_, i) => i * step);
}

/** The spins along the bottom, and where each expedition began. at: { left, right, top, bottom }; starts: [spin, number]. */
export function frame(s, at, [from, to], starts, how) {
  const x = (spin) => at.left + ((spin - from) / Math.max(1e-6, to - from)) * (at.right - at.left);
  const shown = starts.map(([spin, n], i) => ({ n, a: Math.max(from, spin), b: Math.min(to, starts[i + 1]?.[0] ?? to) })).filter(({ a, b }) => b > a);
  if (how === 'shade') shown.forEach(({ n, a, b }) => n % 2 === 0 && s.box(x(a), at.top, x(b) - x(a), at.bottom - at.top, '#0e1b28'));
  if (how !== 'none')
    for (const { n, a, b } of shown) {
      if (how === 'lines' && a > from) for (let y = at.top; y < at.bottom; y += 6) s.box(x(a), y, 1, 3, INK.axis);
      if (x(b) - x(a) > 16) s.words(String(n), (x(a) + x(b)) / 2, at.top - 8, { align: 'center' });
    }
  for (const spin of ticks(to - from, Math.max(2, Math.floor((at.right - at.left) / 80))).map((v) => v + Math.ceil(from))) if (spin <= to) s.words(String(spin), x(spin), at.bottom + 10, { align: 'center' });
  s.box(at.left, at.bottom, at.right - at.left, 1, INK.axis);
  return x;
}
export { INK };
