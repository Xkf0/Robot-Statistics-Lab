const ACT=[ [0,1,2,7,9],[0,3,6,10,9],[1,3,6,10,8],[0,4,4,10,9] ];
const budgets=[12,25,50,100,200];
const actRows=(seed=false)=>ACT.flatMap((r,i)=>r.map((k,j)=>`${seed?'seed'+i:'b'+i+'-'+j},${budgets[j]},${k},10`)).join('\n');
const methods=[
['Wilson 得分区间','单模型成功率究竟有多可靠？','单组','独立同分布的二元回合','p̂ = k/n；反演 n(p̂−p)²/[p(1−p)] ≤ z²','bernoulli,binomial,clt,score,inversion,coverage',{a:28,n:40}],
['Fisher 精确检验','两个独立模型的成功率是否有差异？','独立比较','两组独立，组内同率','固定总成功数 K，P(X=x)=C(n₁,x)C(n₂,K−x)/C(n₁+n₂,K)','conditional,hypergeom,pvalue,exact',{a:49,n:150,b:3,t:110}],
['Newcombe 混合得分区间','成功率实际相差多少个百分点？','独立比较','两组独立，使用 Wilson 分量','δ=p̂₁−p̂₂；L=δ−√((p̂₁−L₁)²+(U₂−p̂₂)²)','wilson,variance,independent,coverage,effect',{a:49,n:150,b:3,t:110}],
['逻辑回归与每翻倍赔率比','示范数据翻倍，性能是否持续改善？','趋势','分组二项，独立回合基准','logit(p)=α+β log₂(N)，OR₂×=exp(β)','likelihood,mle,logit,odds,fisherinfo',{rows:actRows()}],
['按区块聚类的 GEE','同一测试块的回合相关怎么办？','趋势','独立工作相关；独立聚类单位','Uᵢ=Xᵢ(Sᵢ−nᵢpᵢ)，Cov=A⁻¹BA⁻¹','gee,covariance,sandwich,design,logit',{rows:actRows()}],
['Pearson 区块离散度','区块间波动是否超出二项噪声？','稳定性','独立区块；各预算有自己的共同成功率','X²=Σ(kᵢ−nᵢp̂)²/[nᵢp̂(1−p̂)]；φ=X²/(B−1)','pearson,chisquare,df,variance',{rows:'3,10\n9,10\n3,10\n6,10'}],
['多种子精确同质性','同预算下不同训练种子是否同率？','稳定性','独立种子组；固定边际','P(k|K)=∏ C(nᵢ,kᵢ)/C(Σnᵢ,K)','conditional,hypergeom,exact,pvalue',{rows:'3,10\n9,10\n3,10\n6,10'}],
['似然比校验','控制预算后，种子效应是否仍存在？','稳定性','嵌套二项模型，预算类别基线','G²=2(ℓ_full−ℓ_null)，df=参数差','lrt,likelihood,wilks,profile,schur',{rows:actRows(true),target:''}],
['McNemar 与配对差值','同一摆放条件下，A 是否胜过 B？','配对比较','配对之间独立，配对内可相关','D=b+c；B|D ~ Bin(D,½)；δ=(b−c)/n','paired,binomial,conditional,covariance,effect',{both:24,aonly:9,bonly:10,neither:7}],
['区块内置换校验','控制各块总难度后，摆放位置有影响吗？','位置效应','同样的位置集；块内可交换','T=Σ Cⱼ²；固定各块成功数，重排成功位置','exchange,permutation,montecarlo,conditional,pvalue',{blocks:ACT.flat().join(','),columns:'8,9,15,11,8,9,12,11,9,10',reps:20000,seed:42}]
];
// Each node is defined once. Tree membership and cross-links are separate.
const groups=[['prob','概率与条件化'],['dist','分布与平方误差'],['infer','估计与检验'],['model','回归与实验相关性'],['geo','曲率、几何与优化'],['experiment','实验设计与测量']];
const nodes=[
['measure','概率测度','prob','在 (Ω, F, P) 上定义事件概率；概率不是随机变量本身。','P(Ω)=1；可列可加','rv'],
['rv','随机变量与诱导分布','prob','X:Ω→ℝ 是可测映射；其分布是 P 经 X 推前得到的测度。','μ_X(B)=P(X∈B)','measure,rn,bernoulli'],
['rn','Radon–Nikodym 与密度','prob','绝对连续分布可以用密度表示；离散分布需选用适合的参考测度。','μ(B)=∫_B f dν','measure,rv'],
['conditional','条件概率','prob','限制样本空间后重新归一化；固定总成功数可消掉共同未知率。','P(A|B)=P(A∩B)/P(B)','measure,hypergeom,exchange,exact,stage'],
['exchange','可交换性','prob','置换不改变零假设下的联合分布；相关数据不能任意跨块交换。','(Y₁,…,Yₙ) ≡d (Yπ₁,…,Yπₙ)','conditional,permutation,design'],
['stage','嵌套事件与阶段分母','prob','阶段通过率应以进入该阶段的回合数为分母；不同分母不回答同一问题。','P(A∩B)=P(A)P(B|A)','conditional,denom'],
['bernoulli','Bernoulli 分布','dist','一次成功/失败编码为 1/0，均值是成功概率。','E[Y]=p；Var(Y)=p(1−p)','rv,binomial,variance'],
['binomial','二项分布','dist','独立同率的 n 次 Bernoulli 成功总数。','P(K=k)=C(n,k)pᵏ(1−p)ⁿ⁻ᵏ','bernoulli,clt,hypergeom'],
['hypergeom','超几何分布','dist','无放回抽样；固定总成功数后描述某组得到的成功数。','P(X=x)=C(K,x)C(N−K,n−x)/C(N,n)','conditional,binomial,exact'],
['expectation','期望与 L² 投影','dist','平方可积变量的均值最小化常数预测的平方误差。','E[(X−a)²]=Var(X)+(E[X]−a)²','variance,l2'],
['l2','L² 空间','dist','以 E[XY] 为内积，方差是中心化后的平方范数。','‖X−E[X]‖²=Var(X)','expectation,variance,geometry'],
['variance','方差与标准误','dist','观测波动与估计量波动不同；独立平均值的方差缩小。','Var(X̄)=σ²/n（独立同分布）','covariance,clt,pearson'],
['covariance','协方差','dist','总和的方差含所有成对协方差；配对与聚类不能随意忽略。','Var(X+Y)=Var(X)+Var(Y)+2Cov(X,Y)','variance,paired,sandwich'],
['clt','中心极限定理','dist','在适当条件下，标准化的样本均值收敛到标准正态。','√n(X̄−μ)/σ ⇒ N(0,1)','variance,normal,score'],
['normal','正态分布与临界值','dist','双侧 95% 标准正态临界值约为 1.96。','P(|Z|≤1.96)≈0.95','clt,chisquare,coverage'],
['chisquare','卡方分布','dist','独立标准正态平方和服从卡方；统计量是否有该分布需另行证明。','Σ Zᵢ² ~ χ²_d','normal,df,pearson,wilks'],
['df','自由度','dist','自由度与独立变化方向有关；估计共同率消耗一个方向。','df=B−1（单共同率模型）','chisquare,pearson,wilks'],
['likelihood','概率与似然','infer','概率固定参数考察数据；似然固定数据考察参数。','L(θ)=f(x;θ)，ℓ=log L','binomial,mle,score,lrt'],
['mle','极大似然估计','infer','寻找使已观测数据最有支持的参数；内点极值满足得分为零。','θ̂=argmax ℓ(θ)','likelihood,score,hessian'],
['score','得分函数','infer','对数似然对参数的导数，度量局部拟合改善方向。','U(θ)=∇ℓ(θ)','mle,fisherinfo,inversion,gee'],
['hessian','Hessian 与曲率','infer','对数似然二阶导刻画局部曲率；曲率大的方向通常更易区分参数。','H=∇²ℓ','score,fisherinfo,schur'],
['fisherinfo','Fisher 信息','infer','正则条件下，得分外积期望等于负 Hessian 的期望。','I=E[UUᵀ]=−E[H]','score,hessian,kl,profile,geometry'],
['inversion','检验反演','infer','保留所有未被相应检验拒绝的候选参数，形成置信集合。','C(x)={θ₀:T(x,θ₀)≤c}','score,coverage,wilson'],
['coverage','置信区间与覆盖率','infer','重复抽样生成的区间按规定概率覆盖固定参数；Wilson 使用近似覆盖。','P_θ(θ∈C(X))≈1−α','inversion,normal,effect'],
['wilson','Wilson 区间结构','infer','标准化偏差分母使用候选率，反演后求二次不等式的两个根。','n(p̂−p)²≤z²p(1−p)','inversion,score,coverage'],
['pvalue','p 值与极端性','infer','零假设下至少同样极端的概率；不是零假设成立概率。','p=P₀(T≥T_obs)（上尾例）','exact,chisquare,multiple'],
['exact','精确条件检验','infer','利用有限样本条件零分布；概率排序与统计量排序可能不同。','p=Σ_{q(t)≤q(t_obs)} q(t)','conditional,hypergeom,pvalue'],
['effect','效应量与差值','infer','显著性与差异幅度不是一回事；百分比与百分点要分开。','δ=p_A−p_B','coverage,paired,multiple'],
['pearson','Pearson 标准化残差','infer','将残差按零模型方差标准化并平方，构造偏离量。','Σ(O−E)²/Var₀(O)','variance,chisquare,df'],
['lrt','似然比统计量','infer','衡量扩大模型后最大对数似然改善；比较嵌套模型。','G²=2(ℓ₁−ℓ₀)','likelihood,wilks,profile'],
['wilks','Wilks 定理','infer','常规正则条件下，似然比统计量渐近服从参数差维数的卡方。','G² ⇒ χ²_(d₁−d₀)','lrt,chisquare,fisherinfo'],
['logit','Logistic 均值模型','model','对数赔率随预测变量线性变化，成功概率保持在 0 与 1 之间。','p=1/(1+exp(−η))','odds,likelihood,mle,gee'],
['odds','赔率与每翻倍赔率比','model','概率 p 对应赔率 p/(1−p)。横轴取 log₂ 后单位增量是预算翻倍。','OR₂×=exp(β)','logit,effect'],
['independent','独立实验单位','model','独立性是实验设计假设，不是数据表行数自动保证的性质。','P(A∩B)=P(A)P(B)','design,variance,paired'],
['gee','广义估计方程 GEE','model','通过均值、导数和工作协方差构建估计方程；不必指定完整联合似然。','Σ DᵢᵀVᵢ⁻¹(Yᵢ−μᵢ)=0','score,logit,sandwich'],
['sandwich','Sandwich 聚类稳健协方差','model','同块得分先汇总再作外积，保留块内残差相关；CR0 渐近估计。','A⁻¹BA⁻¹','gee,covariance,design'],
['paired','配对实验与不一致对','model','配对差 W=A−B；条件于不一致数后检验胜出方向。','W∈{−1,0,1}','covariance,conditional,effect'],
['permutation','区块内置换','model','保留块成功总数，仅在满足交换性的块内随机重排。','T=Σ Cⱼ²','exchange,montecarlo,conditional'],
['montecarlo','Monte Carlo 校验','model','用随机重排逼近有限零分布，报告模拟次数和 Monte Carlo 误差。','p̂=(b+1)/(R+1)','permutation,pvalue'],
['profile','剖面似然','geo','固定目标参数 γ，先优化干扰参数 α，再考察剩余曲线。','ℓ_pr(γ)=max_α ℓ(α,γ)','mle,envelope,schur,lrt'],
['envelope','包络定理','geo','在内点最优且足够光滑时，值函数一阶导只需偏导。','dℓ_pr/dγ=∂ℓ/∂γ','profile,schur'],
['schur','Schur 补与消元','geo','消去干扰参数后，目标方向的有效信息减少。','I_eff=I_γγ−I_γα I_αα⁻¹ I_αγ','profile,hessian,fisherinfo'],
['kl','KL 散度','geo','在正则参数族附近，KL 的二阶项由 Fisher 信息决定。','D_KL(pθ||pθ+h)=½hᵀIh+o(‖h‖²)','fisherinfo,geometry,trust'],
['geometry','Fisher–Rao 度量','geo','用 Fisher 信息赋予统计流形局部长度，度量不依赖参数坐标的选择。','ds²=dθᵀI(θ)dθ','fisherinfo,kl,geodesic'],
['geodesic','测地线与正态双曲平面','geo','正态位置尺度族的 Fisher 度量与双曲几何有关。','ds²=(dμ²+2dσ²)/σ²','geometry,natural'],
['natural','自然梯度','geo','按照统计流形度量调整梯度方向，而不是直接使用欧氏梯度。','Δθ∝I⁻¹∇J','geometry,trust'],
['trust','KL 信赖域与策略优化','geo','在局部 KL 约束下优化策略目标；二次近似诱导自然梯度方向。','max gᵀh s.t. ½hᵀIh≤ε','kl,natural'],
['design','实验设计与证据边界','experiment','先明确独立单位、配对、随机化和聚类，再选择工具；观察差异不自动等于因果。','实验单位 ≠ 数据行','independent,paired,exchange,sandwich'],
['denom','分母与合并比例','experiment','合并时按实际分母加权；条件率与整体率回答不同问题。','p_pool=Σk/Σn','stage,effect'],
['retest','重测噪声与翻转','experiment','成功总数差可能抵消逐位置翻转。独立同率两次测试的期望翻转数为 2np(1−p)。','翻转数=b+c；成功数差=b−c','paired,bernoulli'],
['multiple','多重比较与探索性分析','experiment','看完多个位置再选择最显著者会引入选择偏差；应预先定义分析或调整。','FWER≤Σαᵢ（Bonferroni）','pvalue,design'],
['measurement','测量、描述统计与量纲','experiment','位置、关节、时间指标应明确单位、汇总统计和人工复核规则。','量纲一致才可比较','design,denom']
];
// Curated reasoning routes: read left to right, from experimental method back to prerequisites.
const methodRoutes=[
[['M1：从区间倒推候选参数','wilson,inversion,score,likelihood,binomial,bernoulli'],['临界值从哪里来？','coverage,normal,clt,variance,expectation,l2']],
[['M2：固定边际消掉共同率','exact,hypergeom,conditional,measure'],['为何加总尾部概率？','pvalue,exact,conditional']],
[['M3：两个 Wilson 区间如何组合？','effect,wilson,inversion,score,binomial'],['为什么需要独立样本？','independent,covariance,variance']],
[['M4：每翻倍赔率比','odds,logit,mle,likelihood,binomial'],['参数不确定性从哪里来？','fisherinfo,hessian,score,likelihood']],
[['M5：由独立均值模型走向稳健协方差','sandwich,gee,score,logit'],['为何先按块汇总得分？','sandwich,covariance,variance,design']],
[['M6：区块残差的平方结构','pearson,variance,expectation,l2'],['卡方参照如何得到？','df,chisquare,normal,clt']],
[['M7：条件化之后的精确表概率','exact,hypergeom,conditional,binomial'],['与渐近方法比较','pvalue,pearson,chisquare']],
[['M8：多加参数是否值得？','lrt,wilks,chisquare,fisherinfo'],['干扰变量与有效曲率','profile,envelope,schur,fisherinfo,hessian']],
[['M9：从配对差找到不一致对','paired,covariance,variance,design'],['不一致对的公平抛币','exact,binomial,bernoulli,conditional']],
[['M10：区块内重排为何有效？','permutation,exchange,conditional,design'],['统计量与 Monte Carlo 尾概率','montecarlo,pvalue,exact']]
];
const relationTypes={
 'measure|rv':'推前测度','measure|rn':'绝对连续与密度','rv|rn':'诱导分布的密度表示','bernoulli|binomial':'独立求和','conditional|hypergeom':'固定边际的条件分布','binomial|hypergeom':'条件化消去共同参数','conditional|exchange':'零模型下的条件对称性','exchange|permutation':'有效性条件','clt|normal':'极限分布','normal|chisquare':'独立标准正态平方和','clt|variance':'标准化尺度','covariance|variance':'方差展开','expectation|l2':'正交投影','l2|variance':'中心化平方范数','hessian|fisherinfo':'正则条件下的信息恒等式','fisherinfo|score':'得分外积期望','likelihood|score':'一阶求导','hessian|score':'二阶求导','mle|score':'内点一阶最优条件','inversion|wilson':'检验反演','coverage|inversion':'覆盖率由检验水平控制','likelihood|lrt':'嵌套模型最大似然差','lrt|wilks':'渐近零分布','chisquare|wilks':'渐近参照','gee|sandwich':'估计量稳健协方差','covariance|sandwich':'块内残差交叉项','profile|schur':'消去干扰参数后的二阶曲率','envelope|profile':'优化值函数的一阶导','fisherinfo|schur':'有效信息消元','fisherinfo|kl':'局部二阶展开','fisherinfo|geometry':'诱导 Riemann 度量','geodesic|geometry':'统计流形最短路径','geometry|natural':'度量梯度','kl|trust':'局部 KL 约束','natural|trust':'局部约束最优方向','conditional|exact':'条件零分布','exact|pvalue':'尾概率求和','paired|covariance':'保留配对内协方差','design|exchange':'交换性由实验设计保证','permutation|montecarlo':'随机模拟零分布','denom|stage':'条件事件的分母','multiple|pvalue':'多重检验误差控制','paired|retest':'翻转与净成功差'
};
const methodLatex=[String.raw`\widehat p=\frac{k}{n},\qquad \frac{n(\widehat p-p)^2}{p(1-p)}\le z_{1-\alpha/2}^2`,String.raw`P(X=x\mid K)=\frac{\binom{n_1}{x}\binom{n_2}{K-x}}{\binom{n_1+n_2}{K}}`,String.raw`\delta=\widehat p_1-\widehat p_2,\quad L=\delta-\sqrt{(\widehat p_1-L_1)^2+(U_2-\widehat p_2)^2}`,String.raw`\operatorname{logit}(p)=\alpha+\beta\log_2N,\qquad OR_{2\times}=e^\beta`,String.raw`U_i=X_i(S_i-n_i p_i),\quad \widehat{\operatorname{Cov}}=A^{-1}BA^{-1}`,String.raw`X^2=\sum_i\frac{(k_i-n_i\widehat p)^2}{n_i\widehat p(1-\widehat p)},\qquad \phi=\frac{X^2}{B-1}`,String.raw`P(\mathbf{k}\mid K)=\frac{\prod_i\binom{n_i}{k_i}}{\binom{\sum_i n_i}{K}}`,String.raw`G^2=2(\ell_1-\ell_0),\qquad df=d_1-d_0`,String.raw`D=b+c,\quad B\mid D\sim\operatorname{Bin}(D,1/2),\quad \widehat\delta=\frac{b-c}{n}`,String.raw`T=\sum_j C_j^2,\qquad \widehat p=\frac{1+\sum_{r=1}^R\mathbf 1\{T_r\ge T_{obs}\}}{R+1}`];

