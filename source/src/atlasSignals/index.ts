/**
 * THE THIRD KNOCK · P25/P26 Paired Atlas Signals (`src/atlasSignals/index.ts`).
 * Contract version: le-peletier/1.
 *
 * Reads ONLY real existing simulation/telemetry/gallery/thermal getters for two Runs
 * at a single tick without copying solver formulas, caching Cartesian frame products,
 * mutating inputs, leaking future events, or importing rendering/DOM modules.
 */
import {
  LAST_TICK,
  galleryViews,
  mainViews,
  viewpoints,
  type Damage,
  type EventName,
  type GalleryPlace,
  type PlaceKey,
  type Run,
  type Viewpoint,
  type Zone,
} from '../contracts/index';
import { cityWater, fadeAtDawn } from '../director/streetHeat';
import { reading as thermalReading } from '../director/thermal';
import { instrument } from '../engineering/instrument';
import { galleryAt, type Gallery, type GalleryReading } from '../sim/galleries';
import { SMOKE_READING, SUSTAINED_FLAME, roomFirePower, roomFireVisible } from '../sim/gallerySignal';
import {
  BOX_SMOKE_THRESHOLD,
  DOSE_REPAIRABLE,
  getRunTelemetry,
  roofOpening,
  type RunTelemetry,
} from '../sim/index';
import {
  DAMAGE_STAGE,
  DIFF_THRESHOLDS,
  ROOM_FLAME_STAGE,
  findReading,
  hasSignificantDiff,
  type AtlasFrame,
  type PlaceReading,
  type PlaceSignal,
  type PlaceSource,
  type RoomFlameHistory,
  type SignalKind,
  type SignalReading,
} from './types';

export * from './types';

const FULL_SERIES_LENGTH = LAST_TICK + 1;
const STEADY_WINDOW = 6;
const STEADY_ROOM_SMOKE_GAP = 0.04;
const STEADY_BOX_PROBE_GAP = DIFF_THRESHOLDS.box_probe;
const STEADY_ROOM_GLOW_GAP = DIFF_THRESHOLDS.room_glow;
const STEADY_DOSE_GAP_FRACTION = 0.15;

type DiffPredicate = (
  place: PlaceKey,
  kind: SignalKind,
  ra: SignalReading | null,
  rb: SignalReading | null,
) => boolean;

function hasCompleteTelemetry(tel: RunTelemetry | undefined): tel is RunTelemetry {
  if (!tel || !tel.service) return false;
  const srv = tel.service;
  // Galleries sample upstream tracer mass, including earlier frames. A
  // partial recording cannot be presented as a zero on either side.
  const full = (x?: Float64Array) => (x?.length ?? 0) >= FULL_SERIES_LENGTH;
  return (
    full(tel.box) && full(tel.breach) && full(tel.fire) && full(tel.stageFabric) &&
    full(tel.massStage) && full(tel.massHall) && full(tel.massRoof) &&
    full(srv.fuel) && full(srv.reserve) && full(srv.delivery) && full(srv.response)
  );
}

