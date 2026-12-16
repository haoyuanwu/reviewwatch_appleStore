// Isolated examples. No real account request uses this data, even on failure.
export function makeDemo(base=Date.now()){
  const ago=mins=>new Date(base-mins*60000).toISOString();
  const data=[
    ['青芽日记','leaf','IOS','2.4.0','IN_REVIEW',228,44,'com.example.sprout'],
    ['漫游地图','travel','IOS','2.3.0','WAITING_FOR_REVIEW',122,119,'com.example.trip'],
    ['云屿笔记','paper','MAC_OS','3.2.1','METADATA_REJECTED',644,194,'com.example.cloudnote'],
    ['Luma 相机','camera','IOS','2.0.0','IN_REVIEW',471,95,'com.example.luma'],
    ['森息','forest','VISION_OS','1.0.2','WAITING_FOR_REVIEW',310,309,'com.example.forest'],
    ['流光影院','tv','TV_OS','1.8.0','READY_FOR_DISTRIBUTION',1692,1210,'com.example.stream'],
    ['小满记账','coin','IOS','4.5.2','PENDING_DEVELOPER_RELEASE',2840,1496,'com.example.full'],
    ['昼夜天气','weather','IOS','2.1.0','READY_FOR_DISTRIBUTION',4150,3206,'com.example.weather']
  ];
  const history=[];
  const apps=data.map(([name,art,platform,versionString,code,submitted,changed,bundleId],i)=>{
    const id='sample-'+i,v='v'+i;
    const subState=['IN_REVIEW','WAITING_FOR_REVIEW'].includes(code)?code:code.endsWith('REJECTED')?'UNRESOLVED_ISSUES':'COMPLETE';
    const states=[['WAITING_FOR_REVIEW',submitted]];
    if(code!=='WAITING_FOR_REVIEW'){
      if(code!=='IN_REVIEW')states.push(['IN_REVIEW',changed+75]);
      states.push([code,changed]);
    }
    states.forEach(([state,mins],idx)=>history.push({
      type:'version',track:'version-'+id+'-'+v,appId:id,version:versionString,platform,id:v,code:state,
      previous:states[idx-1]?.[0]||'READY_FOR_REVIEW',at:ago(mins),initial:false
    }));
    return {id,name,art,bundleId,issues:[],
      versions:[{id:v,versionString,platform,appVersionState:code,createdDate:ago(submitted+150)}],
      submissions:[{id:'s'+i,platform,versionId:v,version:versionString,state:subState,submittedDate:ago(submitted)}]};
  });
  function purchases(id){
    return id==='sample-0'?['月度会员','季度会员','年度会员'].map((name,i)=>({id:'p'+i,name,
      productId:['example.plus.month','example.plus.quarter','example.plus.year'][i],
      state:'IN_REVIEW',versions:[{id:'pv'+i,state:'IN_REVIEW',version:1}]})):[];
  }
  const client={
    async board(){return apps},async purchases(id){return purchases(id)},
    async items(id){
      const a=apps.find(a=>a.submissions[0].id===id);
      const state=a.submissions[0].state==='COMPLETE'?'APPROVED':a.submissions[0].state==='UNRESOLVED_ISSUES'?'REJECTED':'READY_FOR_REVIEW';
      return [{id:'item-'+id,kind:'appStoreVersion',state,version:a.versions[0].versionString},
        ...purchases(a.id).map(p=>({id:p.id,kind:'inAppPurchaseVersion',refId:p.versions[0].id,state,version:1,relatedState:p.state}))];
    },
    async beta(id){
      const v=apps.find(a=>a.id===id).versions[0];
      return {data:[{id:'b'+id,number:'12',version:v.versionString,platform:v.platform,betaReviewState:'APPROVED',submittedDate:ago(5250)}],cursor:''};
    },close(){},retryAt:0
  };
  return {apps,history:history.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)),client};
}
