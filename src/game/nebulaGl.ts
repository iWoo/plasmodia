// Paints the nebula's view on the graphics card (WebGL 2): every sky pixel worked out for exactly how the sky is turned, in
// the same frame it's shown. So however fast the planet is spun, and also over the poles (where the sky turns like a wheel),
// there's no older picture to slide or stretch.
//
// It gives the same picture as paintNebulaView (nebula.ts), which paints in the background where there's no WebGL. When one
// of the two changes, change the other.

import { NEB_H, NEB_W, type NebulaView } from './nebula';

const VERTEX = `#version 300 es
void main() {
  // One triangle that covers the whole picture.
  gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);
}`;

/** The most colours the palette can have (the tuning page allows 12 shades of gas and 12 of dust). */
const MOST_COLOURS = 64;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D shapes;
uniform vec2 size;    // the picture, in sky pixels
uniform vec2 frame;   // the same, in frame pixels
uniform float lens;
uniform float skyPixel;
uniform vec2 tip;     // cosine and sine of the tip
uniform float shift;
uniform vec2 gasRange;
uniform vec2 hotFrom;
uniform int gasN;
uniform int dustN;
uniform vec3 colours[${MOST_COLOURS}];
out vec4 colour;
const float PI = 3.14159265358979;
const ivec2 N = ivec2(${NEB_W}, ${NEB_H});

vec3 shapeAt(ivec2 p) {
  return texelFetch(shapes, ivec2(((p.x % N.x) + N.x) % N.x, clamp(p.y, 0, N.y - 1)), 0).rgb;
}
int dustShade(int level) {
  return 1 + gasN + int(floor(float(level * (dustN - 1)) / 3.0 + 0.5));
}
void main() {
  // Its direction through the lens, then the tip undone (as lookAt in nebula.ts).
  float X = (gl_FragCoord.x * skyPixel - frame.x * 0.5) / lens;
  float Y = -((size.y - gl_FragCoord.y) * skyPixel - frame.y * 0.5) / lens;
  float y = Y * tip.x + tip.y;
  float z = tip.x - Y * tip.y;
  float u = (atan(X, z) / (2.0 * PI) + 0.5) * float(N.x) - 0.5 + shift;
  float v = (0.5 - atan(y, length(vec2(X, z))) / PI) * float(N.y) - 0.5;
  // Its amounts of gas, dust and glow, blended from the 4 nearest spots.
  vec2 at = floor(vec2(u, v));
  vec2 part = vec2(u, v) - at;
  ivec2 p = ivec2(at);
  vec3 a = mix(mix(shapeAt(p), shapeAt(p + ivec2(1, 0)), part.x), mix(shapeAt(p + ivec2(0, 1)), shapeAt(p + ivec2(1, 1)), part.x), part.y);
  float g = (a.r - gasRange.x) / (gasRange.y - gasRange.x);
  bool lit = g >= 0.0;
  int i;
  if (a.g > 0.85) i = dustShade(0);
  else if (lit && a.g > 0.25 && a.b >= hotFrom.x) i = 1 + gasN + dustN + (a.b >= hotFrom.y ? 1 : 0);
  else if (a.g > 0.6) i = dustShade(1);
  else if (a.g > 0.4) i = dustShade(lit ? 2 : 1);
  else if (a.g > 0.25 && lit) i = dustShade(3);
  else if (!lit) i = 0;
  else i = 1 + min(gasN - 1, int(floor(g * float(gasN))));
  colour = vec4(colours[i], 1.0);
}`;

interface Painter {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  at: (name: string) => WebGLUniformLocation | null;
  /** Whether the program turned out to work (asked at its first use: asking makes the browser wait for it). */
  checked: boolean;
  /** Which shapes it holds (-1: none yet). */
  version: number;
}
let painter: Painter | null = null;
/** After a failure, or when the browser took the graphics card away (phones do, in the background): when to try again. */
let retryAt = 0;
const RETRY = 5000;

function start(): Painter | null {
  const canvas = document.createElement('canvas');
  // (Not where the processor would have to stand in for a graphics card: painting in the background is better there.)
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: true });
  if (!gl) {
    retryAt = Infinity;
    return null;
  }
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  const places = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
    return places.get(name)!;
  };
  return { canvas, gl, program, at, checked: false, version: -1 };
}

/** Gets ready to paint, with these shapes (call as soon as they're made, so the first picture isn't late). False: it can't. */
export function prepareNebulaGl(shapes: Uint8Array, version: number): boolean {
  if (painter?.gl.isContextLost()) {
    painter = null;
    retryAt = performance.now() + RETRY;
  }
  if (!painter) {
    if (performance.now() < retryAt) return false;
    painter = start();
    if (!painter) return false;
  }
  if (painter.version === version) return true;
  const { gl } = painter;
  if (painter.version < 0) {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    for (const which of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, which, gl.NEAREST);
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, NEB_W, NEB_H, 0, gl.RGB, gl.UNSIGNED_BYTE, shapes);
  painter.version = version;
  return true;
}

/** Paints the view; the picture it gives is kept until the next one. Null: it can't (paint it in the background instead). */
export function paintNebulaGl(view: NebulaView, shapes: Uint8Array, version: number): HTMLCanvasElement | null {
  if (view.colours.length > MOST_COLOURS || !prepareNebulaGl(shapes, version)) return null;
  const { canvas, gl, program, at } = painter!;
  if (!painter!.checked) {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      // (Lost just now: try again later. Otherwise this device can't run it.)
      retryAt = gl.isContextLost() ? performance.now() + RETRY : Infinity;
      if (retryAt === Infinity) console.warn('The nebula is painted without the graphics card:', gl.getProgramInfoLog(program));
      painter = null;
      return null;
    }
    gl.useProgram(program);
    painter!.checked = true;
  }
  const { bw, bh, look } = view;
  if (canvas.width !== bw) canvas.width = bw;
  if (canvas.height !== bh) canvas.height = bh;
  gl.viewport(0, 0, bw, bh);
  gl.uniform2f(at('size'), bw, bh);
  gl.uniform2f(at('frame'), view.fw, view.fh);
  gl.uniform1f(at('lens'), view.f);
  gl.uniform1f(at('skyPixel'), view.P);
  gl.uniform2f(at('tip'), Math.cos(view.pitch), Math.sin(view.pitch));
  // (Kept within one time round: large numbers lose their fractions on the graphics card.)
  gl.uniform1f(at('shift'), view.shift - Math.floor(view.shift / NEB_W) * NEB_W);
  gl.uniform2f(at('gasRange'), look.gasRange[0], look.gasRange[1]);
  gl.uniform2f(at('hotFrom'), look.hotFrom[0], look.hotFrom[1]);
  gl.uniform1i(at('gasN'), Math.max(1, Math.round(look.gasShades)));
  gl.uniform1i(at('dustN'), Math.max(1, Math.round(look.dustShades)));
  const rgb = new Float32Array(view.colours.length * 3);
  view.colours.forEach((c, i) => rgb.set([(c & 255) / 255, ((c >> 8) & 255) / 255, ((c >> 16) & 255) / 255], i * 3));
  gl.uniform3fv(at('colours'), rgb);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return gl.isContextLost() ? null : canvas;
}

/** Whether its picture is gone, because the browser took the graphics card away. */
export function nebulaGlLost() {
  return !painter || painter.gl.isContextLost();
}

/** Lets go of the picture (the program and the shapes stay, so coming back is quick). */
export function freeNebulaGl() {
  if (painter) painter.canvas.width = painter.canvas.height = 1;
}
