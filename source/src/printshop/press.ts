export const W=1400,H=955;
export type Pen=CanvasRenderingContext2D;
export const ink='#30201c', red='#842f26', bronze='#90653b', muted='#674835';
export const book='600', hand='italic 500', bold='700', face='500';
export function canvas(height=H){
  const c=document.createElement('canvas');
  c.width=W;c.height=height;
  return c;
}

// Fit by selecting a type size before setting the line. Never scale glyphs.
export function line(p:Pen,text:string,x:number,y:number,width:number,size:number,
  style=face,color=ink,align:'center'|'left'|'right'='left',tracking=0) {
  const family=style===book||style===hand?'"Cormorant Garamond", Georgia, serif':'Manrope, Arial, sans-serif';
  p.save();
  p.textAlign=align;p.fillStyle=color;p.letterSpacing=tracking+'px';
  do {
    p.font=style+' '+size+'px '+family;
    if(p.measureText(text).width<=width)break;
    size--;
  } while(size>12);
  p.fillText(text,x,y);
  p.restore();
}
export function rule(p:Pen,x:number,y:number,u:number,v:number,color=bronze,weight=1){
  p.strokeStyle=color;p.lineWidth=weight;
  p.beginPath();p.moveTo(x,y);p.lineTo(u,v);p.stroke();
}

function random(){
  let n=1873;
  return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
}

// Engraved rosette with two alternating sets of petals.
export function rosette(p:Pen,x:number,y:number,r:number){
  p.save();p.translate(x,y);p.strokeStyle=bronze;p.lineWidth=1.2;
  for(let j=0;j<16;j++){
    p.beginPath();p.ellipse(r*.47,0,r*.49,r*(j%2?.1:.18),0,0,2*Math.PI);p.stroke();
    p.rotate(Math.PI/8);
  }
  p.fillStyle=red;p.beginPath();p.arc(0,0,r*.21,0,Math.PI*2);p.fill();
  p.restore();
}
export function paper(){
  const c=canvas(),p=c.getContext('2d',{willReadFrequently:true})!;
  const wash=p.createRadialGradient(665,410,150,700,478,850);
  wash.addColorStop(0,'#fff3da');wash.addColorStop(.85,'#efdcb8');wash.addColorStop(1,'#dbc199');
  p.fillStyle=wash;p.fillRect(0,0,W,H);
  const rng=random();
  p.fillStyle='#86552615';
  for(let k=0;k<32000;k++) p.fillRect(rng()*W,rng()*H,1+rng()*3,.6+rng());
  for(const [inset,weight] of [[22,2.6],[28,1],[40,1]]){
    p.lineWidth=weight;p.strokeStyle=bronze;
    p.strokeRect(inset,inset,W-inset*2,H-inset*2);
  }
  for(const sx of [-1,1])for(const sy of [-1,1]){
    p.save();p.translate(sx===1?0:W,sy===1?0:H);p.scale(sx,sy);
    p.fillStyle='#eed9b2';p.fillRect(24,24,34,34);rosette(p,41,41,19);
    for(let k=0;k<2;k++){
      rule(p,60,34,170,34);
      for(let i=0;i<8;i++){
        p.beginPath();p.ellipse(67+i*11,34,5,2.8,0,0,Math.PI*2);p.stroke();
      }
      p.transform(0,1,1,0,0,0);
    }
    p.restore();
  }
  return p;
}

// Leave the entire negative in view. Narrow negatives sit beside the title.
export function mount(w:number,h:number){
  const portrait=w/h<1.23;
  const scale=Math.min((portrait?740:1240)/w,(portrait?787:656)/h);
  const width=w*scale,height=h*scale;
  return {portrait,width,height,x:portrait?82+(740-width)*.23:(W-width)/2,
    y:portrait?(H-height)/2:80+(656-height)*.36};
}

// Map a sampled luminance range onto warm print stock. A soft shoulder keeps
// bright flames, and a bounded shadow lift retains the blacks of a ruin.
function develop(p:Pen,x:number,y:number,w:number,h:number){
  const image=p.getImageData(Math.floor(x),Math.floor(y),Math.ceil(w),Math.ceil(h));
  const d=image.data,hist=new Uint32Array(256);
  const luma=(i:number)=>(d[i]*77+d[i+1]*150+d[i+2]*29)>>8;
  for(let i=0;i<d.length;i+=32)hist[luma(i)]++;
  let high=255,count=0;
  while(high>0&&(count+=hist[high])<d.length/32*.025)high--;
  const gain=Math.min(2.6,Math.max(1,205/Math.max(1,high)));
  const curve=Array.from({length:256},(_,i)=>gain*i/(1+(gain-1)*i/255));
  const rng=random();
  for(let i=0;i<d.length;i+=4){
    const v=luma(i), t=curve[v]+(rng()-.5)*8;
    const chroma=.42;
    d[i]=18+.93*t+chroma*(d[i]-v);
    d[i+1]=13+.87*t+chroma*(d[i+1]-v);
    d[i+2]=15+.76*t+chroma*(d[i+2]-v);
  }
  p.putImageData(image,Math.floor(x),Math.floor(y));
}

export function photograph(p:Pen,frame:HTMLCanvasElement,stamp:string){
  const m=mount(frame.width,frame.height);
  const {x,y,width:w,height:h}=m;
  p.fillStyle=ink;p.fillRect(x-6,y-6,w+12,h+12);
  p.strokeStyle=bronze;p.lineWidth=2;p.strokeRect(x-12,y-12,w+24,h+24);
  p.imageSmoothingQuality='high';
  p.drawImage(frame,x,y,w,h);
  develop(p,x,y,w,h);
  const width=Math.min(w-32,452);
  const stacked=width<375, labelH=stacked?76:55;
  p.save();p.translate(x+16,y+h-labelH-19);
  p.fillStyle='#fae9c9';p.fillRect(0,0,width,labelH);
  p.strokeStyle=red;p.lineWidth=2;
  p.strokeRect(4,4,width-8,labelH-8);p.strokeRect(8,8,width-16,labelH-16);
  if(stacked)stamp.split(' ').forEach((s,j)=>line(p,s,width/2,33+j*24,width-30,20,bold,red,'center',1));
  else line(p,stamp,width/2,36,width-35,22,bold,red,'center',1.5);
  p.restore();
  return m;
}

// Pendants echo the chandelier without copying an asset from the scene.
export function chandelier(p:Pen,x:number,y:number){
  p.save();p.translate(x,y);
  rule(p,0,-105,0,66);rosette(p,0,-77,17);
  for(const s of [-1,1]){
    p.save();p.scale(s,1);
    for(let j=0;j<4;j++){
      p.beginPath();p.moveTo(0,-60+j*5);p.bezierCurveTo(22,-9,92,-30+j*5,115,15);p.stroke();
    }
    for(let k=0;k<9;k++){
      const a=12*k,b=35-a*a/640;
      rule(p,a,12,a,b+9);rule(p,a,b+9,a+5,b+17);rule(p,a+5,b+17,a,b+28);
      rule(p,a,b+28,a-5,b+17);rule(p,a-5,b+17,a,b+9);
    }
    p.restore();
  }
  for(const r of [9,13,18]){
    p.beginPath();p.ellipse(0,15,116,r,0,0,Math.PI*2);p.stroke();
  }
  rosette(p,0,72,12);p.restore();
}