// Stable source IDs, editorial primary ownership and secondary conceptual references.
nodes.push(...[["notation","统计术语与记号","infer","统一参数、估计量、统计量与检验记号。","概念与符号","score,pvalue"],["borel","Borel σ-代数","prob","可数集合运算生成可测事件；随机变量的可测性。","σ(开集)","measure,rv"],["density-transform","概率分布的推前与换元","prob","由可测映射诱导分布；可逆光滑情形用 Jacobian 变换密度。","μ_Y=g_*μ_X","rv,rn"],["fixed-point","Banach 不动点与优化","geo","压缩映射在完备度量空间上具有唯一不动点。","d(Tx,Ty)≤q d(x,y), q<1","envelope"],["experiment-overview","机器人实验统计总览","experiment","从实验问题反向选择 M1–M10，并沿数学路线深入。","M1–M10","design"]]);
const knowledgeBindings={
  "1794494229017.0454": {
    "parent": "mle",
    "related": [
      "likelihood",
      "variance"
    ]
  },
  "1794494517271.6572": {
    "parent": "bernoulli",
    "related": []
  },
  "1794494827481.7415": {
    "parent": "bernoulli",
    "related": [
      "variance",
      "expectation"
    ]
  },
  "1794494945347.4487": {
    "parent": "binomial",
    "related": []
  },
  "1794495467230.2205": {
    "parent": "hypergeom",
    "related": [
      "conditional",
      "binomial"
    ]
  },
  "1794498039523.0544": {
    "parent": "covariance",
    "related": [
      "variance",
      "design"
    ]
  },
  "1794498702238.6084": {
    "parent": "clt",
    "related": [
      "normal",
      "binomial"
    ]
  },
  "1794499119106.6016": {
    "parent": "likelihood",
    "related": []
  },
  "1794499750419.817": {
    "parent": "inversion",
    "related": [
      "coverage",
      "wilson"
    ]
  },
  "1794500769679.7131": {
    "parent": "score",
    "related": [
      "fisherinfo"
    ]
  },
  "1794501140014.1218": {
    "parent": "wilson",
    "related": [
      "score",
      "inversion"
    ]
  },
  "1794501271442.8794": {
    "parent": "normal",
    "related": [
      "coverage"
    ]
  },
  "1794673772443.7734": {
    "parent": "score",
    "related": [
      "fisherinfo"
    ]
  },
  "1794674127835.7026": {
    "parent": "chisquare",
    "related": [
      "normal"
    ]
  },
  "1794675314787.3726": {
    "parent": "chisquare",
    "related": [
      "normal"
    ]
  },
  "1794823301162.762": {
    "parent": "exact",
    "related": [
      "paired",
      "hypergeom",
      "conditional"
    ]
  },
  "1794824112658.6914": {
    "parent": "paired",
    "related": [
      "design",
      "independent"
    ]
  },
  "1794824358796.8352": {
    "parent": "independent",
    "related": [
      "paired",
      "covariance"
    ]
  },
  "1794907010191.1228": {
    "parent": "logit",
    "related": [
      "odds",
      "mle"
    ]
  },
  "1794929026773.9167": {
    "parent": "gee",
    "related": []
  },
  "1794931104515.9878": {
    "parent": "gee",
    "related": [
      "mle",
      "score"
    ]
  },
  "1794931530735.7874": {
    "parent": "sandwich",
    "related": [
      "gee",
      "covariance"
    ]
  },
  "1794978870661.5154": {
    "parent": "score",
    "related": [
      "logit",
      "likelihood"
    ]
  },
  "1794983086151.4368": {
    "parent": "score",
    "related": [
      "clt",
      "fisherinfo",
      "wilson"
    ]
  },
  "1794989880979.6614": {
    "parent": "notation",
    "related": [
      "score",
      "pvalue"
    ]
  },
  "1794990368568.7192": {
    "parent": "pearson",
    "related": [
      "score",
      "chisquare"
    ]
  },
  "1794990427932.2131": {
    "parent": "pearson",
    "related": [
      "chisquare",
      "df"
    ]
  },
  "1795337774807.6003": {
    "parent": "rv",
    "related": [
      "measure"
    ]
  },
  "1795341508450.3792": {
    "parent": "borel",
    "related": [
      "rv",
      "measure"
    ]
  },
  "1795344040557.4678": {
    "parent": "rn",
    "related": [
      "measure",
      "density-transform"
    ]
  },
  "1795344253949.3503": {
    "parent": "rn",
    "related": [
      "measure"
    ]
  },
  "1795344817521.1707": {
    "parent": "measure",
    "related": [
      "rv",
      "borel",
      "rn"
    ]
  },
  "1795416715458.2478": {
    "parent": "rn",
    "related": [
      "measure"
    ]
  },
  "1795417996943.8984": {
    "parent": "rv",
    "related": [
      "clt",
      "density-transform"
    ]
  },
  "1795578430832.907": {
    "parent": "exact",
    "related": [
      "hypergeom",
      "conditional",
      "pvalue"
    ]
  },
  "1795663558497.4387": {
    "parent": "pvalue",
    "related": [
      "pearson",
      "chisquare"
    ]
  },
  "1795663700431.038": {
    "parent": "lrt",
    "related": [
      "chisquare",
      "pvalue",
      "df"
    ]
  },
  "1795673675739.9124": {
    "parent": "expectation",
    "related": [
      "measure",
      "rv",
      "l2"
    ]
  },
  "1795675681012.1858": {
    "parent": "schur",
    "related": [
      "profile",
      "fisherinfo"
    ]
  },
  "1795675804913.0925": {
    "parent": "fisherinfo",
    "related": [
      "score",
      "hessian",
      "schur"
    ]
  },
  "1795676501315.6624": {
    "parent": "profile",
    "related": [
      "schur",
      "fisherinfo",
      "wilks",
      "df"
    ]
  },
  "1795679718844.3374": {
    "parent": "lrt",
    "related": [
      "logit",
      "design",
      "wilks",
      "profile",
      "schur"
    ]
  },
  "1795690205480.955": {
    "parent": "profile",
    "related": [
      "odds",
      "mle"
    ]
  },
  "1795746106831.3538": {
    "parent": "design",
    "related": [
      "logit",
      "lrt",
      "exact"
    ]
  },
  "1795746712920.6416": {
    "parent": "lrt",
    "related": [
      "wilks",
      "df"
    ]
  },
  "1795747141337.336": {
    "parent": "lrt",
    "related": [
      "pvalue",
      "multiple"
    ]
  },
  "1795747273275.2656": {
    "parent": "multiple",
    "related": [
      "pvalue",
      "lrt"
    ]
  },
  "1795749536696.4812": {
    "parent": "likelihood",
    "related": [
      "profile",
      "lrt"
    ]
  },
  "1795751010647.9514": {
    "parent": "envelope",
    "related": [
      "profile",
      "schur"
    ]
  },
  "1795751205210.8455": {
    "parent": "profile",
    "related": [
      "schur",
      "mle"
    ]
  },
  "1795763154057.223": {
    "parent": "coverage",
    "related": [
      "effect",
      "paired",
      "wilson"
    ]
  },
  "1795763607249.943": {
    "parent": "paired",
    "related": [
      "exact",
      "binomial"
    ]
  },
  "1795798905733.5125": {
    "parent": "measure",
    "related": [
      "rn",
      "rv"
    ]
  },
  "1795799098894.0864": {
    "parent": "density-transform",
    "related": [
      "rn",
      "rv"
    ]
  },
  "1795854732816.6567": {
    "parent": "envelope",
    "related": [
      "fixed-point",
      "profile",
      "schur",
      "fisherinfo"
    ]
  },
  "1795860773881.476": {
    "parent": "montecarlo",
    "related": [
      "pvalue",
      "permutation"
    ]
  },
  "1795860999691.4443": {
    "parent": "permutation",
    "related": [
      "pearson",
      "exchange",
      "pvalue"
    ]
  },
  "1795861278012.0151": {
    "parent": "permutation",
    "related": [
      "exchange",
      "conditional",
      "montecarlo"
    ]
  },
  "1795881182648.8792": {
    "parent": "geometry",
    "related": [
      "geodesic"
    ]
  },
  "1795883425490.24": {
    "parent": "kl",
    "related": [
      "geometry"
    ]
  },
  "1795885372114.4114": {
    "parent": "geodesic",
    "related": [
      "geometry"
    ]
  },
  "1795885443097.7476": {
    "parent": "geodesic",
    "related": [
      "geometry",
      "fisherinfo"
    ]
  },
  "1795885861385.6025": {
    "parent": "geometry",
    "related": [
      "fisherinfo",
      "kl",
      "natural",
      "trust",
      "geodesic"
    ]
  },
  "1795885952395.388": {
    "parent": "geometry",
    "related": [
      "geodesic",
      "fisherinfo"
    ]
  },
  "1795934683500.0596": {
    "parent": "exchange",
    "related": [
      "exact",
      "permutation",
      "conditional"
    ]
  },
  "1796036611102.7751": {
    "parent": "l2",
    "related": [
      "variance",
      "expectation"
    ]
  },
  "1796037029451.5283": {
    "parent": "kl",
    "related": [
      "geometry",
      "fisherinfo"
    ]
  },
  "1796037479959.78": {
    "parent": "l2",
    "related": [
      "variance",
      "effect",
      "pearson",
      "wilson"
    ]
  },
  "1796052911523.2827": {
    "parent": "geometry",
    "related": [
      "kl",
      "geodesic"
    ]
  },
  "1796053424858.5996": {
    "parent": "pearson",
    "related": [
      "chisquare"
    ]
  },
  "1796054398792.1897": {
    "parent": "pearson",
    "related": [
      "pvalue",
      "chisquare"
    ]
  },
  "1796443612563.3567": {
    "parent": "fixed-point",
    "related": [
      "envelope"
    ]
  },
  "1796660086094.825": {
    "parent": "permutation",
    "related": [
      "pearson",
      "exchange"
    ]
  },
  "1796905200000.431": {
    "parent": "permutation",
    "related": ["pearson", "exchange", "pvalue"]
  },
  "1796795867703.702": {
    "parent": "experiment-overview",
    "related": [
      "design"
    ]
  }
};
const methodDocuments=[["1796795867703.702","1794499750419.817","1794500769679.7131","1794501140014.1218","1794501271442.8794","1794983086151.4368"],["1796795867703.702","1794495467230.2205","1794823301162.762","1795578430832.907"],["1796795867703.702","1795763154057.223","1796037479959.78","1794499750419.817"],["1796795867703.702","1794907010191.1228","1794978870661.5154"],["1796795867703.702","1794929026773.9167","1794931104515.9878","1794931530735.7874","1794498039523.0544"],["1796795867703.702","1796905200000.431","1794990427932.2131","1796053424858.5996","1796054398792.1897","1796660086094.825"],["1796795867703.702","1795578430832.907","1795934683500.0596","1795746106831.3538"],["1796795867703.702","1795676501315.6624","1795679718844.3374","1795690205480.955","1795746712920.6416","1795747141337.336","1795747273275.2656","1795749536696.4812","1795751010647.9514","1795751205210.8455"],["1796795867703.702","1794823301162.762","1794824112658.6914","1794824358796.8352","1795763154057.223","1795763607249.943"],["1796795867703.702","1796905200000.431","1795860773881.476","1795860999691.4443","1795861278012.0151","1795934683500.0596","1796660086094.825"]];
