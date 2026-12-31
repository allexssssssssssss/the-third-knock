// Suggested Vite entry beside prepare.ts. The director owns lifecycle and recovery.
import { libraryTransfers, prepareLibrary } from './prepare';
import type { Quality } from '../contracts';

globalThis.onmessage = ({ data: q }: MessageEvent<Quality>) => {
  if (q !== 'low' && q !== 'high') throw new RangeError('Unexpected library quality');
  const data = prepareLibrary(q);
  globalThis.postMessage(data, { transfer: libraryTransfers(data) });
};
