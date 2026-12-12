"""Statistical computations for binary robot evaluation. No network dependencies."""
import math
from collections import Counter
import numpy as np
from scipy.stats import norm, chi2, fisher_exact, hypergeom, binomtest, binom
from scipy.special import expit
import statsmodels.api as sm
import warnings

class InputError(ValueError): pass

def need(ok,msg):
    if not ok: raise InputError(msg)

def integer(x,lo=0,hi=100000):
    need(isinstance(x,(int,float)) and not isinstance(x,bool) and math.isfinite(x) and x==int(x) and lo<=x<=hi,f'请输入 {lo}–{hi} 范围内的整数')
    return int(x)

def count(k,n):
    n=integer(n,1); return integer(k,0,n),n

def wilson(k,n,z):
    p=k/n; a=z*z; d=1+a/n; c=(p+a/(2*n))/d; r=z*math.sqrt(p*(1-p)/n+a/(4*n*n))/d
    return [max(0,c-r),min(1,c+r)]

def pct(x): return f'{100*x:.2f}%'
def pp(x): return f'{100*x:+.2f} pp'
def pv(x): return f'{x:.5g}'
def interval(v,fmt=pct): return ' ~ '.join(fmt(x) for x in v)
def result(metrics,charts,note,**raw): return dict(metrics=metrics,charts=charts,note=note,raw=raw)
def bars(title,labels,values,**extra): return dict(type='bars',title=title,labels=labels,values=list(map(float,values)),**extra)
def line(title,x,y,**extra): return dict(type='line',title=title,x=list(map(float,x)),y=list(map(float,y)),**extra)
def ci(title,labels,points,intervals,domain): return dict(type='ci',title=title,labels=labels,points=points,intervals=intervals,domain=domain)
def parse_rows(text,ncols):
    need(isinstance(text,str) and len(text)<100000,'输入过长')
    rows=[]
    for i,l in enumerate(text.strip().splitlines(),1):
        if not l.strip(): continue
        t=l.replace('，',',').replace('\t',',').split(','); need(len(t)==ncols,f'第 {i} 行必须有 {ncols} 列')
        rows.append([s.strip() for s in t])
    need(1<=len(rows)<=500,'请提供 1–500 行数据'); return rows

def rows_counts(text):
    try: return [count(float(k),float(n)) for k,n in parse_rows(text,2)]
    except ValueError as e: raise InputError(str(e)) from e

def fit(X,k,n):
    need(np.linalg.matrix_rank(X)==X.shape[1],'设计矩阵不满秩：参数无法识别')
    need(len(k)>=X.shape[1] and sum(k)>0 and sum(k)<sum(n),'数据没有可识别的有限逻辑回归解')
    with warnings.catch_warnings(record=True) as ws:
        warnings.simplefilter('always')
        mod=sm.GLM(np.column_stack((k,n-k)),X,family=sm.families.Binomial()).fit(maxiter=200,tol=1e-10)
    need(mod.converged and np.all(np.isfinite(mod.params)),'模型不收敛或存在完全分离')
    need(np.max(np.abs(mod.params))<50 and np.min(mod.fittedvalues)>1e-12 and np.max(mod.fittedvalues)<1-1e-12,'极端拟合：可能存在准完全分离')
    return mod

