/**
 * THE THIRD KNOCK · P5 Precision Comparison Loupe / Gauge (src/engineering/gauge.ts).
 * Contract version: le-peletier/1.
 *
 * Magnifies the first physical divergence (down to sub-millimetre differences
 * such as 0.67 mm at tick 25 that are invisible on the full 13.8 m portal) AND
 * clearly exposes macro disparities (gap, chalk 0.55 m, jam, charred breach,
 * and effective open area).
 *
 * Transparent copperplate engraving on caller's #f1e4c8 warm paper (DPR transform
 * supplied by caller). Zero DOM globals, zero Path2D, zero simulation work on draw,
 * zero side effects on caller state.
 */
import { LAST_TICK, SITE, type Run } from '../contracts/index';
import { FPS, MARK_HEIGHT_M, PORTAL_HEIGHT_M } from '../sim/index';
import { instrument } from './instrument';
import { SECTION_PALETTE, drawCopperplateHatch, type SectionLang } from './section';

const FONT_STACK = 'Georgia, "Times New Roman", serif';
const MONO_STACK = '"Courier New", Consolas, monospace';

export type GaugeRegime = 'equal' | 'micro' | 'macro';

export interface GaugeBranchSample {
  readonly gapM: number;
  readonly closure: number;
  readonly openM2: number;
  readonly coveredM2: number;
  readonly effectiveM2: number;
  readonly breach: number;
  readonly stageFabric: number;
  readonly jammed: boolean;
  readonly markCrossed: boolean;
  /** Downward edge speed estimate (m/s) via centered finite differences (clamped at ends). */
  readonly speedMps: number;
}

export interface GaugeSample {
  readonly tick: number;
  readonly timeSec: number;
  readonly base: GaugeBranchSample;
  readonly choice: GaugeBranchSample;
  /** choice.gapM - base.gapM (negative means choice closed further). */
  readonly deltaGapM: number;
  readonly absDeltaGapMm: number;
  /** choice.effectiveM2 - base.effectiveM2 (includes any breach). */
  readonly deltaEffectiveM2: number;
  /** choice.breach - base.breach. */
  readonly deltaBreach: number;
  readonly windowMinM: number;
  readonly windowMaxM: number;
  readonly windowSpanM: number;
  readonly isEqual: boolean;
  readonly chalkInWindow: boolean;
  readonly regime: GaugeRegime;
}

export interface GaugeLayout {
  readonly width: number;
  readonly height: number;
  readonly compact: boolean;
  readonly headerH: number;
  readonly footerH: number;
  readonly rulerX: number;
  readonly rulerW: number;
  readonly plotX: number;
  readonly plotY: number;
  readonly plotW: number;
  readonly plotH: number;
  readonly colGap: number;
  readonly colW: number;
  readonly statsX: number;
  readonly statsW: number;
  toY(elevM: number, minM: number, maxM: number): number;
}

function clampTick(tick: number): number {
  if (!Number.isFinite(tick)) return 0;
  const r = Math.round(tick);
  if (r <= 0) return 0;
  if (r >= LAST_TICK) return LAST_TICK;
  return r;
}

function fmt(n: number, digits = 2): string {
  return Number.isFinite(n) ? n.toFixed(digits) : '0';
}

function fmtDeltaMmOrM(deltaM: number, lang: SectionLang): string {
  const abs = Math.abs(deltaM);
  const sign = deltaM > 1e-9 ? '+' : deltaM < -1e-9 ? '−' : '';
  if (abs < 0.1) {
    return `${sign}${(abs * 1000).toFixed(2)} ${lang === 'ru' ? 'мм' : 'mm'}`;
  }
  return `${sign}${abs.toFixed(3)} ${lang === 'ru' ? 'м' : 'm'}`;
}

function finiteSpeedMps(run: Run, t: number): number {
  if (t <= 0) {
    return (run.at(0).gapM - run.at(1).gapM) * FPS;
  }
  if (t >= LAST_TICK) {
    return (run.at(LAST_TICK - 1).gapM - run.at(LAST_TICK).gapM) * FPS;
  }
  return ((run.at(t - 1).gapM - run.at(t + 1).gapM) * FPS) * 0.5;
}

