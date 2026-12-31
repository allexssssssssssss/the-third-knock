import { DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import type { Quality } from '../contracts';
import { createRng } from '../protection/geom';

// A two-block cut of the stored arch and the lake beyond it. The carmine
// block is very slightly out of register. No alphabet, serial or price.
function impression(x: number, y: number) {
  const u = Math.abs(x), r = Math.sqrt(u*u + (y-27)*(y-27));
  if (y < 62) {
    if (r > 9 && r < 15) return 2;
    if (r > 16.5 && r < 18) return 1;
    const k = Math.abs(u - 62), v = Math.abs(y - 32);
    if (k + .85*v < 10) return 2;
    if ((k + .85*v < 14 && k + .85*v > 12) || (u >= 24 && u < 78 && v < 1.1 && k > 15)) return 1;
    return 0;
  }
  if (Math.abs(y - 74) < 3.8 && u < 84 && (u + 8) % 23.75 < 16) return 2;
  if (y < 98) return 0;

  // Dressed arch, keystone, capitals and the timber foot with its two shoes.
  if (y >= 264 && y <= 271 && u < 78) return 1;
  if (y >= 275 && y < 277 && u < 82) return 2;
  if (y > 271) return 0;
  if (u < 11 - (y-98)*.15 && y < 128) return 2;
  if (y < 170) {
    const rad = Math.sqrt(x*x + (170-y)*(170-y));
    if (rad > 67 && rad < 70) return 1;
    if (rad > 48 && rad < 65) {
      const spoke = Math.atan2(x, 170-y) * 12;
      return rad < 52 || Math.abs(Math.sin(spoke)) > .14 ? 1 : 0;
    }
  }
  if ((y >= 169 && y <= 176 || y >= 252 && y <= 263) && u > 43 && u < 72) return 1;
  if (y >= 176 && y < 252 && (u > 49 && u < 56 || u > 60 && u < 66)) return 1;
  if (y >= 179 && y < 184 && u > 46 && u < 68) return 2;

  // Water broken by a low shore with a pair of tall trees. A warm disk
  // on the other block, a bare channel of paper for the reflection.
  if (u > 48 || y < 128 || y > 263) return 0;
  const island = 214 - Math.max(0, -x - 3)*.51 + 4*Math.sin(x*.15);
  if (y >= island && y < 221) return 1;
  if (y < 206 && (Math.abs(x + 33) < (y - 145) * .104 || Math.abs(x + 22) < (y - 166) * .115)) return 1;
  if ((x-15)*(x-15) + (y-178)*(y-178) < 20*20) return 2;
  if (y >= 222 && y < 258) {
    const line = Math.floor((y - 222) / 8), wake = Math.abs(x - 15 + Math.sin(line*2)*4);
    if (wake < 13 - line*1.9 && (y-222)%8 < 3) return 2;
    if (wake > 21 - line*2 && (y-222)%8 < 4 - .42*line && u < 46 - line * 3) return 1;
  }
  return 0;
}

/** Front and blank reverse share one small sRGB atlas. */
export function tagStock(quality: Quality) {
  const w = quality === 'high' ? 192 : 128, h = w * 25 / 16;
  const bytes = new Uint8Array(2 * w * h * 4);
  const random = createRng(6201873);
  for (let j = 0; j < h; ++j) {
    const y = (j + .5) * 300 / h;
    for (let i = 0; i < w; ++i) {
      const x = (i + .5) * 192 / w - 96;
      const mark = impression(x + (random() - .5) * .95, y + (random() - .5) * .95);
      const ink = mark === 0 ? 0 : .84 + .15 * random();
      const fibre = 11 * (random() - .5) + 2.4 * Math.sin(.104 * x + .043 * y) - (random() < .018 ? 14 : 0);
      const mottling = 14 * Math.max(0, 1 - Math.min(95-Math.abs(x), y, 300-y) / 13);
      const thread = y < 26 ? 33 * Math.max(0, 1 - Math.abs(x) * .14) : 0;
      const grain = fibre - mottling;
      const a = 4 * (j * 2 * w + i), b = a + w * 4;
      bytes[a] = Math.max(0, 239 + grain - thread - ink * (mark === 2 ? 63 : 206));
      bytes[a+1] = Math.max(0, 220 + grain - thread - ink * (mark === 2 ? 190 : 186));
      bytes[a+2] = Math.max(0, 178 + grain - thread - ink * (mark === 2 ? 157 : 141));
      bytes[b] = 229 + grain - ink * 8;
      bytes[b+1] = 209 + grain - ink * 9;
      bytes[b+2] = 170 + grain - ink * 7;
      bytes[a+3] = bytes[b+3] = 255;
    }
  }
  const map = new DataTexture(bytes, 2 * w, h);
  map.name = 'dispatch_impression';
  map.colorSpace = SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}
