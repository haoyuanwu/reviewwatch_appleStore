import {icon,esc as e,picture,osIcon} from './art.mjs';
import {platforms,groups,status,displayDate,elapsed,kindName} from './model.mjs';

export const badge=code=>{
  const s=status(code);
  return `<span class="badge ${s.group}" title="${e(code)}">${icon(s.icon,14)}${e(s.label)}</span>`;
};
const os=p=>`<span class="os">${osIcon(p)}${e(platforms[p]||p||'未指定')}</span>`;
export const empty=(title,subtitle,btn='',symbol='search')=>`<div class="empty"><div>${icon(symbol,26)}</div><strong>${e(title)}</strong><p>${e(subtitle)}</p>${btn}</div>`;
const star=(app,stars)=>{
  const on=stars.has(app.id);
  const name=(on?'取消关注':'关注')+app.name;
  return `<button type="button" class="star${on?' on':''}" data-star="${e(app.id)}" aria-pressed="${on}" title="${e(name)}" aria-label="${e(name)}">${icon('star',18)}</button>`;
};
export function summary(rows,group){
  const counts=groups.map(([key])=>rows.filter(r=>r.group===key).length);
  const extra=rows.length-counts.reduce((a,b)=>a+b,0);
  let offset=0;
  const segments=[...counts,extra].map((n,i)=>{
    if(!n)return '';
    const len=100*n/rows.length, gap=n===rows.length?0:Math.min(1.8,len*.15);
    const segment=`<circle class="${groups[i]?.[0]||'other'}" cx="40" cy="40" r="33" pathLength="100" stroke-dasharray="${len-gap} ${100-len+gap}" stroke-dashoffset="${-offset}"/>`;
    offset+=len;return segment;
  }).join('');
  return `<button class="stat all" data-group="" aria-pressed="${!group}" title="查看全部平台版本">
    <svg class="donut" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="33" class="track"/>${segments}</svg>
    <span><span class="stat-label">全部应用</span><b>${new Set(rows.map(r=>r.app.id)).size}</b></span></button>`+
    groups.map(([key,label,symbol],i)=>`<button class="stat ${key}" data-group="${key}" aria-pressed="${group===key}" title="筛选${label}的版本">
    <span class="tile">${icon(symbol,23)}</span>
    <span><span class="stat-label">${label}</span><b>${counts[i]}</b></span></button>`).join('');
}
export function table(rows,selected,stars){
  return `<div class="head row-grid"><span>应用名称</span><span>平台</span><span>版本</span><span>审核状态</span><span>提交时间</span></div>
    <div class="row-list">${rows.map(r=>{
      const {app,platform,version,sub,key}=r;
      const extra=r.blocked&&r.state.group!=='action'?'关联提交有未解决问题':app.issues.length?'部分数据未同步':'';
      return `<div class="table-row ${key===selected?'selected':''}">
        <button class="row-grid select-row" data-row="${e(key)}" aria-pressed="${key===selected}">
          <span class="app-cell">${picture(app)}<span class="ellipsis">
            <b class="ellipsis" title="${e(app.name)}">${e(app.name)}</b>
            <small class="ellipsis bundle" title="${e(app.bundleId)}">${e(app.bundleId)}</small>
            <small class="mobile-info">${e(platforms[platform]||platform)} · ${e(version.versionString)}</small>
          </span></span>
          ${os(platform)}<span class="version">${e(version.versionString)}</span>
          <span class="row-state">${badge(r.state.code)}${extra?`<span class="extra" aria-label="${e(extra)}" title="${e(extra)}">${icon('alert',15)}</span>`:''}</span>
          <time title="${e(displayDate(sub?.submittedDate,true))}">${displayDate(sub?.submittedDate)}</time>
        </button>${star(app,stars)}
      </div>`;
    }).join('')}</div>`;
}

export function eventsList(rows,history){
  const events=history.map(h=>[h,rows.find(r=>r.app.id===h.appId&&r.platform===h.platform)]).filter(([,r])=>r);
  if(!events.length)return empty('还没有变更记录','首次同步后，这里会保留本浏览器观察到的状态。','','history');
  return `<div class="event-list"><p class="events-note">${icon('info',16)}这里记录本浏览器的观察时间。两次同步之间的变化可能无法捕获。</p>${events.map(([h,r])=>`
    <button class="event-row" data-event-row="${e(r.key)}">
      <span class="app-cell">${picture(r.app)}<span class="ellipsis"><b class="ellipsis">${e(r.app.name)}</b><small>${e(platforms[r.platform]||r.platform)} ${e(h.version)}</small></span></span>
      <span class="event-kind">${h.type==='submission'?'审核提交':'App 版本'}</span>
      <span class="change">${h.initial?'<span>首次读取</span>':`<span>${e(status(h.previous).label)}</span>${icon('chevron',15)}`}${badge(h.code)}</span>
      <time>${displayDate(h.at,true)}</time>
    </button>`).join('')}</div>`;
}

