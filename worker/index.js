import {appleRequest} from '../src/queries.mjs';

const assets = /* __BUILT_ASSETS__ */ {};
const common = {
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Referrer-Policy':'no-referrer',
  'Cross-Origin-Resource-Policy':'same-origin',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https://*.mzstatic.com data:; connect-src 'self'; font-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'none'; manifest-src 'self'",
  'Cache-Control':'no-store',
};
const json=(body,status=200,headers={})=>Response.json(body,{status,headers:{...common,...headers}});

async function boundedBody(request) {
  const limit=12000;
  if (Number(request.headers.get('content-length'))>limit || !request.body) throw Error();
  const reader=request.body.getReader();
  const buffer=new Uint8Array(limit); let pos=0;
  for (;;) {
    const {value,done}=await reader.read();
    if (done) break;
    if (pos+value.byteLength>limit) { await reader.cancel(); throw Error(); }
    buffer.set(value,pos); pos+=value.length;
  }
  return JSON.parse(new TextDecoder().decode(buffer.subarray(0,pos)));
}

function decodePart(part) {
  const base64=part.replaceAll('-','+').replaceAll('_','/');
  return JSON.parse(atob(base64.padEnd(Math.ceil(base64.length/4)*4,'=')));
}
// Apple verifies the signature and authorizes each request. These are additional
// client safety checks, not a replacement for Apple's signature verification.
export function isNarrowToken(token,path,now=Date.now()/1000) {
  try {
    if(typeof token!=='string'|| token.length>7500 || !/^[\w-]+\.[\w-]+\.[\w-]{86}$/.test(token)) return false;
    const [header,body]=token.split('.',2).map(decodePart);
    return header.alg==='ES256' && header.typ==='JWT' && /^[A-Z0-9]{10}$/.test(header.kid) &&
      body.aud==='appstoreconnect-v1' && (body.sub==='user'||typeof body.iss==='string') &&
      Array.isArray(body.scope) && body.scope.length===1 && body.scope[0]==='GET '+path &&
      Number.isInteger(body.iat) && Number.isInteger(body.exp) && body.iat<=now+60 &&
      body.exp>now-5 && body.exp>body.iat && body.exp-body.iat<=150;
  } catch {return false}
}

async function relay(request) {
  const u=new URL(request.url);
  if(request.method!=='POST')return json({error:'method'},405,{Allow:'POST'});
  if(u.search || request.headers.get('X-ReviewWatch')!=='1' ||
     !/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||'') ||
     (request.headers.has('origin') && request.headers.get('origin')!==u.origin) ||
     (request.headers.has('sec-fetch-site') && request.headers.get('sec-fetch-site')!=='same-origin')) {
    return json({error:'origin'},403);
  }
  let path,token;
  try {
    const body=await boundedBody(request);
    path=appleRequest(body.action,body.id,body.cursor);
    token=body.token;
    if(!isNarrowToken(token,path))return json({error:'token'},401);
  } catch {return json({error:'request'},400)}
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),18000);
  try {
    const res=await fetch('https://api.appstoreconnect.apple.com'+path,{
      method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},
      redirect:'error',signal:controller.signal,
    });
    if(!res.ok) {
      const wait=res.headers.get('Retry-After');
      const retryAfter=wait && /^\d+$/.test(wait) ? Number(wait) : Math.ceil((Date.parse(wait)-Date.now())/1000);
      const seconds=Number.isFinite(retryAfter) ? Math.max(1,retryAfter) : 60;
      return json({error:'apple',...(res.status===429?{retryAfter:seconds}:{})},res.status===429?429:
        [400,401,403,404,409,422].includes(res.status)?res.status:502,
        res.status===429?{'Retry-After':String(seconds)}:{});
    }
    const payload=await res.json();
    if(!Array.isArray(payload.data))throw Error('Unexpected data');
    let cursor='';
    if(payload.links?.next) {
      const next=new URL(payload.links.next);
      cursor=next.searchParams.get('cursor');
      if(!cursor || next.origin!=='https://api.appstoreconnect.apple.com' ||
          next.pathname!==path.split('?')[0])throw Error('Invalid pagination');
    }
    return json({data:payload.data,included:payload.included||[],cursor});
  } catch {return json({error:controller.signal.aborted?'timeout':'upstream'},controller.signal.aborted?504:502)}
  finally {clearTimeout(timer)}
}
export default {
  async fetch(request) {
    const {pathname}=new URL(request.url);
    if(pathname==='/api/apple')return relay(request);
    if(!['GET','HEAD'].includes(request.method))return json({error:'method'},405);
    const asset=Object.hasOwn(assets,pathname)?assets[pathname]:null;
    if(!asset)return json({error:'missing'},404);
    const [type,data]=asset;
    return new Response(request.method==='HEAD'?null:data,{headers:{...common,'Content-Type':type}});
  }
};