function sampleBranch(run: Run, t: number): GaugeBranchSample {
  const f = run.at(t);
  const inst = instrument(run, t);
  return Object.freeze({
    gapM: f.gapM,
    closure: f.closure,
    openM2: f.openM2,
    coveredM2: inst.coveredM2,
    effectiveM2: inst.effectiveM2,
    breach: inst.breach,
    stageFabric: inst.stageFabric,
    jammed: f.jammed,
    markCrossed: run.markTick !== null && t >= run.markTick,
    speedMps: finiteSpeedMps(run, t),
  });
}

/**
 * Pure zero-simulation sample & shared vernier window calculator for A/B loupe.
 * Automatically selects:
 *  - 'equal' when A and B are identical at tick
 *  - 'micro' for small non-perforated gap differences (<= 0.60 m, vernier mm zoom)
 *  - 'macro' for large gap disparity (> 0.60 m) or fabric breach
 */
export function gaugeSample(base: Run, choice: Run, tick: number): GaugeSample {
  const t = clampTick(tick);
  const b = sampleBranch(base, t);
  const c = sampleBranch(choice, t);

  const deltaGapM = c.gapM - b.gapM;
  const absGap = Math.abs(deltaGapM);
  const deltaEffectiveM2 = c.effectiveM2 - b.effectiveM2;
  const deltaBreach = c.breach - b.breach;

  const isEqual =
    absGap <= 1e-6 &&
    Math.abs(deltaEffectiveM2) <= 1e-6 &&
    Math.abs(deltaBreach) <= 1e-6 &&
    b.jammed === c.jammed;

  const hasPerforation = b.breach > 0.001 || c.breach > 0.001;
  let regime: GaugeRegime;
  let windowMinM: number;
  let windowMaxM: number;

  if (isEqual) {
    regime = 'equal';
    const mid = Math.max(0.25, Math.min(PORTAL_HEIGHT_M - 0.25, b.gapM));
    windowMinM = Math.max(0, mid - 0.25);
    windowMaxM = Math.min(PORTAL_HEIGHT_M, mid + 0.25);
  } else if (!hasPerforation && absGap <= 0.60) {
    regime = 'micro';
    const mid = 0.5 * (b.gapM + c.gapM);
    const halfSpan = Math.max(0.002, Math.min(0.65, Math.max(absGap * 1.85, (MARK_HEIGHT_M > 0 && Math.abs(mid - MARK_HEIGHT_M) < 0.12) ? Math.abs(mid - MARK_HEIGHT_M) * 1.4 + 0.04 : 0.002)));
    windowMinM = Math.max(0, mid - halfSpan);
    windowMaxM = Math.min(PORTAL_HEIGHT_M, mid + halfSpan);
  } else {
    regime = 'macro';
    const hi = Math.max(b.gapM, c.gapM, MARK_HEIGHT_M + 0.35, hasPerforation ? 6.5 : 1.5);
    const lo = 0;
    windowMinM = lo;
    windowMaxM = Math.min(PORTAL_HEIGHT_M, hi * 1.12);
  }

  const windowSpanM = Math.max(1e-4, windowMaxM - windowMinM);
  const chalkInWindow = MARK_HEIGHT_M >= windowMinM && MARK_HEIGHT_M <= windowMaxM;

  return Object.freeze({
    tick: t,
    timeSec: t / FPS,
    base: b,
    choice: c,
    deltaGapM,
    absDeltaGapMm: absGap * 1000,
    deltaEffectiveM2,
    deltaBreach,
    windowMinM,
    windowMaxM,
    windowSpanM,
    isEqual,
    chalkInWindow,
    regime,
  });
}

