import {DynamicDrawUsage,Quaternion,Vector3,type BufferAttribute,type Mesh} from 'three';

const {sin,cos,PI,max,min}=Math;
const ease=(n:number)=>{n=max(0,min(1,n));return n*n*(3-2*n)};

// The workshop's stock cloth material uses the local vertex position.
// Unused ranges of its existing UV attribute now identify cut pieces.
// A single batch may also contain skin, metal or wood. Leave those UVs alone.
const position=(m:Mesh)=>m.geometry.getAttribute('position') as BufferAttribute;
const coords=(m:Mesh)=>m.geometry.getAttribute('uv') as BufferAttribute;
function tag(mesh:Mesh,start:number,end:number,id:number){
 const uv=coords(mesh);
 for(let i=start;i<end;i++)uv.setX(i,id+uv.getX(i))
}

function stream(m:Mesh){
 const g=m.geometry,p=position(m),n=g.attributes.normal as BufferAttribute;
 p.setUsage(DynamicDrawUsage);
 n.setUsage(DynamicDrawUsage);
 // The armhole is in coat space. Its innermost point can be slightly
 // outside the original radius of the free sleeve.
 g.boundingSphere!.radius+=.12;
 const normal=new Vector3(),other=new Vector3();
 return (around=0)=>{
  p.needsUpdate=true;
  g.computeVertexNormals();
  if(around)for(let i=0;i<p.count;i+=around+1){
   normal.fromBufferAttribute(n,i).add(other.fromBufferAttribute(n,i+around)).normalize();
   n.setXYZ(i,normal.x,normal.y,normal.z);
   n.setXYZ(i+around,normal.x,normal.y,normal.z)
  }
 }
}

