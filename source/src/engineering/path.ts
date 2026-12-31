/**
 * THE THIRD KNOCK · P6 Live Quantitative Tracer Path Instrument (src/engineering/path.ts).
 * Contract version: le-peletier/1.
 *
 * Longitudinal copperplate engraving showing the actual per-tick integrated
 * tracer transfers inside the 3-compartment teaching model:
 *   emit -> stage -> hall <-> roof, exhaust (stage/roof vents) vs deposit (all zones),
 *   plus the three stored compartment amounts, the SEPARATE delayed box probe
 *   observer (distinct circular reticle, non-conserved), and a clearly separated
 *   thermal/damage summary badge.
 *
 * Transparent engraving on caller's #f1e4c8 warm paper (DPR transform supplied
 * by caller). Zero DOM globals, zero Path2D, zero simulation work on draw,
 * zero side effects on caller state. Normalized tracer units only — never fire
 * safety, CFD, historical calibration, acoustic evidence, or particle motion.
 */
import { LAST_TICK, type Damage, type Run, type Zone } from '../contracts/index';
import { BOX_SMOKE_THRESHOLD, FPS, getRunTelemetry } from '../sim/index';
import { instrument } from './instrument';
import { SECTION_PALETTE, drawCopperplateHatch, type SectionLang } from './section';

const FONT_STACK = 'Georgia, "Times New Roman", serif';
const MONO_STACK = '"Courier New", Consolas, monospace';
const PATH_AMBER = '#8c5319';

/** Fixed printed flow scale across all ticks and runs (normalized tracer units / model s). */
export const PATH_FLOW_SCALE_MAX = 0.25;

/** Fixed printed compartment storage scale across all ticks and runs (normalized tracer units). */
export const PATH_MASS_SCALE_MAX = 3.0;

/** Zero threshold below which no directional arrow shaft is drawn (prevents invented flow). */
const ZERO_EPS = 1e-12;

/** Directional tracer transfer rates or per-tick amounts (normalized tracer units). */
export interface PathTransfers {
  readonly emit: number;
  readonly stageToHall: number;
  readonly hallToRoof: number;
  readonly roofToHall: number;
  readonly exhaustStage: number;
  readonly exhaustRoof: number;
  readonly depositStage: number;
  readonly depositHall: number;
  readonly depositRoof: number;
  readonly exhaustTotal: number;
  readonly depositTotal: number;
}

/**
 * Typed O(1) snapshot returned by `pathSample(run, tick)`.
 * Reads WeakMap telemetry registered by `simulate()` without re-simulating.
 */
export interface PathSample {
  readonly tick: number;
  readonly timeSec: number;
  /** True when exact per-tick transfer telemetry was available for this Run. */
  readonly hasTelemetry: boolean;
  /** Exact integrated normalized tracer transfers during this single tick (0 at tick 0). */
  readonly perTick: Readonly<PathTransfers>;
  /** Equivalent instantaneous transfer rate per model second (`perTick * FPS`). */
  readonly ratePerSec: Readonly<PathTransfers>;
  /** Post-step stored normalized tracer amounts inside each compartment. */
  readonly stored: Readonly<{
    readonly stage: number;
    readonly hall: number;
    readonly roof: number;
    readonly total: number;
  }>;
  /** Cumulative conservation accounting from tick 0 through this tick. */
  readonly cumulative: Readonly<{
    readonly emitted: number;
    readonly inside: number;
    readonly removed: number;
    readonly exhausted: number;
    readonly deposited: number;
    /** `emitted - (inside + removed)`. */
    readonly residual: number;
  }>;
  /** Single-tick per-zone mass balance residual (`deltaMass - (in - out)`), 0 at tick 0. */
  readonly zoneResidual: Readonly<{
    readonly stage: number;
    readonly hall: number;
    readonly roof: number;
  }>;
  /**
   * Separate 3-stage Erlang delayed observer at SITE.boxProbe.
   * Explicitly NOT part of the conserved compartment balance.
   */
  readonly observer: Readonly<{
    readonly boxConc: number;
    readonly threshold: number;
    readonly detected: boolean;
    readonly smokeTick: number | null;
    readonly isConservedTransfer: false;
  }>;
  /** Barrier geometry state affecting stage -> hall exchange. */
  readonly barrier: Readonly<{
    readonly closure: number;
    readonly gapM: number;
    readonly openM2: number;
    readonly breach: number;
    readonly effectiveM2: number;
    readonly jammed: boolean;
  }>;
  /** Separate thermal/damage model state (distinct from tracer smoke transport). */
  readonly thermalSeparate: Readonly<{
    readonly fire: number;
    readonly heat: Readonly<Record<Zone, number>>;
    readonly dose: Readonly<Record<Zone, number>>;
    readonly damage: Readonly<Record<Zone, Damage>>;
    readonly contained: boolean;
  }>;
  /** Consistent printed scale limits and saturation indicators for this tick. */
  readonly scale: Readonly<{
    readonly flowMaxPerSec: number;
    readonly massMax: number;
    readonly flowSaturated: boolean;
    readonly massSaturated: boolean;
  }>;
}

export interface PathRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface PathLayout {
  readonly width: number;
  readonly height: number;
  readonly compact: boolean;
  readonly headerH: number;
  readonly footerY: number;
  readonly footerH: number;
  readonly stage: PathRect;
  readonly roof: PathRect;
  readonly hall: PathRect;
  readonly barrierX: number;
  readonly conduitX0: number;
  readonly conduitX1: number;
  readonly conduitY: number;
  readonly observerCx: number;
  readonly observerCy: number;
  readonly observerR: number;
}