/** Deterministic layout for 300×196 phone up to 670×255 desktop. */
export function computeGaugeLayout(width: number, height: number): GaugeLayout {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const compact = w < 460 || h < 220;

  const headerH = compact ? 20 : 24;
  const footerH = compact ? 20 : 22;
  const rulerW = compact ? 38 : 54;
  const statsW = compact ? 86 : 168;
  const padL = compact ? 6 : 10;
  const padR = compact ? 6 : 10;
  const colGap = compact ? 14 : 26;

  const rulerX = padL;
  const plotX = rulerX + rulerW + (compact ? 4 : 8);
  const plotY = headerH + (compact ? 14 : 16);
  const plotW = Math.max(20, w - plotX - statsW - padR - (compact ? 6 : 12));
  const plotH = Math.max(20, h - plotY - footerH - 4);
  const colW = Math.max(8, (plotW - colGap) * 0.5);
  const statsX = plotX + plotW + (compact ? 6 : 12);

  return {
    width: w,
    height: h,
    compact,
    headerH,
    footerH,
    rulerX,
    rulerW,
    plotX,
    plotY,
    plotW,
    plotH,
    colGap,
    colW,
    statsX,
    statsW,
    toY: (elevM: number, minM: number, maxM: number) => {
      const span = Math.max(1e-6, maxM - minM);
      const frac = Math.max(0, Math.min(1, (elevM - minM) / span));
      return plotY + (1 - frac) * plotH;
    },
  };
}

/** Accessible localized description of the precision edge loupe (never claims validation). */
export function gaugeReadout(base: Run, choice: Run, tick: number, lang: SectionLang): string {
  const s = gaugeSample(base, choice, tick);
  const dTxt = fmtDeltaMmOrM(s.deltaGapM, lang);
  if (lang === 'ru') {
    const eqNote = s.isEqual
      ? 'состояния полностью совпадают (нулевая разница).'
      : `разница просвета ${dTxt}, разница эфф. площади ${s.deltaEffectiveM2 >= 0 ? '+' : '−'}${Math.abs(s.deltaEffectiveM2).toFixed(2)} м².`;
    const regNote = s.regime === 'micro' ? 'увеличенная шкала в мм' : s.regime === 'macro' ? 'полный размах до пола' : 'общая шкала';
    return (
      `Лупа сравнения (иллюстративная модель, не валидация), t=${fmt(s.timeSec, 2)} с (тик ${s.tick}), ${regNote}: ${eqNote} ` +
      `A: просвет ${s.base.gapM.toFixed(4)} м, v=${s.base.speedMps.toFixed(2)} м/с, эфф. ${s.base.effectiveM2.toFixed(1)} м²` +
      `${s.base.jammed ? ', клин' : ''}${s.base.breach > 0.001 ? `, прогар ${Math.round(s.base.breach * 100)}%` : ''}. ` +
      `B: просвет ${s.choice.gapM.toFixed(4)} м, v=${s.choice.speedMps.toFixed(2)} м/с, эфф. ${s.choice.effectiveM2.toFixed(1)} м²` +
      `${s.choice.jammed ? ', клин' : ''}${s.choice.breach > 0.001 ? `, прогар ${Math.round(s.choice.breach * 100)}%` : ''}.`
    );
  }
  const eqNote = s.isEqual
    ? 'states are exactly equal (zero difference).'
    : `gap difference ${dTxt}, effective area difference ${s.deltaEffectiveM2 >= 0 ? '+' : '−'}${Math.abs(s.deltaEffectiveM2).toFixed(2)} m².`;
  const regNote = s.regime === 'micro' ? 'local mm zoom' : s.regime === 'macro' ? 'full span to floor' : 'shared scale';
  return (
    `Comparison loupe (illustrative model, not validated), t=${fmt(s.timeSec, 2)} s (tick ${s.tick}), ${regNote}: ${eqNote} ` +
    `A: gap ${s.base.gapM.toFixed(4)} m, v=${s.base.speedMps.toFixed(2)} m/s, eff ${s.base.effectiveM2.toFixed(1)} m²` +
    `${s.base.jammed ? ', jammed' : ''}${s.base.breach > 0.001 ? `, breach ${Math.round(s.base.breach * 100)}%` : ''}. ` +
    `B: gap ${s.choice.gapM.toFixed(4)} m, v=${s.choice.speedMps.toFixed(2)} m/s, eff ${s.choice.effectiveM2.toFixed(1)} m²` +
    `${s.choice.jammed ? ', jammed' : ''}${s.choice.breach > 0.001 ? `, breach ${Math.round(s.choice.breach * 100)}%` : ''}.`
  );
}

