import type {Game} from '../app/session';
import {icon} from '../ui/print';
import {END_MS,WINDOW_MS,COUNT} from './measurement';
import {SAMPLE_RATE} from '../audio/impulse';
import {afterFire,outcomes,ECHO_WINDOW_MS} from './source';
import type {ThirdEcho} from '../thirdEcho';

export function words(g:Game){

  const velvet='Velvet',timber='Timber',ruins='Ruins';
  const fire=afterFire(g);
  const a=fire?'Base design':g.pair.finish==='velvet'?velvet:timber;
  const b=fire?'Your design':g.acousticRoom==='relic'?ruins:g.pair.alternativeFinish==='velvet'?velvet:timber;
  const listener=fire?.listener??g.listener;
  const at=listener==='box'?'Box':'Rosette';
  return {a,b,at,timber,velvet,ruins,listener,fire};
}

export function phonautograph(g:Game):string{
  const {a,b,at,timber,velvet,ruins,listener,fire}=words(g);
  const tab=(cmd:string,label:string,pressed:boolean)=>
    `<button type="button" data-act="${cmd}" aria-pressed="${pressed}">${label}</button>`;
  const strip=(letter:string,title:string)=>`<div class="ph-lane">
    <canvas width="2400" height="256" role="img" aria-label="${letter} · ${title} · ${at}"></canvas>
    <i class="ph-stylus" aria-hidden="true"><i></i></i>
    <b class="ph-letter" aria-hidden="true">${letter}</b></div>`;
  const strike=(k:number,title:string)=>`<button type="button" data-act="strike:${k}">
    <span><strong>${k?'B':'A'}</strong> ${'Strike'}</span><small>${title}</small></button>`;
  const zoom=(letter:string)=>`<div class="ph-window"><b>${letter}</b>
    <canvas width="960" height="160" role="img" aria-label="${'Magnified trace'} ${letter}"></canvas>
    <span></span></div>`;
  const ruler=Array.from({length:5},(_,j)=>{
    const v=String(j*END_MS/4000);
    return `<span style="left:${j*25}%">${v}${j===4?' s':''}</span>`;
  }).join('');
  const records=outcomes(g);
  const response=(e:ThirdEcho)=>e.returnEnergy===0?'No echo':
    e.hall==='lost'?'Hall lost, faint roof echo':
    e.roof==='lost'?'Roof lost, walls echo':
    e.stage==='lost'?'Stage lost, hall echoes':
    'Hall and stage echo';
  const sound=g.prefs.audio;
  return `<div class="phonautograph" lang="${'en'}">
    <div class="ph-title">${fire?'<h2>'+'The third knock'+'</h2>':'<h2>'+'Phonautograph'+'</h2><span>1857</span>'}
      <button type="button" data-act="sound" aria-pressed="${sound}" aria-label="${sound?'Mute sound':'Enable sound'}">
      ${icon(sound?'sound':'mute')}<span>${sound?'Sound on':'Sound off'}</span></button>
    </div>
    <div class="ph-options">
      <div role="group" aria-label="${'Listener for both strips'}">
        <b>A + B</b>${tab('hear:box','Box',listener==='box')}${tab('hear:rose','Rosette',listener==='rose')}
      </div>
      ${fire?`<div class="ph-shared" role="group" aria-label="${'Lining for both designs'}">
        <b>A + B</b>${tab('lining:timber',timber,fire.lining==='timber')}${tab('lining:velvet',velvet,fire.lining==='velvet')}
      </div>`:`
      <div role="group" aria-label="${'Strip B conditions'}">
        <b>B</b>${tab('lining:timber',timber,b===timber)}${tab('lining:velvet',a===velvet?'Same velvet':velvet,b===velvet)}${tab('lining:relic',ruins,b===ruins)}
      </div>`}
    </div>
    ${records?`<p class="ph-condition">${'After the fire. The same knock in both designs. Simulated mono.'}</p>
    <div class="ph-replies">${records.map((e,i)=>'<div><b>'+(i?'B':'A')+'</b>'+response(e)+'</div>').join('')}</div>`:`
    <p class="ph-condition">${'Same strike, listener and scale. Open stage portal. Synthetic mono response.'}</p>`}
    <div class="ph-case">
      <div class="ph-keys">${strike(0,a)}${strike(1,b)}</div>
      <div class="ph-bed">
        <div class="ph-slide" tabindex="0" role="slider" aria-label="${'Shared lens, time in milliseconds'}" aria-valuemin="0" aria-valuemax="${END_MS}" aria-valuenow="${fire?ECHO_WINDOW_MS:600}">
          ${strip('A',a)}
          <div class="ph-ruler" aria-hidden="true">${ruler}</div>
          ${strip('B',b)}
          <i class="ph-field" aria-hidden="true"></i><i class="ph-hair" aria-hidden="true"></i>
        </div>
      </div>
    </div>
    <div class="ph-tools">
      <b class="ph-time"></b>
      <div><button type="button" data-jump="0">${'Onset'}</button><button type="button" data-jump="${fire?ECHO_WINDOW_MS:600}">${'Tail'}</button></div>
      <span class="ph-hint">${'Drag on either strip or use ← →.'}</span>
    </div>
    <div class="ph-readings">${zoom('A')}${zoom('B')}</div>
    <p class="ph-result" role="status"></p>
    <details><summary>${'Reading the trace'} · RMS × 1000 · ${WINDOW_MS} ${'ms'}</summary>
      ${fire?'<p>'+'The same staff knocks at the end of each trial. The model varies the reflections with damage to the hall, roof and stage. A stronger echo cannot tell you whether the company returned on time. Changing the lining here affects this sound experiment only.'+'</p>':''}
      <p>${'The lens shows root mean square amplitude in thousandths of a model unit.'}
      ${COUNT} ${'samples at'} ${SAMPLE_RATE} ${'Hz. Near either end the whole window shifts inward. Zero means exact silence.'}</p>
      <p>${'The stylus keeps the signed peak each millisecond. Both strips and the lens use the same asinh compression to reveal faint reflections. Readings use uncompressed samples.'}</p>
      <p>${'This instrument in the theatre is fictional. The rosette tests a listening hypothesis. The trace establishes neither acoustic quality nor a smoke path.'}</p>
    </details>
  </div>`;
}