function isSteadyDiff(
  sideA: SideSnapshot,
  sideB: SideSnapshot,
  place: PlaceKey,
  kind: SignalKind,
  ra: SignalReading | null,
  rb: SignalReading | null,
): boolean {
  if (!hasSignificantDiff(kind, ra, rb)) return false;
  const t = sideA.t;

  if (kind === 'room_smoke_alert') {
    const room: GalleryPlace = place === 'street' ? 'foyer' : (place as GalleryPlace);
    const ga = sideA.galleries[room];
    const gb = sideB.galleries[room];
    if (!ga || !gb) return false;
    if (Math.max(ga.smoke, gb.smoke) < SMOKE_READING) return false;
    if (Math.abs(gb.smoke - ga.smoke) >= STEADY_ROOM_SMOKE_GAP) return true;
    const activeArr = ga.arrived ?? gb.arrived;
    if (t < STEADY_WINDOW - 1 || activeArr === null || activeArr > t - STEADY_WINDOW + 1) return false;
    for (let k = t - STEADY_WINDOW + 1; k <= t; k++) {
      if (Math.max(galleryAt(sideA.run, room, k).smoke, galleryAt(sideB.run, room, k).smoke) < SMOKE_READING) {
        return false;
      }
    }
    return true;
  }

  if (kind === 'box_smoke_alert') {
    const telA = sideA.tel;
    const telB = sideB.tel;
    if (!telA || !telB) return false;
    if (Math.max(telA.box[t]!, telB.box[t]!) < BOX_SMOKE_THRESHOLD) return false;
    if (Math.abs(telB.box[t]! - telA.box[t]!) >= STEADY_BOX_PROBE_GAP) return true;
    const sA = causalTick(sideA.run.smokeTick, t);
    const sB = causalTick(sideB.run.smokeTick, t);
    const activeTick = sA ?? sB;
    if (t < STEADY_WINDOW - 1 || activeTick === null || activeTick > t - STEADY_WINDOW + 1) return false;
    for (let k = t - STEADY_WINDOW + 1; k <= t; k++) {
      if (Math.max(telA.box[k]!, telB.box[k]!) < BOX_SMOKE_THRESHOLD) return false;
    }
    return true;
  }

  if (kind === 'room_flame') {
    const room: GalleryPlace = place === 'street' ? 'foyer' : (place as GalleryPlace);
    const ga = sideA.galleries[room];
    const gb = sideB.galleries[room];
    const gcA = sideA.scan?.galleries?.[room];
    const gcB = sideB.scan?.galleries?.[room];
    if (!ga || !gb || !gcA || !gcB) return false;
    if (ra!.value >= ROOM_FLAME_STAGE.weak || rb!.value >= ROOM_FLAME_STAGE.weak) {
      const dGlow = Math.abs(gb.glow - ga.glow);
      const dPow = Math.abs(
        roomFirePower(gb.glow, gb.collapse) - roomFirePower(ga.glow, ga.collapse),
      );
      if (dGlow >= STEADY_ROOM_GLOW_GAP || dPow >= STEADY_ROOM_GLOW_GAP) return true;
    }
    if (t < STEADY_WINDOW - 1) return false;
    for (let k = t - STEADY_WINDOW + 1; k <= t; k++) {
      if (gcA.stage[k] === gcB.stage[k]) return false;
    }
    return true;
  }

  if (kind === 'stage_roof_damage' || kind === 'hall_damage' || kind === 'hall_roof_damage') {
    if (ra!.value === DAMAGE_STAGE.lost || rb!.value === DAMAGE_STAGE.lost) return true;
    const zone: Zone = kind === 'stage_roof_damage' ? 'stage' : kind === 'hall_damage' ? 'hall' : 'roof';
    const za = sideA.frame.zones[zone];
    const zb = sideB.frame.zones[zone];
    const heatKind: SignalKind = zone === 'stage' ? 'stage_heat' : zone === 'hall' ? 'hall_heat' : 'roof_heat';
    if (
      Math.abs(zb.dose - za.dose) >= STEADY_DOSE_GAP_FRACTION * DOSE_REPAIRABLE[zone] ||
      Math.abs(zb.heat - za.heat) >= DIFF_THRESHOLDS[heatKind]
    ) {
      return true;
    }
    if (t < STEADY_WINDOW - 1) return false;
    for (let k = t - STEADY_WINDOW + 1; k <= t; k++) {
      if (sideA.run.at(k).zones[zone].damage === sideB.run.at(k).zones[zone].damage) return false;
    }
    return true;
  }

  return true;
}

interface GalleryScanCache {
  readonly stage: Uint8Array;
  readonly stageSince: Int16Array;
  readonly lastVisible: Int16Array;
  firstVisible: number;
}

interface RunScanCache {
  scannedUpTo: number;
  galleryScannedUpTo: number;
  readonly breachSince: Int16Array;
  readonly roofOpenSince: Int16Array;
  readonly pumpSince: Int16Array | null;
  readonly cityWaterSince: Int16Array | null;
  galleries: Record<GalleryPlace, GalleryScanCache> | null;
}

const scanCacheByRun = new WeakMap<Run, RunScanCache>();

function createInt16Series(): Int16Array {
  const arr = new Int16Array(LAST_TICK + 1);
  arr.fill(-1);
  return arr;
}

function createGalleryCache(): GalleryScanCache {
  return {
    stage: new Uint8Array(LAST_TICK + 1),
    stageSince: createInt16Series(),
    lastVisible: createInt16Series(),
    firstVisible: -1,
  };
}

