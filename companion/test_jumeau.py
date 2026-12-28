import unittest
from types import SimpleNamespace
from jumeau import predict, evaluate


def match(i):
    return dict(id=str(i), ts=i, event='Cube', deck=[], kind='game', result='D')


def attack(i, action='go', index=0):
    actor=dict(id=1,card=1, power=2, tapped=False, side='me')
    return SimpleNamespace(uid=f'{i}/{index}',game=str(i),turn=4,index=index,actor=actor,
                           question='Attaquer ?',kind='attack',frame=dict(board=[actor],attackers=[1]),original=action)


class Twin(unittest.TestCase):
    def test_blind(self):
        games=list(map(match,range(5)))
        items=[attack(i) for i in range(5)]
        p=predict(games,items)
        self.assertNotIn('1/0',p)
        items[2].original=items[3].original='stay'
        q=predict(games[::-1],items)
        self.assertEqual(p['2/0'],q['2/0'])
        self.assertNotIn('4/0',q)
        self.assertEqual(evaluate(['2'],items,q)['matches'],0)

    def test_boundaries(self):
        games=list(map(match,range(3)))
        items=[attack(0),attack(0,index=1),attack(1),attack(2)]
        self.assertNotIn('1/0',predict(games,items))
        games[1]['ts']=2
        self.assertFalse(predict(games,items))
        games[1].update(ts=1,event='Other')
        self.assertFalse(predict(games,items))
        games[1]['event']='Cube'
        items[-1].frame['board'].append(dict(id=2,power=1,card=2,side='opp',tapped=False))
        self.assertFalse(predict(games,items))

    def test_only_qualified(self):
        items=list(map(attack,range(3)))
        games=list(map(match,range(3)))
        items[-1].frame['board'].append(dict(id=2,power=4,card=2,side='me',tapped=False))
        self.assertIn('2/0',predict(games,items))
        items[-1].frame['attackers'].append(2)
        self.assertFalse(predict(games,items))