// At the shoulder the sleeve is cut into the shirt. Its first loop must
// stay inside the shirt even when the elder reaches across the bench.
// Carry each generator over the deltoid into its own elbow fold. The
// inner generators travel a much shorter distance through the armpit.
function setIn(coat:Mesh,upper:Mesh,fore:Mesh,side:number,master:boolean){
 const p=position(upper),uv=coords(upper),n=p.count/18-1,stride=n+1;
 const length=upper.children[0].position.y;
 const finish=stream(upper);
 // On the tucked point of the elbow the cut pattern collapses to one
 // pole. Give all meridians the same colour and axial normal there.
 const pole=p.count-stride;
 const colors=upper.geometry.attributes.color as BufferAttribute;
 const normals=upper.geometry.attributes.normal as BufferAttribute;
 const dye=new Vector3(),sample=new Vector3();
 for(let i=pole;i<p.count-1;i++)dye.add(sample.fromBufferAttribute(colors,i));
 dye.multiplyScalar(1/n);
 for(let i=pole;i<p.count;i++)colors.setXYZ(i,dye.x,dye.y,dye.z);
 const orient=new Quaternion(),turn=new Quaternion(),inv=new Quaternion();
 const out=new Vector3(side,0,0),dir=new Vector3(),reach=new Vector3();
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),d=new Vector3(),v=new Vector3(),r=new Vector3();
 const rays=Array.from({length:n},(_,i)=>{
  const theta=(i/n-.5)*2*PI;
  return {up:-side*sin(theta),front:cos(theta),phase:theta+(master?.43:.04)+.22*side}
 });
 const radii=[.074,.068,.071,.062,.068,.064,.065,.066,.052,.00034];
 const heights=[0,.217,.409,.574,.646,.737,.843,1];
 // Split the UV chart on the back of the arm, out of the oblique light.
 for(let i=0;i<p.count;i++)uv.setX(i,6+uv.getX(i));
 const cuff=fore.userData.cuffStart;
 tag(fore,cuff,position(fore).count,8);
 // The elbow end of the rolled linen used to be a full-width open
 // cylinder. Turn its first two rings into the sleeve. Nothing below the
 // end of the cuff moves, including the hand-driven wrist seam.
 const cloth=position(fore),norm=fore.geometry.attributes.normal as BufferAttribute;
 for(let i=0;i<3*stride;i++){
  const k=cuff+i,row=Math.floor(i/stride),f=[.51,.86,1.09][row];
  const x=cloth.getX(k),z=cloth.getZ(k);
  cloth.setXYZ(k,x*f,cloth.getY(k)+[-.002,.002,.001][row],z*f);
  const w=1/Math.hypot(x,z);
  v.set(x*w,[-.86,-.41,-.19][row],z*w).normalize();
  norm.setXYZ(k,v.x,v.y,v.z)
 }
 const at=coords(fore);
 // Two hem strips sit over the same cloth and use identical rest lengths.
 for(let j=0;j<4;j++)for(let i=0;i<=n;i++){
  at.setY(cuff+(11+j)*stride+i,[.419,.467,.668,.6799][j])
 }
 return ()=>{
  inv.copy(coat.quaternion).invert();
  orient.copy(inv).multiply(upper.quaternion);
  dir.set(0,1,0).applyQuaternion(orient);
  turn.setFromUnitVectors(out,dir);
  reach.set(0,1,0).applyQuaternion(fore.quaternion).applyQuaternion(inv);
  orient.invert();
  for(let i=0;i<=n;i++){
   const {up,front,phase}=rays[i%n];
   r.set(0,up,front);
   const inside=ease((r.dot(dir)+.12)*.94);
   r.applyQuaternion(turn);
   const pinch=ease(.43+.75*r.dot(reach));
   const pull=.67+.33*max(0,-dir.dot(reach));
   // All four controls are offsets from the actual shoulder centre.
   a.set(-.078*side,-.055+.077*up+.013*inside,.069*front-.003);
   b.set(.012*side,-.042+up*(up>0?.132:.107),.124*front);
   c.copy(dir).multiplyScalar(.043).addScaledVector(r,.095);
   d.copy(dir).multiplyScalar(.146).addScaledVector(r,.074);
   b.lerp(v.copy(a).lerp(d,.33),inside*.96);
   c.lerp(v.copy(a).lerp(d,.66),inside*.84);
   const gather=sin(5*phase)+.52*sin(3*phase-.39);
   for(let j=0;j<18;j++){
    const k=j*stride+i;
    if(j<8){
     const t=j*.125,w=1-t;
     v.copy(a).multiplyScalar(w*w*w).addScaledVector(b,3*t*w*w)
      .addScaledVector(c,3*t*t*w).addScaledVector(d,t*t*t);
     v.addScaledVector(r,.0027*gather*(1-inside)*sin(PI*t));
    }else{
     const h=j-8,axial=h<8?.146+(length-.146)*heights[h]:length+(h===8?.037:.061);
     const gatherAtElbow=(h>6?.16:1)*(.29+.71*pinch)*pull;
     const bias=.0056*sin(phase+.54*h)+.0048*sin(2*phase-.32*h);
     const ridge=.0028*cos(3*phase+.49*h)+.0017*sin(6*phase-.43*h);
     const radial=radii[h]+(ridge+.0025*pinch*sin(2.71*h))*(h===9?0:h===8?.17:.78+.6*pinch);
     v.copy(dir).multiplyScalar(axial+gatherAtElbow*bias).addScaledVector(r,radial)
    }
    v.applyQuaternion(orient);
    p.setXYZ(k,v.x,v.y,v.z)
   }
  }
  finish(n);
  for(let i=pole;i<p.count;i++)normals.setXYZ(i,0,1,0)
 }
}

// The waist pivots with the coat. Only the lower skirt hangs in gravity
// space. Hide the allowance under the belt all around the waist, including
// the two hips, and preserve the independent hem and its piping.
function tieAtWaist(coat:Mesh,skirt:Mesh,master:boolean){
 const p=position(skirt),uv=coords(skirt),finish=stream(skirt);
 let stride=1;
 while(uv.getX(stride)>0)stride++;
 const count=12*stride;
 const rest=p.array.slice(0,count*3);
 const toSkirt=new Quaternion(),v=new Vector3(),free=new Vector3();
 tag(skirt,0,count,master?16:12);
 return ()=>{
  toSkirt.copy(skirt.quaternion).invert().multiply(coat.quaternion);
  for(let j=5;j<12;j++)for(let i=0;i<stride;i++){
   const k=j*stride+i,x=2*i/(stride-1)-1;
   const span=.155+.006*max(0,10-j),y=.107-(11-j)*.036;
   const z=.147*Math.sqrt(1-.898*x*x)+max(0,10-j)*(.013+.007*x*x);
   v.set(x*span,y-.089,z+.003*sin(11.7*x+.5*j)).applyQuaternion(toSkirt);
   free.fromArray(rest,k*3).lerp(v,ease((j-4)/6));
   p.setXYZ(k,free.x,free.y,free.z)
  }
  finish()
 }
}

