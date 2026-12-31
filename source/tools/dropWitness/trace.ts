import type {WitnessPaint} from '../../src/dropWitness';

export type Rect={x:number,y:number,w:number,h:number};
export type Segment={x:number,y:number,x1:number,y1:number,dashed:boolean};
export type Trace={labels:{text:string,box:Rect}[],lines:Segment[],balanced:boolean};
type Paint=(ctx:CanvasRenderingContext2D,args:WitnessPaint)=>void;

// Forward every call exactly once to the real context. Path coordinates
// are recorded before its existing CSS pixel transform takes effect.
export function trace(paint:Paint,ctx:CanvasRenderingContext2D,args:WitnessPaint):Trace{
  const labels:Trace['labels']=[],lines:Segment[]=[];
  let x=0,y=0,path:Segment[]=[],depth=0,underflow=false,box:Rect|undefined;
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity,dashed=false,rounded=false;
  const proxy=new Proxy(ctx,{
    get(target,k){
      const f=Reflect.get(target,k);
      if(typeof f!=='function')return f;
      return (...v:any[])=>{
        if(k==='save')depth++;
        if(k==='restore'&&--depth<0)underflow=true;
        if(k==='setLineDash')dashed=v[0].length>0;
        if(k==='beginPath'){
          path=[];rounded=false;left=top=Infinity;right=bottom=-Infinity;
        }
        if(k==='quadraticCurveTo')rounded=true;
        if(k==='moveTo'||k==='lineTo'||k==='quadraticCurveTo'){
          if(k==='lineTo')path.push({x,y,x1:v[0],y1:v[1],dashed});
          x=v.at(-2);y=v.at(-1);
          left=Math.min(left,x);top=Math.min(top,y);
          right=Math.max(right,x);bottom=Math.max(bottom,y);
        }
        if(k==='fill')box={x:left,y:top,w:right-left,h:bottom-top};
        if(k==='stroke'&&!rounded)lines.push(...path);
        if(k==='fillText'){
          if(!box)throw Error('Missing number background');
          const w=target.measureText(v[0]).width;
          if(v[1]<box.x-1||v[1]+w>box.x+box.w+1)throw Error('Unbacked text '+v[0]);
          labels.push({text:v[0],box});box=undefined;
        }
        return f.apply(target,v);
      };
    },
    set(target,k,v){return Reflect.set(target,k,v)}
  });
  paint(proxy,args);
  return {labels,lines,balanced:!underflow&&depth===0};
}

export function overlap(a:Rect,b:Rect,pad=0){
  return a.x+a.w+pad>b.x&&a.x<b.x+b.w+pad&&a.y+a.h+pad>b.y&&a.y<b.y+b.h+pad;
}

export function inspect(t:Trace,a:WitnessPaint,grip:Rect,chalk:Rect){
  const issues:string[]=[],{left,right,top,bottom}=a;
  const inside=(x:number,y:number)=>x>=left-1e-5&&x<=right+1e-5&&y>=top-1e-5&&y<=bottom+1e-5;
  if(!t.balanced)issues.push('unbalanced');
  for(const [i,{box:p,text}] of t.labels.entries()){
    if(!inside(p.x,p.y)||!inside(p.x+p.w,p.y+p.h))issues.push('label outside '+text);
    if(overlap(p,grip,2))issues.push('label on ring '+text);
    if(overlap(p,chalk,1))issues.push('label on chalk '+text);
    if(t.labels.slice(i+1).some(q=>overlap(q.box,p,1)))issues.push('labels collide');
  }
  for(const {x,y,x1,y1} of t.lines){
    const line={x:Math.min(x,x1),y:Math.min(y,y1),w:Math.abs(x1-x),h:Math.abs(y1-y)};
    if(!inside(x,y)||!inside(x1,y1))issues.push('stroke outside');
    if(overlap(line,grip,2))issues.push('stroke on ring');
    if(overlap(line,chalk,1))issues.push('stroke on chalk');
    if(t.labels.some(p=>overlap(line,p.box,1)))issues.push('stroke through label');
  }
  const current=a.reading.current;
  if(current){
    const y=a.yAt(current.gapM),floor=a.yAt(0),cx=(a.left+a.right)/2;
    const matches=(a:number,b:number)=>Math.abs(a-b)<.0001;
    if(current.gapM>0&&!t.lines.some(p=>p.x>cx&&matches(p.x,p.x1)&&matches(p.y,y)&&matches(p.y1,floor)))issues.push('wrong floor');
    if(!t.lines.some(p=>matches(p.y,y)&&matches(p.y1,y)&&!p.dashed))issues.push('current edge missing');
    const previous=a.reading.previous;
    if(previous&&Math.abs(a.yAt(previous.gapM)-y)>1){
      const old=a.yAt(previous.gapM);
      if(!t.lines.some(p=>matches(p.y,old)&&matches(p.y1,old)&&p.dashed))issues.push('old edge missing');
      if(!t.lines.some(p=>p.x<cx&&matches(p.x,p.x1)&&matches(p.y,old)&&matches(p.y1,y)))issues.push('wrong travel');
    }
  }
  return [...new Set(issues)];
}
