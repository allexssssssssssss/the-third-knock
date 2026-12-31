/** The two original scenery painters run in isolation. No DOM, renderer or
 * texture instances cross the worker boundary. The director can use these
 * same functions synchronously in Node or in a restricted browser. */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}
function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

// The gilt arch and moonlit lake of the spare set, from the A7 materials.
export function paintArch(size:number){
  const data=new Uint8Array(size*size*4);
  const random=createRng(187303);
  const {abs,min,max,exp,sin,cos,sqrt,floor}=Math;
  const ink=(x:number)=>x-floor(x);
  const line=(x:number,span:number)=>clamp01(.5+size*(span-abs(x)));
  const trees=[[.248,.557,.033],[.312,.502,.019],[.768,.61,.034],[.708,.537,.024]];
  for(let y=0;y<size;y++){
    const v=y/size,dist=v-.345;
    // Leave the whole disc and its reflection on the stock side at a 50% split.
    const moonX=.405,moonHeight=.694,dy=(v-moonHeight)*1.431;
    const haze=exp(-dist*dist*12);
    const horizon=exp(-dist*dist*96);
    const ripple=sin(y*82+cos(y*.71))*.032+sin(y*1.13)*.01;
    const wave=.78+.22*cos(2.44*y);
    const shallow=clamp01((.342-v)*4.7);
    const sheen=cos(1.76*y)*3+cos(4.24*y)*1.3;
    for(let x=0;x<size;x++){
      const u=x/size;
      const paper=random()-.5;
      const a=u+(cos(32*v+6*u)+paper)*.0016;
      const b=v+(.9*cos(u*70+v*52)+paper)*.001;
      const xx=a-.5,ax=abs(xx),md=(a-moonX)**2+dy**2;
      const halo=exp(-md*24),moon=clamp01(.5+size*(.075-sqrt(md)));
      const hazeLine=sin(67*b+1.5*sin(6*a+2.4)+1.2*a)+.54*cos(b*43-6*a);
      const veil=clamp01(hazeLine-.32)*exp(-((v-.62)**2)*27);
      let r=9+39*haze+66*horizon+39*halo+26*veil;
      let g=36+60*haze+45*horizon+49*halo+27*veil;
      let blue=78+79*haze+22*horizon+54*halo+21*veil;
      if(moon>0){
        r+=(241+paper*8-r)*moon;g+=(239-g)*moon;blue+=(200-blue)*moon
      }
      const ridge=.393+.043*cos(12*a)+.026*sin(23*a+1)+.012*cos(a*47)-.009*sin(a*83);
      if(b<ridge){r=47+horizon*22;g=66+horizon*31;blue=113+horizon*25}
      if(b<.355+.04*cos(9*a)+.014*sin(27*a)){r=22;g=48;blue=74}
      if(v<.343){
        const light=clamp01(1-abs(a-moonX+ripple)/(.033+shallow*.104))*wave;
        const silver=light**2*(.3+.7*ink(6332.1*v));
        r=42-27*shallow+silver*187;g=106-54*shallow+silver*133;
        blue=156-60*shallow+silver*71;
        if(ink(127*b+2*a+5*ripple)<.24){r*=.76;g*=.83;blue*=.88}
      }
      // A little campanile, terraced villas and their lights.
      if(ax<.36&&b>.303&&b<.53){
        const tile=floor(25*a),village=ink(17.372*tile*tile);
        const centre=abs(ink(25*a)-.5);
        const cornice=.344+.036*village+.025*cos(13*a);
        const tower=abs(a-.392);
        if(b<cornice+(.5-centre)*.033||tower<.022&&b<.445||b>.445&&b<.504-2.7*tower){
          const roof=b>cornice&&tower>.023;
          r=roof?102:47;g=roof?48:55;blue=roof?33:85;
          if(!roof&&centre<.19&&abs(b-cornice+.013)<.006||tower<.008&&abs(b-.425)<.012){
            r=255;g=189;blue=88;
          }
          if(tower<.023&&abs(b-.443)<.004){r=173;g=119;blue=53}
        }
        if(b<.327-.02*xx){r=19;g=34;blue=49}
      }
      // Leaves and cypress strokes break up the near horizon.
      const slope=.195+.118*ax+.069*cos(a*11.7);
      if(b<slope){r=12;g=31;blue=38}
      for(const [tx,ty,w] of trees){
        const h=(b-.18)/(ty-.18);
        if(h<=0||h>=1)continue;
        const d=(a-tx+.0036*sin(h*6))/w;
        if(abs(d)<sin((h*.72+.28)*Math.PI)**.67*(.91+.11*paper+.09*sin(53*h))){
          const rim=clamp01(d*(tx<.5?1:-1));
          r=7+rim*21;g=22+rim*38;blue=31+rim*29
        }
      }
      if(v<.212){
        const side=abs(xx);
        const post=abs(ink((a+.052)*14)-.5);
        const step=v<.096,cap=abs(b-.195)<.009;
        const plinth=post<.092+.09*cos((v-.132)*59)+.036*cos(v*145);
        if(step||cap||plinth||v<.109){
          const l=step?.56+.19*cos(164*v):.65+.32*sin(post*15)+.23*side;
          r=138*l;g=108*l;blue=92*l;
          if(line(b-.203,.002)+line(b-.105,.003)>.5){r=241;g=197;blue=127}
        }
      }
      // Stone voussoirs, leaf band, chased ribs, the spring line and
      // separate capitals. Paint follows the arch rather than the UV grid.
      const h=max(0,(b-.558)*1.43),rad=sqrt(xx*xx+h*h);
      if(rad>.317){
        const ray=h>0?Math.atan2(xx,h):0;
        let value=.77+.19*cos(3.1416*(rad-.319)/.068)-.18*xx;
        if(h>0){
          if(rad<.412)value+=.072*sin(18*ray)-.35*line(ink(ray*7.32+.5)-.5,.024);
          else value=.68+.103*sin(31*rad)*sin(ray*33);
        }else{
          value=.74+.19*sin(182*ax)+.07*cos(355*ax);
          if(ax>.437)value=.36;
        }
        const band=(rad>.324&&rad<.337)||(rad>.389&&rad<.399);
        if(band)value=1.36;
        const dentil=rad>.343&&rad<.38&&h>0&&cos(ray*57+sin(rad*171))>.38;
        if(dentil)value=1.19;
        if(abs(b-.558)<.022||v<.136){
          value=.81+.35*cos(380*b);
          if(abs(b-.555)<.006)value=1.42
        }
        if(rad>.432&&v>.606&&v<.86)value*=.71+.23*cos(42*a)*cos(68*b);
        r=146*value;g=(band?135:109)*value;blue=(band?75:77)*value;
        if(rad<.324){r=51;g=38;blue=34}
      }
      if(b>.876||b<.055){
        const mould=.84+.17*cos(b*180);
        r=103*mould;g=31*mould;blue=24*mould;
        if(abs(b-.891)<.006||abs(b-.944)<.006||abs(b-.044)<.005||
           abs(b-.918)<.014&&abs(sin(a*60))<1-abs(b-.918)*67){
          r=211;g=156;blue=75
        }
      }
      const fibre=sheen+2.6*cos(x*2.2)+14*paper+3*sin(x*.18+v*13);
      const edge=.81+.19*clamp01(min(u,1-u,v,1-v)*13);
      const i=4*(y*size+x);
      data[i]=clampByte(edge*r+fibre);
      data[i+1]=clampByte(edge*g+fibre);
      data[i+2]=clampByte(edge*blue+fibre);
      data[i+3]=255
    }
  }
  return data
}