function writeContiguous(arr: Int16Array, k: number, active: boolean): void {
  arr[k] = active ? (k > 0 && arr[k - 1]! >= 0 ? arr[k - 1]! : k) : -1;
}

function clampTick(tick: number): number {
  if (!Number.isFinite(tick)) return 0;
  const r = Math.round(tick);
  if (r <= 0) return 0;
  if (r >= LAST_TICK) return LAST_TICK;
  return r;
}

function causalTick(tickOrNeg: number | null | undefined, t: number): number | null {
  if (tickOrNeg === null || tickOrNeg === undefined || !Number.isFinite(tickOrNeg)) return null;
  if (tickOrNeg < 0 || tickOrNeg > t) return null;
  return tickOrNeg;
}

function eventSince(run: Run, kind: EventName, zone: Zone, t: number): number | null {
  const evs = run.events;
  for (let i = 0; i < evs.length; i++) {
    const e = evs[i]!;
    if (e.tick > t) break;
    if (e.kind === kind && e.zone === zone) return e.tick;
  }
  return null;
}

function damageSince(run: Run, zone: Zone, dmg: Damage, t: number): number | null {
  if (dmg === 'lost') return eventSince(run, 'lost', zone, t);
  if (dmg === 'repairable') return eventSince(run, 'repairable', zone, t);
  return null;
}

function ensureScanned(
  run: Run,
  tel: RunTelemetry | undefined,
  hasGallery: boolean,
  t: number,
): RunScanCache | null {
  if (!tel) return null;
  let c = scanCacheByRun.get(run);
  if (!c) {
    const srv = tel.service;
    c = {
      scannedUpTo: -1,
      galleryScannedUpTo: -1,
      breachSince: createInt16Series(),
      roofOpenSince: createInt16Series(),
      pumpSince: srv ? createInt16Series() : null,
      cityWaterSince: srv ? createInt16Series() : null,
      galleries: null,
    };
    scanCacheByRun.set(run, c);
  }
  if (t > c.scannedUpTo) {
    const srv = tel.service;
    for (let k = c.scannedUpTo + 1; k <= t; k++) {
      writeContiguous(c.breachSince, k, tel.breach[k]! > 0);
      writeContiguous(c.roofOpenSince, k, roofOpening(run, k) > 0);
      if (srv && c.pumpSince && c.cityWaterSince) {
        writeContiguous(c.pumpSince, k, srv.delivery[k]! > 0);
        writeContiguous(c.cityWaterSince, k, cityWater(srv.response[k]!, fadeAtDawn(k)) > 0);
      }
    }
    c.scannedUpTo = t;
  }
  if (hasGallery) {
    if (!c.galleries) {
      c.galleries = {
        foyer: createGalleryCache(),
        vestibule: createGalleryCache(),
        dance: createGalleryCache(),
      };
    }
    if (t > c.galleryScannedUpTo) {
      for (let k = c.galleryScannedUpTo + 1; k <= t; k++) {
        for (const room of galleryViews) {
          const gc = c.galleries[room];
          const g = galleryAt(run, room, k);
          let st: number;
          if (roomFireVisible(g)) {
            if (gc.firstVisible < 0) gc.firstVisible = k;
            gc.lastVisible[k] = k;
            st = g.glow > SUSTAINED_FLAME ? ROOM_FLAME_STAGE.sustained : ROOM_FLAME_STAGE.weak;
          } else {
            const prevLast = k > 0 ? gc.lastVisible[k - 1]! : -1;
            gc.lastVisible[k] = prevLast;
            st = prevLast >= 0 ? ROOM_FLAME_STAGE.past : ROOM_FLAME_STAGE.none;
          }
          gc.stage[k] = st;
          gc.stageSince[k] =
            st === ROOM_FLAME_STAGE.none
              ? -1
              : k > 0 && gc.stage[k - 1] === st
                ? gc.stageSince[k - 1]!
                : k;
        }
      }
      c.galleryScannedUpTo = t;
    }
  }
  return c;
}

function mkReading(kind: SignalKind, value: number, since: number | null): SignalReading {
  return Object.freeze({ kind, value, since });
}

function mkPlaceReading(
  source: PlaceSource,
  available: boolean,
  readings: SignalReading[],
): PlaceReading {
  return Object.freeze({ source, available, readings: Object.freeze(readings) });
}