def trend(text,z,cluster):
    rows=parse_rows(text,4); groups=[]; budget=[]; k=[]; n=[]
    for g,b,a,t in rows:
        b=float(b); need(math.isfinite(b) and 0<b<=1e12,'预算必须是正数'); a,t=count(float(a),float(t)); need(bool(g),'区块 ID 不能为空');groups.append(g);budget.append(b);k.append(a);n.append(t)
    k,n=np.array(k),np.array(n); x=np.log2(budget); X=np.column_stack((np.ones(len(x)),x)); mod=fit(X,k,n); beta=float(mod.params[1]); naive=float(mod.bse[1]); se=naive; p=mod.fittedvalues
    if cluster:
        need(len(set(groups))>2,'独立区块数量必须大于参数数（2）')
        A=X.T@(X*(n*p*(1-p))[:,None]); U=X*(k-n*p)[:,None]; scores=np.array([U[np.array(groups)==g].sum(axis=0) for g in sorted(set(groups))]); inv=np.linalg.inv(A); cov=inv@(scores.T@scores)@inv; se=math.sqrt(max(0,float(cov[1,1])));need(se>0,'聚类方差为零，无法可靠进行推断')
    orr=math.exp(beta); limits=[math.exp(beta-z*se),math.exp(beta+z*se)]; xx=np.linspace(min(x),max(x),120); curve=expit(mod.params[0]+beta*xx)
    bu=sorted(set(budget)); observed=[float(k[np.array(budget)==b].sum()/n[np.array(budget)==b].sum()) for b in bu]
    charts=[line('示范数 → 成功概率（横轴 log₂）',xx,curve,scatter={'x':list(np.log2(bu)),'y':observed},domain=[0,1],xLabel='log₂ 示范数'),ci('每翻倍赔率比 · 独立 vs 聚类', ['独立基准']+(['CR0 聚类'] if cluster else []),[orr]*(2 if cluster else 1),[[math.exp(beta-z*naive),math.exp(beta+z*naive)]]+([limits] if cluster else []),[0,max(limits[1],math.exp(beta+z*naive),1)*1.1])]
    note='均值模型：logit(p)=α+β log₂(N)。赔率比不等于成功率倍数。' + (' 独立工作相关、CR0 sandwich、正态 Wald；区块之间须独立。少量区块的渐近区间可能不稳。' if cluster else ' 独立二项回合假设；若有区块相关请用 M5。')
    return result([['每翻倍赔率比',f'{orr:.4f}'],['Wald 置信区间',interval(limits,lambda a:f'{a:.4f}')],['斜率 β',f'{beta:.5f}'],['标准误',f'{se:.5f}'],['独立基准 SE',f'{naive:.5f}'],['区块数',str(len(set(groups))) ]],charts,note,beta=beta,odds_ratio=orr,se=se,naive_se=naive,ci=limits)

def exact_homogeneity(rows):
    k,n=zip(*rows); K=sum(k); N=sum(n); need(len(rows)>=2 and len(rows)<=12 and N<=5000,'精确枚举限 2–12 组、总样本不超过 5000')
    weights=[ [math.comb(t,j) for j in range(min(t,K)+1)] for t in n ]; obs=math.prod(weights[i][a] for i,a in enumerate(k)); denom=math.comb(N,K); tail=0; visits=0; tail_count=0; hist=Counter(); suffix=np.cumsum(n[::-1])[::-1]
    def rec(i,left,w):
        nonlocal tail,visits,tail_count
        if i==len(n)-1:
            if 0<=left<=n[i]:
                visits+=1
                need(visits<=300000,'可行表超过 300,000；请缩小问题或采用其他方法')
                w*=weights[i][left]; prob=w/denom; tail_flag=w<=obs
                if tail_flag: tail+=w;tail_count+=1
                if prob>0: hist[min(30,int(-math.log10(prob)))]+=prob
            return
        for a in range(max(0,left-int(suffix[i+1])),min(n[i],left)+1): rec(i+1,left-a,w*weights[i][a])
    rec(0,K,1)
    return tail/denom,visits,tail_count,obs/denom,hist

