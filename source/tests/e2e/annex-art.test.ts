import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createAnnex,type Annex,type AnnexState,type Place} from '../../src/annex';
import {fanSilk,impressions} from '../../src/annex/impressions';

type Point=[number,number,number];
const objects:Record<Place,{name:string;eye:Point;aim:Point}[]>={
  foyer:[
    {name:'forgotten_fan',eye:[-12.52,1.61,-1.07],aim:[-13.095,.627,-2.194]},
    {name:'study_-7.8',eye:[-8.51,1.61,-.812],aim:[-7.79,1.969,-1.86]},
  ],
  dance:[{name:'rehearsal_plan',eye:[-3.102,1.598,-.56],aim:[-3.583,1.252,-1.509]}],
  vestibule:[{name:'wicket_ledger',eye:[2.30,1.61,.9],aim:[2.475,1.233,-.428]}],
};
const onFire:AnnexState={time:142,smoke:.8,soot:.71,heat:.89,glow:.76,day:0,collapse:.88,door:.6};
const clean:AnnexState={...onFire,time:56,smoke:0,soot:0,heat:0,glow:0,day:.1,collapse:0,door:.94};
function sightline(a:Annex,eye:Point,aim:Point){
  const parts:T.Mesh[]=[];
  a.root.traverseVisible(o=>{if(o instanceof T.Mesh)parts.push(o)});
  const start=new T.Vector3(...eye);
  const to=new T.Vector3(...aim).sub(start);
  return new T.Raycaster(start,to.normalize(),0,2.6).intersectObjects(parts,false)[0]?.object.name;
}

for(const q of ['high','low'] as const){
  for(const place of ['foyer','vestibule','dance'] as const){
    test(q+' / '+place+' / invented objects in clear sight and restored on rewind',()=>{
      const model=createAnnex(place,q);
      try{
        for(const {name,eye,aim} of objects[place]){
          const o=model.root.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
          assert.equal(o.userData.evidence,'invented');
          const map=o.material.map;
          if(!name.startsWith('study_')){
            assert.ok(map&&map.name.startsWith('invented_'));
            assert.equal(map.image.width,q==='high'?1024:512);
            assert.equal(map.image.height,map.image.width*.5);
            assert.equal(map.generateMipmaps,true);
          }
          if(place==='dance'){
            const image=model.root.getObjectByName('image_'+name) as T.Mesh;
            assert.equal(image.geometry,o.geometry);
            assert.equal(image.material,o.material);
          }
          for(const s of [clean,onFire,clean]){
            model.apply(s);
            assert.equal(o.visible,!name.startsWith('study_')||s.collapse<.74);
            assert.equal(o.material.map,map);
            if(s===clean)assert.equal(sightline(model,eye,aim),name);
          }
        }
      }finally{model.dispose()}
    });
  }
  test(q+' / printed gestures and painted silk are repeatable without a DOM',()=>{
    for(const make of [fanSilk,(hq:boolean)=>impressions(hq,true),(hq:boolean)=>impressions(hq,false)]){
      const a=make(q==='high'),b=make(q==='high');
      try{
        assert.notEqual(a.image.data,b.image.data);
        assert.ok(Buffer.from(a.image.data).equals(Buffer.from(b.image.data)));
        const pixels=a.image.data;
        let dark=0,pale=0;
        for(let i=0;i<pixels.length;i+=4){
          if(pixels[i]<110)dark++;
          if(pixels[i]>210)pale++;
        }
        assert.ok(dark>pixels.length*.0005&&pale>pixels.length*.06,'missing marks in '+a.name);
      }finally{a.dispose();b.dispose()}
    }
  });
}
