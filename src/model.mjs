export const platforms={IOS:'iOS',MAC_OS:'macOS',TV_OS:'tvOS',VISION_OS:'visionOS'};
export const groups=[
  ['review','审核中','scan'],['queue','等待审核','clock'],['action','需处理','alert'],['passed','已通过','checkCircle']
];
const states={
  PREPARE_FOR_SUBMISSION:['准备提交','action','edit','补全版本信息并选择要提交的构建。'],
  READY_FOR_REVIEW:['可供审核','action','file','版本还在草稿中。确认提交项目后，在 App Store Connect 里提交以供审核。'],
  WAITING_FOR_REVIEW:['等待审核','queue','clock','已进入审核队列。请保持演示账号和后台服务可用。'],
  IN_REVIEW:['审核中','review','scan','请保持演示账号和后台服务可用，留意 App 审核消息。'],
  WAITING_FOR_EXPORT_COMPLIANCE:['出口合规审查','other','shield','出口合规审查与 App 审核分开进行，请查看合规文件。'],
  ACCEPTED:['已接受','other','check','版本已被接受，仍需核对同次提交中其他项目的结果。'],
  REJECTED:['被拒绝','action','alert','查看审核消息。服务端修复后可先回复审核团队，构建问题则需修复后重新提交。'],
  METADATA_REJECTED:['元数据被拒','action','alert','请查看审核消息并更新相关资料，通常可以沿用当前构建。'],
  INVALID_BINARY:['构建无效','action','alert','请核对构建错误，修复后上传符合要求的构建。'],
  DEVELOPER_REJECTED:['已撤回','action','undo','开发者已撤回此版本。核对资料后可以重新提交。'],
  PENDING_DEVELOPER_RELEASE:['待手动发布','passed','package','审核已通过，请按发布计划手动发布。'],
  PENDING_APPLE_RELEASE:['等待 Apple 发布','passed','package','审核已通过，正在等待 Apple 发布。'],
  PROCESSING_FOR_DISTRIBUTION:['分发处理中','passed','package','审核已通过，Apple 正在处理分发。'],
  READY_FOR_DISTRIBUTION:['可分发','passed','checkCircle','已可分发。具体可下载地区取决于销售范围。'],
  REPLACED_WITH_NEW_VERSION:['已被替换','other','archive','此版本已被更新版本替换。'],
  APPROVED:['已批准','passed','checkCircle'],COMPLETE:['已完成','passed','checkCircle'],
  UNRESOLVED_ISSUES:['问题未解决','action','alert'],CANCELING:['正在取消','other','clock'],
  COMPLETING:['完成中','other','clock'],REMOVED:['已移除','other','undo'],
  MISSING_METADATA:['缺少元数据','action','edit'],WAITING_FOR_UPLOAD:['等待上传','other','clock'],
  PROCESSING_CONTENT:['内容处理中','other','clock'],READY_TO_SUBMIT:['准备提交','action','edit'],
  DEVELOPER_ACTION_NEEDED:['需开发者处理','action','alert'],PENDING_BINARY_APPROVAL:['等待版本批准','queue','clock'],
  DEVELOPER_REMOVED_FROM_SALE:['开发者已下架','other','archive'],REMOVED_FROM_SALE:['已下架','other','archive'],
  NO_VERSION:['暂无版本','other','package','该应用没有可读取的商店版本。'],
  UNAVAILABLE:['未能读取','other','alert','请检查账号权限，稍后重新同步。'],
};
export function status(code) {
  const [label,group,icon,hint]=Object.hasOwn(states,code)?states[code]:[code||'未提供','other','info'];
  return {code,label,group,icon,hint};
}
export const kindName={
  appStoreVersion:'App 版本',inAppPurchaseVersion:'App 内购买',subscriptionVersion:'订阅',
  subscriptionGroupVersion:'订阅组',appEvent:'App 内活动',appCustomProductPageVersion:'自定产品页',
  appStoreVersionExperiment:'产品页优化',appStoreVersionExperimentV2:'产品页优化',backgroundAssetVersion:'后台资源',
  appAssetLibraryImage:'图片素材',appAssetLibraryVideo:'视频素材',retentionMessageVersion:'挽留信息',
  gameCenterAchievementVersion:'成就',gameCenterActivityVersion:'活动',gameCenterChallengeVersion:'挑战',
  gameCenterLeaderboardSetVersion:'排行榜组',gameCenterLeaderboardVersion:'排行榜'
};
const dateNum=value=>Date.parse(value)||0;
export function compareVersions(a,b){
  const archived=v=>v.appVersionState==='REPLACED_WITH_NEW_VERSION';
  return Number(archived(a))-Number(archived(b)) ||
    dateNum(b.createdDate)-dateNum(a.createdDate) ||
    String(b.versionString||'').localeCompare(String(a.versionString||''),'en',{numeric:true});
}
export function makeRows(apps){
  return apps.flatMap(app=>{
    const os=new Set(app.versions.map(v=>v.platform));
    if (!os.size)os.add('');
    return [...os].map(platform=>{
      const versions=app.versions.filter(v=>v.platform===platform).sort(compareVersions);
      const version=versions[0]||{id:'empty-'+app.id,versionString:'—',appVersionState:app.issues.length?'UNAVAILABLE':'NO_VERSION'};
      const submissions=app.submissions.filter(s=>!platform||!s.platform||s.platform===platform);
      const related=submissions.filter(s=>s.versionId===version.id);
      const sub=related.find(s=>!['COMPLETE','CANCELING'].includes(s.state))||related[0];
      const blocked=submissions.some(s=>s.state==='UNRESOLVED_ISSUES');
      const state=status(version.appVersionState);
      return {app,platform,versions,version,submissions,sub,blocked,state,
        group:blocked?'action':state.group,key:app.id+'-'+platform};
    });
  });
}
export function visibleRows(rows,filters,stars) {
  const {group,platform,query,favorite,sort}=filters;
  const q=query.trim().toLowerCase();
  return rows.filter(r=>(!group||r.group===group)&&(!platform||r.platform===platform)&&
      (!favorite||stars.has(r.app.id))&&[r.app.name,r.app.bundleId,r.app.id,r.version.versionString]
         .some(s=>String(s||'').toLowerCase().includes(q)))
    .sort((a,b)=>{
      if(sort==='name')return a.app.name.localeCompare(b.app.name,'zh-Hans-CN');
      if(sort==='date')return dateNum(b.sub?.submittedDate)-dateNum(a.sub?.submittedDate);
      const ranks=['action','review','queue','other','passed'];
      if(sort==='action')return ranks.indexOf(a.group)-ranks.indexOf(b.group);
      return Number(stars.has(b.app.id))-Number(stars.has(a.app.id)) ||
        ranks.indexOf(a.group)-ranks.indexOf(b.group)||dateNum(b.sub?.submittedDate)-dateNum(a.sub?.submittedDate);
    });
}

