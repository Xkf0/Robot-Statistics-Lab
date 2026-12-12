import tempfile,unittest
from pathlib import Path
from scripts.import_sources import import_repo
class Import(unittest.TestCase):
    def test_import(self):
        with tempfile.TemporaryDirectory() as a,tempfile.TemporaryDirectory() as b:
            p=Path(a);(p/'related_math.md').write_text('# 统计\n\n## M1\n\n$x^2$\n\n<script>alert(1)</script>',encoding='utf-8');files,sections=import_repo(p,Path(b));self.assertEqual(files,['related_math.md']);self.assertEqual(len(sections),2);html=(Path(b)/'related_math.md.html').read_text(encoding='utf-8');self.assertIn('section-2',html);self.assertNotIn('<script>',html);self.assertIn('x^2',html)
