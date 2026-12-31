import type {Game} from '../app/session';
import {drawMatrix,computeMatrixLayout,type MatrixLayout} from '../engineering/matrix';
import type {DecisionKey} from '../engineering/lab';
import {inspect,hit} from './model';
import {comparison,cellInfo} from './sheet';
import {language} from './text';
export {inquiry} from './sheet';

// Persist only UI selections across a host replacement of the paper on resize.
type Selection={file:ReturnType<typeof inspect>,key?:DecisionKey,index:number};
const choices=new WeakMap<HTMLElement,Selection>();
const mounted=new WeakMap<HTMLElement,()=>void>();

export function mountInquiry(container:HTMLElement,g:Game):void{
  const root=container.querySelector<HTMLElement>('.inquiry');
  if(!root)return;
  const refresh=mounted.get(root);
  if(refresh){refresh();return}
  const run=g.pair.choice,c=language(g.prefs.lang),file=inspect(run);
  const {columns,cells,nominal,checks}=file;
  const prior=choices.get(container);
  const state:Selection=prior?.file===file?prior:{file,index:nominal,key:checks[0]?.change.key};
  choices.set(container,state);
  const canvas=root.querySelector<HTMLCanvasElement>('#matrix')!;
  const grid=root.querySelector<HTMLElement>('.iq-grid')!;
  const result=root.querySelector<HTMLElement>('.iq-cell')!;
  const contrast=root.querySelector<HTMLElement>('.iq-contrast')!;
  let layout:MatrixLayout|undefined;

  function paint(){
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    // Keep the P4 plate in its compact coordinate system and enlarge its
    // engraved labels. Pointer hits use the same logical units, never pixels.
    const magnify=Math.max(1,Math.min(1.47,rect.width/280));
    const w=rect.width/magnify,h=rect.height/magnify;
    const dpr=canvas.ownerDocument.defaultView?.devicePixelRatio||1;
    canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);
    const ctx=canvas.getContext('2d')!;
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    drawMatrix(ctx,w,h,run,c.lang);
    const m=layout=computeMatrixLayout(w,h,cells.length/columns,columns);
    const x=m.gridX+(state.index%columns)*m.cellW;
    const y=m.gridY+Math.floor(state.index/columns)*m.cellH;
    ctx.strokeStyle='#085851';ctx.lineWidth=2.3;
    ctx.strokeRect(x+1.2,y+1.2,m.cellW-2.4,m.cellH-2.4);
    ctx.fillStyle='#085851';ctx.beginPath();ctx.moveTo(x+2,y+2);
    ctx.lineTo(x+11,y+2);ctx.lineTo(x+2,y+11);ctx.fill();
  }
  function select(index:number){
    if(!cells[index])return;
    state.index=index;
    grid.setAttribute('aria-activedescendant','iq-cell-'+index);
    grid.querySelectorAll('[role=gridcell]').forEach((el,j)=>el.setAttribute('aria-selected',String(index===j)));
    result.innerHTML=cellInfo(run,index,c);
    paint();
  }
  function undo(key:DecisionKey){
    if(!checks.some(item=>item.change.key===key))return;
    state.key=key;
    root!.querySelectorAll<HTMLElement>('[data-undo]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.undo===key)));
    const opened=!!contrast.querySelector('details[open]');
    contrast.innerHTML=comparison(g,key,c);
    if(opened)contrast.querySelector('details')!.open=true;
  }
  root.addEventListener('click',e=>{
    if(e.target===canvas&&layout){
      const rect=canvas.getBoundingClientRect();
      const index=hit(layout,(e.clientX-rect.left)*layout.width/rect.width,(e.clientY-rect.top)*layout.height/rect.height);
      if(index!==null){grid.focus({preventScroll:true});select(index)}
      return;
    }
    const button=(e.target as Element).closest<HTMLElement>('[data-undo]');
    if(button)undo(button.dataset.undo as DecisionKey);
  });
  root.addEventListener('keydown',e=>{
    if(e.target!==grid||e.altKey||e.ctrlKey||e.metaKey)return;
    const i=state.index;
    const next:Record<string,number>={
      Home:0,End:cells.length-1,ArrowLeft:i%columns===0?i:i-1,
      ArrowRight:i%columns===columns-1?i:i+1,ArrowUp:i-columns,ArrowDown:i+columns
    };
    if(Object.hasOwn(next,e.key)){e.preventDefault();select(next[e.key])}
  });
  mounted.set(root,paint);
  if(state.key&&state.key!==checks[0]?.change.key)undo(state.key);
  if(state.index!==nominal)select(state.index);else paint();
}
