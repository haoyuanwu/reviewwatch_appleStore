import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {appleRequest} from '../src/queries.mjs';
import {platforms,status} from '../src/model.mjs';

// Optional release check against Apple's openapi.oas.json (not bundled with the site).
const spec=JSON.parse(await readFile(process.argv[2],'utf-8'));
for(const operation of ['apps','names','versions','submissions','items','purchases','beta']){
  const id=['apps','names'].includes(operation)?'':'98765';
  const url=new URL(appleRequest(operation,id),'https://api.appstoreconnect.apple.com');
  const path=url.pathname.replace('/98765/','/{id}/');
  const p=spec.paths[path].get.parameters;
  for(const x of p.filter(param=>param.required&&param.in==='query'))assert.ok(url.searchParams.has(x.name));
  for(const [key,raw] of url.searchParams){
    const param=p.find(x=>x.name===key);
    assert.ok(param,operation+' unexpected field '+key);
    const {maximum,items}=param.schema;
    if(maximum)assert.ok(Number(raw)<=maximum,key);
    if(items?.enum)for(const part of raw.split(','))assert.ok(items.enum.includes(part),key+': '+part);
  }
}
const defs=spec.components.schemas;
for(const key of ['AppVersionState','InAppPurchaseState','BetaReviewState','ReviewSubmission','ReviewSubmissionItem','InAppPurchaseVersion']){
  const codes=defs[key].enum||defs[key].properties.attributes.properties.state.enum;
  for(const code of codes)assert.notEqual(status(code).label,code);
}
for(const value of defs.Platform.enum)assert.ok(platforms[value]);
console.log('Verified read-only query paths, field sets, limits and states against Apple '+spec.info.version);
