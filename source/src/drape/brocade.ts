import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping,SRGBColorSpace} from 'three';

// A repeat of couched gold thread on red pile. The print contains only the
// weave and embroidery. The shape and illumination come from the meshes.
export function brocade(high:boolean){
  const w=high?512:256,h=w,threads=new Float32Array(w*h);
  const pi=Math.PI;
  function dot(x:number,y:number,r:number,power:number){
    x*=w;y*=h;r*=w;
    for(let j=Math.max(0,Math.floor(y-r));j<=Math.min(h-1,Math.ceil(y+r));j++){
      for(let i=Math.floor(x-r);i<=x+r;i++){
        const d=((j-y)**2+(i-x)**2)/(r*r);
        if(d>1)continue;
        const k=j*w+(i+w)%w;
        threads[k]=Math.max(threads[k],power*(.65+.35*Math.sqrt(1-d)));
      }
    }
  }
  function leaf(x:number,y:number,dx:number,dy:number,width:number){
    for(let i=0;i<=90;i++){
      const t=i/90;
      dot(x+dx*t,y+dy*t+.038*Math.sin(pi*t),.001+width*Math.sin(pi*t),1);
    }
  }
  for(let i=0;i<w;i++){
    const x=i/w;
    for(const y of [.041,.075,.689,.724])
      dot(x,y,.009,.94);
    for(const y of [.111,.65])dot(x,y+.014*Math.sin(x*24*pi),.0058,1);
    if(i%(w/32)===0)for(const y of [.11,.65])dot(x,y,.008,1);
  }
  for(const side of [-1,1]){
    // Double volute and leaves rising out of a palmette.
    for(let i=0;i<=450;i++){
      const t=i/450,r=.217*(1-.95*t),a=t*2.88*pi;
      dot(.5+side*(.28+r*Math.cos(a)),.371+r*Math.sin(a),.012-.005*t,1);
    }
    for(let i=0;i<4;i++){
      leaf(.5+.011*side,.216+i*.059,side*(.169-.033*i),.054+.027*i,.021-i*.0015);
      leaf(.5+.012*side,.216,side*(.136+i*.035),-.058+.011*i,.008);
    }
    leaf(.5,.302,side*.012,.309,.024);
    leaf(0,.27,side*.085,.252,.017);
    leaf(.22,.16,side*.088,.05,.009);
    leaf(.78,.16,side*.088,.05,.009);
    for(let j=0;j<9;j++){
      const a=j*2*pi/9;
      leaf(.5+side*.276,.39,.079*Math.sin(a),.092*Math.cos(a)-.03,.012);
    }
    dot(.5+side*.276,.395,.024,1);
  }
  dot(.5,.189,.029,1);
  const bytes=new Uint8Array(w*h*4);
  let seed=1821;
  for(let k=0;k<w*h;k++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const n=(seed/4294967296-.5)*.106;
    const v=Math.floor(k/w)/h,u=k%w/w;
    const gold=threads[k],band=v<.734&&v>.034;
    const luster=1+n+gold*.104*Math.sin((u+v)*w*1.74);
    const damask=band?.71+.06*Math.cos(u*38):1;
    const red=damask*(1-gold);
    bytes[k*4]=Math.min(255,(184*red+255*gold)*luster);
    bytes[k*4+1]=Math.min(255,(18*red+192*gold)*luster);
    bytes[k*4+2]=(43*red+87*gold)*luster;
    bytes[k*4+3]=255;
  }
  const tex=new DataTexture(bytes,w,h);
  tex.name='grand_palmette_goldwork';tex.colorSpace=SRGBColorSpace;
  tex.magFilter=LinearFilter;tex.minFilter=LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.anisotropy=4;tex.wrapS=RepeatWrapping;tex.needsUpdate=true;
  return tex;
}
