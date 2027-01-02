import {readdir,stat,readFile,writeFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
import {releaseAudio} from './recordings.mjs';
import {notices} from './portable.mjs';
import {createTheatre} from '../src/theatre/index.ts';
import {Yard} from '../src/finish/yard.ts';
import {auditCredits,catalogue} from '../src/director/provenance.ts';
import {Cast} from '../src/director/actors.ts';
import {Air} from '../src/director/air.ts';

const contest=process.argv[2]==='contest';
const root=resolve(contest?'dist-contest':'dist'),limit=25_000_000;
const read=async f=>readFile(resolve(root,f),'utf8');
const html=await read('index.html');
if(contest){
 for(const k of ['vision','en','contest'])assert.equal(html.split('name="ttk-'+k+'"').length,2);
 assert.ok(!html.includes('id="local-story"'));
 assert.ok(html.includes('<title>The Third Knock</title>')&&html.includes('<h1 lang="en">The Third Knock</h1>'));
 assert.doesNotMatch(html,/[\u0400-\u052f]/);
}
const all=await readdir(root,{recursive:true,withFileTypes:true});
assert.equal((html.match(/<script\b/g)||[]).length,1,'one application only');
assert.doesNotMatch(html,/\b(?:src|href)=["'](?:https?:|\/)/i);
const scripts=all.filter(f=>extname(f.name)==='.js'),css=all.filter(f=>extname(f.name)==='.css');
assert.ok(scripts.length===1&&css.length===1);
assert.ok(html.includes('./assets/'+scripts[0].name)&&html.includes('./assets/'+css[0].name));
const layers=[];
for(const quality of ['high','low']){
 const t=createTheatre(quality),p=new Cast(quality),a=new Air();
 const yard=new Yard(t.root,quality);
 catalogue(t.root,p.group,a.group);
 const credits=[t.root,p.group,a.group].map(auditCredits);
 assert.ok(credits[0].estimate&&credits[0].invented&&credits[1].invented);
 layers.push({quality,room:credits[0],people:credits[1].invented,effects:credits[2].invented});
 yard.dispose();t.dispose();p.dispose();a.dispose()
}
let bytes=0;const counts={}, clips=new Set();
for(const entry of all){
 assert.ok(!entry.isSymbolicLink(),'No symbolic links in release');
 if(entry.isDirectory()){assert.equal(entry.name,'assets');continue}
 const name=entry.name,ext=extname(name),file=resolve(entry.parentPath,name);
 const size=(await stat(file)).size;assert.ok(size>0);bytes+=size;
 assert.ok(name==='index.html'||name==='NOTICE.txt'||/^[a-z0-9_-]+\.(?:js|css|woff2|mp3|webp)$/i.test(name),'Unexpected release file');
 counts[ext]=(counts[ext]||0)+1;
 const raw=await readFile(file),text=raw.toString('latin1');
 // Check common private markers in literal strings, metadata and release assets without logging matches.
 assert.doesNotMatch(text.match(/(?:[a-z]:[\\/]+(?:users|windows|program files)[\\/]|file:\/\/\/|sediment:\/\/|[?&]sig=[a-z0-9%]{15,}|sk-(?:proj-)?[a-z0-9_-]{27,}|gh[pousr]_[a-z0-9]{30,}|BEGIN [A-Z ]*PRIVATE KEY)/i)?.[0]?'unsafe':'ok',/unsafe/,'Private marker in release');
 if(ext==='.mp3'){
  const key=name.split('-')[0];
  clips.add(key);
  if(key==='voice'||key==='narrator'){
   const path=key==='narrator'||contest?'reading':'story';
   const reference=await readFile(resolve('assets',path,key+'.mp3'));
   assert.ok(raw.equals(reference),'Wrong spoken track '+key+' for this edition')
  }
 }
 if(ext==='.webp'){
  assert.equal(raw.subarray(0,4).toString(),'RIFF');assert.equal(raw.subarray(8,12).toString(),'WEBP');
  assert.equal(raw.readUInt32LE(4)+8,size);
  assert.ok(!raw.includes(Buffer.from('EXIF'))&&!raw.includes(Buffer.from('XMP ')),'Private image metadata')
 }
 if(ext==='.woff2'){
  assert.equal(text.slice(0,4),'wOF2');
  assert.match(name,/^(?:manrope|cormorant-garamond)-latin(?:-ext)?-/i)
 }
 if(ext==='.css')assert.ok(!/url\(\s*['"]?(?:https?:|\/\/|\/)/i.test(text));
 if(ext==='.js'){
  if(contest){
   const source=raw.toString('utf8');
   assert.doesNotMatch(source,/[\u0400-\u052f]|language:[a-z]{2}\b|La main sur la rampe/,'Unexpected dialogue or language control in competition build');
  }
  assert.ok(!/(?:fetch|WebSocket|sendBeacon|EventSource)\s*\(\s*["'\x60]https?:/i.test(text),'Static remote request');
  assert.ok(!/sourceMappingURL=|import\s*\(\s*["']https?:/i.test(text),'Unexpected debug or remote script');
 }
}
const license=await notices();
if(!counts['.txt'])bytes+=Buffer.byteLength(license);
await writeFile(resolve(root,'NOTICE.txt'),license);
assert.deepEqual([...clips].sort(),releaseAudio);
assert.equal(counts['.mp3'],releaseAudio.length);assert.equal(counts['.woff2'],5);assert.ok(bytes<limit);
console.log('Release check',JSON.stringify({bytes,limit,clips:clips.size,fonts:counts['.woff2'],layers}));
