import {icon,esc as e} from './art.mjs';
import {idFromFile,importAccount,savedAccount,saveAccount,savedBoard,saveBoard,forget} from './keys.mjs';
import {createClient} from './apple.mjs';
import {groups,platforms,makeRows,visibleRows,observe,shortTime,displayDate} from './model.mjs';
import {summary,table,detail,eventsList,empty,nestedData,retry} from './view.mjs';
import {makeDemo} from './demo.mjs';

const $=s=>document.querySelector(s);
const listen=(id,ev,fn)=>$(id).addEventListener(ev,fn);
const mobile=matchMedia('(max-width: 1030px)');
const sheet=$('#sheet'),panel=$('#detail'),modal=$('#modal');
const get=(key,backup)=>{try{return localStorage.getItem('rw:'+key)??backup}catch{return backup}};
const set=(key,v)=>{try{localStorage.setItem('rw:'+key,v)}catch{}};
const defaults=()=>({query:'',group:'',platform:'',sort:'default',favorite:false});
let account,client,apps=[],rows=[],history=[],stars=new Set(),filters=defaults();
let selected,tab='overview',selectedSub,selectedVersion,timestamp,busy=false,retained=false;
let detailCache=new Map(),renderId=0,refreshTimer,toastTimer,error='',storageWarning='';
let serial=0,connecting=null;
let eventMode=location.hash==='#events';
const chan=typeof BroadcastChannel==='function'?new BroadcastChannel('reviewwatch-access'):null;
if(chan)chan.onmessage=event=>{
  if(event.data==='changed'&&account) {dismiss();demo();toast('另一页面已更新授权，请重新打开看板。')}
};
const notifyUpdate=()=>chan?.postMessage('changed');
function toast(message){
  clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').hidden=false;
  toastTimer=setTimeout(()=>$('#toast').hidden=true,3400);
}
function changeTheme(dark){
  document.documentElement.dataset.theme=dark?'dark':'light';
  $('#theme').innerHTML=icon(dark?'sun':'moon',20);
  const label=dark?'切换浅色模式':'切换深色模式';
  $('#theme').setAttribute('aria-label',label);$('#theme').title=label;
  $('meta[name=theme-color]').content=dark?'#11131e':'#f6f7fb';
}
changeTheme(get('theme',matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')==='dark');
listen('#theme','click',()=>{changeTheme(document.documentElement.dataset.theme!=='dark');set('theme',document.documentElement.dataset.theme)});
document.addEventListener('error',ev=>{if(ev.target?.matches?.('.app-icon img'))ev.target.remove()},true);
function decorate(){
  $('#navBoard').insertAdjacentHTML('afterbegin',icon('grid',17));$('#navEvents').insertAdjacentHTML('afterbegin',icon('history',18));
  $('#sample').insertAdjacentHTML('afterbegin',icon('flask',14));$('#about').insertAdjacentHTML('afterbegin',icon('help',15));
  $('#onlyStars').innerHTML=icon('star');$('.search').insertAdjacentHTML('afterbegin',icon('search'));
  $('#sortWrap').insertAdjacentHTML('afterbegin',icon('sort',20));
  for(const id of ['#platformWrap','#autoWrap'])$(id).insertAdjacentHTML('beforeend',icon('down',15));
  const interval=get('interval','15');
  $('#auto').value=['0','10','15','30'].includes(interval)?interval:'15';
}
decorate();

const closeSheet=()=>{if(sheet.open)sheet.close()};
function dismiss(){if(modal.open)modal.close();closeSheet()}
function stop(){
  clearTimeout(refreshTimer);++serial;client?.close();busy=false;detailCache.clear();
  selected=selectedVersion=selectedSub=undefined;tab='overview';timestamp=null;
  filters=defaults();error='';storageWarning='';stars=new Set();history=[];apps=[];rows=[];
}
function demo(){
  stop();account=null;retained=false;
  const sample=makeDemo();
  apps=sample.apps;history=sample.history;client=sample.client;
  try{stars=new Set(JSON.parse(get('demoStars','["sample-0","sample-1"]')))}catch{}
  rows=makeRows(apps);timestamp=new Date().toISOString();selected=rows[0].key;render();schedule();
}
function record(){
  if(!retained||!account)return;
  const snapshot={slot:account.slot,apps,history,timestamp,stars:[...stars]};
  saveBoard(account,snapshot).catch(()=>{storageWarning='此浏览器未能保存最近的看板，下次打开将重新同步。';header()});
}
function updateData(data){
  const old=new Map(apps.map(a=>[a.id,a]));
  for(const app of data){
    const previous=old.get(app.id);
    if(!app.issues.length||!previous||app.restricted)continue;
    if(app.issues.some(s=>s.startsWith('提交信息'))&&previous.submissions.length){
      app.submissions=previous.submissions;app.issues.push('提交时间来自上次成功同步。');
    }
    if(app.issues.some(s=>s.startsWith('版本列表'))&&previous.versions.length&&!app.versions.length){
      app.versions=previous.versions;app.issues.push('版本状态来自上次成功同步。');
    }
  }
  apps=data;rows=makeRows(apps);timestamp=new Date().toISOString();
  history=observe(rows,history,timestamp);
  detailCache.clear();record();
}
function schedule(){
  clearTimeout(refreshTimer);
  const minutes=Number($('#auto').value);
  if(!minutes||document.hidden||!account||busy)return;
  refreshTimer=setTimeout(()=>refresh(false),Math.max(600,minutes*60000,client.retryAt-Date.now()+1000));
}
async function refresh(manual){
  if(busy||!client)return;
  if(!account){if(manual)connect();return}
  if(client.retryAt>Date.now()){
    if(manual)toast('请求受限，请在 '+shortTime(client.retryAt)+' 后重试。');
    schedule();return;
  }
  busy=true;const ticket=serial;header();
  if(!rows.length)render();
  try{
    const result=await client.board();
    if(ticket!==serial)return;
    error='';updateData(result);
    if(manual)toast(apps.some(a=>a.issues.length)?'已同步可读取的数据':'已同步 App Store Connect');
  }catch(err){
    if(ticket!==serial)return;
    if([401,403].includes(err.status)){
      apps=[];rows=[];history=[];timestamp=null;detailCache.clear();record();
    }
    error=err.message+(rows.length?' 当前显示最近一次成功同步的数据。':'');
  }finally{
    if(ticket===serial){busy=false;render();schedule()}
  }
}
function visibility(){
  if(document.hidden){clearTimeout(refreshTimer);return}
  if(!client)return;
  const mins=Number($('#auto').value);
  if(account&&mins&&(!timestamp||Date.now()-Date.parse(timestamp)>=mins*60000))refresh(false);
  else{schedule();header()}
}
document.addEventListener('visibilitychange',visibility);
window.addEventListener('online',visibility);
listen('#refresh','click',()=>refresh(true));
listen('#auto','change',()=>{set('interval',$('#auto').value);header();schedule()});
function header(){
  const auto=$('#auto');
  $('#autoText').innerHTML=icon('clock',16)+e(auto.selectedOptions[0].textContent);
  $('#autoWrap').hidden=!account;
  $('#updated').textContent=busy?'正在同步…':timestamp?(account?'同步于 ':'示例时间 ')+
    (account&&Date.now()-Date.parse(timestamp)>86400000?displayDate(timestamp):shortTime(timestamp)):'尚未同步';
  $('#refresh').classList.toggle('spinning',busy);$('#refresh').disabled=busy;
  $('#refresh').innerHTML=account?icon('refresh',17)+'刷新':icon('plug',18)+'接入账号';
  $('#sample').hidden=!!account;
  $('#account').innerHTML=account?icon('user',17)+`<span>•••• ${e(account.kid.slice(-4))}</span>`:icon('key',17)+'<span>获取密钥</span>';
  $('#account').title=account?'管理当前授权':'查看获取个人或团队 API 密钥的方法';
  $('#source').textContent=account?(retained?'仅此浏览器已记住授权':'仅当前页面已授权'):'正在展示示例数据，接入账号后查看真实审核状态';
  const failures=apps.filter(a=>a.issues?.length).length;
  const warning=error||storageWarning||(failures?`${failures} 个应用的部分数据未同步，点击应用查看详情。`:'');
  $('#notice').hidden=!warning;
  $('#notice').innerHTML=warning?icon('alert')+'<span>'+e(warning)+'</span>':'';
  $('#navBoard').setAttribute('aria-current',eventMode?'false':'page');
  $('#navEvents').setAttribute('aria-current',eventMode?'page':'false');
  $('h1').textContent=eventMode?'变更记录':'审核总览';
}
function selectKey(key){
  if(key!==selected){selected=key;selectedSub=selectedVersion=undefined;tab='overview'}
}
function render(){
  header();
  const view=visibleRows(rows,filters,stars);
  if(!view.some(r=>r.key===selected))selectKey(view[0]?.key);
  $('#summary').hidden=eventMode;
  if(!eventMode)$('#summary').innerHTML=summary(rows,filters.group);
  $('#layout').classList.toggle('events',eventMode);
  $('#platform').value=filters.platform;
  $('#platformText').innerHTML=icon('devices',17)+e(platforms[filters.platform]||'全部平台');
  $('#platformWrap').classList.toggle('chosen',!!filters.platform);
  if($('#query').value!==filters.query)$('#query').value=filters.query;
  $('#onlyStars').setAttribute('aria-pressed',String(filters.favorite));
  $('#sort').value=filters.sort;
  $('#sortWrap').title='排序 · '+$('#sort').selectedOptions[0].textContent;
  $('#sortWrap').classList.toggle('chosen',filters.sort!=='default');
  const chips=[];
  if(filters.group)chips.push(groups.find(([id])=>id===filters.group)?.[1]||'其他');
  if(filters.favorite)chips.push('已关注');
  $('#filterLabel').hidden=!chips.length;
  $('#filterLabel').innerHTML=chips.length?`<span>${chips.join(' · ')}</span><button data-reset>清除筛选 ${icon('close',14)}</button>`:'';
  const btn='<button class="btn" data-reset>清除筛选</button>';
  $('#table').innerHTML=!view.length?
    rows.length?empty('没有符合条件的应用',filters.favorite?'点击应用旁的星标即可关注。':'换个搜索词或清除筛选后再试。',btn):
    busy?empty('正在读取应用列表','正在从 App Store Connect 获取审核状态。','','refresh'):
    error?empty('同步失败','请检查连接与密钥设置后重试。','<button class="btn" data-connect>检查配置</button>','alert'):
    empty('没有可见的应用','请确认此密钥可以访问目标 App。','<button class="btn" data-connect>检查配置</button>','layers'):
    eventMode?eventsList(view,history):table(view,selected,stars);
  $('#count').textContent=`共 ${new Set(view.map(r=>r.app.id)).size} 个应用 · ${view.length} 个平台版本`;
  $('#slot').hidden=!selected||eventMode;
  $('#layout').classList.toggle('wide',eventMode||!selected);
  showDetail();
}
function cacheRead(key,read){
  const cache=detailCache;
  if(!cache.has(key)){
    const pending=read().catch(e=>{if(cache.get(key)===pending)cache.delete(key);throw e});
    cache.set(key,pending);
  }
  return cache.get(key);
}
function showDetail(){
  const ticket=++renderId;
  const row=rows.find(x=>x.key===selected);
  if(eventMode||!row){panel.innerHTML='';closeSheet();return}
  if(mobile.matches&&!sheet.open)return;
  const {html,subId}=detail(row,stars,tab,history,selectedVersion,selectedSub,!account);
  panel.innerHTML=html;
  const mount=$('#nestedData');
  if(!mount)return;
  const mode=tab,appId=row.app.id,reader=client;
  const products=()=>cacheRead('purchase-'+appId,()=>reader.purchases(appId));
  async function show(){
    mount.innerHTML='<p class="muted spinning">'+icon('refresh',16)+' 正在加载…</p>';
    try{
      let data;
      if(mode==='purchases')data=await products();
      if(mode==='items'){
        const items=await cacheRead('sub-'+subId,()=>reader.items(subId));
        data={items,purchases:[]};
        if(ticket!==renderId)return;
        if(items.some(i=>i.kind==='inAppPurchaseVersion')){
          try{data.purchases=await products()}catch(err){data.warning='商品名称查询失败。'+err.message}
        }
      }
      if(mode==='beta')data=await cacheRead('beta-'+appId,()=>reader.beta(appId));
      if(ticket!==renderId)return;
      mount.innerHTML=nestedData(mode,data);
      const more=mount.querySelector('[data-more]');
      if(more)more.onclick=async()=>{
        more.disabled=true;more.textContent='正在加载…';
        try{
          const next=await reader.beta(appId,data.cursor);
          if(ticket!==renderId)return;
          data.data.push(...next.data);data.cursor=next.cursor;
          await show();
        }catch(err){toast(err.message);more.disabled=false;more.textContent='加载更早的构建'}
      };
    }catch(err){if(ticket===renderId)mount.innerHTML=retry(err.message)}
  }
  void show();
}
function adjust(){
  if(mobile.matches){if(panel.parentElement!==sheet)sheet.append(panel)}
  else{closeSheet();$('#slot').append(panel);showDetail()}
}
mobile.addEventListener('change',adjust);
adjust();
function openRow(key){
  selectKey(key);
  if(mobile.matches&&!sheet.open){sheet.showModal();sheet.scrollTop=0}
  render();
  if(!mobile.matches&&panel.getBoundingClientRect().bottom<0)panel.scrollIntoView({block:'start'});
}
function switchPage(){
  const toEvents=location.hash==='#events';
  if(eventMode!==toEvents){eventMode=toEvents;filters.group='';render()}
}
window.addEventListener('hashchange',switchPage);
listen('#platform','change',ev=>{filters.platform=ev.target.value;render()});
listen('#sort','change',ev=>{filters.sort=ev.target.value;render()});
listen('#onlyStars','click',()=>{filters.favorite=!filters.favorite;render()});
listen('#query','input',ev=>{filters.query=ev.target.value;render()});
document.addEventListener('keydown',ev=>{
  if(!modal.open&&!sheet.open&&ev.key==='/'&&!['INPUT','SELECT','TEXTAREA'].includes(ev.target.tagName)){
    ev.preventDefault();$('#query').focus();
  }
});
document.addEventListener('change',ev=>{
  if(ev.target.id==='versionPick'){selectedVersion=ev.target.value;selectedSub=undefined;tab='overview';showDetail()}
  if(ev.target.id==='subPick'){selectedSub=ev.target.value;showDetail()}
});
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button');if(!b)return;
  const d=b.dataset;
  if('group'in d){filters.group=filters.group===d.group?'':d.group;render()}
  if('star'in d){
    stars.has(d.star)?stars.delete(d.star):stars.add(d.star);
    if(account)record();else set('demoStars',JSON.stringify([...stars]));
    render();
  }
  if('eventRow'in d){location.hash='#board';eventMode=false;filters.group='';openRow(d.eventRow);if(!mobile.matches)$('#layout').scrollIntoView({block:'start'})}
  if(d.row)openRow(d.row);
  if(d.tab){tab=d.tab;showDetail()}
  if('retry'in d)showDetail();
  if('reset'in d){filters=defaults();render()}
  if('close'in d){if(modal.open)modal.close();else closeSheet()}
  if('connect'in d)connect();
});
for(const dialog of [modal,sheet])dialog.addEventListener('click',ev=>{
  if(ev.target!==dialog)return;
  const rect=dialog.getBoundingClientRect();
  if(ev.clientX<rect.left||ev.clientX>rect.right||ev.clientY<rect.top||ev.clientY>rect.bottom)dialog.close();
});


