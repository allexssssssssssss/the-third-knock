/**
 * THE THIRD KNOCK · P4 Copperplate Robustness Matrix (src/engineering/matrix.ts).
 * Contract version: le-peletier/1.
 *
 * Pure Canvas2D engraving on a transparent canvas (caller supplies #f1e4c8 paper
 * and DPR transform). Zero DOM globals, zero Path2D, zero re-simulation inside
 * drawMatrix (reads cached robustness() and explainDecisions()).
 *
 * Monochrome-safe pattern encoding:
 *  - Saved:   open paper + slate-green inset border + circle (○)
 *  - Partial: single 45° graphite hatching + diamond (◈) + HOLE/GAP tag
 *  - Lost:    cross-hatched oxblood engraving + crossed square (⊠)
 *  - Nominal: bold double-engraved border + corner register marks
 */
import type { Run, Zone } from '../contracts/index';
import { DOSE_LOST } from '../sim/index';
import { clampUnit } from '../sim/estimate';
import { explainDecisions, robustness, type RobustnessRow } from './lab';
import { SECTION_PALETTE, drawCopperplateHatch, type SectionLang } from './section';

const FONT_STACK = 'Georgia, "Times New Roman", serif';
const MONO_STACK = '"Courier New", Consolas, monospace';

export interface MatrixLayout {
  readonly width: number;
  readonly height: number;
  readonly compact: boolean;
  readonly headerH: number;
  readonly footerH: number;
  readonly gridX: number;
  readonly gridY: number;
  readonly gridW: number;
  readonly gridH: number;
  readonly cellW: number;
  readonly cellH: number;
  readonly colCount: number;
  readonly rowCount: number;
}

function fmt(n: number, digits = 1): string {
  return Number.isFinite(n) ? n.toFixed(digits) : '0';
}

function zoneLabel(z: Zone, lang: SectionLang): string {
  if (lang === 'ru') return z === 'stage' ? 'сцена' : z === 'hall' ? 'зал' : 'крыша';
  return z;
}

/** Deterministic layout for mobile (290×212) and desktop (640×256). */
export function computeMatrixLayout(
  width: number,
  height: number,
  rowCount: number,
  colCount: number,
): MatrixLayout {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const compact = w < 460 || h < 230;

  const headerH = compact ? 28 : 30;
  const footerH = compact ? 30 : 30;
  const colHdrH = compact ? 16 : 18;
  const padL = compact ? 42 : 76;
  const padR = compact ? 8 : 16;

  const cols = Math.max(1, colCount);
  const rows = Math.max(1, rowCount);

  const gridX = padL;
  const gridY = headerH + colHdrH;
  const gridW = Math.max(1, w - padL - padR);
  const gridH = Math.max(1, h - gridY - footerH - 4);

  return {
    width: w,
    height: h,
    compact,
    headerH,
    footerH,
    gridX,
    gridY,
    gridW,
    gridH,
    cellW: gridW / cols,
    cellH: gridH / rows,
    colCount: cols,
    rowCount: rows,
  };
}

function drawGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  kind: 'saved' | 'partial' | 'lost',
): void {
  ctx.save();
  ctx.lineWidth = 1.1;
  if (kind === 'saved') {
    ctx.strokeStyle = SECTION_PALETTE.savedGreen;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 'partial') {
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.strokeStyle = SECTION_PALETTE.oxblood;
    ctx.beginPath();
    ctx.rect(cx - r, cy - r, r * 2, r * 2);
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r);
    ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
  ctx.restore();
}

/** Accessible localized readout for the robustness matrix (never calls simulate in draw). */
export function matrixReadout(run: Run, lang: SectionLang): string {
  const rob = robustness(run);
  const lab = explainDecisions(run);
  const widths = Array.from(new Set(rob.rows.map((r) => r.width))).sort((a, b) => a - b);
  const fits = Array.from(new Set(rob.rows.map((r) => Math.round(r.fit * 100)))).sort((a, b) => a - b);
  const resPct = Math.round(lab.reserve * 100);

  if (lang === 'ru') {
    return (
      `Таблица устойчивости (не прогноз и не вероятность): сохранено ${rob.saved} из ${rob.total} ячеек ` +
      `(ширина ${widths.map((w) => fmt(w, 1)).join('/')} м × исходная подгонка ${fits.join('/')}%). ` +
      `Слабое место текущего расчёта: ${zoneLabel(lab.weakest, 'ru')}, запас ${resPct}% порога утраты.`
    );
  }
  return (
    `Robustness matrix (not a forecast or probability): ${rob.saved} of ${rob.total} cells saved ` +
    `(width ${widths.map((w) => fmt(w, 1)).join('/')} m × initial fit ${fits.join('/')}%). ` +
    `Weakest zone of current run: ${lab.weakest}, reserve ${resPct}% of loss threshold.`
  );
}

/**
 * Draw the copperplate width × initialFit robustness matrix onto a transparent
 * Canvas2D context (caller supplies #f1e4c8 paper & DPR transform).
 * Zero re-simulation: reads cached robustness() and explainDecisions().
 */
