/**
 * THE THIRD KNOCK · P3 Twin Strip Chart (src/engineering/strip.ts).
 * Contract version: le-peletier/1.
 *
 * Interactive 19th-century copperplate strip chart comparing `base` and `choice`
 * across synchronized model time 0..60 s (0..LAST_TICK). Transparent canvas
 * (caller supplies warm paper #f1e4c8 and DPR transform).
 *
 * Monochrome-safe line grammar:
 *  - base:   iron-black (#1b1814), dashed [4.5, 2.5], hollow circle marker
 *  - choice: oxblood (#8a201c), solid, filled diamond marker
 *  - breach: dotted oxblood effective seal curve (1 - effectiveM2 / portalArea)
 *  - uncertainty: faint engraved width-envelope ribbon (12.0..13.2 m) cached per Run
 *
 * Zero DOM globals, zero Path2D, zero side effects on caller state.
 * Per-run sampled curves are cached in a WeakMap so repeated scrubbing is O(samples).
 */
import { LAST_TICK, SITE, type Run } from '../contracts/index';
import {
  BOX_SMOKE_THRESHOLD,
  DOSE_LOST,
  DOSE_REPAIRABLE,
  FPS,
  MARK_CLOSURE,
  PORTAL_HEIGHT_M,
  getRunTelemetry,
  simulate,
} from '../sim/index';
import { instrument } from './instrument';
import { SECTION_PALETTE, type SectionLang } from './section';

const STRIDE_TICKS = 12; // 151 samples over 0..1800 (0.4 s resolution)
const FONT_STACK = 'Georgia, "Times New Roman", serif';
const MONO_STACK = '"Courier New", Consolas, monospace';

interface CachedSeries {
  readonly ticks: readonly number[];
  readonly closure: readonly number[];
  readonly effSeal: readonly number[];
  readonly box: readonly number[];
  readonly hallDose: readonly number[];
  readonly fire: readonly number[];
  readonly hasBreach: boolean;
  readonly jamTick: number | null;
  readonly boxMin: readonly number[] | null;
  readonly boxMax: readonly number[] | null;
  readonly doseMin: readonly number[] | null;
  readonly doseMax: readonly number[] | null;
}

const stripCache = new WeakMap<Run, CachedSeries>();

export interface StripTrackRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface StripLayout {
  readonly width: number;
  readonly height: number;
  readonly compact: boolean;
  readonly headerH: number;
  readonly axisH: number;
  readonly plotX: number;
  readonly plotW: number;
  readonly tracks: readonly [StripTrackRect, StripTrackRect, StripTrackRect];
  toX(tick: number): number;
}

