// Build the public English edition with the matching spoken cue.
import {build,normalizePath} from 'vite';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const edition={
 name:'english-edition',enforce:'pre',
 resolveId(id){
  const m=id.match(/(?:^|\/)assets\/story\/voice\.mp3(\?.*)?$/);
  if(m)return normalizePath(resolve('assets/reading/voice.mp3'))+(m[1]??'')
 },
 transformIndexHtml(html){
  assert.ok(!html.includes('ttk-vision')&&html.includes('</head>'));
  return html.replace(/<title>[^<]*<\/title>/,'<title>The Third Knock</title>')
   .replace('</head>','<meta name="ttk-contest" content="1"><meta name="ttk-vision" content="1"><meta name="ttk-en" content="1"></head>')
 }
};
await build({mode:'contest',base:'./',define:{__TTK_CONTEST__:'true'},
 build:{outDir:'dist-contest'},plugins:[edition]});