function flameStageAndSince(
  gc: GalleryScanCache | undefined,
  t: number,
): { stage: number; since: number | null } {
  if (!gc) return { stage: ROOM_FLAME_STAGE.none, since: null };
  const stage = gc.stage[t]!;
  return { stage, since: stage === ROOM_FLAME_STAGE.none ? null : causalTick(gc.stageSince[t], t) };
}

interface SideSnapshot {
  readonly run: Run;
  readonly t: number;
  readonly tel: RunTelemetry | undefined;
  readonly scan: RunScanCache | null;
  readonly hasService: boolean;
  readonly hasGallery: boolean;
  readonly frame: ReturnType<Run['at']>;
  readonly inst: ReturnType<typeof instrument>;
  readonly burn: number;
  readonly openRoof: number;
  readonly openRoofSince: number | null;
  readonly galleries: Partial<Record<Gallery, GalleryReading>>;
}

function snapshotSide(run: Run, t: number): SideSnapshot {
  const frame = run.at(t);
  const inst = instrument(run, t);
  const tel = getRunTelemetry(run);
  const isPeriod = Boolean(run.input?.period);
  const hasService = isPeriod && Boolean(tel?.service);
  const hasGallery = isPeriod && Boolean(tel);
  const scan = ensureScanned(run, tel, hasGallery, t);
  const th = thermalReading({ run, frame, phase: t / 30, scale: 1 });
  const openRoof = roofOpening(run, t);
  const openRoofSince = openRoof > 0 ? causalTick(scan?.roofOpenSince[t], t) : null;
  const galleries: Partial<Record<Gallery, GalleryReading>> = {};
  if (hasGallery) {
    galleries.foyer = galleryAt(run, 'foyer', t);
    galleries.vestibule = galleryAt(run, 'vestibule', t);
    galleries.dance = galleryAt(run, 'dance', t);
  }
  return {
    run,
    t,
    tel,
    scan,
    hasService,
    hasGallery,
    frame,
    inst,
    burn: th.burn,
    openRoof,
    openRoofSince,
    galleries,
  };
}