function timeline(r,history){
  const v=r.version,s=r.sub;
  const events=history.filter(h=>h.type==='version'&&h.id===v.id&&h.appId===r.app.id);
  const marks=[];
  if(v.createdDate) marks.push({label:'创建版本',time:v.createdDate});
  if(s?.submittedDate)marks.push({label:'提交审核',time:s.submittedDate});
  const seen=events.slice().reverse().filter(h=>!s?.submittedDate||Date.parse(h.at)>=Date.parse(s.submittedDate));
  for(const h of seen){
    if(h.code==='WAITING_FOR_REVIEW'&&s?.submittedDate && Math.abs(Date.parse(h.at)-Date.parse(s.submittedDate))<60000){
      marks[marks.length-1].label='提交并等待审核'; continue;
    }
    marks.push({label:status(h.code).label,time:h.at,observed:true});
  }
  if(!seen.length&&v.versionString!=='—')marks.push({label:r.state.label});
  const isActive=['queue','review'].includes(r.state.group);
  const pending=r.state.group==='review'?'审核结果':r.state.group==='queue'?'开始审核':'';
  return `<section class="panel-content"><div class="section-top"><h3>版本历程</h3>${isActive&&s?.submittedDate?`<span class="duration">已提交 ${elapsed(s.submittedDate)}</span>`:''}</div>
    <ol class="timeline">${marks.map((mark,i)=>`<li class="milestone ${i===marks.length-1?'now '+r.state.group:'past'}">
      <span class="point">${i===marks.length-1?'':icon('check',12)}</span><span>${e(mark.label)}</span>
      <time title="${e(displayDate(mark.time,true))}">${mark.observed?'观察于 ':''}${displayDate(mark.time)}</time></li>`).join('')}
    ${pending?`<li class="milestone future"><span class="point"></span><span>${pending}</span><time>待更新</time></li>`:''}</ol>
    ${r.state.hint?`<div class="advice ${r.state.group}">${icon('info',17)}<span>${e(r.state.hint)}</span></div>`:''}</section>`;
}
const selectable=(choices,chosen,id,label)=>`<select class="pick" id="${id}" aria-label="${label}">${choices.map(([key,title])=>`<option value="${e(key)}" ${key===chosen?'selected':''}>${e(title)}</option>`).join('')}</select>`;
const tabList=[['overview','概览'],['items','提交项目'],['purchases','内购'],['beta','TestFlight']];
export function detail(row,stars,tab,history,selectedVersion,selectedSub,isDemo){
  const v=row.versions.find(x=>x.id===selectedVersion)||row.version;
  const match=row.submissions.filter(s=>s.versionId===v.id);
  const active=match.find(s=>!['COMPLETE','CANCELING'].includes(s.state))||match[0];
  const r={...row,version:v,state:status(v.appVersionState),sub:active};
  const {app}=r;
  const sub=row.submissions.find(s=>s.id===selectedSub)||active||r.submissions.find(s=>s.state!=='COMPLETE')||r.submissions[0];
  const count=r.submissions.length;
  let html=`<div class="detail-hero">
    <div class="detail-title">
      ${picture(app)}
      <div class="ellipsis"><h2 class="ellipsis" title="${e(app.name)}">${e(app.name)}</h2>
        <div class="meta">${os(r.platform)}<span class="sep"></span>
        ${row.versions.length>1?selectable(row.versions.map(x=>[x.id,'v'+x.versionString]),v.id,'versionPick','查看其他版本'):`<span>${v.versionString==='—'?'—':'v'+e(v.versionString)}</span>`}</div>
      </div>${star(app,stars)}<button class="round close-detail" aria-label="关闭详情" data-close>${icon('close',20)}</button>
    </div>
    <div class="details-state"><span>版本状态</span>${badge(v.appVersionState)}</div>
  </div>
  <div class="detail-nav" aria-label="详情分类">${tabList.map(([key,label])=>`<button data-tab="${key}" aria-pressed="${tab===key}">${label}${key==='items'&&row.blocked?'<span class="notification" aria-label="有问题未解决"></span>':''}</button>`).join('')}</div>
  ${app.issues.map(t=>`<p class="issue">${e(t)}</p>`).join('')}
  ${row.blocked&&tab==='overview'?`<button class="issue jump" data-tab="items">${icon('alert',16)}有提交项目需要处理，查看详情</button>`:''}`;
  if(tab==='overview'){
    html+=timeline(r,history);
    if(active)html+=`<button class="sub-head jump" data-tab="items"><span>关联提交</span>${badge(active.state)}</button>`;
    else if(count)html+=`<button class="sub-head jump" data-tab="items">查看此平台的 ${count} 次提交</button>`;
  }else if(tab==='items'&&!sub){
    html+=empty('暂无审核提交','Apple 没有返回此平台的提交记录。','','file');
  }else {
    html+=`<section class="panel-content nested">`;
    if(tab==='items'){
      if(count>1)html+=selectable(row.submissions.map(x=>[x.id,[x.version?'v'+x.version:'独立项目',x.submittedDate?displayDate(x.submittedDate):'提交草稿',status(x.state).label].join(' · ')]),sub.id,'subPick','选择审核提交');
      html+=`<div class="section-top"><h3>整次提交</h3>${badge(sub.state)}</div>
        <p class="muted">${sub.version?'关联版本 v'+e(sub.version)+' · ':''}${sub.submittedDate?displayDate(sub.submittedDate,true)+' 提交':'暂无提交时间'}</p>`;
    }
    if(tab==='purchases')html+='<h3>全部内购项目</h3><p class="muted">展示此 App 的商品状态和最新内购版本。</p>';
    if(tab==='beta')html+='<h3>外部测试审核</h3><p class="muted">按上传时间查看各平台构建的独立 Beta 审核状态。</p>';
    html+='<div id="nestedData" aria-live="polite"></div></section>';
  }
  if(!isDemo)html+=`<div class="open-asc"><a href="https://appstoreconnect.apple.com/apps/${encodeURIComponent(app.id)}/distribution" target="_blank" rel="noreferrer">${icon('link',15)}在 App Store Connect 查看</a></div>`;
  return {html,subId:sub?.id};
}
export const retry=(msg)=>`<div class="retry"><p>${e(msg)}</p><button class="btn" data-retry>重新加载</button></div>`;
export function nestedData(tab,data){
  if(tab==='beta'){
    const list=data.data;
    return (!list.length?'<p class="muted">没有可查看的构建。</p>':list.map(b=>`<div class="item"><div><b>${e(platforms[b.platform]||b.platform)} ${e(b.version)} (${e(b.number)})</b>
      <small>${displayDate(b.submittedDate||b.uploadedDate)} ${b.submittedDate?'提交':'上传'}</small></div>
      ${b.betaReviewState?badge(b.betaReviewState):'<span class="muted">无外测提交</span>'}</div>`).join(''))+
      (data.cursor?'<button class="btn more" data-more>加载更早的构建</button>':'');
  }
  if(tab==='purchases')return data.length?data.map(p=>`<div class="item multiple">
    <div><b>${e(p.name||'未命名商品')}</b><small>${e(p.productId)}</small></div>${badge(p.state)}
    ${p.versions.length?`<small>内购版本 ${e(p.versions[0].version)} · ${e(status(p.versions[0].state).label)}</small>`:''}</div>`).join(''):'<p class="muted">没有可读取的内购商品。</p>';
  const {items,purchases,warning}=data;
  return (warning?`<p class="muted">${e(warning)}</p>`:'')+(!items.length?'<p class="muted">该提交中暂未读取到项目。</p>':
    `<p class="item-count">提交项目 · ${items.length}</p>`+items.map(it=>{
      const purchase=it.kind==='inAppPurchaseVersion'&&purchases.find(p=>p.id===it.purchaseId||p.versions.some(v=>v.id===it.refId));
      const title=purchase?.name||it.title||kindName[it.kind]||'审核项目';
      const small=[purchase?.productId||(!it.kind?it.id:''),it.version?'版本 '+it.version:'',it.relatedState?'项目版本 '+status(it.relatedState).label:''].filter(Boolean).join(' · ');
      return `<div class="item"><div><b>${e(title)}</b>${small?`<small>${e(small)}</small>`:''}</div>${badge(it.state)}</div>`;
    }).join(''));
}
