import {signedRequest} from './keys.mjs';
import {itemFields} from './queries.mjs';

export class ReadError extends Error{
  constructor(status,body={}){
    const hints={
      0:'无法连接查询服务，请检查网络后重试。',
      400:'Apple 未接受查询参数，请稍后重试。',
      401:body.error==='token'?'设备时间偏差过大，请启用自动校时。':'Apple 鉴权失败。请检查密钥类型、Key ID、Issuer ID 和设备时间。',
      403:body.error==='origin'?'请从看板的原始网址打开页面。':'当前密钥无权查看这部分数据，请检查 App 访问权限。',
      404:'Apple 未找到该项目，可能已被移除。',
      429:'Apple 限制了请求频率，请稍后重试。',
      502:'暂时无法取得 Apple 的响应，请稍后再试。',
      504:'Apple 响应超时，请稍后再试。',
    };
    super(hints[status]||'查询未完成，请稍后重新加载。');
    this.status=status;this.retryAfter=Number(body.retryAfter)||60;
  }
}

const ref=(node,name)=>node.relationships?.[name]?.data;
const group=(data,type)=>new Map(data.filter(x=>x.type===type).map(x=>[x.id,x]));
const flat=(r)=>({id:r.id,...r.attributes});
const stamp=s=>Date.parse(s)||0;
const chronological=(a,b)=>stamp(b.submittedDate)-stamp(a.submittedDate);
const iconUrl=(template)=>{
  try {
    if(!template)return '';
    const url=new URL(template.replaceAll('{w}','128').replaceAll('{h}','128').replaceAll('{f}','png'));
    return url.protocol==='https:' && url.hostname.endsWith('.mzstatic.com') && !url.username && !url.password ? url.href : '';
  }catch{return ''}
};
function appFrom(raw,versions,icons){
  const refs=ref(raw,'appStoreVersions');
  const list=(refs||[]).map(o=>versions.get(o.id)).filter(Boolean).map(flat);
  const count=raw.relationships?.appStoreVersions?.meta?.paging?.total;
  return {...flat(raw),icon:iconUrl(icons.get(ref(raw,'appStoreIcon')?.id)?.attributes?.iconAsset?.templateUrl),
    needsVersions:!refs || refs.length!==list.length || list.length>=20 || count>list.length,
    versions:list,submissions:[],issues:[]};
}

export function createClient(account,transport=fetch) {
  let limitedUntil=0;
  const abort=new AbortController();
  async function page(action,id='',cursor=''){
    if(Date.now()<limitedUntil)throw new ReadError(429,{retryAfter:Math.ceil((limitedUntil-Date.now())/1000)});
    const signed=await signedRequest(account,action,id,cursor);
    let response,body;
    const timed=new AbortController();
    const cancel=()=>timed.abort();
    if(abort.signal.aborted)cancel();
    abort.signal.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(cancel,25000);
    try {
      response=await transport('/api/apple',{method:'POST',cache:'no-store',redirect:'error',
        headers:{'Content-Type':'application/json','X-ReviewWatch':'1'},
        body:JSON.stringify(signed),signal:timed.signal});
      body=await response.json();
    }catch{throw new ReadError(timed.signal.aborted?504:0)}
    finally{clearTimeout(timer);abort.signal.removeEventListener('abort',cancel)}
    if(!response.ok) {
      const err=new ReadError(response.status,body);
      if(response.status===429)limitedUntil=Date.now()+err.retryAfter*1000;
      throw err;
    }
    if(!Array.isArray(body.data))throw new ReadError(502);
    return body;
  }
  async function all(action,id) {
    const data=[],included=[],seen=new Set();let cursor='';
    do {
      if(seen.has(cursor))throw new ReadError(502);
      seen.add(cursor);
      const r=await page(action,id,cursor);
      data.push(...r.data);included.push(...(r.included||[]));cursor=r.cursor;
    }while(cursor);
    return {data,included};
  }

  async function board() {
    let list;
    try{list=await all('apps')}
    catch(e){
      if(![400,403].includes(e.status))throw e;
      list=await all('names');
    }
    const versions=group(list.included,'appStoreVersions'),icons=group(list.included,'buildIcons');
    const apps=list.data.map(r=>appFrom(r,versions,icons));
    let index=0;
    // Limit fan-out across large accounts. Partial permissions never turn into invented states.
    const worker=async()=>{
      while(index<apps.length&&!abort.signal.aborted){
        const app=apps[index++];
        if(app.needsVersions){
          try {app.versions=(await all('versions',app.id)).data.map(flat)}
          catch(e) {if(e.status===401)throw e;if(e.status===403)app.restricted=true;app.issues.push('版本列表未完整读取。'+e.message)}
        }
        try{
          const submissions=await all('submissions',app.id);
          const included=group(submissions.included,'appStoreVersions');
          app.submissions=submissions.data.map(s=>{
            const versionId=ref(s,'appStoreVersionForReview')?.id;
            return {...flat(s),versionId,version:included.get(versionId)?.attributes?.versionString};
          }).sort(chronological);
        }catch(e){if(e.status===401)throw e;if(e.status===403)app.restricted=true;app.issues.push('提交信息未同步。'+e.message)}
      }
    };
    await Promise.all(Array.from({length:Math.min(apps.length,3)},()=>worker()));
    return apps;
  }

  async function purchases(appId){
    const r=await all('purchases',appId),versions=group(r.included,'inAppPurchaseVersions');
    return r.data.map(p=>({...flat(p),versions:(ref(p,'versions')||[]).map(v=>versions.get(v.id)).filter(Boolean).map(flat)
      .sort((a,b)=>b.version-a.version)}));
  }
  async function items(submissionId) {
    const r=await all('items',submissionId);
    return r.data.map(item=>{
      const kind=itemFields.find(key=>ref(item,key)?.id);
      const rel=ref(item,kind);
      const info=rel && r.included.find(n=>n.id===rel.id && n.type===rel.type);
      return {...flat(item),kind,refId:rel?.id,version:info?.attributes?.versionString??info?.attributes?.version,
        purchaseId:info?ref(info,'inAppPurchase')?.id:null,title:info?.attributes?.referenceName,
        relatedState:info?.attributes?.state};
    });
  }
  async function beta(appId,cursor='') {
    const r=await page('beta',appId,cursor);
    const submissions=group(r.included,'betaAppReviewSubmissions'),versions=group(r.included,'preReleaseVersions');
    const data=r.data.map(b=>{
      const review=submissions.get(ref(b,'betaAppReviewSubmission')?.id)?.attributes;
      const release=versions.get(ref(b,'preReleaseVersion')?.id)?.attributes;
      return {id:b.id,number:b.attributes.version,uploadedDate:b.attributes.uploadedDate,
        platform:release?.platform,version:release?.version,...review};
    });
    return {data,cursor:r.cursor};
  }
  return {board,purchases,items,beta,close:()=>abort.abort(),get retryAt(){return limitedUntil}};
}
