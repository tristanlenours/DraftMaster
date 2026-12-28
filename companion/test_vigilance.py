import unittest
from types import SimpleNamespace
from vigilance import Watch
from parcours import Archive
from tracking import LOG
from construit import live,chat_context

def perm(n,card,side='me',power=None,tapped=False):
    return dict(id=n,card=card,side=side,power=power,tapped=tapped,attack=False,block=[],damage=0,tough=2)

def scene():
    f=dict(board=[perm(11,72178,power=6),perm(12,75556),perm(13,75554,'opp')],hand=[92089],life={'me':10,'opp':8},known=True)
    rep=SimpleNamespace(turns=[{'no':1,'me':True,'frames':[f]}],turn=1,phase='Main1',objects={},board=[11,12,13])
    rep.objects[11]=dict(controllerSeatId=1,grpId=72178,visibility='Visibility_Public',ownerSeatId=1)
    rep.card=lambda n:rep.objects.get(n,{}).get('grpId',0)
    return rep,f

class Vigilance(unittest.TestCase):
    def test_no_hidden(self):
        r,f=scene()
        w=Watch()
        r.objects[33]=dict(type='GameObjectType_Card',ownerSeatId=2,visibility='Visibility_Private',grpId=90452)
        w.feed({'gameStateMessage':{'gameStateId':1}},1,r)
        self.assertEqual(w.seen,{})
        self.assertEqual(w.analyze(r,1).label,'Archétype incertain')
        w.seen['Psychic Frog']='Grenouille psychique'
        self.assertEqual(w.analyze(r,1).label,'Archétype incertain')
        w.seen['Baleful Strix']='Sinistre strix'
        self.assertIn('Dimir',w.analyze(r,1).label)
        self.assertIn('Shardmage’s Rescue',w.analyze(r,1).tip)
        f['board'][1]['tapped']=True
        self.assertNotIn('Shardmage’s Rescue',w.analyze(r,1).tip)
    def test_stack_and_resolution(self):
        r,f=scene()
        w=Watch()
        r.objects[44]=dict(type='GameObjectType_Card',controllerSeatId=2,ownerSeatId=2,grpId=90452,visibility='Visibility_Public')
        w.feed(dict(gameStateMessage=dict(gameStateId=1,zones=[dict(type='ZoneType_Stack',objectInstanceIds=[44])])),1,r)
        self.assertNotIn('Cible',w.analyze(r,1).focus)
        w.feed(dict(gameStateMessage=dict(gameStateId=2,persistentAnnotations=[dict(type=['AnnotationType_TargetSpec'],affectorId=44,affectedIds=[11])])),1,r)
        h=w.analyze(r,1)
        self.assertIn('Kor Spiritdancer',h.focus)
        self.assertIn('Shardmage’s Rescue',h.tip)
        w.feed(dict(gameStateMessage=dict(gameStateId=3,zones=[dict(type='ZoneType_Stack')])),1,r)
        h=w.analyze(r,1)
        self.assertNotIn('sur la pile',h.tip)
        self.assertIn('a ciblé',h.watch)
    def test_attack(self):
        r,f=scene()
        w=Watch()
        r.phase='Combat'
        self.assertNotIn('offensive',w.analyze(r,1).focus)
        w.attackers=(11,)
        self.assertIn('offensive',w.analyze(r,1).focus)
        f['board'].append(perm(20,71818,'opp',2))
        self.assertIn('Choisis',w.analyze(r,1).focus)
        f['life']['me']=2
        self.assertIn('défense',w.analyze(r,1).focus)
        f['board'][-1]['tapped']=True
        f['life']['opp']=6
        self.assertIn('victoire',w.analyze(r,1).focus)
        f['known']=False
        self.assertEqual(w.analyze(r,1).focus,'Plateau incomplet')
    def test_replay_progressively(self):
        archive=Archive(':memory:')
        labels={}
        past=False
        with LOG.open('rb') as stream:
            for raw in stream:
                archive.feed(raw)
                s=live(archive)
                if not s or not s[1]:continue
                h=s[4]
                entry=labels.setdefault(s[0],{})
                entry.setdefault(h.label,s[1])
                if 'a ciblé Kor Spiritdancer' in h.watch:
                    past=True
                    self.assertIn('Shoot the Sheriff',chat_context(s).body)
        if not any('Hypothèse · Dimir · Grenouille' in x for x in labels.values()):self.skipTest('Journal remplacé')
        first=next(x for x in labels.values() if 'Hypothèse · Dimir · Grenouille' in x)
        self.assertLess(first['Archétype incertain'],first['Hypothèse · Dimir · Grenouille'])
        self.assertTrue(past)
        archive.newgame()
        self.assertFalse(archive.watch.seen)
        self.assertIsNone(live(archive))

