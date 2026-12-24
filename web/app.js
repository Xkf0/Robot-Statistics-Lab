const $=s=>document.getElementById(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
window.MNEMO_IMG_BASE='knowledge/images/';
const knowledgeState={records:null,selected:null,scope:null,chapter:0,query:''};
let knowledgePromise=null;
let current=1,activeView='home',revision=0,last=null,saved={};
const graphState={scale:1,collapsed:new Set(),query:'',relationMode:'tree',methodMode:'none',articleMode:true,focus:'1796795867703.702'};
const nodeMap=Object.fromEntries(nodes.map(n=>[n[0],n]));const groupMap=Object.fromEntries(groups);const labelMap={a:'A 成功次数',n:'A 总回合数',b:'B 成功次数',t:'B 总回合数',both:'共同成功',aonly:'仅 A 成功',bonly:'仅 B 成功',neither:'共同失败',blocks:'各块成功总数（逗号分隔）',columns:'各位置成功总数（逗号分隔）',reps:'模拟次数',seed:'随机数种子',target:'预先指定的种子 ID（可留空）'};
function view(v,restoring=false){
 if(!restoring&&v!==activeView){
  savePosition();
  history.pushState({view:v},'');
 }
 activeView=v;
 window.scrollTo(0,0);
 $('menuToggle').setAttribute('aria-expanded','false');
 document.body.dataset.view=v;
 for(const id of ['home','work','guide','map','library'])$(id).hidden=id!==v;
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===v));
 if(v==='map')drawGraph();
 if(v==='library')return renderLibrary();
}
$('menuToggle').onclick=()=>{
 const b=$('menuToggle');
 b.setAttribute('aria-expanded',String(b.getAttribute('aria-expanded')!=='true'));
};
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{
 if(b.dataset.view==='library')openKnowledge(null);
 else view(b.dataset.view);
});
function selectMethod(id){current=id;view('work');render();window.scrollTo(0,0)}
function makeButton(text,handler,cls='chip'){let b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;b.onclick=handler;return b}
function renderMenu(){const holder=$('menu');holder.innerHTML='';for(const cat of [...new Set(methods.map(m=>m[2]))]){let div=document.createElement('div');div.className='group-label';div.textContent=cat;holder.append(div);methods.forEach((m,i)=>{if(m[2]!==cat)return;let b=makeButton('',()=>selectMethod(i+1),'method'+(current===i+1?' active':''));b.innerHTML=`<span>M${String(i+1).padStart(2,'0')}</span>${esc(m[0])}`;holder.append(b)})}}
const selectedExamples={};
function activeExample(id){return reportExamples[id][selectedExamples[id]]}
function field(k,v){
 const report=activeExample(current);
 if(k==='rows'){
  const headers={4:'区块ID,示范数,成功,总数',5:'区块ID,示范数,成功,总数',6:'成功,总数 或 预算,成功,总数',8:'种子,预算,成功,总数'};
  if(report){headers[4]=headers[5]='点位,版本编号,成功,总数';headers[8]='网格行或列,版本,成功,总数'}
  return `<label class="full">实验数据 · ${headers[current]||'成功,总数'}<textarea name="rows" spellcheck="false" aria-label="实验数据">${esc(v)}</textarea><span class="hint">每行一组，使用逗号分隔；可从表格复制制表符分隔数据。</span></label>`;
 }
 const label=report&&k==='target'?'指定网格行或列（可留空）':labelMap[k]||k;
 return `<label class="${typeof v==='string'?'full':''}">${label}<input name="${k}" type="${typeof v==='number'?'number':'text'}" ${typeof v==='number'?'step="1" required':''} value="${esc(v)}"></label>`
}
function render(){renderMenu();const example=activeExample(current);
 const m=[...methods[current-1]];
 if(example && [4,5].includes(current)){
  m[0]=current===4?'Logistic 回归 · 两版本对比':'GEE · 两版本对比';
  m[1]='版本 1 和版本 2 在相同位置上的表现有差别吗？';
  m[3]='相同位置、重复测试，版本作为分组变量';
 }
 if(example && current===7){m[0]='多组精确同质性';m[1]='各组成功率一样吗？';m[3]='独立分组，固定各组测试次数和总成功数'}
 if(example && current===8){m[0]='版本与网格位置效应';m[1]='控制模型版本后，位置还与成功率有关吗？';m[3]='位置和版本作为分类变量；模型须可估计'}
 const data=saved[current]||{...(example?.data||m[6]),confidence:95};$('work').innerHTML=`
  <div class="hero atlas-method-hero"><div class="tag">METHOD ${String(current).padStart(2,'0')} / ${m[2]}</div><h1>${esc(m[0])}</h1><p class="question">${esc(m[1])}</p></div>
  <div class="columns atlas-work-columns">
  <div class="panel atlas-input-panel"><h2>实验数据</h2><p class="hint">适用条件：${esc(m[3])}</p>
  <label class="full">具身取放实验示例<select id="reportExample"><option value="">原始教学示例</option>${reportExamples[current].map((x,i)=>`<option value="${i}" ${i===selectedExamples[current]?'selected':''}>${esc(x.title)}</option>`).join('')}</select></label>
  ${activeExample(current)?`<p class="hint"><a href="https://seer-group.feishu.cn/wiki/PkYCwgTeqi1Dvhkr94mcsPT6nWh" target="_blank" rel="noreferrer">具身取放实验报告</a> · ${esc(activeExample(current).source)}</p>`:''}
  <form id="experiment">
  <div class="formgrid">${Object.entries(data).filter(([k])=>k!=='confidence').map(([k,v])=>field(k,v)).join('')}${[1,3,4,5,9].includes(current)?`<label class="full">置信水平<select name="confidence">${[90,95,99].map(x=>`<option value="${x}" ${x==data.confidence?'selected':''}>${x}%</option>`).join('')}</select></label>`:''}</div>
  <div class="actions"><button type="submit">计算分析</button><button type="button" id="reset" class="secondary">恢复示例</button></div>${current===5?'<p class="hint">同一区块 ID 的行将合并得分；不同 ID 被视为独立聚类。</p>':''}</form></div>
  <div class="panel atlas-result-panel">
  <div class="actions" style="margin:0 0 14px;justify-content:space-between"><h2 style="margin:0">分析结果</h2><button id="download" class="secondary" disabled>导出 JSON</button></div><div id="result" aria-live="polite"><p>正在计算示例数据…</p></div><div id="charts" class="charts atlas-result-charts"></div></div></div>
  <div class="panel knowledge"><div class="panel-head"><h2>数学原理</h2><button type="button" class="secondary" data-knowledge-method="${current}">了解计算原理 →</button></div><div class="formula math-display" id="methodFormula">${esc(m[4])}</div>
  <details><summary>相关概念与推导路径</summary><div class="chips" id="links"></div><div id="reasonRoutes" class="routes"></div></details></div>`;
const f=$('experiment');
f.onsubmit=e=>{e.preventDefault();calculate()};
$('reset').onclick=()=>{delete saved[current];render()};
$('download').onclick=()=>{if(!last)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(last,null,2)],{type:'application/json'}));a.download=`M${current}-analysis.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('reportExample').onchange=e=>{
 if(e.target.value==='')delete selectedExamples[current];
 else selectedExamples[current]=Number(e.target.value);
 delete saved[current];
 render();
 $('reportExample').focus({preventScroll:true});
};
for(const id of methodLinks(current))if(nodeMap[id])$('links').append(makeButton(nodeMap[id][1],()=>showNode(id)));
renderRoutes();addInteraction();renderFormula();let timer;f.addEventListener('input',()=>{if(current===10)return;clearTimeout(timer);timer=setTimeout(()=>{if(f.isConnected&&f.checkValidity())calculate()},350)});calculate()}
function methodLinks(id){return [...new Set([...methods[id-1][5].split(','),...methodRoutes[id-1].flatMap(r=>r[1].split(','))])]}
function labelReportResult(id,data,r,example){
 if(id===4||id===5){
  r.metrics[0][0]='版本 2 对版本 1 的赔率比';
  r.charts[0].title='两版成功概率';
  r.charts[0].xLabel='0 为版本 1，1 为版本 2';
  r.charts[1].title='版本赔率比与置信区间';
  r.note='赔率比为 1 表示两版无差别。'+(id===5?'同一位置的测试按组计算误差。':'按独立回合计算，可用 M5 对照。');
 }else if(id===8){
  const rename=s=>s.replaceAll('预算','版本').replaceAll('种子','网格分组');
  r.note=rename(r.note);
  for(const metric of r.metrics)metric[0]=rename(metric[0]);
  for(const c of r.charts){c.title=rename(c.title);c.labels=c.labels.map(rename)}
 }else if(example.labels && data.rows===example.data.rows){
  r.charts[0].labels=example.labels;
  if(id===6)r.charts[1].labels=example.labels;
 }
}
async function calculate(){
 const id=current,token=++revision,f=$('experiment');
 if(!f||!f.checkValidity())return;
 const data={};
 for(const el of f.elements)if(el.name)data[el.name]=el.type==='number'?Number(el.value):el.value;
 data.confidence=Number(data.confidence||95);
 saved[id]=data;last=null;$('download').disabled=true;
 $('result').innerHTML='<p>计算中…</p>';$('charts').innerHTML='';
 try{
  const res=await fetch('/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({method:id,data})});
  const r=await res.json();
  if(token!==revision||id!==current)return;
  if(!res.ok)throw Error(r.error||'计算失败');
  const example=activeExample(id);
  if(example)labelReportResult(id,data,r,example);
  last={method:id,input:data,...r};
  $('result').innerHTML=`<div class="metrics">${r.metrics.map(([k,v])=>`<div class="metric"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div><div class="note">${esc(r.note)}</div>`;
  $('download').disabled=false;
  for(const c of r.charts){
   const div=document.createElement('div');div.className='panel chart';
   div.innerHTML=`<h3>${esc(c.title)}</h3>${chart(c)}`;$('charts').append(div);
  }
 }catch(e){if(token===revision&&id===current)$('result').innerHTML=`<div class="error">${esc(e.message)}</div>`}
}
function nice(v){return Math.abs(v)<.001&&v!==0?v.toExponential(1):Number(v.toPrecision(3)).toString()}
function chart(c){const W=600,H=260,L=66,R=20,T=18,B=49;let a=[];const add=s=>a.push(s);const text=(x,y,s,anchor='middle')=>`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="11" fill="#637b84">${esc(s)}</text>`;const line=(x,y,X,Y,color='#b9cdca',dash='')=>`<line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="${color}" ${dash?'stroke-dasharray="5 4"':''}/>`;
if(c.type==='ci'){const [min,max]=c.domain,X=x=>L+(W-L-R)*(x-min)/(max-min);const rowH=52;let h=70+c.labels.length*rowH;for(let i=0;i<=4;i++){const v=min+(max-min)*i/4;add(line(X(v),10,X(v),h-35));add(text(X(v),h-13,nice(v)))}if(min<0&&max>0)add(line(X(0),10,X(0),h-35,'#c76728','dash'));c.labels.forEach((l,i)=>{const y=30+i*rowH;add(text(L-8,y+4,l,'end'));add(`<line x1="${X(c.intervals[i][0])}" y1="${y}" x2="${X(c.intervals[i][1])}" y2="${y}" stroke="#1b9e87" stroke-width="7" stroke-linecap="round"><title>${esc(c.intervals[i].map(nice).join(' ~ '))}</title></line><circle cx="${X(c.points[i])}" cy="${y}" r="6" fill="#135c59"><title>${nice(c.points[i])}</title></circle>`)});return `<svg role="img" aria-label="${esc(c.title)}" viewBox="0 0 ${W} ${h}">${a.join('')}</svg>`}
let vals=c.type==='bars'?c.values:c.y;let ymin=c.domain?.[0]??Math.min(0,...vals),ymax=c.domain?.[1]??Math.max(0,...vals,c.threshold??0);if(ymax===ymin)ymax=ymin+1;const Y=y=>T+(H-T-B)*(ymax-y)/(ymax-ymin);for(let i=0;i<=4;i++){const v=ymin+(ymax-ymin)*i/4;add(line(L,Y(v),W-R,Y(v)));add(text(L-7,Y(v)+4,nice(v),'end'))}if(c.threshold!==undefined)add(line(L,Y(c.threshold),W-R,Y(c.threshold),'#c76728','dash'));
if(c.type==='bars'){const step=(W-L-R)/c.values.length;c.values.forEach((v,i)=>{const x=L+i*step+step*.12,w=step*.76;add(`<rect x="${x}" y="${Math.min(Y(v),Y(0))}" width="${w}" height="${Math.abs(Y(v)-Y(0))}" rx="${Math.min(3,w/4)}" fill="#279b8e"><title>${esc(c.labels[i])}: ${nice(v)}</title></rect>`);if(c.tail&&c.tail[i]>0)add(`<rect x="${x}" y="${Y(c.tail[i])}" width="${w}" height="${Y(0)-Y(c.tail[i])}" fill="#d68142"><title>尾部概率 ${nice(c.tail[i])}</title></rect>`);if(i%Math.max(1,Math.ceil(c.values.length/9))===0)add(text(x+w/2,H-25,c.labels[i]))})}else{const xmin=Math.min(...c.x),xmax=Math.max(...c.x),X=x=>L+(W-L-R)*(x-xmin)/(xmax-xmin||1);add(`<polyline points="${c.x.map((x,i)=>`${X(x)},${Y(c.y[i])}`).join(' ')}" fill="none" stroke="#087d76" stroke-width="3"/>`);if(c.scatter)c.scatter.x.forEach((x,i)=>add(`<circle cx="${X(x)}" cy="${Y(c.scatter.y[i])}" r="5" fill="#d68142" stroke="white"><title>观测 ${nice(c.scatter.y[i])}</title></circle>`));for(let i=0;i<=4;i++){const x=xmin+(xmax-xmin)*i/4;add(text(X(x),H-26,nice(x)))}if(c.xLabel)add(text((L+W-R)/2,H-6,c.xLabel))}return `<svg role="img" aria-label="${esc(c.title)}" viewBox="0 0 ${W} ${H}">${a.join('')}</svg>`}
async function showNode(id){
 const n=nodeMap[id];
 if(!n)return;
 const dialog=$('detail'),body=$('detailBody');
 body.innerHTML=`<div class="node-sheet">
  <div class="tag">${esc(groupMap[n[2]])}</div>
  <h1 id="conceptTitle">${esc(n[1])}</h1>
  <div id="nodeReadings"><p role="status">正在加载文章…</p></div>
  <div class="formula">${esc(n[4])}</div>
 </div>`;
 const list=$('nodeReadings');
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
 try{await loadKnowledgeData()}catch(error){list.textContent='文章加载失败：'+error.message;return}
 if(!list.isConnected||!dialog.open)return;
 const primary=recordsForNode(id,false);
 const main=primary.length?primary:recordsForNode(id);
 list.innerHTML=`<p class="node-intro">${esc(n[3])}</p>`;
 if(!main.length)return;
 function readingButton(record){
  const button=makeButton('',()=>{
   dialog.close();
   openKnowledge({record:String(record.id)});
  },'node-reading');
  button.dataset.record=String(record.id);
  button.innerHTML=`<span>${window.mnemoRenderInlineTitle(knowledgeLabel(record))}</span><b>阅读 →</b>`;
  return button;
 }
 list.append(...main.map(readingButton));
}

