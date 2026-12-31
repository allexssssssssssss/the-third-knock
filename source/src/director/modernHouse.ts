import type {Group,PerspectiveCamera,Scene} from 'three';
import type {Quality} from '../contracts';
import {createHouseToday} from '../houseToday';
import {createEveningAudience} from '../eveningAudience';
import {createFirstEntrance} from '../firstEntrance';
import {createAfterHands} from '../afterHands';
import type {BoxTake} from './encore';

/** Nothing in this layer exists until a house has survived. The contemporary
 * devices and the second hand are exclusive to the voluntary performance. */
export class ModernHouse{
 private audience?:ReturnType<typeof createEveningAudience>;
 private room?:ReturnType<typeof createHouseToday>;
 private entrance?:ReturnType<typeof createFirstEntrance>;
 private hands?:ReturnType<typeof createAfterHands>;
 constructor(private theatre:Group,private scene:Scene,private q:Quality){}
 apply(camera:PerspectiveCamera,glimpse:boolean,t:number,visit?:BoxTake){
  if((glimpse||visit)&&!this.audience){
   this.audience=createEveningAudience(this.theatre,this.q);
   this.scene.add(this.audience.root)
  }
  if(visit&&!this.room){
   this.room=createHouseToday(this.theatre,this.q);
   this.hands=createAfterHands(this.q);
   this.entrance=createFirstEntrance(this.q);
   this.scene.add(this.hands.root,this.entrance.root)
  }
  this.room?.apply(!!visit,visit?.dimmer??0);
  this.hands?.apply(camera,visit?.time??0,visit?.shift??0,!!visit?.close);
  this.entrance?.apply(!!visit&&visit.time>=19.15,visit?.time??0);
  this.audience?.apply(visit?'house':glimpse?'glimpse':'off',t)
 }
 dispose(){
  this.room?.dispose();
  this.hands?.dispose();
  if(this.entrance){this.entrance.root.removeFromParent();this.entrance.dispose()}
  if(this.audience){this.audience.root.removeFromParent();this.audience.dispose()}
 }
}
