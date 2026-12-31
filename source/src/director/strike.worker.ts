import type {Quality} from '../contracts';
import {buildAllTracks} from '../strike/physics';
import {strikeTransfers,type StrikeData} from './strikeData';

globalThis.onmessage=({data:quality}:MessageEvent<Quality>)=>{
 if(quality!=='low'&&quality!=='high')throw new RangeError('Unexpected strike quality');
 const data:StrikeData={quality,tracks:buildAllTracks(quality)};
 globalThis.postMessage(data,{transfer:strikeTransfers(data)})
};
