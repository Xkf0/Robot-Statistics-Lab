const $=s=>document.getElementById(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
window.MNEMO_IMG_BASE='knowledge/images/';
const knowledgeState={records:null,selected:null,scope:null,chapter:0,query:''};
let knowledgePromise=null;
let current=1,activeView='home',revision=0,last=null,saved={};
const graphState={scale:1,collapsed:new Set(),query:'',relationMode:'tree',methodMode:'none'};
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
function field(k,v){if(k==='rows'){let header=current===8?'种子,预算,成功,总数':current===4||current===5?'区块ID,示范数,成功,总数':current===6?'成功,总数 或 预算,成功,总数':'成功,总数';return `<label class="full">实验数据 · ${header}<textarea name="rows" spellcheck="false" aria-label="实验数据">${esc(v)}</textarea><span class="hint">每行一组，使用逗号分隔；可从表格复制制表符分隔数据。</span></label>`}return `<label class="${typeof v==='string'?'full':''}">${labelMap[k]||k}<input name="${k}" type="${typeof v==='number'?'number':'text'}" ${typeof v==='number'?'step="1" required':''} value="${esc(v)}"></label>`}
function render(){renderMenu();const m=methods[current-1];const data=saved[current]||{...m[6],confidence:95};$('work').innerHTML=`
  <div class="hero atlas-method-hero"><div class="tag">METHOD ${String(current).padStart(2,'0')} / ${m[2]}</div><h1>${esc(m[0])}</h1><p class="question">${esc(m[1])}</p></div>
  <div class="columns atlas-work-columns">
  <div class="panel atlas-input-panel"><h2>实验数据</h2><p class="hint">适用条件：${esc(m[3])}</p>
  <form id="experiment">
  <div class="formgrid">${Object.entries(data).filter(([k])=>k!=='confidence').map(([k,v])=>field(k,v)).join('')}${[1,3,4,5,9].includes(current)?`<label class="full">置信水平<select name="confidence">${[90,95,99].map(x=>`<option value="${x}" ${x==data.confidence?'selected':''}>${x}%</option>`).join('')}</select></label>`:''}</div>
  <div class="actions"><button type="submit">计算分析</button><button type="button" id="reset" class="secondary">恢复示例</button></div>${current===5?'<p class="hint">同一区块 ID 的行将合并得分；不同 ID 被视为独立聚类。</p>':''}</form></div>
  <div class="panel atlas-result-panel">
  <div class="actions" style="margin:0 0 14px;justify-content:space-between"><h2 style="margin:0">分析结果</h2><button id="download" class="secondary" disabled>导出 JSON</button></div><div id="result" aria-live="polite"><p>正在计算示例数据…</p></div><div id="charts" class="charts atlas-result-charts"></div></div></div>
  <div class="panel knowledge"><div class="panel-head"><h2>数学原理</h2><button type="button" class="secondary" data-knowledge-method="${current}">了解计算原理 →</button></div><div class="formula math-display" id="methodFormula">${esc(m[4])}</div>
  <details><summary>相关概念与推导路径</summary><div class="chips" id="links"></div><div id="reasonRoutes" class="routes"></div></details></div>`;
const f=$('experiment');
f.onsubmit=e=>{e.preventDefault();calculate()};$('reset').onclick=()=>{delete saved[current];render()};$('download').onclick=()=>{if(!last)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(last,null,2)],{type:'application/json'}));a.download=`M${current}-analysis.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
for(const id of methodLinks(current))if(nodeMap[id])$('links').append(makeButton(nodeMap[id][1],()=>showNode(id)));
renderRoutes();addInteraction();renderFormula();let timer;f.addEventListener('input',()=>{if(current===10)return;clearTimeout(timer);timer=setTimeout(()=>{if(f.isConnected&&f.checkValidity())calculate()},350)});calculate()}
function methodLinks(id){return [...new Set([...methods[id-1][5].split(','),...methodRoutes[id-1].flatMap(r=>r[1].split(','))])]}
async function calculate(){const id=current,token=++revision,f=$('experiment');if(!f||!f.checkValidity())return;const data={};for(const el of f.elements)if(el.name)data[el.name]=el.type==='number'?Number(el.value):el.value;data.confidence=Number(data.confidence||95);saved[id]=data;last=null;$('download').disabled=true;$('result').innerHTML='<p>计算中…</p>';$('charts').innerHTML='';try{const res=await fetch('/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({method:id,data})});const r=await res.json();if(token!==revision||id!==current)return;if(!res.ok)throw Error(r.error||'计算失败');last={method:id,input:data,...r};$('result').innerHTML=`<div class="metrics">${r.metrics.map(([k,v])=>`<div class="metric"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div><div class="note">${esc(r.note)}</div>`;$('download').disabled=false;for(const c of r.charts){const div=document.createElement('div');div.className='panel chart';div.innerHTML=`<h3>${esc(c.title)}</h3>${chart(c)}`;$('charts').append(div)}}catch(e){if(token===revision&&id===current)$('result').innerHTML=`<div class="error">${esc(e.message)}</div>`}}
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
  <details class="node-extra"><summary>公式、关联概念与实验方法</summary>
   <div class="formula">${esc(n[4])}</div>
   <div id="nodeLinks" class="relation-list"></div>
   <div id="nodeTools" class="chips"></div>
  </details>
 </div>`;
 const list=$('nodeReadings');
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
 const related=new Set(n[5].split(','));
 for(const other of nodes)if(other[5].split(',').includes(id))related.add(other[0]);
 for(const key of related){
  if(!nodeMap[key])continue;
  const row=document.createElement('div');row.className='relation-row';
  const label=nodeMap[key][1];
  row.append(makeButton(label,()=>showNode(key)));
  const relation=relationTypes[[id,key].sort().join('|')]||relationTypes[[id,key].sort().reverse().join('|')];
  if(relation&&relation!==label){
   const explanation=document.createElement('span');explanation.textContent=relation;row.append(explanation);
  }
  $('nodeLinks').append(row);
 }
 methods.forEach(([title],i)=>{
  if(methodLinks(i+1).includes(id))$('nodeTools').append(makeButton(`M${i+1} ${title} →`,()=>{
   dialog.close();selectMethod(i+1);
  }));
 });
 try{await loadKnowledgeData()}catch(error){list.textContent='文章加载失败：'+error.message;return}
 if(!list.isConnected||!dialog.open)return;
 const primary=recordsForNode(id,false);
 const relatedOnly=recordsForNode(id).filter(r=>knowledgeBindings[r.id].parent!==id);
 const main=primary.length?primary:relatedOnly;
 list.innerHTML=`<p class="node-intro">${esc(n[3])}</p>`;
 if(!main.length){
  list.insertAdjacentHTML('beforeend','<p class="hint">该概念暂无独立文章。</p>');
  return;
 }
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
 if(dialog.contains(document.activeElement))list.querySelector('button').focus({preventScroll:true});
 if(primary.length&&relatedOnly.length){
  const more=document.createElement('details');
  more.innerHTML=`<summary>其他提到这个概念的文章（${relatedOnly.length}）</summary>`;
  more.append(...relatedOnly.map(readingButton));
  list.append(more);
 }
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
   <p id="mapHint">点击概念选择文章，点击分支收起或展开。</p>
  </div>
  <section class="panel map-panel">
   <div class="toolbar">
    <input type="search" id="graphSearch" placeholder="搜索概念，如 Wilson" aria-label="搜索图谱">
    <button id="toggleRefs" class="secondary">文章引用图</button>
    <button id="mapOptions" class="secondary" aria-expanded="false" aria-controls="mapFilters">显示选项</button>
    <div class="zoom-tools">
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
   <div class="graph-box" id="graphBox"><svg id="graphSvg" xmlns="http://www.w3.org/2000/svg" aria-label="知识图谱"><g id="viewport"></g></svg></div>
  </section>`;
 const box=$('graphBox');
 $('graphSearch').oninput=e=>{
  graphState.query=e.target.value.trim().toLowerCase();
  if(!graphState.articleMode){
   for(const [id,name,group] of nodes)if(graphState.query&&matchesGraph(id,name))graphState.collapsed.delete(group);
  }
  resetGraph();
  const match=box.querySelector('.node.match');
  if(match)match.scrollIntoView({block:'nearest',inline:'nearest'});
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
  const refs=graphState.articleMode=!graphState.articleMode;
  graphState.query=$('graphSearch').value='';
  $('graphSearch').placeholder=refs?'搜索文章标题':'搜索概念，如 Wilson';
  $('toggleRefs').textContent=refs?'返回概念图':'文章引用图';
  $('mapHint').textContent=refs?'点击中间的文章阅读，点击两侧文章查看它的引用关系。':'点击概念选择文章，点击分支收起或展开。';
  if(!$('mapFilters').hidden)$('mapOptions').click();
  $('mapOptions').hidden=refs;
  box.classList.toggle('references',refs);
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
 let previousWidth=0;
 new ResizeObserver(()=>{
  if(activeView!=='map'||box.clientWidth===previousWidth)return;
  previousWidth=box.clientWidth;
  $('fit').click();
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
 if(!box?.clientWidth)return;
 $('mapStatus').textContent='';
 if(graphState.articleMode){drawArticleGraph();return}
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
function drawArticleGraph(){
 const viewport=$('viewport');
 if(!referenceIndex.size){
  viewport.replaceChildren();
  $('mapStatus').textContent='正在加载文章…';
  loadKnowledgeData().then(()=>{if(activeView==='map'&&graphState.articleMode)drawGraph()})
   .catch(e=>{$('mapStatus').textContent='加载失败：'+e.message});
  return;
 }
 const ids=[...referenceIndex.keys()],q=graphState.query;
 const searchHit=q&&ids.find(id=>knowledgeLabel(referenceIndex.get(id).record).toLowerCase().includes(q));
 if(q&&!searchHit){viewport.replaceChildren();$('mapStatus').textContent='未找到匹配的文章';return}
 const score=id=>{const v=referenceIndex.get(id);return Math.min(v.out.size,v.inc.size)*3+v.out.size+v.inc.size};
 const focus=searchHit||graphState.focus||ids.sort((a,b)=>score(b)-score(a))[0];
 graphState.focus=focus;
 const v=referenceIndex.get(focus),width=1050,height=Math.max(380,Math.max(v.out.size,v.inc.size)*66+100),center={x:370,y:height/2-35,w:310,h:70};const entries=[{id:focus,p:center,key:'focus'}];const rows=[['out',20],['inc',750]];
 let svg='<defs><marker id="atlas-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="context-stroke"/></marker></defs>';
 for(const [key,x] of rows){const list=[...v[key]],label=key==='out'?'本文引用':'引用本文';svg+='<text x="'+(x+140)+'" y="27" text-anchor="middle" font-size="16" font-weight="600" fill="var(--'+key+')">'+label+' · '+list.length+'</text>';if(!list.length)svg+='<text x="'+(x+140)+'" y="'+height/2+'" text-anchor="middle" fill="var(--muted)">暂无记录</text>';list.forEach((id,i)=>{const p={x,y:height/2-(list.length-1)*33+i*66-25,w:280,h:50};entries.push({id,p,key});const left=key==='out',cx=left?center.x:center.x+center.w,px=left?p.x+p.w:p.x;const a=left?[cx,height/2]:[px,p.y+25],b=left?[px,p.y+25]:[cx,height/2];svg+='<path d="M'+a.join(' ')+' C'+((a[0]+b[0])/2)+' '+a[1]+' '+((a[0]+b[0])/2)+' '+b[1]+' '+b.join(' ')+'" fill="none" stroke="var(--'+key+')" stroke-width="1.8" marker-end="url(#atlas-arrow)"/>'})}
 for(const {id,p,key} of entries){const title=knowledgeLabel(referenceIndex.get(id).record),chars=Array.from(title),limit=key==='focus'?19:17,lines=[chars.slice(0,limit).join(''),chars.slice(limit,limit*2).join('')+(chars.length>limit*2?'…':'')].filter(Boolean);svg+='<g class="node" role="button" tabindex="0" data-article="'+esc(id)+'"><title>'+esc(title)+'</title><rect x="'+p.x+'" y="'+p.y+'" width="'+p.w+'" height="'+p.h+'" rx="8" fill="var(--surface)" stroke="var(--'+(key==='focus'?'accent':key)+')" stroke-width="'+(key==='focus'?2:1)+'"/>'+lines.map((line,i)=>'<text x="'+(p.x+p.w/2)+'" y="'+(p.y+p.h/2+(i-(lines.length-1)/2)*18+5)+'" text-anchor="middle" fill="var(--ink)" font-size="14">'+esc(line)+'</text>').join('')+'</g>'}
 viewport.innerHTML=svg;
 graphState.contentHeight=height;graphState.contentWidth=width;
 sizeGraph();
 viewport.querySelectorAll('[data-article]').forEach(el=>{
  const current=el.dataset.article===focus;
  if(current)el.classList.add('read-focus');
  el.setAttribute('aria-label',(current?'阅读：':'查看引用：')+knowledgeLabel(referenceIndex.get(el.dataset.article).record));
  bindGraphNode(el,()=>{
   if(current){openKnowledge({record:focus});return}
   graphState.focus=el.dataset.article;
   graphState.query=$('graphSearch').value='';
   resetGraph();
  });
 });
 const box=$('graphBox');
 box.scrollTo((box.scrollWidth-box.clientWidth)/2,(box.scrollHeight-box.clientHeight)/2);
}
function renderRoutes(){const div=$('reasonRoutes');for(const [title,path] of methodRoutes[current-1]){const route=document.createElement('div');route.className='route';const h=document.createElement('h3');h.textContent=title;route.append(h);const row=document.createElement('div');row.className='chips';path.split(',').forEach((id,i)=>{if(i){const arrow=document.createElement('span');arrow.textContent='→';row.append(arrow)}if(nodeMap[id])row.append(makeButton(nodeMap[id][1],()=>showNode(id)))});route.append(row);div.append(route)}}
function renderFormula(){const target=$('methodFormula');if(window.MathJax?.tex2svgPromise){window.MathJax.tex2svgPromise(methodLatex[current-1],{display:true}).then(svg=>{if(target.isConnected){target.textContent='';target.append(svg)}}).catch(()=>{})}else if(window.MathJax?.startup?.promise){window.MathJax.startup.promise.then(()=>{if(target.isConnected)renderFormula()})}}
function addInteraction(){const form=$('experiment');if(current<=3){const wrap=document.createElement('div');wrap.className='slider-area';wrap.innerHTML='<h3>拖动参数 · 观察区间变化</h3>';for(const [k,n] of current===1?[['a','n']]:[['a','n'],['b','t']]){const a=form.elements[k],total=form.elements[n],label=document.createElement('label'),s=document.createElement('input');s.type='range';s.min=0;s.max=Math.max(0,Number(total.value));s.value=a.value;label.textContent=(k==='a'?'A':'B')+' 成功次数';label.append(s);wrap.append(label);s.oninput=()=>{a.value=s.value;a.dispatchEvent(new Event('input',{bubbles:true}))};const sync=()=>{s.max=Math.max(0,Number(total.value));s.value=a.value};a.addEventListener('input',sync);total.addEventListener('input',sync)}form.append(wrap)}
if(current===10){const wrap=document.createElement('div');wrap.className='slider-area';wrap.innerHTML='<h3>区块内置换 · 单次演示</h3><p class="hint">仅演示一张随机生成的零模型矩阵，不是实际逐回合结果。</p><div id="shufflePreview"></div>';wrap.append(makeButton('重排一次',()=>shufflePreview(),'secondary'));form.append(wrap);shufflePreview()}}
function shufflePreview(){const f=$('experiment'),target=$('shufflePreview');if(!target)return;try{const block=f.elements.blocks.value.split(',').map(Number),C=f.elements.columns.value.split(',').length;if(!Number.isInteger(C)||C<2||C>30||block.length>40||block.some(v=>!Number.isInteger(v)||v<0||v>C))throw Error('演示需要合法块计数，最多40块和30位置');const counts=Array(C).fill(0);let rows=block.map(b=>{let a=Array.from({length:C},(_,i)=>i);for(let i=C-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}const good=new Set(a.slice(0,b));return '<div class="matrix-row" style="grid-template-columns:repeat('+C+',1fr)">'+Array.from({length:C},(_,i)=>{const ok=good.has(i);if(ok)counts[i]++;return '<i class="'+(ok?'good':'')+'"></i>'}).join('')+'</div>'});target.innerHTML=rows.join('')+'<p class="hint">本次 T = '+counts.reduce((a,b)=>a+b*b,0)+'</p>'}catch(e){target.textContent=e.message}}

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
 history.replaceState({...history.state,view:activeView,scroll:scrollY,shelf},'');
}
history.scrollRestoration='manual';
window.addEventListener('popstate',async e=>{
 const entry=e.state;
 if(!entry?.view)return;
 if($('detail').open)$('detail').close();
 if(entry.shelf)Object.assign(knowledgeState,entry.shelf);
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
  rows=nodes.filter(n=>n[2]===branch).flatMap(n=>recordsForNode(n[0],false));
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