function buildPlaceReading(side: SideSnapshot, place: PlaceKey): PlaceReading {
  const { run, t, tel, scan, hasService, hasGallery, frame, inst, burn, openRoof, openRoofSince } = side;
  const zStage = frame.zones.stage;
  const zHall = frame.zones.hall;
  const zRoof = frame.zones.roof;
  const srv = tel?.service;

  const rStageDmg = mkReading('stage_roof_damage', DAMAGE_STAGE[zStage.damage], damageSince(run, 'stage', zStage.damage, t));
  const rHallDmg = mkReading('hall_damage', DAMAGE_STAGE[zHall.damage], damageSince(run, 'hall', zHall.damage, t));
  const rRoofDmg = mkReading('hall_roof_damage', DAMAGE_STAGE[zRoof.damage], damageSince(run, 'roof', zRoof.damage, t));
  const rStageFire = mkReading('stage_fire', inst.fire, null);
  const rStageHeat = mkReading('stage_heat', zStage.heat, null);
  const rStageSmoke = mkReading('stage_smoke', zStage.smoke, null);
  const rHallHeat = mkReading('hall_heat', zHall.heat, null);
  const rHallSmoke = mkReading('hall_smoke', zHall.smoke, null);
  const rRoofHeat = mkReading('roof_heat', zRoof.heat, null);
  const rRoofSmoke = mkReading('roof_smoke', zRoof.smoke, null);
  const rRoofOpen = mkReading('roof_opening', openRoof, openRoofSince);

  switch (place) {
    case 'house':
      return mkPlaceReading('hall', true, [
        rHallDmg,
        mkReading('hall_burn', burn, null),
        rHallHeat,
        rHallSmoke,
      ]);

    case 'guide':
      return mkPlaceReading('gate', true, [
        mkReading('curtain_jammed', frame.jammed ? 1 : 0, frame.jammed ? eventSince(run, 'jam', 'stage', t) : null),
        mkReading('curtain_gap', frame.gapM, null),
        mkReading('fabric_breach', inst.breach, inst.breach > 0 ? causalTick(scan?.breachSince[t], t) : null),
        mkReading('chalk_mark', causalTick(run.markTick, t) !== null ? 1 : 0, causalTick(run.markTick, t)),
        mkReading('fabric_char', inst.stageFabric, null),
      ]);

    case 'stage':
      return mkPlaceReading('stage', true, [rStageDmg, rStageFire, rStageHeat, rStageSmoke]);

    case 'box': {
      const smokeTick = causalTick(run.smokeTick, t);
      return mkPlaceReading('box_probe', true, [
        mkReading('box_smoke_alert', smokeTick !== null ? 1 : 0, smokeTick),
        mkReading('box_probe', inst.box, null),
        rHallHeat,
        rHallSmoke,
      ]);
    }

    case 'bird':
      return mkPlaceReading('roof', true, [rRoofDmg, rRoofOpen, rHallDmg, rRoofHeat]);

    case 'store':
      return mkPlaceReading('service_fuel', hasService, [
        ...(hasService && srv ? [mkReading('fuel_remaining', srv.fuel[t]!, null)] : []),
        rStageFire,
        rStageHeat,
      ]);

    case 'water':
      return mkPlaceReading('service_pump', hasService, [
        ...(hasService && srv
          ? [
              mkReading('pump_delivery', srv.delivery[t]!, srv.delivery[t]! > 0 ? causalTick(scan?.pumpSince?.[t], t) : null),
              mkReading('water_reserve', srv.reserve[t]!, null),
            ]
          : []),
        rStageFire,
      ]);

    case 'attic':
      return mkPlaceReading('roof', true, [rRoofDmg, rRoofOpen, rRoofHeat, rRoofSmoke]);

    case 'doors':
      return mkPlaceReading('hall', true, [rHallDmg, rHallHeat, rHallSmoke]);

    case 'foyer':
    case 'vestibule':
    case 'dance': {
      const src: PlaceSource =
        place === 'foyer' ? 'gallery_foyer' : place === 'vestibule' ? 'gallery_vestibule' : 'gallery_dance';
      const g = side.galleries[place];
      if (!hasGallery || !g) return mkPlaceReading(src, false, []);
      const fl = flameStageAndSince(scan?.galleries?.[place], t);
      return mkPlaceReading(src, true, [
        mkReading('room_damage', g.lost !== null ? 1 : 0, g.lost),
        mkReading('room_flame', fl.stage, fl.since),
        mkReading('room_glow', g.glow, null),
        mkReading('room_smoke_alert', g.arrived !== null ? 1 : 0, g.arrived),
        mkReading('room_heat', g.heat, null),
        mkReading('room_smoke', g.smoke, null),
        mkReading('room_soot', g.soot, null),
      ]);
    }

    case 'backstage':
      return mkPlaceReading('stage', true, [
        rStageDmg,
        rStageFire,
        ...(hasService && srv ? [mkReading('fuel_remaining', srv.fuel[t]!, null)] : []),
        rStageSmoke,
      ]);

    case 'street': {
      const g = side.galleries.foyer;
      if (!hasGallery || !g) return mkPlaceReading('gallery_foyer', false, []);
      const fl = flameStageAndSince(scan?.galleries?.foyer, t);
      const cw = hasService && srv ? cityWater(srv.response[t]!, fadeAtDawn(t)) : 0;
      return mkPlaceReading('gallery_foyer', true, [
        mkReading('room_damage', g.lost !== null ? 1 : 0, g.lost),
        mkReading('room_flame', fl.stage, fl.since),
        mkReading('room_smoke_alert', g.arrived !== null ? 1 : 0, g.arrived),
        mkReading('room_heat', g.heat, null),
        mkReading('room_soot', g.soot, null),
        ...(hasService && srv
          ? [mkReading('city_water', cw, cw > 0 ? causalTick(scan?.cityWaterSince?.[t], t) : null)]
          : []),
      ]);
    }

    case 'court':
      return mkPlaceReading('both_roofs', true, [rRoofDmg, rStageDmg, rRoofOpen, rStageFire, rRoofHeat]);
  }
}

