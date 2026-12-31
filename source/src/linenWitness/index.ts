type Pen=CanvasRenderingContext2D;

function noise(seed:number){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

function stroke(c:Pen,p:Path2D,color:string,width:number){
 c.strokeStyle=color;c.lineWidth=width;c.stroke(p)
}

// One swipe, same pressure, direction and dry gaps on both swatches. Each
// narrow streak deposits the sampled fraction; overlapping fibres take up
// more charcoal. No rescaling to either the observed pair or an expected max.
function transfer(c:Pen,soot:number){
 if(!soot)return;
 const r=noise(11793);
 c.save();
 try{
  c.globalAlpha*=soot;
  const dust=c.createLinearGradient(13,38,116,26);
  dust.addColorStop(0,'#342f2530');dust.addColorStop(.24,'#2c2823f3');
  dust.addColorStop(.59,'#262522');dust.addColorStop(1,'#36312923');
  c.strokeStyle=dust;
  for(let i=0;i<130;i++){
   const h=(r()+r()+r()-1.5)*12;
   const x=13+r()*18+Math.abs(h)*.56,end=116-r()*27-Math.abs(h)*.46;
   const z=41-x*.117+h;
   const p=new Path2D();p.moveTo(x,z);
   p.bezierCurveTo(x+17,z-6+r()*5,end-27,43-end*.117+h+r()*6,end,41-end*.117+1.14*h+r()*5-2.5);
   c.lineWidth=.48+1.35*r();c.stroke(p)
  }
  // Small discontinuous deposits along the ragged shoulder of the stroke.
  const grain=new Path2D();
  for(let i=0;i<780;i++){
   const x=16+r()*95,z=41-x*.117+(r()+r()-1)*21;
   grain.moveTo(x,z);grain.lineTo(x+.34+r()*1.6,z-.36);grain.lineTo(x+.32,z+.5+r()*.74);grain.closePath()
  }
  c.fillStyle='#24201ce0';c.fill(grain)
 }finally{c.restore()}
}

function fabric(c:Pen,r:()=>number){
 // Unbleached linen. Creases are shallow changes of tone across the warp.
 const light=c.createLinearGradient(2,34,120,21);
 for(const [x,color] of [[0,'#cdc0a6'],[.115,'#fff8e4'],[.22,'#efe6d3'],[.39,'#fff9e8'],
  [.72,'#f2ebdb'],[.81,'#e5dbc9'],[.858,'#fff8e5'],[1,'#dcd0b8']] as const)light.addColorStop(x,color);
 c.fillStyle=light;c.fillRect(0,0,128,68);
 // A worn selvedge on the left. Short discontinuous ribs follow the fold.
 const fold=new Path2D();fold.moveTo(12,1);fold.bezierCurveTo(16,26,10,35,15,66);
 stroke(c,fold,'#b3a2869f',2.4);stroke(c,fold,'#fff8e8',.8);
 const ribs=new Path2D();
 for(let y=5;y<66;y+=2.6+r()){
  const x=12.4+Math.sin(y*.108)*.61;
  ribs.moveTo(x-3,y);ribs.lineTo(x+.1,y-.52)
 }
 stroke(c,ribs,'#76644679',.8);
 const hem=new Path2D();hem.moveTo(3,56);hem.bezierCurveTo(47,64,69,55,125,58);
 stroke(c,hem,'#b6a58b60',2);stroke(c,hem,'#fffae7ad',.75)
}

function threads(c:Pen,r:()=>number,small:boolean){
 // Break the period before the weave reaches a screen pixel.
 for(const ink of ['#694d331f','#ffffff49']){
  const warp=new Path2D();
  for(let x=6;x<125;x+=(small?2.45:1.55)+r()){
   warp.moveTo(x,1);warp.bezierCurveTo(x+1.2,21,x-1.2,42,x+2+r(),68)
  }
  for(let y=4;y<66;y+=(small?2.7:1.7)+r()){
   warp.moveTo(1,y);warp.bezierCurveTo(43,y+3+r(),73,y-2,126,y-1+r()*1.7)
  }
  stroke(c,warp,ink,small?.82:.55)
 }
}

/** Draw only the loose fabric, in local CSS pixels on the caller's canvas. */
export function drawLinen(ctx:Pen,width:number,height:number,soot:number,side:0|1):void{
 if(!(width>0&&height>0&&Number.isFinite(width+height)))return;
 const r=noise(14381+side*654),small=width<90||height<46;
 const ink=ctx.strokeStyle,fill=ctx.fillStyle;
 ctx.save();
 try{
  ctx.scale(width/128,height/68);
  ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash([]);
  const box=new Path2D();box.rect(0,0,128,68);ctx.clip(box);
  const cloth=new Path2D(),fringe=new Path2D(),pale=new Path2D();
  const edge=(x:number,y:number,n:number,dx:number,dy:number)=>{
   for(let i=1;i<=n;i++){
    const a=x+i*dx,b=y+i*dy,j=r()-.5;
    const u=a+dy*j*.51+(b-34)*.014,v=b-dx*j*.51+Math.sin(.067*a+.07*b)*.82;
    cloth.lineTo(u,v);
    const length=.27+r()**2*1.35,bend=r()-.5;
    const tuft=i%3?fringe:pale;
    tuft.moveTo(u-.29*dy,v+.29*dx);
    tuft.quadraticCurveTo(u+dy*.57,v-dx*.57,u+dy*length+dx*bend,v-dx*length+dy*bend)
   }
  };
  cloth.moveTo(5,6);
  edge(5,6,40,1.45,.025);edge(63,7,40,1.45,-.075);
  edge(121,4,36,0,1.56);edge(121,60.16,40,-1.45,.05);
  edge(63,62.16,39,-1.41,-.04);edge(8.01,60.6,36,-.0836,-1.5167);
  cloth.closePath();
  stroke(ctx,fringe,'#d3c4a8',.93);stroke(ctx,pale,'#fffae7',.96);
  stroke(ctx,cloth,'#c7b696',1.25);
  ctx.clip(cloth);
  fabric(ctx,r);
  threads(ctx,r,small);
  transfer(ctx,Number.isFinite(soot)?Math.min(1,Math.max(0,soot)):0);
  // Only short raised fibres catch the light above the transferred powder.
  const slubs=new Path2D();
  for(let i=0;i<246;i++){
   const x=6+r()*114,y=6+r()*54;
   slubs.moveTo(x,y);
   if(i%3)slubs.lineTo(x+1.4+r()*3.8,y+.26-r()*.5);
   else slubs.lineTo(x+.15,y+1+r()*1.8)
  }
  stroke(ctx,slubs,'#fff8dd1d',.55)
 }finally{
  ctx.restore();
  if(ctx.strokeStyle!==ink)ctx.strokeStyle=ink;
  if(ctx.fillStyle!==fill)ctx.fillStyle=fill
 }
}