function drawColumn(
  ctx: CanvasRenderingContext2D,
  x: number,
  w: number,
  L: GaugeLayout,
  branch: GaugeBranchSample,
  s: GaugeSample,
  isChoice: boolean,
  compact: boolean,
): void {
  const { plotY, plotH } = L;
  const edgeY = L.toY(branch.gapM, s.windowMinM, s.windowMaxM);
  const clippedTop = branch.gapM > s.windowMaxM;
  const clippedBot = branch.gapM < s.windowMinM;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, plotY, w, plotH);
  ctx.clip();

  // Curtain body occupies everything ABOVE edgeY (elev > gapM)
  const bodyH = Math.max(0, Math.min(plotH, edgeY - plotY));
  if (bodyH > 0.5) {
    if (isChoice) {
      ctx.fillStyle = 'rgba(138, 32, 28, 0.09)';
      ctx.fillRect(x, plotY, w, bodyH);
      drawCopperplateHatch(ctx, x, plotY, w, bodyH, compact ? 6 : 7, 'rgba(138, 32, 28, 0.25)', 0.65, 1);
      drawCopperplateHatch(ctx, x, plotY, w, bodyH, compact ? 8 : 9, 'rgba(138, 32, 28, 0.16)', 0.5, -1);
    } else {
      ctx.fillStyle = 'rgba(27, 24, 20, 0.08)';
      ctx.fillRect(x, plotY, w, bodyH);
      drawCopperplateHatch(ctx, x, plotY, w, bodyH, compact ? 6 : 7, 'rgba(27, 24, 20, 0.22)', 0.65, 1);
    }

    // Macro perforation cutaway when breach > 0
    if (s.regime === 'macro' && branch.breach > 0.001 && bodyH > 12) {
      const holeH = Math.max(10, bodyH * Math.min(0.62, branch.breach * 1.4));
      const holeY = Math.max(plotY + 3, edgeY - holeH - Math.max(4, bodyH * 0.10));
      ctx.fillStyle = 'rgba(241, 228, 200, 0.90)';
      ctx.fillRect(x + 2, holeY, Math.max(4, w - 4), holeH);
      ctx.strokeStyle = isChoice ? SECTION_PALETTE.oxblood : SECTION_PALETTE.ink;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x + 2, holeY); ctx.lineTo(x + w * 0.4, holeY + 2); ctx.lineTo(x + w - 2, holeY - 1);
      ctx.moveTo(x + 2, holeY + holeH); ctx.lineTo(x + w * 0.55, holeY + holeH - 2); ctx.lineTo(x + w - 2, holeY + holeH + 1);
      ctx.stroke();
    }
  }

  // Bottom iron bar / edge line
  if (!clippedTop && !clippedBot) {
    ctx.strokeStyle = isChoice ? SECTION_PALETTE.oxblood : SECTION_PALETTE.ink;
    ctx.lineWidth = isChoice ? 2.2 : 1.6;
    if (!isChoice) ctx.setLineDash([4, 2]);
    ctx.beginPath();
    ctx.moveTo(x, edgeY);
    ctx.lineTo(x + w, edgeY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Jam lock wedge on edge corner
    if (branch.jammed) {
      ctx.fillStyle = SECTION_PALETTE.oxblood;
      ctx.beginPath();
      ctx.moveTo(x + w - 1, edgeY);
      ctx.lineTo(x + w - 8, edgeY - 5);
      ctx.lineTo(x + w - 8, edgeY + 5);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Outer column frame
  ctx.strokeStyle = isChoice ? SECTION_PALETTE.oxbloodSoft : SECTION_PALETTE.inkFaint;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x, plotY, w, plotH);

  // Label cleanly above column
  ctx.font = `bold ${compact ? 7.0 : 8.0}px ${MONO_STACK}`;
  ctx.fillStyle = isChoice ? SECTION_PALETTE.oxblood : SECTION_PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(isChoice ? 'B' : 'A', x + w * 0.5, plotY - 3);
}

/**
 * Draw the transparent copperplate comparison loupe (300×196 .. 670×255 CSS px).
 * Zero simulation work on draw; zero side effects on caller state.
 */
export function drawGauge(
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

  const s = gaugeSample(base, choice, tick);
  const L = computeGaugeLayout(width, height);
  const compact = L.compact;

  ctx.save();
  try {
    ctx.clearRect(0, 0, width, height);

    /* ── Header ── */
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(L.rulerX, L.headerH);
    ctx.lineTo(width - (compact ? 6 : 10), L.headerH);
    ctx.stroke();

    ctx.font = `bold ${compact ? 7.6 : 9.0}px ${FONT_STACK}`;
    ctx.fillStyle = SECTION_PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const modeLbl = s.regime === 'equal'
      ? (lang === 'ru' ? 'РАВНО' : 'EQUAL')
      : s.regime === 'micro'
        ? (lang === 'ru' ? 'ЛУПА (мм)' : 'LOUPE (mm)')
        : (lang === 'ru' ? 'ПОЛНЫЙ ХОД' : 'FULL GAP');
    ctx.fillText(
      compact ? `${modeLbl} · ${fmt(s.timeSec, 1)}s` : `${lang === 'ru' ? 'МЕРНАЯ ЛУПА' : 'MEASURING LOUPE'} · ${modeLbl} · t=${fmt(s.timeSec, 2)}s`,
      L.rulerX,
      L.headerH * 0.5,
    );

    ctx.font = `bold ${compact ? 7.0 : 8.2}px ${MONO_STACK}`;
    ctx.fillStyle = s.isEqual ? SECTION_PALETTE.savedGreen : SECTION_PALETTE.oxblood;
    ctx.textAlign = 'right';
    ctx.fillText(
      s.isEqual ? 'Δ = 0' : `Δ ${fmtDeltaMmOrM(s.deltaGapM, lang)}`,
      width - (compact ? 6 : 10),
      L.headerH * 0.5,
    );

    /* ── Shared Left Vernier Ruler ── */
    const rx = L.rulerX + L.rulerW;
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(rx, L.plotY);
    ctx.lineTo(rx, L.plotY + L.plotH);
    ctx.stroke();

    ctx.font = `${compact ? 5.8 : 6.6}px ${MONO_STACK}`;
    ctx.fillStyle = SECTION_PALETTE.inkSoft;
    ctx.textAlign = 'right';
    for (const frac of [0, 0.5, 1]) {
      const valM = s.windowMinM + frac * s.windowSpanM;
      const py = L.toY(valM, s.windowMinM, s.windowMaxM);
      ctx.beginPath();
      ctx.moveTo(rx - 4, py);
      ctx.lineTo(rx, py);
      ctx.stroke();
      ctx.textBaseline = frac === 0 ? 'bottom' : frac === 1 ? 'top' : 'middle';
      const lbl = s.regime === 'micro'
        ? (frac === 0.5 ? `${valM.toFixed(3)}m` : `${((valM - (s.windowMinM + s.windowSpanM * 0.5)) * 1000).toFixed(1)}mm`)
        : `${valM.toFixed(1)}m`;
      ctx.fillText(lbl, rx - 5, py);
    }

    /* ── Twin A / B Columns on Shared Local Scale ── */
    const xA = L.plotX;
    const xB = L.plotX + L.colW + L.colGap;
    drawColumn(ctx, xA, L.colW, L, s.base, s, false, compact);
    drawColumn(ctx, xB, L.colW, L, s.choice, s, true, compact);

    /* ── Chalk Threshold Line (y = 0.55 m) if inside window ── */
    if (s.chalkInWindow) {
      const yChalk = L.toY(MARK_HEIGHT_M, s.windowMinM, s.windowMaxM);
      ctx.save();
      ctx.strokeStyle = SECTION_PALETTE.oxblood;
      ctx.lineWidth = 1.0;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(xA - 2, yChalk);
      ctx.lineTo(xB + L.colW + 2, yChalk);
      ctx.stroke();
      ctx.restore();
    }

    /* ── Caliper Δ Bracket between Edge A and Edge B ── */
    const yA = L.toY(s.base.gapM, s.windowMinM, s.windowMaxM);
    const yB = L.toY(s.choice.gapM, s.windowMinM, s.windowMaxM);
    if (!s.isEqual && Math.abs(yA - yB) >= 2) {
      const bx = xA + L.colW + L.colGap * 0.5;
      ctx.save();
      ctx.strokeStyle = SECTION_PALETTE.oxblood;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(bx - 3, yA); ctx.lineTo(bx + 3, yA);
      ctx.moveTo(bx, yA); ctx.lineTo(bx, yB);
      ctx.moveTo(bx - 3, yB); ctx.lineTo(bx + 3, yB);
      ctx.stroke();
      ctx.restore();
    }

    /* ── Right Compact Readout Column (zero overlap, honest precision) ── */
    const sx = L.statsX;
    let sy = L.plotY + (compact ? 2 : 6);
    const lineStep = compact ? 11.5 : 15;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const put = (text: string, color: string, bold = false, mono = true) => {
      ctx.font = `${bold ? 'bold ' : ''}${compact ? 6.2 : 7.4}px ${mono ? MONO_STACK : FONT_STACK}`;
      ctx.fillStyle = color;
      ctx.fillText(text, sx, sy);
      sy += lineStep;
    };

    const gPrec = s.regime === 'micro' ? 4 : 2;
    put(`A  ${s.base.gapM.toFixed(gPrec)}m`, SECTION_PALETTE.ink, true);
    if (!compact) put(`   v=${s.base.speedMps.toFixed(2)} m/s`, SECTION_PALETTE.inkSoft);
    put(`   eff ${s.base.effectiveM2.toFixed(1)}m²`, s.base.breach > 0.001 ? SECTION_PALETTE.oxblood : SECTION_PALETTE.inkSoft);
    sy += compact ? 4 : 8;
    put(`B  ${s.choice.gapM.toFixed(gPrec)}m`, SECTION_PALETTE.oxblood, true);
    if (!compact) put(`   v=${s.choice.speedMps.toFixed(2)} m/s`, SECTION_PALETTE.inkSoft);
    put(`   eff ${s.choice.effectiveM2.toFixed(1)}m²`, s.choice.breach > 0.001 ? SECTION_PALETTE.oxblood : SECTION_PALETTE.inkSoft);

    if (s.chalkInWindow) {
      sy += compact ? 3 : 6;
      put(lang === 'ru' ? `мел ${SITE.chalk[1]} м` : `chalk ${SITE.chalk[1]} m`, SECTION_PALETTE.oxblood, false, false);
    }

    if (s.choice.breach > 0.001 || s.base.breach > 0.001) {
      const aBr = s.base.breach > 0.001;
      const bBr = s.choice.breach > 0.001;
      const who = aBr && bBr ? 'A+B' : aBr ? 'A' : 'B';
      const bPct = Math.round(Math.max(s.base.breach, s.choice.breach) * 100);
      put(lang === 'ru' ? `${who}: прогар ${bPct}%` : `${who}: breach ${bPct}%`, SECTION_PALETTE.oxblood, true, false);
    }

    /* ── Footer ── */
    const fy = height - L.footerH * 0.5;
    ctx.font = `italic ${compact ? 5.8 : 6.8}px ${FONT_STACK}`;
    ctx.fillStyle = SECTION_PALETTE.inkSoft;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const foot = lang === 'ru'
      ? (compact
          ? 'A --- база · B ═ выбор · клин ▲'
          : `A --- база · B ═ выбор · шкала ${s.windowMinM.toFixed(2)}–${s.windowMaxM.toFixed(2)} м · не валидация`)
      : compact
        ? 'A --- base · B ═ choice · jam ▲'
        : `A --- base · B ═ choice · scale ${s.windowMinM.toFixed(2)}–${s.windowMaxM.toFixed(2)} m · not validated`;
    ctx.fillText(foot, width * 0.5, fy);
  } finally {
    ctx.restore();
  }
}
