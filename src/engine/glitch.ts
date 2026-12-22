// A digital "glitch" over a picture that's already drawn: strips pushed sideways, a few
// strips tinted cyan or magenta, small blocks copied from somewhere else, and thin bright
// lines. Drawn straight onto the canvas (copying from the canvas itself), so it only touches
// what's on that canvas: page elements over it (buttons, panels) stay clean.
// The pattern is random but the same for the same `seed`, so it can change at a steady rate
// instead of every frame.

export interface GlitchParams {
  /** Most strips pushed sideways at once. */
  bands: number;
  /** Furthest a strip is pushed, as a share of the width. */
  maxShift: number;
  /** Most strips tinted at once. */
  tints: number;
  /** Most small blocks copied from elsewhere at once. */
  blocks: number;
}

/** `strength`: 0 (nothing) to 1 (full). `seed`: picks the pattern. */
export function drawGlitch(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number, seed: number, p: GlitchParams) {
  if (strength <= 0.01) return;
  const src = ctx.canvas;
  let s = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
  const rand = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;

  // Strips pushed sideways (the gap they leave is filled from the other side, so nothing goes black).
  const bands = Math.round(p.bands * strength * (0.5 + rand() * 0.5));
  for (let i = 0; i < bands; i++) {
    const bh = Math.max(1, Math.round(h * (0.004 + rand() * 0.05)));
    const y = Math.floor(rand() * (h - bh));
    const dx = Math.round((rand() * 2 - 1) * p.maxShift * w * strength);
    if (!dx) continue;
    ctx.drawImage(src, 0, y, w, bh, dx, y, w, bh);
    ctx.drawImage(src, 0, y, w, bh, dx - Math.sign(dx) * w, y, w, bh);
  }

  // Tinted strips.
  ctx.globalCompositeOperation = 'screen';
  const tints = Math.round(p.tints * strength * rand());
  for (let i = 0; i < tints; i++) {
    const bh = Math.max(1, Math.round(h * (0.003 + rand() * 0.03)));
    const y = Math.floor(rand() * (h - bh));
    ctx.globalAlpha = 0.15 + 0.25 * strength * rand();
    ctx.fillStyle = rand() < 0.5 ? '#00e5ff' : '#ff2bd6';
    ctx.fillRect(0, y, w, bh);
  }

  // Blocks copied from somewhere else.
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  const blocks = Math.round(p.blocks * strength * rand());
  for (let i = 0; i < blocks; i++) {
    const bw = Math.max(2, Math.round(w * (0.01 + rand() * 0.06)));
    const bh = Math.max(2, Math.round(h * (0.005 + rand() * 0.03)));
    const sx = Math.floor(rand() * (w - bw));
    const sy = Math.floor(rand() * (h - bh));
    const dx = Math.floor(rand() * (w - bw));
    const dy = Math.floor(rand() * (h - bh));
    ctx.drawImage(src, sx, sy, bw, bh, dx, dy, bw, bh);
  }

  // Thin bright lines.
  const lines = Math.round(3 * strength * rand());
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < lines; i++) {
    ctx.globalAlpha = 0.1 + 0.2 * rand();
    ctx.fillRect(0, Math.floor(rand() * h), w, 1);
  }
  ctx.restore();
}
