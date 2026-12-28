import unittest,tkinter as tk
from atelier import Atelier
from exercices import Practice,generate
from parcours import Archive
from construit import opening,profile,live,coach
from tracking import LOG,Tail
from collections import Counter

def fixture():
    f=dict(phase='Main1',known=True,handKnown=True,life={'me':14,'opp':20},board=[],hand=[75556,75554],events=[],options=[['land',75556,75554]])
    return dict(no=3,me=True,frames=[f,dict(f,events=['Toi · terrain · Plains','Secret futur'],options=[])])
class Training(unittest.TestCase):
    def test_blind(self):
        t=fixture()
        x=next(generate('g',t))
        self.assertNotIn('Secret futur',repr(x.frame))
        self.assertNotIn('options',x.frame)
        self.assertEqual(x.original,'75556')
        with self.assertRaises(ValueError):x.feedback('')
        self.assertIn('Island',x.feedback('75554'))
        t['frames'][1]['events']=[]
        self.assertFalse(list(generate('g',t)))
    def test_review(self):
        a=Archive(':memory:')
        p=Practice(a)
        xs=[next(generate(uid,fixture())) for uid in ['a','b']]
        n=p.record(xs[0],'75554','Mana')
        self.assertEqual(p.plan(xs,[])[0],xs[1])
        p.revisit(n,True)
        self.assertEqual(p.plan(xs,[])[0],xs[0])
    def test_opening(self):
        self.assertIn('garder',opening([75556,75554,72178,51307,71818,79505,70547]))
        self.assertIn('mulligan',opening([75554]*7))
        self.assertIn('Spell Pierce',coach([79505],[]))
    def test_saved_games(self):
        a=Archive(':memory:')
        snapshots=[]
        for path in [LOG.with_name('Player-prev.log'),LOG]:
            if not path.exists():continue
            a.reset(path.stat().st_mtime)
            with path.open('rb') as stream:
                for raw in stream:
                    a.feed(raw)
                    if a.is_auras and live(a):snapshots.append(a.turn)
        if not snapshots:self.skipTest('Auras absentes')
        self.assertIn(0,snapshots)
        summary,games=profile(a.rows())
        self.assertTrue(games)
        p=Practice(a)
        xs=p.exercises(games)
        for x in xs:
            self.assertIn(x.original,x.options)
            for c in x.options:self.assertIn(x.options[c],x.feedback(c))
        self.assertIn('open',[x.kind for x in xs])
        self.assertIn('aura',[x.kind for x in xs])
        root=tk.Tk()
        root.withdraw()
        v=Atelier(root,a)
        v.win.withdraw()
        v.start('uw')
        self.assertEqual(str(v.submit['state']),'disabled')
        v.reveal()
        self.assertFalse(v.revealed)
        self.assertEqual(len(set(x.kind for x in v.series)),len(set(x.kind for x in xs)))
        for x in v.series:
            v.pick(next(iter(x.options)))
            v.reveal()
            v.reveal()
            v.toggle()
            v.next()
        self.assertEqual(a.db.execute('select count(*) from attempts').fetchone()[0],len(v.series))
        v.direct()
        v.home()
        v.close()
        root.destroy()