function pickReason(
  place: PlaceKey,
  a: PlaceReading,
  b: PlaceReading,
  diffAllowed: DiffPredicate,
): SignalKind | null {
  if (place === 'court') {
    const hA = findReading(a, 'hall_roof_damage');
    const hB = findReading(b, 'hall_roof_damage');
    const sA = findReading(a, 'stage_roof_damage');
    const sB = findReading(b, 'stage_roof_damage');
    const hallLostDiff = Boolean(hA && hB && (hA.value === DAMAGE_STAGE.lost) !== (hB.value === DAMAGE_STAGE.lost));
    const stageLostDiff = Boolean(sA && sB && (sA.value === DAMAGE_STAGE.lost) !== (sB.value === DAMAGE_STAGE.lost));
    if (hallLostDiff) return 'hall_roof_damage';
    if (stageLostDiff) return 'stage_roof_damage';
  }
  const len = a.readings.length;
  for (let i = 0; i < len; i++) {
    const ra = a.readings[i]!;
    const rb = findReading(b, ra.kind);
    if (diffAllowed(place, ra.kind, ra, rb)) return ra.kind;
  }
  return null;
}

function pickWhere(
  place: PlaceKey,
  reason: SignalKind | null,
  a: PlaceReading,
  b: PlaceReading,
  isNight: boolean,
  diffAllowed: DiffPredicate,
): Viewpoint {
  if (!isNight) return place;
  if (place === 'court') {
    const sDmgA = findReading(a, 'stage_roof_damage');
    const sDmgB = findReading(b, 'stage_roof_damage');
    const hDmgA = findReading(a, 'hall_roof_damage');
    const hDmgB = findReading(b, 'hall_roof_damage');
    const sLostDiff = Boolean(sDmgA && sDmgB && (sDmgA.value === DAMAGE_STAGE.lost) !== (sDmgB.value === DAMAGE_STAGE.lost));
    const hLostDiff = Boolean(hDmgA && hDmgB && (hDmgA.value === DAMAGE_STAGE.lost) !== (hDmgB.value === DAMAGE_STAGE.lost));
    if (sLostDiff && !hLostDiff) return 'court5';
    if (hLostDiff && !sLostDiff) return 'court6';
    if (sLostDiff && hLostDiff) return 'court2';
    const sDiff =
      diffAllowed('court', 'stage_roof_damage', sDmgA, sDmgB) ||
      reason === 'stage_roof_damage' ||
      reason === 'stage_fire';
    const hDiff =
      diffAllowed('court', 'hall_roof_damage', hDmgA, hDmgB) ||
      diffAllowed('court', 'roof_opening', findReading(a, 'roof_opening'), findReading(b, 'roof_opening')) ||
      diffAllowed('court', 'roof_heat', findReading(a, 'roof_heat'), findReading(b, 'roof_heat'));
    if (sDiff && !hDiff) return 'court5';
    if (hDiff && !sDiff) return 'court6';
    if (sDiff && hDiff) return 'court2';
    return 'court';
  }
  if (place === 'backstage') {
    return reason === 'fuel_remaining' ? 'backstage2' : 'backstage';
  }
  if (place === 'street') {
    return reason === 'city_water' ? 'street4' : 'street';
  }
  return place;
}

function lossTickIfAsymmetric(
  sig: PlaceSignal,
  kind: SignalKind,
  lostVal: number,
): number | null {
  const ra = findReading(sig.a, kind);
  const rb = findReading(sig.b, kind);
  if (!ra || !rb) return null;
  const aLost = ra.value === lostVal;
  const bLost = rb.value === lostVal;
  if (aLost === bLost) return null;
  return (aLost ? ra.since : rb.since) ?? -1;
}

const TIER4_ORDER: readonly PlaceKey[] = Object.freeze([
  'attic',
  'box',
  'stage',
  'house',
  'foyer',
  'dance',
  'vestibule',
  'guide',
  'water',
  'store',
  'doors',
  'bird',
  'court',
  'street',
  'backstage',
]);