const ZERO_TRANSFERS: Readonly<PathTransfers> = Object.freeze({
  emit: 0,
  stageToHall: 0,
  hallToRoof: 0,
  roofToHall: 0,
  exhaustStage: 0,
  exhaustRoof: 0,
  depositStage: 0,
  depositHall: 0,
  depositRoof: 0,
  exhaustTotal: 0,
  depositTotal: 0,
});

function clampTick(tick: number): number {
  if (!Number.isFinite(tick)) return 0;
  const r = Math.round(tick);
  if (r <= 0) return 0;
  if (r >= LAST_TICK) return LAST_TICK;
  return r;
}

function fmt(n: number, digits = 3): string {
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n) < 5e-13) return (0).toFixed(digits);
  return n.toFixed(digits);
}

function dmgShort(d: Damage, lang: SectionLang): string {
  if (lang === 'ru') {
    if (d === 'intact') return 'Ц';
    if (d === 'repairable') return 'Р';
    return 'У';
  }
  if (d === 'intact') return 'I';
  if (d === 'repairable') return 'R';
  return 'L';
}

function dmgWord(d: Damage, lang: SectionLang): string {
  if (lang === 'ru') {
    if (d === 'intact') return 'цело';
    if (d === 'repairable') return 'ремонт';
    return 'утрачено';
  }
  return d === 'repairable' ? 'repair' : d;
}

/**
 * Pure O(1) snapshot of tracer transport, stored amounts, delayed observer,
 * and separate thermal/damage state at `tick`. Never re-simulates.
 */
export function pathSample(run: Run, tick: number): PathSample {
  const t = clampTick(tick);
  const f = run.at(t);
  const inst = instrument(run, t);
  const tel = getRunTelemetry(run);

  let perTick: Readonly<PathTransfers> = ZERO_TRANSFERS;
  let ratePerSec: Readonly<PathTransfers> = ZERO_TRANSFERS;
  let massStage = 0;
  let massHall = 0;
  let massRoof = 0;
  let cumExhaust = 0;
  let cumDeposit = f.balance.removed;
  let resStage = 0;
  let resHall = 0;
  let resRoof = 0;
  let hasTelemetry = false;

  if (tel) {
    hasTelemetry = true;
    const emit = tel.emit[t]!;
    const stageToHall = tel.stageToHall[t]!;
    const hallToRoof = tel.hallToRoof[t]!;
    const roofToHall = tel.roofToHall[t]!;
    const exhaustStage = tel.exhaustStage[t]!;
    const exhaustRoof = tel.exhaustRoof[t]!;
    const depositStage = tel.depositStage[t]!;
    const depositHall = tel.depositHall[t]!;
    const depositRoof = tel.depositRoof[t]!;
    const exhaustTotal = exhaustStage + exhaustRoof;
    const depositTotal = depositStage + depositHall + depositRoof;

    perTick = Object.freeze({
      emit,
      stageToHall,
      hallToRoof,
      roofToHall,
      exhaustStage,
      exhaustRoof,
      depositStage,
      depositHall,
      depositRoof,
      exhaustTotal,
      depositTotal,
    });
    ratePerSec = Object.freeze({
      emit: emit * FPS,
      stageToHall: stageToHall * FPS,
      hallToRoof: hallToRoof * FPS,
      roofToHall: roofToHall * FPS,
      exhaustStage: exhaustStage * FPS,
      exhaustRoof: exhaustRoof * FPS,
      depositStage: depositStage * FPS,
      depositHall: depositHall * FPS,
      depositRoof: depositRoof * FPS,
      exhaustTotal: exhaustTotal * FPS,
      depositTotal: depositTotal * FPS,
    });

    massStage = tel.massStage[t]!;
    massHall = tel.massHall[t]!;
    massRoof = tel.massRoof[t]!;
    cumExhaust = tel.cumExhaust[t]!;
    cumDeposit = tel.cumDeposit[t]!;

    if (t > 0) {
      const dStage = massStage - tel.massStage[t - 1]!;
      const dHall = massHall - tel.massHall[t - 1]!;
      const dRoof = massRoof - tel.massRoof[t - 1]!;
      resStage = dStage - (emit - stageToHall - exhaustStage - depositStage);
      resHall = dHall - (stageToHall - hallToRoof + roofToHall - depositHall);
      resRoof = dRoof - (hallToRoof - roofToHall - exhaustRoof - depositRoof);
    }
  }

  const maxRate = Math.max(
    ratePerSec.emit,
    ratePerSec.stageToHall,
    ratePerSec.hallToRoof,
    ratePerSec.roofToHall,
    ratePerSec.exhaustStage,
    ratePerSec.exhaustRoof,
    ratePerSec.depositStage,
    ratePerSec.depositHall,
    ratePerSec.depositRoof,
  );
  const maxMass = Math.max(massStage, massHall, massRoof);
  const storedTotal = hasTelemetry ? massStage + massHall + massRoof : f.balance.inside;

  return Object.freeze({
    tick: t,
    timeSec: t / FPS,
    hasTelemetry,
    perTick,
    ratePerSec,
    stored: Object.freeze({
      stage: massStage,
      hall: massHall,
      roof: massRoof,
      total: storedTotal,
    }),
    cumulative: Object.freeze({
      emitted: f.balance.emitted,
      inside: f.balance.inside,
      removed: f.balance.removed,
      exhausted: cumExhaust,
      deposited: cumDeposit,
      residual: f.balance.emitted - (f.balance.inside + f.balance.removed),
    }),
    zoneResidual: Object.freeze({
      stage: resStage,
      hall: resHall,
      roof: resRoof,
    }),
    observer: Object.freeze({
      boxConc: inst.box,
      threshold: BOX_SMOKE_THRESHOLD,
      detected: run.smokeTick !== null && t >= run.smokeTick,
      smokeTick: run.smokeTick,
      isConservedTransfer: false,
    }),
    barrier: Object.freeze({
      closure: f.closure,
      gapM: f.gapM,
      openM2: f.openM2,
      breach: inst.breach,
      effectiveM2: inst.effectiveM2,
      jammed: f.jammed,
    }),
    thermalSeparate: Object.freeze({
      fire: inst.fire,
      heat: Object.freeze({
        stage: f.zones.stage.heat,
        hall: f.zones.hall.heat,
        roof: f.zones.roof.heat,
      }),
      dose: Object.freeze({
        stage: f.zones.stage.dose,
        hall: f.zones.hall.dose,
        roof: f.zones.roof.dose,
      }),
      damage: Object.freeze({
        stage: f.zones.stage.damage,
        hall: f.zones.hall.damage,
        roof: f.zones.roof.damage,
      }),
      contained: f.contained,
    }),
    scale: Object.freeze({
      flowMaxPerSec: PATH_FLOW_SCALE_MAX,
      massMax: PATH_MASS_SCALE_MAX,
      flowSaturated: maxRate > PATH_FLOW_SCALE_MAX + 1e-12,
      massSaturated: maxMass > PATH_MASS_SCALE_MAX + 1e-12,
    }),
  });
}

