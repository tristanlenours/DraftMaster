import unittest
from discussion import instant
from construit import chat_context
from test_vigilance import scene,perm
from vigilance import Watch
from ladder import identify, UNKNOWN


class AzoriusSession(unittest.TestCase):
    def test_keep_local(self):
        ctx=chat_context(('fixture',0,[75556,77138,92090,70739,70547,83958,72178],[]))
        for q in ['je garde ou pas ?', 'keep ?', 'mulligan ?']:
            self.assertIn('seul porteur',instant(ctx,q))
            self.assertIn('parade',instant(ctx,q))
        self.assertIn('+2/+2',instant(ctx,'La Danseuse donne des PV ?'))
        self.assertIsNone(instant(ctx,'Que fait le Puits ?'))

    def test_acceleration(self):
        w=Watch()
        r,f=scene()
        w.seen['Utopia Sprawl']='Utopia Sprawl'
        f['board']=[perm(1,87101,'opp'),perm(2,75556)]
        f['hand']=[77138,72178,70547]
        self.assertEqual(identify(w.seen)[0],UNKNOWN)
        self.assertIn('Portable Hole',w.analyze(r,1).tip)
        f['board'].pop(0)
        self.assertIn('Kor Spiritdancer',w.analyze(r,1).tip)
        w.seen['Outcaster Trailblazer']='Pionnier des Réprouvés'
        self.assertIn('Vert · accélération',w.analyze(r,1).label)