function renderGuide(){$('guide').innerHTML='<div class="hero"><div class="tag">Decision guide</div><h1>方法指南</h1><p>按你的实验条件选择，找到合适的统计方法。</p></div><div class="panel" id="guided"></div><details class="panel"><summary>按实验类型浏览全部方法</summary><div id="guideGrid"></div></details>';
 const categories=[['单个模型的成功率',[1]],['独立两组：差异及幅度',[2,3]],['配对：同一个测试位置',[9]],['趋势：数据规模变化',[4,5]],['稳定性：区块或种子',[6,7,8]],['位置：保留区块难度',[10]]];for(const [name,ids] of categories){
  const div=document.createElement('section');
  div.innerHTML='<h3>'+esc(name)+'</h3>';
  for(const i of ids)div.append(methodChoice(i));
  $('guideGrid').append(div);
 }
 guideStep('root');
}
function methodChoice(i){
 const b=makeButton('',()=>{
  if($('detail').open)$('detail').close();
  selectMethod(i);
 },'guide-item');
 b.innerHTML='M'+String(i).padStart(2,'0')+' · '+esc(methods[i-1][0])+'<small>'+esc(methods[i-1][1])+'</small>';
 return b;
}
const choices={root:['你当前想回答哪类实验问题？',[['估计单模型成功率','one'],['比较两种模型或实验条件','compare'],['研究示范数与性能趋势','trend'],['研究种子、区块或摆放差异','stable']]],one:['单组成功率',[['计算 Wilson 置信区间',1]]],compare:['两个实验结果是否逐位置一一配对？',[['是，保留配对关系','pair'],['否，独立样本','indep'],['存在相关区块，不能视为独立','cluster']]],pair:['配对实验',[['McNemar 与配对差值',9]]],indep:['独立两组，你希望得到什么？',[['检验是否存在差异',2],['估计差值及其区间',3]]],cluster:['先确认均值模型与独立聚类单位',[['聚类趋势估计 / GEE',5],['同位置配对且对之间独立',9]]],trend:['回合是否可视为相互独立？',[['是：分组二项独立基准',4],['否：按区块聚类',5]]],stable:['实验结构和研究问题？',[['单预算区块波动是否超出二项基准',6],['单预算多种子是否共享成功率',7],['控制预算后是否有持续种子偏移',8],['固定区块难度后位置是否有影响',10]]]};
let guideHistory=[];
function guideStep(id){
 const [q,options]=choices[id],panel=$('guided');
 panel.innerHTML='<h2>'+esc(q)+'</h2><div id="guideOptions"></div>';
 options.forEach(([label,next],i)=>{
  const button=makeButton(label,()=>{
   if(typeof next==='number')selectMethod(next);
   else{guideHistory.push(id);guideStep(next)}
  },'secondary');
  button.setAttribute('aria-label',label);
  if(id==='root')button.insertAdjacentHTML('afterbegin','<span class="artifact item-'+i+'" aria-hidden="true"></span>');
  $('guideOptions').append(button);
 });
 if(id!=='root'){
  const row=document.createElement('div');row.className='actions';
  row.append(makeButton('返回上一步',()=>guideStep(guideHistory.pop()||'root')));
  if(guideHistory.length>1)row.append(makeButton('重新选择',()=>{guideHistory=[];guideStep('root')}));
  panel.append(row);
 }
}
function renderMap(){
 $('map').innerHTML=`
  <div class="hero"><div class="tag">Knowledge atlas</div><h1>知识图谱</h1>
   <p id="mapHint">点标题阅读，点星标切换中心文章。</p>
  </div>
  <section class="panel map-panel">
   <div class="toolbar">
    <input type="search" id="graphSearch" placeholder="搜索文章，如 Wilson" aria-label="搜索图谱">
    <button id="starBack" class="secondary" hidden>← 返回上一张星图</button>
    <button id="toggleRefs" class="secondary">查看概念图</button>
    <button id="mapOptions" class="secondary" aria-expanded="false" aria-controls="mapFilters" hidden>显示选项</button>
    <div class="zoom-tools" hidden>
     <button id="zoomOut" aria-label="缩小">−</button><button id="zoomIn" aria-label="放大">＋</button>
     <button id="fit">重置视野</button><button id="overview">全图概览</button>
    </div>
   </div>
   <div id="mapFilters" class="toolbar" hidden>
    <label class="atlas-graph-filter">概念连线<select id="graphRelations"><option value="tree">只看分支</option><option value="local">选中概念的关联</option><option value="all">全部关联</option></select></label>
    <label class="atlas-graph-filter">方法连线<select id="graphMethods"><option value="none">不显示</option><option value="local">选中概念的方法</option><option value="all">全部方法</option></select></label>
    <button id="collapse" class="secondary">全部折叠</button><button id="expand" class="secondary">全部展开</button>
    <span class="hint">虚线表示概念关联，不代表推导方向。</span>
   </div>
   <p id="mapStatus" role="status"></p>
   <div id="starField">
    <svg class="star-lines" aria-hidden="true"></svg>
    <div class="star-legend"><span class="outgoing">→ 本文引用</span><span class="incoming">← 引用本文</span><span class="mutual">↔ 相互引用</span></div>
    <div id="starMap"></div>
   </div>
   <div class="graph-box" id="graphBox" hidden><svg id="graphSvg" xmlns="http://www.w3.org/2000/svg" aria-label="概念图"><g id="viewport"></g></svg></div>
  </section>`;
 const box=$('graphBox');
 $('starBack').onclick=()=>history.back();
 $('graphSearch').oninput=e=>{
  graphState.query=e.target.value.trim().toLowerCase();
  if(graphState.articleMode)drawArticleGraph();
  else{
   for(const [id,name,group] of nodes)if(graphState.query&&matchesGraph(id,name))graphState.collapsed.delete(group);
   resetGraph();
   box.querySelector('.node.match')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
 };
 $('mapOptions').onclick=()=>{
  $('mapFilters').hidden=!$('mapFilters').hidden;
  $('mapOptions').setAttribute('aria-expanded',String(!$('mapFilters').hidden));
 };
 $('zoomIn').onclick=()=>zoom(1.2);
 $('zoomOut').onclick=()=>zoom(1/1.2);
 $('fit').onclick=()=>resetGraph();
 $('overview').onclick=()=>resetGraph(true);
 $('toggleRefs').onclick=()=>{
  graphState.articleMode=!graphState.articleMode;
  graphState.query=$('graphSearch').value='';
  const refs=graphState.articleMode;
  $('graphSearch').placeholder=refs?'搜索文章，如 Wilson':'搜索概念，如 Wilson';
  $('toggleRefs').textContent=refs?'查看概念图':'查看引用图';
  $('mapHint').textContent=refs?'点标题阅读，点星标切换中心文章。':'点击概念查看解释，点击分支收起或展开。';
  $('mapOptions').hidden=refs;
  $('starBack').hidden=!refs||!history.state?.previousStar;
  $('starField').hidden=!refs;
  $('graphBox').hidden=refs;
  document.querySelector('#map .zoom-tools').hidden=refs;
  $('mapFilters').hidden=true;
  $('mapOptions').setAttribute('aria-expanded','false');
  resetGraph();
 };
 $('graphRelations').onchange=e=>{graphState.relationMode=e.target.value;drawGraph()};
 $('graphMethods').onchange=e=>{graphState.methodMode=e.target.value;drawGraph()};
 $('collapse').onclick=()=>{graphState.collapsed=new Set(groups.map(g=>g[0]));resetGraph()};
 $('expand').onclick=()=>{graphState.collapsed.clear();resetGraph()};
 let drag=null;
 box.onwheel=e=>{
  if(!e.ctrlKey&&!e.metaKey)return;
  e.preventDefault();
  const bounds=box.getBoundingClientRect();
  zoom(e.deltaY<0?1.12:1/1.12,e.clientX-bounds.left,e.clientY-bounds.top);
 };
 box.onpointerdown=e=>{
  if(e.pointerType==='touch'||e.target.closest('.node'))return;
  drag={x:e.clientX+box.scrollLeft,y:e.clientY+box.scrollTop};
  box.setPointerCapture(e.pointerId);
 };
 box.onpointermove=e=>{if(drag)box.scrollTo(drag.x-e.clientX,drag.y-e.clientY)};
 box.onpointerup=box.onpointercancel=()=>drag=null;
 new ResizeObserver(connectStars).observe($('starMap'));
 let previousWidth=0;
 new ResizeObserver(()=>{
  if(activeView!=='map'||!box.clientWidth||box.clientWidth===previousWidth)return;
  previousWidth=box.clientWidth;
  resetGraph();
 }).observe(box);
}
function resetGraph(overview=false){
 graphState.scale=1;
 graphState.overview=overview;
 drawGraph();
 if(!graphState.articleMode)$('graphBox').scrollTo(0,0);
}
function sizeGraph(){
 const {contentWidth:w,contentHeight:h,scale,overview,articleMode}=graphState;
 const box=$('graphBox'),svg=$('graphSvg');
 const width=overview?Math.min(box.clientWidth,box.clientHeight*w/h):Math.max(box.clientWidth,articleMode?900:0)*scale;
 svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
 svg.style.width=width+'px';
 svg.style.height=width*h/w+'px';
}
function zoom(f,x,y){
 const box=$('graphBox'),svg=$('graphSvg');
 x??=box.clientWidth/2;y??=box.clientHeight/2;
 const width=svg.clientWidth,px=box.scrollLeft+x,py=box.scrollTop+y;
 graphState.overview=false;
 graphState.scale=Math.max(.5,Math.min(3,graphState.scale*f));
 sizeGraph();
 box.scrollTo(px*svg.clientWidth/width-x,py*svg.clientWidth/width-y);
}
function matchesGraph(id,label){
 const q=graphState.query;
 return label.toLowerCase().includes(q)||id.includes(q);
}
function bindGraphNode(el,go){
 el.onclick=go;
 el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}};
}
function drawGraph(){
 const box=$('graphBox');
 if(!$('viewport'))return;
 if(graphState.articleMode){drawArticleGraph();return}
 if(!box?.clientWidth)return;
 $('mapStatus').textContent='';
 const {query,collapsed,conceptFocus,relationMode,methodMode}=graphState;
 const columns=box.clientWidth<660?1:box.clientWidth<1040?2:3;
 const colWidth=390,width=columns*colWidth,centers=new Map();
 const lanes=Array(columns).fill(126),lines=[],items=[];
 const root={x:width/2,y:52};
 const curve=(a,b)=>`M${a.x} ${a.y} C${a.x} ${(a.y+b.y)/2} ${b.x} ${(a.y+b.y)/2} ${b.x} ${b.y}`;
 const symbols=['P','σ','θ','β','∇','μ'];
 let matches=0;
 function item(id,label,type,x,y,w,h,tone,decoration='',textX=0){
  const hit=query&&type!=='group'&&matchesGraph(id,label);
  if(hit)matches++;
  centers.set(id,{x,y});
  const state=type==='group'?`aria-expanded="${!collapsed.has(id)}"`:'';
  const cls=hit?'match':query&&type!=='group'?'dim':id===conceptFocus?'selected':'';
  items.push(`<g class="node ${type} ${cls} tone-${tone}" data-id="${id}" role="button" tabindex="0" ${state} aria-label="${esc(label)}" transform="translate(${x} ${y})">
    <rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="${h/2}"/>
    ${decoration}<text x="${textX}" y="5" text-anchor="${textX?'start':'middle'}">${esc(label)}</text></g>`);
 }
 for(const [index,[group,title]] of groups.entries()){
  const col=lanes.indexOf(Math.min(...lanes)),x=(col+.5)*colWidth,y=lanes[col];
  const children=nodes.filter(n=>n[2]===group),closed=collapsed.has(group);
  const stem=x-150;
  if(y===126)lines.push(`<path class="branch tone-${index}" d="${curve(root,{x,y})}"/>`);
  item(group,title,'group',x,y,320,50,index,`
    <circle cx="-134" r="17"/><text class="math-mark" text-anchor="middle" x="-134" y="6">${symbols[index]}</text>
    <text x="112" y="5" text-anchor="end">${children.length}</text><path d="M129 -3l6 6 6-6" transform="rotate(${closed?-90:0} 135 0)"/>`,-103);
  let bottom=y+25;
  if(!closed){
   for(const [i,[id,label]] of children.entries()){
    const cy=y+62+i*46;
    lines.push(`<path class="twig tone-${index}" d="M${stem} ${i?cy-46:y}V${cy-13}Q${stem} ${cy} ${stem+14} ${cy}H${x-113}"/>`);
    item(id,label,'concept',x+20,cy,286,36,index,'<circle cx="-123" r="4"/><path d="M122 -4l4 4-4 4"/>',-108);
    bottom=cy+18;
   }
  }
  lanes[col]=bottom+76;
 }
 const methodY=Math.max(...lanes)+12;
 methods.forEach(([title],i)=>{
  const id='m'+(i+1),x=(i%columns+.5)*colWidth,y=methodY+Math.floor(i/columns)*48;
  item(id,`M${i+1} · ${title}`,'method',x,y,330,38,0);
  for(const key of methodLinks(i+1))if(centers.has(key)&&(methodMode==='all'||(methodMode==='local'&&key===conceptFocus))){
   lines.push(`<path class="method-edge" d="${curve(centers.get(key),{x,y})}"/>`);
  }
 });
 if(relationMode==='all'||relationMode==='local'){
  const seen=new Set();
  for(const [id,,,,,links] of nodes)for(const other of links.split(',')){
   const key=[id,other].sort().join('|');
   if(seen.has(key)||!centers.has(id)||!centers.has(other))continue;
   if(relationMode==='local'&&id!==conceptFocus&&other!==conceptFocus)continue;
   seen.add(key);
   const a=centers.get(id),b=centers.get(other);
   const d=a.x===b.x?`M${a.x-138} ${a.y}q-108 ${(b.y-a.y)/2} 0 ${b.y-a.y}`:curve(a,b);
   lines.push(`<path class="cross-edge" stroke-dasharray="5 4" d="${d}"/>`);
  }
 }
 if(query&&!matches)$('mapStatus').textContent='没有匹配的概念或方法';
 graphState.contentWidth=width;
 graphState.contentHeight=methodY+Math.ceil(methods.length/columns)*48;
 $('viewport').innerHTML=`<g class="edges">${lines.join('')}</g>
   <g class="atlas-root" transform="translate(${root.x} ${root.y})">
    <rect x="-115" y="-25" width="230" height="50" rx="25"/>
    <path d="M-86 -11l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/><text x="10" y="6" text-anchor="middle">机器人实验统计</text>
   </g><text class="methods-label" x="${root.x}" y="${methodY-40}" text-anchor="middle">实验统计方法</text>${items.join('')}`;
 sizeGraph();
 $('viewport').querySelectorAll('.node').forEach(el=>bindGraphNode(el,()=>{
  const id=el.dataset.id;
  if(groupMap[id]){
   collapsed.has(id)?collapsed.delete(id):collapsed.add(id);
   drawGraph();
   $('viewport').querySelector(`[data-id="${id}"]`).focus({preventScroll:true});
  }else if(el.classList.contains('method'))selectMethod(+id.slice(1));
  else{
   graphState.conceptFocus=id;drawGraph();
   $('viewport').querySelector(`[data-id="${id}"]`).focus({preventScroll:true});
   showNode(id);
  }
 }));
}
function branchArticles(branch){
 return nodes.filter(n=>n[2]===branch).flatMap(n=>recordsForNode(n[0],false));
}
function chooseStar(id){
 if(id!==graphState.focus){
  savePosition();
  history.pushState({view:'map',star:id,previousStar:graphState.focus},'');
 }
 graphState.focus=id;
 graphState.query=$('graphSearch').value='';
 $('mapStatus').replaceChildren();
 drawArticleGraph();
 $('map').scrollIntoView({block:'start'});
 document.querySelector('#starMap .central-title')?.focus({preventScroll:true});
}
function drawArticleGraph(){
 const map=$('starMap'),status=$('mapStatus');
 if(!referenceIndex.size){
  status.textContent='正在加载文章…';
  loadKnowledgeData().then(()=>{if(activeView==='map'&&graphState.articleMode)drawArticleGraph()})
   .catch(e=>{status.textContent='加载失败：'+e.message});
  return;
 }
 const previous=referenceIndex.get(history.state?.previousStar);
 $('starBack').hidden=!previous;
 $('starBack').title=previous?knowledgeLabel(previous.record):'';
 const articles=groups.flatMap(([branch])=>branchArticles(branch));
 const q=graphState.query;
 status.replaceChildren();
 if(q){
  const hits=articles.filter(r=>[knowledgeLabel(r),articleDescriptions[r.id],primaryConcept(r)[1]].some(s=>s?.toLowerCase().includes(q)));
  hits.sort((a,b)=>Number(knowledgeLabel(b).toLowerCase().includes(q))-Number(knowledgeLabel(a).toLowerCase().includes(q)));
  if(!hits.length)status.textContent='没有匹配的文章';
  else status.append(...hits.map(r=>{
   const b=makeButton(knowledgeLabel(r),()=>chooseStar(String(r.id)),'search-star');
   b.dataset.article=String(r.id);return b;
  }));
 }
 const focus=referenceIndex.has(graphState.focus)?graphState.focus:articles[0]?.id;
 if(!focus)return;
 graphState.focus=String(focus);
 const {out,inc,record}=referenceIndex.get(graphState.focus),sides=[[],[]];
 for(const r of articles){
  const id=String(r.id),forward=out.has(id),backward=inc.has(id);
  if(!forward&&!backward)continue;
  sides[Number(!forward)].push({id,kind:forward?(backward?'mutual':'outgoing'):'incoming'});
 }
 while(Math.abs(sides[0].length-sides[1].length)>1){
  const larger=Number(sides[1].length>sides[0].length);
  sides[1-larger].unshift(sides[larger].pop());
 }
 const section=primaryConcept(record),center=document.createElement('section');
 center.className='central';
 center.innerHTML='<div class="astrolabe" aria-hidden="true"></div><span class="central-context">'+esc(groupMap[section[2]]+' / '+section[1])+'</span>';
 const centralButton=makeButton(knowledgeLabel(record),()=>openKnowledge({record:graphState.focus}),'star-title');
 centralButton.classList.add('central-title');centralButton.dataset.article=graphState.focus;
 centralButton.title=articleDescriptions[graphState.focus]||knowledgeLabel(record);
 center.append(centralButton);
 map.replaceChildren(center);
 for(const [index,entries] of sides.entries()){
  const lane=document.createElement('div');lane.className=index?'star-right':'star-left';
  for(const {id,kind} of entries){
   const record=referenceIndex.get(id).record,row=document.createElement('div');
   row.className='satellite '+kind;
   const star=makeButton('',()=>chooseStar(id),'star-pin');
   star.title='以此文为中心';
   star.setAttribute('aria-label','以《'+knowledgeLabel(record)+'》为中心查看引用');
   const title=makeButton(knowledgeLabel(record),()=>openKnowledge({record:id}),'star-title');
   title.dataset.article=id;title.title=articleDescriptions[id]||knowledgeLabel(record);
   const badge=document.createElement('span');
   badge.className='cite-kind';
   badge.textContent={outgoing:'本文引用',incoming:'引用本文',mutual:'互引'}[kind];
   title.setAttribute('aria-description',badge.textContent);
   row.append(star,title,badge);lane.append(row);
  }
  map.append(lane);
 }
 connectStars();
}
function connectStars(){
 const map=$('starMap'),field=$('starField'),center=map.querySelector('.central');
 if(!field||!map.clientWidth||!center)return;
 const bounds=field.getBoundingClientRect(),origin=center.getBoundingClientRect(),paths=[];
 if(getComputedStyle(map).display==='flex'){field.querySelector('svg').replaceChildren();return}
 for(const row of map.querySelectorAll('.satellite')){
  const pin=row.querySelector('.star-pin').getBoundingClientRect();
  const x=pin.left+pin.width/2-bounds.left,y=pin.top+pin.height/2-bounds.top,left=x<bounds.width/2;
  const sx=(left?origin.left:origin.right)-bounds.left,sy=origin.top+origin.height/2-bounds.top;
  const color=getComputedStyle(row).getPropertyValue('--ray').trim(),kind=row.classList;
  const middleX=(sx+x)/2,middleY=(sy+y)/2;
  const d=`M${sx} ${sy} C${middleX} ${sy} ${middleX} ${y} ${x} ${y}`;
  const angle=Math.atan2(2*(y-sy),x-sx)*180/Math.PI;
  const arrow=reverse=>'<path transform="translate('+middleX+' '+middleY+') rotate('+(angle+(reverse?180:0))+')" d="M1 -4L10 0 1 4Z" fill="'+color+'"/>';
  paths.push('<g><path d="'+d+'" stroke="'+color+'" fill="none" stroke-width="1.6" opacity=".8"/>'+(kind.contains('incoming')?'':arrow(false))+(kind.contains('outgoing')?'':arrow(true))+'</g>');
 }
 field.querySelector('.star-lines').innerHTML=paths.join('');
}
function renderRoutes(){const div=$('reasonRoutes');for(const [title,path] of methodRoutes[current-1]){const route=document.createElement('div');route.className='route';const h=document.createElement('h3');h.textContent=title;route.append(h);const row=document.createElement('div');row.className='chips';path.split(',').forEach((id,i)=>{if(i){const arrow=document.createElement('span');arrow.textContent='→';row.append(arrow)}if(nodeMap[id])row.append(makeButton(nodeMap[id][1],()=>showNode(id)))});route.append(row);div.append(route)}}
function renderFormula(){const target=$('methodFormula');if(window.MathJax?.tex2svgPromise){window.MathJax.tex2svgPromise(methodLatex[current-1],{display:true}).then(svg=>{if(target.isConnected){target.textContent='';target.append(svg)}}).catch(()=>{})}else if(window.MathJax?.startup?.promise){window.MathJax.startup.promise.then(()=>{if(target.isConnected)renderFormula()})}}
function addInteraction(){const form=$('experiment');if(current<=3){const wrap=document.createElement('div');wrap.className='slider-area';wrap.innerHTML='<h3>拖动参数 · 观察区间变化</h3>';for(const [k,n] of current===1?[['a','n']]:[['a','n'],['b','t']]){const a=form.elements[k],total=form.elements[n],label=document.createElement('label'),s=document.createElement('input');s.type='range';s.min=0;s.max=Math.max(0,Number(total.value));s.value=a.value;label.textContent=(k==='a'?'A':'B')+' 成功次数';label.append(s);wrap.append(label);s.oninput=()=>{a.value=s.value;a.dispatchEvent(new Event('input',{bubbles:true}))};const sync=()=>{s.max=Math.max(0,Number(total.value));s.value=a.value};a.addEventListener('input',sync);total.addEventListener('input',sync)}form.append(wrap)}
if(current===10){const wrap=document.createElement('div');wrap.className='slider-area';wrap.innerHTML='<h3>区块内置换 · 单次演示</h3><p class="hint">随机生成一张零模型矩阵；不是实验原始逐次记录。</p><div id="shufflePreview"></div>';wrap.append(makeButton('重排一次',()=>shufflePreview(),'secondary'));form.append(wrap);shufflePreview()}}
function shufflePreview(){
 const f=$('experiment'),target=$('shufflePreview');if(!target)return;
 const blocks=f.elements.blocks.value.split(',').map(Number),size=f.elements.columns.value.split(',').length;
 if(size<2||size>60||blocks.length>60||blocks.some(v=>!Number.isInteger(v)||v<0||v>size)){target.textContent='演示需要合法区块计数（最多60区块、60位置）';return}
 const counts=Array(size).fill(0);
 const rows=blocks.map(total=>{
  const cells=Array.from({length:size},(_,i)=>i<total);
  for(let i=size-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[cells[i],cells[j]]=[cells[j],cells[i]]}
  const marks=cells.map((ok,i)=>{if(ok)counts[i]++;return `<i class="${ok?'good':''}"></i>`});
  return `<div class="matrix-row" style="gap:${size>30?1:3}px;grid-template-columns:repeat(${size},1fr)">${marks.join('')}</div>`;
 });
 target.innerHTML=rows.join('')+`<p class="hint">本次 T = ${counts.reduce((a,b)=>a+b*b,0)}</p>`;
}