function pickFocus(
  places: Record<PlaceKey, PlaceSignal>,
  isNight: boolean,
  diffAllowed: DiffPredicate,
): PlaceKey | null {
  const allowed: readonly PlaceKey[] = isNight ? viewpoints : mainViews;
  const has = (k: PlaceKey) => allowed.includes(k) && places[k].reason !== null;

  // Tier 1: asymmetric structural support loss (pick the most recently occurring loss).
  const tier1Candidates: Array<{ key: PlaceKey; since: number; tie: number }> = [];
  if (has('court')) {
    const hSince = lossTickIfAsymmetric(places.court, 'hall_roof_damage', DAMAGE_STAGE.lost);
    const sSince = lossTickIfAsymmetric(places.court, 'stage_roof_damage', DAMAGE_STAGE.lost);
    const best = Math.max(hSince ?? -2, sSince ?? -2);
    if (best >= -1) tier1Candidates.push({ key: 'court', since: best, tie: 0 });
  }
  if (has('house')) {
    const since = lossTickIfAsymmetric(places.house, 'hall_damage', DAMAGE_STAGE.lost);
    if (since !== null) tier1Candidates.push({ key: 'house', since, tie: 1 });
  }
  if (has('foyer')) {
    const since = lossTickIfAsymmetric(places.foyer, 'room_damage', 1);
    if (since !== null) tier1Candidates.push({ key: 'foyer', since, tie: 2 });
  }
  if (tier1Candidates.length > 0) {
    tier1Candidates.sort((x, y) => y.since - x.since || x.tie - y.tie);
    return tier1Candidates[0]!.key;
  }

  // Tier 2: active open fire divergence.
  if (has('foyer')) {
    const rfA = findReading(places.foyer.a, 'room_flame');
    const rfB = findReading(places.foyer.b, 'room_flame');
    const fa = rfA?.value ?? 0;
    const fb = rfB?.value ?? 0;
    if (
      (fa === ROOM_FLAME_STAGE.sustained) !== (fb === ROOM_FLAME_STAGE.sustained) &&
      diffAllowed('foyer', 'room_flame', rfA, rfB)
    ) {
      return 'foyer';
    }
  }
  if (has('stage')) {
    const fa = findReading(places.stage.a, 'stage_fire')?.value ?? 0;
    const fb = findReading(places.stage.b, 'stage_fire')?.value ?? 0;
    if (Math.abs(fb - fa) >= 0.25) {
      if (isNight && has('backstage') && places.backstage.reason === 'stage_fire') {
        return 'backstage';
      }
      return 'stage';
    }
  }
  for (const room of ['vestibule', 'dance'] as const) {
    if (!has(room)) continue;
    const rfA = findReading(places[room].a, 'room_flame');
    const rfB = findReading(places[room].b, 'room_flame');
    const fa = rfA?.value ?? 0;
    const fb = rfB?.value ?? 0;
    const da = findReading(places[room].a, 'room_damage')?.value ?? 0;
    const db = findReading(places[room].b, 'room_damage')?.value ?? 0;
    const flameDiff =
      (fa === ROOM_FLAME_STAGE.sustained) !== (fb === ROOM_FLAME_STAGE.sustained) &&
      diffAllowed(room, 'room_flame', rfA, rfB);
    if (flameDiff || da !== db) {
      return room;
    }
  }
  if (has('house')) {
    const ba = findReading(places.house.a, 'hall_burn')?.value ?? 0;
    const bb = findReading(places.house.b, 'hall_burn')?.value ?? 0;
    if (Math.abs(bb - ba) >= 0.20) return 'house';
  }

  // Tier 3: concrete mechanism / protective work & threshold alerts.
  if (
    has('guide') &&
    ['curtain_jammed', 'curtain_gap', 'fabric_breach', 'chalk_mark'].includes(places.guide.reason!)
  ) {
    return 'guide';
  }
  if (has('water') && ['pump_delivery', 'water_reserve'].includes(places.water.reason!)) {
    return 'water';
  }
  if (has('store') && places.store.reason === 'fuel_remaining') {
    return 'store';
  }
  if (has('box') && places.box.reason === 'box_smoke_alert') {
    return 'box';
  }
  for (const room of ['foyer', 'dance', 'vestibule'] as const) {
    if (has(room) && ['room_flame', 'room_damage', 'room_smoke_alert'].includes(places[room].reason!)) {
      return room;
    }
  }
  if (
    has('attic') &&
    ['hall_roof_damage', 'roof_opening', 'roof_heat'].includes(places.attic.reason!)
  ) {
    return 'attic';
  }

  // Tier 4: deterministic specificity order.
  for (const key of TIER4_ORDER) {
    if (
      key === 'stage' &&
      isNight &&
      has('stage') &&
      has('backstage') &&
      places.backstage.reason === 'stage_fire'
    ) {
      return 'backstage';
    }
    if (has(key)) return key;
  }
  return null;
}

