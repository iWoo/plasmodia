// C: the graphics card draws the land itself. It gets one small picture that isn't for looking at:
// each pixel holds a tile's height, kind, slope, ice and frost. A little program (a shader) then works out
// the colour of every screen pixel from those.

import { CONFIG, LAYERS } from './today.js';
import { MAP_H, MAP_W } from './land.js';
import { usual } from './styles.js';

const VERTEX = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

const FRAGMENT = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tiles; uniform vec2 corner; uniform float px, high; uniform bool ridges;
uniform vec3 water, land, mountain, shore, bed, dry, river, snow, glacier, pool, poolEdge;
uniform vec3 steps; uniform vec4 edge; // edge: corner rounding, shadow, light
uniform vec4 look; // ice: roughness, shade, mottle, tones
out vec4 colour;
const ivec2 MAP = ivec2(${MAP_W}, ${MAP_H});
// A tile as stored: height + kind * 16, slope, ice (1) pool (2) snowy (4), frost.
vec4 stored(ivec2 t) { return floor(texelFetch(tiles, ivec2((t.x % MAP.x + MAP.x) % MAP.x, clamp(t.y, 0, MAP.y - 1)), 0) * 255. + .5); }
// Its height and kind.
vec2 tile(ivec2 t) { float v = stored(t).x; return vec2(mod(v, 16.), floor(v / 16.)); }
float hash(ivec2 v, int seed) { int h = (v.x * 374761393) ^ (v.y * 668265263) ^ (seed * -2048144777); h = (h ^ int(uint(h) >> 13)) * 1274126177; return float(uint(h ^ int(uint(h) >> 16)) >> 8) / 16777216.; }
float noise(vec2 at, float cell, int seed) { vec2 u = at / cell, i = floor(u), f = u - i; f = f * f * (3. - 2. * f); ivec2 k = ivec2(i); int n = int(floor(800. / cell + .5));
  int a = (k.x % n + n) % n, b = (a + 1) % n;
  return mix(mix(hash(ivec2(a, k.y), seed), hash(ivec2(b, k.y), seed), f.x), mix(hash(ivec2(a, k.y + 1), seed), hash(ivec2(b, k.y + 1), seed), f.x), f.y); }
// Which tile a spot takes its looks from: its own, or a neighbour's in a rounded corner.
vec2 at(vec2 m) { ivec2 t = ivec2(floor(m)); vec2 a = m - floor(m); ivec2 s = ivec2(a.x < .5 ? -1 : 1, a.y < .5 ? -1 : 1); vec2 c = min(a, 1. - a); vec2 me = tile(t);
  if (c.x < edge.x && c.y < edge.x && length(edge.x - c) > edge.x) { vec2 h = tile(t + ivec2(s.x, 0)), v = tile(t + ivec2(0, s.y));
    if (me.x > h.x && me.x > v.x) return h.x >= v.x ? h : v; if (me.x < h.x && me.x < v.x) return h.x <= v.x ? h : v; }
  return me; }
// A channel down the middle of the tile, joined to its neighbours.
bool channel(vec2 m, float kind, float other, float wide) { ivec2 t = ivec2(floor(m)); vec2 a = m - floor(m) - .5; if (tile(t).y != kind) return false; vec2 b = abs(a);
  if (length(a) < wide) return true;
  ivec2 s = ivec2(a.x < 0. ? -1 : 1, a.y < 0. ? -1 : 1); float h = tile(t + ivec2(s.x, 0)).y, v = tile(t + ivec2(0, s.y)).y;
  return (b.y < wide && (h == kind || h == other)) || (b.x < wide && (v == kind || v == other)); }
