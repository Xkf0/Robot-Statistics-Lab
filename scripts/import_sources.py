"""Import an authenticated local checkout of the original private knowledge repository.
Never changes source files; no credentials are stored. Run from anywhere.
"""
import argparse, json, shutil, re, subprocess, tempfile
from pathlib import Path
import mistune
ROOT=Path(__file__).resolve().parents[1]
REPO='https://github.com/Xkf0/From_12_to_200_Demonstration_and_related_math_knowledge.git'
FILES=['related_math.md','how_math_be_used_in_paper.md','extension.md','short_summary.md','S3S4S5math.md','howS3S4S5be_used.md','Chinese_version.md','references.md','some_analysis_from_baiqi.md','some_chats.md','temp.md','temp2.md']
class Renderer(mistune.HTMLRenderer):
    def __init__(self):super().__init__(escape=True);self.headings=[]
    def heading(self,text,level,**attrs):
        slug='section-'+str(len(self.headings)+1);self.headings.append({'id':slug,'title':re.sub(r'<[^>]+>','',text),'level':level});return f'<h{level} id="{slug}">{text}</h{level}>\n'

def import_repo(source,dest=ROOT/'web'/'sources'):
    source=Path(source).resolve();dest=Path(dest).resolve()
    if not source.is_dir():raise ValueError(f'源目录不存在：{source}')
    found=[f for f in FILES if (source/f).is_file()]
    if not found:raise ValueError('未发现原知识库 Markdown；请提供仓库根目录')
    dest.mkdir(parents=True,exist_ok=True);manifest=[];sections=[]
    # Copy only original documented content and visual assets, not Git config or credentials.
    for folder in ('assets','picture'):
        if (source/folder).is_dir():
            for p in (source/folder).rglob('*'):
                if p.is_file() and not p.is_symlink() and p.suffix.lower() in ('.png','.jpg','.jpeg','.webp','.gif','.svg','.pdf'):
                    target=dest/p.relative_to(source);target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,target)
    for name in found:
        p=source/name
        if p.is_symlink():continue
        shutil.copy2(p,dest/name)
        content=p.read_text(encoding='utf-8-sig');renderer=Renderer();md=mistune.create_markdown(renderer=renderer,plugins=['table','math','strikethrough','task_lists'])
        html=md(content)
        # Mistune math plugin retains TeX wrapped in MathJax-compatible delimiters.
        (dest/(name+'.html')).write_text(html,encoding='utf-8');manifest.append(name)
        for h in renderer.headings:sections.append({'file':name,**h})
    (dest/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8');(dest/'sections.json').write_text(json.dumps(sections,ensure_ascii=False,indent=2),encoding='utf-8')
    print(f'导入 {len(manifest)} 份原文，{len(sections)} 个章节索引；未改动原仓库。')
    missing=[f for f in FILES if f not in manifest]
    if missing:print('当前源目录未包含：'+', '.join(missing))
    return manifest,sections
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('source',nargs='?',help='已克隆的原知识库根目录');parser.add_argument('--clone',action='store_true',help='使用本机已有的 GitHub 认证临时克隆原仓库');a=parser.parse_args()
    if a.clone:
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run(['git','clone','--depth','1',REPO,tmp],check=True);import_repo(tmp)
    elif a.source:import_repo(a.source)
    else:parser.error('指定原仓库目录，或 --clone')