/**
 * Pure, causal visible-flame history for an adjoining gallery up to `tick`
 * (clamped/rounded identically to `Run.at`).
 *
 * Uses the actual `roomFireVisible` predicate from `sim/gallerySignal` and
 * `g.ignited` / `g.brightest` from `sim/galleries`. Returns `null` when the
 * gallery source is unavailable on `run` (e.g. legacy non-period Run or stub).
 */
export function roomFlameHistory(
  run: Run,
  place: GalleryPlace,
  tick: number,
): RoomFlameHistory | null {
  if (!run.input?.period) return null;
  if (place !== 'foyer' && place !== 'vestibule' && place !== 'dance') return null;
  const tel = getRunTelemetry(run);
  if (!tel) return null;
  const t = clampTick(tick);
  const scan = ensureScanned(run, tel, true, t);
  const gc = scan?.galleries?.[place];
  if (!gc) return null;
  const g = galleryAt(run, place, t);
  return Object.freeze({
    firstVisible: causalTick(gc.firstVisible, t),
    firstSustained: causalTick(g.ignited, t),
    brightest: causalTick(g.brightest, t),
    lastVisible: causalTick(gc.lastVisible[t], t),
  });
}

function buildAtlasFrame(base: Run, choice: Run, tick: number, steady: boolean): AtlasFrame {
  const t = clampTick(tick);
  const isNight = Boolean(base.input?.period && choice.input?.period);
  const sideA = snapshotSide(base, t);
  const sideB = snapshotSide(choice, t);
  const diffAllowed: DiffPredicate = steady
    ? (place, kind, ra, rb) => isSteadyDiff(sideA, sideB, place, kind, ra, rb)
    : (_place, kind, ra, rb) => hasSignificantDiff(kind, ra, rb);

  const places = {} as Record<PlaceKey, PlaceSignal>;
  for (const place of viewpoints) {
    const a = buildPlaceReading(sideA, place);
    const b = buildPlaceReading(sideB, place);
    const reason = pickReason(place, a, b, diffAllowed);
    const where = pickWhere(place, reason, a, b, isNight, diffAllowed);
    places[place] = Object.freeze({ a, b, reason, where });
  }

  const focus = pickFocus(places, isNight, diffAllowed);
  return Object.freeze({
    tick: t,
    places: Object.freeze(places),
    focus,
  });
}

/**
 * Extract paired, causal, spoiler-free atlas signals across all 15 theatre viewpoints
 * for `base` (side A) and `choice` (side B) at `tick` (clamped/rounded identically to `Run.at`).
 *
 * - Symmetric under swapping `base` and `choice` (`focus`, `reason`, and `where` unchanged).
 * - Returns `focus: null` and all `reason: null` for physically identical runs.
 * - Never reads future ticks/events (`since <= tick` strictly) even after rewinding from 1800.
 * - Zero mutations, deeply frozen result, zero Three.js/DOM imports.
 */
export function atlasSignals(base: Run, choice: Run, tick: number): AtlasFrame {
  return buildAtlasFrame(base, choice, tick, false);
}

/**
 * Stabilized recommendation wrapper over the exact same raw readings as `atlasSignals`.
 *
 * - Returns `null` when either `Run` is non-period or lacks complete simulation/service telemetry
 *   (strictly distinct from a valid empty-focus comparison frame).
 * - Leaves every raw reading (`a`, `b`, `value`, `since`) bit-for-bit identical to `atlasSignals`.
 * - Suppresses fragile borderline recommendation blips (weak smoke/probe flags, marginal flame
 *   transitions, and marginal intact<->repairable stage flips) unless supported by a clear physical
 *   gap OR sustained over the last 6 causal ticks (`[t-5..t]`), recomputing `reason`, `where`, and `focus`.
 * - Preserves 0-tick immediacy for structural support loss (`lost`), room collapse (`room_damage`),
 *   curtain jamming/gap/chalk mark, active clearly distinguishable fire, pump/reserve/fuel, and roof opening.
 */
export function steadyAtlas(base: Run, choice: Run, tick: number): AtlasFrame | null {
  if (!base?.input?.period || !choice?.input?.period) return null;
  if (!hasCompleteTelemetry(getRunTelemetry(base)) || !hasCompleteTelemetry(getRunTelemetry(choice))) {
    return null;
  }
  return buildAtlasFrame(base, choice, tick, true);
}
