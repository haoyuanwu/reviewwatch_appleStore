import {appleRequest} from './queries.mjs';

function base64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
const encoder=new TextEncoder();
const part=value=>base64url(encoder.encode(JSON.stringify(value)));

export function idFromFile(name) {
  return /(?:^|_)([A-Z0-9]{10})\.p8$/i.exec(name)?.[1].toUpperCase() || '';
}
// Some Apple PKCS#8 files repeat prime256v1 in ECPrivateKey.parameters [0].
// WebKit rejects that layout. Match the complete P-256 DER envelope before
// removing only the redundant OID, keeping both the scalar and point intact.
const p256Oid=[0x06,0x08,0x2a,0x86,0x48,0xce,0x3d,0x03,0x01,0x07];
const params=[0xa0,p256Oid.length,...p256Oid];
const publicPoint=[0xa1,0x44,0x03,0x42,0x00,0x04];
function p256Header(extra){
  return [
    0x30,0x81,0x87+extra,0x02,0x01,0x00,
    0x30,0x13,0x06,0x07,0x2a,0x86,0x48,0xce,0x3d,0x02,0x01,...p256Oid,
    0x04,0x6d+extra,0x30,0x6b+extra,0x02,0x01,0x01,0x04,0x20,
  ];
}
function normalizeP256(bytes){
  const matches=(offset,part)=>part.every((v,i)=>bytes[offset+i]===v);
  const header=p256Header(params.length);
  const afterScalar=header.length+32;
  const pointOffset=afterScalar+params.length;
  if(bytes.length!==pointOffset+publicPoint.length+64 ||
      !matches(0,header) || !matches(pointOffset,publicPoint))return bytes;
  if(!matches(afterScalar,params))throw Error('私钥中的曲线参数不一致，请选择 Apple 下载的原始 .p8 文件。');
  bytes.set(p256Header(0));
  bytes.copyWithin(afterScalar,pointOffset);
  return bytes.subarray(0,bytes.length-params.length);
}

export async function importAccount({issuer='',kid,pem}) {
  if(!globalThis.crypto?.subtle)throw Error('请使用 HTTPS 网址或在本机 localhost 打开。');
  kid=kid.trim().toUpperCase();
  issuer=issuer.trim();
  if(!/^[A-Z0-9]{10}$/.test(kid))throw Error('Key ID 应为 10 位字母或数字。');
  if(issuer&&!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(issuer))throw Error('请填写完整的 Issuer ID。个人密钥无需此字段。');
  const data=/^-----BEGIN PRIVATE KEY-----\s+([a-zA-Z0-9+/=\s]+)-----END PRIVATE KEY-----$/.exec(pem.trim());
  if(!data)throw Error('无法读取私钥格式，请选择从 App Store Connect 下载的原始 .p8 文件。');
  let buffer;
  try{
    buffer=Uint8Array.from(atob(data[1].replace(/\s+/g,'')),c=>c.charCodeAt(0));
  }catch{throw Error('私钥内容不完整，请重新选择原始 .p8 文件。')}
  try{
    const der=normalizeP256(buffer);
    const key=await crypto.subtle.importKey('pkcs8',der,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
    return {key,kid,issuer};
  }catch(err){
    if(err.name==='NotSupportedError')throw Error('此浏览器不支持 P-256 密钥，请更新浏览器后重试。');
    if(err.name==='DataError'||err.name==='OperationError')throw Error('浏览器无法导入这把密钥，请确认它是 App Store Connect API 的 P-256 私钥。');
    throw err;
  }finally{buffer.fill(0)}
}

export async function signedRequest(account,action,id='',cursor='') {
  const now=Math.floor(Date.now()/1000);
  const header=part({alg:'ES256',kid:account.kid,typ:'JWT'});
  const body=part({...(account.issuer?{iss:account.issuer}:{sub:'user'}),iat:now-5,exp:now+115,
    aud:'appstoreconnect-v1',scope:['GET '+appleRequest(action,id,cursor)]});
  const input=header+'.'+body;
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},account.key,encoder.encode(input));
  return {action,id,cursor,token:input+'.'+base64url(signature)};
}

// CryptoKey is stored by structured clone, never PEM text or a plaintext localStorage secret.
function vault(mode,fn) {
  return new Promise((resolve,reject)=>{
    const dbRequest=indexedDB.open('reviewwatch-device-v1',1);
    dbRequest.onupgradeneeded=()=>dbRequest.result.createObjectStore('device');
    dbRequest.onerror=()=>reject(dbRequest.error);
    dbRequest.onblocked=()=>reject(Error('blocked'));
    dbRequest.onsuccess=()=>{
      const db=dbRequest.result;
      try{
        const tx=db.transaction('device',mode);
        const result=fn(tx.objectStore('device'));
        tx.oncomplete=()=>{db.close();resolve(result?.result)};
        tx.onabort=()=>{db.close();reject(tx.error)};
      }catch(e){db.close();reject(e)}
    };
  });
}
export const savedAccount=()=>vault('readonly',s=>s.get('account'));
export const saveAccount=(account)=>vault('readwrite',s=>{s.clear();return s.put(account,'account')});
export const forget=()=>vault('readwrite',s=>s.clear());
export const savedBoard=()=>vault('readonly',s=>s.get('board'));
export const saveBoard=(account,state)=>vault('readwrite',s=>{
  const current=s.get('account');
  current.onsuccess=()=>{
    // A tab left open before logout must not recreate a deleted cache.
    if (current.result?.slot===account.slot) s.put(state,'board');
  };
});
