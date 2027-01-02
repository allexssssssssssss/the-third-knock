import * as T from 'three';
import {bindScan,reliefGLSL} from '../surfaces/scans';

// A local diffuse return from the fire on the carved tops. Direct flame
// and coal still come exclusively from the existing per-place heat field.
export function seatLight(material:T.MeshStandardMaterial,seat:boolean,light:T.Uniform<T.Vector4>){
 const pile=bindScan(material,'velvet');
 const wood=seat?null:bindScan(material,'walnut');
 const old=material.onBeforeCompile;
 material.onBeforeCompile=function(shader,renderer){
  old.call(this,shader,renderer);
  shader.uniforms.houseReturn=light;
  shader.uniforms.woolMap=pile;
  if(wood)shader.uniforms.walnutSeat=wood;
  shader.vertexShader='varying vec4 welt;varying vec3 seatHome;\n'+shader.vertexShader.replace(
   '#include <project_vertex>',`
    welt=vec4(position.xy,step(8.,uv.x)-step(uv.x,-5.),uv.y);
    seatHome=(instanceMatrix*vec4(position,1.)).xyz;
    #include <project_vertex>
   `);
  shader.fragmentShader='uniform sampler2D walnutSeat;uniform sampler2D woolMap;uniform vec4 houseReturn;varying vec3 seatHome;varying vec4 welt;\n'+reliefGLSL+shader.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    float seedSeat=fract(vSeatLight.y*9.737);
    float piped=max(0.,welt.z);
    float crownSeat=max(0.,-welt.z);
    float padSeat=${seat?'1.':'piped'};
    float arch=smoothstep(.53,.83,welt.y);
    float bleed=max(.003,fwidth(welt.w)*.66);
    float pressed=abs(welt.w-.863);
    float stitch=(1.-smoothstep(.009,.013+bleed,pressed))*piped;
    vec2 shape=vec2(welt.x/.45,(welt.y-.677)/(welt.y>.677?.192:.149));
    float az=atan(shape.y,shape.x+.00001)*6.3661977;
    float speck=abs(fract(az+.5)-.5);
    float tack=length(vec2(speck*.145,(welt.w-.885)));
    float shellWet=smoothstep(.61,.865,welt.y);
    float glint=(1.-smoothstep(.012,.025,tack))*piped*(1.-smoothstep(.012,.058,bleed));
    vec2 clothAt=vec2(welt.x*.66,.12+welt.y*1.43+vBenchGrain.z*.66)+vec2(seedSeat,.72*seedSeat);
    vec3 wool=texture2D(woolMap,clothAt).rgb;
    float napSeat=smoothstep(.021,.27,wool.r);
    float lineSeat=clamp(.71+napSeat*.46+.13*seedSeat,.61,1.31);
    float recessed=1.-.38*smoothstep(.68,.91,welt.w)-.36*smoothstep(.878,.921,welt.w);
    float compress=length(vec2(shape.x*.82,shape.y));
    float napRelief=.85+.115*seedSeat+.138*shellWet+.064*cos(seedSeat*13.7+shape.x*2.4)-.14*exp(-4.*compress*compress);
    float dye=.78+.31*seedSeat+.06*sin(vSeatLight.y*257.);
    vec3 pileSeat=vec3(.284,.0078,.0158)*lineSeat*recessed*napRelief*dye;
    vec3 bronzeSeat=vec3(.653,.298,.047);
    vec3 backSeat=mix(pileSeat,bronzeSeat,stitch*.34+glint*.30);
    diffuseColor.rgb=mix(diffuseColor.rgb,backSeat*(1.-.49*houseReturn.w),piped);
    ${seat?`diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.164,.008,.012)*lineSeat,.58)*(.77+.33*napSeat)*dye;
    diffuseColor.rgb*=1.-.48*smoothstep(.309,.49,abs(welt.x));
    diffuseColor.rgb*=.68+.32*(1.-smoothstep(.049,.157,vBenchGrain.z));`:`
    float bend=welt.x*(.534+.48*(.869-welt.y));
    vec2 wuv=vec2(.6*bend+.62*seedSeat,.105*welt.w+vSeatLight.y+.024*bend*bend);
    vec3 figure=texture2D(walnutSeat,wuv).rgb;
    float patina=.62+.41*smoothstep(.035,.257,figure.r)+.115*seedSeat;
    float lip=1.-smoothstep(.015,.033+fwidth(welt.w)*.7,min(abs(welt.w-.13),abs(welt.w-.878)));
    vec3 bent=diffuse*vColor.rgb*vec3(.51,.354,.277)*patina*(.91+.43*lip);
    diffuseColor.rgb=mix(diffuseColor.rgb,bent,crownSeat);`}
   `)
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    normal=reliefNormal(normal,-vViewPosition,(.39*napSeat+.333*stitch)*padSeat,.0013);
    float sheenSeat=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.);
    float litSeat=(1.-coal)*(.26+.74*arch);
    roughnessFactor=mix(roughnessFactor,.825-.135*napSeat-.44*stitch,padSeat*(1.-coal));
    roughnessFactor=mix(roughnessFactor,.454+.12*seedSeat,crownSeat*(1.-coal));
    metalnessFactor+=.39*stitch*(1.-coal);
   `)
   .replace('#include <aomap_fragment>',`
    #include <aomap_fragment>
    float topSeat=1.-smoothstep(.02,.151,.876-welt.y);
    // The low camera looks along several curved rows at grazing incidence.
    // Shade the underside while catching both the local flames and the
    // overhead light on just the crown and the sewn cord.
    vec3 directionSeat=normalize(vec3(-seatHome.x,9.-seatHome.y,10.3-seatHome.z));
    float lampSeat=max(0.,dot(normal,mat3(viewMatrix)*directionSeat));
    float distSeat=length(seatHome.xz-vec2(0.,10.3));
    float overhead=(.42+.58*houseReturn.y)*lampSeat/(1.+.031*distSeat*distSeat);
    float kneel=.24+.76*smoothstep(.588,.84,welt.y);
    float edgeLight=overhead*(.61+.8*sheenSeat)+.18*sheenSeat+.57*stitch;
    float pulseLight=houseReturn.x*(.36+.71*overhead)+min(1.,vSeatLight.z+reflectedHeat*.31);
    float surviving=1.-houseReturn.z;
    vec3 fringeLight=mix(vec3(.86,.48,.24),vec3(1.,.29,.074),houseReturn.x);
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*fringeLight*surviving*litSeat*
     (edgeLight*(.378+1.4*pulseLight)+pulseLight*.38);
    float present=1.-smoothstep(.45,1.02,vBenchLive.b);
    present*=.98-.49*coal;
    float woolLight=surviving*piped*present*(.22+1.16*pulseLight)*(.31+.69*topSeat);
    reflectedLight.indirectDiffuse+=woolLight*(vec3(.188,.005,.008)*lineSeat*recessed*napRelief*dye+vec3(.149,.061,.017)*stitch);
    reflectedLight.indirectSpecular+=vec3(.55,.284,.072)*glint*litSeat*surviving*(.28+overhead*1.33);
    reflectedLight.indirectSpecular+=fringeLight*surviving*kneel*sheenSeat*
     (.048+.045*(1.-padSeat)+.085*stitch)*(.28+pulseLight)*(.29+.71*litSeat);
   `);
 }
}
