// CPU geometry audit. No claim about final opacity, lighting or camera coverage.
import * as T from 'three';

type Mesh = T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
export function envelope(mesh: Mesh, jet: number, elapsed: number) {
  const attr = mesh.geometry.attributes;
  const {position, wisp, curl} = attr;
  const u = mesh.material.uniforms;
  const t: number = u.uTime.value;
  const amp: number = u.hitPos.value[jet].w;
  const smooth = T.MathUtils.smoothstep;
  const fan = smooth(elapsed, 0, .42);
  let candidates = 0, maxAge = 0, height = 0, radius = 0, core = 0;
  for(let j = 0; j < position.count; j += 4) {
    if (position.getZ(j)!==jet || elapsed<=0) continue;
    const life=.95+1.2*wisp.getY(j);
    const phase=(wisp.getX(j)+t/life)%1;
    const fade=smooth(phase,0,.12)*(1-smooth(phase,.2,1))**1.9;
    // Bound the alpha before the filament mask. This is a necessary condition.
    if (amp * u.uLight.value.w * fade < .004) continue;
    const age=phase*Math.min(life,elapsed), ratio=age/life;
    const spread=(.11+.42*ratio**.72)*(.65+.35*amp);
    const curlA=curl.getX(j)*spread+.11*Math.sin(t*1.9+wisp.getZ(j)+ratio*5);
    const curlB=curl.getY(j)*spread+.11*Math.cos(t*1.6+wisp.getZ(j)*1.3+ratio*4.5);
    const rise=(.5+1.15*wisp.getW(j))*age**1.08*(.65+.35*amp);
    // For +Z and -X impacts n x (n x up) = -up.
    const y=rise-fan*curlB;
    const size=(.11+.13*wisp.getW(j))*(.95+2.10*ratio**.85)*(.62+.38*amp)*(.15+.85*fan);
    if (Math.hypot(y,fan*curlA)<.35) core++;
    height=Math.max(height,y);
    radius=Math.max(radius,size*(1+.38*ratio));
    maxAge=Math.max(maxAge,age);
    candidates++;
  }
  return {candidates,core,maxAge,height,radius};
}
