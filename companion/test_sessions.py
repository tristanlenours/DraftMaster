import unittest
from types import SimpleNamespace
from sessions import summaries


def game(ts, event='Cube', **changes):
    row=dict(ts=ts,id=str(ts),event=event,deck=[],kind='game',result='V',first=2,turn=7,
             actions=[[4,'CastSpell',1]])
    return dict(row,**changes)


class Sessions(unittest.TestCase):
    def test_boundaries_and_comparison(self):
        batches=summaries([game(0),game(3599),game(7199),game(7200,'Other')],[])
        self.assertEqual([len(s['ids']) for s in batches],[1,1,2])
        self.assertIsNone(batches[0]['previous'])
        self.assertEqual(batches[1]['previous'][0]['count'],2)

    def test_partial(self):
        self.assertEqual(summaries([game(1,kind='draft')],[]),[])
        rows=[game(1,actions=[]),game(2,turn=4),game(3,first=None),game(4,first=1)]
        m=summaries(rows,[])[0]['metrics'][0]
        self.assertEqual((m['count'],m['total']),(0,1))

    def test_evidence(self):
        def attack(id,choice):
            return SimpleNamespace(game=id,kind='attack',original=choice,turn=5,index=3,question='Attaquer ?')
        items=[attack('1','go'),attack('1','stay'),attack('2','go')]
        s=summaries([game(1,topic='Combat')],items)[0]
        self.assertEqual(s['metrics'][2]['count'],1)
        self.assertEqual(s['metrics'][2]['total'],2)
        self.assertEqual(s['examples'][0]['index'],3)
        self.assertIn('Combat',s['title'])
