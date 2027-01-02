import {bindScan,reliefGLSL} from './scans';
import type * as T from 'three';

// One continuous quarter-sawn board, 590 mm repeat along the rail.
// The chisel insert works in metres around the same mark as the three
// strikes. Sampling that chart rather than each mesh UV joins the bevels.
export const railGrain=`
 ${reliefGLSL}
 uniform sampler2D rawWood, rubbedWood, firedWood;
 vec2 endGrain(vec3 q) {
  return vec2(q.z+.0036*sin(16.*q.x+4.*q.z),q.x+.57*q.y)/.59+vec2(.283,.697);
 }
 void timberRead(vec3 q,float raw,float damage,out vec3 colour,out float height,out float bark){
  vec2 uv=endGrain(q);
  vec3 dry=texture2D(rawWood,uv).rgb;
  vec3 oil=texture2D(rubbedWood,uv).rgb;
  vec3 scald=texture2D(firedWood,uv*vec2(2.49,2.16)).rgb;
  vec3 edge=texture2D(firedWood,vec2(1.082,.79)*uv+vec2(-.64,.034)).rgb;
  float cut=fibreY(scald);
  float exposed=.55*sin(5.71*q.z+1.04)+.42*sin(13.4*q.z-5.*q.x+1.9)
               +.31*cos(29.*q.z+15.*q.x+1.62)+.26*sin(43.*q.z+31.*q.x);
  float fringe=smoothstep(.032,.074,abs(q.x)+.46*abs(q.y));
  float heat=damage*(.546+.18*fringe+.141*exposed+.037*sin(47.*q.z+37.*q.x));
  float depletion=heat+.63*min(.21,fibreY(edge))+.54*cut;
  bark=smoothstep(.531,.691,depletion);
  vec3 clean=mix(oil,dry,raw);
  vec3 ash=vec3(.0029,.0036,.0043)+scald*vec3(.91,.92,.95);
  colour=mix(clean,ash,bark);
  height=mix(fibreY(clean)*.57,(.041+.48*sqrt(max(0.,cut)))+.091*fibreY(edge),bark)
         -.106*bark;
 }
`;
export function boards(m:T.Material){
 return {rawWood:bindScan(m,'oak'),rubbedWood:bindScan(m,'walnut'),firedWood:bindScan(m,'scald')}
}
