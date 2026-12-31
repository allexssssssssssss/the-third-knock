/**
 * THE THIRD KNOCK · P2 Longitudinal cross-section plate (src/engineering/section.ts).
 * Contract version: le-peletier/1.
 *
 * Pure Canvas2D copperplate engraving rendered on a TRANSPARENT canvas
 * (caller supplies warm paper #f1e4c8). Zero DOM globals, zero Path2D,
 * zero external assets, zero side effects on caller context state.
 *
 * Visual honesty:
 *  - Stage left (z = -24..0 m), auditorium right (z = 0..22 m), real SITE anchors.
 *  - Only values actually computed by the simulation are plotted or labelled.
 *  - Tracer/smoke (graphite stipple) is drawn distinctly from thermal state (oxblood).
 *  - Delayed observation at SITE.boxProbe is explicitly separated from hall compartment readings.
 *  - All patterns and arrows are deterministic, clipped inside solids, and vanish at zero.
 *  - Never draws faux CFD.
 */
import {
  LAST_TICK,
  SITE,
  ZONES,
  type Damage,
  type EventName,
  type Frame,
  type Run,
  type Zone,
} from '../contracts/index';
import { BOX_SMOKE_THRESHOLD, FPS, JAM_FREE_FIT, MARK_HEIGHT_M, getRunTelemetry, roofExchange } from '../sim/index';
import { aperture } from '../sim/field';
import { fractureAt, LAMP_DROP_M } from '../kinetics/fracture';
import { instrument, type InstrumentSample } from './instrument';
import { evaluatePrediction, type PredictionSummary } from './prediction';

export type SectionLang = 'ru' | 'en';

export const SECTION_PALETTE = Object.freeze({
  ink: '#1b1814',
  inkSoft: 'rgba(27, 24, 20, 0.62)',
  inkFaint: 'rgba(27, 24, 20, 0.24)',
  inkHair: 'rgba(27, 24, 20, 0.14)',
  paperTint: 'rgba(241, 228, 200, 0.80)',
  oxblood: '#8a201c',
  oxbloodSoft: 'rgba(138, 32, 28, 0.55)',
  oxbloodWash: 'rgba(138, 32, 28, 0.12)',
  smokeInk: '#2f373f',
  smokeRgb: '47, 55, 63',
  heatRgb: '138, 32, 28',
  savedGreen: '#244b3c',
  chalkWhite: '#f8f2e4',
} as const);

/** World coordinate bounds derived strictly from SITE (metres). */
const Z_MIN = -SITE.stageDepth; // -24 m (back of stage)
const Z_MAX = SITE.hallDepth; // +22 m (rear wall of auditorium)
const Y_MIN = -1.6; // foundation line below stalls floor (-1.0 m)
const Y_MAX = 19.6; // clears stage vent chimney & rosette (18.25 m)
/** Hall/roof conceptual split matching src/sim/constants.ts (72% / 28% of hallHeight). */
const ROOF_SPLIT_Y = SITE.hallHeight * 0.72; // 13.32 m
const FONT_STACK = 'Georgia, "Times New Roman", serif';
const MONO_STACK = '"Courier New", Consolas, monospace';

export interface SectionLayout {
  readonly width: number;
  readonly height: number;
  readonly compact: boolean;
  readonly headerY: number;
  readonly headerH: number;
  readonly plotX: number;
  readonly plotY: number;
  readonly plotW: number;
  readonly plotH: number;
  readonly datumY: number;
  readonly datumH: number;
  readonly zMin: number;
  readonly zMax: number;
  readonly yMin: number;
  readonly yMax: number;
  toX(z: number): number;
  toY(y: number): number;
}

export interface SectionMilestone {
  readonly tick: number;
  readonly kind: EventName;
  readonly zone: Zone;
  readonly code: string;
}

export interface SectionMetrics {
  readonly tick: number;
  readonly timeSec: number;
  readonly frame: Frame;
  readonly finalFit: number;
  readonly defect: number;
  readonly willJam: boolean;
  readonly jamEventTick: number | null;
  readonly jamGapM: number | null;
  readonly markTick: number | null;
  readonly smokeTick: number | null;
  readonly containTick: number | null;
  readonly firstLostTick: number | null;
  readonly markCrossedNow: boolean;
  readonly boxDetectedNow: boolean;
  readonly inst: InstrumentSample;
  readonly prediction: PredictionSummary;
  readonly milestones: readonly SectionMilestone[];
}

