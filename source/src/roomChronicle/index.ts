/**
 * THE THIRD KNOCK · P31 Single-Run Room Chronicle (`src/roomChronicle/index.ts`).
 *
 * Compact, verified, replay-safe timeline across the adjoining galleries actually
 * modelled in `sim/galleries` (`foyer`, `vestibule`, `dance`), keeping local traces
 * strictly separate from the stage fire source and structural roof loss.
 *
 * - Zero DOM, Three.js, `simulate()`, `Math.random()`, timers, or global strong arrays.
 * - Cached lazily in `WeakMap<Run, RoomChronicle>` (stable `===` identity on repeat reads).
 * - Never converts ticks to historical clock times; absence is strictly `null` (tick `0` valid).
 * - Follows HUD thresholds (`src/ui/places.ts`): `SMOKE_READING`, `roomFireVisible`,
 *   `SUSTAINED_FLAME`, and stage flame `tel.fire[t] > 0.012`.
 */
import { LAST_TICK, type GalleryPlace, type Run, type Zone } from '../contracts/index';
import { galleryAt, rooms as GALLERY_ROOMS } from '../sim/galleries';
import { SMOKE_READING, SUSTAINED_FLAME, roomFireVisible } from '../sim/gallerySignal';
import { getRunTelemetry } from '../sim/index';

export const STAGE_FIRE_HUD_THRESHOLD = 0.012;

export interface FlameInterval {
  /** Inclusive first tick of a contiguous visible local-flame interval. */
  readonly start: number;
  /** Inclusive last tick of a contiguous visible local-flame interval. */
  readonly end: number;
}

export interface RoomEntry {
  readonly id: GalleryPlace;
  readonly firstSmokeTick: number | null;
  readonly firstVisibleTick: number | null;
  readonly firstSustainedTick: number | null;
  readonly brightestTick: number | null;
  readonly lastVisibleTick: number | null;
  readonly visibleAtEnd: boolean;
  /** All disjoint contiguous intervals of visible local flame (never merged across gaps). */
  readonly visibleIntervals: readonly FlameInterval[];
  readonly damageTick: number | null;
}

export interface SourceChronicle {
  readonly stageFireFirstTick: number | null;
  readonly stageFireLastTick: number | null;
  readonly stageFireAtEnd: boolean;
  readonly stageRoofLostTick: number | null;
}

export interface RoomChronicle {
  readonly available: boolean;
  readonly lastTick: number;
  /** Actual hall roof `'lost'` event tick from `run.events`, or `null` if never lost. */
  readonly roofLostTick: number | null;
  readonly source: SourceChronicle;
  readonly rooms: readonly RoomEntry[];
  readonly byId: Readonly<Record<GalleryPlace, RoomEntry>>;
}

const EMPTY_INTERVALS: readonly FlameInterval[] = Object.freeze([]);
const chronicleCache = new WeakMap<Run, RoomChronicle>();

function firstLostTick(run: Run, zone: Zone): number | null {
  const evs = run.events;
  for (let i = 0; i < evs.length; i++) {
    const e = evs[i]!;
    if (e.kind === 'lost' && e.zone === zone && e.tick <= LAST_TICK) return e.tick;
  }
  return null;
}

function emptyRoom(id: GalleryPlace): RoomEntry {
  return Object.freeze({
    id,
    firstSmokeTick: null,
    firstVisibleTick: null,
    firstSustainedTick: null,
    brightestTick: null,
    lastVisibleTick: null,
    visibleAtEnd: false,
    visibleIntervals: EMPTY_INTERVALS,
    damageTick: null,
  });
}

function buildChronicle(run: Run): RoomChronicle {
  const tel = getRunTelemetry(run);
  const roofLostTick = firstLostTick(run, 'roof');
  const stageRoofLostTick = firstLostTick(run, 'stage');
  const available = Boolean(run.input?.period && tel);

  if (!available || !tel) {
    const list = GALLERY_ROOMS.map((id) => emptyRoom(id));
    const byId = Object.freeze({
      foyer: list[0]!,
      vestibule: list[1]!,
      dance: list[2]!,
    });
    return Object.freeze({
      available: false,
      lastTick: LAST_TICK,
      roofLostTick,
      source: Object.freeze({
        stageFireFirstTick: null,
        stageFireLastTick: null,
        stageFireAtEnd: false,
        stageRoofLostTick,
      }),
      rooms: Object.freeze(list),
      byId,
    });
  }

  let stageFireFirstTick: number | null = null;
  let stageFireLastTick: number | null = null;
  for (let t = 0; t <= LAST_TICK; t++) {
    if (tel.fire[t]! > STAGE_FIRE_HUD_THRESHOLD) {
      if (stageFireFirstTick === null) stageFireFirstTick = t;
      stageFireLastTick = t;
    }
  }
  const stageFireAtEnd = tel.fire[LAST_TICK]! > STAGE_FIRE_HUD_THRESHOLD;

  const built: RoomEntry[] = [];
  for (const id of GALLERY_ROOMS) {
    let firstSmokeTick: number | null = null;
    let firstSustainedTick: number | null = null;
    let openStart: number | null = null;
    const intervals: FlameInterval[] = [];

    for (let t = 0; t <= LAST_TICK; t++) {
      const g = galleryAt(run, id, t);
      if (firstSmokeTick === null && g.smoke >= SMOKE_READING) {
        firstSmokeTick = t;
      }
      const vis = roomFireVisible(g);
      if (vis) {
        if (openStart === null) openStart = t;
        if (firstSustainedTick === null && g.glow > SUSTAINED_FLAME) {
          firstSustainedTick = t;
        }
      } else if (openStart !== null) {
        intervals.push(Object.freeze({ start: openStart, end: t - 1 }));
        openStart = null;
      }
    }
    if (openStart !== null) {
      intervals.push(Object.freeze({ start: openStart, end: LAST_TICK }));
    }

    const endG = galleryAt(run, id, LAST_TICK);
    const frozenIntervals = intervals.length ? Object.freeze(intervals) : EMPTY_INTERVALS;
    const firstVisibleTick = frozenIntervals.length ? frozenIntervals[0]!.start : null;
    const lastVisibleTick = frozenIntervals.length ? frozenIntervals[frozenIntervals.length - 1]!.end : null;
    const visibleAtEnd = roomFireVisible(endG);

    built.push(
      Object.freeze({
        id,
        firstSmokeTick,
        firstVisibleTick,
        firstSustainedTick,
        brightestTick: endG.brightest,
        lastVisibleTick,
        visibleAtEnd,
        visibleIntervals: frozenIntervals,
        damageTick: endG.lost,
      }),
    );
  }

  const byId = Object.freeze({
    foyer: built[0]!,
    vestibule: built[1]!,
    dance: built[2]!,
  });

  return Object.freeze({
    available: true,
    lastTick: LAST_TICK,
    roofLostTick,
    source: Object.freeze({
      stageFireFirstTick,
      stageFireLastTick,
      stageFireAtEnd,
      stageRoofLostTick,
    }),
    rooms: Object.freeze(built),
    byId,
  });
}

export function roomChronicle(run: Run): RoomChronicle {
  const cached = chronicleCache.get(run);
  if (cached) return cached;
  const created = buildChronicle(run);
  chronicleCache.set(run, created);
  return created;
}
