"""Commentaire du draft : texte calculé, contrôle de l’IA et passage de l’un à l’autre. L’IA est simulée."""
import json,time,unittest
import commentaire as C,narration as N,nuage,studio
from coach import lookup
from overlay import demo_session
from parcours import Archive

s=demo_session(44)
def talk(k,**more):return C.speak(s.event,s.packs,s.picks,k,**more)
def finished():
    t=demo_session(44);t.picks[t.current]=(t.packs[t.current][0],);t.done=True
    return t
class Site:
    """DraftMaster simulé : aucun réseau."""
    def __init__(self,write,down=''):self.answer,self.down=write,down
    def check(self):
        if self.down:raise nuage.Refused(self.down)
    def write(self,kind,facts,hint=''):return self.answer(kind,facts,hint)
def job(k):return N.prepare(s.event,s.packs,s.picks,k)

class Computed(unittest.TestCase):
    def test_varied_and_complete(self):
        said=[talk(k)['now']['text'] for k in sorted(s.packs)]
        self.assertGreater(len(set(said)),40)
        for k in sorted(s.packs):
            v=talk(k)
            ranked=C.ranking(s.event,s.packs[k],tuple(n for q in sorted(s.picks) if q<k for n in s.picks[q]))[0]
            self.assertIn(ranked[0][0].name,v['now']['text'])
    def test_only_the_past(self):
        # Changer la suite du draft ne change rien à ce qui est dit maintenant.
        k=(2,4)
        packs={q:v for q,v in s.packs.items() if q<=k};picks={q:v for q,v in s.picks.items() if q<k}
        self.assertEqual(talk(k),C.speak(s.event,packs,picks,k))
        self.assertEqual(C.facts(s.event,s.packs,s.picks,k)[0],C.facts(s.event,packs,picks,k)[0])
    def test_reactions(self):
        others=[v for k in sorted(s.packs) if (v:=talk(k)['last']) and v['place']>1]
        self.assertTrue(others)
        for last in others:self.assertIn(lookup(last['card']).name,last['text'])
        self.assertEqual(talk((2,10))['last']['kind'],'haut')
        self.assertEqual(talk((2,1))['recap']['title'],'Fin du booster 1')
        self.assertIsNone(talk((2,2))['recap'])
        self.assertEqual(talk((3,15),done=True)['recap']['title'],'Draft terminé')
    def test_missing_pick(self):
        # Un choix absent du journal ne doit pas faire commenter un choix plus ancien.
        picks={q:v for q,v in s.picks.items() if q!=(1,5)}
        packs={q:v for q,v in s.packs.items() if q!=(1,5)}
        self.assertIsNotNone(C.speak(s.event,packs,picks,(1,6))['now'])
    def test_other_format(self):
        v=C.speak('PremierDraft_ZZZ_20261201',s.packs,s.picks,(1,3))
        self.assertTrue(v['now']['text']);self.assertNotIn('%',v['now']['text'])

class Guard(unittest.TestCase):
    def setUp(self):
        self.job=job((1,4))
        self.top=lookup(self.job['top']).name;self.taken=lookup(self.job['taken']).name
    def bad(self,reaction,advice):return N.check(dict(reaction=reaction,conseil=advice),self.job['body'],self.job['top'],self.job['taken'],self.job['pack'],self.job['agree'])
    def test_accepts(self):
        self.assertEqual(self.bad(f'« {self.taken} » lance ton draft.',f'« {self.top} » suit bien ce début.'),[])
    def test_rejects(self):
        good=f'« {self.taken} » lance ton draft.';tip=f'« {self.top} » suit bien ce début.'
        for a,b in [(good,tip+' « Lotus noir » attend.'),(good,tip+' Pense à Colère de Dieu.'),(good,tip+' Elle coûte 9 manas.'),(good,f'« {self.top} » à cinq manas, quelle affaire.'),
                    (good,'Fais comme tu veux.'),(f'En laissant passer « {self.taken} », tu restes sage.',tip),(f'« {self.taken} », mais j’aurais préféré autre chose.',tip),(good,f'Oublie « {self.top} », rien pour toi.'),('Joli.',tip),(good,tip+' Tu vas contrer ses sorts.'),(good,tip+' La victoire est garantie.'),(good,''),(good,tip+' Super early game.')]:
            self.assertTrue(self.bad(a,b),(a,b))
    def test_colour_direction(self):
        j=job((*(2,7),1));name=lookup(j['taken']).name
        self.assertEqual(j['out'],'B')
        def bad(x):return N.check(dict(reaction=x,conseil=''),j['body'],None,j['taken'],(),j['agree'],j['out'])
        self.assertEqual(bad(f'« {name} » te rapproche du noir.'),[])
        self.assertTrue(bad(f'Tu t’éloignes du noir avec « {name} ».'))
        # Dernière carte imposée : pas de commentaire de l’IA.
        self.assertIsNone(job((*(1,15),1)))
    def test_second_try(self):
        j=self.job
        self.assertIsNone(N.review(dict(reaction='',conseil='« Lotus noir »'),j))
        self.assertEqual(j['tries'],1);self.assertIn('Lotus noir'.casefold(),j['hint'])
        self.assertEqual(N.review(dict(reaction=f'« {self.taken} » lance ton draft.',conseil=f'« {self.top} » suit bien.'),j)['conseil'],f'{self.top} suit bien.')

