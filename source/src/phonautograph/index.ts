import type {Game} from '../app/session';
import {trace,SPAN} from '../audio/impulse';
import {afterFire,strips,ECHO_WINDOW_MS} from './source';
import {END_MS,WINDOW_MS,etching,examine,msAt,ordinate,reading,tip,type Etching} from './measurement';
import {phonautograph,words} from './page';
export {phonautograph};

type Active=0|1|null;
const desk=new WeakMap<HTMLElement,ReturnType<typeof bind>>();
const plates=new WeakMap<Float32Array,Etching>();

function pen(canvas:HTMLCanvasElement,ink:string,weight:number){
  const ctx=canvas.getContext('2d')!;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.lineWidth=weight;ctx.strokeStyle=ink;ctx.lineJoin='round';ctx.beginPath();
  return ctx;
}

function engrave(canvas:HTMLCanvasElement,samples:Float32Array){
  let e=plates.get(samples);
  if(!e){e=etching(samples);plates.set(samples,e)}
  const ctx=pen(canvas,'#ffedc6',2.7);
  for(let i=0;i<e.x.length;i++)ctx.lineTo(e.x[i]*canvas.width,e.y[i]*canvas.height);
  ctx.stroke();
  return e;
}

function enlarge(canvas:HTMLCanvasElement,samples:Float32Array,ms:number){
  const {part,rms,window}=examine(samples,ms);
  // One sample per point. trace passes the same transducer gain as above.
  const points=trace(part,part.length),{width,height}=canvas;
  const ctx=pen(canvas,'#3e271b',3);
  for(let i=0;i<points.length;i++)ctx.lineTo(i*width/points.length,ordinate(points[i])*height);
  ctx.stroke();
  const x=Math.min(width-2,Math.max(2,width*window.offset));
  ctx.fillStyle='#a13020';ctx.fillRect(x-2,0,4,height);
  return {window,rms};
}

function signature(g:Game){
  const fire=afterFire(g);
  return [fire?.listener,fire?.lining,g.listener,g.acousticRoom,g.pair.finish,g.pair.alternativeFinish,g.prefs.lang,g.prefs.audio].join('/');
}