function loadKnowledgeData(){
 if(knowledgeState.records)return Promise.resolve(knowledgeState.records);
 if(!knowledgePromise)knowledgePromise=fetch('knowledge/data/mathProblems.json').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()}).then(d=>{
  if(!Array.isArray(d.records)||!d.records.length)throw Error('知识库为空');
  knowledgeState.records=d.records;buildReferenceIndex(d.records);return d.records;
 }).catch(e=>{knowledgePromise=null;throw e});
 return knowledgePromise;
}
function recordsForNode(id,secondary=true){
 return (knowledgeState.records||[]).filter(r=>{const b=knowledgeBindings[String(r.id)];return b&&(b.parent===id||(secondary&&b.related.includes(id)))});
}
function knowledgeLabel(r){return String(r.indexTitle||r.title||'（无标题）')}
const referenceIndex=new Map();
function buildReferenceIndex(records){
 referenceIndex.clear();for(const r of records)referenceIndex.set(String(r.id),{record:r,out:new Set(),inc:new Set()});
 for(const [id,v] of referenceIndex){for(const m of (v.record.latexSolutionText||'').matchAll(/\(knowledge:([^\s)]+)\)/g)){const target=referenceIndex.get(m[1]);if(target&&m[1]!==id){v.out.add(m[1]);target.inc.add(id)}}}
}
// Keep catalogue descriptions with the UI, independent of cached experiment data.
const articleDescriptions={
  "1794494229017.0454": "用成功次数估计真实成功率，分清一次测出的比例和长期表现。",
  "1794494517271.6572": "把一次任务的成功与失败记成 1 和 0，建立最简单的实验模型。",
  "1794494827481.7415": "根据成功概率，算出单次测试结果的平均值和波动大小。",
  "1794494945347.4487": "计算独立重复测试中，恰好成功指定次数的概率。",
  "1794495467230.2205": "理解固定总成功次数后，为什么不能再把两组成功次数当成独立的。",
  "1794498039523.0544": "判断同一场景下的多次测试会怎样影响成功率的误差。",
  "1794498702238.6084": "判断何时能用钟形曲线近似成功次数的分布。",
  "1794499119106.6016": "区分“已知成功率预测结果”和“已知结果推断成功率”。",
  "1794499750419.817": "根据成功次数和总次数，找出与数据相容的成功率范围。",
  "1794500769679.7131": "检查某个假设成功率与观测结果偏离了多少。",
  "1794501140014.1218": "读懂得分曲线：哪些候选成功率能留在区间内？",
  "1794501271442.8794": "看懂 95% 区间图上的阈值线是怎么定的。",
  "1794673772443.7734": "解释为什么同样的成功率差距，在大样本下更容易被发现。",
  "1794674127835.7026": "理解为什么把多项标准化误差平方相加能用来做检验。",
  "1794675314787.3726": "从变量平方的变换推导卡方曲线的形状。",
  "1794823301162.762": "根据两组测试是否一一配对，选择合适的精确检验。",
  "1794824112658.6914": "判断什么算一次独立测试，哪些结果可以逐项比较。",
  "1794824358796.8352": "检查多对测试之间是否独立，避免把重复记录当成新证据。",
  "1794907010191.1228": "用赔率比描述训练示范数翻倍后，模型表现如何变化。",
  "1794929026773.9167": "当同一组内的结果有关联时，估计总体表现的变化趋势。",
  "1794931104515.9878": "解释为什么某些条件下两种拟合方法会给出同样的回归系数。",
  "1794931530735.7874": "估计回归结果的不确定性时，把同一区块内的关联考虑进去。",
  "1794978870661.5154": "用实际结果减预测概率，理解模型该往哪个方向更新。",
  "1794983086151.4368": "估计样本能提供多少信息，以及参数估计可能波动多大。",
  "1794989880979.6614": "查阅读公式时遇到的参数、估计量和检验符号。",
  "1794990368568.7192": "辨认同一个比例检验在两种统计量写法下的联系。",
  "1794990427932.2131": "找出哪些区块的成功次数偏离预期最多。",
  "1795337774807.6003": "弄清怎样把一次随机实验的结果变成可以计算的数字。",
  "1795341508450.3792": "理解连续数据中哪些事件可以被赋予概率。",
  "1795344040557.4678": "弄清概率密度相对于什么定义，以及它何时存在。",
  "1795344253949.3503": "用统一的密度写法表示离散结果各自的概率。",
  "1795344817521.1707": "从原始随机过程推导出观测数值的分布。",
  "1795416715458.2478": "解释两个密度在极少数点不同，为什么仍能表示同一分布。",
  "1795417996943.8984": "判断先变换数据再取极限，是否仍能得到预期分布。",
  "1795578430832.907": "检验同一预算下，不同训练种子的成功率是否一致。",
  "1795663558497.4387": "衡量复杂模型比简单模型更贴合数据的程度。",
  "1795663700431.038": "从似然比统计量和自由度，计算观察到这种差异的尾部概率。",
  "1795673675739.9124": "理解连续数据为什么要用积分来计算长期平均值。",
  "1795675681012.1858": "排除其他未知参数的影响，计算目标参数还剩多少有效信息。",
  "1795675804913.0925": "用不同公式核对模型能提供多少参数信息。",
  "1795676501315.6624": "判断何时可以用卡方分布近似似然比的检验结果。",
  "1795679718844.3374": "先控制训练预算，再判断种子之间是否还有系统性差异。",
  "1795690205480.955": "从实验数据拟合每个训练种子相对基准的偏移量。",
  "1795746106831.3538": "选择按预算分别比较，还是估计预算翻倍时的共同趋势。",
  "1795746712920.6416": "确定比较两个嵌套模型时应使用多少个自由度。",
  "1795747141337.336": "区分“任意种子有差异”和“某个指定种子与其他种子不同”。",
  "1795747273275.2656": "识别先看结果再挑比较对象带来的误报风险。",
  "1795749536696.4812": "理解模型比较时，其他未知参数是怎样处理的。",
  "1795751010647.9514": "推导消去其他参数后目标函数的斜率和曲率。",
  "1795751205210.8455": "分清求最优参数与计算局部不确定性这两个步骤。",
  "1795763154057.223": "根据实验是否配对，给两组成功率之差估计区间。",
  "1795763607249.943": "用 EMA 实例区分差异有多大和差异是否显著。",
  "1795798905733.5125": "区分实验结果的概率、观测值的分布和密度的计量基准。",
  "1795799098894.0864": "变量改变单位或坐标后，正确换算概率密度。",
  "1795854732816.6567": "对比最优值求导、递推求解和参数信息各自解决的问题。",
  "1795860773881.476": "解释随机重排时，为什么没出现更极端的结果也不应报告零概率。",
  "1795860999691.4443": "用 ACT 实验判断控制难度后，摆放位置是否影响结果。",
  "1795861278012.0151": "判断哪些记录能互换，以及重排时必须保持哪些量不变。",
  "1795881182648.8792": "比较两个概率模型时，区分参数坐标差和分布之间的距离。",
  "1795883425490.24": "衡量使用另一个分布代替真实分布时付出的信息代价。",
  "1795885372114.4114": "解释为什么弯曲空间里的最短路径未必是直线。",
  "1795885443097.7476": "同时考虑均值与波动，比较两个正态分布之间的距离。",
  "1795885861385.6025": "根据更新对预测分布的影响，调整模型参数的更新方向。",
  "1795885952395.388": "用车辆转弯的例子区分轨迹弯曲和统计空间弯曲。",
  "1795934683500.0596": "区分训练种子差异与测试位置差异对应的两种随机化假设。",
  "1796036611102.7751": "从向量长度理解平方误差为什么可以分解。",
  "1796037029451.5283": "解释为什么两个很接近的分布互换顺序后，KL 散度近似不变。",
  "1796037479959.78": "理解为什么合并误差或估计差值区间时经常出现平方和。",
  "1796052911523.2827": "比较不同统计量衡量差异的方式，避免混用它们的数值。",
  "1796053424858.5996": "把成功率与假设值的差距换算成可比较的误差单位。",
  "1796054398792.1897": "判断卡方统计量的大小是否超出了随机波动的预期。",
  "1796443612563.3567": "检查反复执行同一个更新步骤是否会收敛到唯一结果。",
  "1796660086094.825": "用同一组实验数据比较卡方近似与区块内重排的结果。",
  "1796905200000.431": "看两个同样罕见的极端例子，理解为什么 M10 的 p 值一个约为 0.004，另一个却是 1。",
  "1796795867703.702": "按实验设计和想回答的问题，在十种统计方法中做选择。"
};
// The primary concept determines the shelf. Secondary links belong to the graph.
function primaryConcept(record){
 return nodeMap[knowledgeBindings[record.id].parent];
}
function shelfState(){
 const {selected,scope,chapter,query}=knowledgeState;
 return {selected,scope,chapter,query};
}
function savePosition(){
 const shelf=activeView==='library'?shelfState():null;
 const star=activeView==='map'&&graphState.articleMode?graphState.focus:null;
 history.replaceState({...history.state,view:activeView,scroll:scrollY,shelf,star},'');
}
history.scrollRestoration='manual';
window.addEventListener('popstate',async e=>{
 const entry=e.state;
 if(!entry?.view)return;
 if($('detail').open)$('detail').close();
 if(entry.shelf)Object.assign(knowledgeState,entry.shelf);
 if(entry.star){
  graphState.focus=entry.star;
  graphState.query=$('graphSearch').value='';
  if(!graphState.articleMode)$('toggleRefs').click();
 }
 await view(entry.view,true);
 if(activeView===entry.view)window.scrollTo(0,entry.scroll||0);
});
function openKnowledge(scope){
 const origin=activeView;
 savePosition();
 Object.assign(knowledgeState,{
  selected:scope?.record??null,scope,chapter:0,query:''
 });
 history.pushState({view:'library',shelf:shelfState(),origin:scope?origin:null},'');
 view('library',true);
}
function selectKnowledge(id){
 id=String(id);
 if(!referenceIndex.has(id)||knowledgeState.selected===id)return;
 savePosition();
 const previous=knowledgeState.selected;
 knowledgeState.selected=id;
 history.pushState({view:'library',shelf:shelfState(),previous},'');
 renderReader();
 window.scrollTo(0,0);
}
async function renderLibrary(){
 if(!knowledgeState.records){
  $('library').innerHTML='<p role="status">正在打开知识库…</p>';
  try{await loadKnowledgeData()}catch(e){$('library').textContent='加载失败：'+e.message;return}
  if(activeView!=='library')return;
 }
 if(knowledgeState.selected)renderReader();else renderShelf();
}
function methodReadings(method){
 const [overview,...specific]=methodDocuments[method-1];
 return [...specific,overview].map(id=>referenceIndex.get(id).record);
}
function renderShelf(){
 const {scope,query}=knowledgeState;
 const context=scope?.method&&methods[scope.method-1][0];
 $('library').innerHTML=`
  <div class="hero library-hero"><div class="tag">Library</div><h1>数学知识库</h1>
   <input type="search" id="knowledgeSearch" aria-label="搜索全部文章" placeholder="搜索概念或文章，如 Wilson">
  </div>
  <section class="shelf panel">
   <div id="chapters"></div>
   <div class="shelf-content">
    <div id="shelfTitle" aria-live="polite"></div>
    <div id="knowledgeItems"></div>
   </div>
  </section>`;
 if(!context)groups.forEach(([,title],i)=>{
  const button=makeButton(title,()=>{
   knowledgeState.chapter=i;
   knowledgeState.query='';
   $('knowledgeSearch').value='';
   renderList();
   window.scrollTo(0,0);
  },'chapter-choice');
  $('chapters').append(button);
 });
 if(context){
  $('chapters').hidden=true;
  $('knowledgeSearch').hidden=true;
  $('library').querySelector('h1').textContent=context;
  $('library').querySelector('.hero').append(makeButton('← 返回工作台',()=>history.back(),'secondary'));
 }
 $('knowledgeSearch').value=query;
 $('knowledgeSearch').oninput=e=>{knowledgeState.query=e.target.value;renderList()};
 renderList();
}
function renderList(){
 const {records,scope,chapter,query}=knowledgeState;
 const term=query.trim().toLowerCase();
 const list=$('knowledgeItems'),heading=$('shelfTitle');
 const scoped=scope?.method;
 let rows;
 if(term){
  rows=records.filter(r=>{
   const [,concept,branch]=primaryConcept(r);
   return [knowledgeLabel(r),r.title,articleDescriptions[r.id],concept,groupMap[branch]]
    .some(s=>s?.toLowerCase().includes(term));
  });
 }else if(scoped){
  rows=methodReadings(scoped);
 }else{
  const [branch]=groups[chapter];
  rows=branchArticles(branch);
 }
 $('chapters').hidden=!!(scoped||term);
 Array.from($('chapters').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===chapter)));
 heading.textContent=term?'找到 '+rows.length+' 篇文章':scoped?methods[scoped-1][1]:'';
 list.replaceChildren();
 if(!rows.length)list.append(makeButton('没有匹配的文章，浏览目录',()=>openKnowledge(null),'secondary'));
 for(const [i,r] of rows.entries()){
  const id=String(r.id);
  const button=makeButton('',()=>selectKnowledge(id),'knowledge-item');
  button.dataset.id=id;
  button.innerHTML=`<span class="article-no">${String(i+1).padStart(2,'0')}</span>
   <span><strong>${window.mnemoRenderInlineTitle(knowledgeLabel(r))}</strong>
   <small>${esc(articleDescriptions[id])}</small></span><span class="open-arrow" aria-hidden="true">›</span>`;
  list.append(button);
 }
}
function renderReader(){
 const id=String(knowledgeState.selected),entry=referenceIndex.get(id);
 const {previous,origin}=history.state||{};
 const [,concept,branch]=primaryConcept(entry.record);
 const context=!previous&&knowledgeState.scope?.method?methods[knowledgeState.scope.method-1][0]:groupMap[branch]+' / '+concept;
 const backLabel=previous?'返回上一篇':origin==='map'?'返回图谱':origin==='work'?'返回工作台':'返回目录';
 $('library').innerHTML=`
  <div class="reader-bar">
   <button id="knowledgeBack" class="secondary">← ${backLabel}</button>
   <span>${esc(context)}</span>
  </div>
  <article class="knowledge-article" id="knowledgeArticle"></article>`;
 $('knowledgeBack').onclick=()=>history.back();
 if(previous)$('knowledgeBack').title=knowledgeLabel(referenceIndex.get(previous).record);
 const article=$('knowledgeArticle');
 article.innerHTML=window.mnemoRenderRecord(entry.record);
 const guide=document.createElement('p');guide.className='lesson-note';guide.textContent=articleDescriptions[id];
 article.querySelector('.mnemo-title').after(guide);
 for(const a of article.querySelectorAll('[data-knowledge-record]')){
  const target=referenceIndex.get(a.dataset.knowledgeRecord);
  if(target)a.title=articleDescriptions[target.record.id];
 }
}
document.addEventListener('click',e=>{
 const ref=e.target.closest('[data-knowledge-record]');if(ref){e.preventDefault();selectKnowledge(ref.dataset.knowledgeRecord);return}
 const b=e.target.closest('[data-knowledge-method]');
 if(b)openKnowledge({method:Number(b.dataset.knowledgeMethod)});
});
function renderHome(){
 $('home').innerHTML=`
  <div class="observatory">
   <div class="intro">
    <div class="ornament">Robot Statistics Lab</div>
    <h1>机器人实验统计</h1>
    <p>估计成功率，比较模型表现，探索实验背后的数学。</p>
    <div class="actions" id="homeActions"></div>
   </div>
   <img class="companion" src="orbit.svg" alt="悬浮在云海中的实验助手" width="620" height="480">
  </div>
  <h2 class="chapter">选择实验问题</h2>
  <div id="homeCards"></div>`;
 $('homeActions').append(makeButton('进入工作台',()=>view('work'),'primary'),makeButton('帮我选方法',()=>view('guide'),'secondary'));
 const topics=[
  ['成功率估计','估计成功率与差值区间',[1,3]],
  ['模型比较','比较独立或配对实验结果',[2,8,9]],
  ['训练趋势','分析示范量与性能的关系',[4,5]],
  ['实验稳定性','评估区块、种子与位置效应',[6,7,10]]
 ];
 for(const [i,[title,desc,ids]] of topics.entries()){
  const card=makeButton('',()=>{
   $('detailBody').innerHTML='<h2 id="conceptTitle">'+esc(title)+'</h2>';
   $('detailBody').append(...ids.map(methodChoice));
   $('detail').showModal();
  },'topic');
  card.innerHTML='<span class="artifact item-'+i+'" aria-hidden="true"></span><strong>'+esc(title)+'</strong><span>'+esc(desc)+'</span>';
  $('homeCards').append(card);
 }
}
const themeButton=$('atlasTheme');function setTheme(v){document.documentElement.dataset.theme=v;themeButton.title=v==='dark'?'切换浅色':'切换深色';themeButton.setAttribute('aria-label',themeButton.title);try{localStorage.setItem('atlas-theme',v)}catch{}}let theme='light';try{theme=localStorage.getItem('atlas-theme')||theme}catch{}setTheme(theme==='dark'?'dark':'light');themeButton.onclick=()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');renderHome();renderGuide();renderMap();render();view('home');
