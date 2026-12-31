import type {Fabric} from '../contracts';
import {exposure,samples} from '../app/clothTest';
import {clothSample} from '../swatches';
import {l,btn} from './print';
import {cloth} from './pair';

const fabrics=['ordinary','treated'] as const;
const cards=new WeakMap<Document,Partial<Record<Fabric,HTMLCanvasElement>>>();
const result=(fabric:Fabric)=>{
 const fraction=samples[fabric].breachFrac;
 return fraction>0?l('Прогар','Hole')+' · '+Math.round(100*fraction)+'%':l('Без прогара','No hole')
};
/** The paper retains the two real buttons, prices and keyboard stops.
 * The illustrated labels target those same controls. */
export function sampleChoice(fabric:Fabric,price:string,selected:boolean){
 const name=cloth(fabric);
 return btn('fabric:'+fabric,'<strong>'+name+'</strong><small>'+price+'</small>','tab'+(selected?' selected':''),
  'id="cloth-'+fabric+'" aria-pressed="'+selected+'" aria-label="'+name+', '+price+'" aria-describedby="sample-heat sample-'+fabric+'"')
}
export function heatTest(current:Fabric){
 const heat=exposure.seconds+l(' с при одинаковом нагреве',' s at the same heat');
 return '<figure class="cloth-test"><figcaption id="sample-heat"><small>'+l('Проба ткани · модель','Cloth test · model')+
  '</small><strong>'+heat+'</strong></figcaption><div class="cloth-pair">'+fabrics.map(key=>
  '<label for="cloth-'+key+'" class="cloth-label'+(current===key?' chosen':'')+'">'+
  '<span class="cutting" data-swatch="'+key+'" aria-hidden="true"></span>'+
  '<b>'+cloth(key)+'</b><span id="sample-'+key+'">'+result(key)+'</span></label>').join('')+'</div></figure>'
}
export function hangSamples(ui:HTMLElement){
 const page=ui.ownerDocument;
 let cache=cards.get(page);
 if(!cache)cards.set(page,cache={});
 for(const key of fabrics){
  const mount=ui.querySelector<HTMLElement>('[data-swatch="'+key+'"]');
  if(!mount)continue;
  let sample=cache[key];
  if(!sample){
   sample=page.createElement('canvas');
   sample.width=240;sample.height=300;
   clothSample(sample,samples[key]);
   cache[key]=sample
  }
  mount.appendChild(sample)
 }
}