function dialogContent(title,html){
  modal.innerHTML=`<div class="modal-head"><h2 id="dialogTitle">${e(title)}</h2><button class="round" data-close aria-label="关闭弹窗">${icon('close',22)}</button></div>${html}`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
modal.addEventListener('close',()=>{connecting?.close();connecting=null;modal.replaceChildren()});
function about(){
  dialogContent('看板数据说明',`<div class="help">
   <h3>审核总览</h3>
   <p>每个应用按平台显示最新版本，点击详情的版本号可查看历史版本。左侧总数按应用去重，状态统计按平台版本计数。</p>
   <p>需处理包含准备提交、可供审核、被拒、撤回及有未解决问题的提交。已通过包含待发布、分发处理中和可分发。合规审查等其他状态保留在全部列表。</p>
   <h3>状态与时间</h3>
   <p>提交时间来自 Apple 的关联提交。版本被接受后，同次提交中仍可能有未通过的内购或订阅项目，可在“提交项目”里分别查看。</p>
   <p>“观察于”是本浏览器读取到该状态的时间。页面可见时按选定间隔刷新，关闭后暂停。Apple 不提供排队名次、审核百分比或预计完成时间。</p>
   <h3>本地授权</h3>
   <p>密钥在此浏览器中签名。本站仅转发限时的单次查询授权。使用“移除授权”会清除此浏览器保存的密钥、关注和记录。</p>
   <a target="_blank" rel="noreferrer" href="https://developer.apple.com/cn/help/app-review/after-submitting-for-review/review-status/">查看 Apple 审核说明</a>
  </div>`);
}
listen('#about','click',about);listen('#sample','click',connect);listen('#account','click',()=>account?connect():keyGuide());
function keyGuide(){
  dialogContent('获取 API 密钥',`<div class="help key-guide">
    <h3>团队密钥</h3>
    <p>由账户持有人或管理员进入 <a target="_blank" rel="noreferrer" href="https://appstoreconnect.apple.com/access/integrations/api">用户和访问 · 集成</a>，选择“App Store Connect API”下的“团队密钥”。生成密钥后，下载 .p8 并复制 Issuer ID。</p>
    <h3>个人使用</h3>
    <p>登录 <a target="_blank" rel="noreferrer" href="https://appstoreconnect.apple.com/">App Store Connect</a>，点右上角用户名，选择“编辑个人资料”。在“个人 API 密钥”下生成并下载 .p8 文件。连接时选择“个人密钥”，无需 Issuer ID。</p>
    <p>首次使用时，可能需要账户持有人先请求 API 访问权限。请保管好只能下载一次的原文件，避免与内购密钥混用。</p>
    <a target="_blank" rel="noreferrer" href="https://developer.apple.com/cn/help/app-store-connect/get-started/app-store-connect-api/">Apple 官方操作说明</a>
    <button class="btn primary submit" data-connect>已有密钥，连接账号</button>
  </div>`);
}
function connect(){
  if(account){
    dialogContent('密钥设置',`<div class="help"><div class="account-info">${icon('shield',24)}<div>
      <strong>${account.issuer?'团队密钥':'个人密钥'} · •••• ${e(account.kid.slice(-4))}</strong>
      <p>${retained?'已记住此浏览器，下次打开将自动同步。':'仅本次使用，关闭或刷新页面后需重新接入。'}</p></div></div>
      <p>当前可以访问 ${apps.length} 个应用。私钥仅在本机签名。更换密钥后，旧授权和本地记录会一并清除。</p>
      <div class="form-buttons"><button id="forget" class="btn danger">移除授权</button><button id="replace" class="btn primary">更换密钥</button></div></div>`);
    $('#replace').onclick=setup;
    $('#forget').onclick=()=>{
      dialogContent('移除本机授权？',`<div class="help"><p>此浏览器保存的密钥、关注和状态记录会一起删除，不影响 Apple 后台的密钥。</p>
      <div class="form-buttons"><button class="btn" data-close>取消</button><button id="erase" class="btn danger">确认移除</button></div></div>`);
      $('#erase').onclick=async()=>{
        try{if(retained)await forget();notifyUpdate();dismiss();demo();toast('已移除此浏览器的授权')}
        catch{toast('无法清除浏览器存储，请在浏览器设置中清除此站点的数据。')}
      };
    };
  }else setup();
}
function setup(){
  dialogContent('连接 App Store Connect',`<form id="keys">
    <p class="leader">选择 API 密钥后，自动列出它有权访问的全部应用。</p>
    <div class="type-group">
      <label><input type="radio" name="kind" value="team" checked>团队密钥</label>
      <label><input type="radio" name="kind" value="personal">个人密钥</label>
    </div>
    <label class="field">私钥文件
      <span class="drop">${icon('upload',21)}<span class="ellipsis" id="picked">选择或拖放 .p8 文件</span>
        <input id="p8" type="file" accept=".p8,application/x-pem-file,application/octet-stream" required></span>
    </label>
    <label class="field">Key ID<input id="kid" maxlength="10" required placeholder="通常可从文件名自动识别" autocapitalize="characters" autocomplete="off" spellcheck="false"></label>
    <label class="field" id="issuerField"><span class="issuer-title">Issuer ID<a href="https://appstoreconnect.apple.com/access/integrations/api" rel="noreferrer" target="_blank">打开团队密钥页面</a></span><input id="issuer" placeholder="粘贴团队密钥页面上方的 Issuer ID" required maxlength="36" autocomplete="off" spellcheck="false"></label>
    <label class="remember"><input id="remember" type="checkbox" checked>记住此浏览器，下次自动连接</label>
    <p class="small-note">${icon('shield',16)}<span>私钥留在本机，服务器只转发短时只读凭证。共用电脑请取消勾选。</span></p>
    <div id="formError" role="alert" hidden></div>
    <button class="btn primary submit" type="submit">连接并同步</button>
    <details><summary>在哪里获取密钥？</summary><p>团队密钥在
     <a href="https://appstoreconnect.apple.com/access/integrations/api" target="_blank" rel="noreferrer">用户和访问 · 集成</a>
     中创建。个人密钥从右上角用户名 → 编辑个人资料 → 个人 API 密钥获取，无需 Issuer ID。请选用有权查看目标 App 的最小权限密钥，并妥善保留 .p8 原文件。</p></details>
  </form>`);
  const form=$('#keys'),input=$('#p8'),kid=$('#kid'),issuer=$('#issuer'),errorBox=$('#formError'),button=form.querySelector('.submit');
  let file;
  const choose=f=>{
    if(!f)return;
    file=f;$('#picked').textContent=f.name;
    const parsed=idFromFile(f.name);
    if(parsed)kid.value=parsed;
    input.required=false;errorBox.hidden=true;
  };
  input.onchange=()=>choose(input.files[0]);
  $('.drop').ondragover=ev=>{ev.preventDefault()};
  $('.drop').ondrop=ev=>{ev.preventDefault();choose(ev.dataTransfer.files[0])};
  form.onchange=()=>{
    const team=form.elements.kind.value==='team';
    $('#issuerField').hidden=!team;issuer.required=team;
  };
  form.onsubmit=async ev=>{
    ev.preventDefault();if(button.disabled)return;
    const remember=$('#remember').checked,team=form.elements.kind.value==='team';
    const restore=()=>{button.disabled=false;button.textContent='连接并同步'};
    errorBox.hidden=true;button.disabled=true;button.textContent='正在验证并读取应用…';
    let candidate;
    try{
      if(!file||file.size>8192||!file.name.toLowerCase().endsWith('.p8'))throw Error('请选择有效的 .p8 文件。');
      if(/^(SubscriptionKey|InAppPurchaseKey|APNsKey)_/i.test(file.name))throw Error('这是其他 Apple 服务的密钥，请改用 App Store Connect API 密钥。');
      if(team&&!issuer.value.trim())throw Error('使用团队密钥需要填写 Issuer ID。');
      if(!file.size)throw Error('所选文件为空，请选择已下载到本机的 .p8 文件。');
      const pem=await file.text().catch(()=>{throw Error('无法打开文件，请先将 .p8 下载到本机后重新选择。')});
      const next=await importAccount({issuer:team?issuer.value:'',kid:kid.value,pem});
      if(!form.isConnected||!modal.open)return;
      next.slot=crypto.randomUUID();
      candidate=createClient(next);connecting=candidate;
      const results=await candidate.board();
      if(!form.isConnected||!modal.open)return;
      let saved=false;
      if(remember){
        try{await saveAccount(next);saved=true}
        catch{if(retained)throw Error('此浏览器暂时无法更新已保存的授权，请清理存储后重试。')}
      }else if(retained)await forget();
      if(!form.isConnected||!modal.open){if(saved)await forget();return}
      if(saved||retained)notifyUpdate();
      stop();account=next;client=candidate;retained=saved;connecting=null;
      if(remember&&!saved)storageWarning='浏览器不支持保存此密钥，当前仅本次连接有效。';
      updateData(results);dismiss();render();schedule();
      toast('已连接，可查看 '+results.length+' 个应用');
    }catch(err){
      candidate?.close();connecting=null;
      errorBox.textContent=err.message||'未能连接，请检查密钥。';errorBox.hidden=false;restore();
    }
  };
}
async function init(){
  let saved;
  try{saved=await savedAccount()}catch{}
  if(!saved?.key){demo();return}
  account=saved;retained=true;client=createClient(account);
  const snapshot=await savedBoard().catch(()=>null);
  if(snapshot?.slot===saved.slot){
    apps=snapshot.apps;rows=makeRows(apps);history=snapshot.history;
    timestamp=snapshot.timestamp;stars=new Set(snapshot.stars);
  }
  // Recheck authorization before painting any cached account data on a new visit.
  if(!rows.length)render();
  await refresh(false);
}
init().catch(()=>{error='本地数据不可用，请在密钥设置中重新连接。';header()});
