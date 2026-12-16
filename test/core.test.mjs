import assert from 'node:assert/strict';
import test from 'node:test';
import {generateKeyPairSync,verify} from 'node:crypto';
import {importAccount,idFromFile,signedRequest} from '../src/keys.mjs';
import {appleRequest} from '../src/queries.mjs';
import {createClient} from '../src/apple.mjs';
import {makeRows,status,visibleRows,observe,elapsed} from '../src/model.mjs';
import {makeDemo} from '../src/demo.mjs';
import {picture,esc} from '../src/art.mjs';
import {table,nestedData} from '../src/view.mjs';
import worker,{isNarrowToken} from '../worker/index.js';

const kp=generateKeyPairSync('ec',{namedCurve:'P-256'});
const pem=kp.privateKey.export({type:'pkcs8',format:'pem'});
const team={kid:'ABCD123456',issuer:'0a0c359c-48b9-4554-afc3-4ac76edb7c22',pem};
const account=await importAccount(team);
const jwtPart=s=>JSON.parse(Buffer.from(s,'base64url').toString());
function verifySigned(body){
  const parts=body.token.split('.');
  assert.equal(parts.length,3);
  assert.ok(verify('sha256',Buffer.from(parts.slice(0,2).join('.')),{key:kp.publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(parts[2],'base64url')));
  assert(!JSON.stringify(body).includes('PRIVATE KEY'));
  const payload=jwtPart(parts[1]);
  assert.deepEqual(payload.scope,['GET '+appleRequest(body.action,body.id,body.cursor)]);
  assert.equal(payload.aud,'appstoreconnect-v1');
  assert.equal(payload.exp-payload.iat,120);
  return payload;
}
const query=(data,included=[],cursor='')=>Response.json({data,included,cursor});
const app={type:'apps',id:'3757',attributes:{name:'Sample',bundleId:'example.app'},
 relationships:{appStoreVersions:{data:[{type:'appStoreVersions',id:'v1'}]},appStoreIcon:{data:{id:'asset',type:'buildIcons'}}}};
const version={type:'appStoreVersions',id:'v1',attributes:{versionString:'1.0',platform:'IOS',createdDate:'2026-12-01T12:00:00Z',appVersionState:'ACCEPTED'}};
const sub={type:'reviewSubmissions',id:'s1',attributes:{state:'UNRESOLVED_ISSUES',platform:'IOS',submittedDate:'2026-12-02T12:00:00Z'},
  relationships:{appStoreVersionForReview:{data:{id:'v1',type:'appStoreVersions'}}}};
const newRequest=(body,headers={})=>new Request('https://example.test/api/apple',{method:'POST',headers:{
  origin:'https://example.test','content-type':'application/json','x-reviewwatch':'1',...headers},body:JSON.stringify(body)});

test('P-256 local signing, non-exportable key, personal vs team claims',async()=>{
  assert.equal(idFromFile('AuthKey_ABCD123456.p8'),team.kid);
  assert.equal(idFromFile('my.pem'),'');
  assert.equal(account.key.extractable,false);
  await assert.rejects(crypto.subtle.exportKey('pkcs8',account.key));
  const signed=await signedRequest(account,'apps');
  const claims=verifySigned(signed);
  assert.equal(claims.iss,team.issuer);assert(!claims.sub);
  const personal=await importAccount({...team,issuer:''});
  const second=verifySigned(await signedRequest(personal,'items','s1'));
  assert.equal(second.sub,'user');assert(!second.iss);
  await assert.rejects(importAccount({...team,pem:'not-a-key'}),/无法读取/);
  await assert.rejects(importAccount({...team,issuer:'x'}),/Issuer ID/);
  await assert.rejects(importAccount({...team,kid:'x'}),/Key ID/);
});
test('Apple-style PKCS#8 imports in WebKit without altering the key pair',async t=>{
  // The SEC1 export includes [0] prime256v1. Embed it as Apple does in PKCS#8.
  const encoded=Buffer.concat([
    Buffer.from('308193020100301306072a8648ce3d020106082a8648ce3d0301070479','hex'),
    kp.privateKey.export({format:'der',type:'sec1'})
  ]);
  const asPem=der=>['-----BEGIN PRIVATE KEY-----',...der.toString('base64').match(/.{1,64}/g),
    '-----END PRIVATE KEY-----',''].join('\r\n');
  const original=crypto.subtle.importKey.bind(crypto.subtle);
  let count=0;
  t.mock.method(crypto.subtle,'importKey',async (format,bytes,...options)=>{
    count++;
    assert.equal(format,'pkcs8');
    assert.equal(bytes.length,138);
    assert.ok(Buffer.from(bytes).equals(kp.privateKey.export({type:'pkcs8',format:'der'})));
    return original(format,bytes,...options);
  });
  const imported=await importAccount({...team,pem:asPem(encoded)});
  assert.equal(imported.key.extractable,false);
  verifySigned(await signedRequest(imported,'apps'));
  assert.equal(count,1);
  const conflicting=Buffer.from(encoded);
  conflicting[conflicting.indexOf(Buffer.from('a00a06082a8648ce3d030107','hex'))+11]^=1;
  await assert.rejects(importAccount({...team,pem:asPem(conflicting)}),/曲线参数不一致/);
  assert.equal(count,1);
});
test('distinguishes bad PEM, invalid Base64 and an unsupported key curve',async()=>{
  const badPem='-----BEGIN PRIVATE KEY-----\nA\n-----END PRIVATE KEY-----';
  await assert.rejects(importAccount({...team,pem:''}),/无法读取私钥格式/);
  await assert.rejects(importAccount({...team,pem:badPem}),/不完整/);
  const badCurve=generateKeyPairSync('ec',{namedCurve:'P-384'}).privateKey.export({format:'pem',type:'pkcs8'});
  await assert.rejects(importAccount({...team,pem:badCurve}),/P-256/);
});
test('relay restricts method, origin, path and exact per-request scope',async()=>{
  const token=await signedRequest(account,'apps');
  assert.ok(isNarrowToken(token.token,appleRequest('apps')));
  assert.ok(!isNarrowToken(token.token,appleRequest('apps'),Date.now()/1000+180));
  assert.throws(()=>appleRequest('versions','../profiles'));
  assert.throws(()=>appleRequest('post','4011'));
  assert.throws(()=>appleRequest('apps','','/'.repeat(2000)));
  assert.equal((await worker.fetch(newRequest({...token,action:'names'}))).status,401);
  assert.equal((await worker.fetch(newRequest(token,{origin:'https://untrusted.test'}))).status,403);
  assert.equal((await worker.fetch(new Request('https://example.test/api/apple'))).status,405);
  assert.equal((await worker.fetch(newRequest({action:'apps',token:'a'.repeat(15000)}))).status,400);
  assert.equal((await worker.fetch(newRequest({action:'other',token:''}))).status,400);
});
test('only GET to Apple, no cookies or secret in URLs, cursor extraction and no-store',async t=>{
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://api.appstoreconnect.apple.com'+appleRequest('versions','3757'));
    assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
    assert.equal(options.headers.cookie,undefined);
    assert.match(options.headers.Authorization,/^Bearer ey/);
    return Response.json({data:[version],links:{next:url+'&cursor=a%2Bb%3D'}});
  });
  const result=await worker.fetch(newRequest(await signedRequest(account,'versions','3757')));
  assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'no-store');
  const body=await result.json();assert.equal(body.cursor,'a+b=');
  assert(!JSON.stringify(body).includes('Bearer'));
});
test('upstream errors never echo Apple responses, retry-after honored',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('sensitive error',{status:429,headers:{'retry-after':'90'}}));
  const res=await worker.fetch(newRequest(await signedRequest(account,'apps')));
  assert.equal(res.status,429);assert.deepEqual(await res.json(),{error:'apple',retryAfter:90});
});
test('multi-platform app, paginated responses, item and version states remain independent',async()=>{
  const second={...version,id:'mac',attributes:{...version.attributes,platform:'MAC_OS',appVersionState:'IN_REVIEW'}};
  const transport=async(url,options)=>{
    assert.equal(url,'/api/apple');
    const body=JSON.parse(options.body);verifySigned(body);
    if(body.action==='apps')return body.cursor?query([]):query([{...app,relationships:{
      ...app.relationships,appStoreVersions:{data:[{id:'v1'},{id:'mac'}]}
    }}],[version,second,{id:'asset',type:'buildIcons',attributes:{iconAsset:{templateUrl:'https://fake.test/key'}}}],'next');
    if(body.action==='submissions')return query([sub],[version]);
    if(body.action==='purchases')return query([{type:'inAppPurchases',id:'i',attributes:{name:'月卡',state:'APPROVED'},relationships:{versions:{data:[{id:'iv'}]}}}],
      [{type:'inAppPurchaseVersions',id:'iv',attributes:{version:2,state:'REJECTED'}}]);
    if(body.action==='items')return query([{id:'si',type:'reviewSubmissionItems',attributes:{state:'REJECTED'},
      relationships:{inAppPurchaseVersion:{data:{type:'inAppPurchaseVersions',id:'iv'}}}}],[{type:'inAppPurchaseVersions',id:'iv',attributes:{version:2,state:'REJECTED'}}]);
    if(body.action==='beta')return query([{id:'b1',type:'builds',attributes:{version:'32'},relationships:{betaAppReviewSubmission:{data:{id:'b'}},preReleaseVersion:{data:{id:'pre'}}}}],
      [{type:'preReleaseVersions',id:'pre',attributes:{platform:'IOS',version:'2.1'}},{type:'betaAppReviewSubmissions',id:'b',attributes:{betaReviewState:'IN_REVIEW'}}]);
    assert.fail();
  };
  const c=createClient(account,transport);
  const data=await c.board();const rows=makeRows(data);
  assert.equal(rows.length,2);assert.equal(data[0].icon,'');
  assert.equal(rows[0].state.code,'ACCEPTED');assert.equal(rows[0].group,'action');assert.equal(rows[0].sub.state,'UNRESOLVED_ISSUES');
  assert.notEqual(rows[0].sub.submittedDate,rows[0].version.createdDate);assert.equal(rows[1].sub,undefined);
  const items=await c.items(sub.id),purchases=await c.purchases(app.id);
  assert.match(nestedData('items',{items,purchases}),/月卡/);
  assert.equal(purchases[0].state,'APPROVED');assert.equal(purchases[0].versions[0].state,'REJECTED');
  const beta=await c.beta('3757');assert.equal(beta.data[0].betaReviewState,'IN_REVIEW');assert.equal(beta.data[0].number,'32');
});
test('partial permission, fallback, bounded concurrency, 429 and invalid cursors',async()=>{
  let calls=0;
  const c=createClient(account,async(_,o)=>{
    calls++;const body=JSON.parse(o.body);
    if(body.action==='apps')return Response.json({},{status:400});
    if(body.action==='names')return query([{id:'3757',attributes:app.attributes}]);
    if(body.action==='versions')return query([version]);
    return Response.json({retryAfter:20},{status:429});
  });
  const results=await c.board();assert.equal(results[0].versions.length,1);
  assert.ok(results[0].issues.length);assert.ok(c.retryAt>Date.now());
  await assert.rejects(c.board(),{status:429});assert.equal(calls,4);
  await assert.rejects(createClient(account,async()=>query([],[],'a')).board(),{status:502});
  await assert.rejects(createClient(account,async()=>Response.json({},{status:401})).board(),{status:401});
  let active=0,peak=0;
  const many=createClient(account,async(_,o)=>{
    if(JSON.parse(o.body).action==='apps')return query(Array.from({length:13},(_,i)=>({...app,id:String(i)})),[version]);
    peak=Math.max(peak,++active);await new Promise(ok=>setTimeout(ok,3));active--;return query([]);
  });
  assert.equal((await many.board()).length,13);assert.equal(peak,3);
});
test('search and stars, no imaginary submission dates, state deduplication and escaping',()=>{
  const demo=makeDemo(),rows=makeRows(demo.apps);
  assert.equal(rows.length,8);
  const filter={query:'',platform:'IOS',group:'queue',favorite:false};
  assert.equal(visibleRows(rows,filter,new Set()).length,1);
  assert.equal(visibleRows(rows,{...filter,favorite:true},new Set()).length,0);
  const first=observe(rows,[],'2026-12-03T00:00:00Z');
  assert.deepEqual(observe(rows,first,'2026-12-03T01:00:00Z'),first);
  rows[0].version.appVersionState='READY_FOR_DISTRIBUTION';
  const second=observe(rows,first,'2026-12-03T02:00:00Z');
  assert.equal(second.length,first.length+1);assert.equal(second[0].previous,'IN_REVIEW');
  assert.equal(status('WAITING_FOR_EXPORT_COMPLIANCE').group,'other');
  assert.equal(status('FUTURE').label,'FUTURE');
  assert.equal(visibleRows(rows,{query:rows[0].app.bundleId.toUpperCase()},new Set()).length,1);
  assert.equal(elapsed('2026-12-03T00:00:00Z',Date.parse('2026-12-03T01:01:00Z')),'1 小时 1 分钟');
  rows[0].app.name='<img src=x onerror=alert(1)>';
  assert.ok(!table(rows,'',new Set()).includes('<img src=x'));
  assert.equal(esc('"'), '&quot;');
  assert.ok(!picture({id:'123',name:'Test',icon:'" bad="evil'}).includes(' bad="'));
});
