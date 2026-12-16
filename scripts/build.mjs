import { readFile, mkdir, writeFile, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root=fileURLToPath(new URL('..',import.meta.url));
const source=file=>readFile(join(root,file),'utf8');
const modules=['art','keys','apple','queries','model','demo','main','view'];
export const clientFiles=[
  ['index.html','text/html'],['style.css','text/css'],['logo.svg','image/svg+xml'],
  ['manifest.webmanifest','application/manifest+json'],...modules.map(n=>[n+'.mjs','text/javascript'])
];
export async function bundle(out=join(root,'dist')){
  const assets={};
  for(const [name,type] of clientFiles){
    assets[name==='index.html'?'/':'/'+name]=[type+'; charset=utf-8',await source('src/'+name)];
  }
  const entry=(await source('worker/index.js'))
    .replace("import {appleRequest} from '../src/queries.mjs';",()=>assets['/queries.mjs'][1].replaceAll('export ',''))
    .replace('/* __BUILT_ASSETS__ */ {}',()=>JSON.stringify(assets))
    .replace('export function isNarrowToken','function isNarrowToken');
  await mkdir(join(out,'server'),{recursive:true});
  await writeFile(join(out,'server/index.js'),entry);
  // The standalone build does not depend on Sites identity or hosting metadata.
  const manifest=join(root,'.openai/hosting.json');
  await mkdir(join(out,'.openai'),{recursive:true});
  try{await copyFile(manifest,join(out,'.openai/hosting.json'))}
  catch(err){if(err.code!=='ENOENT')throw err;await writeFile(join(out,'.openai/hosting.json'),'{}')}
}
if(process.argv[1]===fileURLToPath(import.meta.url))await bundle();
