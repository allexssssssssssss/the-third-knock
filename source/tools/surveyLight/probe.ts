import {Color,Mesh,PointLight,Vector3,type MeshStandardMaterial} from 'three';
import {Walk} from '../../src/app/walk';
import {chisel} from '../../src/finish/chisel';
import {createStaircase} from '../../src/staircase';
import {applyBoxSurveyLight,createStairSurveyLight} from '../../src/surveyLight';
import {type Quality} from '../../src/contracts';

// Same point at the end of Stage.apply, with loss=1, day=.96 and no flame.
// This is a measurement of one light, not a reconstruction of final RGB.
export function formerLight(){
  const color=new Color(0xffddaa).lerp(new Color(0xd7edff),.96);
  const lamp=new PointLight(color,10.6-8.2+.96*3,8.7,1.82);
  lamp.position.set(5.81,5.47,5.33);
  return lamp;
}

export function railSamples(q:Quality){
  const before=formerLight(),after=formerLight();
  applyBoxSurveyLight(after,{view:{era:'ruin'},plate:true,boxDoor:1});
  const other=after.clone();
  other.position.z=2*5.30-after.position.z;
  const {plank,groove}=chisel(3.60,6.90,q);
  const eye=new Vector3(...new Walk('box',false).shot.pos);
  try{
    // One score per triangle, weighted by apparent solid angle and original
    // red-channel vertex grain. No occlusion, other sources, patina or bloom.
    const {position,normal,color}=groove.attributes;
    function direct(lamp:PointLight){
      let visible=0,light=0;
      for(let i=0;i<position.count;i+=3){
        const a=new Vector3().fromBufferAttribute(position,i);
        const b=new Vector3().fromBufferAttribute(position,i+1);
        const c=new Vector3().fromBufferAttribute(position,i+2);
        const n=new Vector3().fromBufferAttribute(normal,i);
        const mid=a.clone().add(b).add(c).divideScalar(3);
        const v=eye.clone().sub(mid);
        const area=.5*b.sub(a).cross(c.sub(a)).length();
        const solid=area/v.lengthSq()*Math.max(0,n.dot(v.normalize()));
        const from=lamp.position.clone().sub(mid);
        const d=from.length();
        const attenuation=(Math.max(0,1-(d/lamp.distance)**4))**2/d**lamp.decay;
        const grain=(color.getX(i)+color.getX(i+1)+color.getX(i+2))/3;
        light+=solid*grain*lamp.color.r*lamp.intensity*attenuation*Math.max(0,n.dot(from.normalize()));
        visible+=solid;
      }
      return light/visible;
    }
    return {triangles:position.count/3,before:direct(before),opposite:direct(other),after:direct(after)};
  }finally{plank.dispose();groove.dispose()}
}

export function stairSamples(q:Quality){
  const m=createStaircase(q);
  const lamp=m.root.getObjectByName('opaline') as Mesh;
  const glass=lamp.material as MeshStandardMaterial;
  const bridge=createStairSurveyLight(m.root);
  function state(){
    const rgb=lamp.geometry.getAttribute('color');
    const points=m.root.children.filter(o=>o instanceof PointLight);
    const window=points.find(p=>p.color.b>p.color.r)!;
    return {
      pointCount:points.length,reach:window.distance,emission:glass.emissiveIntensity,
      diffuse:[glass.color.r*rgb.getX(0),glass.color.g*rgb.getY(0),glass.color.b*rgb.getZ(0)]
    };
  }
  try{
    const before=state();
    bridge.apply(true);
    const after=state();
    bridge.apply(false);
    return {before,after,restored:state()};
  }finally{bridge.dispose();m.dispose()}
}
