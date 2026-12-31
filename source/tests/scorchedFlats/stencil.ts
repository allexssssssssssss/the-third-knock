import { ShaderLib, type MeshStandardMaterial, type Vector4 } from 'three';

/** Use the exact program bindings installed on the real batches. */
export function compile(material: MeshStandardMaterial) {
  type Hook = Parameters<MeshStandardMaterial['onBeforeCompile']>;
  const shader = {...ShaderLib.standard, uniforms:{}} as Hook[0];
  material.onBeforeCompile(shader, {} as Hook[1]);
  return shader;
}

export function stencil(uniforms: ReturnType<typeof compile>['uniforms']) {
  const u: Vector4[] = uniforms.uSpareU.value, v: Vector4[] = uniforms.uSpareV.value;
  const scale = u.map((a,i) => {
    const b = v[i];
    return Math.hypot(a.x,a.y,a.z) / Math.hypot(b.x,b.y,b.z);
  });
  const image = uniforms.uSpareCloth.value.image;
  const data = image.data as Uint8Array;
  const mix = (x: number,y: number,f: number) => x + (y-x)*f;
  const clamp = (x: number) => Math.min(1,Math.max(0,x));
  // Linear filtering at texel centres, with wrapping at each edge.
  function sample(s: number,t: number,c: number) {
    const x = s*128-.5, y = t*128-.5, i = Math.floor(x), j = Math.floor(y);
    const l = 4*(i & 127), r = 4*((i+1) & 127), a = (j & 127)*512+c, b = ((j+1) & 127)*512+c;
    return mix(mix(data[a+l],data[a+r],x-i), mix(data[b+l],data[b+r],x-i), y-j)/255;
  }
  function arrival(i:number, x:number, y:number) {
    const h = y*scale[i], dx = i*.37, dy = i*.19;
    const a = sample(x*.74+dx,h*.74+dy,1)-.5, b = sample(x*.74+dx,h*.74+dy,2)-.5;
    const f = sample(x*3.42-dx,h*3.42-dy,1)-.5, g = sample(x*3.42-dx,h*3.42-dy,2)-.5;
    const thread = sample(x*3.42-dx,h*3.42-dy,3)-.5;
    const s = 12 * clamp(x + .248*a + .074*f), t = 16 * clamp(y + (.248*b + .074*g)/scale[i]);
    return sample((s+.5)/128,(t+24*i+.5)/128,0)*1.6 + .095*b + .113*f + .086*thread;
  }
  return {u, v, data, arrival};
}

export function field(grid: ReturnType<typeof stencil>, id: number, w=144, h=216) {
  const values = new Float32Array(w*h);
  let disc = Infinity;
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const u=(x+.5)/w, v=(y+.5)/h, a=grid.arrival(id,u,v);
    values[y*w+x]=a;
    // The painted UV of the low half-flat runs from .035 to .975 horizontally.
    if (!id && (.035+.94*u-.405)**2 + (1.431*(v-.694))**2 <= .075**2) disc=Math.min(disc,a);
  }
  const queue=new Int32Array(values.length), visited=new Uint8Array(values.length);
  function survey(damage:number) {
    visited.fill(0);
    let open = 0, detached = 0, largest = 0;
    for (let i=0;i<values.length;i++) {
      if (values[i]<damage) { ++open; continue; }
      if (visited[i]) continue;
      let count=1, edge=false;
      visited[i]=1;
      queue[0]=i;
      for (let j=0;j<count;j++) {
        const k=queue[j], x=k%w;
        if (x===0 || x===w-1 || k<w || k>=w*(h-1)) edge=true;
        for (let step=0;step<4;step++) {
          const n=step===0 ? k-w : step===1 ? k+w : step===2 ? (x>0?k-1:-1) : (x<w-1?k+1:-1);
          if (n>=0 && n<values.length && !visited[n] && values[n]>=damage) {
            queue[count++]=n;
            visited[n]=1;
          }
        }
      }
      if (!edge) {
        detached+=count;
        largest=Math.max(largest,count);
      }
    }
    const size=values.length;
    return {open:open/size, detached:detached/size, largest:largest/size};
  }
  return {disc, survey, values};
}