// Apple supplies creation and submission dates, not the exact time a polled state changed.
export function observe(rows,history,now){
  const additions=[];
  const ids=new Set(rows.map(r=>r.app.id));
  const clean=history.filter(h=>ids.has(h.appId));
  const last=new Map();
  for (const h of clean) if (!last.has(h.track)) last.set(h.track,h);
  for(const row of rows){
    const {app,version,platform}=row;
    function record(type,id,code,versionString){
      if (!id||!code||['UNAVAILABLE','NO_VERSION'].includes(code))return;
      const track=type+'-'+app.id+'-'+id;
      const prev=last.get(track);
      if(prev?.code===code)return;
      additions.push({track,appId:app.id,platform,version:versionString,id,code,previous:prev?.code,
        type,at:now,initial:!prev});
    }
    record('version',version.id,version.appVersionState,version.versionString);
    for(const s of row.submissions){
      if(s.state!=='COMPLETE'||last.has('submission-'+app.id+'-'+s.id)){
        record('submission',s.id,s.state,s.version);
      }
    }
  }
  return [...additions,...clean].slice(0,Math.max(600,rows.length*5));
}
export const shortTime=s=>new Date(s).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
export function displayDate(s,full=false){
  if(!s||!dateNum(s))return '—';
  const date=new Date(s),today=new Date(),yesterday=new Date();yesterday.setDate(today.getDate()-1);
  const two=n=>String(n).padStart(2,'0');
  const day=!full&&date.toDateString()===today.toDateString()?'今天':
    !full&&date.toDateString()===yesterday.toDateString()?'昨天':
    (full||date.getFullYear()!==today.getFullYear()?date.getFullYear()+'/':'')+two(date.getMonth()+1)+'/'+two(date.getDate());
  return day+' '+shortTime(s);
}
export function elapsed(s,now=Date.now()){
  if(!s||dateNum(s)>now||!dateNum(s))return '—';
  const mins=Math.floor((now-dateNum(s))/60000);
  if(mins<1)return '不到 1 分钟';
  if(mins<60)return mins+' 分钟';
  if(mins<1440)return Math.floor(mins/60)+' 小时 '+mins%60+' 分钟';
  return Math.floor(mins/1440)+' 天 '+Math.floor(mins%1440/60)+' 小时';
}