function front(coat:Mesh,master:boolean,high:boolean){
 const p=position(coat),uv=coords(coat);
 // The first loft belongs to the shirt. The neck, wrap, knots and
 // accessory geometry share this batch but are authored independently.
 tag(coat,0,17*(high?31:19),master?2:4);
 const begin=(x:number,y:number,from:number)=>{
  for(let i=from;i<p.count;i++)if(Math.abs(p.getX(i)-x)<.00001&&Math.abs(p.getY(i)-y)<.00001&&uv.getX(i)===0)return i;
  return p.count
 };
 const bib=master?0:begin(-.156,.06,0);
 const belt=begin(0,.061,bib);
 if(!master&&bib<belt){
  const end=bib+12*(high?24:14);
  tag(coat,bib,end,10);
  // The additional piped edges are tacked through the hide. Pull both
  // layers in together where the bib disappears under the waistband.
  for(let i=bib;i<belt;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),t=ease((.177-y)/.059);
   p.setZ(i,z+t*(.144-3.94*x*x-z))
  }
  const pocket=end+88+(high?78:32);
  tag(coat,pocket,pocket+48,14)
 }
 if(belt<p.count){
  const end=belt+5*23;
  tag(coat,belt,end,master?20:18);
  if(!master){
   // Four existing frame bars. Seat their backs in the leather and
   // leave the full face visible, also when the torso turns.
   // The soft belt takes the shape of the rigid frame. Align the two
   // fronts over the same pair of facets, with about 1 mm of contact.
   for(let i=belt;i<end;i++)if(p.getZ(i)>.11&&Math.abs(p.getX(i))<.055){
    p.setZ(i,.159-.115*Math.abs(p.getX(i)))
   }
   for(let i=end;i<end+4*24;i++)p.setZ(i,p.getZ(i)-.115*Math.abs(p.getX(i)))
   tag(coat,end,end+96,22);
   if(high)for(let i=end+96;i<p.count;i++){
    // The hand stitches over the rolled edge follow the narrowing bib,
    // including those now tucked under the belt.
    const y=p.getY(i),x=p.getX(i),v=(y-.06)/.374,u=x/(.156-.053*v);
    const z=.151-.043*u*u+.004*sin(14*u-3*v)+.006*sin(v*PI);
    const f=ease((.177-y)/.059);
    p.setZ(i,z+.00091+(p.getZ(i)-.124)+f*(.144-3.94*x*x-z))
   }
  }
 }
}

/** Fit the existing workshop garments before they go through the renderer.
 * The pose callback is absolute. It observes the finished two-bone solve. */
export function fitGarment(coat:Mesh,apron:Mesh,master:boolean){
 const name=master?'gauge':'planeMan',get=(suffix:string)=>coat.parent!.getObjectByName(name+suffix) as Mesh;
 const left=get('.L.sleeve'),right=get('.R.sleeve');
 front(coat,master,position(left).count===378);
 const a=setIn(coat,left,get('.L.forearm'),1,master);
 const b=setIn(coat,right,get('.R.forearm'),-1,master);
 const c=tieAtWaist(coat,apron,master);
 const contactL=master?get('.L.hand').userData.updatePads:undefined;
 const contactR=master?get('.R.hand').userData.updatePads:undefined;
 return ()=>{a();b();c();contactL?.();contactR?.()}
}

