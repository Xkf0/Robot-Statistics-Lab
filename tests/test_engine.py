import unittest, json
from engine import analyze, InputError
from statsmodels.stats.proportion import proportion_confint, confint_proportions_2indep
from scipy.stats import fisher_exact, binomtest, chi2_contingency
ACT=[[0,1,2,7,9],[0,3,6,10,9],[1,3,6,10,8],[0,4,4,10,9]]
B=[12,25,50,100,200]
ROWS='\n'.join(f'{i}-{j},{b},{k},10' for i,r in enumerate(ACT) for j,(b,k) in enumerate(zip(B,r)))
SEED='\n'.join(f'{i},{b},{k},10' for i,r in enumerate(ACT) for b,k in zip(B,r))
DATA=[dict(a=28,n=40),dict(a=49,n=150,b=3,t=110),dict(a=49,n=150,b=3,t=110),dict(rows=ROWS),dict(rows=ROWS),dict(rows='3,10\n9,10\n3,10\n6,10'),dict(rows='3,10\n9,10\n3,10\n6,10'),dict(rows=SEED),dict(both=24,aonly=9,bonly=10,neither=7),dict(blocks=','.join(str(k) for r in ACT for k in r),columns='8,9,15,11,8,9,12,11,9,10',reps=20000,seed=42)]
class Stats(unittest.TestCase):
    def test_all(self):
        for i,d in enumerate(DATA,1):
            with self.subTest(method=i):
                r=analyze(i,d);json.dumps(r,allow_nan=False);self.assertTrue(r['charts'])
    def test_wilson(self):
        for k,n in [(0,20),(20,20),(28,40),(1,1)]:
            for a in [90,95,99]:
                r=analyze(1,dict(a=k,n=n,confidence=a))['raw']['ci'];ref=proportion_confint(k,n,alpha=1-a/100,method='wilson');self.assertAlmostEqual(r[0],ref[0]);self.assertAlmostEqual(r[1],ref[1])
    def test_fisher(self):self.assertAlmostEqual(analyze(2,DATA[1])['raw']['p'],fisher_exact([[49,101],[3,107]]).pvalue)
    def test_newcombe(self):
        r=analyze(3,DATA[2])['raw']['ci'];ref=confint_proportions_2indep(49,150,3,110,method='newcomb',compare='diff');self.assertAlmostEqual(r[0],ref[0]);self.assertAlmostEqual(r[1],ref[1])
    def test_trend(self):
        a=analyze(4,DATA[3])['raw'];b=analyze(5,DATA[4])['raw'];self.assertAlmostEqual(a['odds_ratio'],3.8937,places=4);self.assertAlmostEqual(a['se'],.17827,places=5);self.assertAlmostEqual(b['se'],.18741,places=5);self.assertAlmostEqual(a['beta'],b['beta'])
    def test_pearson(self):
        r=analyze(6,DATA[5])['raw'];ref=chi2_contingency([[3,7],[9,1],[3,7],[6,4]],correction=False);self.assertAlmostEqual(r['statistic'],ref.statistic);self.assertAlmostEqual(r['p'],ref.pvalue)
        multi=analyze(6,dict(rows='a,3,10\na,9,10\nb,3,10\nb,6,10'))['raw'];self.assertEqual(multi['df'],2)
    def test_exact(self):
        r=analyze(7,DATA[6])['raw'];self.assertAlmostEqual(r['p'],.0223419795214543);self.assertEqual(r['tail_tables'],640);self.assertEqual(r['tables'],880)
        self.assertAlmostEqual(analyze(7,dict(rows='3,10\n7,10'))['raw']['p'],fisher_exact([[3,7],[7,3]]).pvalue)
    def test_lrt(self):
        r=analyze(8,DATA[7])['raw'];self.assertAlmostEqual(r['p'],.0286583,places=6);self.assertEqual(r['df'],3);target=analyze(8,dict(rows=SEED,target='0'))['raw'];self.assertTrue(0<target['target_p']<1)
    def test_paired(self):
        r=analyze(9,DATA[8])['raw'];self.assertEqual(r['p'],binomtest(9,19,.5).pvalue);self.assertAlmostEqual(r['difference'],-.02);self.assertAlmostEqual(r['ci'][0],-.1925,places=3)
    def test_permutation(self):
        r=analyze(10,DATA[9])['raw'];self.assertEqual(r['observed'],1082);self.assertTrue(.065<r['p']<.08);self.assertEqual(r,analyze(10,DATA[9])['raw'])
        # tiny exact null: two blocks with one success each, concentration if both land same position
        a=analyze(10,dict(blocks='1,1',columns='2,0',reps=20000,seed=123))['raw'];self.assertTrue(.48<a['p']<.52)
    def test_invalid(self):
        for i,d in [(1,dict(a=5,n=2)),(6,dict(rows='0,10\n0,10')),(10,dict(blocks='2,0',columns='2,0')),(5,dict(rows='x,1,1,2\nx,2,1,2'))]:
            with self.subTest(method=i),self.assertRaises(InputError):analyze(i,d)
if __name__=='__main__':unittest.main()
