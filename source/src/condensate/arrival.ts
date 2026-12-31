import { FPS, type Run } from '../contracts';
import { galleryAt } from '../sim/galleries';
import { nightReading } from '../director/nightClock';
import { scoreTime, screenTime } from '../director/score';
import { streamReach, streetHeat } from '../director/streetHeat';
import type { StreetSource } from '../director/streetTime';
import { chronicleSource } from '../director/transport';

// A wisp older than this cannot be on screen. Always include one extra
// sample for the fractional screen frame in an edited chronicle shot.
export const MAX_LIFE = 2.15;
const WINDOW = Math.ceil(MAX_LIFE * FPS) + 1;

interface Site {
  zone: string;
  point: readonly [number, number, number];
  flightSeconds: number;
}

interface Window {
  x: number;
  y: number;
  z: number;
  flight: number;
  frames: Int32Array;
}

type Hot<S> = (site: S, thermal: ReturnType<typeof streetHeat>, foyer: number, reach: number) => boolean;

/** The two receiving surfaces are stationary. The actual hit of this frame
 * supplies the location and flight time. No guessed impact or future
 * event can enable the effect. Only its maximum possible age is queried.
 * Cache each sampled pressure/heat decision by absolute frame, site and
 * branch. Misses cost at most WINDOW past samples even on an arbitrary seek. */
export function makeArrival<S extends Site>(hot: Hot<S>) {
  const runs = new WeakMap<Run, Window[]>();
  const history: Window[] = [];
  return (site: S, jet: number, now: number, source?: StreetSource): number => {
    // Legacy callers with a single reading have no earlier heat or water samples.
    if (!source) return MAX_LIFE;
    if (!Number.isFinite(now) || now <= 0) return 0;
    const trial = !!source.run;
    const tick = source.frame?.tick ?? 0;
    if (trial && (!Number.isInteger(tick) || tick < 1)) return 0;
    // Reject mixed clocks before touching a run or indexing the ring.
    if (now !== (trial ? tick / FPS : screenTime(source.view.time)) || now * FPS > 0x7ffffffe) return 0;
    const run = source.run ?? chronicleSource();
    let windows = trial ? runs.get(run) : history;
    if (!windows) runs.set(run, windows = []);
    let cache = windows[jet];
    const [x, y, z] = site.point;
    if (!cache || cache.flight !== site.flightSeconds || cache.x !== x || cache.y !== y || cache.z !== z) {
      cache = windows[jet] = { x, y, z, flight: site.flightSeconds, frames: new Int32Array(WINDOW) };
    }
    // In a trial the current tick has already been read; inspect predecessors.
    // The chronicle follows screen seconds, including the variable-speed cuts.
    const end = trial ? tick - 1 : Math.floor(now * FPS);
    let start = now;
    for (let frame = end; frame >= 0 && frame > end - WINDOW; frame--) {
      const time = frame / FPS;
      if (time > now) continue;
      const index = frame % WINDOW;
      // Zero = unknown. The sign stores the result, magnitude the exact key.
      const key = frame + 1;
      let flag = cache.frames[index]!;
      if (Math.abs(flag) !== key) {
        const shot = trial ? undefined : scoreTime(time);
        if (shot !== undefined && shot > source.view.time) continue;
        const at = shot === undefined ? frame : nightReading(shot).tick;
        const thermal = streetHeat(run, run.at(at), at, shot);
        const reach = streamReach(thermal.water);
        const foyer = site.zone === 'foyer' ? galleryAt(run, 'foyer', at).glow : 0;
        flag = hot(site, thermal, foyer, reach) ? key : -key;
        cache.frames[index] = flag;
      }
      if (flag < 0) break;
      start = time;
    }
    return Math.min(MAX_LIFE, now - start);
  };
}
