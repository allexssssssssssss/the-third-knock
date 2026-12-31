/**
 * THE THIRD KNOCK · P28 Drop Witness Engineering Overlay (`src/dropWitness/paint.ts`).
 * Contract version: le-peletier/1.
 *
 * Renders the two-mark chalk-ruler comparison in CSS pixels (no DPR rescaling):
 * - translucent dashed previous-edge witness line with dark-backed label ("Было / Was"),
 * - distinct solid amber (improved) or dashed vermilion (regression) travel bracket with
 *   redundant shape coding (filled down triangle vs hollow up triangle),
 * - live current-edge line split cleanly around the center lifting ring,
 * - right-side gap-to-FLOOR bracket anchored strictly to yAt(0) (never chalk line 0.55 m),
 *   rendering a double floor-seal bar at 0.00 m with zero negative height when fully closed.
 *
 * Zero DOM, zero network fonts/images, zero autonomous animation, balanced ctx.save/restore.
 */
import { SITE } from '../contracts/index';
import type { WitnessPaint } from './types';

const FONT_STACK = 'Manrope, system-ui, -apple-system, sans-serif';
const COLOR_AMBER = '#f7cf86';
const COLOR_AMBER_BRIGHT = '#fae0a8';
const COLOR_PREV = 'rgba(247, 224, 180, 0.72)';
const COLOR_WORSE = '#ff9c78';
const COLOR_SEAL = '#a8e3b2';
const COLOR_BG = 'rgba(18, 13, 10, 0.88)';
const COLOR_BG_BORDER = 'rgba(247, 207, 134, 0.42)';
const COLOR_BG_WORSE_BORDER = 'rgba(255, 156, 120, 0.55)';
const COLOR_BG_SEAL_BORDER = 'rgba(168, 227, 178, 0.52)';
const COLOR_TEXT = '#fff2d2';

interface PillBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return lo > hi ? lo : v < lo ? lo : v > hi ? hi : v;
}

function fmtMetres(n: number, lang: 'en' | 'ru'): string {
  const safe = Math.max(0, Math.abs(n));
  const s = safe.toFixed(2).replace('.', lang === 'ru' ? ',' : '.');
  return lang === 'ru' ? `${s} м` : `${s} m`;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function overlaps(a: PillBox, b: PillBox, pad = 3): boolean {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  box: PillBox,
  text: string,
  textColor: string,
  borderColor: string,
  fontSize: number,
): void {
  roundRectPath(ctx, box.x, box.y, box.w, box.h, 4);
  ctx.fillStyle = COLOR_BG;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = borderColor;
  ctx.stroke();
  ctx.fillStyle = textColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
  ctx.fillText(text, box.x + (box.w - measure(ctx, text, fontSize)) * 0.5, box.y + box.h * 0.5 + 0.5);
}

function measure(ctx: CanvasRenderingContext2D, text: string, fontSize: number): number {
  ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
  const m = ctx.measureText(text);
  return Number.isFinite(m.width) ? m.width : text.length * fontSize * 0.58;
}

function drawTriangleArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  yTip: number,
  dir: 1 | -1,
  size: number,
  filled: boolean,
  color: string,
): void {
  // dir = 1 points DOWN (larger screen Y), dir = -1 points UP (smaller screen Y).
  ctx.beginPath();
  ctx.moveTo(x, yTip);
  ctx.lineTo(x - size * 0.65, yTip - dir * size);
  ctx.lineTo(x + size * 0.65, yTip - dir * size);
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    ctx.fillStyle = COLOR_BG;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
}

function validHeight(h: number) {
  return Number.isFinite(h) && h >= 0 && h <= SITE.portalHeight;
}

