"""Commentaire du draft : texte calculé, contrôle de l’IA et passage de l’un à l’autre. L’IA est simulée."""
import os,sys,tempfile,time,unittest
from unittest import mock
import commentaire as C,narration as N,studio
from coach import lookup
from overlay import demo_session
from parcours import Archive

s=demo_session(44)
def talk(k,**more):return C.speak(s.event,s.packs,s.picks,k,**more)
def finished():
    t=demo_session(44);t.picks[t.current]=(t.packs[t.current][0],);t.done=True
    return t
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
    def studio(self,answer):
        self.calls=[]
        def attempt(model,j):
            self.calls.append(j)
            return answer(model,j)
        a=Archive(':memory:');self.addCleanup(a.db.close)
        p=[mock.patch.object(N,'attempt',attempt),mock.patch.object(N,'load'),mock.patch.object(N,'unload'),mock.patch.object(N.Narrator,'start',lambda n:setattr(n,'model','simulé'))]
        for x in p:x.start();self.addCleanup(x.stop)
        app=studio.Studio(a);app.tail.error='';app.narrator=N.Narrator();app.tail.session=finished()
        return app
    def wait(self,app,until):
        end=time.time()+5
        while time.time()<end:
            app.tick();v=app.live()['bilan']
            if until(v):return v
            time.sleep(.01)
        self.fail(v)
    def test_silent_during_the_draft(self):
        app=self.studio(lambda model,j:self.fail())
        app.tail.session=demo_session(3)
        for _ in range(20):app.tick();app.live();time.sleep(.005)
        self.assertEqual((app.narrator.status,self.calls),('repos',[]))
    def test_ai_tells_the_draft(self):
        app=self.studio(lambda model,j:dict(reaction='',conseil='Quel draft, et quel cap.'))
        first=app.live()['bilan']
        # Le bilan calculé est là tout de suite, le récit s’y ajoute.
        self.assertTrue(first['wait'] and first['text'] and not first['story'])
        v=self.wait(app,lambda v:v['story'])
        self.assertEqual((v['story'],v['text']),('Quel draft, et quel cap.',first['text']))
        for _ in range(5):app.tick();app.live()
        self.assertEqual((len(self.calls),app.narrator.status),(1,'repos'))
    def test_invention_is_refused(self):
        app=self.studio(lambda model,j:dict(reaction='',conseil='« Lotus noir » !'))
        v=self.wait(app,lambda v:not v['wait'])
        self.assertEqual(v['story'],'');self.assertTrue(v['text'])
    def test_failure_and_switch(self):
        def down(model,j):raise OSError()
        app=self.studio(down)
        v=self.wait(app,lambda v:not v['wait'])
        self.assertTrue(v['text']);self.assertEqual(v['story'],'')
        app.call('overlay',dict(ai=False))
        self.assertEqual(app.live()['bilan']['status'],'coupée')
    def test_no_model_in_tests(self):
        a=Archive(':memory:');self.addCleanup(a.db.close)
        self.assertIsNone(studio.Studio(a).narrator)

FAKE="""import json,os,sys
n=0
for line in sys.stdin:
    n+=1
    q=json.loads(line)['message']['content']
    print(json.dumps(dict(type='system')),flush=True)
    if q=='muet':continue
    bad=q=='dehors'
    print(json.dumps(dict(type='result',is_error=bad,result='Not logged in · Please run /login' if bad else 'Voici : '+json.dumps(dict(reaction=str(n),conseil=str(os.getpid()))))),flush=True)
"""
class Cli(unittest.TestCase):
    """Dialogue avec Claude CLI, joué par un petit programme local. Aucun appel réel."""
    def setUp(self):
        d=tempfile.TemporaryDirectory();self.addCleanup(d.cleanup)
        path=os.path.join(d.name,'faux.py')
        with open(path,'w',encoding='utf8') as f:f.write(FAKE)
        start=N.subprocess.Popen
        self.seen=[]
        def popen(args,**more):
            self.seen.append((args,more))
            return start([sys.executable,path],**dict(more,env=dict(more['env'],PYTHONIOENCODING='utf-8',PYTHONUTF8='1')))
        for p in (mock.patch.object(N.subprocess,'Popen',popen),mock.patch.object(N.assistants,'binary',lambda k:'claude.exe')):p.start();self.addCleanup(p.stop)
        self.c=N.Claude();self.addCleanup(self.c.close)
    def test_one_process_for_the_booster(self):
        a,b=(N.parse(self.c.ask('règles',q)) for q in ('un','deux'))
        self.assertEqual((a['reaction'],b['reaction']),('1','2'));self.assertEqual(a['conseil'],b['conseil'])
        args,more=self.seen[0]
        self.assertEqual(args[args.index('--tools')+1],'');self.assertIn('--no-session-persistence',args)
        self.assertFalse([k for k in more['env'] if k.startswith('CLAUDECODE') or k.startswith('CLAUDE_CODE')])
        self.c.count=N.LENGTH
        self.assertEqual(N.parse(self.c.ask('règles','trois'))['reaction'],'1')
        self.assertEqual(len(self.seen),2)
    def test_signed_out_and_silent(self):
        with self.assertRaisesRegex(N.Down,'claude auth login'):self.c.ask('règles','dehors')
        with self.assertRaisesRegex(N.Down,'à temps'):self.c.ask('règles','muet',.4)
        self.assertEqual(N.parse(self.c.ask('règles','retour'))['reaction'],'1')
    def test_reason_reaches_the_panel(self):
        a=Archive(':memory:');self.addCleanup(a.db.close)
        app=studio.Studio(a);app.tail.error='';app.tail.session=finished()
        with mock.patch.object(N.Claude,'check',side_effect=N.Down(N.CONNECT)):
            app.narrator=N.Narrator('claude')
            end=time.time()+5
            while time.time()<end and app.live()['bilan']['status']!='indisponible':app.tick();time.sleep(.01)
        v=app.live()['bilan']
        self.assertEqual((v['engine'],v['problem'],v['story'],v['wait']),('claude',N.CONNECT,'',False))
        self.assertTrue(v['text'])
        app.narrator.switch('ollama')
        self.assertEqual((app.narrator.status,app.narrator.reason),('repos',''))

if __name__=='__main__':unittest.main()