/**
 * Compute deterministic non-overlapping layout coordinates for `320×215` to `640×280` CSS px.
 */
export function computePathLayout(width: number, height: number): PathLayout {
  const w = Math.max(280, width);
  const h = Math.max(190, height);
  const compact = w < 460 || h < 245;

  const padX = compact ? 10 : 16;
  const headerH = compact ? 24 : 30;
  const footerH = compact ? 36 : 42;
  const footerY = h - footerH;

  // Body band holds vents above compartments and deposit ticks below.
  const bodyTop = headerH + (compact ? 22 : 28);
  const bodyBottom = footerY - (compact ? 18 : 24);
  const bodyH = Math.max(76, bodyBottom - bodyTop);

  // Reserve space for: [emit stub] [stage] [conduit] [hall/roof] [observer reticle]
  const emitMargin = compact ? 26 : 52;
  const observerW = compact ? 64 : 112;
  const conduitW = compact ? 38 : 74;
  const availZones = Math.max(130, w - padX * 2 - emitMargin - conduitW - observerW - (compact ? 6 : 14));
  const stageW = Math.round(availZones * 0.45);
  const hallW = Math.max(66, availZones - stageW);

  const stageX = padX + emitMargin;
  const conduitX0 = stageX + stageW;
  const conduitX1 = conduitX0 + conduitW;
  const barrierX = Math.round(conduitX0 + conduitW * 0.36);
  const hallX = conduitX1;

  const gapY = compact ? 24 : 30;
  const roofH = Math.round((bodyH - gapY) * 0.46);
  const hallH = Math.max(36, bodyH - gapY - roofH);
  const roofY = bodyTop;
  const hallY = roofY + roofH + gapY;

  const stageY = bodyTop;
  const stageH = bodyH;

  const observerX0 = hallX + hallW + (compact ? 5 : 14);
  const observerCx = Math.round(observerX0 + observerW * 0.5);
  const observerCy = Math.round(hallY + hallH * 0.45);
  const observerR = compact ? 23 : 30;

  return Object.freeze({
    width: w,
    height: h,
    compact,
    headerH,
    footerY,
    footerH,
    stage: Object.freeze({ x: stageX, y: stageY, w: stageW, h: stageH }),
    roof: Object.freeze({ x: hallX, y: roofY, w: hallW, h: roofH }),
    hall: Object.freeze({ x: hallX, y: hallY, w: hallW, h: hallH }),
    barrierX,
    conduitX0,
    conduitX1,
    conduitY: Math.round(hallY + hallH * 0.45),
    observerCx,
    observerCy,
    observerR,
  });
}