// All scales below are in metres on the unrolled piece. A short tuft
// resolves into thread only in the close shot of the plane. The broad
// gathering, the pocket shadow and wear along a fold survive at a distance.
const needlework=`
 float gRidge(float distanceM,float w){
  float k=abs(distanceM)/w;
  return 1./(1.+k*k*(1.+k*k));
 }
 float gCrease(float distanceM,float w){
  return .58*gRidge(distanceM-w*1.85,w*1.85)-gRidge(distanceM,w);
 }
 float gStitch(float margin,float along,float texel){
  float s=fract(along*127.);
  float visibility=1.-smoothstep(.0011,.0037,texel);
  return visibility*gRidge(margin,.00069+.31*texel)*smoothstep(.09,.38,s)*(1.-smoothstep(.62,.86,s));
 }
`;
const cuff=`
  float mouth=sheet.y-.097;
  float ridge=sheet.y-.061;
  float warp=sheet.y+.0067*sin(43.*sheet.x)+.0033*sin(89.*sheet.x+.3);
  float tucks=.57*gCrease(warp-.028,.0033)+.44*gCrease(ridge,.0022)
    +.46*gCrease(sheet.y-.076-.0026*sin(73.*sheet.x),.00175);
  float hem=gRidge(mouth+.007,.0016);
  float run=gStitch(mouth+.0062,sheet.x,texel);
  float stain=(.31+.69*speck)*gRidge(mouth,.011);
  relief+=.0023*tucks-.00046*hem+.00086*run;
  fabric*=1.+.29*tucks-.18*hem+.29*run;
  fabric*=mix(vec3(1.),vec3(.74,.65,.55),stain);
  fabric*=.83+.17*smoothstep(.001,.034,sheet.y);
`;
const tailoring=`
 if(kind<5.5){
  float x=jp.x,y=jp.y;
  float face=smoothstep(.013,.077,jp.z);
  float low=1.-smoothstep(.364,.471,y);
  float bow=abs(x)+.018*sin(17.*y+24.*x);
  float leftFold=gCrease(bow+.18*y-.137,.0065);
  float armhole=.163-.29*max(0.,.4-y)-.1*(y-.4);
  float easeFold=x>0.?y-.234-.49*x:y-.214+.62*x;
  float sideFolds=gCrease(easeFold,.008)+.57*gCrease(easeFold+.044+.11*x,.0053);
  float pull=low*face*(.54*leftFold+sideFolds*smoothstep(.034,.137,bow));
  float inside=face*smoothstep(armhole-.045,armhole+.013,abs(x))*smoothstep(.26,.39,y);
  float scarf=face*gRidge(y-.406-.48*x*x,.033)*gRidge(x,.112);
  fabric*=(1.-.27*inside-.36*scarf)*(1.+.26*pull);
  relief+=.0026*pull;
  if(kind<3.5){
   float tape=x-.006*sin(7.*(y-.176)/.258);
   float seam=gRidge(abs(tape)-.012,.0027);
   float dist=length(vec2(x-.003,mod(y-.2045,.043)-.0215));
   float pressure=gRidge(dist,.011)*smoothstep(.196,.218,y)*(1.-smoothstep(.405,.421,y));
   float shade=face*smoothstep(.165,.193,y)*(1.-smoothstep(.42,.449,y));
   fabric*=1.+shade*(.13-.31*seam-.54*pressure);
   relief-=shade*(.0017*seam+.0024*pressure);
   fabric+=vec3(.0047,.0071,.0115)*shade*(.46+.61*speck+.39*pull);
  }else{
   float bib=abs(x)-(.165-.136*y);
   fabric*=1.-.37*face*gRidge(bib,.016)*low;
  }
 }else if(kind<7.5){
  float across=sheet.x,h=sheet.y;
  float seam=.054+.012*sin(15.*across+.9);
  float pinch=h+.028*sin(across*18.+.43)+.012*sin(across*39.-1.6);
  float angled=h+.14*across-.019*sin(28.*across+.65);
  float elbow=smoothstep(.23,.38,h);
  float fold=.44*gCrease(angled-.168,.008)
    +.66*gCrease(pinch-.321,.0063)+.8*gCrease(angled-.384,.0069)
    +.46*gCrease(pinch-.410,.0048);
  float tuck=gRidge(h-seam,.0037);
  float threadLine=gStitch(h-seam+.004,across,texel);
  float worn=smoothstep(.39,.94,.68*speck+.32*broad)*elbow;
  fabric*=1.+.24*fold-.24*tuck+.22*threadLine;
  fabric+=vec3(.034,.029,.022)*worn;
  relief+=.00283*fold-.00175*tuck+.00056*threadLine;
  float cap=smoothstep(.884,.995,uvG.y);
  relief*=1.-cap;
  fabric=mix(fabric,vColor.rgb,cap);
 }else if(kind<9.5){
  ${cuff}
 }else if(kind<15.5||abs(kind-18.)<.25){
  float bib=1.-step(11.,kind),skirt=step(11.,kind)-step(13.,kind);
  float belt=step(17.,kind);
  float panel=1.-max(max(bib,skirt),belt);
  vec2 pocket=mat2(.9981,.061,-.061,.9981)*(jp.xy-vec2(.016,.231));
  float margin=bib*(min(uvG.x,1.-uvG.x)*(.312-.106*uvG.y)-.008)
   +skirt*(min(uvG.x,1.-uvG.x)*(.41-.098*uvG.y)-.008)
   +panel*min(.065-abs(pocket.x),pocket.y+.038)
   +belt*(min(.132-jp.y,jp.y-.061)-.009);
  float seam=gRidge(margin,.00175);
  float saddle=gStitch(margin,sheet.y+.021*sheet.x+(panel+belt)*sheet.x,texel);
  float underPocket=gRidge(min(max(abs(pocket.x)-.071,-pocket.y-.044),.18),.005)*step(pocket.y,.042);
  float loop=gRidge(max(abs(jp.x)-.032,abs(jp.y-.096)-.024),.007);
  float shade=.49*bib*underPocket+.64*belt*loop;
  vec2 scrape=vec2(sheet.x*.948-.317*sheet.y,sheet.y*.948+.317*sheet.x);
  float patina=valueJ(scrape*vec2(11.,26.));
  float tooth=valueJ(scrape*vec2(103.,253.)+.63*speck+.42*patina);
  float edge=gRidge(margin+.007,.006);
  float rub=clamp(.78*edge+.6*smoothstep(.41,.89,patina*.77+.23*speck)
    +.38*gRidge(jp.y-.135,.037),0.,1.);
  float grainHide=(tooth-.52)*smoothLinen;
  float pull=gCrease(scrape.y+.038*sin(8.*scrape.x)-.105,.004);
  float punched=gRidge(length(vec2(mod(jp.x+.014,.028)-.014,jp.y-.096)),.00245)*step(.04,abs(jp.x))*belt;
  fabric=vColor.rgb*(.925+.11*speck-.61*punched)*(1.-shade)*(1.+.15*pull-.33*seam+.27*grainHide);
  fabric+=vec3(.082,.048,.022)*(rub*(.36+.68*speck)+1.57*saddle);
  relief=.00012*grainHide+.0015*pull-.00076*seam+.00099*saddle-.00125*punched;
  finishG=.59-.19*rub+.16*speck;
 }else if(kind>21.5){
  float edge=max(abs(jp.x)-.032,abs(jp.y-.096)-.024);
  float wear=gRidge(edge-.0013,.00125);
  relief=.00098*gRidge(edge,.0024);
  finishG=.42+.23*speck;
  fabric*=.56+.48*wear+.17*speck;
 }else{
  float dirt=(.17+.83*speck)*(1.-smoothstep(.038,.111,jp.y));
  fabric*=1.-.31*dirt;
  fabric+=vec3(.049,.033,.012)*dirt;
 }
`;

