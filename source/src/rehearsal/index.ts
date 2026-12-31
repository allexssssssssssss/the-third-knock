import * as T from 'three';
import {Kit,shade,ease,sin,mix,pi} from './kit';
import {tailor,lower} from './wardrobe';
import {arm} from './sleeve';
import {folio} from './gesture';
import {portrait} from './portrait';
import {focusPair} from './eyes';

function blink(t:number,at:number){
  return ease(t,at,at+.072)-ease(t,at+.087,at+.197);
}
function player(high:boolean,her:boolean,x:number,z:number,yaw:number){
  const k=new Kit(high?'high':'low'),id=her?'signal':'reader',root=k.root;
  root.name=id;
  const chest=tailor(k,her,id),head=portrait(k,her,id);
  const skirt=lower(k,her,id);
  const right=arm(k,id+'.R',-1,her),left=arm(k,id+'.L',1,her);
  const book=her?null:folio(k);
  const shadow=k.batch(id+'.ground','shade');
  for(const s of [-1,1]){
    const x=s*(her?.108:.139),z=s*(her?.098:-.093);
    shade(shadow,x,.0018,z+.04,.106,.226,.86);
    shade(shadow,x,.0016,z+.04,.168,.276,.58);
  }
  shade(shadow,0,.001,0,her?.47:.38,her?.49:.42,.56);
  shadow.mount(root);
  root.position.set(x,-z/24,z);
  root.rotation.set(Math.atan(1/24),yaw,0,'XYZ');
  root.userData.basis='Two fictional adults on a raked stage, October 1873';
  const dispose=k.finish();
  return {root,chest,head,skirt,right,left,book,dispose};
}
export function createRehearsal(quality:'low'|'high'){
  const hi=quality==='high',root=new T.Group();
  root.name='last_rehearsal';
  Object.assign(root.userData,{evidence:'invented',basis:'An imagined silent exchange during rehearsal, 1873'});
  const a=player(hi,true,1.55,-4.82,1.58),b=player(hi,false,2.97,-5.4,-.817);
  root.add(a.root,b.root);
  const {mesh:book,follow}=b.book!;
  const edgeR=book.getObjectByName('edge-1')!,edgeL=book.getObjectByName('edge1')!;
  const sight=new T.Vector3(),other=sight.clone(),inv=new T.Quaternion();
  function liftHead(who:typeof a){
    who.head.position.set(0,.635,.038).applyQuaternion(who.chest.quaternion).add(who.chest.position);
  }
  function look(who:typeof a,partner:typeof a){
    inv.copy(who.root.quaternion).invert();
    other.copy(partner.head.position).applyQuaternion(partner.root.quaternion).add(partner.root.position);
    return sight.subVectors(other,who.root.position).applyQuaternion(inv).sub(who.head.position);
  }
  const eyes=focusPair(a.head,b.head,a.root,b.root,book);
  const lowerTurn=new T.Euler(),offset=new T.Quaternion();
  let dead=false;
  function apply(seconds:number){
    if(dead)return;
    const t=Math.min(4.01,Math.max(0,Number.isNaN(seconds)?0:seconds));
    const raise=ease(t,.39,1.41),release=ease(t,2.29,3.78);
    const signal=raise-.81*release,catchEye=ease(t,1.81,2.16);
    const response=ease(t,2.34,2.92);
    const down=ease(t,2.27,3.35),turn=ease(t,2.68,3.99);
    const inhale=sin(1.64*t-.36),settle=sin(t*2.34+.5);
    const rock=ease(t,.18,1.53)-.6*ease(t,2.37,3.71);
    a.chest.position.set(-.017+.023*rock,.902+.007*inhale+.007*rock,.005+.034*rock);
    a.chest.rotation.set(.028+.072*rock,.235+.097*rock-.115*release,.047-.085*signal,'YXZ');
    b.chest.position.set(.021-.039*turn,.963+.006*settle+.009*response,.021-.014*response);
    b.chest.rotation.set(.094-.08*response+.022*down,-.196-.185*response+.712*turn,
      -.042+.065*turn+.012*settle,'YXZ');
    liftHead(a);liftHead(b);
    look(a,b);
    // Cheat the held signal a little towards the stalls. Both eyes still
    // target the reader independently as he looks up from the score.
    const audienceTurn=(Math.PI/18)*(ease(t,.93,1.43)-ease(t,2.52,3.37));
    a.head.rotation.set(-Math.atan2(sight.y,Math.hypot(sight.x,sight.z))+.046*sin(4.5*t)*signal,
      Math.atan2(sight.x,sight.z)+audienceTurn-.107*(1-raise)-.25*turn,-.039-.068*rock+.071*release,'YXZ');

    const localY=.428-.199*down+.009*settle-.022*(response-down);
    book.position.set(-.032+.036*turn,localY,.417+.018*down).applyQuaternion(b.chest.quaternion).add(b.chest.position);
    book.rotation.set(.412-.066*down+.04*settle,b.chest.rotation.y-.14-.015*turn,
      .067-.195*down,'YXZ');
    // As the folio descends, tip its upper edge away and share the
    // rotation between the wrists instead of twisting the far one.
    book.quaternion.multiply(offset.setFromEuler(lowerTurn.set(.22*down,.14*down,.05*down)));
    follow(t);
    b.right.mesh.position.copy(edgeR.position).applyQuaternion(book.quaternion).add(book.position);
    b.left.mesh.position.copy(edgeL.position).applyQuaternion(book.quaternion).add(book.position);
    b.right.mesh.quaternion.copy(book.quaternion);b.left.mesh.quaternion.copy(book.quaternion);
    b.right.pose(b.chest,.38+.24*down);b.left.pose(b.chest,.19+.42*down);
    look(b,a);
    other.subVectors(book.position,b.head.position);
    const pitch=mix(Math.atan2(-other.y,Math.hypot(other.x,other.z))-.155,
      -Math.atan2(sight.y,Math.hypot(sight.x,sight.z)),catchEye);
    b.head.rotation.set(pitch-.081*turn+.043*sin(pi*down),
      mix(mix(Math.atan2(other.x,other.z),Math.atan2(sight.x,sight.z),catchEye),.679,turn),
      .069-.12*catchEye+.062*turn,'YXZ');
    eyes(t,blink(t,.16)+blink(t,2.63),blink(t,.54)+blink(t,3.48));
    // Leading wrist rises before the fingers finish opening.
    const lift=ease(t,.29,1.49)-.84*ease(t,2.35,3.85);
    const open=ease(t,.63,1.52)-.73*ease(t,2.11,3.68);
    a.left.mesh.position.set(.214+.091*sin(pi*lift),.117+.448*lift,
      .167+.287*lift+.064*sin(pi*lift)).applyQuaternion(a.chest.quaternion).add(a.chest.position);
    a.left.mesh.rotation.set(2.12-2.23*open,a.chest.rotation.y-.36+1.24*open,.19+.085*rock,'YXZ');
    a.right.mesh.position.set(-.217+.017*rock,-.031+.019*rock,.156+.04*signal)
      .applyQuaternion(a.chest.quaternion).add(a.chest.position);
    a.right.mesh.rotation.set(2.84-.23*rock,.34,-.29+.09*signal,'YXZ');
    a.left.pose(a.chest,signal);a.right.pose(a.chest,.1+.16*rock);
    root.updateMatrixWorld(true);
  }
  function dispose(){
    if(dead)return;
    dead=true;root.removeFromParent();a.dispose();b.dispose();root.clear();
  }
  apply(0);
  return {root,apply,dispose};
}

export {rehearsalInsert} from './insert';
