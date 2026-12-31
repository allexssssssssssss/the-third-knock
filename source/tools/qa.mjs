// Local application QA only. Creates a disposable browser, never connects to an existing session.
import { chromium } from 'playwright-core';
import { createServer, preview } from 'vite';
import { mkdir,writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

/** Reach the final choice through the active edit at its own rate.
 * The short cut and Night share a bookmark, not a duration. */
export async function playToChoice(page){
 const mark=await page.evaluate(async()=>{
  const c=window.theatre;
  await c.linked;
  const s=c.g.story;
  if(!s.options.quick)throw Error('Expected the short edit at the start of Play');
  const duration=s.secondsTo(154)/s.speed;
  if(!Number.isFinite(duration)||duration<0)throw Error('No route to third knock');
  if(duration)c.step(duration);
  return [s.hold,s.t]
 });
 assert.deepEqual(mark,['knock3',154]);
}

export async function harness({out='test-results',width=1024,height=576,mobile=false,built=false,headless=true}={}){
 const path=resolve(out);await mkdir(path,{recursive:true});
 const opts={host:'127.0.0.1',port:0,strictPort:false,open:false};
 const server=built?await preview({logLevel:'error',preview:opts,build:{outDir:typeof built==='string'?resolve(built):'dist'}}):await createServer({logLevel:'error',server:{...opts,hmr:false,watch:null},optimizeDeps:{include:['three']}});
 if(!built)await server.listen();
 const url='http://127.0.0.1:'+server.httpServer.address().port;
 const executablePath=[process.env.THEATRE_CHROME,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p=>p&&existsSync(p));
 if(!executablePath){await server.close();throw Error('Set THEATRE_CHROME to a local Chromium browser')}
 const b=await chromium.launch({headless,executablePath,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--no-first-run','--disable-component-update','--enable-webgl','--enable-unsafe-swiftshader','--disable-background-networking','--disable-extensions']});
 const page=await b.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1,locale:'fr-FR'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error'||/invalid|gl_invalid|framebuffer.*incomplete/i.test(e.text()))errors.push(e.text().slice(0,1100))});
 const shot=async (name)=>{await page.screenshot({path:resolve(path,name+'.png'),animations:'disabled',timeout:20000})};
 const go=async(tail)=>{await page.goto(url+tail,{waitUntil:'domcontentloaded',timeout:30000})};
 const close=async()=>{await b.close();await server.close();if(errors.length){console.error(errors.slice(0,3));process.exitCode=1}};
 return {server,b,url,page,errors,path,shot,go,close}
}
if (process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const [, ,out,quality,...items]=process.argv;
 const h=await harness({out,width:896,height:504});
 try {
  await h.go('/tools/look.html?'+quality);
  await h.page.waitForFunction(()=>typeof window.shot==='function',null,{timeout:35000});
  for(const v of items){
   const [t,cam]=v.split('-');
   const r=await h.page.evaluate(([t,c])=>window.shot(+t,c),[t,cam]);
   console.log(v,r.calls,r.triangles);await h.shot('look-'+v);
  }
 }finally{await h.close()}
}
