"use strict";
(async()=>{
const $=(s,root=document)=>root.querySelector(s),$$=(s,root=document)=>Array.from(root.querySelectorAll(s)),app=$('#explorer'),S=window.RomanSky;
const esc=x=>String(x??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const attr=esc,num=(x,n=0)=>x==null?'—':Number(x).toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n}),sum=(rr,f=r=>r[5])=>rr.reduce((s,r)=>s+(f(r)||0),0);
const uniq=v=>[...new Set(v)],group=(xs,fn)=>{let m=new Map();for(const x of xs){const key=fn(x);if(!m.has(key))m.set(key,[]);m.get(key).push(x)}return m};
const visits=rr=>uniq(rr.map(r=>r[0].slice(0,19))).length;
const time=(t,n=19)=>t?t.slice(0,n).replace('T',' '):'—',jst=t=>new Date(Date.parse(t.slice(0,19)+'Z')+32400000).toISOString().slice(0,19).replace('T',' ');
const today=()=>jst(new Date().toISOString()).slice(0,10),dayAdd=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const on=(id,f,type='click')=>{const o=$(id);if(o)o.addEventListener(type,f)};
const urlM='https://mast.stsci.edu/search/ui/#/roman_wfi',program=p=>'https://www.stsci.edu/roman-program-info/program/?program='+p;
const external=(a,b)=>`<a href="${attr(a)}" target="_blank" rel="noopener">${esc(b)} ↗</a>`;
const link=p=>`<a class="pid" href="#/pid/${+p}">PID ${+p}</a>`;
const paths={sky:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3c5 6 5 12 0 18-5-6-5-12 0-18',search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',log:'M4 11a8 8 0 1 1 2 7M4 5v6h5M12 7v6l3 2',stats:'M4 20V9m7 11V3m7 17v-7',out:'M4 14v5h16v-5M12 3v12m-5-5 5 5 5-5',center:'M5 12a7 7 0 1 1 14 0 7 7 0 0 1-14 0M12 2v5m0 10v5M2 12h5m10 0h5',copy:'M9 8h11v13H9zM15 8V3H4v12h5',help:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5m0-9v.1',calendar:'M4 5h16v15H4zM8 3v4m8-4v4M4 10h16'};
const ico=(name,size=17)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
function csv(name,records){
 const val=x=>{let s=String(x??'');if(/^[=+@\t\r]|^-[^0-9.]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+records.map(r=>r.map(val).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}

async function fetchOk(path){let res=await fetch(path,{cache:path.endsWith('snapshot.json')?'no-store':'default'});if(!res.ok)throw Error('HTTP '+res.status);return res}
async function load(h,raw=false){
 let buf=await (await fetchOk('./data/'+h+'.bin')).arrayBuffer();
 if(crypto.subtle){
  const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),x=>x.toString(16).padStart(2,'0')).join('');
  if(actual!==h)throw Error('文件校验失败');
 }
 const res=new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')));
 return raw?res.arrayBuffer():res.json();
}
const cache=new Map(),events=h=>{if(!cache.has(h))cache.set(h,load(h).catch(e=>{cache.delete(h);throw e}));return cache.get(h)};
const tagged=(t,type='')=>`<span class="tag ${type}">${esc(t)}</span>`,empty=s=>`<p class="empty">${esc(s)}</p>`;
const select=(id,pairs,what='')=>`<select id="${id}" aria-label="${attr(what||id)}">${pairs.map(o=>{const [v,t]=Array.isArray(o)?o:[o,o];return `<option value="${attr(v)}">${esc(t)}</option>`}).join('')}</select>`;
const field=(label,html,cls='')=>`<label class="field ${cls}"><span>${label}</span>${html}</label>`,datefield=(id,label)=>field(label,`<input type="date" id="${id}">`);
const coords=()=>field('RA · 赤经','<input id="ra" autocomplete="off" placeholder="度或 hh:mm:ss">')+field('Dec · 赤纬','<input id="dec" autocomplete="off" placeholder="度或 ±dd:mm:ss">');
const readPoint=()=>[S.angle($('#ra').value,true),S.angle($('#dec').value,false)];
const between=(v,a,b)=>(!a||v>=a)&&(!b||v<=b);
const betweenDates=(r,start,end)=>between(r[2].slice(0,10),start,end);
const bandTag=s=>`<span class="band"><i style="background:${S.palette[Math.max(0,S.bands.indexOf(s))]}"></i>${esc(s||'—')}</span>`;
const level=v=>v?v.split(',').filter(Boolean).map(a=>'L'+a).join(' · '):'—';
const guide=r=>r[12]==='NONE'?'无':!r[12]||!['WIM','WSM','FGS','GUIDESTAR'].includes(r[12])?'未知':'有';
const det=r=>r[7].toString(2).split('1').length-1,bandClass=r=>!r[8]||r[4]==='WFI_WFSC'?'定标 / 工程':r[3]==='GRISM'||r[3]==='PRISM'?r[3]:'成像';
const range=rows=>rows.length?time(rows[0][2],10)+' – '+time(rows.at(-1)[2],10):'—';
let snap,cat,rr,P,byPid,geo,log,latest,changes,cleanup=()=>{},serial=0;
const nav=[['sky','全天分布'],['search','PID 检索'],['log','更新日志'],['stats','曝光统计']];
function head(id){
 let failed=log[0]?.result==='failed',stale=snap.day<dayAdd(today(),-1);
 app.innerHTML=`<header><div class="wrap top"><a class="logo" href="#/sky"><img src="roman.svg" width="38" height="38" alt=""><div>Roman<small>Observation Explorer</small></div></a><nav>${nav.map(([v,n])=>`<a class="${v===id?'active':''}" href="#/${v}">${ico(v)}${n}</a>`).join('')}</nav><button id="about" class="bare">${ico('help')} 数据说明</button></div></header>
 <main class="wrap">${failed||stale?`<p class="alert">${failed?'最近一次采集失败':'数据已超过一天未更新'}，以下显示 ${snap.day} 的最近成功版本。<a href="#/log">查看日志</a></p>`:''}<div id="view"></div></main>
 <footer class="wrap"><span>Roman WFI · 公开观测 · GitHub Pages　观测时间 UTC，检查日期 JST</span><span>${external(urlM,'MAST')}　${external('https://outerspace.stsci.edu/spaces/Roman/pages/473858402/APIs','Roman API')}　${external('https://roman-docs.stsci.edu/','RDox')}</span></footer>
 <dialog id="info"><button class="close" aria-label="关闭">×</button><h2>数据来源与统计口径</h2>
 <h3>公开范围</h3><p>按 ${external('https://outerspace.stsci.edu/spaces/Roman/pages/473858402/APIs','MAST Roman WFI')} 的 PUBLIC 条件查询。最近成功快照共 ${num(snap.archive)} 个文件集。原站每天东京 08:00 开始检查，GitHub 镜像计划在北京时间 08:15、10:15、14:15 同步。归档入库和本站发现可能相隔一天或更久。文件生成时间取同次曝光的探测器记录中最晚的 filedate。</p>
 <h3>一次曝光如何计数</h3><p>同一个 19 位 Visit ID 和曝光序号只计一次。合并 WFI01–18，不按芯片或产品层级重复累加。各级产品取探测器及关联 Visit 的 skycell 并集，实际下载以 MAST 为准。统计包含暗场等定标。对天指 WFI_IMAGE、WFI_WFSC、WFI_SPECTRAL 中未遮光的曝光，未逐帧筛选科学质量。</p>
 <h3>天区与精度</h3><p>全天符号按屏幕相邻的曝光中心合并，点击可展开。放大后显示 s_region 边界，顶点量化至 0.000001°，坐标检索按球面多边形判断。“扩展覆盖的曝光”按旧曝光先加入并集、再按时间加入新增曝光的顺序选出贡献新像元的帧，图中展示该帧完整足迹。覆盖面积为全库足迹球面并集，采用约 6″ 栅格，和 12″ 栅格相差 ${num(cat.drift,4)} 平方度。此差值是收敛检查，不代表误差上界。共 ${num(sum(rr,r=>r[18]))} 个可用探测器多边形，${num(rr.filter(r=>r[8]&&!r[18]).length)} 次对天曝光缺失全部足迹，无法做几何命中。</p>
 <p>GRISM、PRISM 几何覆盖不保证目标有可用的一维光谱。指向和足迹以归档结果为准，精密分析应核对 ASDF 的 WCS、DQ 与导星质量。</p>
 <h3>导星和更新</h3><p>guide_mode 是计划字段。PID 1088 另列 WFI01 的文件头核验。首次发现从 2026-12-13 快照起算，早期日期仅为已知上界。${external('https://roman-docs.stsci.edu/data-handbook/wfi-data-levels-and-products/prompt-products','Prompt 产品')} 可被覆盖，只有明确的软件版本或 CRDS 变化会标为重新处理。</p>
 <p>${external('https://www.stsci.edu/roman-program-info/search/','项目与 PI')}　${external('https://roman-docs.stsci.edu/roman-news-hub/roman-commissioning-datasets','调试数据说明')}</p></dialog>`;
 on('#about',()=>$('#info').showModal());on('.close',()=>$('#info').close());
}
const title=(s,sub,right='')=>`<div class="title"><div><h1>${s}</h1><p>${sub}</p></div>${right}</div>`;
const stats=items=>`<section class="metrics">${items.map(([label,value,unit='',hint=''])=>`<div><span>${label}</span><strong>${value}<small>${unit}</small></strong>${hint?`<small>${hint}</small>`:''}</div>`).join('')}</section>`;
const download=`<button class="csv">${ico('out')} 导出 CSV</button>`;
function table(el,columns,data,options={}){
 let {pageSize=20,order=-1,desc=false,name='roman',hint=''}=options,pg=0,rows=data.slice();
 function sort(){
  if(order<0)return;
  const fn=columns[order][1];
  rows.sort((x,y)=>{let a=fn(x),b=fn(y);return (desc?-1:1)*(typeof a==='number'&&typeof b==='number'?a-b:String(a??'').localeCompare(String(b??''),'zh-CN',{numeric:true}))});
 }
 function render(){
  const pages=Math.max(1,Math.ceil(rows.length/pageSize));
  el.innerHTML=`<div class="line"><span class="result">${hint}共 <b>${num(rows.length)}</b> 条</span>${download}</div><div class="scroll"><table><thead><tr>${columns.map(([name],i)=>`<th><button data-i="${i}">${name} <small>${i===order?(desc?'↓':'↑'):'↕'}</small></button></th>`).join('')}</tr></thead><tbody>${rows.slice(pg*pageSize,(pg+1)*pageSize).map(r=>`<tr>${columns.map(([,fn,renderer])=>`<td>${renderer?renderer(r):esc(fn(r)??'—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${!rows.length?empty('没有符合当前条件的记录。'):''}<div class="pages"><label>每页 <select>${[10,20,50,100].map(n=>`<option ${n===pageSize?'selected':''}>${n}</option>`).join('')}</select></label><button class="prev" ${pg?'':'disabled'}>上一页</button><span>${pg+1} / ${pages}</span><button class="next" ${pg+1>=pages?'disabled':''}>下一页</button></div>`;
  $$('th button',el).forEach(b=>b.onclick=()=>{desc=order===+b.dataset.i?!desc:false;order=+b.dataset.i;pg=0;sort();render()});
  $('.prev',el).onclick=()=>{pg--;render()};$('.next',el).onclick=()=>{pg++;render()};$('.pages select',el).onchange=e=>{pageSize=+e.target.value;pg=0;render()};
  $('.csv',el).onclick=()=>csv(name,[columns.map(x=>x[0]),...rows.map(r=>columns.map(x=>x[1](r)))]);
 }
 sort();render();
}
const dataUrl=(r,detector)=>{
 const file=r[17].replace(/_wfi\d\d_/,'_wfi'+String(detector).padStart(2,'0')+'_');
 return 'https://mast.stsci.edu/search/roman/api/v0.1/retrieve_product?product_name='+encodeURIComponent(file+'_uncal.asdf');
};
function detailRows(el,rows,hits){
 const columns=[['PID',r=>r[1],r=>link(r[1])],['Visit ID',r=>r[0].slice(0,19)],['曝光序号',r=>r[0].slice(20)],['观测 UTC',r=>r[2],r=>esc(time(r[2],23))],['元件',r=>r[3],r=>bandTag(r[3])],['积分 s',r=>r[5],r=>num(r[5],5)],['目标',r=>r[11]],['类型',r=>r[4]],['产品',r=>level(r[6])],['计划导星',r=>r[12]||'未知'],['探测器',r=>det(r),r=>tagged(det(r)+'/18',det(r)===18?'':'warn')],['足迹',r=>r[18]],['RA °',r=>r[9]],['Dec °',r=>r[10]],['Pipeline',r=>r[13]],['CRDS',r=>r[14]],['文件生成 UTC',r=>r[15]],['首次发现 UTC',r=>r[16]],['代表文件集',r=>r[17]],['L1 原始数据',r=>dataUrl(r,Math.log2(r[7]&-r[7])+1),r=>{
  const d=hits?.get(r.idx)||Array.from({length:18},(_,i)=>i+1).filter(i=>r[7]&(1<<(i-1)));
  return r[6].includes('1')?`<details><summary>选择芯片</summary><div class="raw">${d.map(i=>external(dataUrl(r,i),'WFI'+String(i).padStart(2,'0'))).join(' ')}</div></details>`:'—';
 }]];
 if(rows.some(r=>r[1]===1088))columns.splice(10,0,['实核 WFI01 · 12/16',r=>r[1]===1088&&r[16].startsWith('2026-12-13')?(r[3]==='F106'?'WIM / GUIDESTAR':'NONE / DEFAULT'):'未核验']);
 if($('.mapcard'))columns.splice(3,0,['足迹视图',r=>r[0],r=>r[18]?`<button class="bare" data-exposure="${r.idx}">${ico('center',14)} 单帧</button>`:'—']);
 if(hits)columns.splice(6,0,['命中芯片',r=>hits.get(r.idx).map(j=>'WFI'+String(j).padStart(2,'0')).join(' ')]);
 table(el,columns,rows,{name:'WFI_exposures',pageSize:10});
}
function mapArea(p){
 return `<section class="card mapcard"><div class="line"><h2>${p?'项目天区':'观测天区'}</h2><div class="controls"><div class="segments"><button class="sel" id="eq">赤道坐标</button><button id="gal">银河坐标</button></div>${select('paint',[['count','曝光次数'],['sec','曝光时间'],['band','滤镜 / 色散元件'],['pid','PID']],'着色方式')}</div></div>
 <form class="map-form" id="point">${coords()}<button class="primary">${ico('center')} 查询覆盖</button><button type="button" class="bare" id="example">示例坐标</button><div class="push"></div>${datefield('start','观测起始 · UTC')}${datefield('end','观测截止 · UTC')}${field('变化范围',select('fresh',[['','全部对天'],['added','本次新增曝光'],['area','扩展覆盖的曝光']],'变化范围'))}</form>
 <div id="solo" hidden></div><div class="skybox"><canvas aria-label="全天图，点击蓝色标记或输入坐标查看覆盖"></canvas><div class="tip" hidden></div><div class="tools"><button id="in" aria-label="放大">＋</button><button id="out" aria-label="缩小">−</button><button id="all" aria-label="返回全天">${ico('sky')}</button></div><span class="mapnote"></span><span id="zoom"></span></div>
 <div class="legend"><div id="scale"></div><span id="hint"></span></div><div id="selection" aria-live="polite"></div></section>`;
}
function useMap(rows,p){
 let subset,hits=null,query=null,req=0,only=null;
 const box=$('#selection'),env={geo,cat,select:pick,isNew:r=>changes.has(r[0]),update:(z,g,n)=>{
   $('#zoom').textContent=z.toFixed(z<5?1:0)+'×';
   $('#hint').textContent=z<45?`${n} 个观测点组 · 点击标记放大${g?'':' · 虚线为银道面'}`:'探测器足迹 · 拖动平移，点击查询覆盖';
 },tooltip:(p,f,g)=>(f?`${uniq(f.rr.map(r=>'PID '+r[1])).slice(0,3).join(' ')}\n${f.rr.length} 次曝光${f.sca?' · WFI'+f.sca:''}\n`:'')+(g?'l, b  ':'RA, Dec  ')+(g||p).map(a=>a.toFixed(4)+'°').join('  '),status:t=>$('.mapnote').textContent=t};
 const map=S.atlas($('canvas'),env);cleanup=()=>{req++;map.destroy()};
 function filter(){
   const m=$('#paint').value;const fresh=$('#fresh').value;env.markNew=!!fresh;
   subset=only?[only]:rows.filter(r=>r[8]&&betweenDates(r,$('#start').value,$('#end').value)&&(!fresh||(fresh==='area'?r[23]>0:changes.has(r[0]))));
   $('#solo').hidden=!only;$('#solo').innerHTML=only?`<div class="line"><span>单次曝光　${link(only[1])} · ${esc(only[0])} · ${esc(only[3])} · ${num(only[5],2)} s</span><button id="noSolo">返回全部足迹</button></div>`:'';
   if(only)on('#noSolo',()=>{only=null;filter()});
   map.set(subset,m);
   const keys=m==='pid'?uniq(subset.map(r=>r[1])).sort((a,b)=>a-b):S.bands.filter(b=>subset.some(r=>r[3]===b));
   $('#scale').innerHTML=m==='band'||m==='pid'?keys.map(k=>`<span><i style="background:${S.palette[(m==='pid'?+k:S.bands.indexOf(k))%10]}"></i>${esc(k)}</span>`).join(''):`<span>少</span><span class="ramp">${S.ramp.map(c=>`<i style="background:${c}"></i>`).join('')}</span><span>多　${m==='count'?'曝光次数':'累计秒数'}</span>`;
   if(query)pick(query,null);else box.innerHTML=subset.length?'':empty('当前筛选下没有对天观测。');
 }
 async function pick(point,group){
   const n=++req;query=group?null:point;
   $('#ra').value=point[0].toFixed(7);$('#dec').value=point[1].toFixed(7);
   box.innerHTML='<p class="soft">正在匹配探测器足迹…</p>';
   try{
    hits=group?null:await geo.find(point);
    if(n!==req)return;
    const matches=group||subset.filter(r=>hits.has(r.idx));
    const pp=uniqs(matches);
    box.innerHTML=`<div class="selection"><h3>${group?'所选观测点组':'坐标覆盖'} · ${num(matches.length)} 次曝光</h3><p>${num(pp.length)} 个 PID　${num(visits(matches))} 个 Visit　${num(sum(matches),2)} s　${group?'点击芯片可检查具体坐标':'RA '+point[0].toFixed(6)+'° · Dec '+point[1].toFixed(6)+'°'}</p><div class="links">${pp.map(link).join('')}</div></div><div id="hitlist"></div>`;
    if(matches.length)detailRows($('#hitlist'),matches,hits);
    else $('#hitlist').innerHTML=empty('当前条件下没有命中可用足迹。请检查坐标、日期和芯片间隙。');
    box.scrollIntoView({block:'nearest',behavior:'smooth'});
   }catch(e){if(req===n)box.innerHTML=empty('未能完成覆盖查询，请重新查询。')}
 }
 for(const s of ['#paint','#start','#end','#fresh'])on(s,()=>{if(s!=='#paint')only=null;filter()},'change');
 on('#view',e=>{const id=e.target.closest('[data-exposure]')?.dataset.exposure;if(!id)return;
 const r=cat.rows[+id];if(!r?.[8]||!r[18]||r[9]==null)return;
 query=null;only=r;req++;filter();map.focus([r[9],r[10]],225);$('.mapcard').scrollIntoView({behavior:'smooth',block:'center'})});
 on('#eq',()=>switchFrame(false));on('#gal',()=>switchFrame(true));
 function switchFrame(g){$('#eq').classList.toggle('sel',!g);$('#gal').classList.toggle('sel',g);map.change(g)}
 on('#in',()=>map.move(2));on('#out',()=>map.move(.5));on('#all',()=>{map.reset();box.innerHTML='';query=null;req++;only=null;filter()});
 on('#point',e=>{e.preventDefault();try{const q=readPoint();map.focus(q);pick(q,null)}catch(e){box.innerHTML=empty(e.message)}},'submit');
 on('#example',()=>{const r=rows.find(r=>r[8]&&r[9]!=null);const a=!p||p===1088?[264.4968786,73.0944214]:r?[r[9],r[10]]:null;if(!a)return;$('#ra').value=a[0];$('#dec').value=a[1];$('#point').requestSubmit()});
 filter();
 if(p){const r=subset.find(r=>r[18]);if(r)map.focus([r[9],r[10]],115)}
}
function uniqs(rows){return uniq(rows.map(r=>r[1]))}
function home(){
 let most=log[0],ok=most.day===today()&&most.result==='ok',interval=latest.since!==dayAdd(snap.day,-1);
 $('#view').innerHTML=title('全天观测分布',`Roman 广域成像仪 · WFI　<span class="muted">公开成像、光谱与定标</span>`,`<a class="status" href="#/log"><i></i>最近成功更新　${jst(snap.at).slice(0,16)} JST</a>`)+
 stats([['公开项目',num(Object.keys(P).length),'PID'],['观测访问',num(snap.visits),'Visit'],['独立曝光',num(snap.total),'次'],['累计曝光',num(sum(rr)/3600,2),'h'],['天空覆盖',num(snap.area,3),'deg²'],[interval?'本次新增 · 跨日':'今日新增',ok||interval?`+${num(most.counts.pid)} <small>PID</small>　+${num(most.counts.exp)}`:'—','次']])+mapArea()+`<div class="line note"><span>全天图仅含对天曝光。本次新增足迹约 ${num(most.counts.area,3)} deg²。${interval?`本次变化涵盖 ${latest.since} 至 ${snap.day}，无法拆分到每天。`:'新增按网站首次发现统计。'}</span><a href="#/log">查看变化明细 →</a></div>`;
 useMap(rr);
}
function search(){
 const opts=(id,a,label)=>select(id,[['','不限'],...a],label);
 $('#view').innerHTML=title('全部 PID 检索','组合筛选同一次曝光的属性。按项目汇总匹配的 Visit、曝光与积分时间。')+
 `<section class="card"><form id="searchForm"><div class="fields">${field('PID、PI、项目名称、目标或 Visit ID','<input id="q" type="search" placeholder="例如 1088、Abell 或项目关键词">','span2')}${coords()}${field('半径 · 角分','<input type="number" id="radius" min="0" max="10800" step="any" value="0">')}
 ${field('观测模式',opts('mode',['成像','GRISM','PRISM','定标 / 工程'],'观测模式'))}${field('滤镜',opts('band',S.bands.slice(0,8),'滤镜'))}${field('产品级别',opts('lev',['L1','L2','L3','L4'],'级别'))}${field('计划导星',opts('guide',['有','无','未知'],'计划导星'))}${field('最近一次检查',opts('change',['新项目','有变化','新增曝光','重新处理'],'变化'))}
 ${datefield('a','开始观测 · UTC')+datefield('b','截止观测 · UTC')+datefield('c','首次发现自 · JST')+datefield('d','首次发现至 · JST')}
 <div class="controls actions"><button type="reset">清除</button><button class="primary">${ico('search')} 检索</button></div></div><p class="soft" id="searchNote">半径 0 表示精确落在芯片内，非零半径查找与圆形天区相交的足迹。</p></form></section>
 <section class="card"><div id="projects"></div><details id="matched"><summary>逐次查看匹配曝光</summary><div id="matches"></div></details></section>`;
 let id=0,current=[],hit=null;
 const val=s=>$('#'+s).value.trim();
 async function run(){
    const task=++id;const s=val('q').toLowerCase().replace(/^pid\s*/,'');
    let h=null;
    try{
      if(val('ra')||val('dec')){
        $('#searchNote').textContent='正在查询球面足迹…';
        h=await geo.find(readPoint(),+val('radius')/60);
      }
      if(task!==id)return;
      const mode=val('mode'),band=val('band'),lev=val('lev').slice(1),g=val('guide'),ch=val('change'),a=val('a'),b=val('b'),c=val('c'),d=val('d');
      if((a&&b&&a>b)||(c&&d&&c>d))throw Error('开始日期应早于或等于截止日期。');
      const selected=new Set(Object.values(P).filter(p=>[p.pid,p.title,p.pi,p.institute].join(' ').toLowerCase().includes(s)).map(p=>p.pid));
      const changeOK=r=>{const z=latest.events[r[1]];return !ch||!!z&&(ch==='新项目'?z.new:ch==='有变化'?z.items.length:ch==='新增曝光'?changes.has(r[0]):z.items.some(item=>item[0]===r[0]&&item[6].REPROCESSED))};
      const rows=rr.filter(r=>(!h||h.has(r.idx))&&(!s||selected.has(r[1])||r[11].toLowerCase().includes(s)||r[0].includes(s))&&(!mode||bandClass(r)===mode)&&(!band||r[3]===band)&&(!lev||r[6].includes(lev))&&(!g||guide(r)===g)&&betweenDates(r,a,b)&&(!(c||d)||between(jst(r[16]).slice(0,10),c,d))&&changeOK(r));
      const groups=group(rows,r=>r[1]),data=Array.from(groups,([pid,rs])=>({...P[pid],rs,n:rs.length,vis:visits(rs),sec:sum(rs),targets:uniq(rs.map(r=>r[11]).filter(Boolean)),bands:uniq(rs.map(r=>r[3])),lev:uniq(rs.flatMap(r=>r[6].split(','))).sort().map(v=>'L'+v).join(' '),first:rs.map(r=>r[16]).sort()[0]}));
      const small=x=>`<span class="cell">${esc(x||'—')}</span>`;
      $('#searchNote').textContent=`匹配 ${num(data.length)} 个项目、${num(rows.length)} 次曝光、${num(sum(rows),2)} s。${h?'已按探测器足迹筛选。':'半径 0 表示精确落在芯片内。'}`;
      table($('#projects'),[['PID',p=>p.pid,p=>link(p.pid)],['项目名称',p=>p.title,p=>small(p.title)],['PI',p=>p.pi,p=>small(p.pi)],['目标',p=>p.targets.join(' / '),p=>small(p.targets.slice(0,2).join('、')+(p.targets.length>2?' 等 '+p.targets.length+' 个':''))],['Visit',p=>p.vis],['曝光',p=>p.n],['积分 s',p=>+p.sec.toFixed(5),p=>num(p.sec,2)],['元件',p=>p.bands.join(' '),p=>small(p.bands.join(' '))],['产品',p=>p.lev],['观测 UTC',p=>range(p.rs)],['最早发现 JST',p=>jst(p.first)],['计划导星',p=>uniq(p.rs.map(guide)).join(' / ')]],data,{name:'Roman_PID',order:0});
      current=rows;hit=h;if($('#matched').open)detailRows($('#matches'),rows,h);
    }catch(e){$('#searchNote').textContent='查询未完成。'+e.message;$('#projects').innerHTML='';$('#matches').innerHTML='';current=[]}
 }
 on('#searchForm',e=>{e.preventDefault();run()},'submit');on('#searchForm',()=>setTimeout(run,0),'reset');
 on('#matched',()=>{if($('#matched').open)detailRows($('#matches'),current,hit)},'toggle');
 run();
}
function bar(data,unit,kind=''){
 const top=Math.max(.000001,...data.map(x=>x[1]));
 return `<div class="bars">${data.map(([k,n,ref])=>`<div class="bar" title="${attr(k+' · '+num(n,unit==='s'?2:0)+' '+unit)}">${kind==='pid'?link(k):`<span>${esc(k)}</span>`}<div><b style="width:${100*n/top}%"></b></div><strong>${num(n,unit==='s'?2:0)} ${unit}</strong>${ref!=null?`<small>${num(ref)} 次</small>`:''}</div>`).join('')||empty('暂无数据')}</div>`;
}
const byBand=rows=>Array.from(group(rows,r=>r[3]),([k,rs])=>[k,sum(rs),rs.length]).sort((a,b)=>b[1]-a[1]);
function pidPage(p){
 const rs=byPid.get(p),v=P[p];if(!rs||!v){$('#view').innerHTML=empty('未找到此公开 PID。')+'<a href="#/search">返回检索</a>';return}
 const levels=uniq(rs.flatMap(r=>r[6].split(','))).sort().map(i=>'L'+i);
 const known=i=>uniq(rs.map(r=>r[i]).filter(Boolean)).join('、')||'归档未提供';
 const verified=p===1088?`<div class="callout"><b>PID 1088 · WFI01 文件头核验</b><p>2026-12-16 核对了 106 个 WFI01 的 _cal.asdf 文件头。49 次 F106 为 WIM / GUIDESTAR，45 次 GRISM 和 12 次 PRISM 为 NONE / DEFAULT。此结论仅适用于所核验的曝光与文件版本。</p><a href="PID1088_WFI01.csv" download>下载 106 条文件头核验记录 ↓</a></div>`:'';
 $('#view').innerHTML=`<a href="#/search" class="crumb">← 全部 PID</a>`+title('PID '+p,esc(v.title),`<div class="controls"><button id="copy">${ico('copy')} 复制链接</button>${external(program(p),'STScI 项目')} ${external(urlM,'MAST WFI')}</div>`)+stats([['Visit',num(visits(rs))],['独立曝光',num(rs.length),'次'],['累计积分',num(sum(rs),2),'s'],['对天曝光',num(rs.filter(r=>r[8]).length),'次'],['18 芯片齐全',num(rs.filter(r=>det(r)===18).length),'次'],['产品层级',levels.join(' ')]] )+
 `<div class="grid"><section class="card"><h2>项目资料</h2><dl>${[['PI',v.pi||'未公开'],['机构',v.institute||'未提供'],['科学 / 技术目标',v.goal||v.title],['项目类型',v.category],['首次观测 UTC',time(rs[0][2])],['最近观测 UTC',time(rs.at(-1)[2])],['Pipeline',known(13)],['CRDS context',known(14)]].map(([k,t])=>`<dt>${k}</dt><dd>${esc(t)}</dd>`).join('')}</dl></section>
 <section class="card"><h2>各元件累计曝光</h2>${bar(byBand(rs),'s')}<h3>归档计划导星 · guide_mode</h3><p>${Array.from(group(rs,r=>r[12]||'未知'),([k,a])=>tagged(k+' · '+a.length+' 次')).join(' ')}</p>${verified}<p class="soft">计划模式不能单独确认实际锁星质量。</p></section></div>
 ${rs.some(r=>r[8])?mapArea(p):'<section class="card">仅有内部定标或待核观测，不绘入实际天区。</section>'}
 <section class="card"><div class="line"><h2>Visit 与逐次曝光</h2><div class="controls">${select('vb',[['','全部元件'],...uniq(rs.map(r=>r[3]))],'元件')}<input id="visit" type="search" placeholder="Visit ID 或曝光号"><button id="clear">全部 Visit</button></div></div>
 <details><summary>按 Visit 汇总 · 点击编号筛选曝光</summary><div id="visits"></div></details><div id="exps"></div><p class="soft">横向滚动可查看文件生成时间、首次发现时间、Pipeline、CRDS 及原始 ASDF 下载。公开层级为关联产品并集。</p></section>
 <section class="card"><h2>项目更新记录</h2><div id="history"></div></section>`;
 on('#copy',async()=>{const href=location.href;try{await navigator.clipboard.writeText(href);$('#copy').textContent='已复制'}catch{prompt('复制链接',href)}});
 if($('canvas'))useMap(rs,p);
 const visitrows=Array.from(group(rs,r=>r[0].slice(0,19)),([id,a])=>({id,n:a.length,s:sum(a),b:uniq(a.map(r=>r[3])).join(' '),t:a[0][2],target:a[0][11]}));
 table($('#visits'),[['Visit ID',x=>x.id,x=>`<button class="bare" data-visit="${x.id}">${x.id}</button>`],['观测 UTC',x=>time(x.t)],['目标',x=>x.target],['元件',x=>x.b],['曝光次数',x=>x.n],['积分 s',x=>+x.s.toFixed(5)]],visitrows,{name:'PID'+p+'_visits',pageSize:10});
 function filter(){const v=$('#visit').value,b=$('#vb').value;detailRows($('#exps'),rs.filter(r=>r[0].includes(v)&&(!b||r[3]===b)))}
 on('#visits',e=>{if(e.target.dataset.visit){$('#visit').value=e.target.dataset.visit;$('#vb').value='';filter();$('#exps').scrollIntoView({block:'start'})}});
 on('#visit',filter,'input');on('#vb',filter,'change');on('#clear',()=>{$('#visit').value=$('#vb').value='';filter()});filter();
 const history=$('#history');
 history.innerHTML=log.map((j,i)=>`<details data-log="${i}"><summary>${j.day}　${j.result==='failed'?'检查失败':i===0?brief(latest.events[p]):'展开查看'}</summary><div class="entry"></div></details>`).join('');
 $$('details',history).forEach(el=>el.ontoggle=async()=>{if(!el.open)return;const j=log[+el.dataset.log],box=$('.entry',el);
   if(!j.changes){box.textContent=j.notice;return}
   try{const z=(await events(j.changes)).events[p];if(z)eventDetail(box,z);else box.textContent='当时尚未收录该项目。'}catch{box.textContent='日志加载失败，请重试。'}
 });
}
function brief(z){return !z?'尚未收录':z.items.length?`新增 ${z.visits.length} 个 Visit，${z.items.filter(i=>i[6]['NEW EXPOSURE']).length} 次曝光 · ${z.items.length} 条变化`:'曝光与可比较字段均无变化'}
const metaLabels={2:'观测时间',3:'元件',4:'类型',5:'曝光秒数',6:'产品级别',7:'探测器掩码',8:'对天',9:'RA',10:'Dec',11:'目标',12:'guide_mode',13:'Pipeline',14:'CRDS',18:'多边形数',19:'足迹摘要'};
function eventDetail(el,z){
 const data=z.items.map(([key,utc,b,sec,file,first,diff])=>[key.slice(0,19),key.slice(20),Object.keys(diff).join(' / '),b,sec,Object.values(diff).flat().map(([i,a,b])=>metaLabels[i]+' '+a+' → '+b).join(' · '),utc,file,first]);
 el.innerHTML=(z.visits.length?`<details><summary>NEW VISIT · ${z.visits.length} 个新增 Visit</summary><p class="ids">${z.visits.map(esc).join('　')}</p></details>`:'')+`<div class="changes"></div>`;
 if(data.length)table($('.changes',el),['Visit ID','曝光号','变化类型','元件','秒','变更前后','观测 UTC','文件生成 UTC','首次发现 UTC'].map((k,i)=>[k,r=>r[i]]),data,{name:'Roman_updates',pageSize:10});
 else $('.changes',el).innerHTML=empty('可比较字段无变化。');
}
function logPage(day){
 const i=Math.max(0,log.findIndex(j=>j.day===day)),j=log[i];
 $('#view').innerHTML=title('每日更新日志','按东京日期保存每次检查。新增表示首次发现公开记录，实际观测可能更早。',select('day',log.map(j=>[j.day,j.day+' · '+(j.result==='ok'?'检查成功':'检查失败')]),'检查日期'))+
 `<div id="daily"></div><details class="card"><summary>如何判断重新处理和新增产品</summary><p>NEW PID、NEW VISIT、NEW EXPOSURE 分别标记新项目、新访问与独立曝光。NEW PRODUCT 表示既有曝光出现新的产品层级。REPROCESSED 要求两次采集的 Pipeline 版本或 CRDS context 均有记录且不同。METADATA UPDATE 包括坐标、足迹、时长等变动。文件日期单独变化不视为重处理。</p><p>12 月 13 日历史表没有文件头版本及完整足迹，这些字段从第一份正式快照开始比较。相同版本覆盖原文件可能无法识别。</p></details>`;
 $('#day').value=j.day;on('#day',e=>location.hash='#/log/'+e.target.value,'change');
 const el=$('#daily');
 if(j.result==='failed'){el.innerHTML=`<p class="alert">${esc(j.notice)} · ${jst(j.at)} JST</p>`;return}
 events(j.changes).then(o=>{
  const c=j.counts,interval=o.since!==dayAdd(j.day,-1);
  el.innerHTML=`<div class="line section"><h2>${o.since} → ${j.day}　${tagged(interval?'跨日期间变化':'单日变化','ok')}</h2><span class="soft">检查时间 ${jst(j.at)} JST</span></div>${interval?'<p>两份快照之间没有逐日采集，无法将变化归到某一天。</p>':''}`+stats([['新增 PID','+'+c.pid],['新增 Visit','+'+num(c.visit)],['新增曝光','+'+num(c.exp)],['新增产品层级',num(c.product),'次曝光'],['重新处理',num(c.version),'次曝光'],['元数据变化',num(c.meta),'次曝光']])+
  `<section class="card"><div class="line"><h2>按项目查看</h2><div class="controls"><input id="pidq" type="search" placeholder="输入 PID"><label class="check"><input type="checkbox" id="changedOnly">仅变化项目</label>${download}</div></div><div id="logList"></div></section>`;
  const data=Object.entries(o.events).sort((a,b)=>b[1].items.length-a[1].items.length);
  function draw(){
   const shown=data.filter(([p,z])=>p.includes($('#pidq').value.trim())&&(!$('#changedOnly').checked||z.items.length));
   $('#logList').innerHTML=shown.map(([p,z])=>`<details data-p="${p}"><summary><b>PID ${p}</b>　${z.new?tagged('NEW PID','ok'):''} ${brief(z)}<span class="right">当前 ${num(z.current)} 次</span></summary><div class="line">${link(p)}<span>${uniq(z.items.flatMap(i=>Object.keys(i[6]))).map(a=>tagged(a)).join(' ')}</span></div><div class="ev"></div></details>`).join('')||empty('没有符合条件的变化。');
   $$('#logList details').forEach(d=>d.ontoggle=()=>{if(d.open)eventDetail($('.ev',d),o.events[d.dataset.p])});
   $('.csv',el).onclick=()=>csv('Roman_'+j.day,[['PID','new_pid','new_visit','new_exp','new_seconds','changed','total'],...shown.map(([p,z])=>[p,z.new,z.visits.length,z.items.filter(i=>i[6]['NEW EXPOSURE']).length,z.sec,z.items.length,z.current])]);
  }
  on('#pidq',draw,'input');on('#changedOnly',draw,'change');draw();
 }).catch(()=>el.innerHTML=empty('日志文件读取失败，请重新载入。'));
}
function chart(title,series,unit,color='#1e40af'){
 if(!series.length)return `<section class="card"><h2>${title}</h2>${empty('所选日期暂无记录。')}</section>`;
 const max=Math.max(.001,...series.map(r=>r[1])),last=series.at(-1);
 const h=150,w=520,pt=series.map(([d,n],i)=>[44+(series.length>1?i/(series.length-1):.5)*(w-60),h+12-n/max*h]);
 let line=pt.map(([x,y])=>x+','+y).join(' '),width=Math.min(46,435/series.length);
 return `<section class="card chart"><div class="line"><h2>${title}</h2><span>${unit}</span></div>
 <svg viewBox="0 0 526 192" role="img" aria-label="${attr(title)}">${[0,.5,1].map(q=>`<text x="39" y="${16+h*q}" text-anchor="end">${max<.01&&q!==1?'0':num(max*(1-q),max<10?2:0)}</text><path d="M45 ${12+h*q}H508" stroke="#dfe7f1" stroke-dasharray="4 4"/>`).join('')}
 ${series.length===1?`<rect fill="${color}" x="${pt[0][0]-width/2}" y="${pt[0][1]}" width="${width}" height="${h+12-pt[0][1]}" rx="4"/>`:`<polygon fill="${color}10" points="44,162 ${line} 504,162"/><polyline fill="none" stroke="${color}" stroke-linejoin="round" stroke-width="2.2" points="${line}"/>`}
 ${pt.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${pt.length>75?1.2:3}" fill="${color}"/><rect x="${x-230/pt.length}" width="${460/pt.length}" height="171" fill="transparent" tabindex="0" data-text="${attr(series[i][0]+'　'+num(series[i][1],unit==='次'||unit==='个'?0:3)+' '+unit)}"><title>${series[i][0]} · ${series[i][1]}</title></rect>`).join('')}
 <text x="44" y="185">${series[0][0]}</text>${series.length>1?`<text x="504" text-anchor="end" y="185">${last[0]}</text>`:''}</svg><p class="reading">${last[0]}　${num(last[1],unit==='次'||unit==='个'?0:3)} ${unit}</p></section>`;
}
function trends(){
 $('#view').innerHTML=title('曝光统计与趋势','区分网站发现日期与望远镜观测日期。图表悬停可读数，筛选区间可导出。')+
 `<section class="card line"><div class="controls">${select('period',[['all','全部历史'],['7','最近 7 天'],['30','最近 30 天'],['custom','自定义日期']],'时间范围')}<input aria-label="起始" id="from" type="date"><span>至</span><input aria-label="结束" id="to" type="date"></div>${download}</section><div id="charts"></div>`;
 const start=rr[0][2].slice(0,10);
 function draw(){
   const a=$('#from').value,b=$('#to').value;
   if(!a||!b||a>b){$('#charts').innerHTML=empty('请选择有效的日期区间。');return}
   const records=log.filter(j=>j.result==='ok'&&between(j.day,a,b)).reverse(),obs=rr.filter(r=>betweenDates(r,a,b));
   const d=group(rr,r=>r[2].slice(0,10)),series=[];let area=0,g=0,p=0;
   for(const [day,rs] of d){
     area+=sum(rs,r=>r[22]);g+=sum(rs.filter(r=>r[3]==='GRISM'))/3600;p+=sum(rs.filter(r=>r[3]==='PRISM'))/3600;
     if(between(day,a,b))series.push([day,area,g,p,sum(rs)/3600,rs.length]);
   }
   const match=k=>records.map(j=>[j.day,k==='sec'?j.counts.sec/3600:j.counts[k]]);
   const trend=i=>series.map(row=>[row[0],row[i]]);
   const rank=Array.from(group(obs,r=>r[1]),([k,rs])=>[k,sum(rs),rs.length]).sort((a,b)=>b[1]-a[1]).slice(0,10);
   const modes=Array.from(group(obs,bandClass),([k,rs])=>[k,sum(rs),rs.length]);
   const fields=Array.from(group(obs.filter(r=>r[8]&&r[9]!=null),r=>Math.floor(r[9])+'° / '+Math.floor(r[10])+'°'),([k,rs])=>[k,rs.length]).sort((a,b)=>b[1]-a[1]).slice(0,10);
   $('#charts').innerHTML=`<h2 class="section">归档新增 · 检查日期 JST</h2><p class="soft">仅展示成功检查的日期。第一条变化是从 2026-12-13 到首次采集的区间合计，缺少快照的日期不补零。</p>
   <div class="grid three">${chart('新增 PID',match('pid'),'个')+chart('新增独立曝光',match('exp'),'次')+chart('新增曝光时间',match('sec'),'h')}</div>
   <h2 class="section">累计进度 · 观测日期 UTC</h2><p class="soft">按公开数据中的实际观测日累加，包含区间开始前的观测。各图仅列有观测的日期。</p>
   <div class="grid three">${chart('累计覆盖面积',trend(1),'deg²')+chart('GRISM 累计曝光',trend(2),'h','#087e95')+chart('PRISM 累计曝光',trend(3),'h','#6957ba')}</div>
   <h2 class="section">区间内的曝光 · UTC</h2><div class="grid"><section class="card"><h2>元件积分与曝光次数</h2>${bar(byBand(obs),'s')}</section>
   <section class="card"><h2>成像、光谱与定标占比</h2><div class="stack">${modes.map(([k,n,l],i)=>`<div title="${k}" style="background:${S.palette[i]};width:${l/obs.length*100}%"></div>`).join('')}</div>${modes.map(([k,n,l],i)=>`<p class="line"><span class="band"><i style="background:${S.palette[i]}"></i>${k}</span><b>${num(l)} 次 · ${num(l/obs.length*100,1)}%</b></p>`).join('')}<p class="soft">按独立曝光次数计算占比，波前测试计入定标 / 工程。</p></section>
   <section class="card"><h2>累计积分最长的 PID</h2>${bar(rank,'s','pid')}</section><section class="card"><h2>重复指向最多的天区</h2><p class="soft">按曝光中心所在的 1° × 1° 赤道坐标格统计，标注左下角 RA / Dec。精确覆盖次数请用全天图坐标查询。</p>${bar(fields,'次')}</section></div>`;
   $$('.chart [data-text]').forEach(r=>{r.onfocus=r.onpointerenter=()=>$('.reading',r.closest('.card')).textContent=r.dataset.text});
   $('.csv').onclick=()=>csv('Roman_trends',[['date','basis','PID_new','exp_new','hours_new','area_deg2','GRISM_h','PRISM_h','hours','exposures'],...records.map(j=>[j.day,'check_JST',j.counts.pid,j.counts.exp,j.counts.sec/3600]),...series.map(([d,...v])=>[d,'observed_UTC','','','',...v])]);
 }
 function set(){const v=$('#period').value;if(v!=='custom'){$('#from').value=v==='all'?start:dayAdd(snap.day,1-Number(v));$('#to').value=snap.day}draw()}
 for(const k of ['#from','#to'])on(k,()=>{$('#period').value='custom';draw()},'change');
 on('#period',set,'change');set();
}
function route(){
 cleanup();cleanup=()=>{};serial++;
 const [,k='sky',id]=location.hash.split('/');
 head(k==='pid'?'search':k);window.scrollTo(0,0);
 if(k==='pid')pidPage(+id);else if(k==='search')search();else if(k==='log')logPage(id);else if(k==='stats')trends();else home();
}
try{
 snap=await (await fetchOk('./snapshot.json')).json();
 if(snap.empty){app.innerHTML=`<div class="initial"><img src="roman.svg" width="48" alt=""><h1>Roman Observation Explorer</h1><p>首次全量采集与校验正在进行。通过完整性检查后，这里将显示 WFI 全天图和项目目录。</p><button onclick="location.reload()">重新检查</button></div>`;return}
 log=snap.journal;[cat,latest]=await Promise.all([load(snap.catalog),events(log.find(j=>j.result==='ok').changes)]);
 P=cat.projects;rr=cat.rows;rr.forEach((x,i)=>x.idx=i);byPid=group(rr,r=>r[1]);geo=S.model(cat,load);
 changes=new Set(Object.values(latest.events).flatMap(z=>z.items.filter(i=>i[6]['NEW EXPOSURE']).map(i=>i[0])));
 window.addEventListener('hashchange',route);route();
}catch(e){console.error(e);app.innerHTML=`<div class="initial"><h2>暂时无法读取 WFI 快照</h2><p>${esc(e.message)} · 请使用支持 gzip 解压的现代浏览器。</p><button onclick="location.reload()">重试</button></div>`}
})();
