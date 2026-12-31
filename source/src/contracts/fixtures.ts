import {BASELINE, EMPTY_VIEW, type Inputs, type View} from './index';
export const scenarios:Record<string,Inputs> = {
  original:{...BASELINE}, extra:{...BASELINE,work:'hire'}, delayed:{...BASELINE,work:'delay'},
  complete:{...BASELINE,initialFit:1}, redundant:{...BASELINE,initialFit:1,work:'hire'},
  intermediate:{...BASELINE,initialFit:0.5,work:'hire'}
};
export const frames:Record<string,View> = {
  original:{...EMPTY_VIEW}, close:{...EMPTY_VIEW,era:'night',device:{fit:0.5,closure:0.5,jammed:true}},
  flash:{...EMPTY_VIEW,era:'night',fall:{...EMPTY_VIEW.fall,lamp:1}},
  relic:{...EMPTY_VIEW,era:'ruin',soot:{stage:1,hall:1,roof:1},fall:{lamp:1,stage:1,hall:1,roof:1}}
};
