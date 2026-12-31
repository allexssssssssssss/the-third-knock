import {Frame,type Point} from './joinery';
import {stageRake} from './stock';

const cos=Math.cos(stageRake), sin=Math.sin(stageRake);

/** For sawn stock on its side, preserve all lengths and right angles.
 * The upright trestles continue to use Frame's level-foot cut instead. */
class RakedFrame extends Frame {
  override at(x:number,y:number,z:number):Point {
    return [x,cos*y-sin*z,sin*y+cos*z];
  }
}
export const inclinedDeck=new RakedFrame();
