import {appleRequest} from './queries.mjs';

function base64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
const encoder=new TextEncoder();
const part=value=>base64url(encoder.encode(JSON.stringify(value)));

export function idFromFile(name) {
  return /(?:^|_)([A-Z0-9]{10})\.p8$/i.exec(name)?.[1].toUpperCase() || '';
}
export async function importAccount({issuer='',kid,pem}) {
  if(!globalThis.crypto?.subtle)throw Error('请使用 HTTPS 网址或在本机 localhost 打开。');
  kid=kid.trim().toUpperCase();
  issuer=issuer.trim();
  if(!/^[A-Z0-9]{10}$/.test(kid))throw Error('Key ID 应为 10 位字母或数字。');
  if(issuer&&!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(issuer))throw Error('请填写完整的 Issuer ID。个人密钥无需此字段。');
  let buffer;
  try{
    const data=/^-----BEGIN PRIVATE KEY-----\s+([a-zA-Z0-9+/=\s]+)-----END PRIVATE KEY-----$/.exec(pem.trim());
    if(!data)throw Error();
    buffer=Uint8Array.from(atob(data[1].replace(/\s+/g,'')),c=>c.charCodeAt(0));
    const key=await crypto.subtle.importKey('pkcs8',buffer,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
    return {key,kid,issuer};
  }catch{throw Error('无法读取文件，请选择 App Store Connect API 的 .p8 私钥。')}
  finally{buffer?.fill(0)}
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
