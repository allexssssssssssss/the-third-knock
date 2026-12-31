/** Make a local double-click version of the very same static release. No CDN or server. */
import {readFile,writeFile,mkdir,readdir,stat} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve,dirname,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
export async function notices(){
 const files=['three','fflate','@fontsource/cormorant-garamond','@fontsource/manrope'];
 const find=createRequire(import.meta.url);
 const lines=await Promise.all(files.map(async f=>{
  const origin=dirname(find.resolve(f));
  const license=resolve(origin,f==='three'||f==='fflate'?'../LICENSE':'LICENSE');
  return f+'\n\n'+(await readFile(license,'utf8')).trim()
 }));
 return lines.join('\n\n'+'–'.repeat(40)+'\n\n')+'\n'
}
export async function portable(dest,premiere=false,vision=false,russian=false,explore='',landmark='',contest=false){
 const root=resolve(contest?'dist-contest':'dist');
 const template=await readFile(resolve(root,'index.html'),'utf8');
 if(contest)assert.ok(template.includes('name="ttk-contest"')&&!premiere&&!vision&&!russian&&!explore&&!landmark);
 const source=template.replace('</head>',(premiere?'<meta name="ttk-premiere" content="1">':'')+
  (explore==='before'||explore==='after'?'<meta name="ttk-explore" content="'+explore+'">':'')+
  (['steps','hall','street','seats','aisle','landing','mask','bust','lamp'].includes(landmark)?'<meta name="ttk-landmark" content="'+landmark+'">':'')+
  (vision?'<meta name="ttk-vision" content="1">':'')+
  (russian?'<meta name="ttk-ru" content="1">':vision?'<meta name="ttk-en" content="1">':'')+'</head>');
 if(premiere)assert.ok(source!==template,'Premiere marker is missing');
 const js=source.match(/<script type="module"[^>]* src="\.\/assets\/([^"/]+\.js)"><\/script>/);
 const css=source.match(/<link rel="stylesheet"[^>]* href="\.\/assets\/([^"/]+\.css)">/);
 assert.ok(js&&css,'One application script and one stylesheet required');
 const files=await readdir(resolve(root,'assets'));
 const load=async(f,utf=false)=>readFile(resolve(root,'assets',f),utf?'utf8':'base64');
 let content=await load(js[1],true),styles=await load(css[1],true);
 for(const f of files){
  if(f===js[1]||f===css[1])continue;
  if(f.endsWith('.woff2')){
   assert.ok(styles.includes(f),'Missing font reference');
   styles=styles.replaceAll('url(./'+f+')','url(data:font/woff2;base64,'+await load(f)+')');
  }else if(f.endsWith('.mp3')){
   const match='new URL("'+f+'",import.meta.url).href';
   assert.ok(content.includes(match),'Missing sound asset reference');
   // Vite wraps literal new URL assets in a second absolute URL. Replace
   // the complete expression before checking for stray module URLs.
   const outer='new URL(""+'+match+',import.meta.url).href';
   const embedded='"data:audio/mpeg;base64,'+await load(f)+'"';
   content=content.replaceAll(outer,embedded).replaceAll(match,embedded);
  }else throw Error('Unsupported asset '+basename(f))
 }
 assert.equal(styles.includes('url(./'),false);
 assert.equal(content.includes('import.meta.url'),false);
 const html=source.replace(css[0],()=>'<style>'+styles+'</style>').replace(js[0],()=>'<script type="module">'+content.replace(/<\/script/gi,'<\\/script')+'</script>')
 .replace('</body>',()=>'<template id="notices"><pre>'+escapeTextPlaceholder+'</pre></template></body>');
 const licenses=await notices();
 const serialized=html.replace(escapeTextPlaceholder,()=>licenses.replaceAll('&','&amp;').replaceAll('<','&lt;'));
 const path=resolve(dest);await mkdir(dirname(path),{recursive:true});await writeFile(path,serialized);
 console.log('Portable HTML verified sources:',files.length,'file bytes:',(await stat(path)).size)
}
const escapeTextPlaceholder='__THIRD_KNOCK_LICENSE_TEXT__';
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await portable(process.argv[2]||'output/The-Third-Knock.html',process.argv[3]==='premiere',process.argv[4]==='vision',process.argv[5]==='ru',process.argv[6],process.argv[7],process.argv[3]==='contest');
