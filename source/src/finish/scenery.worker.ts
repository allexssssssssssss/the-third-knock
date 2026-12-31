import {paintArch,paintDrop} from './sceneryPaint';

globalThis.onmessage=({data}:MessageEvent<number>)=>{
 if(data!==256&&data!==512)throw new RangeError('Unexpected canvas size');
 const arch=paintArch(data),drop=paintDrop(data);
 globalThis.postMessage({arch,drop},{transfer:[arch.buffer,drop.buffer]})
}
