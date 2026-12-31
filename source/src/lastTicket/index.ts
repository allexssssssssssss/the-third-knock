import {Group,Mesh,type Object3D} from 'three';
import type {Quality} from '../contracts';
import {ease} from '../director/math';
import {contact} from './contact';
import {glassFinish,frameFinish} from './enamel';
import {shell} from './handset';

function make(phone:Group,q:Quality){
  function surface(name:string){
    const object=phone.getObjectByName(name);
    if(!(object instanceof Mesh))throw Error('Missing handset '+name);
    return object;
  }
  const body=surface('phone_body'),screen=surface('phone_screen');
  const grip=contact(phone),glass=glassFinish(grip.pads),frame=frameFinish();
  const cover=shell(q,true),base=shell(q,false);
  const oldBody=body.geometry,oldFrame=body.material,oldFace=screen.geometry,oldGlass=screen.material;
  let active=false;
  function hide(){
    if(!active)return;
    grip.restore();
    body.geometry=oldBody;body.material=oldFrame;
    screen.geometry=oldFace;screen.material=oldGlass;
    active=false;
  }
  return {
    hide,
    show(t:number){
      if(!active){
        body.geometry=base;body.material=frame;screen.geometry=cover;screen.material=glass;
        active=true;
      }
      grip.apply(t);
      glass.uniforms.power.value=1-ease(.396,.642,t);
      // A 37 ms trailing reflection from the known tilt in Cast.apply.
      glass.uniforms.afterglow.value=1.48*(ease(.58,1.89,t)-ease(.58,1.89,t-.037));
    },
    dispose(){hide();glass.dispose();frame.dispose();cover.dispose();base.dispose()}
  };
}

function shown(object:Object3D){
  for(let o:Object3D|null=object;o;o=o.parent)if(!o.visible)return false;
  return true;
}

/** After Cast, GripContact and Heirloom, before Patina. Cast owns visibility. */
export function createLastTicket(castGroup:Group,q:Quality){
  const hand=castGroup.getObjectByName('performer_root_right');
  const phone=hand?.getObjectByName('prop_phone');
  if(!(phone instanceof Group))throw Error('Missing right-hand prop_phone');
  let device:ReturnType<typeof make>|undefined,disposed=false;
  return {
    apply(time:number,present:boolean){
      if(disposed)return;
      if(present&&time>=0&&time<1.93&&shown(phone)){
        (device??=make(phone,q)).show(time);
      }else device?.hide();
    },
    dispose(){if(!disposed){disposed=true;device?.dispose();device=undefined}}
  };
}
