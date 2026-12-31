import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { SITE, NIGHT, type Run } from '../../src/contracts';
import { simulate } from '../../src/sim';
import { viewFor } from '../../src/app/experiment';
import { LAMP_FREEFALL_SEC as span } from '../../src/kinetics';
import { createTheatre } from '../../src/theatre';
import { createGlassChip } from '../../src/glasswork/chip';
import { Parterre } from '../../src/finish/parterre';
import { Cascade } from '../../src/director/cascade';
import { releaseTimes } from '../../src/director/fracture';
import { fallTime, historyView } from '../../src/director/score';
import { seeded } from '../../src/director/math';

const trial = simulate(NIGHT), spared = simulate({ ...NIGHT, store:'depot' });
const near = (a:number,b:number,tol=2e-6) => assert.ok(Math.abs(a-b) < tol, a+' vs '+b);

for (const q of ['low','high'] as const) {
  test(q+' / shards follow the real preview, strike the rake and rest on the fracture face', () => {
    const theatre = createTheatre(q), pit = new Parterre(theatre.root,q);
    const rig = new Cascade(theatre.root,q);
    const glass = rig.root.getObjectByName('cascade_loose_prisms') as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const sparks = rig.root.getObjectByName('cascade_sparks') as T.Points<T.BufferGeometry,T.ShaderMaterial>;
    const geo = glass.geometry, points = geo.getAttribute('position');
    const matrix = glass.instanceMatrix, color = glass.instanceColor!;
    const expected = createGlassChip(q);
    const count = q==='high'?211:107;
    const frame = new T.Matrix4(), p = new T.Vector3(), c = new T.Vector3();
    const deck = pit.root.getObjectByName('raked_boards') as T.InstancedMesh;
    deck.getMatrixAt(0,frame);
    // Take the plane from three points on the actual top of the planked box.
    const top = (x:number,z:number) => new T.Vector3(x,.5,z).applyMatrix4(frame);
    const plane = new T.Plane().setFromCoplanarPoints(top(0,0),top(0,.5),top(.5,0));
    const gap = (v:T.Vector3) => Math.min(v.y-SITE.floor, plane.distanceToPoint(v)/plane.normal.y);
    const story = (time:number,height=720) => {
      const v = historyView(time);
      if (time<4.8) v.fall.lamp *= .912;
      rig.apply(v,true,height);
    };
    const game = (r:Run,tick:number,height=720) => {
      const v = viewFor(r,tick);
      rig.apply(v,false,height,releaseTimes(v,r,r.at(tick)).lamp);
    };
    const fall = historyView(125.7);
    const at = (sinceImpact:number) => rig.apply(fall,false,720,sinceImpact);
    const snapshot = () => ({
      count:glass.count,visible:glass.visible,glow:glass.material.emissiveIntensity,
      matrices:matrix.array.slice(), colors:color.array.slice()
    });
    try {
      assert.equal(rig.root.children.filter(o=>o instanceof T.InstancedMesh).length,1);
      assert.equal(matrix.count,count);
      assert.equal(color.count,count);
      assert.equal(geo.getAttribute('color'),undefined);
      assert.deepEqual(points.array,expected.getAttribute('position').array);
      story(2.8);
      const frozen = snapshot();
      assert.equal(glass.count,count);
      const rand = seeded(1857);
      const physical = Math.sqrt(.912)*span;
      for (let i=0;i<count;i++) {
        const theta=rand()*6.28318,r=.26+1.42*rand(),release=1.25*rand()-.042;
        const out=.06+1.95*rand(),boost=.2+4.38*rand(),size=.012+.028*rand();
        rand(); // spin, seventh value
        const age=physical-release;
        glass.getMatrixAt(i,frame);
        c.setFromMatrixPosition(frame);
        near(c.x,Math.sin(theta)*(r+out*age));
        near(c.z,10.3+Math.cos(theta)*(r+out*age));
        near(c.y,9.45+.12+.69*r+boost*age-4.905*(Math.max(0,release)+age)**2);
        p.setFromMatrixScale(frame);
        near(p.x,size*.63);near(p.y,size*1.83);near(p.z,size*.56);
        for (let j=0;j<points.count;j++) {
          p.fromBufferAttribute(points,j).applyMatrix4(frame);
          assert.ok(gap(p)>.5);
          assert.ok(p.z<13.5 || Math.abs(p.x)>=.79);
        }
      }
      const light = sparks.geometry.getAttribute('position');
      for (let j=0;j<light.count;j++) {
        near(light.getX(j),rand()*2-1,1e-7);
        near(light.getY(j),rand(),1e-7);
        near(light.getZ(j),rand()*2-1,1e-7);
      }
      const version=matrix.version;
      story(2.01,930);
      assert.equal(sparks.material.uniforms.pixel.value,930);
      assert.equal(matrix.version,version);
      assert.deepEqual(snapshot(),frozen);
      story(3.84);
      const reversed = snapshot();
      story(fallTime(3.84));
      assert.deepEqual(snapshot(),reversed);
      story(0);
      assert.ok(!glass.visible);
      story(2.8);
      assert.deepEqual(snapshot(),frozen);

      // Seek directly to rest before visiting a single intermediate contact.
      at(1.13);
      const rest=snapshot(), settledVersion=matrix.version;
      at(1.47);
      assert.equal(matrix.version,settledVersion);
      assert.deepEqual(snapshot(),rest);
      assert.equal(rest.glow,0);
      for (let i=0;i<count;i++) {
        glass.getMatrixAt(i,frame);
        let contact=Infinity,face=Infinity;
        for (let j=0;j<points.count;j++) {
          p.fromBufferAttribute(points,j).applyMatrix4(frame);
          const d=gap(p);
          assert.ok(d>=-1e-6);
          contact=Math.min(contact,d);
          if(points.getZ(j)<-.54999)face=Math.min(face,d);
        }
        near(contact,0);
        near(face,0);
        near(color.getX(i),.7);
        near(color.getY(i),.67);
        near(color.getZ(i),.6);
      }
      let temporal = snapshot();
      for (let f=0;f<=120;f++) {
        at(f/120);
        assert.equal(glass.count,count);
        if(f===27)temporal=snapshot();
        for (let i=0;i<count;i++) {
          glass.getMatrixAt(i,frame);
          for (let j=0;j<points.count;j++) {
            p.fromBufferAttribute(points,j).applyMatrix4(frame);
            assert.ok(gap(p)>-1e-6);
          }
        }
      }
      at(27/120);assert.deepEqual(snapshot(),temporal);
      at(1.13);assert.deepEqual(snapshot(),rest);
      for (const t of [1.65,2.1,2.48]) {
        at(t);
        for (let i=0;i<count;i++) {
          glass.getMatrixAt(i,frame);
          let d=Infinity;
          for(let j=0;j<points.count;j++)d=Math.min(d,gap(p.fromBufferAttribute(points,j).applyMatrix4(frame)));
          near(d,0);
        }
      }
      story(127.41);
      assert.deepEqual(snapshot(),rest);
      story(128.42);const late=snapshot();
      story(124.09);story(128.42);
      assert.deepEqual(snapshot(),late);
      game(trial,1626);
      const after=snapshot(),matV=matrix.version,colorV=color.version;
      assert.ok(rig.root.visible&&glass.visible);
      game(spared,1626);assert.ok(!rig.root.visible);
      game(trial,1626,1080);
      assert.equal(matrix.version,matV);assert.equal(color.version,colorV);
      assert.equal(sparks.material.uniforms.pixel.value,1080);
      assert.deepEqual(snapshot(),after);
      game(trial,1800);assert.ok(!rig.root.visible);
      story(2.8);assert.deepEqual(snapshot(),frozen);
      game(trial,1626);assert.deepEqual(snapshot(),after);
      assert.equal(glass.geometry,geo);
      assert.equal(glass.instanceMatrix,matrix);
      assert.equal(glass.instanceColor,color);
    } finally { expected.dispose();rig.dispose();pit.dispose();theatre.dispose(); }
  });
}
