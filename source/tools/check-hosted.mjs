// Verify the extracted upload under a non-root path with production
// timing, no capture flag, no private methods and a one-tab profile.
import {harness} from './qa.mjs';
import {createServer} from 'node:http';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const [output,where]=process.argv.slice(2);
const prefix='/the-third-knock/';
const root=resolve(where);
const mime={'.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.mp3':'audio/mpeg','.txt':'text/plain','.html':'text/html'};
const assets=new Map();
const relative=(await readdir(root,{recursive:true,withFileTypes:true})).filter(x=>x.isFile()&&!x.isSymbolicLink());
for(const node of relative){
 const file=resolve(node.parentPath,node.name),local=file.slice(root.length+1).replaceAll('\\','/');
 assert.ok(!local.startsWith('.git'));
 if(local==='.nojekyll')continue;
 assert.ok(mime[extname(file)],local);
 assets.set(prefix+local,await readFile(file))
}
const contest=assets.get(prefix+'index.html')?.includes('name="ttk-contest"');
const audit={contest,assets:assets.size,traffic:[],external:[],broken:[],inputs:[],screens:[],errors:[]};
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 const name=path===prefix?prefix+'index.html':path;
 const data=assets.get(name);
 if(!data){audit.broken.push(path);res.writeHead(404);return res.end()}
 audit.traffic.push(name);
 res.writeHead(200,{'Content-Type':mime[extname(name)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
 res.end(data)
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const local='http://127.0.0.1:'+server.address().port;
const home=local+prefix;
const h=await harness({out:output,width:1280,height:720,built:root}),{page}=h;
audit.errors=h.errors;
page.setDefaultTimeout(65000);
await page.route(/^https?:/,r=>{
 const u=r.request().url();
 if(u.startsWith(home))return r.continue();
 audit.external.push(new URL(u).hostname);return r.abort()
});
const snap=async label=>{
 const x=await page.evaluate(()=>({mode:document.body.dataset.mode,lang:document.documentElement.lang,ready:document.documentElement.dataset.ready,keys:Object.keys(localStorage).length,
  user:!!window.theatre||!!window.approach,gesture:document.querySelector('.vision')?.dataset.moment,
  error:document.querySelector('.failure')?.textContent}));
 assert.equal(x.user,false);assert.ok(!x.error);
 if(contest){
  assert.equal(x.lang,'en');
  assert.equal(await page.title(),'The Third Knock');
  assert.equal(await page.locator('[data-vision=lang],[data-act^="language:"]').count(),0);
  assert.equal(await page.evaluate(()=>/[\u0400-\u052f]/.test(document.body.innerText)),false,label)
 }
 audit.screens.push({label,...x});
 await page.screenshot({path:resolve(output,label+'.jpg'),quality:94,animations:'disabled'})
};
const button=a=>page.locator('[data-act="'+a+'"]:visible').first();
const enter=async key=>{
 const el=button(key);
 await el.waitFor({state:'visible',timeout:80000});
 const label=(await el.getAttribute('aria-label'))||await el.innerText();
 audit.inputs.push({key,label});await el.click({timeout:20000})
};
const vis=k=>page.locator('[data-vision="'+k+'"]');
const mark=()=>writeFile(resolve(output,'check.json'),JSON.stringify(audit,null,1)+'\n');
try{
 // First-time visitor. Keep the browser locale set to French to check the English default.
 await page.goto(home,{timeout:65000});
 if(contest){
  await vis('go').waitFor({state:'visible'});
  await snap('00-ticket');await vis('skip').click()
 }
 const decide=contest?'decision':'next';
 await button(decide).waitFor({state:'visible'});
 await page.evaluate(()=>document.fonts.ready.then(()=>true));
 assert.equal(await page.locator('html').getAttribute('lang'),'en');
 assert.match(await button(decide).innerText(),/Skip to choice/);
 await snap('01-drop');await enter(decide);await button('act').waitFor();
 await snap('02-choice');
 await enter('act');
 if(contest){
  await button('station:joint').waitFor({state:'visible'});await snap('03-house')
 }else{
  await button('station:plan').waitFor({state:'visible'});await snap('03-house');await enter('station:plan')
 }
 await enter('station:joint');
 await enter('work:hire');await snap('04-joiner');await enter('station:service');
 await enter('fabric:treated');await snap('05-fabric');await enter('station:overview');
 await enter('station:forecast');await enter('guess:smoke-first');
 await snap('06-prediction');await enter('run');await button('end').waitFor();
 await snap('07-pair');await enter('end');
 await button('encore').waitFor({state:'visible',timeout:95000});
 assert.match(await page.locator('body').innerText(),/A house that can reopen/);
 assert.match(await button('encore').innerText(),/2026/);
 await snap('08-ticket');await enter('encore');
 await page.locator('.encore').waitFor({state:'visible'});
 await page.locator('.encore-tools [data-act=close]').waitFor({state:'visible'});
 await snap('09-2026');
 await button('makeRoom').waitFor({state:'visible',timeout:95000});
 await enter('makeRoom');await snap('09-gesture');await enter('close');
 await button('encore').waitFor({state:'visible'});
 audit.counts=await page.evaluate(()=>({saved:localStorage.length,bytes:JSON.stringify(localStorage).length}));
 assert.ok(audit.counts.saved>0);
 await page.goto(home+'?premiere=0&vision=1&lang=fr&q=low');
 await vis('go').waitFor();
 await snap('10-opening');
 assert.equal(await page.locator('html').getAttribute('lang'),'en');
 await vis('go').click();
 await vis('door').waitFor({state:'visible',timeout:100000});
 await snap('11-door');await vis('door').click();
 await page.waitForFunction(()=>document.documentElement.dataset.ready==='true'&&!document.querySelector('.vision'),null,{timeout:100000});
 await snap('12-night');
 assert.equal(await button('next').count(),0);
 await page.keyboard.press('Escape');await button('vision').waitFor();
 await enter('vision');await vis('go').waitFor();await vis('skip').click();
 await page.waitForFunction(()=>!document.querySelector('.vision'));
 await snap('13-back');
 assert.deepEqual(audit.broken,[]);assert.deepEqual(audit.external,[]);
 assert.deepEqual(h.errors,[]);
 const fetched=[...new Set(audit.traffic)].filter(x=>x.endsWith('.js'));
 assert.equal(fetched.length,1);audit.app=createHash('sha256').update(assets.get(fetched[0])).digest('hex');
 audit.ok=true;console.log('served',audit.assets,'assets,',audit.inputs.length,'actions,',audit.screens.length,'frames')
}finally{
 if(!audit.ok){console.log(audit.inputs.slice(-3),audit.screens.at(-1));await snap('blocked').catch(()=>{})}
 await mark();await h.close();server.closeAllConnections();await new Promise(r=>server.close(r))
}
