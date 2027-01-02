import {Group,Mesh,type BufferGeometry,type MeshStandardMaterial,type Texture} from 'three';
import type {Flow} from '../director/transport';
import {drapeFire} from './fire';
import type {Frame,Quality,View} from '../contracts';
import {clamp,ease,makeCloth} from './cloth';
import {drive} from './drive';
import {ornaments} from './passament';

export type Drape='grand';

export function createDrape(quality:Quality,path:'direct'|'cached'='direct',theatre?:Group){
  const high=quality==='high',root=new Group();
  root.name='grand_curtain';
  const fabric=makeCloth(high,path==='cached'),gear=drive(high),trim=ornaments(high);
  root.add(fabric.cloth,fabric.fringe,gear.root,trim.root);
  const geometries=new Set<BufferGeometry>(),materials=new Set<MeshStandardMaterial>(),textures=new Set<Texture>();
  root.traverse(o=>{
    o.userData.evidence='invented';
    if(o instanceof Mesh){
      geometries.add(o.geometry);materials.add(o.material);
      if(o.material.map&&!o.name.startsWith('grand_tassel_'))textures.add(o.material.map);
    }
  });

  const fire=drapeFire(root,theatre);
  let disposed=false,lastOpen=-1,lastTime=-1,lastBurn=-1,lastSoot=-1,lastLoss=-1;
  function apply(v:Readonly<View>,_drape:Drape,open:number,live?:Flow,frame?:Frame){
    if(disposed)return;
    const intact=v.era==='repaired';
    const fall=intact?0:clamp(v.fall.stage);
    const smoke=intact?0:clamp(v.soot.stage);
    const lift=Number.isNaN(open)?0:clamp(open);
    const reading=fire.update(v,live,frame);
    // Direct exhibition fixtures without a thermal reading keep their
    // original silhouette. A recorded burn is driven by that side only.
    const measured=reading>=0,loss=Math.max(0,reading);
    const burn=measured?0:clamp(.29*ease((smoke-.48)/.52)+ease((fall-.018)/.82));
    const soot=measured?clamp(.37*smoke+.57*ease(loss/10)):clamp(smoke*.839+fall*1.26);
    const moving=soot>0||(lift>0&&lift<1);
    // At full burn every column has collapsed to v=1, so every flutter
    // term is multiplied by zero. At a lift endpoint the tassel lag also
    // vanishes. Keep soot and lift as independent keys when time drops out.
    const spent=path==='cached'&&burn===1&&(lift===0||lift===1);
    const time=moving&&!spent&&Number.isFinite(v.time)?v.time:0;
    root.visible=v.era!=='timber'&&v.era!=='dismantled'&&v.era!=='ruin'&&v.build>=.85&&fall<.84;
    // Leave the last valid pose in place while this group is hidden. It
    // can only be reused on return if all four absolute inputs still match.
    if(!root.visible&&path==='cached')return;
    // Keep a single pose, independent of the previous pass and of v.device.
    if(lastOpen===lift&&lastTime===time&&lastBurn===burn&&lastSoot===soot&&lastLoss===loss)return;
    fabric.set(lift,time,burn,soot,loss);
    trim.set(lift,time,measured?.35*ease(loss/8.6):burn);
    gear.set(lift,measured?loss/18:burn,fabric.hem);
    for(const material of materials){
      if(material===fabric.cloth.material||material===fabric.fringe.material)continue;
      const residue=1-.97*soot;
      material.color.setRGB(residue,residue*(1-.37*soot),residue*(1-.52*soot));
    }
    root.updateMatrixWorld(true);
    lastOpen=lift;lastTime=time;lastBurn=burn;lastSoot=soot;lastLoss=loss;
  }
  function dispose(){
    if(disposed)return;
    disposed=true;root.visible=false;
    fire.dispose();
    geometries.forEach(g=>g.dispose());
    materials.forEach(m=>m.dispose());
    textures.forEach(t=>t.dispose());
    root.clear();
  }
  root.visible=false;
  return {root,apply,resetFire:fire.reset,dispose};
}