function bind(root:HTMLElement,g:Game,initial=afterFire(g)?ECHO_WINDOW_MS:600){
  const key=signature(g);
  const {ru,t,a,b,at}=words(g);
  const fire=afterFire(g);
  const samples=strips(g);
  // Compare the entire mono tracks once. A quiet magnifier window alone says nothing about the two halls.
  const same=fire&&(samples[0]===samples[1]||samples[0].every((v,i)=>v===samples[1][i]));
  const slide=root.querySelector<HTMLElement>('.ph-slide')!;
  const clock=root.querySelector<HTMLElement>('.ph-time')!;
  const status=root.querySelector<HTMLElement>('.ph-result')!;
  const hint=root.querySelector<HTMLElement>('.ph-hint')!;
  const help=hint.textContent;
  const jumps=root.querySelectorAll<HTMLButtonElement>('[data-jump]');
  const windows=root.querySelectorAll<HTMLElement>('.ph-window');
  const lanes=Array.from(slide.querySelectorAll<HTMLElement>('.ph-lane'),(node,i)=>{
    const canvas=node.querySelector('canvas')!;
    return {node,e:engrave(canvas,samples[i]),position:-1};
  });
  let cursor=initial,writing:Active=null,drag:number|null=null;
  const unit=t(' мс',' ms');
  function inspect(value:number){
    if(writing!==null)return;
    cursor=msAt(value);
    const data=samples.map((arr,k)=>{
      const result=enlarge(windows[k].querySelector('canvas')!,arr,cursor);
      const label=reading(result.rms,ru);
      windows[k].querySelector('span')!.textContent=label;
      return {...result,label};
    });
    const left=data[0].window.left;
    slide.style.setProperty('--ph-x',100*cursor/END_MS+'%');
    slide.style.setProperty('--ph-left',100*left/END_MS+'%');
    slide.style.setProperty('--ph-width',100*WINDOW_MS/END_MS+'%');
    slide.setAttribute('aria-valuenow',String(cursor));
    slide.setAttribute('aria-valuetext',`${cursor}${unit}, ${at}, A ${a} ${data[0].label}, B ${b} ${data[1].label}, RMS × 1000`);
    clock.textContent=t('Лупа','Lens')+' · '+cursor+unit;
    const note=same?t('Оба следа совпадают от начала до конца.','Both traces match from start to finish.')
      :fire&&data[0].rms===0&&data[1].rms===0?t('В этом окне обе полосы молчат.','Both strips are silent in this window.')
      :!fire&&g.acousticRoom==='relic'
      ?data[1].rms===0?t('В руинах остался прямой удар. Здесь отражений уже нет.','The direct strike remains in the ruins. Here the reflections are gone.')
        :t('В руинах виден прямой удар. Сравните хвост.','The direct strike is visible in the ruins. Compare the tail.')
      :samples[0]===samples[1]?t('Одинаковая отделка. Следы совпадают.','Same lining. The traces match.')
      :data[0].rms===data[1].rms?t('В этом окне амплитуды равны.','The levels match in this window.')
      :data[0].label===data[1].label?t('После округления показания совпадают.','The readings match after rounding.')
      :t('Сильнее в этом окне — ','Stronger in this window — ')+(data[0].rms>data[1].rms?'A.':'B.');
    status.textContent=`${left}–${left+WINDOW_MS}${unit} · RMS × 1000 · ${note}`;
  }
  function mark(event:PointerEvent){
    const box=slide.getBoundingClientRect();
    if(box.width)inspect((event.clientX-box.left)*END_MS/box.width);
  }
  slide.addEventListener('pointerdown',e=>{
    if(writing!==null||!e.isPrimary||e.button!==0)return;
    slide.focus({preventScroll:true});
    drag=e.pointerId;slide.setPointerCapture(drag);mark(e);
  });
  slide.addEventListener('pointermove',e=>{if(drag===e.pointerId)mark(e)});
  slide.addEventListener('lostpointercapture',()=>{drag=null});
  slide.addEventListener('pointercancel',()=>{drag=null});
  slide.addEventListener('pointerup',e=>{if(drag===e.pointerId){mark(e);drag=null}});
  slide.addEventListener('keydown',e=>{
    if(writing!==null||e.altKey||e.ctrlKey||e.metaKey)return;
    const step=e.shiftKey?50:1;
    const target:Record<string,number>={ArrowLeft:cursor-step,ArrowRight:cursor+step,
      ArrowDown:cursor-step,ArrowUp:cursor+step,PageUp:cursor+100,PageDown:cursor-100,Home:0,End:END_MS};
    if(Object.hasOwn(target,e.key)){e.preventDefault();inspect(target[e.key])}
  });
  jumps.forEach(button=>button.addEventListener('click',()=>inspect(Number(button.dataset.jump))));
  function draw(time:number,active:Active){
    const current=active!==null&&time<SPAN?active:null;
    if(writing!==current){
      writing=current;
      const busy=writing!==null;
      drag=null;
      root.classList.toggle('ph-writing',busy);
      slide.setAttribute('aria-disabled',String(busy));
      jumps.forEach(btn=>btn.disabled=busy);
      hint.textContent=busy?t('Лупа доступна после записи.','The lens unlocks after recording.'):help;
      if(busy){
        const caption=t('Идёт запись ','Recording ')+(writing===0?'A':'B');
        clock.textContent=caption;status.textContent=t('Игла прочерчивает след в копоти.','The stylus scratches the soot.');
        slide.setAttribute('aria-valuetext',caption);
      }else inspect(cursor);
    }
    for(let i=0;i<2;i++){
      const lane=lanes[i];
      const f=i===current?Math.max(0,time/SPAN):1;
      if(lane.position===f)continue;
      lane.position=f;
      lane.node.style.setProperty('--ph-progress',f*100+'%');
      lane.node.style.setProperty('--ph-tip',tip(lane.e,f)*100+'%');
      // Slide the grip across the pivot without flipping the whole needle.
      lane.node.style.setProperty('--ph-bias',String(f));
    }
  }
  inspect(cursor);
  const base=g.pair.base,choice=g.pair.choice;
  const matches=(next:Game)=>key===signature(next)&&(!fire||base===next.pair.base&&choice===next.pair.choice);
  return {matches,draw,cursor:()=>cursor};
}

export function mountPhonautograph(container:HTMLElement,g:Game):void{
  const root=container.querySelector<HTMLElement>('.phonautograph');
  if(!root||desk.has(root))return;
  const instrument=bind(root,g);
  desk.set(root,instrument);
  instrument.draw(SPAN,null);
}

export function drawPhonautograph(container:HTMLElement,g:Game,time:number,active:Active):void{
  const root=container.querySelector<HTMLElement>('.phonautograph');
  if(!root)return;
  let instrument=desk.get(root);
  if(!instrument||!instrument.matches(g)){
    // The host normally reinstalls the dialog. Support an in-place trial change too.
    if(instrument){
      const template=document.createElement('template');
      template.innerHTML=phonautograph(g);
      const fresh=template.content.firstElementChild!;
      root.lang=g.prefs.lang;
      root.classList.remove('ph-writing');
      root.replaceChildren(...fresh.childNodes);
    }
    instrument=bind(root,g,instrument?.cursor());
    desk.set(root,instrument);
  }
  instrument.draw(time,active);
}
