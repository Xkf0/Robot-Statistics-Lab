// 《具身取放实验报告》逐点成功数，按 A–G 行、列号升序，每位数字对应一个点。
const reportExamples = (() => {
  const scores = {
    '3.1':'2112333333332333331333332333330223130000010',
    '3.2':'0000003013333123301003333003333101033300003',
    '4.1':'3223333333333333333333332333330133330000233',
    '4.2':'3333333333333333333333333033333233233300033',
    '10.1':'3333302333330333233333333333233333030000133',
    '10.2':'3333330323330333330333330232330303230000001',
    '10.3':'0031233000323001213211332200233301330000330',
    '13.1':'3333323333333333333333333333323233333333333123333',
    '13.4':'0303333033333303333303033330333333330333330333303',
    '15.1':'6665666666666566666616664660666666366666606666636',
    '15.2':'6666666066666601566661036666033566600233660000366',
    '15.3':'5666666066666601366362346336130000613330361136356'
  };
  const examples = Array.from({length:11},()=>[]);
  const add = (method,title,source,data,labels) => examples[method].push({title,source,data,labels});
  const grid = {};
  add(1,'定点取放 · 50 次全过','简单实验 · 10 集训练，连续测试 50 次',{a:50,n:50});
  add(1,'单个位置 · 3 次全过','C 组 · 4.2 的 A6，测试 3 次',{a:3,n:3});
  for(const [model,digits] of Object.entries(scores)) {
    const large=digits.length===49, twoBottles=model.startsWith('15.');
    const points=[...'ABCDEFG'].flatMap(row=>Array.from({length:large||row==='G'?7:6},(_,i)=>row+(i+6)));
    const records=points.map((key,i)=>[key,Number(digits[i])])
      .filter(([k])=>!twoBottles||!['B6','D12','E11'].includes(k));
    const keys=records.map(([key])=>key), values=records.map(([,value])=>value);
    const n=twoBottles?6:3;
    const source=`${large?'D':'C'} 组 · ${model} 逐点表，${keys.length} 点 × ${n} 次`+(twoBottles?'，三版统一排除记录不完整的 B6、D12、E11':'');
    grid[model]={keys,values,n,source};
    add(1,`模型 ${model} · 总成功率`,source+'，按独立回合估算',{a:values.reduce((a,b)=>a+b,0),n:keys.length*n});
    add(6,`模型 ${model} · 位置差异`,source,{rows:values.map(x=>`${x},${n}`).join('\n')},keys);
  }
  const regional='B 组 · 9 月 18 日模型三';
  for(const id of [2,3]) {
    add(id,'左右区域 · 全部位置',regional+'，A 左侧，B 右侧',{a:42,n:46,b:24,t:46});
    add(id,'左右区域 · 采样点',regional+'，A 左采样，B 右采样',{a:28,n:30,b:18,t:27});
    add(id,'左右区域 · 随机点',regional+'，A 左随机，B 右随机',{a:14,n:16,b:6,t:19});
    add(id,'采样点与随机点','B 组 · 9 月 23 日模型二，A 采样，B 随机',{a:16,n:17,b:10,t:12});
  }
  const regions=['左采样','左随机','右采样','右随机'];
  for(const id of [6,7]) add(id,'左右区域 × 采样方式',regional+'，依次为'+regions.join('、'),{rows:'28,30\n14,16\n18,27\n6,19'},regions);
  add(7,'采样点与随机点','B 组 · 9 月 23 日模型二，依次为采样、随机',{rows:'16,17\n10,12'},['采样','随机']);
  const cropPairs=[['3.1','3.2'],['4.1','4.2'],['10.1','10.2']];
  const comparisons=[['10.1','10.3','加噪声及5000步'],['3.1','4.1','补采70集'],['3.2','4.2','补采70集'],['13.1','13.4','追加训练'],['15.1','15.2','DAgger'],['15.1','15.3','普通追加'],['15.3','15.2','两种追加']];
  for(const [a,b,change] of [...cropPairs,...comparisons]){
    const {keys,n,source}=grid[a],title=`${a} → ${b} · ${change ?? '裁剪，新增 0 集'}`;
    if(change){
      const rows=[a,b].flatMap((m,j)=>keys.map((k,i)=>`${k},${j+1},${grid[m].values[i]},${n}`)).join('\n');
      for(const id of [4,5]) add(id,title,`${source}，与 ${b} 同点对照。版本编号 1 = ${a}，2 = ${b}。`,{rows});
    }
    const counts={both:0,aonly:0,bonly:0,neither:0};
    keys.forEach((_,i)=>{
      const A=grid[b].values[i]===n, B=grid[a].values[i]===n;
      counts[A?(B?'both':'aonly'):(B?'bonly':'neither')]++;
    });
    add(9,title,`${source}。每点 ${n}/${n} 记为达标。A = ${b}（后），B = ${a}（前），差值为后减前。`,counts);
  }
  const seven=['3.1','3.2','4.1','4.2','10.1','10.2','10.3'];
  for(const axis of ['行','列']){
    const rows=seven.flatMap(m=>grid[m].keys.map((k,i)=>`${axis==='行'?k[0]:k.slice(1)},${m},${grid[m].values[i]},3`)).join('\n');
    add(8,`七个版本 · 网格${axis}差异`,`C 组 · ${seven.join('、')}，每版 43 点 × 3 次。第一列为网格${axis}，第二列为版本。`,{rows,target:''});
  }
  for(const models of [seven,['3.1','4.1','10.1'],['3.2','4.2','10.2'],['13.1','13.4'],...cropPairs]) {
    const {keys,n}=grid[models[0]];
    const blocks=models.map(m=>grid[m].values.filter(x=>x===n).length).join(',');
    const columns=keys.map((_,i)=>models.filter(m=>grid[m].values[i]===n).length).join(',');
    const title=cropPairs.includes(models)
      ? `${models.join(' / ')} · 裁剪前后达标位置重合度`
      : `${models.length} 版 · ${models===seven?'C 组全部对照':models.join('、')}`;
    add(10,title,`模型 ${models.join('、')}，共 ${keys.length} 个位置，每点 3/3 记为达标。固定各版达标点数，检验达标位置是否集中。`,{blocks,columns,reps:50000,seed:42});
  }
  return examples;
})();
