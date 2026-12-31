import * as T from 'three';
import type { Quality, View } from '../contracts';
import { ease } from '../director/math';
import { scaffold, undercroft } from './bearings';
import { carpentry } from './carpenter';
import { Joinery, grainMap } from './joinery';

/** 1821 working set, composed for the chalk line and the view from the box.
 * Fit under theatre.root. No edits to the host, siblings, lights or camera. */
export function createWorksite(root:T.Group,q:Quality) {
  const high=q==='high';
  const site=new T.Group();
  site.name='worksite_1821';
  site.visible=false;
  const base=new Joinery(high?6144:4608);
  const tools=new Joinery(high?7360:3600);
  const contacts=new Joinery(high?2100:1450,true);
  undercroft(base,high);
  scaffold(base,contacts,high);
  carpentry(tools,contacts,high);
  const map=grainMap();
  const timber=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.92,side:T.DoubleSide});
  const beech=timber.clone();
  beech.roughness=.69;
  beech.transparent=true;
  beech.forceSinglePass=true;
  const ink=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const bearing=new T.Mesh(base.finish(),timber);
  const bench=new T.Mesh(tools.finish(),beech);
  const contact=new T.Mesh(contacts.finish(),ink);
  bearing.name='worksite_bearings';
  bench.name='worksite_joiner';
  contact.name='worksite_contact';
  contact.renderOrder=1;
  site.add(bearing,bench,contact);
  site.traverse(o=>{o.userData.evidence='invented';o.userData.basis='1821-carpentry'});
  root.add(site);
  let live=true;
  return {
    apply(v:Readonly<View>) {
      site.visible=live && v.era==='timber';
      if(!site.visible)return;
      // The room is dressed progressively. Keep every supporting member
      // until the timber stock and the tower themselves leave the scene.
      const working=1-ease(.37,.73,v.build);
      bench.visible=contact.visible=working>0;
      beech.opacity=ink.opacity=working;
    },
    dispose(){
      if(!live)return;
      live=false;
      site.visible=false;
      site.removeFromParent();
      bearing.geometry.dispose();
      bench.geometry.dispose();
      contact.geometry.dispose();
      timber.dispose();
      beech.dispose();
      ink.dispose();
      map.dispose();
      site.clear();
    }
  };
}
