import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { Readable } from 'node:stream';
import { watch } from 'node:fs';
import { bundle } from './scripts/build.mjs';

const port=Number(process.env.PORT||4180);
const host=process.env.HOST||'127.0.0.1';
const external=process.env.SITE_ORIGIN && new URL(process.env.SITE_ORIGIN);
if(external && external.protocol!=='https:') throw Error('SITE_ORIGIN 必须是独立的 HTTPS 站点地址。');
if(host!=='127.0.0.1'&&host!=='localhost'&&!external)throw Error('非本机部署请先配置 HTTPS 反向代理和 SITE_ORIGIN。');
const dev=process.argv.includes('--dev');
if(dev&&external)throw Error('请仅在本机预览。');
let worker;
async function rebuild(){
  await bundle();
  worker=(await import('./dist/server/index.js?v='+Date.now())).default;
}
await rebuild();
if(dev){
  let timer;
  for(const folder of ['src','worker'])watch(new URL('./'+folder,import.meta.url),()=>{
    clearTimeout(timer);timer=setTimeout(()=>rebuild().catch(()=>console.error('预览构建失败')),120);
  });
}
createServer(async(req,res)=>{
  try{
    const allowed=external?[external.host]:['localhost:'+port,'127.0.0.1:'+port];
    if(!allowed.includes(req.headers.host)||!req.url.startsWith('/')||req.url.startsWith('//')){
      res.writeHead(403);res.end();return;
    }
    const origin=external?.origin||'http://'+req.headers.host;
    const headers=new Headers();
    for(const key of ['content-length','content-type','origin','sec-fetch-site','x-reviewwatch']){
      if(req.headers[key])headers.set(key,req.headers[key]);
    }
    const opts={method:req.method,headers};
    if(!['GET','HEAD'].includes(req.method)){
      opts.body=Readable.toWeb(req);opts.duplex='half';
    }
    const result=await worker.fetch(new Request(origin+req.url,opts));
    res.writeHead(result.status,Object.fromEntries(result.headers.entries()));
    res.end(Buffer.from(await result.arrayBuffer()));
  }catch{if(!res.headersSent)res.writeHead(500);res.end()}
}).listen(port,host,()=>{
  const url=external?.origin||'http://'+host+':'+port;
  console.log('ReviewWatch '+url);
  if(process.argv.includes('--open') && process.platform==='darwin' && !external)execFile('open',[url]);
});
