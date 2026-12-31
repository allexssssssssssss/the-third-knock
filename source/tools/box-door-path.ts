import assert from 'node:assert/strict';
import {boxEntries,BoxDoor,inBoxWalk} from '../src/app/boxDoor';

export type Pose={x:number;z:number;door:number};
export const routes=['direct','north','south','passage','lamp','hinge'] as const;
export type Route=typeof routes[number];
export const cadences=[6,12,20,30,60,120,0] as const;
const jitter=[1/60,1/120,.17,.033,.28,1/30,1/24];

/** Independent driver for the published Walk substep contract. The door
 * advances before travel, then the camera can slide along either axis. */
export function traceDoor(route:Route,hz:number,speed:number,visit?:(p:Pose)=>void){
  const door=new BoxDoor();
  const id=route==='passage'||route==='lamp'?route:'threshold';
  const entry=boxEntries.find(e=>e.id===id)!;
  let x=entry.x,z=entry.z;
  if(route==='north'||route==='south'){x=11.4;z=route==='north'?3.65:6.85;}
  if(route==='hinge'){x=9.79;z=7.55;}
  door.reset(id);
  let vx=0,vz=0,t=0,frame=0,samples=0,blocked=0,firstOpen=0,maxStep=0;
  let minX=x;
  const check=()=>{
    assert.ok(door.allows(x,z)&&inBoxWalk(x,z,1),'camera invalid at '+[x,z,door.value]);
    if(x<=9.35)assert.ok(door.open);
    samples++;visit?.({x,z,door:door.value});
  };
  check();
  const step=(right:number,depth:number)=>{
    const dt=hz>0?1/hz:jitter[frame%jitter.length];frame++;t+=dt;
    const old=door.value;
    const changed=door.advance(dt,x,z);
    assert.equal(changed,old!==door.value);
    if(!firstOpen&&door.open)firstOpen=t;
    check();
    const h=Math.min(dt,.17),k=1-Math.exp(-18*h);
    const scale=speed/Math.max(1,Math.hypot(right,depth));
    const tx=right*scale,tz=depth*scale;
    const dx=tx*h+(vx-tx)*k/18,dz=tz*h+(vz-tz)*k/18;
    vx+=(tx-vx)*k;vz+=(tz-vz)*k;
    const n=Math.ceil(Math.hypot(dx,dz)/.042);
    for(let i=0;i<n;i++){
      const a=x+dx/n,b=z+dz/n,prevX=x,prevZ=z;
      if(door.allows(a,b)){x=a;z=b;}
      else if(door.allows(a,z))x=a;
      else if(door.allows(x,b))z=b;
      if(x===prevX&&z===prevZ)blocked++;
      const stride=Math.hypot(x-prevX,z-prevZ);
      maxStep=Math.max(maxStep,stride);minX=Math.min(minX,x);
      // The actual game tests endpoints. Probe the segment in between
      // them as well when a geometry auditor is attached.
      if(visit&&stride>.004)for(const f of [.25,.5,.75])
        visit({x:prevX+(x-prevX)*f,z:prevZ+(z-prevZ)*f,door:door.value});
      check();
    }
    check();
  };
  // Approach the axis, turn into the opening, stop at the marked rail.
  // End steering is speed-limited to avoid overshooting on a long frame.
  while(t<16&&x>7.545){
    const dz=5.25-z;
    const steering=Math.max(-1,Math.min(1,dz/(speed*.225)));
    const along=route==='passage'||route==='lamp'||route==='hinge';
    const dx=route==='hinge'&&z>6.88?1:along&&Math.abs(dz)>.24?0:-1;
    step(dx,steering);
  }
  assert.ok(x<=7.545&&Math.abs(z-5.25)<.15,'stalled '+[route,hz,speed,x,z,door.value]);
  const railTime=t;
  while(t<railTime+.25)step(0,0);
  assert.ok(door.open);
  // Withdraw back through the doorway. Pass the same sconce to return
  // to the corridor even if a long frame ended just inside the wall.
  while(x<10.74&&t<22)step(1,0);
  while(z<8.05&&t<26)step(0,1);
  const release=t;
  while(t<release+1.7)step(0,0);
  assert.ok(door.value===0&&z>=8.05&&x>=10.74,'return stalled '+[route,hz,speed,x,z,door.value]);
  return {route,hz,speed,samples,blocked,minX,maxStep,firstOpen,railTime};
}