function drawArrowShaftH(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y: number,
  rate: number,
  maxRate: number,
  color: string,
  emphasize: boolean,
): void {
  const dir = x1 >= x0 ? 1 : -1;
  if (rate <= ZERO_EPS) {
    // No invented flow: crisp faint hairline guide only.
    ctx.save();
    ctx.strokeStyle = SECTION_PALETTE.inkSoft;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 0.9;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const sat = rate > maxRate + 1e-12;
  const norm = Math.min(1, rate / maxRate);
  const minW = emphasize ? 2.2 : 1.5;
  const maxW = emphasize ? 9.0 : 5.5;
  const lw = minW + norm * (maxW - minW);
  const headLen = emphasize ? 9 + norm * 3 : 6 + norm * 2.5;
  const headW = Math.max(lw * 0.95, emphasize ? 6.5 : 4.5);
  const tipX = x1 - dir * 1;
  const shaftEndX = tipX - dir * headLen;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(shaftEndX, y);
  ctx.stroke();

  if (emphasize) {
    // Double-ruled engraving outline on the stage -> hall/boxes flow.
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x0, y - lw * 0.5 - 1.5);
    ctx.lineTo(shaftEndX, y - lw * 0.5 - 1.5);
    ctx.moveTo(x0, y + lw * 0.5 + 1.5);
    ctx.lineTo(shaftEndX, y + lw * 0.5 + 1.5);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.moveTo(tipX, y);
  ctx.lineTo(shaftEndX, y - headW);
  ctx.lineTo(shaftEndX, y + headW);
  ctx.closePath();
  ctx.fill();

  if (sat) {
    // Engraved double-chevron saturation cap.
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = 1.1;
    const cx = x0 + dir * 6;
    ctx.beginPath();
    ctx.moveTo(cx - dir * 2.5, y - headW * 0.85);
    ctx.lineTo(cx + dir * 2.5, y);
    ctx.lineTo(cx - dir * 2.5, y + headW * 0.85);
    ctx.stroke();
  }
  ctx.restore();
}

function drawArrowShaftV(
  ctx: CanvasRenderingContext2D,
  x: number,
  y0: number,
  y1: number,
  rate: number,
  maxRate: number,
  color: string,
): void {
  const dir = y1 >= y0 ? 1 : -1;
  if (rate <= ZERO_EPS) {
    ctx.save();
    ctx.strokeStyle = SECTION_PALETTE.inkSoft;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 0.8;
    ctx.setLineDash([2, 2.5]);
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y1);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const sat = rate > maxRate + 1e-12;
  const norm = Math.min(1, rate / maxRate);
  const lw = 1.4 + norm * 4.4;
  const headLen = 5.5 + norm * 2.5;
  const headW = Math.max(lw * 0.9, 4.2);
  const tipY = y1 - dir * 1;
  const shaftEndY = tipY - dir * headLen;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.lineTo(x, shaftEndY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x, tipY);
  ctx.lineTo(x - headW, shaftEndY);
  ctx.lineTo(x + headW, shaftEndY);
  ctx.closePath();
  ctx.fill();

  if (sat) {
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = 1.0;
    const cy = y0 + dir * 4.5;
    ctx.beginPath();
    ctx.moveTo(x - headW * 0.85, cy - dir * 2);
    ctx.lineTo(x, cy + dir * 2);
    ctx.lineTo(x + headW * 0.85, cy - dir * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCompartmentBox(
  ctx: CanvasRenderingContext2D,
  rect: PathRect,
  label: string,
  mass: number,
  massMax: number,
  compact: boolean,
  hasTelemetry: boolean,
  accent: string,
): void {
  const { x, y, w, h } = rect;
  const pad = 2;
  const sat = mass > massMax + 1e-12;
  const headerBandH = compact ? 16 : 19;
  const fillAreaTop = y + headerBandH;
  const fillAreaH = Math.max(8, h - headerBandH - pad);
  const fillFrac = hasTelemetry ? Math.min(1, Math.max(0, mass / massMax)) : 0;

  ctx.save();
  // Engraved frame for compartment
  ctx.strokeStyle = SECTION_PALETTE.ink;
  ctx.lineWidth = 1.25;
  ctx.strokeRect(x, y, w, h);

  // Subtle separator line below the clean title/value header band
  ctx.strokeStyle = SECTION_PALETTE.inkHair;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(x + 2, fillAreaTop);
  ctx.lineTo(x + w - 2, fillAreaTop);
  ctx.stroke();

  // Stored amount bar strictly inside the lower plot bay (never crosses digits!)
  if (fillFrac > 1e-5) {
    const bh = Math.max(1.5, fillAreaH * fillFrac);
    const by = y + h - pad - bh;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + pad, by, w - pad * 2, bh);
    ctx.clip();
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.14;
    ctx.fillRect(x + pad, by, w - pad * 2, bh);
    ctx.globalAlpha = 0.42;
    drawCopperplateHatch(ctx, x + pad, by, w - pad * 2, bh, 5, accent, 0.7);
    ctx.restore();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x + pad, by);
    ctx.lineTo(x + w - pad, by);
    ctx.stroke();
  }

  // Label top-left inside clean header band
  ctx.fillStyle = SECTION_PALETTE.ink;
  ctx.font = `700 ${compact ? 8.5 : 10.5}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 4.5, y + headerBandH * 0.5 + 0.5);

  // Stored value prominently top-right inside clean header band (with saturation mark)
  const valStr = hasTelemetry ? `${sat ? '≥' : ''}${fmt(mass, compact ? 2 : 3)}` : '—';
  ctx.fillStyle = sat ? SECTION_PALETTE.oxblood : SECTION_PALETTE.ink;
  ctx.font = `700 ${compact ? 9.5 : 12.5}px ${MONO_STACK}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(valStr, x + w - 4.5, y + headerBandH * 0.5 + 0.5);

  if (!compact) {
    ctx.fillStyle = SECTION_PALETTE.inkSoft;
    ctx.font = `600 8px ${MONO_STACK}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`/${fmt(massMax, 1)} u`, x + w - 4, y + h - 3);
  }
  ctx.restore();
}

function drawObserverReticle(
  ctx: CanvasRenderingContext2D,
  sample: PathSample,
  L: PathLayout,
  lang: SectionLang,
): void {
  const { observerCx: cx, observerCy: cy, observerR: r, compact } = L;
  const { boxConc, threshold, detected } = sample.observer;
  const color = detected ? SECTION_PALETTE.oxblood : SECTION_PALETTE.ink;

  // Dashed non-conserved sense line connecting Hall wall to circular observer.
  ctx.save();
  ctx.strokeStyle = SECTION_PALETTE.inkSoft;
  ctx.lineWidth = 1.1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(L.hall.x + L.hall.w, cy);
  ctx.lineTo(cx - r - 2, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Outer dashed circle — deliberately distinct geometry from solid zone boxes.
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3;
  ctx.setLineDash([4, 2.5]);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Inner solid hair-ring
  ctx.strokeStyle = SECTION_PALETTE.inkFaint;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3.5, 0, Math.PI * 2);
  ctx.stroke();

  // Arc gauge from 210° to -30° (240° sweep) up to max 1.0 (threshold at 0.25)
  const startA = (135 * Math.PI) / 180;
  const sweep = (270 * Math.PI) / 180;
  const maxDial = 1.0;
  const threshA = startA + Math.min(1, threshold / maxDial) * sweep;
  const valFrac = Math.min(1, Math.max(0, boxConc / maxDial));
  const valA = startA + valFrac * sweep;

  // Track arc
  ctx.strokeStyle = SECTION_PALETTE.inkFaint;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6.5, startA, startA + sweep);
  ctx.stroke();

  // Signal arc
  if (boxConc > 1e-6) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6.5, startA, valA);
    ctx.stroke();
  }

  // Threshold notch (0.25)
  ctx.strokeStyle = SECTION_PALETTE.oxblood;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(threshA) * (r - 10), cy + Math.sin(threshA) * (r - 10));
  ctx.lineTo(cx + Math.cos(threshA) * (r - 2.5), cy + Math.sin(threshA) * (r - 2.5));
  ctx.stroke();

  // Center numeric readout (fits comfortably inside arc inner radius)
  ctx.fillStyle = color;
  ctx.font = `700 ${compact ? 8 : 10.5}px ${MONO_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fmt(boxConc, compact ? 2 : 3), cx, cy - 1);

  if (boxConc > maxDial + 1e-9) {
    ctx.fillStyle = SECTION_PALETTE.oxblood;
    ctx.font = `700 ${compact ? 7 : 8}px ${MONO_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('>', cx + r - (compact ? 2 : 0), cy - r + (compact ? 4 : 5));
  }

  // Detected indicator dot below center value
  if (detected) {
    ctx.fillStyle = SECTION_PALETTE.oxblood;
    ctx.beginPath();
    ctx.arc(cx, cy + (compact ? 8.5 : 11.5), compact ? 2.2 : 3.0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Caption above reticle
  ctx.fillStyle = SECTION_PALETTE.ink;
  ctx.font = `700 ${compact ? 8 : 9.5}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(lang === 'ru' ? 'ЛОЖА · ЗАП.' : 'BOX · DELAY', cx, cy - r - 4);

  // Threshold caption below reticle
  ctx.fillStyle = detected ? SECTION_PALETTE.oxblood : SECTION_PALETTE.inkSoft;
  ctx.font = `600 ${compact ? 7.5 : 8.5}px ${MONO_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(
    detected
      ? lang === 'ru'
        ? `≥${threshold.toFixed(2)} ОБН.`
        : `≥${threshold.toFixed(2)} DET.`
      : `${lang === 'ru' ? 'порог' : 'thr'} ${threshold.toFixed(2)}`,
    cx,
    cy + r + 3,
  );
  ctx.restore();
}

/**
 * Draw the live longitudinal copperplate tracer path plate transparently over warm paper.
 * Does NOT fill background pixels, does NOT allocate simulation state, and preserves
 * caller canvas state via save()/restore().
 */
export function drawPath(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  run: Run,
  tick: number,
  lang: SectionLang,
): void {
  const sample = pathSample(run, tick);
  const L = computePathLayout(width, height);
  const { compact } = L;
  const r = sample.ratePerSec;
  const maxF = sample.scale.flowMaxPerSec;

  ctx.save();

  // Outer fine rule frame (inset so pixel (0,0) stays strictly alpha === 0).
  ctx.strokeStyle = SECTION_PALETTE.inkFaint;
  ctx.lineWidth = 0.9;
  ctx.strokeRect(1.5, 1.5, L.width - 3, L.height - 3);

  // Header strip
  ctx.fillStyle = SECTION_PALETTE.ink;
  ctx.font = `700 ${compact ? 10 : 12.5}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    lang === 'ru'
      ? compact
        ? 'ПУТЬ ТРАССЕРА'
        : 'ПУТЬ МЕЧЕНОГО ВОЗДУХА · ТРАССЕР'
      : compact
        ? 'TRACER PATH'
        : 'MARKED AIR PATH · TRACER',
    compact ? 8 : 14,
    L.headerH * 0.5,
  );

  ctx.fillStyle = SECTION_PALETTE.inkSoft;
  ctx.font = `600 ${compact ? 8.5 : 10}px ${MONO_STACK}`;
  ctx.textAlign = 'right';
  const hdrRight = compact
    ? `t=${sample.timeSec.toFixed(1)}s · ≤${fmt(maxF, 2)} u/s`
    : `t=${sample.timeSec.toFixed(1)} s · ${lang === 'ru' ? 'шкала' : 'scale'} ${fmt(maxF, 2)} u/s`;
  ctx.fillText(hdrRight, L.width - (compact ? 8 : 14), L.headerH * 0.5);

  // Header separator rule
  ctx.strokeStyle = SECTION_PALETTE.inkFaint;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(8, L.headerH);
  ctx.lineTo(L.width - 8, L.headerH);
  ctx.stroke();

  // Compartments (engraved storage gauges)
  drawCompartmentBox(
    ctx,
    L.stage,
    lang === 'ru' ? 'СЦЕНА' : 'STAGE',
    sample.stored.stage,
    sample.scale.massMax,
    compact,
    sample.hasTelemetry,
    SECTION_PALETTE.inkSoft,
  );
  drawCompartmentBox(
    ctx,
    L.roof,
    lang === 'ru' ? 'КРОВЛЯ' : 'ROOF',
    sample.stored.roof,
    sample.scale.massMax,
    compact,
    sample.hasTelemetry,
    SECTION_PALETTE.inkSoft,
  );
  drawCompartmentBox(
    ctx,
    L.hall,
    lang === 'ru' ? 'ЗАЛ' : 'HALL',
    sample.stored.hall,
    sample.scale.massMax,
    compact,
    sample.hasTelemetry,
    PATH_AMBER,
  );

  // Barrier leaf inside Stage -> Hall conduit (drawn as crisp engraved vertical bar,
  // cleanly interrupted around the conduit value label band so nothing crosses text).
  const bx = L.conduitX0 + (compact ? 4 : 8);
  const barTop = L.stage.y + 4;
  const barBot = L.stage.y + L.stage.h - 4;
  const barFullH = barBot - barTop;
  const closedEnd = barTop + Math.max(2, barFullH * sample.barrier.closure);
  const labelGapTop = L.conduitY - (compact ? 17 : 20);
  const labelGapBot = L.conduitY + (compact ? 17 : 19);
  ctx.save();
  ctx.strokeStyle = SECTION_PALETTE.ink;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  if (closedEnd > barTop) {
    const seg1End = Math.min(closedEnd, labelGapTop);
    if (seg1End > barTop) {
      ctx.moveTo(bx, barTop);
      ctx.lineTo(bx, seg1End);
    }
    if (closedEnd > labelGapBot) {
      ctx.moveTo(bx, labelGapBot);
      ctx.lineTo(bx, closedEnd);
    }
  }
  ctx.stroke();
  if (sample.barrier.breach > 0.001) {
    // Burnt breach gap indicator along the upper visible leaf segment
    const by0 = barTop + Math.min(closedEnd - barTop, labelGapTop - barTop) * 0.42;
    const bh = Math.max(4, Math.min(labelGapTop - by0 - 2, barFullH * sample.barrier.breach * 0.6));
    if (bh > 2) {
      ctx.strokeStyle = SECTION_PALETTE.oxblood;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(bx, by0);
      ctx.lineTo(bx, by0 + bh);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.restore();

  // Barrier caption strictly ABOVE the barrier bar top (zero overlap with line)
  ctx.fillStyle = sample.barrier.jammed ? SECTION_PALETTE.oxblood : SECTION_PALETTE.inkSoft;
  ctx.font = `600 ${compact ? 7.2 : 8.5}px ${MONO_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(
    compact
      ? `${sample.barrier.gapM.toFixed(1)}m`
      : `${sample.barrier.jammed ? (lang === 'ru' ? 'КЛИН ' : 'JAM ') : ''}${sample.barrier.gapM.toFixed(1)} ${lang === 'ru' ? 'м' : 'm'}`,
    (L.conduitX0 + L.conduitX1) * 0.5,
    L.stage.y - 3,
  );

  // 1. Source emission into Stage (left margin -> Stage)
  const emitY = L.stage.y + L.stage.h * 0.72;
  drawArrowShaftH(ctx, L.stage.x - (compact ? 22 : 42), L.stage.x, emitY, r.emit, maxF, PATH_AMBER, false);
  ctx.fillStyle = SECTION_PALETTE.ink;
  ctx.font = `700 ${compact ? 7.5 : 8.5}px ${MONO_STACK}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(lang === 'ru' ? 'ОЧАГ' : 'EMIT', L.stage.x - 4, emitY - 6);
  ctx.textBaseline = 'top';
  ctx.fillStyle = r.emit > ZERO_EPS ? SECTION_PALETTE.ink : SECTION_PALETTE.inkSoft;
  ctx.fillText(fmt(r.emit, compact ? 2 : 3), L.stage.x - 4, emitY + 6);

  // 2. EMPHASIZED primary transfer: Stage -> Hall / Boxes
  drawArrowShaftH(
    ctx,
    L.conduitX0,
    L.conduitX1,
    L.conduitY,
    r.stageToHall,
    maxF,
    SECTION_PALETTE.oxblood,
    true,
  );
  ctx.fillStyle = r.stageToHall > ZERO_EPS ? SECTION_PALETTE.oxblood : SECTION_PALETTE.inkSoft;
  ctx.font = `700 ${compact ? 8 : 9.5}px ${MONO_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(fmt(r.stageToHall, compact ? 2 : 3), (L.conduitX0 + L.conduitX1) * 0.5, L.conduitY - 9);
  ctx.fillStyle = SECTION_PALETTE.inkSoft;
  ctx.font = `600 ${compact ? 6.8 : 7.8}px ${FONT_STACK}`;
  ctx.textBaseline = 'top';
  ctx.fillText(
    lang === 'ru' ? '→ ЗАЛ' : '→ HALL',
    (L.conduitX0 + L.conduitX1) * 0.5,
    L.conduitY + 9,
  );

  // 3. Vertical exchanges between Hall and Roof (separate left UP & right DOWN lanes)
  const upX = L.hall.x + L.hall.w * 0.30;
  const dnX = L.hall.x + L.hall.w * 0.72;
  drawArrowShaftV(ctx, upX, L.hall.y, L.roof.y + L.roof.h, r.hallToRoof, maxF, SECTION_PALETTE.ink);
  // Return mixing stays inside the building. A zero reading is not a downdraft.
  if (r.roofToHall > ZERO_EPS) drawArrowShaftV(ctx, dnX, L.roof.y + L.roof.h, L.hall.y, r.roofToHall, maxF, PATH_AMBER);

  const midY = (L.roof.y + L.roof.h + L.hall.y) * 0.5;
  ctx.font = `700 ${compact ? 7.5 : 8.5}px ${MONO_STACK}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = r.hallToRoof > ZERO_EPS ? SECTION_PALETTE.ink : SECTION_PALETTE.inkSoft;
  ctx.fillText(`${r.hallToRoof > ZERO_EPS ? '↑' : ''}${fmt(r.hallToRoof, compact ? 2 : 3)}`, upX - 5, midY);

  ctx.textAlign = 'left';
  ctx.fillStyle = r.roofToHall > ZERO_EPS ? PATH_AMBER : SECTION_PALETTE.inkSoft;
  if (r.roofToHall > ZERO_EPS) {
    const back = lang === 'ru' ? 'обр.' : 'mix';
    ctx.fillText(`↓${back} ${fmt(r.roofToHall, compact ? 2 : 3)}`, dnX + 5, midY);
  }

  // 4. Exhaust vents (upward out of Stage and Roof)
  const exStageX = L.stage.x + L.stage.w * 0.5;
  const exRoofX = L.roof.x + L.roof.w * 0.5;
  const exTop = L.headerH + (compact ? 4 : 6);
  drawArrowShaftV(ctx, exStageX, L.stage.y, exTop, r.exhaustStage, maxF, SECTION_PALETTE.savedGreen);
  drawArrowShaftV(ctx, exRoofX, L.roof.y, exTop, r.exhaustRoof, maxF, SECTION_PALETTE.savedGreen);

  ctx.fillStyle = SECTION_PALETTE.savedGreen;
  ctx.font = `600 ${compact ? 7.5 : 8.5}px ${MONO_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const exLabel = compact
    ? lang === 'ru'
      ? 'в.'
      : 'v.'
    : lang === 'ru'
      ? 'выход'
      : 'out';
  ctx.fillText(
    `${exLabel} ${fmt(r.exhaustStage, compact ? 2 : 3)}`,
    exStageX + (compact ? 4 : 6),
    (L.stage.y + exTop) * 0.5,
  );
  ctx.fillText(
    `${exLabel} ${fmt(r.exhaustRoof, compact ? 2 : 3)}`,
    exRoofX + 6,
    (L.roof.y + exTop) * 0.5,
  );

  // 5. Surface deposition (downward settling ticks below Stage and Hall)
  const depBot = L.footerY - (compact ? 3 : 5);
  const depStageX = L.stage.x + L.stage.w * 0.5;
  const depHallX = L.hall.x + L.hall.w * 0.5;
  drawArrowShaftV(ctx, depStageX, L.stage.y + L.stage.h, depBot, r.depositStage, maxF, SECTION_PALETTE.inkSoft);
  drawArrowShaftV(ctx, depHallX, L.hall.y + L.hall.h, depBot, r.depositHall + r.depositRoof, maxF, SECTION_PALETTE.inkSoft);

  ctx.fillStyle = SECTION_PALETTE.inkSoft;
  ctx.font = `600 ${compact ? 7 : 8}px ${MONO_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const depLabel = lang === 'ru' ? 'осел.' : 'dep.';
  ctx.fillText(
    `${depLabel} ${fmt(r.depositStage, compact ? 2 : 3)}`,
    depStageX + 6,
    (L.stage.y + L.stage.h + depBot) * 0.5,
  );
  ctx.fillText(
    compact
      ? `${depLabel} ${fmt(r.depositHall + r.depositRoof, 2)}`
      : `${depLabel} ${fmt(r.depositHall, 3)} (+${fmt(r.depositRoof, 3)})`,
    depHallX + 6,
    (L.hall.y + L.hall.h + depBot) * 0.5,
  );

  // 6. Distinct non-conserved Delayed Box Observer reticle
  drawObserverReticle(ctx, sample, L, lang);

  // 7. Footer: cumulative conservation balance + separate thermal/damage badge
  ctx.strokeStyle = SECTION_PALETTE.inkFaint;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(8, L.footerY);
  ctx.lineTo(L.width - 8, L.footerY);
  ctx.stroke();

  const c = sample.cumulative;
  const row1Y = L.footerY + (compact ? 11 : 13);
  const row2Y = L.footerY + (compact ? 25 : 29);

  ctx.font = `600 ${compact ? 7.5 : 9}px ${MONO_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = SECTION_PALETTE.ink;
  const balText =
    lang === 'ru'
      ? compact
        ? `∑ ${fmt(c.emitted, 2)} = ${fmt(c.inside, 2)} + ${fmt(c.exhausted, 2)}в + ${fmt(c.deposited, 2)}о`
        : `Выброс ${fmt(c.emitted, 3)} = Внутри ${fmt(c.inside, 3)} + Вент. ${fmt(c.exhausted, 3)} + Осело ${fmt(c.deposited, 3)}`
      : compact
        ? `∑ ${fmt(c.emitted, 2)} = ${fmt(c.inside, 2)} + ${fmt(c.exhausted, 2)}v + ${fmt(c.deposited, 2)}d`
        : `Emit ${fmt(c.emitted, 3)} = Inside ${fmt(c.inside, 3)} + Vent ${fmt(c.exhausted, 3)} + Dep. ${fmt(c.deposited, 3)}`;
  ctx.fillText(balText, compact ? 8 : 14, row1Y);

  // Separate Thermal/Damage badge on right side of footer row 1
  const d = sample.thermalSeparate.damage;
  const dmgText =
    lang === 'ru'
      ? `Ущерб: С·${dmgShort(d.stage, lang)} З·${dmgShort(d.hall, lang)} К·${dmgShort(d.roof, lang)}`
      : `Dmg: S·${dmgShort(d.stage, lang)} H·${dmgShort(d.hall, lang)} R·${dmgShort(d.roof, lang)}`;
  ctx.textAlign = 'right';
  ctx.fillStyle =
    d.stage === 'lost' || d.hall === 'lost' || d.roof === 'lost'
      ? SECTION_PALETTE.oxblood
      : SECTION_PALETTE.inkSoft;
  ctx.fillText(dmgText, L.width - (compact ? 8 : 14), row1Y);

  // Row 2: Honest disclaimer distinguishing tracer units, observer & heat/damage
  ctx.textAlign = 'left';
  ctx.fillStyle = SECTION_PALETTE.inkSoft;
  ctx.font = `italic ${compact ? 7 : 8.5}px ${FONT_STACK}`;
  ctx.fillText(
    lang === 'ru'
      ? compact
        ? 'Норм. ед. трассера · ложа ≠ баланс · тепло отдельно'
        : 'Нормализованные единицы трассера · наблюдатель ложи не входит в баланс · тепло и ущерб — отдельная модель'
      : compact
        ? 'Norm. tracer units · box ≠ balance · heat separate'
        : 'Normalized tracer units · delayed box observer outside balance · heat & damage modeled separately',
    compact ? 8 : 14,
    row2Y,
  );

  ctx.restore();
}

/**
 * Short accessible bilingual readout for screen readers and UI captions at `tick`.
 */
export function pathReadout(run: Run, tick: number, lang: SectionLang): string {
  const s = pathSample(run, tick);
  const r = s.ratePerSec;
  const st = s.stored;
  const c = s.cumulative;
  const d = s.thermalSeparate.damage;
  const obs = s.observer;

  if (lang === 'ru') {
    const det = obs.detected ? 'порог достигнут' : 'ниже порога';
    return (
      `Путь трассера на t=${s.timeSec.toFixed(1)} с (нормализованные единицы трассера, не прогноз безопасности). ` +
      `Потоки за с: очаг ${fmt(r.emit)}, сцена→зал ${fmt(r.stageToHall)}, зал→кровля ${fmt(r.hallToRoof)}, ` +
      `кровля→зал ${fmt(r.roofToHall)}, вентиляция ${fmt(r.exhaustTotal)}, оседание ${fmt(r.depositTotal)}. ` +
      `Запас: сцена ${fmt(st.stage)}, зал ${fmt(st.hall)}, кровля ${fmt(st.roof)}. ` +
      `Баланс: выброс ${fmt(c.emitted)} = внутри ${fmt(c.inside)} + вент. ${fmt(c.exhausted)} + осело ${fmt(c.deposited)}. ` +
      `Отдельный отложенный сигнал в ложе: ${fmt(obs.boxConc)} (порог ${obs.threshold.toFixed(2)}, ${det}, вне баланса). ` +
      `Отдельная модель тепла и ущерба: сцена ${dmgWord(d.stage, 'ru')}, зал ${dmgWord(d.hall, 'ru')}, кровля ${dmgWord(d.roof, 'ru')}.`
    );
  }

  const det = obs.detected ? 'threshold reached' : 'below threshold';
  return (
    `Tracer path at t=${s.timeSec.toFixed(1)} s (normalized tracer units, not a safety forecast). ` +
    `Rates per s: emit ${fmt(r.emit)}, stage→hall ${fmt(r.stageToHall)}, hall→roof ${fmt(r.hallToRoof)}, ` +
    `roof→hall ${fmt(r.roofToHall)}, vents ${fmt(r.exhaustTotal)}, deposit ${fmt(r.depositTotal)}. ` +
    `Stored: stage ${fmt(st.stage)}, hall ${fmt(st.hall)}, roof ${fmt(st.roof)}. ` +
    `Balance: emitted ${fmt(c.emitted)} = inside ${fmt(c.inside)} + vented ${fmt(c.exhausted)} + deposited ${fmt(c.deposited)}. ` +
    `Separate delayed box observer: ${fmt(obs.boxConc)} (threshold ${obs.threshold.toFixed(2)}, ${det}, outside balance). ` +
    `Separate heat/damage model: stage ${dmgWord(d.stage, 'en')}, hall ${dmgWord(d.hall, 'en')}, roof ${dmgWord(d.roof, 'en')}.`
  );
}