function clampTick(tick: number): number {
  if (!Number.isFinite(tick)) return 0;
  const r = Math.round(tick);
  if (r <= 0) return 0;
  if (r >= LAST_TICK) return LAST_TICK;
  return r;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function fmt(n: number, digits = 1): string {
  return Number.isFinite(n) ? n.toFixed(digits) : '0';
}

function sampleTicks(): number[] {
  const arr: number[] = [];
  for (let t = 0; t <= LAST_TICK; t += STRIDE_TICKS) arr.push(t);
  if (arr[arr.length - 1] !== LAST_TICK) arr.push(LAST_TICK);
  return arr;
}

function getCachedSeries(run: Run, withEnvelope: boolean): CachedSeries {
  const hit = stripCache.get(run);
  if (hit && (!withEnvelope || hit.boxMin !== null || !getRunTelemetry(run))) {
    return hit;
  }

  const ticks = sampleTicks();
  const hasTel = Boolean(getRunTelemetry(run));
  const rawW = run.input.portalWidth;
  const portalW = Number.isFinite(rawW) && rawW > 0 ? rawW : SITE.portalWidth;
  const portalArea = PORTAL_HEIGHT_M * portalW;

  const closure: number[] = [];
  const effSeal: number[] = [];
  const box: number[] = [];
  const hallDose: number[] = [];
  const fire: number[] = [];
  let hasBreach = false;

  for (const t of ticks) {
    const f = run.at(t);
    const inst = instrument(run, t);
    closure.push(f.closure);
    const seal = portalArea > 0 ? clamp01(1 - inst.effectiveM2 / portalArea) : f.closure;
    effSeal.push(seal);
    box.push(inst.box);
    hallDose.push(f.zones.hall.dose);
    fire.push(inst.fire);
    if (inst.breach > 0.001) hasBreach = true;
  }

  const jamEv = run.events.find((e) => e.kind === 'jam');
  let boxMin: number[] | null = null;
  let boxMax: number[] | null = null;
  let doseMin: number[] | null = null;
  let doseMax: number[] | null = null;

  if (withEnvelope && hasTel) {
    // Compute width uncertainty envelope [12.0 m .. 13.2 m] once per real choice Run.
    const rNarrow = simulate({ ...run.input, portalWidth: 12.0 });
    const rWide = simulate({ ...run.input, portalWidth: 13.2 });
    boxMin = [];
    boxMax = [];
    doseMin = [];
    doseMax = [];
    for (let i = 0; i < ticks.length; i++) {
      const t = ticks[i]!;
      const bn = instrument(rNarrow, t).box;
      const bw = instrument(rWide, t).box;
      const bc = box[i]!;
      boxMin.push(Math.min(bn, bc, bw));
      boxMax.push(Math.max(bn, bc, bw));

      const dn = rNarrow.at(t).zones.hall.dose;
      const dw = rWide.at(t).zones.hall.dose;
      const dc = hallDose[i]!;
      doseMin.push(Math.min(dn, dc, dw));
      doseMax.push(Math.max(dn, dc, dw));
    }
  }

  const series: CachedSeries = {
    ticks,
    closure,
    effSeal,
    box,
    hallDose,
    fire,
    hasBreach,
    jamTick: jamEv?.tick ?? null,
    boxMin,
    boxMax,
    doseMin,
    doseMax,
  };
  stripCache.set(run, series);
  return series;
}

/** Deterministic 3-track layout for phone (310×180) and desktop (600×250). */
export function computeStripLayout(width: number, height: number): StripLayout {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const compact = w < 440 || h < 210;

  const headerH = compact ? 18 : 22;
  const axisH = compact ? 16 : 20;
  const padL = compact ? 28 : 42;
  const padR = compact ? 8 : 14;
  const gap = compact ? 13 : 16;
  const topPad = compact ? 12 : 14;
  const botPad = compact ? 3 : 4;

  const plotX = padL;
  const plotW = Math.max(1, w - padL - padR);
  const availH = Math.max(3, h - headerH - axisH - topPad - botPad - gap * 2);
  const trackH = availH / 3;

  const y0 = headerH + topPad;
  const t0: StripTrackRect = { x: plotX, y: y0, w: plotW, h: trackH };
  const t1: StripTrackRect = { x: plotX, y: y0 + trackH + gap, w: plotW, h: trackH };
  const t2: StripTrackRect = { x: plotX, y: y0 + (trackH + gap) * 2, w: plotW, h: trackH };

  return {
    width: w,
    height: h,
    compact,
    headerH,
    axisH,
    plotX,
    plotW,
    tracks: [t0, t1, t2],
    toX: (tick: number) => plotX + (clampTick(tick) / LAST_TICK) * plotW,
  };
}

function curvesIdentical(a: CachedSeries, b: CachedSeries): boolean {
  if (a.ticks.length !== b.ticks.length || a.hasBreach !== b.hasBreach) return false;
  for (let i = 0; i < a.ticks.length; i++) {
    if (
      Math.abs(a.closure[i]! - b.closure[i]!) > 1e-6 ||
      Math.abs(a.box[i]! - b.box[i]!) > 1e-6 ||
      Math.abs(a.hallDose[i]! - b.hallDose[i]!) > 1e-6
    ) {
      return false;
    }
  }
  return true;
}

function drawPolyline(
  ctx: CanvasRenderingContext2D,
  ticks: readonly number[],
  values: readonly number[],
  toX: (t: number) => number,
  rect: StripTrackRect,
  yMax: number,
  strokeStyle: string,
  lineWidth: number,
  dash: readonly number[],
): void {
  if (ticks.length === 0 || yMax <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x - 1, rect.y - 1, rect.w + 2, rect.h + 2);
  ctx.clip();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.setLineDash([...dash]);
  ctx.beginPath();
  for (let i = 0; i < ticks.length; i++) {
    const px = toX(ticks[i]!);
    const py = rect.y + rect.h - clamp01(values[i]! / yMax) * rect.h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawEnvelope(
  ctx: CanvasRenderingContext2D,
  ticks: readonly number[],
  mins: readonly number[],
  maxs: readonly number[],
  toX: (t: number) => number,
  rect: StripTrackRect,
  yMax: number,
): void {
  if (ticks.length < 2 || yMax <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  ctx.fillStyle = 'rgba(138, 32, 28, 0.11)';
  ctx.beginPath();
  for (let i = 0; i < ticks.length; i++) {
    const px = toX(ticks[i]!);
    const py = rect.y + rect.h - clamp01(maxs[i]! / yMax) * rect.h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  for (let i = ticks.length - 1; i >= 0; i--) {
    const px = toX(ticks[i]!);
    const py = rect.y + rect.h - clamp01(mins[i]! / yMax) * rect.h;
    ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRefLine(
  ctx: CanvasRenderingContext2D,
  rect: StripTrackRect,
  frac: number,
  color: string,
  dash: readonly number[],
): number {
  const py = rect.y + rect.h - clamp01(frac) * rect.h;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.65;
  ctx.setLineDash([...dash]);
  ctx.beginPath();
  ctx.moveTo(rect.x, py);
  ctx.lineTo(rect.x + rect.w, py);
  ctx.stroke();
  ctx.restore();
  return py;
}

function drawTrackFrame(
  ctx: CanvasRenderingContext2D,
  rect: StripTrackRect,
  title: string,
  yTopLabel: string,
  compact: boolean,
): void {
  ctx.save();
  // Engraved hairline frame
  ctx.strokeStyle = SECTION_PALETTE.inkFaint;
  ctx.lineWidth = 0.7;
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

  // Quarter-time grid ticks inside track
  ctx.strokeStyle = SECTION_PALETTE.inkHair;
  ctx.beginPath();
  for (const frac of [0.25, 0.5, 0.75]) {
    const gx = rect.x + rect.w * frac;
    ctx.moveTo(gx, rect.y);
    ctx.lineTo(gx, rect.y + rect.h);
  }
  ctx.stroke();

  // Track caption above top-left border
  ctx.font = `${compact ? 6.6 : 7.6}px ${FONT_STACK}`;
  ctx.fillStyle = SECTION_PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(title, rect.x, rect.y - 2);

  // Y scale ticks on left gutter
  ctx.font = `${compact ? 5.6 : 6.4}px ${MONO_STACK}`;
  ctx.fillStyle = SECTION_PALETTE.inkSoft;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(yTopLabel, rect.x - 3, rect.y);
  ctx.textBaseline = 'bottom';
  ctx.fillText('0', rect.x - 3, rect.y + rect.h);
  ctx.restore();
}

function drawNeedleMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: 'base' | 'choice',
  r: number,
): void {
  ctx.save();
  if (kind === 'base') {
    ctx.fillStyle = SECTION_PALETTE.chalkWhite;
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = SECTION_PALETTE.oxblood;
    ctx.strokeStyle = SECTION_PALETTE.chalkWhite;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y - r * 1.15);
    ctx.lineTo(x + r * 1.15, y);
    ctx.lineTo(x, y + r * 1.15);
    ctx.lineTo(x - r * 1.15, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Accessible localized readout for the twin strip chart at tick. */
export function stripReadout(base: Run, choice: Run, tick: number, lang: SectionLang): string {
  const t = clampTick(tick);
  const bf = base.at(t);
  const cf = choice.at(t);
  const bi = instrument(base, t);
  const ci = instrument(choice, t);
  if (lang === 'ru') {
    return (
      `Синхронная лента t=${fmt(t / FPS)} с: ` +
      `база закрытие ${Math.round(bf.closure * 100)}%, зонд ${fmt(bi.box, 2)}/${fmt(bi.detect, 2)}, доза зала ${fmt(bf.zones.hall.dose, 2)}; ` +
      `выбор закрытие ${Math.round(cf.closure * 100)}% (прогар ${Math.round(ci.breach * 100)}%), зонд ${fmt(ci.box, 2)}/${fmt(ci.detect, 2)}, доза зала ${fmt(cf.zones.hall.dose, 2)}. ` +
      `Лента отражает ширину 12,0–13,2 м.`
    );
  }
  return (
    `Twin strip chart t=${fmt(t / FPS)} s: ` +
    `base closure ${Math.round(bf.closure * 100)}%, probe ${fmt(bi.box, 2)}/${fmt(bi.detect, 2)}, hall dose ${fmt(bf.zones.hall.dose, 2)}; ` +
    `choice closure ${Math.round(cf.closure * 100)}% (breach ${Math.round(ci.breach * 100)}%), probe ${fmt(ci.box, 2)}/${fmt(ci.detect, 2)}, hall dose ${fmt(cf.zones.hall.dose, 2)}. ` +
    `Shaded band spans 12.0–13.2 m width uncertainty.`
  );
}

/**
 * Draw the synchronized 19th-century twin strip chart on a caller-owned
 * transparent Canvas2D context (caller supplies #f1e4c8 paper & DPR transform).
 */
export function drawStrip(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  base: Run,
  choice: Run,
  tick: number,
  lang: SectionLang,
): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return;
  }

  const L = computeStripLayout(width, height);
  const compact = L.compact;
  const t = clampTick(tick);
  const sBase = getCachedSeries(base, false);
  const sChoice = getCachedSeries(choice, true);
  const same = curvesIdentical(sBase, sChoice);

  const [tr0, tr1, tr2] = L.tracks;

  // Shared vertical scales across both runs for honest visual comparison
  let maxBox = BOX_SMOKE_THRESHOLD * 2;
  let maxDose = DOSE_LOST.hall * 1.1;
  for (let i = 0; i < sBase.box.length; i++) {
    if (sBase.box[i]! > maxBox) maxBox = sBase.box[i]!;
    if (sChoice.box[i]! > maxBox) maxBox = sChoice.box[i]!;
    if (sChoice.boxMax && sChoice.boxMax[i]! > maxBox) maxBox = sChoice.boxMax[i]!;
    if (sBase.hallDose[i]! > maxDose) maxDose = sBase.hallDose[i]!;
    if (sChoice.hallDose[i]! > maxDose) maxDose = sChoice.hallDose[i]!;
    if (sChoice.doseMax && sChoice.doseMax[i]! > maxDose) maxDose = sChoice.doseMax[i]!;
  }
  maxBox = Math.ceil(maxBox * 10) / 10;
  maxDose = Math.ceil(maxDose / 5) * 5;

  const bf = base.at(t);
  const cf = choice.at(t);
  const bi = instrument(base, t);
  const ci = instrument(choice, t);
  const nx = L.toX(t);
  const baseArea = PORTAL_HEIGHT_M * (Number.isFinite(base.input.portalWidth) && base.input.portalWidth > 0 ? base.input.portalWidth : SITE.portalWidth);
  const choiceArea = PORTAL_HEIGHT_M * (Number.isFinite(choice.input.portalWidth) && choice.input.portalWidth > 0 ? choice.input.portalWidth : SITE.portalWidth);

  ctx.save();
  try {
    ctx.clearRect(0, 0, width, height);

    /* ── Header: time + monochrome legend + identical badge ── */
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(L.plotX, L.headerH);
    ctx.lineTo(L.plotX + L.plotW, L.headerH);
    ctx.stroke();

    ctx.font = `${compact ? 7.6 : 8.8}px ${FONT_STACK}`;
    ctx.fillStyle = SECTION_PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const timeLabel = compact
      ? `t=${fmt(t / FPS, 1)}s`
      : `${lang === 'ru' ? 'ЛЕНТА' : 'STRIP'} · t=${fmt(t / FPS, 1)}s`;
    ctx.fillText(timeLabel, L.plotX, L.headerH * 0.5);

    const legendRight = L.plotX + L.plotW;
    ctx.textAlign = 'right';
    ctx.font = `${compact ? 6.6 : 7.4}px ${MONO_STACK}`;
    if (same) {
      ctx.fillStyle = SECTION_PALETTE.inkSoft;
      ctx.fillText(
        lang === 'ru' ? 'СОВПАДАЮТ' : 'IDENTICAL',
        legendRight,
        L.headerH * 0.5,
      );
    } else {
      const chLbl = lang === 'ru' ? 'выбор' : 'choice';
      const baLbl = lang === 'ru' ? 'база' : 'base';
      ctx.fillStyle = SECTION_PALETTE.oxblood;
      ctx.fillText(`─── ${chLbl}`, legendRight, L.headerH * 0.5);
      const chW = ctx.measureText(`─── ${chLbl}`).width;
      ctx.fillStyle = SECTION_PALETTE.ink;
      ctx.fillText(`--- ${baLbl}`, legendRight - chW - (compact ? 6 : 12), L.headerH * 0.5);
    }

    /* ── Track 1: Screen travel (closure) & effective seal ── */
    drawTrackFrame(
      ctx,
      tr0,
      lang === 'ru'
        ? (compact ? 'Ход преграды' : 'Ход преграды · пунктир: с прогаром')
        : compact ? 'Screen travel' : 'Screen travel · dotted: w/ breach',
      '100%',
      compact,
    );
    drawRefLine(ctx, tr0, MARK_CLOSURE, SECTION_PALETTE.oxbloodSoft, [2.5, 2.0]);
    if (sBase.hasBreach) {
      drawPolyline(ctx, sBase.ticks, sBase.effSeal, L.toX, tr0, 1, SECTION_PALETTE.inkFaint, 0.9, [1.5, 1.5]);
    }
    drawPolyline(ctx, sBase.ticks, sBase.closure, L.toX, tr0, 1, SECTION_PALETTE.ink, 1.15, [4.5, 2.5]);
    if (sChoice.hasBreach) {
      drawPolyline(ctx, sChoice.ticks, sChoice.effSeal, L.toX, tr0, 1, SECTION_PALETTE.oxbloodSoft, 1.0, [1.5, 1.8]);
    }
    drawPolyline(ctx, sChoice.ticks, sChoice.closure, L.toX, tr0, 1, SECTION_PALETTE.oxblood, 1.5, []);

    // Actual right-side value tag inside track 1
    ctx.font = `${compact ? 5.6 : 6.4}px ${MONO_STACK}`;
    ctx.fillStyle = SECTION_PALETTE.oxblood;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    const cPct = Math.round(cf.closure * 100);
    const ePct = choiceArea > 0 ? Math.round(clamp01(1 - ci.effectiveM2 / choiceArea) * 100) : cPct;
    ctx.fillText(
      sChoice.hasBreach && ci.breach > 0.001 ? `${cPct}% / ${ePct}%` : `${cPct}%`,
      tr0.x + tr0.w - 2,
      tr0.y - 2,
    );

    // Event markers on Track 1 (mark M, jam ×)
    const drawPin = (tickVal: number | null, glyph: string, color: string, yFrac: number) => {
      if (tickVal === null) return;
      const px = L.toX(tickVal);
      const py = tr0.y + tr0.h - yFrac * tr0.h;
      ctx.save();
      ctx.fillStyle = color;
      ctx.font = `bold ${compact ? 6.0 : 6.8}px ${MONO_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(glyph, Math.max(tr0.x + 4, Math.min(tr0.x + tr0.w - 4, px)), Math.max(tr0.y + 8, py - 2));
      ctx.restore();
    };
    if (choice.markTick !== null) drawPin(choice.markTick, 'M', SECTION_PALETTE.oxblood, MARK_CLOSURE);
    if (sChoice.jamTick !== null) drawPin(sChoice.jamTick, '×', SECTION_PALETTE.oxblood, choice.at(sChoice.jamTick).closure);

    /* ── Track 2: Delayed box probe (native units vs detect threshold) ── */
    drawTrackFrame(
      ctx,
      tr1,
      lang === 'ru'
        ? (compact ? 'Зонд в ложе (лаг)' : 'Зонд в ложе (лаг) · полоса 12–13.2 м')
        : compact ? 'Box probe (lag)' : 'Box probe (lag) · band 12–13.2 m',
      fmt(maxBox, 1),
      compact,
    );
    if (sChoice.boxMin && sChoice.boxMax) {
      drawEnvelope(ctx, sChoice.ticks, sChoice.boxMin, sChoice.boxMax, L.toX, tr1, maxBox);
    }
    drawRefLine(ctx, tr1, BOX_SMOKE_THRESHOLD / maxBox, SECTION_PALETTE.oxbloodSoft, [3.0, 2.0]);
    drawPolyline(ctx, sBase.ticks, sBase.box, L.toX, tr1, maxBox, SECTION_PALETTE.ink, 1.15, [4.5, 2.5]);
    drawPolyline(ctx, sChoice.ticks, sChoice.box, L.toX, tr1, maxBox, SECTION_PALETTE.oxblood, 1.5, []);
    if (choice.smokeTick !== null) {
      const px = L.toX(choice.smokeTick);
      const py = tr1.y + tr1.h - clamp01(BOX_SMOKE_THRESHOLD / maxBox) * tr1.h;
      ctx.save();
      ctx.fillStyle = SECTION_PALETTE.oxblood;
      ctx.font = `bold ${compact ? 6.0 : 6.8}px ${MONO_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('B', Math.max(tr1.x + 4, Math.min(tr1.x + tr1.w - 4, px)), Math.max(tr1.y + 8, py - 2));
      ctx.restore();
    }
    ctx.font = `${compact ? 5.6 : 6.4}px ${MONO_STACK}`;
    ctx.fillStyle = ci.box >= ci.detect ? SECTION_PALETTE.oxblood : SECTION_PALETTE.inkSoft;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${fmt(ci.box, 2)}/${fmt(ci.detect, 2)}`, tr1.x + tr1.w - 2, tr1.y - 2);

    /* ── Track 3: Hall thermal dose ── */
    drawTrackFrame(
      ctx,
      tr2,
      lang === 'ru'
        ? (compact ? 'Доза зала' : 'Тепловая доза зала · 1.6 / 15')
        : compact ? 'Hall heat dose' : 'Hall heat dose · 1.6 / 15',
      fmt(maxDose, 0),
      compact,
    );
    if (sChoice.doseMin && sChoice.doseMax) {
      drawEnvelope(ctx, sChoice.ticks, sChoice.doseMin, sChoice.doseMax, L.toX, tr2, maxDose);
    }
    drawRefLine(ctx, tr2, DOSE_REPAIRABLE.hall / maxDose, SECTION_PALETTE.inkFaint, [2.0, 2.0]);
    drawRefLine(ctx, tr2, DOSE_LOST.hall / maxDose, SECTION_PALETTE.oxbloodSoft, [3.0, 2.0]);
    drawPolyline(ctx, sBase.ticks, sBase.hallDose, L.toX, tr2, maxDose, SECTION_PALETTE.ink, 1.15, [4.5, 2.5]);
    drawPolyline(ctx, sChoice.ticks, sChoice.hallDose, L.toX, tr2, maxDose, SECTION_PALETTE.oxblood, 1.5, []);
    ctx.font = `${compact ? 5.6 : 6.4}px ${MONO_STACK}`;
    ctx.fillStyle = cf.zones.hall.dose >= DOSE_LOST.hall ? SECTION_PALETTE.oxblood : SECTION_PALETTE.inkSoft;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      compact ? `D${fmt(cf.zones.hall.dose, 1)}` : `D${fmt(cf.zones.hall.dose, 1)} · q${Math.round(ci.fire * 100)}%`,
      tr2.x + tr2.w - 2,
      tr2.y - 2,
    );

    /* ── Synchronized moving inspection needle + markers ── */
    ctx.save();
    ctx.strokeStyle = SECTION_PALETTE.oxbloodSoft;
    ctx.lineWidth = compact ? 0.9 : 1.1;
    ctx.beginPath();
    ctx.moveTo(nx, tr0.y - 2);
    ctx.lineTo(nx, tr2.y + tr2.h + 2);
    ctx.stroke();
    ctx.restore();

    const r = compact ? 2.1 : 2.6;
    drawNeedleMarker(ctx, nx, tr0.y + tr0.h - clamp01(bf.closure) * tr0.h, 'base', r);
    drawNeedleMarker(ctx, nx, tr0.y + tr0.h - clamp01(cf.closure) * tr0.h, 'choice', r);
    drawNeedleMarker(ctx, nx, tr1.y + tr1.h - clamp01(bi.box / maxBox) * tr1.h, 'base', r);
    drawNeedleMarker(ctx, nx, tr1.y + tr1.h - clamp01(ci.box / maxBox) * tr1.h, 'choice', r);
    drawNeedleMarker(ctx, nx, tr2.y + tr2.h - clamp01(bf.zones.hall.dose / maxDose) * tr2.h, 'base', r);
    drawNeedleMarker(ctx, nx, tr2.y + tr2.h - clamp01(cf.zones.hall.dose / maxDose) * tr2.h, 'choice', r);

    /* ── Bottom shared time axis (0..60 s) ── */
    const axY = tr2.y + tr2.h + 4;
    ctx.font = `${compact ? 5.8 : 6.8}px ${MONO_STACK}`;
    ctx.fillStyle = SECTION_PALETTE.inkSoft;
    ctx.textBaseline = 'top';
    for (const sec of [0, 15, 30, 45, 60]) {
      const tx = L.plotX + (sec / 60) * L.plotW;
      ctx.textAlign = sec === 0 ? 'left' : sec === 60 ? 'right' : 'center';
      ctx.fillText(`${sec}s`, tx, axY);
    }

    // Subtle no-event indicator if neither run recorded mark/smoke/jam/contain/lost
    const anyEv =
      base.markTick !== null ||
      base.smokeTick !== null ||
      choice.markTick !== null ||
      choice.smokeTick !== null ||
      sChoice.jamTick !== null ||
      baseArea < 0;
    if (!anyEv && !compact) {
      ctx.font = `italic 6.5px ${FONT_STACK}`;
      ctx.fillStyle = SECTION_PALETTE.inkSoft;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(lang === 'ru' ? 'без событий' : 'no events', L.plotX + L.plotW * 0.5, axY + 8);
    }
  } finally {
    ctx.restore();
  }
}