// The fly gallery's hanging canvas, from A8.
export function paintDrop(size:number){
  const data = new Uint8Array(size * size * 4);
  const rng = createRng(187384);
  const mix = (a: number, b: number, t: number) => a + (b - a) * clamp01(t);
  const sstep = (e0: number, e1: number, x: number) => {
    const t = clamp01((x - e0) / (e1 - e0 || 1e-6));
    return t * t * (3 - 2 * t);
  };

  for (let y = 0; y < size; y++) {
    const v = y / size; // bottom = 0, top = 1
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Nocturnal sky wash matching Romantic moonlit backdrop
      let r = 24 + (1 - v) * 58;
      let g = 42 + (1 - v) * 62;
      let b = 74 + (1 - v) * 52;

      // Silver cloud wisps
      const cloud =
        (Math.sin(u * 9.5 + Math.cos(v * 6.0) * 1.1) * 0.5 + 0.5) *
        Math.exp(-Math.pow((v - 0.62) / 0.24, 2));
      r += cloud * 38;
      g += cloud * 44;
      b += cloud * 50;

      // Pale painted moon glow behind arch
      const md = Math.hypot((u - 0.52) * 1.15, (v - 0.58) * 1.0);
      const halo = Math.exp(-md * md * 20);
      const moon = 1 - sstep(0.065, 0.082, md);
      r += halo * 52 + moon * 110;
      g += halo * 58 + moon * 114;
      b += halo * 56 + moon * 102;

      // Distant misted headland & water shimmer
      const ridge = 0.34 + Math.sin(u * 6.2 + 0.5) * 0.05 + Math.cos(u * 13.4) * 0.02;
      const hillMask = 1 - sstep(ridge - 0.015, ridge + 0.015, v);
      r = mix(r, 24, hillMask);
      g = mix(g, 36, hillMask);
      b = mix(b, 50, hillMask);

      const waterMask = 1 - sstep(0.18, 0.205, v);
      const shimmer = Math.exp(-Math.pow((u - 0.52) / 0.14, 2)) * (0.5 + 0.5 * Math.sin(v * 95));
      r = mix(r, 34 + shimmer * 90, waterMask);
      g = mix(g, 52 + shimmer * 100, waterMask);
      b = mix(b, 72 + shimmer * 102, waterMask);

      // Painted stone archivolt & pilasters framing left/right edges
      const archX = (u - 0.5) * 1.05;
      const archY = Math.max(0, v - 0.32);
      const archR = Math.hypot(archX, archY);
      const inArch = sstep(0.39, 0.425, archR) * sstep(0.28, 0.32, v);
      const leftPier = 1 - sstep(0.11, 0.135, u);
      const rightPier = sstep(0.865, 0.89, u);
      const baseRail = 1 - sstep(0.08, 0.105, v);
      const stoneMask = Math.max(inArch, leftPier, rightPier, baseRail);
      if (stoneMask > 0.001) {
        const block = Math.sin(u * 34) * 0.06 + Math.sin(v * 28) * 0.06;
        const rim = (1 - sstep(0.0, 0.035, Math.abs(archR - 0.41))) * 0.30;
        const lit = 0.72 + rim + block + (1 - v) * 0.15;
        r = mix(r, 118 * lit, stoneMask);
        g = mix(g, 112 * lit, stoneMask);
        b = mix(b, 102 * lit, stoneMask);
      }

      // Romantic feathered foliage clusters at bottom corners
      for (const [fx, fy, rx, ry] of [
        [0.14, 0.22, 0.12, 0.14],
        [0.86, 0.20, 0.13, 0.15],
        [0.24, 0.13, 0.10, 0.09],
      ] as const) {
        const d = Math.hypot((u - fx) / rx, (v - fy) / ry);
        const leaf = 1 - sstep(0.75, 1.05, d + Math.sin(u * 38 + v * 29) * 0.14);
        r = mix(r, 20, leaf * 0.88);
        g = mix(g, 34, leaf * 0.88);
        b = mix(b, 28, leaf * 0.88);
      }

      // Fine linen canvas weave + scenic distemper brush speckle
      const weave = 0.94 + Math.sin(u * size * 1.1) * 0.03 + Math.sin(v * size * 1.1) * 0.03;
      const n = (rng() - 0.5) * 10;
      const idx = (y * size + x) * 4;
      data[idx] = clampByte(r * weave + n);
      data[idx + 1] = clampByte(g * weave + n);
      data[idx + 2] = clampByte(b * weave + n);
      data[idx + 3] = 255;
    }
  }
  return data;
}
