import assert from 'node:assert/strict';
import test from 'node:test';
import {EMPTY_VIEW,SITE} from '../../src/contracts';
import {buildProscenium,updateDeviceSheetGeometry} from '../../src/theatre/proscenium';
import {createMaterialBank,updateMaterials,disposeMaterials} from '../../src/theatre/materials';

for(const q of ['high','low'] as const)test('The cloth travels with its hem and the guides stay metal · '+q,()=>{
 const bank=createMaterialBank(q),set=buildProscenium(bank,q);
 const guide=bank.ironDevice.metalness;
 const f=bank.deviceSheetMat;
 for(const closure of [1,.75,.034,.6,.98,.2,1]){
  const breach=closure===.75?.26:0;
  updateDeviceSheetGeometry(set.sheetBuffers,closure,breach,breach?1:0,SITE.portalWidth,SITE.portalHeight);
  const geom=set.deviceSheet.geometry,p=geom.getAttribute('position'),uv=geom.getAttribute('uv');
  for(let i=0;i<p.count;i++){
   const height=p.getY(i)-(1-closure)*SITE.portalHeight;
   assert.ok(Math.abs(uv.getY(i)*SITE.portalHeight-height)<.00001)
  }
  updateMaterials(bank,{...EMPTY_VIEW,device:{fit:.6,closure,jammed:!!breach,breach,char:breach?1:0}});
  assert.equal(f.metalness,0);assert.ok(f.roughness>=.96&&f.roughness<=1);
  assert.equal(bank.ironDevice.metalness,guide)
 }
 updateMaterials(bank,{...EMPTY_VIEW,device:null});assert.equal(f.metalness,0);
 for(const g of set.geometries)g.dispose();disposeMaterials(bank)
});
