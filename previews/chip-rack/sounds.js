// The column's sounds, made on the spot: a light tick for each side going past, and a clunk as one locks into place.

let ctx = null;
// (Browsers only allow sound after a press.)
window.addEventListener('pointerdown', () => {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
}, true);

/** A short burst of noise around one pitch. */
function burst(at, pitch, sharp, volume, long) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * long), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  const source = new AudioBufferSourceNode(ctx, { buffer });
  source.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: pitch, Q: sharp })).connect(new GainNode(ctx, { gain: volume })).connect(ctx.destination);
  source.start(at);
}
/** A low knock, falling in pitch. */
function thump(at, from, to, volume, long) {
  const tone = new OscillatorNode(ctx, { type: 'sine', frequency: from });
  const gain = new GainNode(ctx, { gain: volume });
  tone.frequency.exponentialRampToValueAtTime(to, at + long);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + long);
  tone.connect(gain).connect(ctx.destination);
  tone.start(at);
  tone.stop(at + long);
}

export function tick(volume) {
  if (ctx?.state !== 'running' || !volume) return;
  burst(ctx.currentTime, 2600, 3, volume * 0.5, 0.025);
}
export function clunk(volume) {
  if (ctx?.state !== 'running' || !volume) return;
  const now = ctx.currentTime;
  thump(now, 150, 55, volume * 0.55, 0.14);
  burst(now, 1100, 2, volume * 0.7, 0.05);
  // (The latch, just after.)
  burst(now + 0.055, 3200, 5, volume * 0.45, 0.03);
}