function clampTick(tick: number): number {
  if (!Number.isFinite(tick)) return 0;
  const r = Math.round(tick);
  if (r <= 0) return 0;
  if (r >= LAST_TICK) return LAST_TICK;
  return r;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function fmt(n: number, digits = 1): string {
  return Number.isFinite(n) ? n.toFixed(digits) : '0';
}

function pct(v: number): string {
  return `${Math.round(clamp01(v) * 100)}%`;
}

/** Deterministic layout mapping SITE metres into CSS pixels for phone or desktop. */
export function computeSectionLayout(width: number, height: number): SectionLayout {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const compact = w < 460 || h < 220;

  const headerH = compact ? 18 : 24;
  const datumH = compact ? 24 : 30;
  const padX = compact ? 8 : 16;
  const padTop = compact ? 2 : 4;
  const padBot = compact ? 2 : 4;

  const plotX = padX;
  const plotY = headerH + padTop;
  const plotW = Math.max(1, w - padX * 2);
  const plotH = Math.max(1, h - headerH - datumH - padTop - padBot);

  const zSpan = Z_MAX - Z_MIN;
  const ySpan = Y_MAX - Y_MIN;

  const toX = (z: number) => plotX + ((z - Z_MIN) / zSpan) * plotW;
  const toY = (y: number) => plotY + ((Y_MAX - y) / ySpan) * plotH;

  return {
    width: w,
    height: h,
    compact,
    headerY: 0,
    headerH,
    plotX,
    plotY,
    plotW,
    plotH,
    datumY: plotY + plotH + padBot,
    datumH,
    zMin: Z_MIN,
    zMax: Z_MAX,
    yMin: Y_MIN,
    yMax: Y_MAX,
    toX,
    toY,
  };
}

/** Extract strictly simulation-backed metrics at a clamped integer tick. */
export function extractSectionMetrics(run: Run, tick: number): SectionMetrics {
  const t = clampTick(tick);
  const frame = run.at(t);
  const finalFit = clamp01(run.estimate.finalFit);
  const defect = clamp01(1 - finalFit);

  let jamEventTick: number | null = null;
  let containTick: number | null = null;
  let firstLostTick: number | null = null;
  const milestones: SectionMilestone[] = [];
  const isExactTie = run.markTick !== null && run.smokeTick !== null && run.markTick === run.smokeTick;

  for (const ev of run.events) {
    if (ev.kind === 'jam' && jamEventTick === null) {
      jamEventTick = ev.tick;
      milestones.push({ tick: ev.tick, kind: ev.kind, zone: ev.zone, code: 'J' });
    } else if (ev.kind === 'mark') {
      milestones.push({
        tick: ev.tick,
        kind: ev.kind,
        zone: ev.zone,
        code: isExactTie ? 'M=B' : 'M',
      });
    } else if (ev.kind === 'smoke') {
      if (!isExactTie) {
        milestones.push({ tick: ev.tick, kind: ev.kind, zone: ev.zone, code: 'B' });
      }
    } else if (ev.kind === 'contain' && containTick === null) {
      containTick = ev.tick;
      milestones.push({ tick: ev.tick, kind: ev.kind, zone: ev.zone, code: 'C' });
    } else if (ev.kind === 'lost' && firstLostTick === null) {
      firstLostTick = ev.tick;
      milestones.push({ tick: ev.tick, kind: ev.kind, zone: ev.zone, code: 'L' });
    }
  }

  const jamGapM = jamEventTick !== null ? run.at(jamEventTick).gapM : null;

  return {
    tick: t,
    timeSec: t / FPS,
    frame,
    finalFit,
    defect,
    willJam: finalFit < JAM_FREE_FIT,
    jamEventTick,
    jamGapM,
    markTick: run.markTick,
    smokeTick: run.smokeTick,
    containTick,
    firstLostTick,
    markCrossedNow: run.markTick !== null && t >= run.markTick,
    boxDetectedNow: run.smokeTick !== null && t >= run.smokeTick,
    inst: instrument(run, t),
    prediction: evaluatePrediction(run),
    milestones,
  };
}

function zoneName(zone: Zone, lang: SectionLang, compact: boolean): string {
  if (lang === 'ru') {
    if (compact) return zone === 'stage' ? 'СЦ' : zone === 'hall' ? 'ЗАЛ' : 'КРШ';
    return zone === 'stage' ? 'СЦЕНА' : zone === 'hall' ? 'ЗАЛ' : 'КРЫША';
  }
  if (compact) return zone === 'stage' ? 'STG' : zone === 'hall' ? 'HALL' : 'ROOF';
  return zone === 'stage' ? 'STAGE' : zone === 'hall' ? 'HALL' : 'ROOF';
}

function damageLabel(d: Damage, lang: SectionLang): string {
  if (lang === 'ru') {
    return d === 'intact' ? 'цело' : d === 'repairable' ? 'ремонт' : 'утрачено';
  }
  return d === 'intact' ? 'intact' : d === 'repairable' ? 'repairable' : 'lost';
}

function statusBadge(m: SectionMetrics, lang: SectionLang, compact: boolean): { text: string; color: string } {
  if (m.frame.contained) {
    return {
      text: lang === 'ru' ? (compact ? 'УДЕРЖАН' : 'УДЕРЖАН · СОХРАНЁН') : compact ? 'CONTAINED' : 'CONTAINED · SAVED',
      color: SECTION_PALETTE.savedGreen,
    };
  }
  if (m.frame.jammed) {
    return {
      text: lang === 'ru' ? (compact ? 'КЛИН' : 'ЗАКЛИНИЛО') : 'JAMMED',
      color: SECTION_PALETTE.oxblood,
    };
  }
  if (m.inst.breach > 0.001) {
    return { text: lang === 'ru' ? 'ПРОГАР' : 'BREACH', color: SECTION_PALETTE.oxblood };
  }
  if (m.frame.gapM <= 0.01) {
    return {
      text: lang === 'ru' ? (compact ? 'ОПУЩЕН' : 'ПРОЁМ ЗАКРЫТ') : compact ? 'CLOSED' : 'PORTAL CLOSED',
      color: m.tick >= 450 ? SECTION_PALETTE.oxblood : SECTION_PALETTE.ink,
    };
  }
  return {
    text: lang === 'ru' ? (compact || !m.frame.closure ? 'ОТКРЫТ' : 'СВОБОДНЫЙ ХОД') : compact || !m.frame.closure ? 'OPEN' : 'DESCENDING',
    color: SECTION_PALETTE.inkSoft,
  };
}

/** Which paths carried a transfer during this step? Stored smoke and residual
 * heat can stay high long after both forward transfers have stopped. */
function sectionFlow(run: Run, m: SectionMetrics) {
  const q = getRunTelemetry(run);
  const { frame: f, tick: t } = m;
  const roof = roofExchange(run, t);
  const smoke = (q?.stageToHall[t] ?? 0) * FPS;
  const route = aperture(f.gapM, q?.portalWidth ?? run.input.portalWidth, m.inst.breach);
  // stepThermal advances the stage first. The hall receives heat only for
  // a positive excess over its previous state, via the previous hole. The
  // tracer step that follows already uses this tick's charred opening.
  const heat = q && t > 0 ? Math.max(0, f.zones.stage.heat - run.at(t - 1).zones.hall.heat) : 0;
  return {
    smoke: smoke > 1e-12 ? smoke : 0, // same rate threshold as the tracer path plate
    route,
    heat,
    hotBreach: (q?.breach[t - 1] ?? 0) > 0 && f.closure > 0 ? heat : 0,
    roof,
    outflow: roof.opening > 0 && roof.extraPerSec > 0,
  };
}

/** Localized accessible readout describing the exact state plotted in the section. */
export function sectionReadout(run: Run, tick: number, lang: SectionLang): string {
  const m = extractSectionMetrics(run, tick);
  const f = m.frame;
  const inst = m.inst;
  const flow = sectionFlow(run, m);
  const ru = lang === 'ru';
  const transfer = [
    flow.smoke && (ru ? 'дым' : 'smoke'),
    flow.heat && (ru ? 'тепло' : 'heat'),
  ].filter(Boolean).join(ru ? ' и ' : ' and ');
  const flowText = (ru
    ? transfer ? `Со сцены в зал сейчас ${flow.smoke && flow.heat ? 'поступают' : 'поступает'} ${transfer}. ` : 'Сейчас переноса со сцены в зал нет. '
    : transfer ? `The hall receives ${transfer} from the stage. ` : 'No stage-to-hall transfer now. '
  ) + (flow.outflow
    ? ru ? 'Через разрыв в кровле дым уходит вверх. ' : 'Smoke vents up through the roof opening. '
    : '');
  const fabricRu =
    run.input.fabric === 'treated'
      ? 'пропитанное полотно преграды'
      : 'обычное полотно преграды';
  const fabricEn =
    run.input.fabric === 'treated'
      ? 'treated protective screen cloth'
      : 'ordinary protective screen cloth';

  const boxState = (() => {
    const valStr = `${fmt(inst.box, 3)} / ${fmt(inst.detect, 2)}`;
    if (lang === 'ru') {
      if (m.boxDetectedNow && m.smokeTick !== null) {
        return `наблюдение в ложе (${valStr}, порог ${BOX_SMOKE_THRESHOLD}, с лагом): зафиксировано на тике ${m.smokeTick} (${fmt(m.smokeTick / FPS)} с)${inst.box < inst.detect ? ', сейчас ниже порога' : ''}`;
      }
      if (m.smokeTick !== null) {
        return `наблюдение в ложе (${valStr}, порог ${BOX_SMOKE_THRESHOLD}, с лагом): пока ниже порога, придёт на тике ${m.smokeTick} (${fmt(m.smokeTick / FPS)} с)`;
      }
      return `наблюдение в ложе (${valStr}, порог ${BOX_SMOKE_THRESHOLD}, с лагом): порог не достигнут за 60 с`;
    }
    if (m.boxDetectedNow && m.smokeTick !== null) {
      return `delayed box probe (${valStr}, threshold ${BOX_SMOKE_THRESHOLD}): detected at tick ${m.smokeTick} (${fmt(m.smokeTick / FPS)} s)${inst.box < inst.detect ? ', now below threshold' : ''}`;
    }
    if (m.smokeTick !== null) {
      return `delayed box probe (${valStr}, threshold ${BOX_SMOKE_THRESHOLD}): below threshold now, arrives tick ${m.smokeTick} (${fmt(m.smokeTick / FPS)} s)`;
    }
    return `delayed box probe (${valStr}, threshold ${BOX_SMOKE_THRESHOLD}): unreached within 60 s`;
  })();

  const markState = (() => {
    if (lang === 'ru') {
      if (m.markCrossedNow && m.markTick !== null) return `отметка ${MARK_HEIGHT_M} м пройдена (тик ${m.markTick})`;
      if (m.markTick !== null) return `отметка ${MARK_HEIGHT_M} м ещё не пройдена (ожидается тик ${m.markTick})`;
      return `отметка ${MARK_HEIGHT_M} м недостижима`;
    }
    if (m.markCrossedNow && m.markTick !== null) return `chalk mark ${MARK_HEIGHT_M} m crossed (tick ${m.markTick})`;
    if (m.markTick !== null) return `chalk mark ${MARK_HEIGHT_M} m pending (tick ${m.markTick})`;
    return `chalk mark ${MARK_HEIGHT_M} m unreachable`;
  })();

  const zonesSummary = ZONES.map((z) => {
    const zs = f.zones[z];
    if (lang === 'ru') {
      return `${zoneName(z, 'ru', false)}: дым-трассер ${pct(zs.smoke)}, тепло ${pct(zs.heat)}, доза ${fmt(zs.dose, 2)}, ${damageLabel(zs.damage, 'ru')}`;
    }
    return `${zoneName(z, 'en', false)}: tracer ${pct(zs.smoke)}, heat ${pct(zs.heat)}, dose ${fmt(zs.dose, 2)}, ${damageLabel(zs.damage, 'en')}`;
  }).join('; ');

  if (lang === 'ru') {
    const jamTxt = f.jammed ? ', клин направляющих' : m.willJam ? `, дефект ${pct(m.defect)} (ожидается клин)` : ', клин не ожидается';
    const breachTxt = inst.breach > 0.001
      ? `, прогар полотна ${pct(inst.breach)} (обугливание ${pct(inst.stageFabric)}, эфф. просвет ${fmt(inst.effectiveM2, 1)} м²)`
      : `, обугливание полотна ${pct(inst.stageFabric)}`;
    const contTxt = f.contained ? 'удержан' : 'не удержан';
    const savTxt = run.saved ? 'театр сохраним' : 'потери не предотвращены';
    return (
      `Продольный разрез, t=${fmt(m.timeSec)} с (тик ${m.tick}): ${fabricRu}, подгонка ${pct(m.finalFit)}, ` +
      `просвет ${fmt(f.gapM, 2)} м (${fmt(f.openM2, 1)} м²)${breachTxt}, огонь ${pct(inst.fire)}${jamTxt}. ${markState}. ` +
      flowText + `Отложенное ${boxState} — отдельно от отсечной концентрации трассера. ` +
      `Отсеки: ${zonesSummary}. Итог прогона: ${contTxt}, ${savTxt}.`
    );
  }

  const jamTxt = f.jammed ? ', guides jammed' : m.willJam ? `, defect ${pct(m.defect)} (jam expected)` : ', no jam expected';
  const breachTxt = inst.breach > 0.001
    ? `, screen breach ${pct(inst.breach)} (char ${pct(inst.stageFabric)}, effective open ${fmt(inst.effectiveM2, 1)} m²)`
    : `, screen char ${pct(inst.stageFabric)}`;
  const contTxt = f.contained ? 'contained' : 'uncontained';
  const savTxt = run.saved ? 'serviceable after repairs' : 'losses not prevented';
  return (
    `Longitudinal section, t=${fmt(m.timeSec)} s (tick ${m.tick}): ${fabricEn}, fit ${pct(m.finalFit)}, ` +
    `gap ${fmt(f.gapM, 2)} m (${fmt(f.openM2, 1)} m²)${breachTxt}, fire ${pct(inst.fire)}${jamTxt}. ${markState}. ` +
    flowText + `The ${boxState} — distinct from compartment tracer readings. ` +
    `Zones: ${zonesSummary}. Run outcome: ${contTxt}, ${savTxt}.`
  );
}

/** Draw deterministic 45° copperplate hatching inside a rectangle (pure Canvas2D). */
export function drawCopperplateHatch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  spacing: number,
  strokeStyle: string,
  lineWidth = 0.7,
  angleSign: 1 | -1 = 1,
): void {
  if (w <= 0 || h <= 0 || spacing <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  const span = w + h;
  for (let d = -h; d <= span; d += spacing) {
    if (angleSign === 1) {
      ctx.moveTo(x + d, y);
      ctx.lineTo(x + d - h, y + h);
    } else {
      ctx.moveTo(x + d, y + h);
      ctx.lineTo(x + d - h, y);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/** Draw deterministic tracer stipple / fine engraving streaks inside a clipped compartment. */
function drawTracerField(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  smoke: number,
  seed: number,
  compact: boolean,
): void {
  if (smoke <= 0.001 || w <= 2 || h <= 2) return;
  const s = clamp01(smoke);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Subtle cool graphite tone separating tracer from warm oxblood heat.
  ctx.fillStyle = `rgba(${SECTION_PALETTE.smokeRgb}, ${(0.04 + 0.16 * s).toFixed(3)})`;
  ctx.fillRect(x, y, w, h);

  // Horizontal engraved lines: density increases monotonically with tracer concentration.
  const stepY = compact ? 7 - 2.6 * s : 8 - 3.2 * s;
  ctx.strokeStyle = `rgba(${SECTION_PALETTE.smokeRgb}, ${(0.18 + 0.34 * s).toFixed(3)})`;
  ctx.lineWidth = compact ? 0.65 : 0.75;
  ctx.beginPath();
  let row = 0;
  for (let py = y + 3; py < y + h - 2; py += stepY) {
    row++;
    const rowHash = ((seed * 31 + row * 97) & 0xff) / 255;
    const segLen = Math.max(4, (compact ? 9 : 14) + s * (compact ? 10 : 18));
    const gap = Math.max(5, (compact ? 18 : 24) - s * (compact ? 11 : 14));
    let px = x + rowHash * gap;
    while (px < x + w - 2) {
      const end = Math.min(x + w - 1, px + segLen * (0.65 + 0.35 * (((row * 17 + Math.round(px)) & 7) / 7)));
      ctx.moveTo(px, py);
      ctx.lineTo(end, py);
      px += segLen + gap;
    }
  }
  ctx.stroke();
  ctx.restore();
}

/** Draw restrained oxblood thermal perimeter glow + diagonal copperplate heat ticks. */
function drawHeatField(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  heat: number,
  compact: boolean,
): void {
  if (heat <= 0.001 || w <= 2 || h <= 2) return;
  const ht = clamp01(heat);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Warm oxblood wash distinct from graphite tracer.
  ctx.fillStyle = `rgba(${SECTION_PALETTE.heatRgb}, ${(0.03 + 0.19 * ht).toFixed(3)})`;
  ctx.fillRect(x, y, w, h);

  // Subtle reverse-angle oxblood hatching rises with heat along the zone interior border.
  const bandH = Math.min(h, Math.max(4, h * (0.18 + 0.55 * ht)));
  const spacing = compact ? 10 - 3.5 * ht : 12 - 5 * ht;
  drawCopperplateHatch(
    ctx,
    x,
    y + h - bandH,
    w,
    bandH,
    spacing,
    `rgba(${SECTION_PALETTE.heatRgb}, ${(0.12 + 0.26 * ht).toFixed(3)})`,
    compact ? 0.55 : 0.65,
    -1,
  );
  ctx.restore();
}

function drawDamageGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  damage: Damage,
): void {
  ctx.save();
  ctx.lineWidth = 1.0;
  if (damage === 'intact') {
    ctx.strokeStyle = SECTION_PALETTE.savedGreen;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  } else if (damage === 'repairable') {
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.fillStyle = 'rgba(138, 32, 28, 0.22)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.strokeStyle = SECTION_PALETTE.oxblood;
    ctx.fillStyle = 'rgba(138, 32, 28, 0.28)';
    ctx.beginPath();
    ctx.rect(cx - r, cy - r, r * 2, r * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r);
    ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
  ctx.restore();
}

/** Compact engraved zone micro-tag: name, damage glyph, S/H bars and values (no dashboard box). */
function drawZoneTag(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  align: 'left' | 'center' | 'right',
  zone: Zone,
  m: SectionMetrics,
  lang: SectionLang,
  compact: boolean,
): void {
  const zs = m.frame.zones[zone];
  const label = zoneName(zone, lang, compact);
  const titleFont = `${compact ? 7.5 : 8.5}px ${FONT_STACK}`;
  const numFont = `${compact ? 6.5 : 7.5}px ${MONO_STACK}`;

  const tagW = compact ? 48 : 74;
  const tagH = compact ? 22 : 28;
  const x0 = align === 'left' ? ax : align === 'right' ? ax - tagW : ax - tagW / 2;
  const y0 = ay;

  ctx.save();
  // Soft warm paper backing so engraved hatching never obscures numerals.
  ctx.fillStyle = SECTION_PALETTE.paperTint;
  ctx.fillRect(x0 - 2, y0 - 1, tagW + 4, tagH + 2);
  ctx.strokeStyle = SECTION_PALETTE.inkFaint;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(x0, y0 + tagH);
  ctx.lineTo(x0 + tagW, y0 + tagH);
  ctx.stroke();

  // Line 1: zone title + damage glyph
  ctx.font = titleFont;
  ctx.fillStyle = SECTION_PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(label, x0 + 1, y0);
  drawDamageGlyph(ctx, x0 + tagW - (compact ? 4 : 5), y0 + (compact ? 4.2 : 4.8), compact ? 2.6 : 3.2, zs.damage);

  // Line 2: compact engraved S (smoke) and H (heat) bars
  const barY = y0 + (compact ? 9.5 : 11.5);
  const barW = Math.floor((tagW - (compact ? 14 : 18)) / 2);
  const barH = compact ? 3 : 3.5;

  // Smoke bar (graphite)
  const sx = x0 + 6;
  ctx.strokeStyle = SECTION_PALETTE.smokeInk;
  ctx.lineWidth = 0.55;
  ctx.strokeRect(sx, barY, barW, barH);
  if (zs.smoke > 0.001) {
    ctx.fillStyle = SECTION_PALETTE.smokeInk;
    ctx.fillRect(sx, barY, barW * clamp01(zs.smoke), barH);
  }

  // Heat bar (oxblood)
  const hx = sx + barW + (compact ? 8 : 10);
  ctx.strokeStyle = SECTION_PALETTE.oxblood;
  ctx.strokeRect(hx, barY, barW, barH);
  if (zs.heat > 0.001) {
    ctx.fillStyle = SECTION_PALETTE.oxblood;
    ctx.fillRect(hx, barY, barW * clamp01(zs.heat), barH);
  }

  ctx.font = numFont;
  ctx.fillStyle = SECTION_PALETTE.smokeInk;
  ctx.fillText('S', x0, barY - 1.5);
  ctx.fillStyle = SECTION_PALETTE.oxblood;
  ctx.fillText('H', hx - (compact ? 5.5 : 6.5), barY - 1.5);

  // Line 3: numeric readouts (S/H on phone, S/H + dose D on desktop)
  const valY = barY + barH + (compact ? 2.2 : 2.8);
  ctx.textAlign = 'left';
  ctx.fillStyle = SECTION_PALETTE.ink;
  const sPct = Math.round(clamp01(zs.smoke) * 100);
  const hPct = Math.round(clamp01(zs.heat) * 100);
  if (compact) {
    ctx.fillText(`${sPct}/${hPct}`, x0 + 1, valY);
    ctx.textAlign = 'right';
    ctx.fillStyle = zs.dose > 0 ? SECTION_PALETTE.oxblood : SECTION_PALETTE.inkSoft;
    ctx.fillText(`D${fmt(zs.dose, 1)}`, x0 + tagW, valY);
  } else {
    ctx.fillText(`${sPct}% · ${hPct}%`, x0 + 1, valY);
    ctx.textAlign = 'right';
    ctx.fillStyle = zs.dose > 0 ? SECTION_PALETTE.oxblood : SECTION_PALETTE.inkSoft;
    ctx.fillText(`D${fmt(zs.dose, 1)}`, x0 + tagW, valY);
  }

  ctx.restore();
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - size, y - size * 0.55);
  ctx.lineTo(x - size, y + size * 0.55);
  ctx.closePath();
  ctx.fill();
}

/** One solid smoke arrow and/or a dashed heat arrow per visible opening.
 * The guide lines and a shut screen are never treated as open passages. */
function drawPortalFlow(
  ctx: CanvasRenderingContext2D, center: number, top: number, height: number,
  smoke: number, heat: number, compact: boolean,
): void {
  if (height < 3 || (!smoke && !heat)) return;
  const both = smoke > 0 && heat > 0;
  const mid = top + height / 2;
  const offset = both ? Math.min(height * 0.2, compact ? 2.3 : 3.2) : 0;
  const size = Math.min(compact ? 3.4 : 4.6, height * (both ? 0.33 : 0.58));
  const arrow = (y: number, intensity: number, color: string, dashed: boolean) => {
    const span = (compact ? 10 : 15) + (compact ? 4 : 7) * intensity;
    const width = Math.min(size * 0.53, (compact ? 0.8 : 1) + intensity * 0.7);
    ctx.beginPath();
    ctx.moveTo(center - span, y);
    ctx.lineTo(center + span - size * 0.8, y);
    ctx.setLineDash([]);
    ctx.strokeStyle = SECTION_PALETTE.paperTint;
    ctx.lineWidth = Math.min(width + 1.8, size);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.setLineDash(dashed ? [compact ? 2 : 3, 2] : []);
    ctx.lineWidth = width;
    ctx.stroke();
    drawArrowHead(ctx, center + span, y, size, color);
  };
  ctx.save();
  if (smoke) arrow(mid - offset, clamp01(smoke * 10), SECTION_PALETTE.smokeInk, false);
  if (heat) arrow(mid + offset, clamp01(heat * 3), SECTION_PALETTE.oxblood, true);
  ctx.restore();
}

/** Opening symbol over the upper hall only. Shaft weight follows the
 * additional transfer alone, which is included in the total roof vent. */
function drawRoofOutflow(
  ctx: CanvasRenderingContext2D, x: number, top: number, bottom: number, rate: number, compact: boolean,
): void {
  const size = compact ? 4.1 : 5.8;
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = SECTION_PALETTE.savedGreen;
  ctx.lineWidth = (compact ? 1.05 : 1.35) + 1.15 * clamp01(rate * 16);
  ctx.beginPath();
  ctx.moveTo(x, bottom);
  ctx.lineTo(x, top + size * 0.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x - size * 0.62, top + size);
  ctx.lineTo(x + size * 0.62, top + size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFlowKey(
  ctx: CanvasRenderingContext2D, left: number, right: number, y: number,
  lang: SectionLang, compact: boolean, outflow: boolean,
): void {
  const ru = lang === 'ru';
  const keys: { label: string; color: string; dashed: boolean }[] = [
    { label: ru ? 'дым' : 'smoke', color: SECTION_PALETTE.smokeInk, dashed: false },
    { label: ru ? 'тепло' : 'heat', color: SECTION_PALETTE.oxblood, dashed: true },
  ];
  if (outflow) keys.push({ label: ru ? 'отвод' : 'outflow', color: SECTION_PALETTE.savedGreen, dashed: false });
  ctx.save();
  ctx.font = `${compact ? 8 : 9.5}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  const line = compact ? 9 : 14;
  const between = compact ? 6 : 10;
  const width = keys.reduce((w, k) => w + line + 3 + ctx.measureText(k.label).width + between, -between);
  if (width + 2 * between <= right - left) {
    let x = (right + left - width) / 2;
    for (const k of keys) {
      ctx.fillStyle = ctx.strokeStyle = k.color;
      ctx.lineWidth = compact ? 1 : 1.4;
      ctx.setLineDash(k.dashed ? [2.5, 1.5] : []);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + line, y);
      ctx.stroke();
      ctx.fillText(k.label, x + line + 3, y);
      x += line + 3 + ctx.measureText(k.label).width + between;
    }
  }
  ctx.restore();
}

/**
 * Draw the complete 19th-century copperplate longitudinal section onto a
 * caller-owned transparent Canvas2D context (caller supplies #f1e4c8 paper).
 */
export function drawSection(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  run: Run,
  tick: number,
  lang: SectionLang,
): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return;
  }

  const L = computeSectionLayout(width, height);
  const m = extractSectionMetrics(run, tick);
  const f = m.frame;
  const compact = L.compact;
  const flow = sectionFlow(run, m);
  const probeActive = m.inst.box >= m.inst.detect;

  ctx.save();
  try {
    // Keep canvas transparent so caller's warm paper #f1e4c8 shows through.
    ctx.clearRect(0, 0, width, height);

    const xBack = L.toX(Z_MIN);
    const xPortal = L.toX(0);
    const xHallEnd = L.toX(Z_MAX);
    const yCeil = L.toY(SITE.hallHeight);
    const yRoofSplit = L.toY(ROOF_SPLIT_Y);
    const yLintelBot = L.toY(SITE.portalHeight);
    const yStageFloor = L.toY(0);
    const yStallsFloor = L.toY(SITE.floor);
    const yFound = L.toY(Y_MIN);
    const wallT = compact ? 3.5 : 5;
    const portalT = compact ? 4.5 : 7;

    /* ── 1. Interior tracer & heat fields (strictly clipped inside walls) ── */
    // Stage interior: xBack..xPortal, yCeil..yStageFloor
    drawTracerField(ctx, xBack, yCeil, xPortal - xBack, yStageFloor - yCeil, f.zones.stage.smoke, run.input.seed + 11, compact);
    drawHeatField(ctx, xBack, yCeil, xPortal - xBack, yStageFloor - yCeil, f.zones.stage.heat, compact);

    // Roof interior (upper hall volume): xPortal..xHallEnd, yCeil..yRoofSplit
    drawTracerField(ctx, xPortal, yCeil, xHallEnd - xPortal, yRoofSplit - yCeil, f.zones.roof.smoke, run.input.seed + 23, compact);
    drawHeatField(ctx, xPortal, yCeil, xHallEnd - xPortal, yRoofSplit - yCeil, f.zones.roof.heat, compact);

    // Hall interior (lower auditorium volume): xPortal..xHallEnd, yRoofSplit..yStallsFloor
    drawTracerField(ctx, xPortal, yRoofSplit, xHallEnd - xPortal, yStallsFloor - yRoofSplit, f.zones.hall.smoke, run.input.seed + 37, compact);
    drawHeatField(ctx, xPortal, yRoofSplit, xHallEnd - xPortal, yStallsFloor - yRoofSplit, f.zones.hall.heat, compact);

    /* ── 2. Conceptual hall/roof split datum (matches simulation compartments) ── */
    ctx.save();
    ctx.setLineDash([compact ? 3 : 4, compact ? 3 : 4]);
    ctx.strokeStyle = SECTION_PALETTE.inkFaint;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(xPortal + portalT * 0.5, yRoofSplit);
    ctx.lineTo(xHallEnd, yRoofSplit);
    ctx.stroke();
    ctx.restore();

    /* ── 3. Architectural shell & copperplate masonry hatching ── */
    const hatchStep = compact ? 5 : 6;
    const hatchColor = 'rgba(27, 24, 20, 0.34)';

    // Outer walls & roof slab
    drawCopperplateHatch(ctx, xBack - wallT, yCeil - wallT, wallT, yFound - yCeil + wallT, hatchStep, hatchColor, 0.65);
    drawCopperplateHatch(ctx, xHallEnd, yCeil - wallT, wallT, yFound - yCeil + wallT, hatchStep, hatchColor, 0.65);
    // Stage ceiling (with vent chimney break at z=-4)
    const xVentL = L.toX(SITE.stageVent[2] - 1.4);
    const xVentR = L.toX(SITE.stageVent[2] + 1.4);
    drawCopperplateHatch(ctx, xBack - wallT, yCeil - wallT, xVentL - (xBack - wallT), wallT, hatchStep, hatchColor, 0.65);
    // The break is a schematic symbol. Its width is not measured in metres.
    const xOutlet = L.toX(4.8);
    const slot = flow.roof.opening > 0
      ? (compact ? 3 : 4) + (compact ? 5 : 10) * Math.sqrt(flow.roof.opening)
      : 0;
    const roofLeft = slot ? xOutlet - slot : xHallEnd + wallT;
    drawCopperplateHatch(ctx, xVentR, yCeil - wallT, roofLeft - xVentR, wallT, hatchStep, hatchColor, 0.65);
    if (slot) {
      drawCopperplateHatch(ctx, xOutlet + slot, yCeil - wallT, xHallEnd + wallT - xOutlet - slot, wallT, hatchStep, hatchColor, 0.65);
    }
    // Stage vent chimney walls
    const yVentTop = L.toY(SITE.hallHeight + 1.0);
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = compact ? 0.9 : 1.1;
    ctx.beginPath();
    ctx.moveTo(xVentL, yCeil);
    ctx.lineTo(xVentL, yVentTop);
    ctx.moveTo(xVentR, yCeil);
    ctx.lineTo(xVentR, yVentTop);
    ctx.moveTo(xVentL - 2, yVentTop);
    ctx.lineTo(xVentR + 2, yVentTop);
    ctx.stroke();

    // Subtle dome curve inside roof volume (engraving cue, does not alter world split)
    ctx.save();
    ctx.strokeStyle = SECTION_PALETTE.inkSoft;
    ctx.lineWidth = compact ? 0.75 : 0.95;
    ctx.beginPath();
    ctx.moveTo(xPortal + portalT * 0.5, yRoofSplit + (compact ? 6 : 10));
    ctx.quadraticCurveTo(
      L.toX(SITE.rosette[2]),
      yCeil - (compact ? 0.5 : 1.0),
      xHallEnd,
      yRoofSplit + (compact ? 6 : 10),
    );
    ctx.stroke();
    ctx.restore();

    // Stage floor & foundation
    drawCopperplateHatch(ctx, xBack - wallT, yStageFloor, xPortal - xBack + wallT, yFound - yStageFloor, hatchStep, hatchColor, 0.65);
    // Stalls floor & foundation
    drawCopperplateHatch(ctx, xPortal, yStallsFloor, xHallEnd - xPortal + wallT, yFound - yStallsFloor, hatchStep, hatchColor, 0.65);
    // Proscenium wall (above portal lintel y = 13.8..18.5)
    const pLeft = xPortal - portalT * 0.5;
    drawCopperplateHatch(ctx, pLeft, yCeil - wallT, portalT, yLintelBot - (yCeil - wallT), hatchStep * 0.8, 'rgba(27, 24, 20, 0.52)', 0.7);

    // Primary engraved outlines
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = compact ? 1.0 : 1.25;
    ctx.beginPath();
    if (slot) {
      ctx.moveTo(xOutlet - slot - 1.5, yCeil - wallT);
      ctx.lineTo(xOutlet - slot, yCeil);
      ctx.lineTo(xBack, yCeil);
      ctx.lineTo(xBack, yFound);
      ctx.lineTo(xHallEnd, yFound);
      ctx.lineTo(xHallEnd, yCeil);
      ctx.lineTo(xOutlet + slot, yCeil);
      ctx.lineTo(xOutlet + slot + 1.5, yCeil - wallT);
    } else {
      ctx.rect(xBack, yCeil, xHallEnd - xBack, yFound - yCeil);
    }
    ctx.moveTo(xBack, yStageFloor);
    ctx.lineTo(xPortal, yStageFloor);
    ctx.lineTo(xPortal, yStallsFloor);
    ctx.lineTo(xHallEnd, yStallsFloor);
    ctx.stroke();

    ctx.strokeRect(pLeft, yCeil - wallT, portalT, yLintelBot - (yCeil - wallT));
    if (flow.outflow) {
      drawRoofOutflow(ctx, xOutlet, Math.max(L.headerH + 1, yCeil - wallT - 2),
        yCeil + Math.min(23, (yRoofSplit - yCeil) * 0.62), flow.roof.extraPerSec, compact);
    }

    /* ── 4. Stage rigging cues, ignition point, prompter's hood & orchestra ── */
    // Faint vertical fly-lines in stage house
    ctx.save();
    ctx.strokeStyle = SECTION_PALETTE.inkHair;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (const zFly of [-18, -13, -8.5]) {
      const xf = L.toX(zFly);
      ctx.moveTo(xf, yCeil + 1);
      ctx.lineTo(xf, L.toY(9.5));
    }
    ctx.stroke();
    ctx.restore();

    // Flame glyph follows the live source. Residual heat still appears in the field.
    const xIgn = L.toX(SITE.ignition[2]);
    const yIgn = L.toY(SITE.ignition[1]);
    if (m.inst.fire > 0.012) {
      const r = (compact ? 2.6 : 3.8) + clamp01(m.inst.fire) * (compact ? 3.2 : 4.6);
      ctx.save();
      ctx.strokeStyle = SECTION_PALETTE.oxblood;
      ctx.fillStyle = `rgba(${SECTION_PALETTE.heatRgb}, ${(0.22 + 0.5 * clamp01(m.inst.fire)).toFixed(3)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(xIgn, yIgn - r);
      ctx.lineTo(xIgn + r * 0.62, yIgn + r * 0.35);
      ctx.lineTo(xIgn - r * 0.62, yIgn + r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Prompter's hood at SITE.promptBox (z=0.65, y=0.26)
    const xPrompt = L.toX(SITE.promptBox[2]);
    const yPrompt = L.toY(SITE.promptBox[1]);
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(xPrompt, yStageFloor, compact ? 2.6 : 3.5, Math.PI, 0);
    ctx.stroke();
    void yPrompt;

    // Orchestra rail cue at SITE.orchestra (z=2.8)
    const xOrch = L.toX(SITE.orchestra[2]);
    ctx.strokeStyle = SECTION_PALETTE.inkSoft;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(xOrch, yStallsFloor);
    ctx.lineTo(xOrch, L.toY(SITE.orchestra[1]));
    ctx.stroke();

    /* ── 5. Auditorium tiers (right wall z = 13.5..22 m) ── */
    ctx.save();
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = compact ? 0.8 : 1.0;
    const tierLevels = [2.6, 5.6, 8.6, 11.4];
    for (let i = 0; i < tierLevels.length; i++) {
      const zFront = 15.0 + i * 0.4;
      const xt = L.toX(zFront);
      const yt = L.toY(tierLevels[i]!);
      const slabH = compact ? 2.5 : 3.6;
      const railH = compact ? 2.2 : 3.2;
      drawCopperplateHatch(ctx, xt, yt, xHallEnd - xt, slabH, 4, 'rgba(27,24,20,0.28)', 0.55);
      ctx.strokeRect(xt, yt, xHallEnd - xt, slabH);
      // Balustrade front
      ctx.beginPath();
      ctx.moveTo(xt, yt);
      ctx.lineTo(xt, yt - railH);
      ctx.stroke();
    }
    ctx.restore();

    /* ── 6. Cupola rosette & chandelier (SITE.rosette, SITE.lamp, SITE.lampBottom) ── */
    const xLamp = L.toX(SITE.lamp[2]);
    const yRosette = L.toY(SITE.rosette[1]);
    const drop = fractureAt(run, m.tick).fall.lamp * LAMP_DROP_M;
    const yLampTop = L.toY(SITE.lamp[1] - drop);
    const yLampBot = L.toY(SITE.lampBottom - drop);
    const lampW = compact ? 8 : 13;

    // Rosette medallion
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(xLamp - (compact ? 6 : 10), yRosette);
    ctx.lineTo(xLamp + (compact ? 6 : 10), yRosette);
    ctx.stroke();
    if (!drop) {
      ctx.beginPath();
      ctx.moveTo(xLamp, yRosette);
      ctx.lineTo(xLamp, yLampTop);
      ctx.stroke();
    }
    // Engraved chandelier silhouette
    ctx.fillStyle = 'rgba(27, 24, 20, 0.12)';
    ctx.beginPath();
    ctx.moveTo(xLamp, yLampTop);
    ctx.lineTo(xLamp + lampW * 0.55, yLampTop + (yLampBot - yLampTop) * 0.52);
    ctx.lineTo(xLamp + lampW * 0.35, yLampBot - 2);
    ctx.lineTo(xLamp, yLampBot);
    ctx.lineTo(xLamp - lampW * 0.35, yLampBot - 2);
    ctx.lineTo(xLamp - lampW * 0.55, yLampTop + (yLampBot - yLampTop) * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    /* ── 7. Observed right-hand box & delayed boxProbe reticle ── */
    const xBoxL = L.toX(3.7);
    const xBoxR = L.toX(6.9);
    const yBoxTop = L.toY(5.9);
    const yBoxBot = L.toY(3.15);
    const yNotch = L.toY(SITE.notch[1]);

    ctx.save();
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = compact ? 0.85 : 1.0;
    ctx.setLineDash([2.5, 2]);
    ctx.strokeRect(xBoxL, yBoxTop, xBoxR - xBoxL, yBoxBot - yBoxTop);
    ctx.setLineDash([]);
    // Balcony rail + notch tick
    ctx.beginPath();
    ctx.moveTo(xBoxL, yNotch);
    ctx.lineTo(xBoxR, yNotch);
    ctx.stroke();

    // Probe reticle at exact SITE.boxProbe (delayed observation, NOT hall average!)
    const xProbe = L.toX(SITE.boxProbe[2]);
    const yProbe = L.toY(SITE.boxProbe[1]);
    const pr = compact ? 3.2 : 4.2;
    ctx.strokeStyle = probeActive ? SECTION_PALETTE.oxblood : SECTION_PALETTE.ink;
    ctx.lineWidth = compact ? 1.0 : 1.2;
    ctx.beginPath();
    ctx.arc(xProbe, yProbe, pr, 0, Math.PI * 2);
    if (probeActive) {
      ctx.fillStyle = 'rgba(138, 32, 28, 0.78)';
      ctx.fill();
    }
    ctx.stroke();
    // Crosshair ticks around reticle
    ctx.beginPath();
    ctx.moveTo(xProbe - pr - 2.2, yProbe);
    ctx.lineTo(xProbe - pr + 1.0, yProbe);
    ctx.moveTo(xProbe + pr - 1.0, yProbe);
    ctx.lineTo(xProbe + pr + 2.2, yProbe);
    ctx.moveTo(xProbe, yProbe - pr - 2.2);
    ctx.lineTo(xProbe, yProbe - pr + 1.0);
    ctx.moveTo(xProbe, yProbe + pr - 1.0);
    ctx.lineTo(xProbe, yProbe + pr + 2.2);
    ctx.stroke();

    // Short leader label for box probe (placed cleanly above box, clear of chandelier)
    ctx.font = `${compact ? 6.5 : 7.5}px ${FONT_STACK}`;
    ctx.fillStyle = probeActive ? SECTION_PALETTE.oxblood : SECTION_PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const boxLbl = lang === 'ru' ? (compact ? 'ложа' : 'ложа · зонд') : compact ? 'box' : 'box probe';
    ctx.fillText(boxLbl, (xBoxL + xBoxR) * 0.5, yBoxTop - 2);

    // P3: Actual delayed box observer gauge bar directly under observed box frame
    const gaugeW = Math.max(20, xBoxR - xBoxL);
    const gaugeH = compact ? 3.2 : 4.0;
    const gaugeY = yBoxBot + (compact ? 2.5 : 3.5);
    const gaugeMax = Math.max(0.5, m.inst.detect * 2.2, m.inst.box * 1.1);
    const fillFrac = clamp01(m.inst.box / gaugeMax);
    const thrFrac = clamp01(m.inst.detect / gaugeMax);
    ctx.fillStyle = SECTION_PALETTE.paperTint;
    ctx.fillRect(xBoxL - 1, gaugeY - 1, gaugeW + 2, gaugeH + 2);
    ctx.strokeStyle = SECTION_PALETTE.inkSoft;
    ctx.lineWidth = 0.55;
    ctx.strokeRect(xBoxL, gaugeY, gaugeW, gaugeH);
    if (m.inst.box > 0.001) {
      ctx.fillStyle = probeActive ? SECTION_PALETTE.oxblood : SECTION_PALETTE.smokeInk;
      ctx.fillRect(xBoxL, gaugeY, gaugeW * fillFrac, gaugeH);
    }
    // Fixed threshold tick at inst.detect (0.25)
    const txThr = xBoxL + gaugeW * thrFrac;
    ctx.strokeStyle = SECTION_PALETTE.oxblood;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(txThr, gaugeY - 1.5);
    ctx.lineTo(txThr, gaugeY + gaugeH + 1.5);
    ctx.stroke();

    if (!compact) {
      const bTxt = `${fmt(m.inst.box, 2)}/${fmt(m.inst.detect, 2)}`;
      ctx.font = `6.6px ${MONO_STACK}`;
      const bw = ctx.measureText(bTxt).width + 3;
      const bxCenter = (xBoxL + xBoxR) * 0.5;
      ctx.fillStyle = SECTION_PALETTE.paperTint;
      ctx.fillRect(bxCenter - bw * 0.5, gaugeY + gaugeH + 1.8, bw, 8);
      ctx.fillStyle = probeActive ? SECTION_PALETTE.oxblood : SECTION_PALETTE.inkSoft;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(bTxt, bxCenter, gaugeY + gaugeH + 2.2);
    }
    ctx.restore();

    /* ── 8. Guide track, wear fault glyph, chalk mark & actual gate ── */
    const yEdge = L.toY(f.gapM);
    const gateW = compact ? 4.0 : 6.0;
    const gateX = xPortal - gateW * 0.5;

    // Guide rails extending full portal height
    ctx.strokeStyle = SECTION_PALETTE.inkFaint;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(gateX - 1.2, yLintelBot);
    ctx.lineTo(gateX - 1.2, yStageFloor);
    ctx.moveTo(gateX + gateW + 1.2, yLintelBot);
    ctx.lineTo(gateX + gateW + 1.2, yStageFloor);
    ctx.stroke();

    // Wear / fault ticks proportional to normalized defect (vanish when defect === 0)
    if (m.defect > 0.001) {
      const nTicks = Math.max(1, Math.min(6, Math.round(m.defect * 7)));
      ctx.strokeStyle = SECTION_PALETTE.oxbloodSoft;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (let i = 0; i < nTicks; i++) {
        const yw = yLintelBot + 8 + ((yStageFloor - yLintelBot - 14) * (i + 0.5)) / nTicks;
        ctx.moveTo(gateX - 3.6, yw - 1.2);
        ctx.lineTo(gateX - 1.2, yw + 1.2);
      }
      ctx.stroke();
    }

    // Actual barrier curtain from lintel (13.8 m) to edgeY (f.gapM)
    let breachHoleY0 = 0;
    let breachHoleH = 0;
    if (f.closure > 0.001) {
      const curtainH = Math.max(1.5, yEdge - yLintelBot);
      const hasBreach = m.inst.breach > 0.001 && f.closure > 0.05;
      breachHoleH = hasBreach ? Math.max(compact ? 6 : 10, curtainH * Math.min(0.75, m.inst.breach * 1.45)) : 0;
      breachHoleY0 = hasBreach ? L.toY(flow.route.holeY) - breachHoleH * 0.5 : 0;

      const drawLeaf = (ly: number, lh: number) => {
        if (lh <= 0.5) return;
        ctx.fillStyle = run.input.fabric === 'treated' ? 'rgba(36, 75, 60, 0.22)' : 'rgba(27, 24, 20, 0.16)';
        ctx.fillRect(gateX, ly, gateW, lh);
        drawCopperplateHatch(
          ctx,
          gateX,
          ly,
          gateW,
          lh,
          compact ? 3.5 : 4.2,
          run.input.fabric === 'treated' ? SECTION_PALETTE.savedGreen : SECTION_PALETTE.ink,
          0.7,
          1,
        );
        if (run.input.fabric === 'treated') {
          drawCopperplateHatch(
            ctx,
            gateX,
            ly,
            gateW,
            lh,
            compact ? 4.5 : 5.5,
            SECTION_PALETTE.savedGreen,
            0.55,
            -1,
          );
        }
        ctx.strokeStyle = run.input.fabric === 'treated' ? SECTION_PALETTE.savedGreen : SECTION_PALETTE.ink;
        ctx.lineWidth = compact ? 1.0 : 1.25;
        ctx.strokeRect(gateX, ly, gateW, lh);
      };

      if (hasBreach) {
        // P3: Physically cut away the charred breach opening in the lowered protective screen.
        drawLeaf(yLintelBot, Math.max(0, breachHoleY0 - yLintelBot));
        drawLeaf(breachHoleY0 + breachHoleH, Math.max(0, yEdge - (breachHoleY0 + breachHoleH)));

        // Subtle warm paper void + charred oxblood torn-edge ticks bordering the hole
        ctx.save();
        ctx.fillStyle = 'rgba(241, 228, 200, 0.55)';
        ctx.fillRect(gateX + 0.4, breachHoleY0, gateW - 0.8, breachHoleH);
        ctx.strokeStyle = SECTION_PALETTE.oxblood;
        ctx.lineWidth = compact ? 1.0 : 1.25;
        ctx.beginPath();
        // Top torn edge
        ctx.moveTo(gateX - 1.2, breachHoleY0);
        ctx.lineTo(gateX + gateW * 0.35, breachHoleY0 + 1.8);
        ctx.lineTo(gateX + gateW * 0.72, breachHoleY0 - 0.8);
        ctx.lineTo(gateX + gateW + 1.2, breachHoleY0);
        // Bottom torn edge
        const by1 = breachHoleY0 + breachHoleH;
        ctx.moveTo(gateX - 1.2, by1);
        ctx.lineTo(gateX + gateW * 0.3, by1 - 1.6);
        ctx.lineTo(gateX + gateW * 0.68, by1 + 0.9);
        ctx.lineTo(gateX + gateW + 1.2, by1);
        ctx.stroke();
        ctx.restore();
      } else {
        drawLeaf(yLintelBot, curtainH);
      }

      // Heavy bottom iron bar
      ctx.strokeStyle = run.input.fabric === 'treated' ? SECTION_PALETTE.savedGreen : SECTION_PALETTE.ink;
      ctx.beginPath();
      ctx.lineWidth = compact ? 1.8 : 2.3;
      ctx.moveTo(gateX - 1.5, yEdge);
      ctx.lineTo(gateX + gateW + 1.5, yEdge);
      ctx.stroke();
    }

    // Fault / jam point marker (× on guide track when a jam defect exists; wedge when jammed)
    if (m.jamGapM !== null) {
      const yJam = L.toY(m.jamGapM);
      ctx.save();
      ctx.strokeStyle = SECTION_PALETTE.oxblood;
      ctx.lineWidth = compact ? 1.2 : 1.45;
      const xr = compact ? 3.2 : 4.2;
      ctx.beginPath();
      ctx.moveTo(gateX - 4 - xr, yJam - xr);
      ctx.lineTo(gateX - 4 + xr, yJam + xr);
      ctx.moveTo(gateX - 4 + xr, yJam - xr);
      ctx.lineTo(gateX - 4 - xr, yJam + xr);
      ctx.stroke();
      if (f.jammed) {
        // Active jam lock wedge
        ctx.fillStyle = SECTION_PALETTE.oxblood;
        ctx.beginPath();
        ctx.moveTo(gateX + gateW + 1.5, yJam);
        ctx.lineTo(gateX + gateW + (compact ? 6 : 8), yJam - (compact ? 2.8 : 3.5));
        ctx.lineTo(gateX + gateW + (compact ? 6 : 8), yJam + (compact ? 2.8 : 3.5));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Chalk threshold line at y = MARK_HEIGHT_M (0.55 m) in oxblood
    const yMark = L.toY(MARK_HEIGHT_M);
    ctx.save();
    ctx.strokeStyle = m.markCrossedNow ? SECTION_PALETTE.oxblood : SECTION_PALETTE.oxbloodSoft;
    ctx.lineWidth = m.markCrossedNow ? (compact ? 1.4 : 1.8) : 0.9;
    ctx.beginPath();
    ctx.moveTo(gateX - (compact ? 14 : 22), yMark);
    ctx.lineTo(gateX + gateW + (compact ? 8 : 12), yMark);
    ctx.stroke();
    // Its old spot on the stage coincides with the ignition at y=0.5 m.
    // Put the reading on the footing immediately beneath the chalk line.
    const markLbl = compact ? '0.55' : lang === 'ru' ? '0.55 м' : '0.55 m';
    ctx.font = `${compact ? 6.2 : 7.2}px ${MONO_STACK}`;
    const mlw = ctx.measureText(markLbl).width + 3;
    const mlx = gateX - 2;
    const mly = (yStageFloor + yFound) / 2;
    ctx.fillStyle = SECTION_PALETTE.paperTint;
    ctx.fillRect(mlx - mlw, mly - 4, mlw + 1, 8);
    ctx.fillStyle = SECTION_PALETTE.oxblood;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(markLbl, mlx - 1, mly);
    ctx.restore();

    /* ── 9. Transfer through the lower gap and the actual charred opening ── */
    if (f.gapM > 0) {
      drawPortalFlow(ctx, xPortal, yEdge, yStageFloor - yEdge,
        flow.smoke * flow.route.edge, flow.heat, compact);
    } else if (!breachHoleH && flow.heat > 0 && f.closure > 0) {
      // A closed leaf transmits heat. Ticks without heads denote transmission,
      // never airflow through intact material. Perimeter leakage stays in the ledger.
      ctx.save();
      ctx.setLineDash([1.5, 2]);
      ctx.strokeStyle = SECTION_PALETTE.oxbloodSoft;
      ctx.lineWidth = run.input.fabric === 'treated' ? 0.55 : 0.85;
      ctx.beginPath();
      for (const yFrac of [0.35, 0.55, 0.75]) {
        const yy = yLintelBot + (yStageFloor - yLintelBot) * yFrac;
        ctx.moveTo(gateX - 5, yy);
        ctx.lineTo(gateX + gateW + 5, yy);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (breachHoleH > 0) {
      drawPortalFlow(ctx, xPortal, breachHoleY0, breachHoleH,
        flow.smoke * flow.route.breach, flow.hotBreach, compact);

      // Label actual effective open area next to breach on desktop (never confuse gap=0 with effectiveM2)
      if (!compact) {
        const brLbl = lang === 'ru'
          ? `прогар · эфф. ${fmt(m.inst.effectiveM2, 1)} м²`
          : `breach · eff. ${fmt(m.inst.effectiveM2, 1)} m²`;
        ctx.save();
        ctx.font = `bold 6.8px ${MONO_STACK}`;
        const bw = ctx.measureText(brLbl).width + 4;
        const bx = gateX - 24 - bw;
        const by = breachHoleY0 + breachHoleH * 0.5;
        ctx.fillStyle = SECTION_PALETTE.paperTint;
        ctx.fillRect(bx - 1, by - 4.8, bw + 2, 9.6);
        ctx.fillStyle = SECTION_PALETTE.oxblood;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(brLbl, bx + bw - 1, by);
        ctx.restore();
      }
    }

    // Keep the measurement clear of the box gauge, arrows, ignition and chalk mark.
    if (f.gapM > 1.2) {
      const yMidGap = (yEdge + yStageFloor) * 0.5;
      ctx.save();
      ctx.font = `${compact ? 6.2 : 7.2}px ${MONO_STACK}`;
      ctx.fillStyle = SECTION_PALETTE.paperTint;
      const gTxt = `${fmt(f.gapM, 1)}${compact ? '' : ' '}${lang === 'ru' ? 'м' : 'm'}`;
      const gw = ctx.measureText(gTxt).width + 4;
      const gx = gateX - (compact ? 44 : 62) - gw;
      ctx.fillRect(gx - 2, yMidGap - 4.5, gw, 9);
      ctx.fillStyle = f.jammed ? SECTION_PALETTE.oxblood : SECTION_PALETTE.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(gTxt, gx, yMidGap);
      ctx.restore();
    }

    /* ── 10. Zone micro-tags (placed strictly in open zones, zero overlap) ── */
    // Stage: top-left interior
    drawZoneTag(ctx, xBack + (compact ? 5 : 10), yCeil + (compact ? 5 : 9), 'left', 'stage', m, lang, compact);
    // Roof: top-right interior (well right of rosette)
    drawZoneTag(ctx, xHallEnd - (compact ? 5 : 10), yCeil + (compact ? 5 : 9), 'right', 'roof', m, lang, compact);
    // The chandelier may fall through the entire stalls band on a later tick.
    drawZoneTag(ctx, xHallEnd - (compact ? 4 : 8), yStallsFloor - (compact ? 24 : 31),
      'right', 'hall', m, lang, compact);

    /* ── 11. Top 1-line header ── */
    ctx.save();
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(L.plotX, L.headerH);
    ctx.lineTo(L.plotX + L.plotW, L.headerH);
    ctx.stroke();

    const badge = statusBadge(m, lang, compact);
    ctx.font = `${compact ? 8 : 9.5}px ${FONT_STACK}`;
    ctx.fillStyle = SECTION_PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const fabricShort = lang === 'ru'
      ? (run.input.fabric === 'treated' ? 'проп.' : 'обычн.')
      : (run.input.fabric === 'treated' ? 'treated' : 'ordinary');
    const hdrLeft = compact
      ? `t=${fmt(m.timeSec, 1)}s · ${pct(m.finalFit)}`
      : `${lang === 'ru' ? 'РАЗРЕЗ' : 'SECTION'} · t=${fmt(m.timeSec, 1)}s · ${lang === 'ru' ? 'подг.' : 'fit'} ${pct(m.finalFit)} · ${fabricShort}`;
    ctx.fillText(hdrLeft, L.plotX, L.headerH * 0.5);
    const keyStart = L.plotX + ctx.measureText(hdrLeft).width;

    ctx.font = `bold ${compact ? 7.2 : 8.2}px ${MONO_STACK}`;
    ctx.fillStyle = badge.color;
    ctx.textAlign = 'right';
    ctx.fillText(badge.text, L.plotX + L.plotW, L.headerH * 0.5);
    drawFlowKey(ctx, keyStart, L.plotX + L.plotW - ctx.measureText(badge.text).width,
      L.headerH * 0.5, lang, compact, flow.outflow);
    ctx.restore();

    /* ── 12. Bottom timeline datum with milestone pips & collision-free spacing ── */
    ctx.save();
    const axisY = L.datumY + (compact ? 9 : 11);
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(L.plotX, axisY);
    ctx.lineTo(L.plotX + L.plotW, axisY);
    ctx.stroke();

    // Scale ticks at 0, 15, 30, 45, 60 s
    ctx.font = `${compact ? 6.0 : 7.0}px ${MONO_STACK}`;
    ctx.fillStyle = SECTION_PALETTE.inkSoft;
    ctx.textBaseline = 'top';
    for (const sec of [0, 15, 30, 45, 60]) {
      const tx = L.plotX + (sec / 60) * L.plotW;
      ctx.beginPath();
      ctx.moveTo(tx, axisY - 2);
      ctx.lineTo(tx, axisY + 2);
      ctx.stroke();
      ctx.textAlign = sec === 0 ? 'left' : sec === 60 ? 'right' : 'center';
      ctx.fillText(`${sec}s`, tx, axisY + 3.5);
    }

    // Milestone pips above timeline with horizontal collision guard
    const sorted = [...m.milestones].sort((a, b) => a.tick - b.tick);
    const minPipGap = compact ? 9 : 11;
    let lastPipX = -Infinity;
    for (const ev of sorted) {
      const px = L.plotX + (ev.tick / LAST_TICK) * L.plotW;
      const reached = m.tick >= ev.tick;
      const col = ev.kind === 'contain'
        ? SECTION_PALETTE.savedGreen
        : (ev.kind === 'jam' || ev.kind === 'lost' || ev.kind === 'mark' || ev.kind === 'smoke')
          ? SECTION_PALETTE.oxblood
          : SECTION_PALETTE.ink;
      ctx.strokeStyle = col;
      ctx.fillStyle = reached ? col : 'rgba(241, 228, 200, 0.9)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(px, axisY - 3.5);
      ctx.lineTo(px, axisY + 1.0);
      ctx.stroke();

      if (px - lastPipX >= minPipGap) {
        ctx.font = `bold ${compact ? 5.8 : 6.6}px ${MONO_STACK}`;
        ctx.fillStyle = col;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(ev.code, px, axisY - 3.8);
        lastPipX = px;
      }
    }

    // Playhead needle
    const curX = L.plotX + (m.tick / LAST_TICK) * L.plotW;
    ctx.strokeStyle = SECTION_PALETTE.oxblood;
    ctx.lineWidth = compact ? 1.2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(curX, axisY - (compact ? 6.5 : 8));
    ctx.lineTo(curX, axisY + 3);
    ctx.stroke();

    // Right-aligned desktop legend distinguishing delayed box observation from hall readings
    if (!compact) {
      ctx.font = `italic 7.0px ${FONT_STACK}`;
      ctx.fillStyle = SECTION_PALETTE.inkSoft;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const note = lang === 'ru'
        ? 'M отметка · B ложа (лаг) · J клин · C удержан · L утрата · S дым / H тепло'
        : 'M mark · B box (lag) · J jam · C contained · L lost · S tracer / H heat';
      ctx.fillText(note, L.plotX + L.plotW * 0.5, height - 1);
    }
    ctx.restore();
  } finally {
    ctx.restore();
  }
}