class Panel(unittest.TestCase):
    """Le serveur complet, avec une IA simulée. Elle n’intervient qu’à la fin du draft."""
    def studio(self,answer,down=''):
        self.calls=[]
        def write(*args):
            self.calls.append(args)
            return answer(*args)
        a=Archive(':memory:');self.addCleanup(a.db.close)
        app=studio.Studio(a);app.tail.error='';app.narrator=N.Narrator(Site(write,down));app.tail.session=finished()
        return app
    def wait(self,app,until):
        end=time.time()+5
        while time.time()<end:
            app.tick();v=app.live()['bilan']
            if until(v):return v
            time.sleep(.01)
        self.fail(v)
    def test_silent_during_the_draft(self):
        app=self.studio(lambda *_:self.fail())
        app.tail.session=demo_session(3)
        for _ in range(20):app.tick();app.live();time.sleep(.005)
        self.assertEqual((app.narrator.status,self.calls),('repos',[]))
    def test_ai_tells_the_draft(self):
        app=self.studio(lambda *_:'Voici : '+json.dumps(dict(conseil='Quel draft, et quel cap.')))
        first=app.live()['bilan']
        # Le bilan calculé est là tout de suite, le récit s’y ajoute.
        self.assertTrue(first['wait'] and first['text'] and not first['story'])
        v=self.wait(app,lambda v:v['story'])
        self.assertEqual((v['story'],v['text']),('Quel draft, et quel cap.',first['text']))
        for _ in range(5):app.tick();app.live()
        self.assertEqual([(kind,hint) for kind,_,hint in self.calls],[('draft','')])
        self.assertNotIn('reaction',self.calls[0][1])
    def test_invention_is_refused(self):
        app=self.studio(lambda *_:json.dumps(dict(conseil='« Lotus noir » !')))
        v=self.wait(app,lambda v:not v['wait'])
        self.assertEqual(v['story'],'');self.assertTrue(v['text'])
        # Le second essai dit ce qui n’allait pas, puis Lumen garde son propre bilan.
        self.assertEqual(len(self.calls),2);self.assertIn('lotus noir',self.calls[1][2])
    def test_failure_then_off(self):
        def down(*_):raise OSError()
        app=self.studio(down)
        v=self.wait(app,lambda v:not v['wait'])
        self.assertTrue(v['text']);self.assertEqual(v['story'],'')
        app.call('overlay',dict(ai=False))
        self.assertEqual(app.live()['bilan']['status'],'coupée')
    def test_reason_reaches_the_panel(self):
        app=self.studio(lambda *_:self.fail(),nuage.ACCOUNT)
        v=self.wait(app,lambda v:v['status']=='indisponible')
        self.assertEqual((v['problem'],v['story'],v['wait']),(nuage.ACCOUNT,'',False));self.assertTrue(v['text'])
        # Dès que Lumen est relié, le récit arrive.
        app.narrator.cloud.down='';app.narrator.retry=0
        app.narrator.cloud.answer=lambda *_:json.dumps(dict(conseil='Quel draft.'))
        self.assertEqual(self.wait(app,lambda v:v['story'])['story'],'Quel draft.')
    def test_no_model_in_tests(self):
        a=Archive(':memory:');self.addCleanup(a.db.close)
        self.assertIsNone(studio.Studio(a).narrator)

if __name__=='__main__':unittest.main()