void main() {
  vec2 m = corner + vec2(gl_FragCoord.x, high - gl_FragCoord.y) / px;
  if (m.y < 0. || m.y >= float(MAP.y)) { colour = vec4(0., 0., 0., 1.); return; }
  vec2 me = at(m); float e = me.x; vec3 c; float f;
  if (e < 5.) { c = water; f = 1. + (e - 2.) * steps.x; } else if (e < 10.) { c = land; f = 1. + (e - 7.) * steps.y; } else { c = mountain; f = 1. + (e - 12.) * steps.z; }
  if (ridges) {
    float d = max(.125, 1. / px);
    float l = at(m - vec2(d, 0.)).x, u = at(m - vec2(0., d)).x;
    if (e < 5. && (l >= 5. || u >= 5. || at(m + vec2(d, 0.)).x >= 5. || at(m + vec2(0., d)).x >= 5.)) { c = shore; f = 1.; }
    if (at(m - vec2(d)).x > e) f *= 1. - edge.y; else if (l < e || u < e) f *= 1. + edge.z;
  }
  c *= f;
  if (channel(m, 2., 8., .3)) c = bed;
  if (channel(m, 8., 8., .5)) c = dry;
  if (channel(m, 7., 4., .3)) c = river;
  // Things blended smoothly between the middles of tiles: frost, ice, pools.
  vec2 g = m - .5, i = floor(g), w = g - i; ivec2 k = ivec2(i);
  vec4 A = stored(k), B = stored(k + ivec2(1, 0)), C = stored(k + ivec2(0, 1)), D = stored(k + ivec2(1, 1));
  vec4 z = vec4((1. - w.x) * (1. - w.y), w.x * (1. - w.y), (1. - w.x) * w.y, w.x * w.y);
  c = mix(c, vec3(122., 130., 146.) / 255., dot(z, vec4(A.w, B.w, C.w, D.w)) / 255.);
  ivec4 flags = ivec4(A.z, B.z, C.z, D.z);
  float ice = dot(z, vec4(flags & 1)), water2 = dot(z, vec4((flags >> 1) & 1));
  if (ice > 0. && ice < 1.) ice += (noise(m, .6, 5) - .5) * look.x + (noise(m, .2, 9) - .5) * look.x * .4;
  if (water2 > 0. && water2 < 1.) water2 += (noise(m, .5, 21) - .5) * look.x;
  if (ice >= .5) {
    c = mix(glacier, snow, floor(dot(z, vec4((flags >> 2) & 1)) * 2. + .5) / 2.);
    float s = (noise(m, 1.5, 3) - .5) * 2. * look.z;
    if (ridges) s += clamp((dot(z, vec4(A.y, B.y, C.y, D.y)) - 128.) / 4., -1., 1.) * look.y;
    if (look.w > 0.) s = floor(s / look.w + .5) * look.w;
    c *= 1. + s;
  } else if (water2 >= .5) c = water2 > .8 ? pool : poolEdge;
  colour = vec4(c, 1.);
}`;

/** One graphics-card canvas shared by every view on the page (browsers allow only a few). */
let shared = null;
function start(land) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const s = gl.createShader(kind);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);

  const data = new Uint8Array(MAP_W * MAP_H * 4);
  /** How a tile slopes toward the light at the top left, in quarter steps (128 = flat). */
  const slope = (i) => {
    const x = i % MAP_W;
    const h = land.height;
    return 128 + h[x ? i - 1 : i + MAP_W - 1] - h[x < MAP_W - 1 ? i + 1 : i - MAP_W + 1] + h[i >= MAP_W ? i - MAP_W : i] - h[i < MAP_W * (MAP_H - 1) ? i + MAP_W : i];
  };
  const fill = (i) => data.set([land.height[i] + land.terrain[i] * 16, slope(i), land.ice[i] | (land.pools[i] << 1) | (land.snowy[i] << 2), land.frost[i] * 255], i * 4);
  for (let i = 0; i < MAP_W * MAP_H; i++) fill(i);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, MAP_W, MAP_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

  const where = (name) => gl.getUniformLocation(program, name);
  const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);
  const t = CONFIG.terrain;
  const l = CONFIG.ice.look;
  const art = (n) => usual(land.layers[n]).map((v) => v / 255);
  for (const [name, v] of Object.entries({ water: rgb(t.colors.water), land: rgb(t.colors.land), mountain: rgb(t.colors.mountain), shore: rgb(t.colors.shore), bed: art(1), dry: art(2), river: art(3), snow: rgb(l.snow), glacier: rgb(l.glacier), pool: rgb(l.pool), poolEdge: rgb(l.poolEdge), steps: [t.stepShift.water, t.stepShift.land, t.stepShift.mountain] })) gl.uniform3fv(where(name), v);
  gl.uniform4f(where('edge'), t.cornerRound, t.edgeShadow, t.edgeLight, 0);
  gl.uniform4f(where('look'), l.roughness, l.shade, l.mottle, l.tones);
  const at = Object.fromEntries(['corner', 'px', 'high', 'ridges'].map((n) => [n, where(n)]));
  return {
    canvas,
    changed(tiles) {
      for (const i of tiles) {
        fill(i);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, i % MAP_W, Math.floor(i / MAP_W), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, data, i * 4);
      }
    },
    draw(v, ridges) {
      if (canvas.width < v.w || canvas.height < v.h) {
        canvas.width = Math.max(canvas.width, v.w);
        canvas.height = Math.max(canvas.height, v.h);
      }
      gl.viewport(0, 0, v.w, v.h);
      // (On whole screen pixels, so it doesn't shimmer as it moves.)
      gl.uniform2f(at.corner, Math.round(v.left * v.px) / v.px, Math.round(v.top * v.px) / v.px);
      gl.uniform1f(at.px, v.px);
      gl.uniform1f(at.high, v.h);
      gl.uniform1i(at.ridges, ridges ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      v.ctx.drawImage(canvas, 0, canvas.height - v.h, v.w, v.h, 0, 0, v.w, v.h);
    },
  };
}
if (LAYERS.length !== 4) throw new Error('The kinds of land have changed');

export function cardDrawer(land, px, ridges) {
  shared ??= { card: start(land) };
  const { card } = shared;
  if (!card) return null;
  return {
    draw(v) {
      card.draw(v, ridges);
      return true;
    },
    changed: card.changed,
    // (The tiles, and the screen-sized picture it draws into.)
    bytes: (tw, th) => MAP_W * MAP_H * 4 + tw * px * th * px * 4,
  };
}
