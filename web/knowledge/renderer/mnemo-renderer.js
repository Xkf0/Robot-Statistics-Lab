/* Mnemosyne renderer subset: LaTeX/Markdown + mnemo-viz/chisquare/fisher widgets. */
function escapeHtml(str) {
  var div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ---- LaTeX 渲染（知识点/题目/方法的「LaTeX 模式」） ----
function _isLatexMode(rec) { return !!(rec && rec.renderMode === 'latex'); }

// 归一被过度转义的定界符：某些来源（JSON/聊天记录导出）会把 \( \) \[ \] 写成 \\( \\) \\[ \\]，
// 范数 \| 写成 \\|。这里归一成单反斜杠；矩阵换行 \\ 后面接的是 & / 字母 / 空白，不会被误伤
// （\\[ 后紧跟数字或长度如 \\[2pt] 时保留，避免破坏矩阵行距）。
function _normalizeLatexDelims(text) {
  var s = String(text == null ? '' : text)
    .replace(/\\\\\(/g, '\\(')
    .replace(/\\\\\)/g, '\\)')
    .replace(/\\\\\[(?![0-9.])/g, '\\[')
    .replace(/\\\\\]/g, '\\]')
    .replace(/\\\\\|/g, '\\|')
    // 过度转义的下划线：从 Markdown/聊天导出粘贴的公式常把下标 _ 转义成 \_，
    // 渲染出来是把「下划线当普通字符」而非下标（如 \sum\_{i=1} 看着像多了个下划线、上下标错位）。
    // 只在公式定界符内部把 \_ 还原成 _（文本里的下划线、\\text{} 内不动）。
    .replace(/(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^$\n]*?\$)/g, function(m) {
      return m.replace(/\\_/g, '_');
    });
  // ChatGPT 导出常把文本里的 - * 转义成 \- \*（表格里的 \-3、标题里的 \*），
  // 公式内这两者也不是合法命令，一律还原。\., \:, \, \; \! 在公式里是合法命令，
  // 只在公式定界符「外面」还原，避免破坏公式间距/重音。
  s = s.replace(/\\\*/g, '*').replace(/\\-/g, '-');
  var parts = s.split(/(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^$\n]*?\$)/g);
  for (var i = 0; i < parts.length; i++) {
    if (i % 2 === 1) continue; // 奇数位是公式段，保持原样
    parts[i] = parts[i].replace(/\\([.:+#&_%~^])/g, '$1');
  }
  return parts.join('');
}

// 解码常见的 HTML 实体（&#x20; / &#32; / &amp; / &lt; / &gt; / &quot; / &nbsp; 等）。
// 这些是从网页/聊天导出的内容被二次编码后残留的，原样显示会看到「&#x20;」这样的字面文本。
// 只解码后交给 escapeHtml 重新转义，绝不直接把 < > 当标签，故对 XSS 安全。
function _decodeHtmlEntities(s) {
  return String(s == null ? '' : s)
    .replace(/&#x([0-9a-fA-F]+);/g, function(_, h) { var n = parseInt(h, 16); return (n >= 0 && n <= 0x10FFFF) ? String.fromCodePoint(n) : _; })
    .replace(/&#(\d+);/g, function(_, d) { var n = parseInt(d, 10); return (n >= 0 && n <= 0x10FFFF) ? String.fromCodePoint(n) : _; })
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

// 判断一个字段是否有内容（数组看长度、其余看 trim 后非空）
function _latexHas(v) {
  return Array.isArray(v) ? v.length > 0 : (v != null && String(v).trim() !== '');
}

// 把「裸写公式的独立行」包成 $...$：无中文/全角标点、无 $ 定界符、不含 |（表格）、
// 不是 Markdown 块（标题/列表/引用/<）、不在代码围栏内、且含 \ ^ _ { } 的行。
// 由 _latexHtml（行内字段，如知识点内容 title、题目 question）与 _renderLatexDoc（长字段整段）共用，
// 确保「一段中文里单独成行的裸公式」（如 D_KL(p_θ∥p_θ+h)=...）无论走哪条渲染路径都能渲染，而非显示源码。
function _wrapBareFormulaLines(raw) {
  var CJK = /[\u3400-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;
  var BLOCK = /^(#{1,6}\s|>\s?|[-*+]\s|\d+[.)]\s|<)/;
  var inFence = false, inDisplay = false;
  return String(raw).split('\n').map(function(line) {
    if (/^\s*```/.test(line)) { inFence = !inFence; return line; }
    if (inFence) return line;
    // 多行 $$...$$ / \[...\] 块：块内行一律不动，避免把块内公式行重复包 $（否则会让 $$ 块错位出错）。
    // 仅统计 $$ 与奇数个反斜杠引导的 \[ / \]，避免把换行间距命令 \\[3pt] 误判为块定界符。
    var dcount = (line.match(/\$\$/g) || []).length;
    var dre = /(\\+)([\[\]])/g, dm;
    while ((dm = dre.exec(line)) !== null) { if (dm[1].length % 2 === 1) dcount++; }
    if (inDisplay) { if (dcount % 2 === 1) inDisplay = false; return line; }
    if (dcount % 2 === 1) { inDisplay = true; return line; }
    var t = line.trim();
    if (!t) return line;
    if (BLOCK.test(t)) return line;
    if (t.indexOf('|') !== -1) return line;
    var hasDelim = /\$|\\\(|\\\[/.test(t);
    if (hasDelim) {
      // 行里已有定界符：仅当「定界符之外还有裸写数学」时，把整行（清掉 $/\(\) 定界符）并成一个公式。
      var outside = t
        .replace(/\$\$[\s\S]*?\$\$/g, '')
        .replace(/\$[^$\n]*?\$/g, '')
        .replace(/\\\[[\s\S]*?\\\]/g, '')
        .replace(/\\\([\s\S]*?\\\)/g, '');
      if (outside.trim() === '') return line;            // 整行都是已定界公式，保持原样
      // 定界符外只剩 Markdown 强调标记（如 **$V(o_{t+2}) =$**）：交给正常
      // 「Markdown + 公式」渲染，绝不能把整行并成一个公式（否则 ** 会显示成字面量）。
      if (/^[\s*_~`]+$/.test(outside)) return line;
      var noDollar = t.replace(/\$|\\\(|\\\)|\\\[|\\\]/g, '');
      if (CJK.test(noDollar)) return line;               // 定界符外还有中文 → 交给正常 $ 渲染，不强行并
      if (!/[\\^_{}]/.test(noDollar)) return line;
      return '$' + noDollar + '$';
    }
    if (CJK.test(t)) return line;
    if (!/[\\^_{}]/.test(t)) return line;
    return '$' + t + '$';
  }).join('\n');
}

// 行内渲染（索引标题 / 标题 / 题目 / 方法名等短字段）：Markdown 行内语法 + KaTeX 公式。
// 做法同 _renderLatexDoc：先把公式抽成占位符 → 转义纯文本 → 行内 Markdown → 还原 KaTeX，杜绝 XSS。
// 未写定界符但「整段是纯公式」时（无中文、含 \ ^ _ { }）整体当行内公式，省得手动包 $；
// 含中文等普通文字时绝不整体当公式（否则「计算 x^2 的值」会被整句渲染成公式而乱码）。
function _forceLimits(tex) {
  // 所有带上下限的数学算子统一加 \limits：行内否则下标/上限会在右侧（display 模式无副作用）
  return String(tex || '').replace(/\\(lim|liminf|limsup|sum|prod|coprod|bigcup|bigcap|bigvee|bigwedge|max|min|sup|inf|det|gcd|Pr)(?!\\limits)\s*_/g, '\\$1\\limits_');
}
function _latexHtml(text, ctx) {
  var raw = _decodeHtmlEntities(_normalizeLatexDelims(String(text == null ? '' : text)));
  if (typeof katex === 'undefined') return escapeHtml(raw);
  raw = _wrapBareFormulaLines(raw);
  var stash = [];
  function stashAdd(tex, disp) {
    var i = stash.length;
    stash.push({ tex: tex, disp: disp });
    return '\u0001m' + i + 'z\u0001';
  }
  var s = raw;
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, function(_, t) { return stashAdd(t, true); });
  s = s.replace(/\\\[([\s\S]+?)\\\]/g, function(_, t) { return stashAdd(t, true); });
  s = s.replace(/\\\(([\s\S]+?)\\\)/g, function(_, t) { return stashAdd(t, false); });
  s = s.replace(/\$([^$\n]+?)\$/g, function(_, t) { return stashAdd(t, false); });
  // 便捷写法：整段没有公式定界符，且不含中文/全角标点（纯表达式），整段当行内公式
  if (!stash.length) {
    var hasCJK = /[\u3400-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/.test(raw);
    if (!hasCJK && /[\\^_{}]/.test(raw)) s = stashAdd(raw, false);
  }
  var html = _mdInlineHtml(escapeHtml(s), ctx);
  html = html.replace(/\u0001m(\d+)z\u0001/g, function(_, n) {
    var item = stash[+n];
    if (!item) return '';
    try { return katex.renderToString(_forceLimits(item.tex), { displayMode: item.disp, throwOnError: false, output: 'html' }); }
    catch (e) { return escapeHtml(item.tex); }
  });
  return html;
}

// 文本展示（短字段）：该条为 latex 显示时用 _latexHtml 并包 .latex-content，否则沿用原 escapeHtml
function _renderRecText(rec, text) {
  return (_partViewMode(rec, 'title') === 'latex')
    ? '<span class="latex-content">' + _latexHtml(text, { rec: rec, type: _recordKind(rec) }) + '</span>'
    : escapeHtml(text);
}

// 行内 Markdown（作用于「已转义」的纯文本；公式此时已被替换成占位符，不会被误处理）
// 只处理行内语法：`代码`、**加粗**、*斜体*、~~删除线~~、[文字](http链接)。块级（标题/表格/列表）走 _mdToHtml。
function _mdInlineHtml(s, ctx) {
  s = s.replace(/`([^`]+)`/g, function(_, c) { return '<code>' + c + '</code>'; });
  // 行内图片：![alt](本地文件名 / data:image / http(s) 地址)。
  // 有记录上下文时套用与普通图片相同的 .img-frame（右上/右下改宽、左上旋转、按记录持久化）。
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)(?:\{w=(\d{2,3})\})?/g, function(_, alt, src, requestedWidth) {
    var isData = /^data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(src);
    var isHttp = /^https?:\/\//i.test(src);
    var isFile = /^[A-Za-z0-9._-]+\.(?:png|jpe?g|gif|webp)$/i.test(src);
    if (!isData && !isHttp && !isFile) return _;
    var fixedWidth = requestedWidth ? Math.max(40, Math.min(800, Number(requestedWidth))) : 0;
    if (fixedWidth) {
      var safeSrc = (isFile ? ((window.MNEMO_IMG_BASE || '../images/') + src) : src).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      return '<img class="latex-inline-img" src="' + safeSrc + '" alt="' + _attrEsc(alt) + '" style="width:' + fixedWidth + 'px;max-width:100%;height:auto" loading="eager">';
    }
    if (ctx && ctx.rec) {
      var srcObj = isFile ? { file: src } : src;
      return _imgFrameHtml(ctx.rec, ctx.type || _recordKind(ctx.rec), srcObj, 'latex-inline-img', alt);
    }
    var url = isFile ? ((window.MNEMO_IMG_BASE || '../images/') + src) : src;
    var safeAlt = String(alt)
      .replace(/&/g, '&amp;').replace(/"/g, '&quot;')
      .replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return '<img class="latex-inline-img" src="' + url + '" alt="' + safeAlt + '" loading="lazy" decoding="async">';
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function(_, txt, url) {
    if (/^knowledge:[0-9]+(?:\.[0-9]+)?$/.test(url)) { var rid=url.slice(10); return '<a class="knowledge-ref" href="#knowledge-'+rid+'" data-knowledge-record="'+rid+'">'+txt+'</a>'; }
    if (!/^https?:\/\//i.test(url)) return '[' + txt + '](' + url + ')';
    return '<a href="' + url + '" target="_blank" rel="noopener">' + txt + '</a>';
  });
  return s;
}

// —— 交互式卡方（Pearson 拟合优度）小部件 ——
// 在 LaTeX 长字段里用围栏代码块嵌入：
//   ```chisquare
//   {"labels":["A","B","C","D"],"observed":[18,22,27,33],"expected":[25,25,25,25]}
//   ```
// 渲染成可手动拖动柱顶的柱状图，实时显示各柱偏差（贡献）、Pearson 卡方统计量、自由度与 p 值。
// 安全：配置按 JSON 解析，标签经 escapeHtml，数字强制 Number 并夹紧；不注入任意 HTML/JS。
var _chiReg = {}, _chiSeq = 0, _chiDrag = null;
var _CHI_VB = { w: 380, h: 300, top: 34, base: 214, left: 34, right: 368 };

function _gammaln(z) {
  var c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  var x = z, y = z, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp);
  var ser = 1.000000000190015;
  for (var j = 0; j < 6; j++) { y += 1; ser += c[j] / y; }
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}
// 下侧正则化不完全伽马 P(a,x)（级数）
function _chiLowerP(a, x) {
  if (x <= 0) return 0;
  var ap = a, sum = 1 / a, del = sum;
  for (var n = 0; n < 300; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-12) break; }
  return sum * Math.exp(-x + a * Math.log(x) - _gammaln(a));
}
// 上侧正则化不完全伽马 Q(a,x)（连分式）
function _chiUpperQ(a, x) {
  if (x <= 0) return 1;
  var FPMIN = 1e-300, b = x + 1 - a, c = 1 / FPMIN, dd = 1 / b, h = dd;
  for (var i = 1; i < 300; i++) {
    var an = -i * (i - a); b += 2; dd = an * dd + b; if (Math.abs(dd) < FPMIN) dd = FPMIN;
    c = b + an / c; if (Math.abs(c) < FPMIN) c = FPMIN; dd = 1 / dd; var del = dd * c; h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  return Math.exp(-x + a * Math.log(x) - _gammaln(a)) * h;
}
// 卡方右尾 p 值：P(X^2_df >= x)
function _chi2SF(x, df) {
  if (!(df > 0)) return NaN;
  if (x <= 0) return 1;
  var a = df / 2, xx = x / 2;
  return (xx < a + 1) ? (1 - _chiLowerP(a, xx)) : _chiUpperQ(a, xx);
}
// Interactive chi-square density and right-tail probability.
function _chiDistributionHtml(body) {
  var c;
  try { c = JSON.parse(body); } catch (_) { return ''; }
  var df = Math.max(1, Math.min(20, Number(c.degrees_of_freedom) || 3));
  var observed = Math.max(0, Math.min(40, Number(c.observed_value) || 9.048));
  var id = 'chi-dist-' + Math.random().toString(36).slice(2);
  setTimeout(function () { var el = document.getElementById(id); if (el) _chiDistributionDraw(el); }, 0);
  return '<div id="' + id + '" class="chi-distribution" data-df="' + df + '" data-observed="' + observed + '" style="max-width:780px;margin:18px auto;padding:16px;border:1px solid #ddd;border-radius:18px">'
    + '<div class="chi-dist-chart"></div><div class="chi-dist-prob"></div>'
    + '<label class="chi-dist-control">df <strong class="chi-dist-df"></strong><input aria-label="df" type="range" min="1" max="20" step="1" value="' + df + '" oninput="_chiDistributionSet(this)"></label>'
    + '<label class="chi-dist-control">χ² <strong class="chi-dist-x"></strong><input aria-label="χ²" type="range" min="0" max="40" step="0.001" value="' + observed + '" oninput="_chiDistributionSet(this)"></label></div>';
}
function _chiDistributionSet(input) {
  var el = input.closest('.chi-distribution'), sliders = el.querySelectorAll('input[type=range]');
  el.dataset.df = sliders[0].value; el.dataset.observed = sliders[1].value;
  _chiDistributionDraw(el);
}
function _chiDistributionDraw(el) {
  var df = Number(el.dataset.df), x0 = Number(el.dataset.observed), W = 720, H = 360, L = 55, R = 15, T = 32, B = 58;
  var colors = {1:'#1689e8',2:'#44b78a',3:'#46ae71',5:'#a777da',10:'#dda917',20:'#888e96'};
  function pdf(x,k) { return x <= 0 ? 0 : Math.exp((k/2-1)*Math.log(x)-x/2-(k/2)*Math.log(2)-_gammaln(k/2)); }
  var ymax = .5, innerW = W-L-R, innerH = H-T-B;
  function px(x){return L+x/40*innerW} function py(y){return T+innerH-Math.min(y,.5)/ymax*innerH}
  var svg = '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="卡方分布概率密度与右尾面积" style="width:100%;height:auto;background:transparent">';
  for(var tick=0;tick<=40;tick+=5)svg+='<path d="M'+px(tick)+' '+T+'V'+(H-B)+'" stroke="#e7e9ec"/><text x="'+px(tick)+'" y="'+(H-B+22)+'" text-anchor="middle" font-size="15" fill="#596371">'+tick+'</text>';
  for(var yt of [.1,.2,.3,.4])svg+='<path d="M'+L+' '+py(yt)+'H'+(W-R)+'" stroke="#e7e9ec"/><text x="'+(L-9)+'" y="'+(py(yt)+5)+'" text-anchor="end" font-size="14" fill="#8a929b">'+yt.toFixed(1)+'</text>';
  for(var k of [1,2,3,5,10,20]) {var d='';for(var i=0;i<=400;i++){var x=Math.max(.03,i/10),y=pdf(x,k);d+=(i?'L':'M')+px(x).toFixed(1)+' '+py(y).toFixed(1)}svg+='<path d="'+d+'" fill="none" stroke="'+colors[k]+'" stroke-width="'+(k===df?3:1.8)+'" opacity="'+(k===df?1:.88)+'"/>';}
  if(!colors[df]){var d2='';for(var j=0;j<=400;j++){var xx=Math.max(.03,j/10);d2+=(j?'L':'M')+px(xx).toFixed(1)+' '+py(pdf(xx,df)).toFixed(1)}svg+='<path d="'+d2+'" fill="none" stroke="#1689e8" stroke-width="3"/>';}
  var shade='M'+px(x0)+' '+(H-B);for(var n=Math.ceil(x0*10);n<=400;n++){var sx=n/10;shade+='L'+px(sx).toFixed(1)+' '+py(pdf(Math.max(.03,sx),df)).toFixed(1)}shade+='L'+px(40)+' '+(H-B)+'Z';
  svg+='<path d="'+shade+'" fill="#1689e8" fill-opacity=".12"/><path d="M'+px(x0)+' '+(H-B)+'V'+py(pdf(Math.max(.03,x0),df))+'" stroke="#1689e8" stroke-width="2"/>';
  var markerY=py(pdf(Math.max(.03,x0),df)),chipX=Math.min(W-103,px(x0)+8),chipY=Math.max(T+4,Math.min(H-B-34,markerY-32));
  svg+='<circle cx="'+px(x0)+'" cy="'+markerY+'" r="5" fill="#1689e8" stroke="white" stroke-width="2"/>'+
    '<rect x="'+chipX+'" y="'+chipY+'" width="88" height="26" rx="13" fill="#1689e8"/>'+
    '<text x="'+(chipX+44)+'" y="'+(chipY+18)+'" text-anchor="middle" fill="white" font-size="14" font-weight="bold">χ² = '+x0.toFixed(3)+'</text>';
  svg+='<path d="M'+L+' '+T+'V'+(H-B)+'H'+(W-R)+'" fill="none" stroke="#777e86" stroke-width="2"/>';
  svg+='<text x="'+L+'" y="20" font-size="16" font-weight="bold">Density</text><text x="'+(W/2)+'" y="'+(H-8)+'" text-anchor="middle" font-size="18" font-weight="bold">χ²</text></svg>';
  el.querySelector('.chi-dist-chart').innerHTML='<div class="chi-dist-legend">'+[1,2,3,5,10,20].map(function(k){return '<span class="'+(k===df?'selected':'')+'"><i style="background:'+colors[k]+'"></i>df '+k+'</span>'}).join('')+'<span><i style="background:#88bdff"></i>Selected</span></div>'+svg;
  el.querySelector('.chi-dist-df').textContent=df;el.querySelector('.chi-dist-x').textContent=x0.toFixed(3);
  var prob=el.querySelector('.chi-dist-prob'),tex='P\\!\\left(\\chi^2_{'+df+'}\\ge '+x0.toFixed(3)+'\\right)\\approx '+_chi2SF(x0,df).toFixed(4);
  if (typeof katex !== 'undefined') katex.render(tex,prob,{throwOnError:false});
  else prob.innerHTML='P(χ<sup>2</sup><sub>'+df+'</sub> ≥ '+x0.toFixed(3)+') ≈ '+_chi2SF(x0,df).toFixed(4);
}
// Fixed-margin 2×2 table and exact block permutation, embedded as declarative JSON.
function _mnemoStatHtml(body) {
  var c; try { c = JSON.parse(body); } catch (_) { return ''; }
  if (!c || !['table','permutation'].includes(c.type)) return '';
  var id = 'mnemo-stat-' + Math.random().toString(36).slice(2);
  var value = c.type === 'table' ? 42 : 42;
  setTimeout(function () { var el = document.getElementById(id); if (el) _mnemoStatDraw(el); }, 0);
  return '<div id="'+id+'" class="mnemo-stat" data-type="'+c.type+'" style="max-width:780px;margin:18px auto;padding:16px;border:1px solid #ddd;border-radius:18px">'
    + '<div class="mnemo-stat-content"></div><label style="display:block;margin-top:12px">'
    + (c.type === 'table' ? 'A 的成功次数' : '观察到的 A 总成功次数')
    + ' <strong class="mnemo-stat-value"></strong><input aria-label="'+(c.type === 'table' ? 'A 的成功次数' : '观察到的 A 总成功次数')+'" type="range" min="'+(c.type === 'table' ? 12 : 36)+'" max="'+(c.type === 'table' ? 60 : 48)+'" step="1" value="'+value+'" style="width:100%" oninput="_mnemoStatDraw(this.closest(\'.mnemo-stat\'))"></label>'
    + (c.type === 'table' ? '<div class="mnemo-stat-ticks"><span>12</span><span>36</span><span>60</span></div><div class="mnemo-stat-results"><div><span>当前卡方统计量</span><strong class="mnemo-stat-chi"></strong></div><div><span>自由度</span><strong>1</strong></div></div>' : '')
    + (c.type === 'permutation' ? '<div class="mnemo-stat-ticks"><span>36</span><span>42</span><span>48</span></div><div class="mnemo-perm-results"><div><span>实验一 · 双侧 p 值</span><strong class="mnemo-perm-p1" style="color:#0d9488"></strong></div><div><span>实验二 · 双侧 p 值</span><strong class="mnemo-perm-p2" style="color:#dc7600"></strong></div></div><p class="mnemo-perm-note">深色柱子的概率之和就是 p 值。两个分布的期望相同，但宽度不同。</p>' : '')
    + '<button type="button" onclick="var r=this.parentNode.querySelector(\'input\');r.value=42;_mnemoStatDraw(this.parentNode)">恢复原始数据</button></div>';
}
function _mnemoStatDist(ms) {
  var dist = [1];
  ms.forEach(function (m) {
    var next = Array(dist.length + 20).fill(0), den = _mnemoComb(40,20);
    for (var k = 0; k <= 20; k++) {
      var prob = _mnemoComb(m,k)*_mnemoComb(40-m,20-k)/den;
      for (var j = 0; j < dist.length; j++) next[j+k] += dist[j]*prob;
    }
    dist = next;
  });
  return dist;
}
function _mnemoComb(n,k) {
  if (k < 0 || k > n) return 0;
  k=Math.min(k,n-k); var v=1; for(var i=1;i<=k;i++)v=v*(n-k+i)/i; return v;
}
function _mnemoStatDraw(el) {
  var k=Number(el.querySelector('input').value), type=el.dataset.type;
  el.querySelector('.mnemo-stat-value').textContent=k;
  if(type==='table') {
    var chi=5*Math.pow(k-36,2)/36;
    el.querySelector('.mnemo-stat-content').innerHTML='<div class="mnemo-stat-hint">拖动 A 的成功次数，观察其余三个单元格如何被迫变化。</div>'+
      '<div class="mnemo-stat-grid"><span>算法</span><span>成功</span><span>失败</span><span>合计</span>'+
      '<span>A</span><span class="mnemo-stat-active">'+k+'<small>自由变量</small></span><span class="mnemo-stat-number">'+(60-k)+'</span><span>60</span>'+
      '<span>B</span><span class="mnemo-stat-number">'+(72-k)+'</span><span class="mnemo-stat-number">'+(k-12)+'</span><span>60</span>'+
      '<span>合计</span><span>72</span><span>48</span><span>120</span></div>';
    el.querySelector('.mnemo-stat-chi').textContent=chi.toFixed(4);
  } else {
    var a=_mnemoStatDist([34,24,14]),b=_mnemoStatDist([30,28,14]),
      delta=Math.abs(k-36),low=36-delta,high=36+delta,
      tail=function(d){return d.reduce(function(s,p,i){return s+(Math.abs(i-36)>=delta ? p : 0)},0)},
      pa=tail(a),pb=tail(b),W=720,H=390,L=66,R=18,T=36,B=84,plotW=W-L-R,plotH=H-T-B,
      px=function(x){return L+(x-24)/24*plotW},py=function(p){return H-B-p/.17*plotH},
      svg='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="双侧置换分布，极端区间为 '+low+' 以下及 '+high+' 以上">';
    svg+='<rect x="'+L+'" y="'+T+'" width="'+Math.max(0,px(low)-L)+'" height="'+plotH+'" fill="#fff7ef"/>'+
      '<rect x="'+px(high)+'" y="'+T+'" width="'+Math.max(0,W-R-px(high))+'" height="'+plotH+'" fill="#fff7ef"/>';
    for(var y of [0,.05,.10,.15]){
      var yy=py(y);svg+='<path d="M'+L+' '+yy+'H'+(W-R)+'" stroke="#dce1e4" stroke-width="1.5"/>'+
        '<text x="'+(L-13)+'" y="'+(yy+5)+'" text-anchor="end" font-size="15" fill="#374151">'+y.toFixed(2)+'</text>';
    }
    for(var x=24;x<=48;x++){
      var center=px(x),h1=Math.max(0,py(0)-py(a[x])),h2=Math.max(0,py(0)-py(b[x])),extreme=x<=low||x>=high;
      svg+='<rect x="'+(center-10)+'" y="'+(py(0)-h1)+'" width="10" height="'+h1+'" fill="'+(extreme?'#0d9488':'#a9dfd9')+'"/>'+
        '<rect x="'+center+'" y="'+(py(0)-h2)+'" width="10" height="'+h2+'" fill="'+(extreme?'#e47700':'#f5d2a8')+'"/>';
      if(x%6===0)svg+='<text x="'+center+'" y="'+(H-B+31)+'" text-anchor="middle" font-size="19" fill="#20252b">'+x+'</text>';
    }
    for(var edge of [low,high])svg+='<path d="M'+px(edge)+' '+(T+5)+'V'+(H-B)+'" stroke="#5b6470" stroke-width="2" stroke-dasharray="8 7"/>';
    svg+='<path d="M'+L+' '+T+'V'+(H-B)+'H'+(W-R)+'" fill="none" stroke="#778087" stroke-width="2"/>'+
      '<text x="'+L+'" y="22" font-size="18" fill="#20252b">概率</text>'+
      '<text x="'+(W/2)+'" y="'+(H-9)+'" text-anchor="middle" font-size="20" fill="#20252b">A 的总成功次数 Kₐ</text></svg>';
    el.querySelector('.mnemo-stat-content').innerHTML='<div class="mnemo-perm-title">两个实验的精确置换分布</div>'+
      '<div class="mnemo-perm-legend"><span><i style="background:#0d9488"></i>实验一</span><span><i style="background:#e47700"></i>实验二</span></div>'+svg;
    el.querySelector('.mnemo-perm-p1').textContent=pa.toFixed(6);
    el.querySelector('.mnemo-perm-p2').textContent=pb.toFixed(6);
  }
}
// —— 声明式统计演示卡（```mnemo-viz）——
// 一个组件覆盖 9 种互动图形：Wilson 区间、McNemar 配对、逻辑回归、GEE 曲线、
// Pearson 多组差异、精确同质性、似然比假设、区块置换、置换规则。配置只走 JSON，
// 标签一律 escapeHtml，数值强制 Number 并夹紧；不执行任意 HTML/JS。
var _mvReg = {}, _mvSeq = 0;

function _mvEsc(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function _mvPct(x, d) { return (Number(x) * 100).toFixed(d == null ? 1 : d) + '%'; }
function _mvNum(x, d) { return Number(x).toFixed(d == null ? 3 : d); }
function _mvSvg(w, h, inner, label) {
  return '<svg class="mv-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + _mvEsc(label) + '">' + inner + '</svg>';
}
function _mvTxt(x, y, s, anchor, size, color, weight) {
  return '<text x="' + x + '" y="' + y + '" text-anchor="' + (anchor || 'start') + '" font-size="' + (size || 13) + '" fill="' + (color || '#4b5563') + '"' + (weight ? ' font-weight="' + weight + '"' : '') + '>' + _mvEsc(s) + '</text>';
}
function _mvLine(x1, y1, x2, y2, color, w, dash) {
  return '<path d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '" stroke="' + (color || '#dfe3e7') + '" stroke-width="' + (w || 1) + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>';
}
function _mvGrid(x, y, w, h, rows, cols) {
  var s = '';
  if (rows > 0) for (var i = 0; i <= rows; i++) s += _mvLine(x, y + h * i / rows, x + w, y + h * i / rows, '#e8ebee', 1);
  if (cols > 0) for (var j = 0; j <= cols; j++) s += _mvLine(x + w * j / cols, y, x + w * j / cols, y + h, '#e8ebee', 1);
  return s;
}
function _mvRng(seed) {
  var x = Math.sin(Number(seed) * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}
function _mvWilson(c, id) {
  var n = [10, 100, 1000].indexOf(Number(c.n)) >= 0 ? Number(c.n) : 100;
  var p = Number(c.p); if (!isFinite(p)) p = .6; p = Math.max(0, Math.min(1, p));
  var W = 720, H = 338, L = 92, R = 26, T = 20, B = 50, plotW = W - L - R;
  var s = _mvGrid(L, T, plotW, H - T - B, 4, 5);
  for (var g = 0; g <= 5; g++) s += _mvTxt(L + plotW * g / 5, H - 16, (g * 20) + '%', 'middle', 13, '#6b7280');
  var z = 1.959964, rows = [], selRow = null;
  [10, 100, 1000].forEach(function (nn, i) {
    var k = Math.round(p * nn), den = 1 + z * z / nn;
    var center = (k / nn + z * z / (2 * nn)) / den;
    var half = z * Math.sqrt((k / nn) * (1 - k / nn) / nn + z * z / (4 * nn * nn)) / den;
    var lo = Math.max(0, center - half), hi = Math.min(1, center + half);
    var y = T + 46 + i * 78, cx = L + center * plotW;
    var fill = nn === n ? '#8fd3ca' : '#c9e8e3', point = nn === n ? '#d97706' : '#4b5563';
    s += _mvTxt(L - 14, y + 5, nn + '次', 'end', 15, '#20252b');
    s += '<rect x="' + (L + lo * plotW) + '" y="' + (y - 11) + '" width="' + Math.max(8, (hi - lo) * plotW) + '" height="22" rx="11" fill="' + fill + '"/>';
    s += '<circle cx="' + cx + '" cy="' + y + '" r="6" fill="' + point + '"/>';
    var labelX = Math.max(L + 52, Math.min(W - R - 52, cx));
    s += _mvTxt(labelX, y - 18, _mvPct(lo, 1) + ' – ' + _mvPct(hi, 1), 'middle', 12, nn === n ? '#0d9488' : '#6b7280', nn === n ? '700' : '');
    var row = { n: nn, k: k, lo: lo, hi: hi };
    rows.push(row); if (nn === n) selRow = row;
  });
  s += _mvLine(L, H - B, W - R, H - B, '#9aa6b2', 2);
  var r = selRow || rows[1];
  var controls = [10, 100, 1000].map(function (nn) {
    return '<button type="button" class="mv-tab" aria-pressed="' + (nn === n) + '" onclick="_mnemoVizSet(\'' + id + '\',\'n\',' + nn + ')">' + nn + '次</button>';
  }).join('');
  controls += '<label class="mv-range" style="flex:1 1 240px"><span><span>实验成功率</span><b>' + _mvPct(p, 0) + '</b></span>'
    + '<input aria-label="实验成功率" type="range" min="1" max="99" step="1" value="' + Math.round(p * 100) + '" oninput="_mnemoVizSet(\'' + id + '\',\'p\',this.value)"></label>';
  var kpis = '<div><span>实验成功率</span><strong>' + _mvPct(p, 0) + '</strong></div>'
    + '<div><span>成功次数</span><strong>' + r.k + ' / ' + r.n + '</strong></div>'
    + '<div><span>Wilson 95% 置信区间</span><strong class="mv-teal">' + _mvPct(r.lo, 1) + ' – ' + _mvPct(r.hi, 1) + '</strong></div>';
  var note = '拖动成功率滑块或切换测试次数，观察样本越多、置信区间越窄。';
  return { stage: _mvSvg(W, H, s, 'Wilson 得分区间随测试次数变化'), controls: controls, kpis: kpis, note: note };
}

function _mvMcnemar(c, id) {
  var tab = Number(c.tab) === 1 ? 1 : 0;
  var sets = [
    { both: 60, aOnly: 0, bOnly: 10, none: 30, p: 0.00195, msg: 'B 在 A 失败的任务中额外成功10次，并且没有任何退步。' },
    { both: 30, aOnly: 30, bOnly: 40, none: 0, p: 0.282, ptext: '约 0.282', msg: 'B 虽然额外成功40次，却也退步了30次，最终才净增加10次成功。' }
  ];
  var d = sets[tab], W = 720, H = 330, cols = 10, rows = 10, cw = 46, ch = 27;
  var x0 = (W - cols * cw) / 2, y0 = 14, s = '';
  function isA(i) { return i < d.both + d.aOnly; }
  function isB(i) { return i < d.both || (i >= d.both + d.aOnly && i < d.both + d.aOnly + d.bOnly); }
  function diff(i) { return (i >= d.both && i < d.both + d.aOnly) || (i >= d.both + d.aOnly && i < d.both + d.aOnly + d.bOnly); }
  for (var i = 0; i < 100; i++) {
    var col = i % cols, row = Math.floor(i / cols), x = x0 + col * cw, y = y0 + row * ch;
    var a = isA(i), b = isB(i);
    s += '<rect x="' + (x + 14) + '" y="' + (y + 2) + '" width="17" height="10" rx="3" fill="' + (a ? '#0d9488' : '#dde1e4') + '"/>';
    s += '<rect x="' + (x + 14) + '" y="' + (y + 15) + '" width="17" height="10" rx="3" fill="' + (b ? '#0d9488' : '#dde1e4') + '"/>';
    if (diff(i)) s += '<rect x="' + (x + 10) + '" y="' + (y - 1) + '" width="26" height="34" rx="6" fill="none" stroke="#e47700" stroke-width="1.6"/>';
  }
  s += _mvTxt(W / 2, H - 8, '每个小方块代表同一个任务：上 A、下 B；绿色成功，橙色边框表示两者结果不同', 'middle', 12, '#6b7280');
  var controls = '<button type="button" class="mv-tab" aria-pressed="' + (tab === 0) + '" onclick="_mnemoVizSet(\'' + id + '\',\'tab\',0)">实验一</button>'
    + '<button type="button" class="mv-tab" aria-pressed="' + (tab === 1) + '" onclick="_mnemoVizSet(\'' + id + '\',\'tab\',1)">实验二</button>';
  var kpis = '<div><span>模型 A 成功率</span><strong>60%</strong></div>'
    + '<div><span>模型 B 成功率</span><strong>70%</strong></div>'
    + '<div><span>两个模型都成功 / 只有 A 成功</span><strong>' + d.both + ' / ' + d.aOnly + '</strong></div>'
    + '<div><span>只有 B 成功 / 都失败</span><strong>' + d.bOnly + ' / ' + d.none + '</strong></div>'
    + '<div style="grid-column:1/-1"><span>McNemar 双侧精确检验 p 值</span><strong class="mv-teal">' + (d.p < 0.01 ? d.p.toFixed(5) : d.p.toFixed(3)) + '</strong></div>';
  return { stage: _mvSvg(W, H, s, 'McNemar 配对任务方块图'), controls: controls, kpis: kpis, note: '<p class="mv-msg">' + d.msg + '</p>' };
}

function _mvLogistic(c, id) {
  var x = Number(c.x); if (!isFinite(x)) x = 800; x = Math.max(25, Math.min(2000, x));
  var b1 = Math.log(2.55), b0 = Math.log(.934 / .066) - b1 * Math.log(800) / Math.LN2;
  function pAt(v) { return 1 / (1 + Math.exp(-(b0 + b1 * Math.log(v) / Math.LN2))); }
  var W = 720, H = 360, L = 70, R = 26, T = 22, B = 54, plotW = W - L - R, plotH = H - T - B;
  var lo = Math.log(25) / Math.LN2, hi = Math.log(2000) / Math.LN2;
  function px(v) { return L + (Math.log(v) / Math.LN2 - lo) / (hi - lo) * plotW; }
  function py(v) { return T + plotH - v * plotH; }
  var s = _mvGrid(L, T, plotW, plotH, 4, 0);
  for (var g = 0; g <= 4; g++) s += _mvTxt(L - 8, T + plotH - plotH * g / 4 + 5, (g * 25) + '%', 'end', 13, '#6b7280');
  s += '<rect x="' + px(400) + '" y="' + T + '" width="' + (W - R - px(400)) + '" height="' + plotH + '" fill="#fff6ea" opacity=".8"/>';
  s += _mvTxt((px(400) + W - R) / 2, T - 6, '外推预测区', 'middle', 12, '#a9530a');
  var curve = '';
  for (var i = 0; i <= 120; i++) {
    var v = Math.exp((lo + (hi - lo) * i / 120) * Math.LN2), yy = py(pAt(v));
    curve += (i ? 'L' : 'M') + px(v).toFixed(1) + ' ' + yy.toFixed(1);
  }
  s += '<path d="' + curve + '" fill="none" stroke="#0d9488" stroke-width="3"/>';
  var pts = [[25, .1], [50, .3], [100, .4], [200, .7], [400, .8]];
  pts.forEach(function (q) {
    s += '<circle cx="' + px(q[0]) + '" cy="' + py(q[1]) + '" r="6" fill="#6b7280"/>';
  });
  s += '<path d="M' + px(x) + ' ' + T + 'V' + (H - B) + '" stroke="#c96a12" stroke-width="1.6" stroke-dasharray="5 5"/>';
  s += '<circle cx="' + px(x) + '" cy="' + py(pAt(x)) + '" r="8" fill="#e47700" stroke="#fff" stroke-width="2"/>';
  s += _mvLine(L, H - B, W - R, H - B, '#9aa6b2', 2);
  [25, 50, 100, 200, 400, 800, 1600].forEach(function (v) {
    s += _mvTxt(px(v), H - 22, v, 'middle', 12, '#6b7280');
  });
  s += _mvTxt(W / 2, H - 4, '训练回合数（翻倍刻度）', 'middle', 13, '#6b7280');
  var controls = '<label class="mv-range" style="flex:1 1 100%"><span><span>输入训练回合数 x</span><b>' + Math.round(x) + '</b></span>'
    + '<input aria-label="训练回合数" type="range" min="25" max="2000" step="25" value="' + Math.round(x) + '" oninput="_mnemoVizSet(\'' + id + '\',\'x\',this.value)"></label>';
  var kpis = '<div><span>预测成功率 y</span><strong class="mv-teal">' + _mvPct(pAt(x), 1) + '</strong></div>'
    + '<div><span>训练回合数每翻倍</span><strong>2.55 倍</strong></div>';
  return { stage: _mvSvg(W, H, s, '逻辑回归预测成功率曲线'), controls: controls, kpis: kpis, note: '' };
}

function _mvGee(c, id) {
  var show = c.show !== false;
  var data = [[.1, .3, .5, .7, .8], [.2, .4, .6, .8, .9], [.1, .2, .4, .5, .7], [.2, .3, .5, .6, .8]];
  var xs = [25, 50, 100, 200, 400], colors = ['#8fb8f0', '#b9a4e8', '#9aa3b0', '#f0b27a'];
  var W = 720, H = 360, L = 70, R = 26, T = 24, B = 54, plotW = W - L - R, plotH = H - T - B;
  function px(i) { return L + i / 4 * plotW; }
  function py(v) { return T + plotH - v * plotH; }
  var s = _mvGrid(L, T, plotW, plotH, 4, 4);
  for (var g = 0; g <= 4; g++) s += _mvTxt(L - 8, T + plotH - plotH * g / 4 + 5, (g * 25) + '%', 'end', 13, '#6b7280');
  data.forEach(function (row, j) {
    var d = '';
    row.forEach(function (v, i) { d += (i ? 'L' : 'M') + px(i) + ' ' + py(v); });
    s += '<path d="' + d + '" fill="none" stroke="' + colors[j] + '" stroke-width="2.4" opacity=".95"/>';
    row.forEach(function (v, i) { s += '<circle cx="' + px(i) + '" cy="' + py(v) + '" r="5" fill="' + colors[j] + '"/>'; });
  });
  if (show) {
    var d2 = '';
    for (var i = 0; i < 5; i++) {
      var avg = 0; data.forEach(function (row) { avg += row[i]; }); avg /= 4;
      d2 += (i ? 'L' : 'M') + px(i) + ' ' + py(avg);
    }
    s += '<path d="' + d2 + '" fill="none" stroke="#0d9488" stroke-width="4"/>';
    s += _mvTxt(px(2.2), T + 18, '共同增长曲线', 'middle', 14, '#0d9488', '700');
  }
  s += _mvLine(L, H - B, W - R, H - B, '#9aa6b2', 2);
  xs.forEach(function (v, i) { s += _mvTxt(px(i), H - 22, v, 'middle', 12, '#6b7280'); });
  s += _mvTxt(W / 2, H - 4, '训练回合数', 'middle', 13, '#6b7280');
  var legend = '<div class="mv-legend">' + data.map(function (_, j) { return '<span><i style="background:' + colors[j] + '"></i>第 ' + (j + 1) + ' 组</span>'; }).join('')
    + '<span><i style="background:#0d9488"></i>共同平均曲线</span></div>';
  var controls = '<button type="button" class="mv-tab" aria-pressed="' + show + '" onclick="_mnemoVizToggle(\'' + id + '\',\'show\')">' + (show ? '✓ ' : '') + '显示共同的平均增长曲线</button>';
  var kpis = '<div><span>实验组数</span><strong>4 组</strong></div><div><span>共同平均曲线</span><strong>' + (show ? '已显示' : '已隐藏') + '</strong></div>';
  return { stage: legend + _mvSvg(W, H, s, '四组实验的增长曲线与共同平均曲线'), controls: controls, kpis: kpis, note: '不同颜色代表不同实验组，绿色曲线表示需要寻找的共同平均关系。曲线仅作原理示意。' };
}

function _mvPearson(c, id) {
  var counts = Array.isArray(c.counts) ? c.counts : [80, 70, 60, 50];
  counts = counts.map(function (v) { v = Number(v); return isFinite(v) ? Math.max(0, Math.min(100, v)) : 0; });
  while (counts.length < 4) counts.push(50);
  var pbar = counts.reduce(function (a, b) { return a + b; }, 0) / 400;
  var stat = (pbar <= 0 || pbar >= 1) ? 0 : counts.reduce(function (a, v) { return a + Math.pow(v / 100 - pbar, 2); }, 0) / (pbar * (1 - pbar) / 100);
  var p = _chi2SF(stat, 3), crit = _chi2Crit(3, .05);
  var W = 720, H = 380, L = 64, R = 24, T = 24, B = 64, plotW = W - L - R, plotH = H - T - B;
  var s = _mvGrid(L, T, plotW, plotH, 4, 0);
  for (var g = 0; g <= 4; g++) s += _mvTxt(L - 8, T + plotH - plotH * g / 4 + 5, (g * 25) + '%', 'end', 13, '#4b5563');
  var bw = 54, gap = (plotW - 4 * bw) / 5;
  counts.forEach(function (v, i) {
    var x = L + gap + i * (bw + gap), pv = v / 100, base = Math.min(pv, pbar), top = Math.max(pv, pbar);
    var yb = T + plotH - base * plotH, yt = T + plotH - top * plotH;
    s += '<rect x="' + x + '" y="' + yb + '" width="' + bw + '" height="' + Math.max(0, T + plotH - yb) + '" rx="6" fill="#c9ced4"/>';
    s += '<rect x="' + x + '" y="' + yt + '" width="' + bw + '" height="' + Math.max(0, yb - yt) + '" rx="6" fill="#e47700"/>';
    var labelY = T + plotH - pv * plotH - 8;
    s += '<rect x="' + (x + bw / 2 - 22) + '" y="' + (labelY - 13) + '" width="44" height="18" rx="9" fill="#fff" opacity=".86"/>';
    s += _mvTxt(x + bw / 2, labelY, v + '%', 'middle', 14, '#20252b', '700');
    s += _mvTxt(x + bw / 2, H - 26, '组 ' + (i + 1), 'middle', 14, '#374151');
  });
  s += '<path d="M' + L + ' ' + (T + plotH - pbar * plotH) + 'H' + (W - R) + '" stroke="#0d9488" stroke-width="2" stroke-dasharray="7 5"/>';
  s += _mvTxt(W - R, H - 5, '共同成功率 ' + _mvPct(pbar, 0), 'end', 13, '#087c72', '700');
  var controls = counts.map(function (v, i) {
    return '<label class="mv-range" style="flex:1 1 48%"><span><span>第 ' + (i + 1) + ' 组成功次数</span><b>' + v + '/100</b></span>'
      + '<input aria-label="第 ' + (i + 1) + ' 组成功次数" type="range" min="0" max="100" step="1" value="' + v + '" oninput="_mnemoVizSet(\'' + id + '\',\'g' + i + '\',this.value)"></label>';
  }).join('');
  controls += '<button type="button" class="mv-btn" onclick="_mnemoVizReset(\'' + id + '\')">恢复原始实验</button>';
  var sig = p < .05;
  var kpis = '<div><span>整体成功率</span><strong>' + _mvPct(pbar, 0) + '</strong></div>'
    + '<div><span>Pearson 差异统计量</span><strong class="mv-orange">' + stat.toFixed(3) + '</strong></div>'
    + '<div style="grid-column:1/-1"><span>5% 显著性水平阈值（df=3）</span><strong style="font-size:14px">' + crit.toFixed(3) + ' · p ≈ ' + (p < .0001 ? '<0.0001' : p.toFixed(4)) + ' · ' + (sig ? '超过阈值' : '未超过阈值') + '</strong></div>';
  return { stage: _mvSvg(W, H, s, '四组成功率与整体成功率的差异'), controls: controls, kpis: kpis,
    note: '橙色部分代表各组成功率与整体成功率之间的差距。当前差异' + (sig ? '已经' : '尚未') + '超过5%显著性水平对应的阈值。' };
}

function _mvExact(c, id) {
  var schemes = [[8, 7, 6, 5], [6, 7, 6, 7], [9, 9, 4, 4], [10, 10, 3, 3], [5, 5, 8, 8]];
  var idx = Number(c.idx); if (!(idx >= 1 && idx <= 5)) idx = 1;
  var vals = schemes[idx - 1], pbar = 6.5, v = 10 * .65 * .35;
  var stat = vals.reduce(function (a, x) { return a + Math.pow(x - pbar, 2); }, 0) / v;
  var W = 720, H = 300, s = '';
  vals.forEach(function (x, i) {
    var cx = 24 + (i % 2) * 348, cy = 22 + Math.floor(i / 2) * 132;
    s += '<rect x="' + cx + '" y="' + cy + '" width="326" height="112" rx="12" fill="#fff" stroke="#e2e6ea"/>';
    s += _mvTxt(cx + 14, cy + 25, 'Seed ' + (i + 1), 'start', 14, '#20252b', '700');
    s += _mvTxt(cx + 312, cy + 25, x + '/10', 'end', 15, '#20252b', '700');
    for (var k = 0; k < 10; k++) {
      s += '<rect x="' + (cx + 14 + k * 30) + '" y="' + (cy + 48) + '" width="20" height="34" rx="5" fill="' + (k < x ? '#0d9488' : '#dde1e4') + '"/>';
    }
  });
  var controls = '<button type="button" class="mv-btn" onclick="_mnemoVizSet(\'' + id + '\',\'idx\',' + (idx % 5 + 1) + ')">切换分配方案</button>'
    + '<span style="color:#6b7280;font-size:12px">方案 ' + idx + ' / 5</span>';
  var cmp = idx === 1 ? '原始实验结果。' : (stat < 2.198 ? '该方案的差异小于原始实验，不计入 p 值。' : '该方案的差异不小于原始实验，应计入 p 值。');
  var kpis = '<div><span>总成功次数</span><strong>26（固定不变）</strong></div>'
    + '<div><span>Pearson 差异统计量</span><strong class="mv-teal">' + stat.toFixed(3) + '</strong></div>'
    + '<div style="grid-column:1/-1"><span>与原始实验相比</span><strong style="font-size:14px">' + cmp + '</strong></div>';
  return { stage: _mvSvg(W, H, s, '四种子的成功次数分配方案'), controls: controls, kpis: kpis,
    note: '实际检验需要计算所有合法方案及其各自的概率，此处仅展示5种可能方案。' };
}

function _mvLikelihood(c, id) {
  var h = Number(c.h); if (!(h >= 0 && h <= 3)) h = 0;
  var obs = [80, 70, 60, 50];
  var fits = [[65, 65, 65, 65], [80, 60, 60, 60], [75, 75, 55, 55], [80, 70, 60, 50]];
  var params = [1, 2, 2, 4], names = ['四组都相同', '只有第一组特殊', '前两组与后两组不同', '四组可以各不相同'];
  function dev(E) {
    var g = 0;
    for (var i = 0; i < 4; i++) {
      var o = obs[i], e = E[i];
      if (o > 0 && e > 0) g += o * Math.log(o / e);
      if (o < 100 && e < 100) g += (100 - o) * Math.log((100 - o) / (100 - e));
    }
    return 2 * g;
  }
  var base = dev(fits[0]), g2 = Math.max(0, base - dev(fits[h]));
  var W = 720, H = 380, L = 64, R = 24, T = 24, B = 64, plotW = W - L - R, plotH = H - T - B;
  var s = _mvGrid(L, T, plotW, plotH, 4, 0);
  for (var g = 0; g <= 4; g++) s += _mvTxt(L - 8, T + plotH - plotH * g / 4 + 5, (g * 25) + '%', 'end', 13, '#6b7280');
  var groupW = plotW / 4, bw = 34;
  obs.forEach(function (o, i) {
    var cx = L + groupW * i + groupW / 2, e = fits[h][i];
    s += '<rect x="' + (cx - bw - 3) + '" y="' + (T + plotH - o / 100 * plotH) + '" width="' + bw + '" height="' + (o / 100 * plotH) + '" rx="5" fill="#9aa6b2"/>';
    s += '<rect x="' + (cx + 3) + '" y="' + (T + plotH - e / 100 * plotH) + '" width="' + bw + '" height="' + (e / 100 * plotH) + '" rx="5" fill="#0d9488"/>';
    s += _mvTxt(cx - bw / 2 - 3, T + plotH - o / 100 * plotH - 6, o, 'middle', 12, '#4b5563');
    s += _mvTxt(cx + bw / 2 + 3, T + plotH - e / 100 * plotH - 6, e, 'middle', 12, '#0d9488');
    s += _mvTxt(cx, H - 26, '组 ' + (i + 1), 'middle', 14, '#374151');
  });
  var legend = '<div class="mv-legend"><span><i style="background:#9aa6b2"></i>实际成功率</span><span><i style="background:#0d9488"></i>假设下最佳解释</span></div>';
  var controls = names.map(function (nm, i) {
    return '<label class="mv-radio"><input type="radio" name="mv-h-' + id + '" ' + (i === h ? 'checked' : '') + ' onclick="_mnemoVizSet(\'' + id + '\',\'h\',' + i + ')">' + nm + '</label>';
  }).join('');
  var kpis = '<div><span>可独立设置的成功率数量</span><strong>' + params[h] + ' 个</strong></div>'
    + '<div><span>相比四组都相同的改善量 G²</span><strong class="mv-teal">' + g2.toFixed(3) + '</strong></div>';
  return { stage: legend + _mvSvg(W, H, s, '不同假设下的实际与拟合成功率'), controls: controls, kpis: kpis,
    note: '尝试不同假设，观察它们对数据的解释能力。允许更多自由调整通常会改善拟合，但改善是否足够大，还需要进行显著性检验。' };
}

function _mvPermute(c, id) {
  var blocks = [
    { name: '简单任务', total: 34, a: 19, b: 15 },
    { name: '中等任务', total: 24, a: 14, b: 10 },
    { name: '困难任务', total: 14, a: 9, b: 5 }
  ];
  if (Array.isArray(c.a) && c.a.length === 3) { blocks[0].a = c.a[0]; blocks[1].a = c.a[1]; blocks[2].a = c.a[2]; blocks[0].b = 34 - c.a[0]; blocks[1].b = 24 - c.a[1]; blocks[2].b = 14 - c.a[2]; }
  var W = 720, H = 560, s = '';
  blocks.forEach(function (b, bi) {
    var y0 = 12 + bi * 178;
    s += '<rect x="6" y="' + y0 + '" width="708" height="164" rx="12" fill="#fff" stroke="#e2e6ea"/>';
    s += _mvTxt(18, y0 + 22, b.name, 'start', 14, '#20252b', '700');
    s += _mvTxt(702, y0 + 22, '固定 ' + b.total + '/40 次成功', 'end', 12, '#6b7280');
    for (var k = 0; k < 20; k++) {
      var x = 30 + k * 33;
      s += '<rect x="' + x + '" y="' + (y0 + 34) + '" width="24" height="38" rx="5" fill="' + (k < b.a ? '#0d9488' : '#dde1e4') + '"/>';
      s += '<rect x="' + x + '" y="' + (y0 + 82) + '" width="24" height="38" rx="5" fill="' + (k < b.b ? '#0d9488' : '#dde1e4') + '"/>';
    }
    s += _mvTxt(18, y0 + 60, 'A', 'start', 12, '#6b7280');
    s += _mvTxt(18, y0 + 108, 'B', 'start', 12, '#6b7280');
    s += _mvTxt(360, y0 + 143, '仅允许区块内部交换 · 禁止跨难度交换', 'middle', 12, '#6b7280');
  });
  var controls = '<button type="button" class="mv-btn" onclick="_mnemoVizPermute(\'' + id + '\')">' + (c.permuted ? '恢复原始实验' : '演示一次区块内置换') + '</button>';
  var aTotal = blocks.reduce(function (a, b) { return a + b.a; }, 0);
  var grand = blocks.reduce(function (a, b) { return a + b.total; }, 0);
  var kpis = '<div><span>模型 A 总成功</span><strong class="mv-teal">' + aTotal + '/60</strong></div>'
    + '<div><span>模型 B 总成功</span><strong>' + (grand - aTotal) + '/60</strong></div>';
  return { stage: _mvSvg(W, H, s, '三个难度区块内的配对置换'), controls: controls, kpis: kpis,
    note: '置换前后，每个区块的成功总数保持不变，改变的只是成功结果在 A、B 之间的分配。' };
}

function _mvRule(c, id) {
  var ds = Array.isArray(c.ds) ? c.ds.map(Number) : [4, -4, 4];
  while (ds.length < 3) ds.push(0);
  ds = ds.map(function (v) { return isFinite(v) ? Math.max(-12, Math.min(12, v)) : 0; });
  var A = Math.abs(ds[0] + ds[1] + ds[2]), sumB = Math.abs(ds[0]) + Math.abs(ds[1]) + Math.abs(ds[2]);
  var W = 720, H = 300, L = 60, R = 24, T = 24, B = 54, plotW = W - L - R, plotH = H - T - B;
  var mid = T + plotH / 2, s = _mvGrid(L, T, plotW, plotH, 4, 0);
  s += _mvLine(L, mid, W - R, mid, '#9aa6b2', 2);
  ['+12', '+6', '0', '-6', '-12'].forEach(function (v, i) {
    s += _mvTxt(L - 8, T + plotH * i / 4 + 5, v, 'end', 12, '#6b7280');
  });
  var groupW = plotW / 3, bw = 64;
  ds.forEach(function (v, i) {
    var cx = L + groupW * i + groupW / 2;
    var y = T + plotH - (v + 12) / 24 * plotH;
    s += '<rect x="' + (cx - bw / 2) + '" y="' + Math.min(y, mid) + '" width="' + bw + '" height="' + Math.abs(mid - y) + '" rx="6" fill="' + (v >= 0 ? '#0d9488' : '#e47700') + '"/>';
    s += _mvTxt(cx, y - 8, (v > 0 ? '+' : '') + v, 'middle', 15, '#20252b', '700');
    s += _mvTxt(cx, H - 24, ['简单任务', '中等任务', '困难任务'][i], 'middle', 14, '#374151');
  });
  var controls = ds.map(function (v, i) {
    return '<label class="mv-range" style="flex:1 1 30%"><span><span>区块 ' + (i + 1) + '</span><b>' + (v > 0 ? '+' : '') + v + '</b></span>'
      + '<input aria-label="区块 ' + (i + 1) + ' 成功次数差" type="range" min="-12" max="12" step="1" value="' + v + '" oninput="_mnemoVizSet(\'' + id + '\',\'d' + i + '\',this.value)"></label>';
  }).join('');
  controls += '<button type="button" class="mv-btn" onclick="_mnemoVizPreset(\'' + id + '\',[4,4,4])">优势一致</button>'
    + '<button type="button" class="mv-btn" onclick="_mnemoVizPreset(\'' + id + '\',[4,-4,4])">部分抵消</button>'
    + '<button type="button" class="mv-btn" onclick="_mnemoVizPreset(\'' + id + '\',[0,12,-12])">完全抵消</button>';
  var kpis = '<div><span>规则 A · 允许正负抵消</span><strong class="mv-teal">' + A + '</strong><span>|' + ds[0] + (ds[1] < 0 ? '' : '+') + ds[1] + (ds[2] < 0 ? '' : '+') + ds[2] + '| · 关注整体优势</span></div>'
    + '<div><span>规则 B · 不允许正负抵消</span><strong class="mv-orange">' + sumB + '</strong><span>|' + ds[0] + '|+|' + ds[1] + '|+|' + ds[2] + '| · 关注各区块的差异大小</span></div>';
  return { stage: _mvSvg(W, H, s, '三个区块的成功次数差与两种规则'), controls: controls, kpis: kpis, note: '' };
}

// 椭圆公共区域：x²/a²+y²/b²=1 与 x²/b²+y²/a²=1 的交集，以及八重对称中的一份 S₀
// （第一象限内 y 轴与 y=x 之间、由椭圆围出的区域）。a 由滑块连续调整，面积按模型实时重算。
function _mvEllipse(c, id) {
  var b = Number(c.b); if (!isFinite(b) || b <= 0) b = 2;
  var min = Number(c.min); if (!isFinite(min)) min = b;
  var max = Number(c.max); if (!isFinite(max) || max <= min) max = 4.5;
  var a = Number(c.a); if (!isFinite(a)) a = 3;
  a = Math.max(min, Math.min(max, a));
  var W = 720, H = 640, cx = 360, cy = 310, S = 64;
  var area = 4 * a * b * Math.atan(Math.min(a, b) / Math.max(a, b));
  var c0 = a * b / Math.sqrt(a * a + b * b);
  var m = Math.min(a, b), i, x, yb, yo, y, d = '';
  for (i = 0; i <= 180; i++) {
    x = -m + 2 * m * i / 180;
    yb = Math.abs(x) <= a ? b * Math.sqrt(Math.max(0, 1 - x * x / (a * a))) : 0;
    yo = Math.abs(x) <= b ? a * Math.sqrt(Math.max(0, 1 - x * x / (b * b))) : 0;
    y = Math.min(yb, yo);
    d += (i ? 'L' : 'M') + (cx + x * S).toFixed(1) + ' ' + (cy - y * S).toFixed(1);
  }
  for (i = 180; i >= 0; i--) {
    x = -m + 2 * m * i / 180;
    yb = Math.abs(x) <= a ? b * Math.sqrt(Math.max(0, 1 - x * x / (a * a))) : 0;
    yo = Math.abs(x) <= b ? a * Math.sqrt(Math.max(0, 1 - x * x / (b * b))) : 0;
    y = Math.min(yb, yo);
    d += 'L' + (cx + x * S).toFixed(1) + ' ' + (cy + y * S).toFixed(1);
  }
  d += 'Z';
  var s0 = 'M' + cx + ' ' + cy + 'L' + cx + ' ' + (cy - b * S).toFixed(1);
  for (i = 0; i <= 120; i++) {
    x = c0 * i / 120;
    y = b * Math.sqrt(Math.max(0, 1 - x * x / (a * a)));
    s0 += 'L' + (cx + x * S).toFixed(1) + ' ' + (cy - y * S).toFixed(1);
  }
  s0 += 'Z';
  var dg = 300;
  var s = '<div class="mv-legend">'
    + '<span><i style="background:#2563eb"></i>椭圆一</span>'
    + '<span><i style="background:#d97706"></i>椭圆二</span>'
    + '<span><i style="background:#0d9488"></i>公共区域</span></div>';
  s += '<svg class="mv-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="两椭圆公共区域与对称区域 S0">';
  s += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (a * S).toFixed(1) + '" ry="' + (b * S).toFixed(1) + '" fill="#3b82f6" fill-opacity=".035" stroke="#2563eb" stroke-width="2"/>';
  s += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (b * S).toFixed(1) + '" ry="' + (a * S).toFixed(1) + '" fill="#d97706" fill-opacity=".035" stroke="#d97706" stroke-width="2"/>';
  s += '<path d="' + d + '" fill="#0d9488" fill-opacity=".23" stroke="#0d9488" stroke-width="1.6"/>';
  s += _mvLine(50, cy, 700, cy, '#374151', 1.6);
  s += _mvLine(cx, 18, cx, 622, '#374151', 1.6);
  s += _mvLine(cx - dg, cy + dg, cx + dg, cy - dg, '#9aa6b2', 1.5, '7 6');
  s += _mvLine(cx - dg, cy - dg, cx + dg, cy + dg, '#9aa6b2', 1.5, '7 6');
  s += '<path d="' + s0 + '" fill="#0d9488" fill-opacity=".35"/>';
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(function (p) {
    s += '<circle cx="' + (cx + p[0] * c0 * S).toFixed(1) + '" cy="' + (cy - p[1] * c0 * S).toFixed(1) + '" r="4" fill="#20252b"/>';
  });
  s += _mvTxt(cx + c0 * S + 10, cy - c0 * S - 8, 'P(c,c)', 'start', 14, '#20252b');
  s += _mvTxt(cx + 9, cy + 22, 'O', 'start', 14, '#20252b');
  s += _mvTxt(696, cy + 22, 'x', 'end', 15, '#20252b');
  s += _mvTxt(cx - 8, 17, 'y', 'end', 15, '#20252b');
  s += _mvTxt(cx + 120, 48, 'y = x', 'start', 13, '#5b6470');
  var sx = 0.4 * c0;
  var sy = b * Math.sqrt(Math.max(0, 1 - sx * sx / (a * a)));
  s += _mvTxt(cx + sx * S, cy - ((sy + sx) / 2) * S, 'S₀', 'middle', 15, '#0d9488', '700');
  s += _mvTxt(cx + a * S, cy + 20, 'a', 'middle', 13, '#2563eb');
  s += _mvTxt(cx + b * S + 16, cy + 20, 'b', 'middle', 13, '#d97706');
  s += '</svg>';
  var controls = '<label class="mv-range" style="flex:1 1 100%"><span><span>调整长半轴 a（固定 b=2）</span><b>' + a.toFixed(1) + '</b></span>'
    + '<input aria-label="长半轴 a" type="range" min="' + min + '" max="' + max + '" step="0.1" value="' + a + '" oninput="_mnemoVizSet(\'' + id + '\',\'a\',this.value)"></label>';
  var kpis = '<div><span>公共部分面积</span><strong class="mv-teal">' + area.toFixed(4) + '</strong></div>';
  return { stage: s, controls: controls, kpis: kpis,
    note: '拖动滑块调整长半轴 a（固定 b=2），公共区域与面积随之变化。' };
}

// 内摆线（星形线）x=a cos³t, y=a sin³t：拖动 t（只走第一象限）观察动点 P 与面积微元 S₁。
// 深绿色区域是第一象限内由曲线与两轴围成的部分，恰好是总面积的 1/4；面积由模型实时重算。
function _mvPiText(v) {
  v = Number(v); if (!isFinite(v)) v = 0;
  if (Math.abs(v) < 1e-9) return '0';
  if (Math.abs(v - 1) < 1e-9) return 'π';
  if (Math.abs(v - 2) < 1e-9) return '2π';
  var s = v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return s + 'π';
}
function _mvHypocycloid(c, id) {
  var t = Number(c.t); if (!isFinite(t)) t = 0.25;
  t = Math.max(0, Math.min(0.5, t));
  var W = 720, H = 640, cx = 360, cy = 320, R = 235;
  var th = t * Math.PI;
  var px = cx + R * Math.pow(Math.cos(th), 3);
  var py = cy - R * Math.pow(Math.sin(th), 3);
  var d = '', i, x, y, angle;
  for (i = 0; i <= 360; i++) {
    angle = i / 360 * Math.PI * 2;
    x = cx + R * Math.pow(Math.cos(angle), 3);
    y = cy - R * Math.pow(Math.sin(angle), 3);
    d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
  }
  d += 'Z';
  var s = '<path d="' + d + '" fill="#eaf7f2" stroke="none"/>';
  // 第一象限面积（深绿色，占总面积 1/4）
  var q = 'M' + cx + ' ' + cy + 'L' + (cx + R) + ' ' + cy;
  for (i = 0; i <= 120; i++) {
    angle = i / 120 * Math.PI / 2;
    q += 'L' + (cx + R * Math.pow(Math.cos(angle), 3)).toFixed(1) + ' ' +
      (cy - R * Math.pow(Math.sin(angle), 3)).toFixed(1);
  }
  q += 'Z';
  s += '<path d="' + q + '" fill="#bfe4d9" opacity=".95"/>';
  // 坐标轴
  s += _mvLine(60, cy, 700, cy, '#374151', 1.6);
  s += _mvLine(cx, 34, cx, 606, '#374151', 1.6);
  // P 到 y 轴的虚线
  if (t > 0.001 && t < 0.499) s += _mvLine(cx, py, px, py, '#6b7280', 1.5, '7 6');
  // 面积微元 S₁：P 点下方的竖直窄条
  var h = cy - py;
  if (h > 2) {
    s += '<rect x="' + (px - 5).toFixed(1) + '" y="' + py.toFixed(1) + '" width="10" height="' + h.toFixed(1) + '" rx="4" fill="#d97706" opacity=".85"/>';
    s += _mvTxt(px - 12, py + h / 2 + 6, 'S₁', 'end', 19, '#0f766e', '700');
  }
  // 曲线描边压在区域之上
  s += '<path d="' + d + '" fill="none" stroke="#129a91" stroke-width="3"/>';
  // 动点 P
  s += '<circle cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="8" fill="#d97706" stroke="#fff" stroke-width="2"/>';
  var lx = px + 15, ly = py - 14, anchor = 'start';
  if (px > 615) { lx = px - 15; anchor = 'end'; }
  else if (py < cy - 190) { lx = px + 16; ly = py + 30; }
  s += _mvTxt(lx, ly, 'P(x,y)', anchor, 18, '#c86a0a', '600');
  // 轴标签
  s += _mvTxt(cx + 10, 52, 'y', 'start', 20, '#20252b');
  s += _mvTxt(700, cy + 28, 'x', 'end', 18, '#20252b');
  s += _mvTxt(cx + 12, cy + 28, 'O', 'start', 18, '#20252b');
  s += _mvTxt(cx - 14, cy - R - 12, 'a', 'end', 19, '#20252b');
  s += _mvTxt(cx - R - 14, cy + 26, '-a', 'end', 19, '#20252b');
  s += _mvTxt(cx - 22, cy + R + 32, '-a', 'end', 19, '#20252b');
  var stage = _mvSvg(W, H, s, '内摆线与第一象限面积微元');
  var label = _mvEsc(c.label || '参数 t');
  var controls = '<label class="mv-range" style="flex:1 1 100%"><span><span>' + label + '</span><b class="mv-t-value">' + _mvPiText(t) + '</b></span>'
    + '<input aria-label="' + label + '" type="range" min="0" max="0.5" step="0.005" value="' + t + '" oninput="_mnemoVizSet(\'' + id + '\',\'t\',this.value)"></label>';
  var coords = '(' + Math.pow(Math.cos(th), 3).toFixed(3) + 'a, ' + Math.pow(Math.sin(th), 3).toFixed(3) + 'a)';
  var kpis = '<div><span>动点 P 的坐标</span><strong class="mv-teal">' + coords + '</strong></div>'
    + '<div><span>深绿色区域 · 占总面积</span><strong>1 / 4</strong></div>';
  return { stage: stage, controls: controls, kpis: kpis,
    note: _mvEsc(c.note || '拖动参数 t，观察第一象限内的动点及面积微元。深绿色区域为总面积的四分之一。') };
}

function _mnemoVizHtml(body) {
  var c;
  try { c = JSON.parse(body); } catch (e) { return ''; }
  if (!c || ['wilson', 'mcnemar', 'logistic', 'gee', 'pearson', 'exact', 'likelihood', 'permute', 'rule', 'ellipse', 'hypocycloid', 'odds_delta', 'sample_se', 'score_curve', 'score_n', 'bernoulli_moments', 'binomial_normal', 'likelihood_curve', 'normal_threshold', 'chi_square_density', 'knowledge_chain', 'gee_weight', 'gradient_balance', 'parallel_estimation', 'score_pearson', 'pearson_blocks', 'rn_mass', 'coin_mapping'].indexOf(String(c.type)) < 0) return '';
  var id = 'mnemo-viz-' + (++_mvSeq);
  _mvReg[id] = JSON.parse(JSON.stringify(c));
  setTimeout(function () { var el = document.getElementById(id); if (el) _mnemoVizDraw(el); }, 0);
  return '<div id="' + id + '" class="mnemo-viz" data-type="' + _mvEsc(c.type) + '"><div class="mv-stage"></div><div class="mv-controls"></div><div class="mv-kpis"></div><div class="mv-note"></div></div>';
}

function _mvTeaching(c,id) {
  var kind=c.type, W=720,H=350,L=66,R=24,T=35,B=65,w=W-L-R,h=H-T-B;
  var controls='',note='',kpis='',s='',series=[],bars=false,ymax=1,xmin=0,xmax=1,xlabel='',ylabel='',marks=[],categoryTicks=null,area=null;
  var teal='#0d9488',orange='#d97706',blue='#2563eb';
  function value(key,def,min,max){var v=Number(c[key]);return isFinite(v)?Math.max(min,Math.min(max,v)):def;}
  function slider(key,label,v,min,max,step){controls+='<label class="mv-range"><span><span>'+_mvEsc(label)+'</span><b>'+v+'</b></span><input aria-label="'+_mvEsc(label)+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+v+'" oninput="_mvTeachingSet(\''+id+'\',\''+key+'\',this.value,this)"></label>';}
  function kpi(label,v){kpis+='<div><span>'+_mvEsc(label)+'</span><strong>'+_mvEsc(v)+'</strong></div>';}
  function curve(fn,a,b,color,label){var pts=[];for(var i=0;i<=300;i++){var x=a+(b-a)*i/300;pts.push([x,fn(x)]);}series.push({pts:pts,color:color,label:label});}
  function bin(n,p){var a=[];for(var k=0;k<=n;k++){var log=0;for(var j=1;j<=k;j++)log+=Math.log((n-j+1)/j);a.push([k,Math.exp(log+k*Math.log(p)+(n-k)*Math.log1p(-p))]);}return a;}
  function score(n,a,p){return n*(a-p)*(a-p)/(p*(1-p));}
  function wilson(n,a,z){var den=1+z*z/n,mid=(a+z*z/(2*n))/den,half=z*Math.sqrt(a*(1-a)/n+z*z/(4*n*n))/den;return [mid-half,mid+half];}
  var a=value('a',.925,0.05,.95), n=Math.round(value('n',40,10,200)), q=value('q',.5,.01,.99);
  if(kind==='odds_delta'){
    var r=value('r',3.89,1,8);slider('r','每翻倍赔率比 R',r,1,8,.01);slider('q','初始成功概率',q,.01,.99,.01);
    curve(function(x){return (r-1)*x*(1-x)/(1+(r-1)*x);},0,1,teal,'成功概率增量');
    ymax=.55;xlabel='初始成功概率 p';ylabel='概率增量';var next=r*q/(1-q+r*q);marks.push([q,next-q]);kpi('初始成功概率',_mvPct(q,1));kpi('翻倍后成功概率',_mvPct(next,1));kpi('增量（百分点）',((next-q)*100).toFixed(2));note='赔率乘以 R 不等于成功概率乘以 R；曲线两端的概率增量趋于零。';
  }else if(kind==='sample_se'){
    n=Math.round(value('n',40,10,640));var rho=value('rho',0,0,.3);slider('n','独立或等相关回合数',n,10,640,10);slider('rho','组内相关系数',rho,0,.3,.01);xmin=10;xmax=640;ymax=.32;xlabel='回合数 n';ylabel='标准误';
    curve(function(x){return .5/Math.sqrt(x);},10,640,teal,'独立回合');
    curve(function(x){return .5*Math.sqrt((1+(x-1)*rho)/x);},10,640,orange,'等相关回合');
    var se=.5*Math.sqrt((1+(n-1)*rho)/n);marks.push([n,se]);kpi('标准误',_mvPct(se,2));kpi('等效样本量',(n/(1+(n-1)*rho)).toFixed(1));note='固定边际成功率 50%。等相关模型的方差下限由正相关决定。';
  }else if(kind==='score_curve'){
    var z=value('z',1.96,1.645,2.576);slider('a','观测成功比例',a,.05,.95,.005);slider('n','测试次数',n,10,200,10);slider('z','正态临界值',z,1.645,2.576,.001);
    ymax=15;xlabel='候选成功概率 p';ylabel='得分统计量';curve(function(x){return score(n,a,x);},.001,.999,teal,'得分曲线');
    curve(function(x){return n*(a-x)*(a-x)/(a*(1-a));},0,1,blue,'Wald 对照');
    curve(function(){return z*z;},0,1,orange,'临界线');
    var bounds=wilson(n,a,z);marks.push([bounds[0],z*z],[bounds[1],z*z]);kpi('Wilson 下限',_mvPct(bounds[0],2));kpi('Wilson 上限',_mvPct(bounds[1],2));kpi('临界值',(z*z).toFixed(3));note='纵轴超过 15 的部分截去；得分曲线与水平临界线的两个交点之间为未拒绝的候选值。比例固定的连续演示不要求 n×比例为整数。';
  }else if(kind==='score_n'){
    slider('a','固定观测比例',a,.05,.95,.005);slider('n','基准样本量',n,10,200,10);ymax=15;xlabel='候选成功概率 p';ylabel='得分统计量';
    [1,2,4].forEach(function(m,i){curve(function(x){return score(n*m,a,x);},.001,.999,[teal,blue,orange][i],'n = '+n*m);});
    curve(function(){return 1.96*1.96;},0,1,'#64748b','95% 阈值');
    [1,2,4].forEach(function(m){var b=wilson(n*m,a,1.96);kpi('n = '+n*m+' 区间宽度',_mvPct(b[1]-b[0],2));});note='固定观测比例后，得分曲线与样本量成正比；绘图纵轴截于 15。';
  }else if(kind==='bernoulli_moments'){
    slider('q','成功概率 p',q,.01,.99,.01);bars=true;series=[{pts:[[0,1-q],[1,q]],color:teal,label:'概率质量'}];xmin=-.5;xmax=1.5;xlabel='二元结果 Y';categoryTicks=[[0,'0'],[1,'1']];ylabel='概率';kpi('期望',q.toFixed(3));kpi('方差',(q*(1-q)).toFixed(4));note='柱高为离散概率；方差由两个结果相对均值的平方偏差加权得到。';
  }else if(kind==='binomial_normal'){
    n=Math.round(value('n',40,10,200));slider('n','测试次数 n',n,10,200,10);slider('q','真实成功概率',q,.01,.99,.01);
    var mu=n*q,sd=Math.sqrt(n*q*(1-q)),pts=bin(n,q);xmin=0;xmax=n;ymax=Math.max.apply(null,pts.map(function(t){return t[1];}))*1.25;bars=true;series=[{pts:pts,color:teal,label:'二项概率质量'}];
    curve(function(x){return Math.exp(-.5*Math.pow((x-mu)/sd,2))/(Math.sqrt(2*Math.PI)*sd);},0,n,orange,'正态密度近似');xlabel='成功次数 X';ylabel='概率质量 / 密度';kpi('均值',mu.toFixed(2));kpi('标准差',sd.toFixed(2));note='柱表示整数概率，线表示正态密度；离散概率应与单位宽区间面积比较，不是直接与密度严格相等。';
  }else if(kind==='likelihood_curve'){
    slider('a','观测比例',a,.05,.95,.005);slider('n','样本量',n,10,200,10);var k=Math.round(n*a);a=k/n;curve(function(x){return Math.exp(k*Math.log(x/a)+(n-k)*Math.log((1-x)/(1-a)));},.001,.999,teal,'相对似然');xlabel='候选概率 p';ylabel='相对似然';marks.push([a,1]);kpi('成功次数',k+'/'+n);kpi('最大似然估计',_mvPct(a,2));note='相对似然除以最大似然，仅为比较参数而归一化峰值，不是参数概率密度。';
  }else if(kind==='normal_threshold'){
    var z=value('z',1.96,1.645,2.576);slider('z','双侧正态临界值',z,1.645,2.576,.001);xmin=-4;xmax=4;ymax=.45;xlabel='标准正态误差 Z';ylabel='概率密度';curve(function(x){return Math.exp(-x*x/2)/Math.sqrt(2*Math.PI);},-4,4,teal,'标准正态密度');var centralArea=0;for(var j=0;j<2000;j++){var u=-z+(j+.5)*2*z/2000;centralArea+=Math.exp(-u*u/2)/Math.sqrt(2*Math.PI)*2*z/2000;}marks.push([-z,Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)],[z,Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)]);kpi('中央概率',_mvPct(centralArea,2));kpi('平方阈值',(z*z).toFixed(4));note='两处标记间的密度积分给出中央概率；平方后两尾合并成卡方右尾。';
  }else if(kind==='chi_square_density'){
    var df=Math.round(value('df',3,1,10));slider('df','自由度',df,1,10,1);xmin=0;xmax=25;ymax=.65;xlabel='平方和 Q';ylabel='概率密度';
    function gammaHalf(k){if(k===1)return Math.sqrt(Math.PI);if(k===2)return 1;return (k/2-1)*gammaHalf(k-2);}
    curve(function(x){return Math.pow(x,df/2-1)*Math.exp(-x/2)/(Math.pow(2,df/2)*gammaHalf(df));},.015,25,teal,'卡方密度');kpi('期望',String(df));kpi('方差',String(2*df));note='自由度为 1 时零点附近密度无界但可积，图中截去超出纵轴范围的部分。';

  }else if(kind==='gee_weight'){
    var v=value('v',9,1,16);slider('v','区块 B 的工作方差',v,1,16,1);
    bars=true;xmin=-.5;xmax=1.5;ymax=3.5;xlabel='实验区块';categoryTicks=[[0,'A'],[1,'B']];ylabel='标准化残差';
    series=[{pts:[[0,3],[1,3/Math.sqrt(v)]],color:teal,label:'残差 / 标准差'}];
    kpi('A 的加权估计信号',(3).toFixed(2));kpi('B 的加权估计信号',(3/v).toFixed(2));note='两个区块残差均为 3，均值导数均设为 1；估计信号按方差倒数加权。';
  }else if(kind==='gradient_balance'){
    slider('q','候选预测概率 p',q,.01,.99,.01);
    xmin=0;xmax=1;ymax=10;xlabel='候选预测概率 p';ylabel='梯度贡献的绝对值';
    curve(function(x){return 7*(1-x);},0,1,teal,'七次成功：正贡献');
    curve(function(x){return 3*x;},0,1,orange,'三次失败：负贡献绝对值');
    marks.push([q,7*(1-q)],[q,3*q]);kpi('成功梯度',(7*(1-q)).toFixed(2));kpi('失败梯度',(-3*q).toFixed(2));kpi('总梯度',(7-10*q).toFixed(2));note='正负梯度在 p = 0.7 时抵消；纵轴展示贡献绝对值。';

  }else if(kind==='score_pearson'){
    slider('q','零假设成功率',q,.01,.99,.01);slider('a','观测成功比例',a,.05,.95,.005);slider('n','测试次数',n,10,200,10);
    var k=Math.round(n*a),rr=k-n*q,one=rr*rr/(n*q),two=rr*rr/(n*(1-q));
    bars=true;xmin=-.5;xmax=2.5;ymax=Math.max(1,one+two)*1.2;xlabel='统计量组成';categoryTicks=[[0,'成功贡献'],[1,'失败贡献'],[2,'总量']];ylabel='平方贡献';
    series=[{pts:[[0,one],[1,two],[2,one+two]],color:teal,label:'Pearson 与得分恒等'}];kpi('成功贡献',one.toFixed(3));kpi('失败贡献',two.toFixed(3));kpi('总量 = 得分统计量',(one+two).toFixed(3));note='观测成功数按整数取整。两个类别贡献之和严格等于单比例得分统计量。';
  }else if(kind==='pearson_blocks'){
    var counts=(c.counts||[3,9,3,6]).map(Number);for(var i=0;i<4;i++)slider('g'+i,'种子 '+(i+1)+' 成功次数',counts[i],0,10,1);
    var total=counts.reduce(function(a,b){return a+b;},0),pp=total/40,variance=10*pp*(1-pp);
    var pts=counts.map(function(x,i){return [i+1,variance?Math.pow(x-10*pp,2)/variance:0];});
    bars=true;xmin=.5;xmax=4.5;ymax=Math.max(1,...pts.map(function(t){return t[1];}))*1.2;xlabel='种子编号';categoryTicks=[[1,'1'],[2,'2'],[3,'3'],[4,'4']];ylabel='卡方贡献';series=[{pts:pts,color:teal,label:'各区块平方贡献'}];
    kpi('合并成功率',_mvPct(pp,1));kpi('Pearson 总量',variance?pts.reduce(function(s,t){return s+t[1];},0).toFixed(4):'未定义');note=variance?'每个种子 10 次测试；共同概率由全部 40 次回合估计。':'共同概率位于边界，统计量未定义；零高度仅为占位。';
  }else if(kind==='rn_mass'){
    var aa=value('a',.2,0,1),bb=value('b',.8,0,1);slider('a','区间左端候选值',aa,0,1,.01);slider('b','区间右端候选值',bb,0,1,.01);var lo=Math.min(aa,bb),hi=Math.max(aa,bb);
    ymax=2.2;xlabel='位置 x';ylabel='线密度 f(x)';curve(function(x){return 2*x;},0,1,teal,'线密度 f(x)=2x');area=[[lo,0],[lo,2*lo],[hi,2*hi],[hi,0]];marks.push([lo,2*lo],[hi,2*hi]);kpi('区间长度',(hi-lo).toFixed(3));kpi('区间质量',(hi*hi-lo*lo).toFixed(3));kpi('平均线密度',hi>lo?(hi+lo).toFixed(3):'未定义');note='阴影区域面积等于质量；单点长度及其积分质量均为零。';
  }else if(kind==='coin_mapping'){
    var tab=Number(c.tab)===1?1:0,ys=tab?[1,1,1,0]:[2,1,1,0],ss='';
    ['HH','HT','TH','TT'].forEach(function(t,i){var y=25+i*65;ss+='<rect x="30" y="'+y+'" width="155" height="42" rx="7" fill="#edf4f3" stroke="#64748b"/>'+_mvTxt(107,y+26,t+'  (1/4)','middle',15);});
    var dest=tab?[0,1]:[0,1,2];dest.forEach(function(t){var y=35+(dest.length-1-t)*100,pr=ys.filter(function(x){return x===t;}).length/4;ss+='<rect x="490" y="'+y+'" width="200" height="48" rx="7" fill="#e6f5f2" stroke="#0d9488"/>'+_mvTxt(590,y+29,t+'  概率 '+_mvPct(pr,0),'middle',15);});
    ys.forEach(function(t,i){var y=46+i*65,y2=59+(dest.length-1-t)*100;ss+=_mvLine(185,y,490,y2,'#64748b',1.6)+'<path d="M483 '+(y2-4)+'L490 '+y2+'L483 '+(y2+4)+'" fill="none" stroke="#64748b"/>';});
    controls='<button type="button" class="mv-tab" aria-pressed="'+(tab===0)+'" onclick="_mnemoVizSet(\''+id+'\',\'tab\',0)">正面次数 X</button><button type="button" class="mv-tab" aria-pressed="'+(tab===1)+'" onclick="_mnemoVizSet(\''+id+'\',\'tab\',1)">至少一次正面 Y</button>';
    return {stage:_mvSvg(720,300,ss,'确定映射与诱导分布'),controls:controls,kpis:'',note:'原始四个样本点概率不变，映射改变输出分布。'};
  }else if(kind==='parallel_estimation'){
    var ss='';function node(x,y,w,label){ss+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="48" rx="8" fill="#e6f5f2" stroke="#0d9488"/>'+_mvTxt(x+w/2,y+29,label,'middle',15,'#14534e','600');}
    node(160,10,400,'共同的 Bernoulli 边际模型');
    node(15,100,325,'MLE：对数似然求导');node(380,100,325,'GEE：均值导数 × 工作方差逆');
    node(15,190,325,'链式法则抵消 p(1−p)');node(380,190,325,'均值导数与方差因子抵消');
    node(160,280,400,'相同的估计方程');
    [[360,58,177,100],[360,58,542,100],[177,148,177,190],[542,148,542,190],[177,238,360,280],[542,238,360,280]].forEach(function(t){ss+=_mvLine(t[0],t[1],t[2],t[3],'#64748b',1.8)+'<path d="M'+(t[2]-5)+' '+(t[3]-6)+'L'+t[2]+' '+t[3]+'L'+(t[2]+5)+' '+(t[3]-6)+'" fill="none" stroke="#64748b"/>';});
    return {stage:_mvSvg(720,340,ss,'MLE 与 GEE 的并列推导'),controls:'',kpis:'',note:''};
  }else if(kind==='knowledge_chain'){
    var labels=c.labels||[];if(!Array.isArray(labels)||labels.length<2)return null;
    var height=labels.length*70+12,body='';labels.forEach(function(label,i){var y=8+i*70;body+='<rect x="85" y="'+y+'" width="550" height="48" rx="9" fill="#e6f5f2" stroke="#0d9488"/>'+_mvTxt(360,y+29,String(label),'middle',17,'#14534e','600');if(i<labels.length-1){body+=_mvLine(360,y+48,360,y+67,'#64748b',1.8)+'<path d="M355 '+(y+61)+'L360 '+(y+67)+'L365 '+(y+61)+'" fill="none" stroke="#64748b" stroke-width="1.8"/>';}});return {stage:_mvSvg(720,height,body,'知识推导路径'),controls:'',kpis:'',note:''};
  }
  function px(x){return L+(x-xmin)/(xmax-xmin)*w;}function py(y){return T+h-y/ymax*h;}
  s=categoryTicks?'':_mvGrid(L,T,w,h,5,5);if(categoryTicks){for(var k=0;k<=5;k++)s+=_mvLine(L,py(k*ymax/5),L+w,py(k*ymax/5),'#e2e8f0',1);categoryTicks.forEach(function(t){s+=_mvLine(px(t[0]),T+h,px(t[0]),T+h+5,'#64748b',1);s+=_mvTxt(px(t[0]),T+h+19,t[1],'middle',12);});}s+=_mvLine(L,T,L,T+h,'#64748b',1.5)+_mvLine(L,T+h,L+w,T+h,'#64748b',1.5);
  s+=_mvTxt(L,T-12,ylabel,'start',13,'#374151');s+=_mvTxt(W/2,H-22,xlabel,'middle',13,'#374151');
  for(var j=0;j<=5;j++){if(!categoryTicks)s+=_mvTxt(L+j*w/5,T+h+19,(xmin+(xmax-xmin)*j/5).toFixed(xmax<=1?2:1),'middle',12);s+=_mvTxt(L-8,py(j*ymax/5)+4,(j*ymax/5).toFixed(ymax<=1?2:1),'end',12);}
  series.forEach(function(v,i){var offset=L+i*155;s+=_mvLine(offset,H-8,offset+15,H-8,v.color,3)+_mvTxt(offset+20,H-4,v.label,'start',11,v.color);});
  if(Array.isArray(area))s+='<polygon data-integral-area="true" points="'+area.map(function(t){return px(t[0])+','+py(t[1]);}).join(' ')+'" fill="#0d9488" fill-opacity=".22" stroke="none"/>';
  series.forEach(function(v,i){if(bars&&i===0){var bw=Math.min(65,w/(xmax-xmin+1)*.72);v.pts.forEach(function(t){s+='<rect x="'+(px(t[0])-bw/2)+'" y="'+py(t[1])+'" width="'+bw+'" height="'+(T+h-py(t[1]))+'" fill="'+v.color+'" opacity=".7"/>';});return;}var path='',prev=null;v.pts.forEach(function(t){if(!isFinite(t[1])||t[1]>ymax||t[1]<0){prev=null;return;}path+=(prev?'L':'M')+px(t[0]).toFixed(2)+' '+py(t[1]).toFixed(2)+' ';prev=t;});s+='<path d="'+path+'" fill="none" stroke="'+v.color+'" stroke-width="2.6"/>';});
  marks.forEach(function(t){if(t[1]<=ymax)s+='<circle cx="'+px(t[0])+'" cy="'+py(t[1])+'" r="5" fill="#d97706" stroke="#fff" stroke-width="1.5"/>';});
  return {stage:_mvSvg(W,H,s,xlabel+' 与 '+ylabel),controls:controls,kpis:kpis,note:note};
}
function _mvTeachingSet(id,key,val,input){var c=_mvReg[id];if(!c)return;if(/^g[0-3]$/.test(key)){c.counts=c.counts||[3,9,3,6];c.counts[+key.slice(1)]=Number(val);}else c[key]=Number(val);_mnemoVizUpdateBody(document.getElementById(id));var b=input.closest('.mv-range').querySelector('b');if(b)b.textContent=val;}
window._mvTeachingSet=_mvTeachingSet;

function _mnemoVizBuild(c, id) {
  switch (c.type) {
    case 'odds_delta':
    case 'sample_se':
    case 'score_curve':
    case 'score_n':
    case 'bernoulli_moments':
    case 'binomial_normal':
    case 'likelihood_curve':
    case 'normal_threshold':
    case 'chi_square_density':
    case 'score_pearson':
    case 'pearson_blocks':
    case 'rn_mass':
    case 'coin_mapping':
    case 'parallel_estimation':
    case 'gee_weight':
    case 'gradient_balance':
    case 'knowledge_chain':
      return _mvTeaching(c,id);
    case 'wilson': return _mvWilson(c, id);
    case 'mcnemar': return _mvMcnemar(c, id);
    case 'logistic': return _mvLogistic(c, id);
    case 'gee': return _mvGee(c, id);
    case 'pearson': return _mvPearson(c, id);
    case 'exact': return _mvExact(c, id);
    case 'likelihood': return _mvLikelihood(c, id);
    case 'permute': return _mvPermute(c, id);
    case 'rule': return _mvRule(c, id);
    case 'ellipse': return _mvEllipse(c, id);
    case 'hypocycloid': return _mvHypocycloid(c, id);
  }
  return null;
}
function _mnemoVizDraw(el) {
  if (!el || !el.id) return;
  var c = _mvReg[el.id]; if (!c) return;
  var d = _mnemoVizBuild(c, el.id); if (!d) return;
  el.querySelector('.mv-stage').innerHTML = d.stage || '';
  el.querySelector('.mv-controls').innerHTML = d.controls || '';
  el.querySelector('.mv-kpis').innerHTML = d.kpis || '';
  el.querySelector('.mv-note').innerHTML = d.note || '';
}
function _mnemoVizUpdateBody(el) {
  if (!el || !el.id) return;
  var c = _mvReg[el.id]; if (!c) return;
  var d = _mnemoVizBuild(c, el.id); if (!d) return;
  el.querySelector('.mv-stage').innerHTML = d.stage || '';
  el.querySelector('.mv-kpis').innerHTML = d.kpis || '';
  el.querySelector('.mv-note').innerHTML = d.note || '';
}
function _mnemoVizSet(id, key, val) {
  var c = _mvReg[id]; if (!c) return;
  if (key === 'n') c.n = Number(val);
  else if (key === 'p') c.p = Number(val) / 100;
  else if (key === 'x') c.x = Number(val);
  else if (key === 'tab') c.tab = Number(val);
  else if (key === 'h') c.h = Number(val);
  else if (key === 'idx') c.idx = Number(val);
  else if (key === 'a') c.a = Number(val);
  else if (key === 't') c.t = Number(val);
  else if (/^g[0-3]$/.test(key)) { c.counts = c.counts || [80, 70, 60, 50]; c.counts[+key.slice(1)] = Number(val); }
  else if (/^d[0-2]$/.test(key)) { c.ds = c.ds || [4, -4, 4]; c.ds[+key.slice(1)] = Number(val); }
  var el = document.getElementById(id);
  // 拖动 range 时只换图形/读数，保留 input 元素本身，避免鼠标拖动被中途替换。
  if (/^(p|x|a|t|g[0-3]|d[0-2])$/.test(key)) {
    _mnemoVizUpdateBody(el);
    var inputs = el.querySelectorAll('.mv-controls input[type=range]');
    var idx = (key === 'p' || key === 'x' || key === 'a' || key === 't') ? 0 : ((/^g/.test(key) || /^d/.test(key)) ? +key.slice(1) : -1);
    var inp = inputs[idx];
    if (inp) {
      var b = inp.closest('.mv-range') ? inp.closest('.mv-range').querySelector('b') : null;
      if (b) {
        if (key === 'p') b.textContent = Math.round(c.p * 100) + '%';
        else if (key === 'x') b.textContent = Math.round(c.x);
        else if (key === 'a') b.textContent = Number(c.a).toFixed(1);
        else if (key === 't') b.textContent = _mvPiText(c.t);
        else if (/^g/.test(key)) b.textContent = c.counts[+key.slice(1)] + '/100';
        else b.textContent = (c.ds[+key.slice(1)] > 0 ? '+' : '') + c.ds[+key.slice(1)];
      }
    }
  } else {
    _mnemoVizDraw(el);
  }
}
function _mnemoVizToggle(id, key) {
  var c = _mvReg[id]; if (!c) return;
  if (key === 'show') c.show = c.show === false;
  _mnemoVizDraw(document.getElementById(id));
}
function _mnemoVizReset(id) {
  var c = _mvReg[id]; if (!c) return;
  c.counts = [80, 70, 60, 50];
  _mnemoVizDraw(document.getElementById(id));
}
function _mnemoVizPreset(id, ds) {
  var c = _mvReg[id]; if (!c) return;
  c.ds = ds.slice();
  _mnemoVizDraw(document.getElementById(id));
}
function _mnemoVizPermute(id) {
  var c = _mvReg[id]; if (!c) return;
  if (c.permuted) {
    c.a = [19, 14, 9]; c.permuted = false;
  } else if (c.first !== false) {
    c.a = [17, 10, 8]; c.permuted = true; c.first = false;
  } else {
    c.seed = (Number(c.seed) || 1) + 1;
    var totals = [34, 24, 14], a = [];
    for (var i = 0; i < 3; i++) {
      var t = totals[i], lo = Math.max(0, t - 20), hi = Math.min(20, t);
      var r = _mvRng(c.seed * 31 + i * 17);
      a.push(Math.round(lo + (hi - lo) * r));
    }
    c.a = a; c.permuted = true;
  }
  _mnemoVizDraw(document.getElementById(id));
}

// 卡方分布的 1-α 分位数（临界值）：解 P(X^2_df >= x) = α，二分法
function _chi2Crit(df, alpha) {
  var lo = 0, hi = 1;
  while (_chi2SF(hi, df) > alpha && hi < 1e6) hi *= 2;
  for (var k = 0; k < 60; k++) { var mid = (lo + hi) / 2; if (_chi2SF(mid, df) > alpha) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
function _chiParse(body) {
  var cfg;
  try { cfg = JSON.parse(body); } catch (e) { return null; }
  if (!cfg || !Array.isArray(cfg.observed) || !cfg.observed.length) return null;
  var n = cfg.observed.length, labels = Array.isArray(cfg.labels) ? cfg.labels.slice() : [];
  var observed = [], expected = [], i;
  for (i = 0; i < n; i++) {
    var o = Number(cfg.observed[i]);
    if (!isFinite(o) || o < 0) return null;
    observed.push(o);
    var e = (Array.isArray(cfg.expected) && cfg.expected[i] != null) ? Number(cfg.expected[i]) : 0;
    expected.push((isFinite(e) && e > 0) ? e : 0);
  }
  var sumO = observed.reduce(function(s, v) { return s + v; }, 0);
  var defE = sumO > 0 ? Math.round(sumO / n) : 1;
  for (i = 0; i < n; i++) if (!expected[i]) expected[i] = defE;
  while (labels.length < n) labels.push(String.fromCharCode(65 + labels.length));
  return { n: n, labels: labels.slice(0, n), observed: observed, expected: expected };
}
function _chiY(v, scaleMax) {
  var t = Math.max(0, Math.min(1, v / scaleMax));
  return _CHI_VB.base - t * (_CHI_VB.base - _CHI_VB.top);
}
function _chiStats(cid) {
  var s = _chiReg[cid], total = 0, contrib = [], expected = [];
  var sumO = s.observed.reduce(function(a, b) { return a + b; }, 0);
  var sumE = s.expected.reduce(function(a, b) { return a + b; }, 0);
  for (var i = 0; i < s.n; i++) {
    var e = sumE ? sumO * s.expected[i] / sumE : 0;
    var d = s.observed[i] - e, ctr = e ? d * d / e : 0;
    expected.push(e); contrib.push(ctr); total += ctr;
  }
  return { total: total, df: s.n - 1, p: _chi2SF(total, s.n - 1), contrib: contrib, expected: expected };
}
function _chiReadout(cid) {
  var st = _chiStats(cid);
  var pTxt = isFinite(st.p) ? (st.p < 0.0001 ? '&lt;0.0001' : st.p.toPrecision(3)) : '—';
  var crit = _chi2Crit(st.df, 0.05);
  var below = st.total < crit;
  var verdict = (isFinite(st.p) && st.p < 0.05)
    ? '<span class="chi-verdict reject">p &lt; 5%，拒绝原假设</span>'
    : '<span class="chi-verdict ok">p ≥ 5%，不拒绝原假设</span>';
  return '<div class="chi-readout">Pearson X² = <b class="chi-x2">' + st.total.toFixed(2) +
    '</b> · 自由度 df = <b>' + st.df + '</b> · p ≈ <b class="chi-p">' + pTxt + '</b> ' + verdict +
    '<div class="chi-crit">5% 临界值（χ²<sub>' + st.df + '</sub>）= <b>' + crit.toFixed(2) + '</b>，本次统计量 ' +
    (below ? '未超过临界值' : '<b class="chi-over">超过临界值</b>') + '（即' + (below ? '未达 5% 显著' : '达 5% 显著') + '）</div></div>';
}
function _chiWidgetHtml(body) {
  var c = _chiParse(body);
  if (!c) return '<pre class="chi-fail"><code>' + escapeHtml(String(body).trim().slice(0, 400)) + '</code></pre>';
  var cid = 'chi' + (++_chiSeq);
  var scaleMax = Math.max(70, Math.ceil(Math.max.apply(null, c.observed.concat(c.expected)) * 1.5 / 10) * 10);
  _chiReg[cid] = { labels: c.labels, observed: c.observed.slice(), expected: c.expected.slice(), n: c.n, scaleMax: scaleMax };
  var colors = ['#1683ff', '#07c96b', '#a43df0', '#ffbd00'], g = [];
  var st = _chiStats(cid), crit = _chi2Crit(st.df, 0.05);
  var pTxt = st.p < 0.0001 ? '<0.0001' : st.p.toFixed(3);
  g.push('<div class="chi-columns"><div class="chi-left">');
  g.push('<div class="chi-formula">χ² = ∑ (Oᵢ−Eᵢ)² / Eᵢ</div>');
  g.push('<div class="chi-result">χ²(' + st.df + ') = <span class="chi-x2">' + st.total.toFixed(2) + '</span>, &nbsp; p = <span class="chi-p">' + escapeHtml(pTxt) + '</span></div>');
  g.push('<div class="chi-message">' + (st.p < 0.05 ? 'The sample provides evidence that the proportions differ' : 'The sample does not provide enough evidence that the proportions differ') + '</div>');
  for (var i = 0; i < c.n; i++) {
    g.push('<label class="chi-control"><span>Observed ' + escapeHtml(String(c.labels[i])) + '</span><span class="chi-control-value">' + c.observed[i] + '</span><input type="range" min="0" max="' + scaleMax + '" value="' + c.observed[i] + '" aria-label="Observed ' + escapeHtml(String(c.labels[i])) + '" oninput="_chiSet(\'' + cid + '\',' + i + ',this.value)"></label>');
  }
  g.push('</div><div class="chi-right"><div class="chi-categories">');
  for (var j = 0; j < c.n; j++) {
    var color = colors[j % colors.length];
    g.push('<div class="chi-category" style="--chi-color:' + color + '"><div class="chi-category-head"><span class="chi-category-name">' + escapeHtml(String(c.labels[j])) + '</span><span>Contribution <b class="chi-contribution">' + st.contrib[j].toFixed(2) + '</b></span></div>');
    g.push('<div class="chi-category-meta">Observed <span class="chi-observed">' + c.observed[j] + '</span> &nbsp; Expected <span class="chi-expected">' + st.expected[j].toFixed(0) + '</span></div>');
    g.push('<div class="chi-mini-bar"><span class="chi-mini-fill" style="width:' + (c.observed[j] / scaleMax * 100) + '%"></span><span class="chi-expected-marker" style="left:' + (st.expected[j] / scaleMax * 100) + '%"></span></div></div>');
  }
  g.push('</div><div class="chi-total"><span>Total contribution <span class="chi-total-value">' + st.total.toFixed(2) + '</span></span><span class="chi-cutoff-text">' + (st.total < crit ? 'Below' : 'Above') + ' 5% cutoff</span></div>');
  g.push('<div class="chi-total-track">');
  for (var k = 0; k < c.n; k++) g.push('<span class="chi-total-segment" style="width:' + Math.min(100, st.contrib[k] / crit * 100) + '%;background:' + colors[k % colors.length] + '"></span>');
  g.push('<span class="chi-cutoff"></span></div></div></div>');
  return '<div class="chi-widget chi-learning latex-content" data-cid="' + cid + '">' + g.join('') + '</div>';
}
function _chiSet(cid, idx, value) {
  var s = _chiReg[cid];
  if (!s || idx < 0 || idx >= s.n) return;
  s.observed[idx] = Math.max(0, Math.min(s.scaleMax, Number(value) || 0));
  _chiRender(cid);
}
function _chiRender(cid) {
  var s = _chiReg[cid];
  var wrap = document.querySelector('.chi-learning[data-cid="' + cid + '"]');
  if (!s || !wrap) return;
  var st = _chiStats(cid), crit = _chi2Crit(st.df, 0.05);
  wrap.querySelector('.chi-x2').textContent = st.total.toFixed(2);
  wrap.querySelector('.chi-p').textContent = st.p < 0.0001 ? '<0.0001' : st.p.toFixed(3);
  wrap.querySelector('.chi-message').textContent = st.p < 0.05 ? 'The sample provides evidence that the proportions differ' : 'The sample does not provide enough evidence that the proportions differ';
  var controls = wrap.querySelectorAll('.chi-control-value'), cats = wrap.querySelectorAll('.chi-category'), segs = wrap.querySelectorAll('.chi-total-segment');
  for (var i = 0; i < s.n; i++) {
    controls[i].textContent = s.observed[i];
    cats[i].querySelector('.chi-observed').textContent = s.observed[i];
    cats[i].querySelector('.chi-expected').textContent = st.expected[i].toFixed(0);
    cats[i].querySelector('.chi-contribution').textContent = st.contrib[i].toFixed(2);
    cats[i].querySelector('.chi-mini-fill').style.width = s.observed[i] / s.scaleMax * 100 + '%';
    cats[i].querySelector('.chi-expected-marker').style.left = st.expected[i] / s.scaleMax * 100 + '%';
    segs[i].style.width = Math.min(100, st.contrib[i] / crit * 100) + '%';
  }
  wrap.querySelector('.chi-total-value').textContent = st.total.toFixed(2);
  wrap.querySelector('.chi-cutoff-text').textContent = (st.total < crit ? 'Below' : 'Above') + ' 5% cutoff';
}

// —— Markdown + 公式渲染（LaTeX 模式的长字段：内容/证明、描述、解答）——
// 做法：先把公式片段抽成占位符 → 转义整段文本 → 按 Markdown 渲染块级/行内 → 再把占位符还原成 KaTeX。
// 这样 Markdown（**加粗**、# 标题、表格、列表、代码、引用）与公式都能正确渲染，且不会互相破坏。
function _attrEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// 左图右文卡片：::: imgcard file=xxx.jpg w=132 h=99 side=left fit=cover
// ...Markdown/公式...
// :::
// 用于「分享导入」把原分享页里「左图 + 右文」的来源卡片按原排布还原。
function _imgCardHtml(attrs, body, ctx) {
  var a = {};
  String(attrs || '').replace(/([A-Za-z_]+)\s*=\s*("([^"]*)"|'([^']*)'|[^\s]+)/g,
    function(_, k, q, v1, v2) {
      // q 是引号包着的原始值；v1/v2 是双/单引号内的内容；无引号时用 q
      a[k.toLowerCase()] = (v1 !== undefined) ? v1 : (v2 !== undefined ? v2 : q);
    });
  var file = a.file || '';
  if (!/^[A-Za-z0-9._-]+\.(?:png|jpe?g|gif|webp)$/i.test(file)) file = '';
  var w = parseInt(a.w, 10); if (!isFinite(w) || w < 40) w = 160; if (w > 800) w = 800;
  var h = parseInt(a.h, 10); if (!isFinite(h) || h < 30) h = 0; if (h > 800) h = 800;
  var side = (a.side === 'right') ? 'right' : 'left';
  var fit = (a.fit === 'contain') ? 'contain' : 'cover';
  var style = 'width:' + w + 'px;' + (h ? 'height:' + h + 'px;object-fit:' + fit + ';' : 'height:auto;');
  var img = file ? '<img class="latex-inline-img" src="' + (window.MNEMO_IMG_BASE || '../images/') + file + '" alt="' +
    _attrEsc(a.alt || '') + '" style="' + style + '" loading="lazy" decoding="async">' : '';
  var bodyHtml = '';
  try { bodyHtml = _renderLatexDoc(body, ctx); } catch (e) { bodyHtml = '<div class="latex-content latex-doc">' + escapeHtml(body) + '</div>'; }
  return '<div class="latex-img-card side-' + side + '">' +
    (img ? '<div class="latex-img-card-media">' + img + '</div>' : '') +
    '<div class="latex-img-card-body">' + bodyHtml + '</div>' +
  '</div>';
}

function _fisherSvg(type, v) {
  var s = '<svg viewBox="0 0 340 210" role="img" aria-label="随滑块变化的统计几何图">';
  var t = function(x,y,label,color,size) { return '<text x="'+x+'" y="'+y+'" fill="'+(color||'#374151')+'" font-size="'+(size||12)+'">'+label+'</text>'; };
  if (type === 'normal') {
    s += '<path d="M30 12V175H325" fill="none" stroke="#777"/>';
    for (var g=0;g<5;g++) s += '<path d="M30 '+(175-g*38)+'H325" stroke="#ddd"/>';
    [0,1].forEach(function(mu,j){ var d=''; for(var i=0;i<=240;i++){var x=-8+17*i/240, y=Math.exp(-Math.pow(x-mu,2)/(2*v*v))/(Math.sqrt(2*Math.PI)*v);d+=(i?'L':'M')+(30+(x+8)*295/17).toFixed(2)+' '+(175-y*190).toFixed(2);}s+='<path d="'+d+'" fill="none" stroke="'+(j?'#d97706':'#3276c5')+'" stroke-width="2.5"/>'; });
    [-8,-4,0,4,8].forEach(function(x){
      var tick=30+(x+8)*295/17;
      s+='<path d="M'+tick+' 175v5" stroke="#777"/><text x="'+tick+'" y="197" text-anchor="middle" font-size="12" fill="#374151">'+x+'</text>';
    });
  } else if (type === 'metric') {
    s+='<path d="M15 105H160M87 25V185M180 105H325M252 25V185" stroke="#aaa"/>';
    s+='<circle cx="87" cy="105" r="65" fill="#3276c5" fill-opacity=".1" stroke="#3276c5" stroke-width="2"/>';
    s+='<ellipse cx="252" cy="105" rx="'+(65/Math.sqrt(v))+'" ry="65" fill="#d97706" fill-opacity=".12" stroke="#d97706" stroke-width="2"/>';
    s+=t(50,17,'欧氏度量')+t(214,17,'一般度量')+t(42,204,'dx² + dy² = 1')+t(207,204,v+'dx² + dy² = 1');
  } else if (type === 'bernoulli') {
    var q=2*Math.asin(Math.sqrt(v));
    s+=t(115,18,'原始概率坐标 p',null,14)+'<path d="M25 45H315M25 145H315" stroke="#555"/>';
    for(var k=0;k<=10;k++){var a=k/10,b=2*Math.asin(Math.sqrt(a))/Math.PI;s+='<path d="M'+(25+290*a)+' 48L'+(25+290*b)+' 142" stroke="#bbb" stroke-dasharray="3 3"/>';}
    s+='<path d="M'+(25+290*v)+' 45L'+(25+290*q/Math.PI)+' 145" stroke="#3276c5" stroke-width="3"/>';
    s+='<circle cx="'+(25+290*v)+'" cy="45" r="5" fill="#3276c5"/><circle cx="'+(25+290*q/Math.PI)+'" cy="145" r="5" fill="#3276c5"/>';
    s+=t(20,36,'0')+t(310,36,'1')+t(20,163,'0')+t(310,163,'π')+t(110,192,'统计长度坐标 q',null,14);
  } else if (type === 'gradient') {
    var a=v*Math.PI/180, nx=-Math.cos(a),ny=Math.sin(a),den=Math.sqrt(nx*nx/9+ny*ny), gx=170+85*nx,gy=105+85*ny, hx=170+90*nx/9/den,hy=105+90*ny/den;
    s+='<path d="M25 105H320M170 10V200" stroke="#bbb"/><circle cx="170" cy="105" r="90" fill="none" stroke="#aaa" stroke-dasharray="5 4"/><ellipse cx="170" cy="105" rx="30" ry="90" fill="#3276c5" fill-opacity=".1" stroke="#3276c5" stroke-width="2"/>';
    s+='<path d="M170 105L'+gx+' '+gy+'" stroke="#d97706" stroke-width="3"/><path d="M170 105L'+hx+' '+hy+'" stroke="#15966b" stroke-width="3"/><circle cx="170" cy="105" r="4"/>';
    s+=t(208,25,'KL 约束椭圆')+t(305,123,'θ₁')+t(178,14,'θ₂');
  }
  return s+'</svg>';
}
function _fisherSet(input) {
  var root=input.closest('.fisher-widget'), type=root.getAttribute('data-type'),v=Number(input.value);
  root.querySelector('.fisher-graphic').innerHTML=_fisherSvg(type,v);
  root.querySelector('.fisher-value').textContent=type==='normal'?v.toFixed(1):type==='bernoulli'?v.toFixed(2):type==='gradient'?v+'°':String(v);
  var extra=root.querySelector('.fisher-extra');
  if(type==='normal') extra.textContent='参数欧氏距离 1.000 · KL 散度 '+(1/(2*v*v)).toFixed(3);
  if(type==='metric') extra.textContent='一般度量：'+v+'dx² + dy² = 1';
  if(type==='bernoulli') extra.textContent='变换后的坐标 q = '+(2*Math.asin(Math.sqrt(v))).toFixed(4);
  if(type==='gradient') extra.textContent='橙色：普通负梯度 · 绿色：自然梯度方向';
}
function _fisherWidgetHtml(body) {
  var c; try { c=JSON.parse(body); } catch(e) { return '<pre>'+escapeHtml(body)+'</pre>'; }
  if (c.type === 'bernoulli_local_length') return _bernoulliLocalLengthHtml(c);
  if (c.type === 'bernoulli_kl') return _bernoulliKlHtml(c);
  if (c.type === 'geodesic_compare') return _fisherCompareHtml(c);
  if (c.type === 'geodesic') return _fisherGeodesicHtml(c);
  var specs={normal:['标准差 σ',.5,3,.1,1],metric:['x 方向的度量权重',1,9,1,4],bernoulli:['概率 p',.01,.99,.01,.15],gradient:['梯度方向角',5,85,1,40]};
  var z=specs[c.type]; if(!z)return '';
  var v=Number(c.initial);if(!isFinite(v)||v<z[1]||v>z[2])v=z[4];
  var display=c.type==='normal'?v.toFixed(1):c.type==='bernoulli'?v.toFixed(2):c.type==='gradient'?v+'°':String(v);
  var extra=c.type==='normal'?'参数欧氏距离 1.000 · KL 散度 '+(1/(2*v*v)).toFixed(3):c.type==='metric'?'一般度量：'+v+'dx² + dy² = 1':c.type==='bernoulli'?'变换后的坐标 q = '+(2*Math.asin(Math.sqrt(v))).toFixed(4):'橙色：普通负梯度 · 绿色：自然梯度方向';
  return '<div class="fisher-widget" data-type="'+c.type+'"><div class="fisher-graphic">'+_fisherSvg(c.type,v)+'</div><label>'+z[0]+' <strong class="fisher-value">'+display+'</strong><input aria-label="'+z[0]+'" type="range" min="'+z[1]+'" max="'+z[2]+'" step="'+z[3]+'" value="'+v+'" oninput="_fisherSet(this)"></label><div class="fisher-extra">'+extra+'</div></div>';
}
function _bernoulliLocalLengthUpdate(input) {
  var root=input.closest('.fisher-widget'), p=Number(input.value), ds=.001/Math.sqrt(p*(1-p));
  root.querySelector('.fisher-value').textContent=p.toFixed(2);
  root.querySelector('.fisher-extra').textContent='固定坐标变化 dp = 0.001　局部统计长度 ds = '+ds.toFixed(5);
  var x=25+290*p;
  root.querySelector('.fisher-graphic').innerHTML='<svg viewBox="0 0 340 145" role="img" aria-label="概率位置与局部统计长度">'+
    '<path d="M25 40H315M25 95H315" stroke="currentColor" opacity=".5"/>'+
    Array.from({length:11},function(_,i){var tx=25+29*i;return '<path d="M'+tx+' 33v14" stroke="currentColor" opacity=".5"/>';}).join('')+
    '<path d="M'+x+' 45L170 83" stroke="#3276c5" stroke-dasharray="4 4"/>'+
    '<circle cx="'+x+'" cy="40" r="5" fill="#3276c5"/>'+
    '<rect x="125" y="85" width="90" height="20" rx="5" fill="#3276c5" fill-opacity=".2" stroke="#3276c5"/>'+
    '<text x="24" y="23" font-size="11">0</text><text x="162" y="23" font-size="11">0.5</text><text x="306" y="23" font-size="11">1</text>'+
    '<text x="80" y="130" font-size="13">相同 dp 对应的局部统计长度</text></svg>';
}
function _bernoulliLocalLengthHtml(c) {
  var v=Number(c.initial); if(!isFinite(v)||v<.01||v>.99)v=.1;
  var s='<div class="fisher-widget"><div class="fisher-graphic"></div><label>当前位置 p <strong class="fisher-value"></strong><input aria-label="当前位置 p" type="range" min="0.01" max="0.99" step="0.01" value="'+v+'" oninput="_bernoulliLocalLengthUpdate(this)"></label><div class="fisher-extra"></div></div>';
  setTimeout(function(){document.querySelectorAll('.fisher-widget input[aria-label="当前位置 p"]').forEach(_bernoulliLocalLengthUpdate)},0);return s;
}
function _bernoulliKlValue(a,b) { return a*Math.log(a/b)+(1-a)*Math.log((1-a)/(1-b)); }
function _bernoulliKlSvg(v,color) {
  return '<svg viewBox="0 0 150 110" role="img" aria-label="伯努利分布柱状图">' +
    '<path d="M12 90H140" stroke="currentColor" opacity=".4"/>' +
    [1-v,v].map(function(prob,i){var x=i?90:29;return '<rect x="'+x+'" y="'+(90-75*prob)+'" width="32" height="'+(75*prob)+'" fill="'+color+'" rx="2"/><text x="'+(x+16)+'" y="'+(84-75*prob)+'" text-anchor="middle" font-size="11">'+prob.toFixed(2)+'</text><text x="'+(x+16)+'" y="105" text-anchor="middle" font-size="12">'+i+'</text>';}).join('')+'</svg>';
}
function _bernoulliKlUpdate(input) {
  var root=input.closest('.bernoulli-kl'), p=Number(root.querySelector('.bk-p input').value),q=Number(root.querySelector('.bk-q input').value);
  ['p','q'].forEach(function(k){var v=k==='p'?p:q,el=root.querySelector('.bk-'+k);el.querySelector('.bk-graphic').innerHTML=_bernoulliKlSvg(v,k==='p'?'#3276c5':'#d97706');el.querySelector('.bk-value').textContent=k+' = '+v.toFixed(2);});
  var pq=_bernoulliKlValue(p,q),qp=_bernoulliKlValue(q,p);
  root.querySelector('.bk-pq').textContent=pq.toFixed(4);root.querySelector('.bk-qp').textContent=qp.toFixed(4);
  root.querySelector('.bk-pq-bar').style.width=Math.min(100,pq/4.6*100)+'%';root.querySelector('.bk-qp-bar').style.width=Math.min(100,qp/4.6*100)+'%';
}
function _bernoulliKlHtml(c) {
  var p=Number(c.p),q=Number(c.q);if(!isFinite(p)||p<.01||p>.99)p=.1;if(!isFinite(q)||q<.01||q>.99)q=.5;
  var s='<div class="bernoulli-kl" style="max-width:760px;margin:16px auto;padding:16px;border:1px solid #ddd;border-radius:14px">';
  s+='<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">';
  [['p',p,'P'],['q',q,'Q']].forEach(function(z){s+='<div class="bk-'+z[0]+'" style="min-width:0;text-align:center"><strong>分布 '+z[2]+'</strong><div class="bk-graphic"></div><span class="bk-value"></span><input style="width:100%;accent-color:'+(z[0]==='p'?'#3276c5':'#d97706')+'" aria-label="'+z[0]+'" type="range" min="0.01" max="0.99" step="0.01" value="'+z[1]+'" oninput="_bernoulliKlUpdate(this)"></div>';});
  s+='</div><hr><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px"><div>KL(P‖Q)<br><strong class="bk-pq" style="color:#3276c5"></strong><div style="height:8px;background:#eee;border-radius:8px"><div class="bk-pq-bar" style="height:8px;background:#3276c5"></div></div></div><div>KL(Q‖P)<br><strong class="bk-qp" style="color:#d97706"></strong><div style="height:8px;background:#eee;border-radius:8px"><div class="bk-qp-bar" style="height:8px;background:#d97706"></div></div></div></div><small>拖动参数，观察同样两个概率分布交换顺序后，KL 散度如何变化。</small></div>';
  setTimeout(function(){document.querySelectorAll('.bernoulli-kl').forEach(function(el){_bernoulliKlUpdate(el.querySelector('input'))})},0);return s;
}
function _fisherCompareUpdate(input) {
  var root=input.closest('.fisher-compare'), h=Number(input.value);
  root.querySelector('.fc-height').textContent=h.toFixed(1);
  root.querySelector('.fc-detour').textContent=(Math.SQRT2*(2*Math.log(h)+4/h)).toFixed(4);
  root.querySelector('.fc-detour-bar').style.width=(Math.SQRT2*(2*Math.log(h)+4/h)/7*100)+'%';
  var y=195-40*h;
  root.querySelector('.fc-path').setAttribute('d','M65 155V'+y+'H285V155');
  // Keep the height label above both the detour and the geodesic.
  root.querySelector('.fc-label').setAttribute('y',Math.min(y,195-40*Math.sqrt(5))-10);
  root.querySelector('.fc-label').textContent='v = '+h.toFixed(1);
}
function _fisherCompareHtml(c) {
  var h=Number(c.initial);if(!isFinite(h)||h<1||h>4)h=2;
  var s='<div class="fisher-compare" style="border:1px solid #ddd;border-radius:14px;padding:16px;max-width:760px">';
  s+='<svg viewBox="0 0 340 220" style="width:100%" role="img" aria-label="三条路径的统计长度比较">';
  for(var v=1;v<=4;v++)s+='<path d="M35 '+(195-v*40)+'H315" stroke="currentColor" opacity=".12" stroke-dasharray="4 4"/><text x="26" y="'+(199-v*40)+'" text-anchor="end" font-size="11">'+v+'</text>';
  s+='<path d="M35 15V195H320" stroke="currentColor" opacity=".6" fill="none"/><path d="M65 155H285" stroke="#d97706" stroke-width="2.5" stroke-dasharray="5 4"/><path class="fc-path" fill="none" stroke="#3276c5" stroke-width="2.5"/>';
  var d='';for(var i=0;i<=100;i++){var x=-2+4*i/100;d+=(i?'L':'M')+(175+x*55).toFixed(2)+' '+(195-40*Math.sqrt(5-x*x)).toFixed(2);}s+='<path d="'+d+'" stroke="#15966b" stroke-width="3" fill="none"/><circle cx="65" cy="155" r="4.5"/><circle cx="285" cy="155" r="4.5"/><text x="65" y="174" font-size="12" text-anchor="middle">A (0,1)</text><text x="285" y="174" font-size="12" text-anchor="middle">B (4,1)</text><text class="fc-label" x="175" font-size="12" text-anchor="middle" fill="#3276c5"></text><text x="325" y="208">u</text><text x="21" y="12">v</text></svg>';
  s+='<label>绕行高度 v <strong class="fc-height"></strong><input style="width:100%" aria-label="绕行高度 v" type="range" min="1" max="4" step="0.1" value="'+h+'" oninput="_fisherCompareUpdate(this)"></label>';
  [['直接横向移动','#d97706','5.6569',80.81],['先上升、横移、再下降','#3276c5','',0],['真正的测地线','#15966b','4.0832',58.33]].forEach(function(a,j){s+='<p style="margin:8px 0 3px;color:'+a[1]+'">● '+a[0]+' <strong style="float:right"'+(j===1?' class="fc-detour"':'')+'>'+a[2]+'</strong></p><div style="height:7px;background:#eee;border-radius:8px"><div '+(j===1?'class="fc-detour-bar" ':'')+'style="height:7px;width:'+a[3]+'%;background:'+a[1]+';border-radius:8px"></div></div>';});
  s+='<small>拖动高度，观察三条路径的统计长度。绿色圆弧是真正的最短路径。</small></div>';
  setTimeout(function(){document.querySelectorAll('.fisher-compare').forEach(function(el){_fisherCompareUpdate(el.querySelector('input'))})},0);return s;
}
function _fisherGeodesicUpdate(input) {
  var root = input.closest('.fisher-geodesic'), sliders = root.querySelectorAll('input[type="range"]');
  var h = Number(sliders[0].value), w = Number(sliders[1].value), R = Math.hypot(h,w/2);
  root.querySelector('.fg-height').textContent=h.toFixed(2);
  root.querySelector('.fg-width').textContent=w.toFixed(2);
  root.querySelector('.fg-straight').textContent=(Math.SQRT2*w/h).toFixed(3);
  root.querySelector('.fg-arc').textContent=(2*Math.SQRT2*Math.asinh(w/(2*h))).toFixed(3);
  var left=175-24*w, right=175+24*w, y=228-48*h, d='';
  for(var i=0;i<=120;i++){var x=-w/2+w*i/120;d+=(i?'L':'M')+(175+48*x).toFixed(2)+' '+(228-48*Math.sqrt(Math.max(0,R*R-x*x))).toFixed(2);}
  root.querySelector('.fg-arc-path').setAttribute('d',d);
  root.querySelector('.fg-line').setAttribute('d','M'+left+' '+y+'H'+right);
  root.querySelector('.fg-a').setAttribute('cx',left);root.querySelector('.fg-b').setAttribute('cx',right);
  root.querySelector('.fg-a-label').setAttribute('x',left);root.querySelector('.fg-b-label').setAttribute('x',right);
  root.querySelector('.fg-a-label').setAttribute('y',y+18);root.querySelector('.fg-b-label').setAttribute('y',y+18);
  root.querySelector('.fg-a').setAttribute('cy',y);root.querySelector('.fg-b').setAttribute('cy',y);
  root.querySelector('.fg-top').setAttribute('cy',228-48*R);
  root.querySelector('.fg-top-label').setAttribute('y',215-48*R);
}
function _fisherGeodesicHtml(c) {
  var h=Number(c.height),w=Number(c.width);
  if(!isFinite(h)||h<.25||h>2.5)h=1;
  if(!isFinite(w)||w<.5||w>5)w=4;
  var s='<div class="fisher-geodesic" style="border:1px solid #ddd;border-radius:14px;padding:16px;max-width:760px">';
  s+='<svg viewBox="0 0 340 260" style="width:100%;max-height:520px" role="img" aria-label="随标准差和横向距离变化的测地线">';
  for(var g=.5;g<=4;g+=.5){s+='<rect x="30" y="'+(228-g*48)+'" width="290" height="24" fill="#3276c5" opacity="'+(.025+.08/g)+'"/><path d="M30 '+(228-g*48)+'H320" stroke="#aaa" opacity=".35"/><text x="24" y="'+(232-g*48)+'" font-size="10" text-anchor="end">'+g+'</text>';}
  s+='<path d="M30 15V228H325" fill="none" stroke="#555"/><path class="fg-line" fill="none" stroke="#d97706" stroke-width="2.5" stroke-dasharray="5 4"/><path class="fg-arc-path" fill="none" stroke="#15966b" stroke-width="3"/><circle class="fg-a" r="4.5"/><circle class="fg-b" r="4.5"/><text class="fg-a-label" text-anchor="middle" font-size="12">A</text><text class="fg-b-label" text-anchor="middle" font-size="12">B</text><circle class="fg-top" r="3" fill="#15966b"/><text class="fg-top-label" x="175" text-anchor="middle" font-size="12" fill="#15966b">测地线</text><text x="330" y="246">u</text><text x="16" y="14">v</text><text x="175" y="249" text-anchor="middle" font-size="11">v=0 为边界，不属于空间</text></svg>';
  s+='<p style="text-align:center"><span style="color:#d97706">●</span> 直接走直线　<span style="color:#15966b">●</span> 真正的最短路径</p>';
  s+='<label>两个分布的标准差 v <strong class="fg-height"></strong><input style="width:100%" type="range" min="0.25" max="2.5" step="0.25" value="'+h+'" oninput="_fisherGeodesicUpdate(this)"></label>';
  s+='<label>两点的横向坐标差 <strong class="fg-width"></strong><input style="width:100%" type="range" min="0.5" max="5" step="0.25" value="'+w+'" oninput="_fisherGeodesicUpdate(this)"></label>';
  s+='<p>直线路径的统计长度 <strong class="fg-straight" style="color:#d97706"></strong>　测地线的统计长度 <strong class="fg-arc" style="color:#15966b"></strong></p>';
  s+='<small>调整两点的位置，观察为什么看起来更长的圆弧，反而具有更短的统计长度。</small></div>';
  setTimeout(function(){document.querySelectorAll('.fisher-geodesic').forEach(function(el){_fisherGeodesicUpdate(el.querySelector('input'))})},0);
  return s;
}
function _renderLatexDoc(text, ctx) {
  var raw = _decodeHtmlEntities(_normalizeLatexDelims(text));
  var _mnemoStats_ = [];
  raw = raw.replace(/```mnemo-stat[^\n]*\n([\s\S]*?)```/g, function(_, body) {
    var i = _mnemoStats_.length; _mnemoStats_.push(body); return '\u0002s' + i + '\u0002';
  });
  var _chiDist_ = [];
  raw = raw.replace(/```chi-distribution[^\n]*\n([\s\S]*?)```/g, function(_, body) {
    var i = _chiDist_.length; _chiDist_.push(body); return '\u0002d' + i + '\u0002';
  });
  var _fisher_ = [];
  raw = raw.replace(/```fisher-interactive[^\n]*\n([\s\S]*?)```/g, function(_, body) {
    var i = _fisher_.length; _fisher_.push(body); return '\u0002f' + i + '\u0002';
  });
  // 声明式统计演示卡：```mnemo-viz {json}```
  var _viz_ = [];
  raw = raw.replace(/```mnemo-viz[^\n]*\n([\s\S]*?)```/g, function(_, body) {
    var i = _viz_.length; _viz_.push(body); return '\u0002v' + i + '\u0002';
  });
  // 交互部件：```chisquare {json}``` → 抽成占位符，渲染时还原成可拖动的卡方小部件。
  var _w_ = [];
  raw = raw.replace(/```chisquare[^\n]*\n([\s\S]*?)```/g, function(_, body) {
    var i = _w_.length; _w_.push(body); return '\u0002w' + i + '\u0002';
  });
  // 左图右文卡片：先抽成占位符，避免内部的 Markdown/公式被整段解析逻辑误处理。
  var _cards_ = [];
  raw = raw.replace(/^::: imgcard[ \t]*([^\n]*)\n([\s\S]*?)\n:::[ \t]*$/gm, function(_, attrs, body) {
    var i = _cards_.length; _cards_.push({ attrs: attrs, body: body }); return '\u0002c' + i + '\u0002';
  });
  function _restoreWidgets(html) {
    html = html.replace(/<p>\s*\u0002s(\d+)\u0002\s*<\/p>/g, function(_, n) { return _mnemoStatHtml(_mnemoStats_[+n]); });
    html = html.replace(/\u0002s(\d+)\u0002/g, function(_, n) { return _mnemoStatHtml(_mnemoStats_[+n]); });
    html = html.replace(/<p>\s*\u0002d(\d+)\u0002\s*<\/p>/g, function(_, n) { return _chiDistributionHtml(_chiDist_[+n]); });
    html = html.replace(/\u0002d(\d+)\u0002/g, function(_, n) { return _chiDistributionHtml(_chiDist_[+n]); });
    html = html.replace(/<p>\s*\u0002f(\d+)\u0002\s*<\/p>/g, function(_, n) { return _fisherWidgetHtml(_fisher_[+n]); });
    html = html.replace(/\u0002f(\d+)\u0002/g, function(_, n) { return _fisherWidgetHtml(_fisher_[+n]); });
    html = html.replace(/<p>\s*\u0002v(\d+)\u0002\s*<\/p>/g, function(_, n) { return _mnemoVizHtml(_viz_[+n]); });
    html = html.replace(/\u0002v(\d+)\u0002/g, function(_, n) { return _mnemoVizHtml(_viz_[+n]); });
    html = html.replace(/<p>\s*\u0002w(\d+)\u0002\s*<\/p>/g, function(_, n) { var b = _w_[+n]; return b != null ? _chiWidgetHtml(b) : ''; });
    return html.replace(/\u0002w(\d+)\u0002/g, function(_, n) { var b = _w_[+n]; return b != null ? _chiWidgetHtml(b) : ''; });
  }
  function _restoreCards(html) {
    html = html.replace(/<p>\s*\u0002c(\d+)\u0002\s*<\/p>/g, function(_, n) {
      var c = _cards_[+n]; return c ? _imgCardHtml(c.attrs, c.body, ctx) : '';
    });
    return html.replace(/\u0002c(\d+)\u0002/g, function(_, n) {
      var c = _cards_[+n]; return c ? _imgCardHtml(c.attrs, c.body, ctx) : '';
    });
  }
  function _restoreAll(html) { return _restoreCards(_restoreWidgets(html)); }
  if (typeof katex === 'undefined') return '<div class="latex-content latex-doc">' + _restoreAll(escapeHtml(raw)) + '</div>';
  // 整段是纯公式（没有 $ 定界符、无中文/全角标点、含 \ ^ _ { }）→ 整体当独立公式渲染。
  // 修复「裸写 D_KL(p_θ∥p_θ+h) 不渲染」：用户常把公式直接贴进内容/解答，不加 $ 定界符。
  var _CJK_RE = /[\u3400-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;
  if (!/\$|\\\(|\\\[/.test(raw) && !_CJK_RE.test(raw) && /[\\^_{}]/.test(raw)) {
    try { return '<div class="latex-content latex-doc">' + _restoreAll(katex.renderToString(_forceLimits(raw), { displayMode: true, throwOnError: false, output: 'html' })) + '</div>'; }
    catch (e) { return '<div class="latex-content latex-doc">' + _restoreAll(escapeHtml(raw)) + '</div>'; }
  }
  // 逐行兜底：在一段中文里夹了「裸写公式的独立行」（如 D_KL(p_θ∥p_θ+h)=...）时，
  // 单独把这种行包成 $...$ 行内公式（与 _latexHtml 共用同一 helper）。
  raw = _wrapBareFormulaLines(raw);
  var stash = [];
  function stash_add(tex, disp) {
    var i = stash.length;
    stash.push({ tex: tex, disp: disp });
    return '\u0001m' + i + 'z\u0001';
  }
  var s = raw;
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, function(_, t) { return stash_add(t, true); });
  s = s.replace(/\\\[([\s\S]+?)\\\]/g, function(_, t) { return stash_add(t, true); });
  s = s.replace(/\\\(([\s\S]+?)\\\)/g, function(_, t) { return stash_add(t, false); });
  s = s.replace(/\$([^$\n]+?)\$/g, function(_, t) { return stash_add(t, false); });
  var html = _mdToHtml(s, ctx);
  html = html.replace(/\u0001m(\d+)z\u0001/g, function(_, n) {
    var item = stash[+n];
    if (!item) return '';
    try { return katex.renderToString(_forceLimits(item.tex), { displayMode: item.disp, throwOnError: false, output: 'html' }); }
    catch (e) { return escapeHtml(item.tex); }
  });
  return '<div class="latex-content latex-doc">' + _restoreAll(html) + '</div>';
}

// 标题文字：普通版的 title 在 LaTeX 版的对应栏（latexTitleText；旧数据回退 latexOutline）。
// 只在「标题部分当前视图=LaTeX」且有内容时显示；渲染在题干/定理「上方」。纯展示，不改数据。
function _latexOutlineHtml(rec, compact) {
  if (!rec || _partViewMode(rec, 'title') !== 'latex') return '';
  // latexOutline 是旧「提纲」字段，现在只作「手写标题」的最后回退：
  // 普通标题/专业标题任一存在时，它不再单独占一块；只有它自己时才显示为标题（无标题头）。
  var _kind = _recordKind(rec);
  var _proTitle = _kind === 'problem' ? rec.latexQuestion : (_kind === 'method' ? rec.latexName : rec.latexTitle);
  var _normalTitle = _kind === 'problem' ? rec.question : (_kind === 'method' ? rec.name : rec.title);
  if (_latexHas(_proTitle) || _latexHas(_normalTitle)) return '';
  var s = rec.latexOutline;
  if (!_latexHas(s) && _latexHas(rec.latexTitleText)) {
    if (!_codexSameText(rec.latexTitleText, _normalTitle)) s = rec.latexTitleText;
  }
  if (!_latexHas(s)) return '';
  return '<div class="latex-own-outline">' +
    _renderLatexDoc(String(s), { rec: rec, type: _kind }) +
  '</div>';
}

// 「要点总结」：用户在 LaTeX 模式下手写的总结（latexSummary），原样渲染在正文/答案「前面」。
// 只在「答案部分当前视图=LaTeX」且有内容时显示；纯展示，不改任何数据。
function _latexSummaryHtml(rec) {
  if (!rec || _partViewMode(rec, 'answer') !== 'latex') return '';
  var s = rec.latexSummary;
  if (!_latexHas(s)) return '';
  return '<div class="latex-own-summary">' +
    '<div class="latex-own-summary-head">要点总结</div>' +
    _renderLatexDoc(String(s), { rec: rec, type: _recordKind(rec) }) +
  '</div>';
}

function _titleSummaryHtml(rec) {
  if (!rec) return '';
  var f = _fieldHtml(rec, 'titleSummary', 'latexTitleSummary', true, 'title');
  if (!f.has) return '';
  return '<div class="latex-own-title-summary" style="font-size:13px;color:#475569;background:#f8fafc;border-left:3px solid #c7d2fe;border-radius:6px;padding:6px 10px;margin:6px 0;">' +
    f.html + '</div>';
}
function _mdIsBlockStart(lines, i) {
  var ln = lines[i];
  if (/^::: (?:align-right|align-center|center-box|box|size-small|size-large|size-xlarge)\s*$/.test(ln)) return true;
  if (/^\s*$/.test(ln)) return true;
  if (/^\s*```/.test(ln)) return true;
  if (/^#{1,6}\s+/.test(ln)) return true;
  if (/^\s*>\s?/.test(ln)) return true;
  if (/^\s*([-*+])\s+/.test(ln)) return true;
  if (/^\s*\d+[.)]\s+/.test(ln)) return true;
  if (/^\s*([-*_])\s*\1\s*\1/.test(ln)) return true;
  if (ln.indexOf('|') !== -1 && i + 1 < lines.length &&
      lines[i + 1].indexOf('|') !== -1 && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) return true;
  return false;
}

function _mdTable(rows, inlineFn) {
  function cells(r) {
    var t = r.trim().replace(/^\|/, '').replace(/\|$/, '');
    return t.split('|').map(function(c) { return c.trim(); });
  }
  var header = cells(rows[0]);
  var body = rows.slice(2).map(cells);  // rows[1] 是分隔行
  var h = '<table><thead><tr>' + header.map(function(c) { return '<th>' + inlineFn(c) + '</th>'; }).join('') + '</tr></thead><tbody>';
  h += body.map(function(r) {
    return '<tr>' + r.map(function(c) { return '<td>' + inlineFn(c) + '</td>'; }).join('') + '</tr>';
  }).join('');
  return h + '</tbody></table>';
}

function _mdToHtml(src, ctx) {
  var lines = String(src).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  var out = [];
  var i = 0;
  function inline(t) {
    return _mdInlineHtml(escapeHtml(t), ctx);
  }
  while (i < lines.length) {
    var line = lines[i];
    if (/^\s*$/.test(line)) { i++; continue; }
    // 受控的对齐块。内容仍经过 Markdown 转义与 KaTeX 渲染，不接受任意 HTML。
    var align = line.match(/^::: (align-right|align-center|center-box|box|size-small|size-large|size-xlarge)\s*$/);
    if (align) {
      var abuf = []; i++;
      while (i < lines.length && !/^:::\s*$/.test(lines[i])) { abuf.push(lines[i]); i++; }
      if (i < lines.length) i++;
      var cls = align[1];
      var style = cls === 'align-right' ? 'text-align:right' : 'text-align:center';
      var inner = _mdToHtml(abuf.join('\n'), ctx);
      if (cls === 'center-box') inner = '<div style="display:inline-block;width:max-content;max-width:100%;border:1px solid currentColor;padding:0.12em 0.4em">' + inner + '</div>';
      if (cls === 'align-right') inner = '<div style="display:inline-block;max-width:100%;background:#f3f4f6;border-radius:999px;padding:0.35em 0.8em">' + inner + '</div>';
      out.push('<div class="latex-' + cls + '" style="' + style + '">' + inner + '</div>');
      continue;
    }
    // 围栏代码块
    if (/^\s*```/.test(line)) {
      var buf = []; i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) { buf.push(lines[i]); i++; }
      i++;
      out.push('<pre><code>' + escapeHtml(buf.join('\n')) + '</code></pre>');
      continue;
    }
    // 标题
    var hm = line.match(/^(#{1,6})\s+(.*)$/);
    if (hm) { var lv = hm[1].length; out.push('<h' + lv + '>' + inline(hm[2]) + '</h' + lv + '>'); i++; continue; }
    // 分隔线
    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) { out.push('<hr>'); i++; continue; }
    // 引用
    if (/^\s*>\s?/.test(line)) {
      var qbuf = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) { qbuf.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
      out.push('<blockquote>' + _mdToHtml(qbuf.join('\n')) + '</blockquote>');
      continue;
    }
    // 表格：当前行含 | 且下一行是分隔行
    if (line.indexOf('|') !== -1 && i + 1 < lines.length &&
        lines[i + 1].indexOf('|') !== -1 && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      var tbl = [];
      while (i < lines.length && lines[i].indexOf('|') !== -1 && !/^\s*$/.test(lines[i])) { tbl.push(lines[i]); i++; }
      out.push(_mdTable(tbl, inline));
      continue;
    }
    // 无序列表
    if (/^\s*([-*+])\s+/.test(line)) {
      var ul = [];
      while (i < lines.length && /^\s*([-*+])\s+/.test(lines[i])) { ul.push(lines[i].replace(/^\s*[-*+]\s+/, '')); i++; }
      out.push('<ul>' + ul.map(function(x) { return '<li>' + inline(x) + '</li>'; }).join('') + '</ul>');
      continue;
    }
    // 有序列表
    if (/^\s*\d+[.)]\s+/.test(line)) {
      var ol = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { ol.push(lines[i].replace(/^\s*\d+[.)]\s+/, '')); i++; }
      out.push('<ol>' + ol.map(function(x) { return '<li>' + inline(x) + '</li>'; }).join('') + '</ol>');
      continue;
    }
    // 段落：收集到下一个块级开始
    var pbuf = [line]; i++;
    while (i < lines.length && !_mdIsBlockStart(lines, i)) { pbuf.push(lines[i]); i++; }
    out.push('<p>' + pbuf.map(inline).join('<br>') + '</p>');
  }
  return out.join('\n');
}

// ---- 逐条显示切换：每个知识点/题目/方法可【单独】在「LaTeX 版」与「原始版（图片/文字）」之间切换 ----
// 默认：记录为 latex 模式且有 LaTeX 内容 → 显示 LaTeX；否则显示原始。覆盖表只在内存中维护（刷新回默认）。
// 只影响「如何展示」，不改任何记录、不改复习进度。切换一个条目不会影响其它条目。
var _itemView = {};

function _recHasLatexContent(rec) {
  if (!rec) return false;
  for (var k in rec) {
    if (k.indexOf('latex') === 0 && _latexHas(rec[k])) return true;
  }
  return false;
}
function _recHasNormalContent(rec) {
  if (!rec) return false;
  var keys = ['title', 'question', 'solutionText', 'name', 'description',
              'titleImage', 'questionImage', 'solutionImages', 'images'];
  for (var i = 0; i < keys.length; i++) { if (_latexHas(rec[keys[i]])) return true; }
  return false;
}
// 该条目默认显示哪种：latex 模式且有 latex 内容 → latex；否则原始
function _itemDefaultMode(rec) {
  return (_isLatexMode(rec) && _recHasLatexContent(rec)) ? 'latex' : 'normal';
}
// 该条目当前实际显示模式（用户手动切换优先）
function _itemViewMode(rec) {
  var id = (rec && rec.id != null) ? String(rec.id) : '';
  var ov = id ? _itemView[id] : null;
  if (ov === 'latex' || ov === 'normal') return ov;
  return _itemDefaultMode(rec);
}
// 两种版本都存在才给切换按钮（否则切过去是空的）
function _recCanToggleView(rec) {
  return _recHasLatexContent(rec) && _recHasNormalContent(rec);
}

// ---- 标题 / 答案各自独立的显示模式（0.15.218） ----
// 旧记录没有 titleRenderMode/answerRenderMode，自动继承原 renderMode；不改任何数据。
var _partView = {};

function _titleRenderMode(rec) {
  var m = rec && (rec.titleRenderMode || rec.renderMode);
  return (m === 'latex') ? 'latex' : 'normal';
}
function _answerRenderMode(rec) {
  var m = rec && (rec.answerRenderMode || rec.renderMode);
  return (m === 'latex') ? 'latex' : 'normal';
}
function _partViewMode(rec, part) {
  // 显式 pending（已入队/转换中）时强制按普通版渲染：避免 latex 字段还没写回、
  // latex 图字段也为空，导致题目/答案整块消失、只剩另一半。
  // 注意只看记录上的显式状态，不能用 _titleLatexStatus() 的推断值，
  // 否则老记录（有 latex 内容但没写状态字段）会被误判成 pending 而强制显示原图。
  var rawSt = part === 'title' ? (rec && rec.titleLatexStatus) : (rec && rec.answerLatexStatus);
  if (rawSt === 'pending') return 'normal';
  var id = (rec && rec.id != null) ? String(rec.id) : '';
  var ov = id ? _partView[part + ':' + id] : null;
  if (ov === 'latex' || ov === 'normal') return ov;
  return part === 'title' ? _titleRenderMode(rec) : _answerRenderMode(rec);
}
function _togglePartView(id, part, curMode) {
  _partView[part + ':' + String(id)] = (curMode === 'latex') ? 'normal' : 'latex';
  var a = document.getElementById('reviewArea');
  if (a) a.removeAttribute('data-review-sig');
  if (typeof refreshAll === 'function') refreshAll();
}

function _fieldHtml(rec, normalKey, latexKey, full, part, preferNormal) {
  var mode = part ? _partViewMode(rec, part) : _itemViewMode(rec);
  var _ctx = { rec: rec, type: _recordKind(rec) };
  function _renderLatexText(text) {
    return full
      ? _renderLatexDoc(String(text), _ctx)
      : ('<span class="latex-content">' + _latexHtml(String(text), _ctx) + '</span>');
  }
  if (mode === 'latex' && _latexHas(rec[latexKey])) {
    return { has: true, html: _renderLatexText(rec[latexKey]) };
  }
  // LaTeX 视图的标题：专业标题为空时，手写标题（latexOutline，其次普通标题）作为标题渲染，
  // 不是单独一块「提纲」；这样手写标题也走 LaTeX 渲染/格式修复，而不是被 escape 成源码。
  if (mode === 'latex' && part === 'title' &&
      (normalKey === 'title' || normalKey === 'question' || normalKey === 'name')) {
    // 手写标题统一用普通字段（编辑器里那个共用标题）；latexOutline 只作旧数据回退。
    var _normalTitle = rec[normalKey];
    if (_latexHas(_normalTitle)) return { has: true, html: _renderLatexText(_normalTitle) };
    if (_latexHas(rec.latexOutline)) return { has: true, html: _renderLatexText(rec.latexOutline) };
    return { has: false, html: '' };
  }
  var v = rec[normalKey];
  var has = _latexHas(v);
  return { has: has, html: has ? escapeHtml(v) : '' };
}

// 按显示模式挑图片字段：该条为 latex 显示 → 只用 latex 图字段
// （可能为空=不显示，绝不回落到整张原截图，避免与 LaTeX 正文「叠加」）；
// 否则（原始显示）→ 普通图字段。
function _pickImgField(rec, normalKey, latexKey, part) {
  var mode = part ? _partViewMode(rec, part) : _itemViewMode(rec);
  if (mode === 'latex') return rec[latexKey];
  return rec[normalKey];
}

// 图片字段统一成数组（兼容单字符串/数组/空）
function _imgList(v) {
  if (v == null || v === '') return [];
  return Array.isArray(v) ? v : [v];
}


function _recordKind(rec) {
  if (!rec) return 'math';
  if ('question' in rec || 'latexQuestion' in rec) return 'problem';
  if ('name' in rec || 'latexName' in rec) return 'method';
  return 'math';
}

// Minimal image frame for the exported renderer. Images live next to this JS in ../images/.
function _imgFrameHtml(rec, type, src, cls, alt) {
  var file = (src && typeof src === 'object') ? (src.file || src.src || '') : String(src || '');
  if (!file) return '';
  if (file.indexOf('/api/images/') === 0) file = file.slice('/api/images/'.length);
  var url = /^(data:|https?:|\/)/i.test(file) ? file : ((window.MNEMO_IMG_BASE || '../images/') + file);
  return '<span class="img-frame ' + (cls || '') + '"><img src="' + escapeHtml(url) + '" alt="' + escapeHtml(alt || '') + '" loading="lazy" decoding="async"></span>';
}

// Render one exported mathProblem record to HTML.
function mnemoRenderRecord(rec) {
  if (!rec) return '';
  var kind = _recordKind(rec);
  var title = _fieldHtml(rec, 'title', 'latexTitle', true, 'title').html;
  if (!title && _latexHas(rec.latexOutline)) title = _renderLatexDoc(String(rec.latexOutline), {rec:rec,type:kind});
  var summary = _latexHas(rec.latexSummary) ? _renderLatexDoc(String(rec.latexSummary), {rec:rec,type:kind}) : '';
  var sol = _fieldHtml(rec, 'solutionText', 'latexSolutionText', true, 'answer').html;
  var normalTitleImgs = _imgList(rec.titleImage);
  var latexTitleImgs = _imgList(rec.latexTitleImage);
  var normalSolImgs = _imgList(rec.solutionImages);
  var latexSolImgs = _imgList(rec.latexSolutionImages);
  function imgs(arr){ return arr.map(function(x){ return _imgFrameHtml(rec, kind, x, '', ''); }).join(''); }
  var h = '<article class="mnemo-record">';
  if (!title && rec.indexTitle) title = _renderRecText(rec, rec.indexTitle);
  h += '<div class="mnemo-title">' + (title || '<span class="mnemo-empty">（无标题）</span>') + '</div>';
  var useLatex = rec.titleRenderMode === 'latex' || rec.answerRenderMode === 'latex' || rec.renderMode === 'latex';
  h += imgs(useLatex ? latexTitleImgs : normalTitleImgs);
  h += '<div class="mnemo-solution">' + (sol || '') + '</div>';
  h += imgs(useLatex ? latexSolImgs : normalSolImgs);
  if (summary) h += '<div class="latex-own-summary"><div class="latex-own-summary-head">要点总结</div>' + summary + '</div>';
  h += '</article>';
  return h;
}
window.mnemoRenderRecord = mnemoRenderRecord;
// Titles in HTML navigation use the same inline LaTeX rendering as article headings.
window.mnemoRenderInlineTitle = function(text) { return '<span class="latex-content">' + _latexHtml(String(text || '')) + '</span>'; };
