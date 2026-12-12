import json, unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
KNOWLEDGE=ROOT/'web'/'knowledge'

class Knowledge(unittest.TestCase):
    def test_bundle(self):
        data=json.loads((KNOWLEDGE/'data'/'mathProblems.json').read_text(encoding='utf-8'))
        records=data['records']
        self.assertEqual(data['count'],74)
        self.assertEqual(len(records),74)
        self.assertEqual(len({str(r['id']) for r in records}),74)
        for r in records:
            self.assertTrue(r.get('indexTitle') or r.get('title'), r.get('id'))
            text=(r.get('solutionText') or '').strip() or (r.get('latexSolutionText') or '').strip()
            images=(r.get('titleImage') or [])+(r.get('latexTitleImage') or [])+(r.get('solutionImages') or [])+(r.get('latexSolutionImages') or [])
            self.assertTrue(text or images, r.get('id'))
            self.assertTrue((r.get('latexSolutionText') or '').strip(), r.get('id'))
            self.assertEqual(r.get('renderMode'),'latex', r.get('id'))
            self.assertEqual(r.get('titleRenderMode'),'latex', r.get('id'))
            self.assertEqual(r.get('answerRenderMode'),'latex', r.get('id'))

    def test_images_and_renderer(self):
        data=json.loads((KNOWLEDGE/'data'/'mathProblems.json').read_text(encoding='utf-8'))
        missing=[]
        for r in data['records']:
            for key in ('titleImage','latexTitleImage','solutionImages','latexSolutionImages'):
                for item in r.get(key) or []:
                    name=item.get('file') if isinstance(item,dict) else item
                    if name and not (KNOWLEDGE/'images'/name).is_file():
                        missing.append(name)
        self.assertEqual(missing,[])
        self.assertEqual(len(list((KNOWLEDGE/'images').iterdir())),416)
        self.assertTrue((KNOWLEDGE/'renderer'/'mnemo-renderer.js').is_file())
        self.assertTrue((KNOWLEDGE/'renderer'/'mnemo-renderer.css').is_file())
        self.assertTrue((KNOWLEDGE/'renderer'/'katex'/'katex.min.js').is_file())
        self.assertTrue((KNOWLEDGE/'renderer'/'katex'/'katex.min.css').is_file())

    def test_no_github_redirects(self):
        app=(ROOT/'web'/'app.js').read_text(encoding='utf-8')
        data=(ROOT/'web'/'data.js').read_text(encoding='utf-8')
        self.assertNotIn('github.com', (app+data).lower())

    def test_explicit_knowledge_bindings(self):
        import re
        data=(ROOT/'web'/'data.js').read_text(encoding='utf-8')
        records=json.loads((KNOWLEDGE/'data'/'mathProblems.json').read_text(encoding='utf-8'))['records']
        bindings=json.loads(data.split('const knowledgeBindings=',1)[1].split(';\n',1)[0])
        methods=json.loads(data.split('const methodDocuments=',1)[1].split(';\n',1)[0])
        self.assertEqual(set(bindings),{str(r['id']) for r in records})
        self.assertEqual(len(methods),10)
        self.assertTrue(all(m and set(m)<=set(bindings) for m in methods))
        extra=json.loads(data.split('nodes.push(...',1)[1].split(');\n',1)[0])
        nodes=set(re.findall(r"^\['([^']+)'",data,re.M))|{n[0] for n in extra}
        for b in bindings.values():
            self.assertIn(b['parent'],nodes)
            self.assertTrue(set(b['related'])<=nodes)
            self.assertNotIn(b['parent'],b['related'])

    def test_editorial_inline_images_and_records(self):
        import re
        records=json.loads((KNOWLEDGE/'data'/'mathProblems.json').read_text(encoding='utf-8'))['records']
        report=json.loads((KNOWLEDGE/'data'/'editorial-progress.json').read_text(encoding='utf-8'))
        self.assertEqual(report['edited'], len(records))
        self.assertEqual({x['id'] for x in report['records']}, {str(x['id']) for x in records})
        self.assertEqual(report['missingInlineImages'], [])
        for record in records:
            self.assertIn(record['editorialStatus'], ('edited-pending-review','deep-edited-pending-render-review'))
            self.assertTrue(record['latexSolutionText'].strip())
            for field in ('latexTitle','latexSolutionText','latexSummary'):
                for name in re.findall(r'!\[[^\]\n]*\]\(([^)\n]+)\)',record.get(field) or ''):
                    if not name.startswith(('http://','https://')):
                        self.assertTrue((KNOWLEDGE/'images'/name).is_file(), (record['id'],name))

    def test_editorial_short_plain_index_titles(self):
        records=json.loads((KNOWLEDGE/'data'/'mathProblems.json').read_text(encoding='utf-8'))['records']
        for r in records:
            title=r['indexTitle']
            self.assertTrue(0 < len(title) <= 64, (r['id'],title))
            self.assertNotIn('$', title)
            self.assertNotIn(chr(92), title)
            self.assertNotIn(chr(10), title)

    def test_internal_knowledge_references(self):
        import re
        records=json.loads((KNOWLEDGE/'data'/'mathProblems.json').read_text(encoding='utf-8'))['records']
        ids={str(r['id']) for r in records}
        for r in records:
            links=re.findall(r'\]\(knowledge:([0-9.]+)\)',r['latexSolutionText'])
            self.assertTrue(links,r['id'])
            self.assertEqual(len(links),len(set(links)),r['id'])
            self.assertTrue(set(links)<=ids,r['id'])
            self.assertNotIn(str(r['id']),links)