export function paintWitness(ctx: CanvasRenderingContext2D, args: WitnessPaint): void {
  if (!ctx || !args?.reading?.current || typeof args.yAt !== 'function') return;
  const { width, height, reading, lang, yAt } = args;
  const left = Math.max(0, args.left), right = Math.min(width, args.right);
  const top = Math.max(0, args.top), bottom = Math.min(height, args.bottom);
  if (![width,height,args.left,args.right,args.top,args.bottom].every(Number.isFinite) ||
      right - left < 60 || bottom - top < 40) return;

  const gap = args.reading.current.gapM, previous = reading.previous?.gapM;
  if (!validHeight(gap) || (previous !== undefined && !validHeight(previous))) return;
  const now = yAt(gap), floor = yAt(0), chalk = yAt(SITE.chalk[1]);
  const old = previous === undefined ? undefined : yAt(previous);
  if (![now, floor, chalk, old ?? 0].every(Number.isFinite) || now < top || now > bottom ||
      floor < now || (old !== undefined && floor < old)) return;
  const visibleOld = old !== undefined && old >= top && old <= bottom;
  const close = old !== undefined && Math.abs(old-now) < 5;
  const closed = gap === 0;
  const span = right-left, cx = (left+right)*.5;
  const compact = span < 320 || bottom-top < 260;
  const small = span < 185;
  const font = small ? 10.5 : compact ? 11 : 13;
  const pillH = small ? 18 : compact ? 20 : 23;
  const padX = small ? 3 : compact ? 5 : 7;
  const edgeColor = closed ? COLOR_SEAL : COLOR_AMBER_BRIGHT;

  // Ring sits 9 CSS px above the moving edge. Preserve its clear lane at
  // both levels, even if an earlier stop is only a few pixels above this one.
  const radius = height <= 575 ? 19 : width <= 690 ? 20 : 28;
  const lane = radius+6;
  const xGap = right - (small ? 8 : compact ? 11 : 16);
  const gapBottom = Math.min(floor, bottom);
  const blocks: PillBox[] = [
    {x:cx-lane,y:now-2*radius-15,w:2*lane,h:2*radius+11},
    {x:left,y:chalk-3,w:span,h:8},
    {x:xGap-6,y:now-2,w:12,h:gapBottom-now+4}
  ];
  ctx.save();
  try {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'butt';
    ctx.shadowColor = 'rgba(10,6,4,.85)';
    ctx.shadowBlur = 3;
    ctx.setLineDash([]);
    // Chalk is painted by the caller at a slightly different depth. Leave
    // extra vertical room for that parallax instead of using it as a datum.
    const chalkEnd = left + Math.max(lang === 'ru' ? 26 : 35,
      measure(ctx, lang === 'ru' ? 'Мел' : 'Chalk', width < 520 || height < 440 ? 11 : 13)) + 3;
    const caption = {x:left, y:chalk-22, w:chalkEnd-left, h:28};
    blocks.push(caption);
    const hitsChalk = (a:number,b:number) => b >= caption.y-3 && a <= chalk+9;
    const y0 = old === undefined ? now : clamp(old,top,bottom);
    const lo = Math.min(y0,now), hi = Math.max(y0,now);
    const xTravel = hitsChalk(lo,hi) ? chalkEnd+5 : left+(compact ? 11 : 16);
    const travel = previous === undefined ? 0 : previous-gap;
    const improved = travel > 0;
    const travelColor = improved ? COLOR_AMBER : COLOR_WORSE;
    const drawTravel = previous !== undefined && travel !== 0 && xTravel <= cx-lane+1;
    const segment = (x:number,y:number,x1:number,y1:number) => {
      ctx.moveTo(x,y);ctx.lineTo(x1,y1);
    };
    function stroke(color:string,weight:number) {
      // A fine dark keyline keeps the graduation visible on the spotlit
      // curtain and on the pale plume under it.
      ctx.strokeStyle = 'rgba(20,11,6,.76)';ctx.lineWidth = weight+1.9;ctx.stroke();
      ctx.strokeStyle = color;ctx.lineWidth = weight;ctx.stroke();
    }
    function edge(y:number,was:boolean) {
      if (y < top || y > bottom) return;
      const start = hitsChalk(y,y) ? chalkEnd+1 : left+3;
      ctx.beginPath();
      ctx.setLineDash(was ? [6,4] : []);
      if ((!close || was) && start < cx-lane) segment(start,y,cx-lane,y);
      if ((!close || !was) && right-3 > cx+lane) segment(cx+lane,y,right-3,y);
      stroke(was ? COLOR_PREV : edgeColor,was ? 1.35 : 1.85);
      ctx.setLineDash([]);
      blocks.push({x:left,y:y-1,w:span,h:2});
    }
    function graduations(x:number,a:number,b:number,color:string) {
      if (compact || Math.abs(a-b) < 1) return;
      const start = Math.min(a,b), end = Math.max(a,b);
      const above = Math.max(top,yAt(end)), below = Math.min(bottom,yAt(start));
      if (below-above < 50) return;
      ctx.beginPath();
      for (let m=Math.ceil(start+.14);m<=end-.14;m++){
        const y=yAt(m);
        if(Number.isFinite(y)&&y>above+5&&y<below-5) segment(x-3.5,y,x+3.5,y);
      }
      stroke(color,1);
    }
    if (visibleOld) edge(old,true);
    edge(now,false);
    if (closed) edge(now-3.4,false);

    if (drawTravel) {
      ctx.beginPath();
      ctx.setLineDash(improved ? [] : [4,3]);
      segment(xTravel,y0,xTravel,now);
      stroke(travelColor,1.65);
      ctx.setLineDash([]);
      ctx.beginPath();
      if (visibleOld) segment(xTravel-4,y0,xTravel+4,y0);
      stroke(travelColor,1.5);
      graduations(xTravel,previous,gap,travelColor);
      if (hi-lo >= 4) {
        drawTriangleArrow(ctx,xTravel,now,improved ? 1 : -1,
          Math.min(compact ? 6.5 : 8,hi-lo-1),improved,travelColor);
      }
      blocks.push({x:xTravel-5,y:lo-1,w:10,h:hi-lo+2});
    }
    // Never use the chalk line (0.55 m) as a surrogate floor. A clipped
    // floor has no end tick. At zero the doubled edge above is the seal.
    if (!closed) {
      ctx.beginPath();
      segment(xGap,now,xGap,gapBottom);
      segment(xGap-6,now,xGap+6,now);
      if(floor <= bottom) segment(xGap-6,floor,xGap+6,floor);
      stroke(COLOR_AMBER,1.65);
      graduations(xGap,0,gap,COLOR_AMBER);
    }

    // Fit measured text around the live geometry. Use long labels when
    // they fit next to their mark. On a short display the card already
    // supplies the change in words, so protect both endpoint numbers first.
    function label(texts:string[],onLeft:boolean,x:number,y:number,color:string,border:string,reach=85){
      let best: {box:PillBox,text:string,cost:number}|undefined;
      const min = onLeft ? left+2 : cx+2, max = onLeft ? cx-2 : right-2;
      for(let i=0;i<texts.length;i++){
        const text=texts[i],w=measure(ctx,text,font)+padX*2;
        if(w > max-min) continue;
        const ideal=onLeft ? x : x-w;
        const xs=[clamp(ideal,min,max-w),min,max-w,clamp(onLeft ? cx-lane-w-3 : cx+lane+3,min,max-w)];
        const ys=[y,top+2,bottom-pillH-2];
        for(const b of blocks)ys.push(b.y-pillH-3,b.y+b.h+3);
        for(const u of xs)for(const v of ys){
          if(v<top+2 || v+pillH>bottom-2 || Math.abs(y-v)>reach)continue;
          const cost=Math.abs(y-v)+.23*Math.abs(ideal-u)+i*14;
          if(best && cost>=best.cost)continue;
          const box={x:u,y:v,w,h:pillH};
          if(!blocks.some(b=>overlaps(b,box,2)))best={box,text,cost};
        }
      }
      if(!best)return;
      blocks.push(best.box);
      drawPill(ctx,best.box,best.text,color,border,font);
    }
    const value = fmtMetres(gap,lang);
    const currentText = closed ? (lang==='ru'?'Закрыто · ':'Closed · ')+value :
      (lang==='ru'?'Зазор ':'Gap ')+value;
    // A short remaining gap touches the bottom vignette. Put its number
    // above the edge where both the value and the floor tick remain clear.
    const yGap = gapBottom-now >= Math.max(pillH+11,span*.16) ?
      (now+gapBottom-pillH)*.5 : now-pillH-6;
    label([currentText,value,value.slice(0,-2)],false,xGap-9,yGap,
      closed ? COLOR_SEAL : COLOR_TEXT,closed ? COLOR_BG_SEAL_BORDER : COLOR_BG_BORDER);
    if(visibleOld && previous!==undefined){
      const amount=fmtMetres(previous,lang);
      const was=(lang==='ru'?'Было ':'Was ')+amount;
      label([was,was.slice(0,-2),amount,amount.slice(0,-2)],true,xTravel+9,y0-pillH-5,
        '#f3d9ac','rgba(247,224,180,.46)');
    }
    if(drawTravel && !compact && Math.abs(travel)>=.005) {
      const amount=fmtMetres(travel,lang);
      label([(improved?'▼ ':'▲ ')+amount],true,xTravel+9,(lo+hi-pillH)*.5,
        improved ? COLOR_AMBER_BRIGHT : COLOR_WORSE,improved ? COLOR_BG_BORDER : COLOR_BG_WORSE_BORDER,32);
    }
  } finally {
    ctx.restore();
  }
}