export function drawMatrix(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  run: Run,
  lang: SectionLang,
): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return;
  }

  const rob = robustness(run);
  const lab = explainDecisions(run);
  const widths = Array.from(new Set(rob.rows.map((r) => r.width))).sort((a, b) => a - b);
  // Display highest fit on top row like a traditional engineering elevation table.
  const fits = Array.from(new Set(rob.rows.map((r) => r.fit))).sort((a, b) => b - a);

  const cellMap = new Map<string, RobustnessRow>();
  for (const r of rob.rows) cellMap.set(`${r.fit}:${r.width}`, r);

  const L = computeMatrixLayout(width, height, fits.length, widths.length);
  const compact = L.compact;
  const nomFit = clampUnit(run.input.initialFit);
  const nomWidth = run.input.portalWidth;

  ctx.save();
  try {
    ctx.clearRect(0, 0, width, height);

    /* ── Header: title, saved/total, explicit non-forecast label ── */
    ctx.strokeStyle = SECTION_PALETTE.ink;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(8, L.headerH);
    ctx.lineTo(width - 8, L.headerH);
    ctx.stroke();

    ctx.font = `bold ${compact ? 8.2 : 9.6}px ${FONT_STACK}`;
    ctx.fillStyle = SECTION_PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const title = lang === 'ru'
      ? (compact ? 'УСТОЙЧИВОСТЬ' : 'ТАБЛИЦА УСТОЙЧИВОСТИ · не прогноз')
      : compact ? 'ROBUSTNESS' : 'ROBUSTNESS MATRIX · not a forecast';
    ctx.fillText(title, 8, L.headerH * 0.5);

    ctx.font = `bold ${compact ? 7.4 : 8.6}px ${MONO_STACK}`;
    ctx.fillStyle = rob.saved === rob.total
      ? SECTION_PALETTE.savedGreen
      : rob.saved === 0
        ? SECTION_PALETTE.oxblood
        : SECTION_PALETTE.ink;
    ctx.textAlign = 'right';
    const countTxt = lang === 'ru'
      ? `${rob.saved}/${rob.total} сохр.`
      : `${rob.saved}/${rob.total} saved`;
    ctx.fillText(countTxt, width - 8, L.headerH * 0.5);

    /* ── Column headers (portal widths) ── */
    ctx.font = `${compact ? 6.8 : 7.6}px ${MONO_STACK}`;
    ctx.fillStyle = SECTION_PALETTE.inkSoft;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (let c = 0; c < widths.length; c++) {
      const cx = L.gridX + (c + 0.5) * L.cellW;
      ctx.fillText(`${fmt(widths[c]!, 1)} m`, cx, L.gridY - 4);
    }

    // Left axis corner label
    ctx.font = `italic ${compact ? 6.2 : 7.0}px ${FONT_STACK}`;
    ctx.textAlign = 'right';
    ctx.fillText(lang === 'ru' ? 'подг.' : 'fit', L.gridX - 6, L.gridY - 4);

    /* ── Matrix cells ── */
    for (let r = 0; r < fits.length; r++) {
      const fitVal = fits[r]!;
      const ry = L.gridY + r * L.cellH;

      // Row header
      ctx.font = `${compact ? 6.8 : 7.8}px ${MONO_STACK}`;
      ctx.fillStyle = Math.abs(fitVal - nomFit) < 1e-4 ? SECTION_PALETTE.ink : SECTION_PALETTE.inkSoft;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(fitVal * 100)}%`, L.gridX - 6, ry + L.cellH * 0.5);

      for (let c = 0; c < widths.length; c++) {
        const wVal = widths[c]!;
        const cx = L.gridX + c * L.cellW;
        const row = cellMap.get(`${fitVal}:${wVal}`);
        if (!row) continue;

        const isNominal = Math.abs(fitVal - nomFit) < 1e-4 && Math.abs(wVal - nomWidth) < 1e-4;
        const isSevere = !row.saved && row.hallDose >= DOSE_LOST.hall;
        const kind: 'saved' | 'partial' | 'lost' = row.saved ? 'saved' : isSevere ? 'lost' : 'partial';

        const pad = 2;
        const ix = cx + pad;
        const iy = ry + pad;
        const iw = Math.max(4, L.cellW - pad * 2);
        const ih = Math.max(4, L.cellH - pad * 2);

        // Monochrome-safe engraving pattern per outcome
        if (kind === 'saved') {
          ctx.fillStyle = 'rgba(36, 75, 60, 0.08)';
          ctx.fillRect(ix, iy, iw, ih);
          ctx.strokeStyle = SECTION_PALETTE.savedGreen;
          ctx.lineWidth = 0.8;
          ctx.strokeRect(ix + 1.5, iy + 1.5, Math.max(1, iw - 3), Math.max(1, ih - 3));
        } else if (kind === 'partial') {
          drawCopperplateHatch(ctx, ix, iy, iw, ih, compact ? 5.5 : 6.5, 'rgba(27, 24, 20, 0.22)', 0.65, 1);
        } else {
          ctx.fillStyle = 'rgba(138, 32, 28, 0.10)';
          ctx.fillRect(ix, iy, iw, ih);
          drawCopperplateHatch(ctx, ix, iy, iw, ih, compact ? 5.0 : 6.0, 'rgba(138, 32, 28, 0.30)', 0.65, 1);
          drawCopperplateHatch(ctx, ix, iy, iw, ih, compact ? 6.0 : 7.0, 'rgba(138, 32, 28, 0.22)', 0.55, -1);
        }

        // Cell outer hairline (double bold engraved frame on nominal cell)
        ctx.strokeStyle = isNominal ? SECTION_PALETTE.ink : SECTION_PALETTE.inkFaint;
        ctx.lineWidth = isNominal ? 1.5 : 0.7;
        ctx.strokeRect(ix, iy, iw, ih);
        if (isNominal) {
          const tick = compact ? 3.5 : 4.5;
          ctx.beginPath();
          ctx.moveTo(ix + 2, iy + 2 + tick); ctx.lineTo(ix + 2, iy + 2); ctx.lineTo(ix + 2 + tick, iy + 2);
          ctx.moveTo(ix + iw - 2 - tick, iy + ih - 2); ctx.lineTo(ix + iw - 2, iy + ih - 2); ctx.lineTo(ix + iw - 2, iy + ih - 2 - tick);
          ctx.stroke();
        }

        // Soft paper backing for ultra-legible cell text over hatching
        const label = kind === 'saved'
          ? (lang === 'ru' ? 'СОХР.' : 'SAVED')
          : kind === 'lost'
            ? (lang === 'ru' ? 'УТР.' : 'LOST')
            : row.breach > 0.001
              ? (lang === 'ru' ? 'ПРОГ.' : 'HOLE')
              : (lang === 'ru' ? 'ЗАЗОР' : 'GAP');
        const sub = compact
          ? `D${fmt(row.hallDose, 1)}`
          : `H:${fmt(row.hallDose, 1)} S:${fmt(row.stageDose, 1)}`;

        const midX = ix + iw * 0.5;
        const midY = iy + ih * 0.5;
        const pillW = Math.min(iw - 4, compact ? 56 : 92);
        const pillH = compact ? 22 : 24;
        ctx.fillStyle = 'rgba(241, 228, 200, 0.88)';
        ctx.fillRect(midX - pillW * 0.5, midY - pillH * 0.5, pillW, pillH);

        drawGlyph(ctx, midX - pillW * 0.5 + (compact ? 7 : 9), midY - (compact ? 4.2 : 4.5), compact ? 2.8 : 3.3, kind);

        ctx.font = `bold ${compact ? 6.6 : 7.6}px ${MONO_STACK}`;
        ctx.fillStyle = kind === 'saved'
          ? SECTION_PALETTE.savedGreen
          : kind === 'lost'
            ? SECTION_PALETTE.oxblood
            : SECTION_PALETTE.ink;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, midX - pillW * 0.5 + (compact ? 13 : 16), midY - (compact ? 4.2 : 4.5));

        ctx.font = `${compact ? 5.8 : 6.6}px ${MONO_STACK}`;
        ctx.fillStyle = SECTION_PALETTE.inkSoft;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sub, midX, midY + (compact ? 5.4 : 6.0));
      }
    }

    /* ── Footer: weakest zone, reserve, pattern legend ── */
    const fy = height - L.footerH + (compact ? 8 : 10);
    const resPct = Math.round(lab.reserve * 100);
    ctx.font = `${compact ? 6.6 : 7.6}px ${FONT_STACK}`;
    ctx.fillStyle = lab.reserve < 0 ? SECTION_PALETTE.oxblood : SECTION_PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const weakTxt = lang === 'ru'
      ? `Слабое место: ${zoneLabel(lab.weakest, 'ru')} · запас ${resPct}%`
      : `Weakest: ${lab.weakest} · reserve ${resPct}%`;
    ctx.fillText(weakTxt, 8, fy);

    if (!compact) {
      ctx.font = `${7.0}px ${MONO_STACK}`;
      ctx.fillStyle = SECTION_PALETTE.inkSoft;
      ctx.textAlign = 'right';
      const leg = lang === 'ru'
        ? '○ сохр. · ◈ част. · ⊠ утр. · ═ расчёт'
        : '○ saved · ◈ partial · ⊠ lost · ═ nominal';
      ctx.fillText(leg, width - 8, fy);
    } else {
      ctx.font = `italic 6.0px ${FONT_STACK}`;
      ctx.fillStyle = SECTION_PALETTE.inkSoft;
      ctx.textAlign = 'center';
      ctx.fillText(
        lang === 'ru' ? 'не прогноз · ○ сохр. ◈ част. ⊠ утр.' : 'not a forecast · ○ saved ◈ part. ⊠ lost',
        width * 0.5,
        height - 7,
      );
    }
  } finally {
    ctx.restore();
  }
}
