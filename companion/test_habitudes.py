import unittest
from types import SimpleNamespace
from habitudes import reserve,enrich
from jumeau import predict
from ladder import UNKNOWN

def frame(tapped=False,events=None):
    return dict(known=True,handKnown=True,phase='Main1',life={},hand=[79505],
                board=[dict(id=1,card=72178,side='me',power=2,tapped=False),
                       dict(id=2,card=75554,side='me',power=None,tapped=tapped)],
                events=events or [])

class Habits(unittest.TestCase):
    def test_reserve(self):
        turn=dict(no=3,me=True,frames=[frame(),frame(True)])
        self.assertEqual(reserve('g',turn).original,'spend')
        turn['frames'][-1]=frame()
        self.assertEqual(reserve('g',turn).original,'hold')
        turn['frames'][-1]['hand']=[]
        self.assertIsNone(reserve('g',turn))

    def test_no_future_opponent(self):
        turn=dict(no=2,me=True,frames=[frame(),frame(events=[
            'Adversaire · sort · Grenouille psychique','Adversaire · sort · Sinistre strix'])])
        a=SimpleNamespace(replay_for=lambda uid:[turn])
        items=[SimpleNamespace(game='g',kind='land',turn=2,index=i) for i in range(2)]
        enrich(a,[dict(kind='game',id='g')],items)
        self.assertEqual(items[0].opponent,UNKNOWN)
        self.assertIn('Dimir',items[1].opponent)

    def test_adapted(self):
        rows=[dict(kind='game',id=i,ts=i,result='D',event='Historic',deck=[]) for i in range(6)]
        for kind,yes,no in [('open','keep','mull'),('land','75556','75554'),('protect','hold','spend')]:
            items=[SimpleNamespace(uid=i,game=i,turn=1,index=0,kind=kind,actor={'card':79505},
                question='?',options={yes:'a',no:'b'},original=yes if i<3 else no,
                frame={'hand':[75556,75554,72178,70547,70512,70547,92089]},
                opponent='Dimir' if i>=3 else 'Gruul') for i in range(6)]
            p=predict(rows,items)
            self.assertNotIn(1,p)
            self.assertEqual(p[2]['action'],yes)
            self.assertEqual(p[5]['adapted'],kind!='open')
            self.assertEqual(p[5]['action'],yes if kind=='open' else no)
