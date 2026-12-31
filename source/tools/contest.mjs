// Build the one-language show from the same source as the review edition.
// No Russian audition reel goes through the asset pipeline.
import {build,normalizePath} from 'vite';
import {resolve} from 'node:path';
import ts from 'typescript';
import assert from 'node:assert/strict';

let folded=0;
const labels={
 name:'english-edition',enforce:'pre',
 // Keep the cue name and the game clock. Only the contest build swaps
 // the spoken French line for the same prompter speaking English.
 resolveId(id){
  const m=id.match(/(?:^|\/)assets\/story\/voice\.mp3(\?.*)?$/);
  if(m)return normalizePath(resolve('assets/reading/voice.mp3'))+(m[1]??'')
 },
 transformIndexHtml(html){
  assert.ok(!html.includes('ttk-vision')&&!html.includes('ttk-ru')&&html.includes('</head>'));
  return html.replace(/<title>[^<]*<\/title>/,'<title>The Third Knock</title>')
   .replace(/<h1 lang="ru">[^<]*<\/h1>/,'')
   .replace('</head>','<meta name="ttk-contest" content="1"><meta name="ttk-vision" content="1"><meta name="ttk-en" content="1"></head>')
 },
 transform(src,id){
  if(id.endsWith('/src/app/main.ts')){
   // Leave the review imports intact. In the English entry, keep Latin
   // Extended for the French theatre names and skip the unused font ranges.
   const face=/^import '@fontsource\/[a-z-]+\/cyrillic-[^']+\.css';\s*$/gm;
   assert.equal(src.match(face)?.length,4,'Check the opening font imports');
   return {code:src.replace(face,''),map:null}
  }
  // Only simple literal calls imported from ui/print. Computed expressions
  // retain their evaluation order, even when an argument has a side effect.
  if(!id.includes('/src/')||!id.endsWith('.ts')||!src.includes('l(')||!src.includes("/print'"))return;
  const file=ts.createSourceFile(id,src,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
  const importsLabel=file.statements.some(d=>ts.isImportDeclaration(d)&&
   ts.isStringLiteral(d.moduleSpecifier)&&/\/print$/.test(d.moduleSpecifier.text)&&
   d.importClause?.namedBindings&&ts.isNamedImports(d.importClause.namedBindings)&&
   d.importClause.namedBindings.elements.some(i=>i.name.text==='l'&&!i.propertyName));
  if(!importsLabel)return;
  const calls=[];
  let shadow=false;
  function visit(n){
   if((ts.isParameter(n)||ts.isVariableDeclaration(n)||ts.isFunctionDeclaration(n)||ts.isBindingElement(n))&&
    n.name&&ts.isIdentifier(n.name)&&n.name.text==='l')shadow=true;
   if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&n.expression.text==='l'&&
    n.arguments.length===2&&n.arguments.every(ts.isStringLiteral))calls.push(n);
   ts.forEachChild(n,visit)
  }
  visit(file);
  if(shadow||!calls.length)return;
  const parts=[];let cursor=0;
  for(const n of calls){
   parts.push(src.slice(cursor,n.getStart(file)),n.arguments[1].getText(file));
   cursor=n.getEnd();folded++
  }
  parts.push(src.slice(cursor));
  return {code:parts.join(''),map:null}
 }
};
await build({mode:'contest',base:'./',define:{__TTK_CONTEST__:'true'},
 build:{outDir:'dist-contest'},plugins:[labels]});
assert.ok(folded>100,'Check contest label imports');
console.log('English only, static labels selected:',folded);