def analyze(m,d):
    level=float(d.get('confidence',95)); need(level in (90,95,99),'置信水平仅支持 90/95/99'); z=float(norm.ppf((1+level/100)/2))
    if m in (1,2,3):
        a,n=count(d['a'],d['n']); p=a/n; w=wilson(a,n,z)
        if m==1:
            x=np.linspace(.0001,.9999,350); score=(p-x)**2*n/(x*(1-x)); cap=z*z*3
            return result([['观测成功率',pct(p)],['Wilson 区间',interval(w)],['区间宽度',f'{100*(w[1]-w[0]):.2f} pp']],[ci('候选真实成功率的保留区间',['模型 A'],[p],[w],[0,1]),line('得分统计量与拒绝阈值',x,np.minimum(score,cap),threshold=z*z,domain=[0,cap],xLabel='候选 p（超出纵轴截断）')],'假设独立同分布 Bernoulli。Wilson 是得分检验反演；置信水平是重复抽样覆盖率，不是固定参数落入本区间的概率。',p=p,ci=w)
        b,t=count(d['b'],d['t']); q=b/t; v=wilson(b,t,z)
        if m==2:
            f=fisher_exact([[a,n-a],[b,t-b]]); lo=max(0,a+b-t);hi=min(n,a+b);need(hi-lo<=20000,'绘图支持最多 20,001 张可行表'); xs=np.arange(lo,hi+1); probs=hypergeom.pmf(xs,n+t,a+b,n); obs=float(hypergeom.pmf(a,n+t,a+b,n)); mask=probs<=obs*(1+1e-12)
            # aggregate for large supports while retaining exact tail mass
            if len(xs)>100:
                chunks=np.array_split(np.arange(len(xs)),100); labels=[f'{xs[c[0]]}–{xs[c[-1]]}' for c in chunks]; vals=[float(probs[c].sum()) for c in chunks]; tail=[float(probs[c][mask[c]].sum()) for c in chunks]
            else: labels=list(map(str,xs));vals=probs.tolist();tail=(probs*mask).tolist()
            return result([['双侧精确 p',pv(f.pvalue)],['A−B',pp(p-q)],['观察表概率',pv(obs)]],[bars('固定边际后的零分布（橙色为尾部概率）',labels,vals,tail=tail)],'独立两组、固定边际、概率排序双侧。p 值不是原假设成立概率；未拒绝不等于等效。',p=float(f.pvalue))
        delta=p-q; bounds=[max(-1,delta-math.hypot(p-w[0],v[1]-q)),min(1,delta+math.hypot(w[1]-p,q-v[0]))]
        return result([['成功率差 A−B',pp(delta)],['Newcombe 区间',interval(bounds,pp)],['A / B',f'{pct(p)} / {pct(q)}']],[ci('各组 Wilson 区间',['A','B'],[p,q],[w,v],[0,1]),ci('独立两组比例差',['A−B'],[delta],[bounds],[-1,1])],'独立两组；混合得分方法（Newcombe method 10，无连续性校正）。配对数据应改用 M9。',difference=delta,ci=bounds)
    if m in (4,5): return trend(d['rows'],z,m==5)
    if m==6:
        # Two-column input means one common-rate stratum. Three columns specify budget strata.
        text=d['rows']; first=next((l for l in text.splitlines() if l.strip()),''); cols=len(first.replace('，',',').replace('\t',',').split(','));need(cols in (2,3),'输入 成功,总数 或 预算,成功,总数')
        grouped={}
        for r in parse_rows(text,cols):
            name=r[0] if cols==3 else '共同预算';k,n=count(float(r[-2]),float(r[-1]));need(bool(name),'预算不能为空');grouped.setdefault(name,[]).append((k,n))
        labels=[];rates=[];expected=[];contributions=[];df=0
        for name,rs in grouped.items():
            need(len(rs)>=2,f'预算 {name} 至少需要两个区块');k,n=np.array(rs).T;p=float(k.sum()/n.sum());need(0<p<1,f'预算 {name} 共同率为 0 或 1，Pearson 分母为零');df+=len(rs)-1
            labels.extend([f'{name}·{i+1}' for i in range(len(rs))]);rates.extend(k/n);expected.extend([p]*len(rs));contributions.extend((k-n*p)**2/(n*p*(1-p)))
        stat=float(sum(contributions));pval=float(chi2.sf(stat,df));chart=bars('各区块成功率（同预算基准见结果）',labels,rates,domain=[0,1],**({'threshold':expected[0]} if len(grouped)==1 else {}));
        return result([['离散比 X²/df',f'{stat/df:.4f}'],['Pearson X²',f'{stat:.4f}'],['渐近 p',pv(pval)],['自由度',str(df)],['预算层数',str(len(grouped))]],[chart,bars('标准化平方残差贡献',labels,contributions)],'按预算各自拟合共同成功率，自由度 Σ(B_b−1)。独立区块且二项基准适用；小期望计数时卡方近似可能不准，可用 M7 逐预算精确检验。',statistic=stat,dispersion=stat/df,p=pval,df=df)
    if m==7:
        rows=rows_counts(d['rows']);need(len(rows)>=2,'至少两个区块或种子');k,n=np.array(rows).T;p=float(k.sum()/n.sum());rates=k/n
        chart=bars('各组成功率',[f'组 {i+1}' for i in range(len(k))],rates,threshold=p,domain=[0,1]);
        pval,visits,tail,ob,hist=exact_homogeneity(rows);return result([['概率排序精确 p',pv(pval)],['可行表',str(visits)],['尾部表',str(tail)],['观察表概率',pv(ob)]],[chart,bars('条件概率质量按 −log₁₀(表概率) 分箱',[str(i) for i in sorted(hist)],[hist[i] for i in sorted(hist)])],'同预算、独立组、固定各分母与总成功数。双侧按表概率排序，非按表数量；不同尾部定义可能不同。',p=pval,tables=visits,tail_tables=tail)
    if m==8:
        rows=parse_rows(d['rows'],4); b=[];s=[];k=[];n=[]
        for seed,budget,a,t in rows:
            need(seed and budget,'种子和预算不能为空');a,t=count(float(a),float(t));s.append(seed);b.append(budget);k.append(a);n.append(t)
        k,n=np.array(k),np.array(n);bs=sorted(set(b));ss=sorted(set(s));need(len(bs)>=2 and len(ss)>=2,'至少两个预算与两个种子');B=np.column_stack([np.array(b)==v for v in bs]).astype(float);S=np.column_stack([np.array(s)==v for v in ss[1:]]).astype(float);base=fit(B,k,n);full=fit(np.column_stack((B,S)),k,n);G=max(0,2*(full.llf-base.llf));df=len(ss)-1;pval=float(chi2.sf(G,df));pred=[float(np.mean(full.fittedvalues[np.array(s)==v])) for v in ss]
        metrics=[['似然比 G²',f'{G:.4f}'],['渐近 p',pv(pval)],['自由度',str(df)],['对数似然改善',f'{full.llf-base.llf:.4f}']]; extra={};note='预算为类别变量；比较嵌套二项模型（种子固定效应）。要求独立观测、有限 MLE、常规渐近条件；相关数据或小样本应谨慎。'
        target=str(d.get('target','')).strip()
        if target:
            need(target in ss,'目标种子 ID 不存在');target_mod=fit(np.column_stack((B,np.array(s)==target)),k,n);target_g=max(0,2*(target_mod.llf-base.llf));target_p=float(chi2.sf(target_g,1));metrics.extend([['指定种子 vs 其余 · p',pv(target_p)],['指定种子赔率比',f'{math.exp(target_mod.params[-1]):.4f}']]);extra={'target_seed':target,'target_p':target_p,'target_statistic':float(target_g)};note+=' 指定种子模型只有一个额外系数；应预先指定目标，事后选种子仅为探索。'
        return result(metrics,[bars('预算基线与加入种子后的对数似然（负值）',['预算模型','预算 + 种子'],[base.llf,full.llf]),bars('种子系数对应的赔率比（基准=1）',ss,[1]+list(np.exp(full.params[len(bs):])),threshold=1)],note,statistic=float(G),p=pval,df=df,**extra)
    if m==9:
        a,b,c,e=[integer(d[x]) for x in ('both','aonly','bonly','neither')];n=a+b+c+e;need(n>=2,'至少两对');delta=(b-c)/n;se=math.sqrt(max(0,(b+c-n*delta*delta)/(n*(n-1))));bounds=[max(-1,delta-z*se),min(1,delta+z*se)];pval=float(binomtest(b,b+c,.5).pvalue) if b+c else 1.;xs=np.arange(b+c+1);prob=binom.pmf(xs,b+c,.5);obs=binom.pmf(b,b+c,.5);tail=prob*(prob<=obs*(1+1e-12));need(b+c<=10000,'不一致对绘图限 10,000')
        return result([['McNemar 精确 p',pv(pval)],['配对差 A−B',pp(delta)],['配对 Wald 区间',interval(bounds,pp)],['不一致对',str(b+c)]],[bars('四格配对计数',['共同成功','仅 A 成功','仅 B 成功','共同失败'],[a,b,c,e]),ci('配对差值（Wald 教学近似）',['A−B'],[delta],[bounds],[-1,1])]+([bars('不一致对的公平抛币零分布',list(map(str,xs)),prob,tail=tail.tolist())] if b+c<=100 else []),'配对之间独立、配对内可相关。差值区间为配对 Wald 近似，小样本或全一致时不可靠；并非精确区间。',p=pval,difference=delta,ci=bounds)
    if m==10:
        def vec(s): return [integer(float(x.strip()),0,500) for x in s.replace('，',',').split(',')]
        blocks=vec(d['blocks']);cols=vec(d['columns']);P=len(cols);need(2<=P<=50 and 2<=len(blocks)<=100 and max(blocks)<=P and max(cols)<=len(blocks) and sum(cols)==sum(blocks),'块成功数/位置成功数不一致，或超出支持规模');
        # Gale–Ryser criterion: margins must admit a binary matrix.
        ordered=sorted(cols,reverse=True);need(all(sum(ordered[:i])<=sum(min(i,b) for b in blocks) for i in range(1,P+1)),'行列边际无法构成二元矩阵')
        R=integer(d.get('reps',20000),100,200000);seed=integer(d.get('seed',42),0,2**32-1);need(R*P*len(blocks)<=250000000,'模拟规模过大，请降低次数');rng=np.random.default_rng(seed);T=int(np.dot(cols,cols));hist=Counter();ex=0
        for start in range(0,R,1000):
            q=min(1000,R-start); counts=np.zeros((q,P),dtype=np.int32)
            for b in blocks:
                if b==P:counts+=1
                elif b: indices=np.argpartition(rng.random((q,P)),b-1,axis=1)[:,:b];counts[np.arange(q)[:,None],indices]+=1
            tt=(counts**2).sum(axis=1);ex+=int((tt>=T).sum());hist.update(map(int,tt))
        p=(ex+1)/(R+1);xs=sorted(hist);mass=[hist[i]/R for i in xs];return result([['Monte Carlo p',pv(p)],['观测 T = ΣC²',str(T)],['尾部次数',f'{ex} / {R}'],['MC 标准误',pv(math.sqrt(p*(1-p)/R))]],[bars('各位置观察成功数',[str(i+1) for i in range(P)],cols,threshold=sum(cols)/P),bars('固定块总数的置换零分布',list(map(str,xs)),mass,tail=[v if i>=T else 0 for i,v in zip(xs,mass)])],'所有区块包含相同位置，每块每位置一次二元试验。原假设下区块内可交换且区块独立。统计量预先指定 ΣC²；使用加一修正 Monte Carlo p，不是精确枚举。',p=p,observed=T,exceed=ex,reps=R,seed=seed)
    raise InputError('未知方法')
