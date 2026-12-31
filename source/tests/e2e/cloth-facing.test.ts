import assert from 'node:assert/strict';
import test from 'node:test';
import {SITE} from '../../src/contracts';
import {buildProscenium,updateDeviceSheetGeometry} from '../../src/theatre/proscenium';
import {createMaterialBank,disposeMaterials} from '../../src/theatre/materials';

for(const q of ['high','low'] as const)test('Both sides of the fire curtain and its ember lip receive light on the visible face · '+q,()=>{
 const bank=createMaterialBank(q),set=buildProscenium(bank,q);
 const b=set.sheetBuffers,width=SITE.portalWidth+.08,height=SITE.portalHeight;
 for(const closure of [1,.75,.034,.59,.98,.12,.9,.4,1])for(const breach of [0,.001,.21,.65,.99,1,0]){
  const area=updateDeviceSheetGeometry(b,closure,breach,.65,width,height);
  for(const geo of [b.sheetGeo,b.rimGeo]){
   const p=geo.getAttribute('position'),n=geo.getAttribute('normal');
   let signedArea=0;
   for(let i=0;i<p.count;i+=3){
    const abx=p.getX(i+1)-p.getX(i),aby=p.getY(i+1)-p.getY(i);
    const acx=p.getX(i+2)-p.getX(i),acy=p.getY(i+2)-p.getY(i);
    const z=abx*acy-acx*aby;
    // The dynamic circle contains collapsed sectors on a clipped edge.
    for(let k=i;k<i+3;k++)assert.ok(z*n.getZ(k)>=-1e-7,'inside-out triangle '+i/3+' '+q+' '+z+' '+closure+' '+breach);
    signedArea+=z*.5
   }
   if(geo===b.sheetGeo){
    assert.ok(Math.abs(signedArea-(area.coveredArea-area.openArea))<.00012,[closure,breach,signedArea,area.coveredArea-area.openArea].join('/'))
   }
  }
 }
 for(const g of set.geometries)g.dispose();disposeMaterials(bank)
});