// Keep the pre-existing skin branch exactly as it is. Only the cuff
// triangles in the mixed batch carry the 8..9 band.
export function garmentShader(s:{fragmentShader:string},mixed:boolean){
 s.fragmentShader=needlework+s.fragmentShader
  .replace('#include <roughnessmap_fragment>',`
    float relief=0.,finishG=0.;
    if(${mixed?'jEye.x>=7.75 && jEye.x<9.25':'jEye.x>=1.75'}){
     float kind=2.*floor((jEye.x+.35)*.5);
     vec2 uvG=vec2(jEye.x-kind,jEye.y);
     vec2 sheet=jp.xy;
     if(kind==6.)sheet=vec2((uvG.x-.5)*.449,.512*uvG.y);
     if(kind==8.)sheet=vec2((uvG.x-.5)*.389,uvG.y*.1);
     float texel=length(fwidth(sheet));
     float smoothLinen=1.-smoothstep(.003,.0075,texel);
     float warpG=valueJ(sheet*vec2(308.,65.));
     float weftG=valueJ(sheet*vec2(68.,302.));
     float speck=valueJ(sheet*81.);
     float yarn=(warpG+weftG-1.)*smoothLinen;
     float nap=(speck-.51)*.115+(valueJ(sheet*21.)-.48)*.091+.142*yarn;
     vec3 fabric=vColor.rgb*(1.+nap);
     finishG=.907;
     relief=.000134*yarn+.000058*(speck-.51);
     ${mixed?cuff:tailoring}
     diffuseColor.rgb=max(fabric,vec3(0.));
    }
    #include <roughnessmap_fragment>`)
  .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    if(finishG>0.){
     roughnessFactor=finishG;
     vec3 u=dFdx(-vViewPosition),v=dFdy(-vViewPosition);
     vec3 crossU=cross(v,normal),crossV=cross(normal,u);
     float winding=dot(u,crossU);
     vec3 grad=dFdx(relief)*crossU+dFdy(relief)*crossV;
     normal=normalize(normal-sign(winding)*grad/max(abs(winding),.00000001));
    }`)
}
