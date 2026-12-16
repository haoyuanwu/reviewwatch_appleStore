// Optional integration check. Uses a locally installed Playwright, Chrome, and a generated
// test-only key. Every call to Apple is intercepted in process. No Apple account required.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {generateKeyPairSync,verify}=require('node:crypto');
const {createServer}=require('node:http');
const {once}=require('node:events');
const {strict:assert}=require('node:assert');
const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const key=privateKey.export({type:'pkcs8',format:'pem'});
const fixture={name:'AuthKey_ABCD123456.p8',mimeType:'application/octet-stream',buffer:Buffer.from(key)};
let reject=false,state='IN_REVIEW',requests=0,received=0,personal=0,block=false;
const oops=[],urls=new Set();
const rel=(type,id)=>({data:{type,id}});
const record=(type,id,attributes,relationships={})=>({type,id,attributes,relationships});
const response=(data,included=[])=>Response.json({data,included});
function apple(url,opts){
  const parsed=new URL(url);
  urls.add(parsed.pathname);
  const [a,b,sig]=opts.headers.Authorization.slice(7).split('.');
  assert.equal(opts.method,'GET');
  assert.equal(parsed.origin,'https://api.appstoreconnect.apple.com');
  assert(verify('sha256',Buffer.from(a+'.'+b),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64url')));
  const claims=JSON.parse(Buffer.from(b,'base64url').toString());
  assert.deepEqual(claims.scope,['GET '+parsed.pathname+parsed.search]);
  if(claims.sub==='user')personal++;
  else assert.equal(claims.iss,'12345678-1234-1234-1234-123456789abc');
  requests++;
  if(reject)return Response.json({errors:[{detail:'do not expose'}]},{status:401});
  if(block)return Response.json({errors:[]},{status:429,headers:{'retry-after':'120'}});
  const version=record('appStoreVersions','v1',{platform:'IOS',versionString:'2.1.2',appVersionState:state,createdDate:'2026-12-02T01:58:05Z'});
  const old=record('appStoreVersions','v0',{platform:'IOS',versionString:'2.0.0',appVersionState:'READY_FOR_DISTRIBUTION',createdDate:'2026-10-21T07:58:05Z'});
  const mac=record('appStoreVersions','v3',{platform:'MAC_OS',versionString:'1.1.6',appVersionState:'WAITING_FOR_REVIEW',createdDate:'2026-12-03T05:44:10Z'});
  const purchase=record('inAppPurchaseVersions','iv',{version:3,state:'REJECTED'});
  switch(parsed.pathname){
    case '/v1/apps':
      return response([record('apps','122',{name:'测试星球',bundleId:'com.example.t1'},{
        appStoreVersions:{data:[version,old,mac].map(({type,id})=>({type,id}))}})],[version,old,mac]);
    case '/v1/apps/122/reviewSubmissions':
      return response([record('reviewSubmissions','s',{state:'UNRESOLVED_ISSUES',platform:'IOS',submittedDate:'2026-12-02T03:58:05Z'},
        {appStoreVersionForReview:rel('appStoreVersions','v1')})],[version]);
    case '/v1/reviewSubmissions/s/items':
      return response([record('reviewSubmissionItems','i',{state:'REJECTED'},{inAppPurchaseVersion:rel('inAppPurchaseVersions','iv')})],[purchase]);
    case '/v1/apps/122/inAppPurchasesV2':
      return response([record('inAppPurchases','p',{name:'月度会员测试',productId:'example.month',state:'APPROVED'},
        {versions:{data:[{id:'iv',type:'inAppPurchaseVersions'}]}})],[purchase]);
    case '/v1/builds':
      return response([record('builds','b',{version:'9',uploadedDate:'2026-12-02T01:00:00Z'},
        {preReleaseVersion:rel('preReleaseVersions','r'),betaAppReviewSubmission:rel('betaAppReviewSubmissions','bs')})],
        [record('preReleaseVersions','r',{version:'2.1.2',platform:'IOS'}),record('betaAppReviewSubmissions','bs',{betaReviewState:'APPROVED',submittedDate:'2026-12-02T01:58:05Z'})]);
    default:throw Error('Unregistered mock');
  }
}
(async()=>{
 const worker=(await import('../dist/server/index.js')).default;
 const b=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 const realFetch=global.fetch;
 const srv=createServer(async(req,res)=>{
   try{
     const buffers=[];for await(const x of req)buffers.push(x);
     const body=Buffer.concat(buffers).toString();
     if(body){
       received++;
       assert(!body.includes('PRIVATE KEY'));assert(!body.includes(key.split('\n')[1]));
       assert.equal(req.url,'/api/apple');
       assert.deepEqual(Object.keys(JSON.parse(body)).sort(),['action','cursor','id','token']);
     }
     const response=await worker.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,body:body||undefined}));
     res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
   }catch(err){oops.push(err.message);res.writeHead(500);res.end()}
 });
 try{
   global.fetch=async(url,opts)=>{try{return apple(url,opts)}catch(err){oops.push(err.message);throw err}};
   srv.listen(0,'127.0.0.1');await once(srv,'listening');
   const base='http://127.0.0.1:'+srv.address().port;
   const page=await b.newPage({viewport:{width:1420,height:960}});
   page.setDefaultTimeout(3500);
   page.on('pageerror',err=>oops.push(err.message));
   page.on('console',msg=>{if(msg.type()==='error'&&!msg.text().startsWith('Failed to load resource:'))oops.push(msg.text().slice(0,120))});
   const $=s=>page.locator(s).first(),when=async s=>$(s).waitFor({state:'visible'});
   await page.goto(base);await when('.select-row');
   assert.equal(await page.locator('.select-row').count(),8);assert.equal(received,0);
   await $('#account').click();await when('.key-guide');await $('[data-connect]').click();
   await when('#issuer');
   assert.equal(await $('.issuer-title').evaluate(el=>getComputedStyle(el).display),'flex');
   await $('#p8').setInputFiles({...fixture,buffer:Buffer.alloc(0)});
   await $('#issuer').fill('12345678-1234-1234-1234-123456789abc');
   await $('#keys .submit').click();await when('#formError');
   assert.match(await $('#formError').textContent(),/文件为空/);
   assert.equal(received,0);
   const appleDer=Buffer.concat([Buffer.from('308193020100301306072a8648ce3d020106082a8648ce3d0301070479','hex'),
     privateKey.export({type:'sec1',format:'der'})]);
   const applePem=['-----BEGIN PRIVATE KEY-----',...appleDer.toString('base64').match(/.{1,64}/g),'-----END PRIVATE KEY-----',''].join('\n');
   await $('#p8').setInputFiles({...fixture,buffer:Buffer.from(applePem)});
   assert.equal(await $('#kid').inputValue(),'ABCD123456');
   reject=true;await $('#keys .submit').click();await when('#formError');
   assert.match(await $('#formError').textContent(),/鉴权/);
   assert(!/do not expose/.test(await page.content()));
   reject=false;await $('#keys .submit').click();await when('#versionPick');
   assert.equal(await page.locator('.select-row').count(),2);
   assert(!await $('#sample').isVisible());
   assert.equal(await $('.app-cell b').textContent(),'测试星球');
   assert.equal(await $('.stat.all b').textContent(),'1');
   await $('#versionPick').selectOption('v0');assert.match(await $('#detail').textContent(),/可分发/);
   await $('#versionPick').selectOption('v1');await $('[data-tab=items]').click();
   await when('#nestedData .item');assert.match(await $('#nestedData').textContent(),/月度会员测试/);
   await $('[data-tab=purchases]').click();await when('#nestedData .item');assert.match(await $('#nestedData').textContent(),/已批准/);
   await $('[data-tab=beta]').click();await when('#nestedData .item');assert.match(await $('#nestedData').textContent(),/2\.1\.2 \(9\)/);
   await $('.table-row .star').click();
   await $('#platform').selectOption('MAC_OS');assert.equal(await page.locator('.select-row').count(),1);
   await $('#query').fill('没有结果');await $('[data-reset]').click();
   await $('#theme').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
   await $('#auto').selectOption('10');await page.reload();await when('#versionPick');
   await page.waitForFunction(()=>!document.querySelector('#refresh').disabled);
   assert.equal(await $('#auto').inputValue(),'10');assert(await $('.table-row .star.on').isVisible());
   state='PENDING_DEVELOPER_RELEASE';await $('#refresh').click();
   await page.waitForFunction(()=>document.querySelector('#table')?.innerText.includes('待手动发布'));
   await $('#navEvents').click();await when('.event-row');
   assert.match(await $('.event-row').textContent(),/审核中.*待手动发布/);
   await $('.event-row').click();await when('#versionPick');
   for(const width of [1440,1200,1070,1024,768,600,414,390,360,320]){
     await page.setViewportSize({width,height:780});await page.waitForTimeout(70);
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);
   }
   await $('.select-row').click();await when('#sheet[open]');await $('[data-tab=items]').click();await when('#nestedData .item');
   await $('.close-detail').click();
   await $('#account').click();await $('#forget').click();await $('#erase').click();await when('#sample');
   await page.reload();await when('#sample');await when('.select-row');assert.equal(await page.locator('.select-row').count(),8);
   await $('#refresh').click();await $('input[value=personal]').check();
   assert(!await $('#issuer').isVisible());await $('#remember').uncheck();
   await $('#p8').setInputFiles(fixture);await $('#keys .submit').click();await page.waitForFunction(()=>!!document.querySelector('.select-row')?.innerText.includes('测试星球'));
   assert(personal>=2);
   block=true;await $('#refresh').click();await when('#notice');assert.match(await $('#notice').textContent(),/频率/);
   const calls=received;await $('#refresh').click();await page.waitForTimeout(100);
   assert.equal(received,calls);
   await page.reload();await when('#sample');await when('.select-row');
   assert.equal(received,requests);assert.deepEqual(oops,[]);
   console.log('PASS Chrome: '+requests+' scoped Apple GETs verified with mock responses, '+urls.size+' endpoint paths, 10 widths, team/personal, auto reconnect, erase, filters, tabs, 401 + 429.');
 }finally{
   global.fetch=realFetch;await b.close();srv.close();
   if(oops.length)console.log('Issues:',oops.length);
 }
})().catch(err=>{console.error(err.message.slice(0,650));process.exitCode=1});
