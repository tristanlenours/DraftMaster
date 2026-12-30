"""Lien avec DraftMaster : adresses, choix des parties à envoyer, contenu transmis. Aucun accès au réseau."""
import base64,gzip,json,sqlite3,tempfile,time,unittest
from pathlib import Path
from types import SimpleNamespace as NS
from unittest import mock
import archetypes,nuage
from assistants import Failure
from coach import lookup
from test_cube import BOLT,COUNTER,EVENT,HELIX,I,ID,M,P,card

def game(uid='a'*32,**kw):
    return dict(id=uid,kind='game',ts=1798300000,event=EVENT,topic='',note='',result='V',turn=9,first=1,hand=[P,BOLT],actions=[[1,'PlayLand',P]],deck=[P,M,BOLT,HELIX],side=[],draft=None)|kw
def draft(uid='b'*32,**kw):
    return dict(id=uid,kind='draft',ts=1798300000,event=EVENT,topic='',note='',done=True,picks=[[1,1,[BOLT,HELIX],[BOLT]]])|kw
def turns(side='opp'):
    f=dict(board=[card(COUNTER,side)],hand=[BOLT],life=dict(me=20,opp=20),events=[],grave=dict(opp=[HELIX],me=[]),exile={})
    return [dict(no=1,me=True,frames=[f])]
def studio(rows,playing=False):
    db=sqlite3.connect(':memory:')
    db.execute('create table replays(id text,frames integer,body text)')
    return NS(a=NS(db=db,playing=playing,replay_for=lambda uid:[]),rows=rows,ladder=[])

class Address(unittest.TestCase):
    def test_link(self):
        self.assertEqual(nuage.address(' https://draft.example.test/matchs#ABCD-EFGH '),('https://draft.example.test','ABCD-EFGH'))
        self.assertEqual(nuage.address('http://localhost:3000#ABCD-EFGH')[0],'http://localhost:3000')
    def test_refused(self):
        for text in ('','ABCD-EFGH','https://draft.example.test','http://draft.example.test#ABCD-EFGH','file:///c:/x#ABCD-EFGH','https://moi:secret@draft.example.test#ABCD-EFGH'):
            with self.subTest(text),self.assertRaises(nuage.Refused):nuage.address(text)

class Unreachable(unittest.TestCase):
    def test_says_when_the_local_site_is_off(self):
        with mock.patch.object(nuage.opener,'open',side_effect=OSError):
            with self.assertRaisesRegex(nuage.Refused,'pas lancé sur ce PC'):nuage.post('http://localhost:3000','/coach',{})
            with self.assertRaisesRegex(nuage.Refused,'injoignable'):nuage.post('https://exemple.test','/coach',{})

class Pending(unittest.TestCase):
    def test_finished_only(self):
        rows=[game(),game('c'*32,result='?'),draft(),draft('d'*32,done=False)]
        self.assertEqual([r['id'][0] for r,_ in nuage.pending(rows,{},{},{})],['a','b'])
    def test_sent_once_then_again_when_changed(self):
        sent={r['id']:m for r,m in nuage.pending([game()],{},{},{})}
        self.assertEqual(nuage.pending([game()],{},{},sent),[])
        self.assertEqual(len(nuage.pending([game(note='À revoir')],{},{},sent)),1)
        self.assertEqual(len(nuage.pending([game()],{},{'a'*32:40},sent)),1)

class Export(unittest.TestCase):
    def test_game(self):
        d=nuage.export(game(),turns(),'Non identifié')
        self.assertEqual((d['colors'],d['opponentColors'],d['opponent'],d['onPlay']),('WR','U','',True))
        self.assertEqual(d['playedAt'],'2026-12-26T15:46:40+00:00')
        self.assertEqual(json.loads(gzip.decompress(base64.b64decode(d['replay']))),turns())
        self.assertEqual(set(d['body']['cards']),{str(n) for n in (P,M,BOLT,HELIX,COUNTER)})
    def test_draft(self):
        d=nuage.export(draft())
        self.assertEqual((d['kind'],d['result'],d['replay'],d['turns']),('draft',None,None,None))
        self.assertEqual(d['body']['picks'],[[1,1,[BOLT,HELIX],[BOLT]]])

class Sync(unittest.TestCase):
    def setUp(self):
        self.folder=tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.cloud=nuage.Cloud(Path(self.folder.name)/'draftmaster.json')
    def link(self):
        with mock.patch.object(nuage,'post',return_value=dict(token='t',player='Ami')):self.cloud.link('https://draft.example.test#ABCD-EFGH')
    def run_once(self,s,**kw):
        self.cloud.after=0
        with mock.patch.object(nuage,'post',**kw) as post:
            self.cloud.tick(s)
            for _ in range(200):
                if not self.cloud.busy or not self.cloud.done.empty():break
                time.sleep(.01)
            self.cloud.after=time.monotonic()+60
            self.cloud.tick(s)
        return post
    def test_nothing_leaves_before_linking(self):
        self.assertFalse(self.run_once(studio([game()])).called)
        self.assertIn('Connecte',self.cloud.ask('','?',[]))
    def test_nothing_leaves_during_a_game(self):
        self.link()
        self.assertFalse(self.run_once(studio([game()],playing=True)).called)
    def test_draft_waits_for_its_colours(self):
        self.link()
        with mock.patch.object(nuage.moteur,'colours',side_effect=nuage.moteur.Down):
            post=self.run_once(studio([game(),draft()]),return_value=dict(ok=True))
            self.assertEqual([m['kind'] for m in post.call_args[0][2]['matches']],['game'])
        post=self.run_once(studio([game(),draft()]),return_value=dict(ok=True))
        self.assertEqual([m['kind'] for m in post.call_args[0][2]['matches']],['draft'])
    def test_full_batch_of_pending_drafts_does_not_block_a_game(self):
        self.link()
        s=studio([game('f'*32)]+[draft('%032x'%n) for n in range(10)])
        with mock.patch.object(nuage.moteur,'colours',side_effect=nuage.moteur.Down):
            post=self.run_once(s,return_value=dict(ok=True))
            self.assertEqual([m['kind'] for m in post.call_args.args[2]['matches']],['game'])
            self.assertFalse(self.run_once(s).called)
        post=self.run_once(s,return_value=dict(ok=True))
        self.assertEqual([m['kind'] for m in post.call_args.args[2]['matches']],['draft']*10)
    def test_sent_and_remembered(self):
        self.link()
        post=self.run_once(studio([game(),draft()]),return_value=dict(saved=2))
        self.assertEqual([m['id'][0] for m in post.call_args.args[2]['matches']],['a','b'])
        self.assertEqual(nuage.Cloud(self.cloud.path).status()['sent'],2)
        self.assertFalse(self.run_once(studio([game(),draft()])).called)
    def test_failure_is_shown_and_retried(self):
        self.link()
        self.run_once(studio([game()]),side_effect=nuage.Refused('Service indisponible.',500))
        self.assertIn('indisponible',self.cloud.status()['message'])
        self.assertTrue(self.run_once(studio([game()]),return_value=dict(saved=1)).called)
    def test_reply_of_a_previous_account_is_ignored(self):
        self.link()
        self.cloud.done.put(('ancien',{'a'*32:'x'},''))
        self.cloud.after=time.monotonic()+60
        self.cloud.tick(studio([]))
        self.assertEqual(self.cloud.state['sent'],{})
    def test_fallback_model_is_named(self):
        self.link()
        with mock.patch.object(nuage,'post',return_value=dict(answer='Garde.',provider='Gemini')):self.assertEqual(self.cloud.ask('','?',[]),'[Gemini] Garde.')
    def test_failures_are_not_answers(self):
        self.assertIsInstance(self.cloud.ask('','?',[]),Failure)
        self.link()
        with mock.patch.object(nuage,'post',side_effect=nuage.Refused('non',502)):self.assertIsInstance(self.cloud.ask('','?',[]),Failure)
        with mock.patch.object(nuage,'post',return_value=dict(answer='Garde.',provider='DeepSeek',hurried=True)):self.assertIsInstance(self.cloud.ask('','?',[]),nuage.Quick)
        with mock.patch.object(nuage,'post',return_value=dict(answer='Garde.',provider='DeepSeek')):self.assertNotIsInstance(self.cloud.ask('','?',[]),Failure)
    def test_texts_go_through_the_site(self):
        with self.assertRaisesRegex(nuage.Refused,'Connecte'):self.cloud.write('draft','dossier')
        self.link()
        with mock.patch.object(nuage,'post',return_value=dict(text='{}',provider='DeepSeek')) as post:self.assertEqual(self.cloud.write('deck','faits','indice'),'{}')
        self.assertEqual(post.call_args.args[1:4],('/write',dict(kind='deck',facts='faits',hint='indice'),'t'))
        for status,said in ((404,'mis à jour'),(429,'Limite'),(401,'Reconnecte')):
            with mock.patch.object(nuage,'post',side_effect=nuage.Refused('Limite',status)),self.assertRaisesRegex(nuage.Refused,said):self.cloud.write('deck','faits')
    def test_engine_check_needs_a_link_and_never_uses_an_account_token(self):
        with mock.patch.object(nuage.threading,'Thread') as thread:
            self.cloud.update_engine()
            thread.assert_not_called()
            self.link()
            self.cloud.update_engine()
            with mock.patch.object(nuage.serveur,'node',return_value='node'),mock.patch.object(nuage.subprocess,'run') as command:
                thread.call_args.kwargs['target']()
                self.assertEqual(command.call_args.args[0],['node',str(nuage.serveur.ROOT/'mtgcoachdraft/update.mjs')])
    def test_cloud_question_requests_only_deepseek(self):
        self.link()
        with mock.patch.object(nuage,'post',return_value=dict(answer='Prends-la.',provider='DeepSeek')) as post:
            self.cloud.ask('','?',[],draft=True);self.cloud.ask('','?',[])
        self.assertTrue(all(c.args[2]['primaryOnly'] for c in post.call_args_list))
        self.assertEqual([c.args[2].get('draft') for c in post.call_args_list],[True,None])
    def test_account_closed_from_the_site(self):
        self.link()
        with mock.patch.object(nuage,'post',side_effect=nuage.Refused('Inconnu',401)):
            self.cloud.explain(nuage.Refused('Inconnu',401),'ancien')
            self.assertTrue(self.cloud.linked)
            self.cloud.ask('','?',[])
        self.assertFalse(self.cloud.linked)
        self.assertFalse(nuage.Cloud(self.cloud.path).linked)
        self.link()
        self.assertTrue(self.cloud.linked)
    def test_nothing_without_an_account(self):
        from parcours import Archive
        from studio import Studio
        a=Archive(':memory:');self.addCleanup(a.db.close)
        app=Studio(a);app.tail.error='';app.update()
        self.assertNotEqual(app.call('live',{})['mode'],'locked')
        app.members_only=True
        for op in ('live','summary','chat','cards','analyse','mode'):self.assertEqual(app.call(op,dict(ids=[1]))['mode'],'locked')
        app.desktop=mock.Mock(game=0)
        app.call('window',dict(action='exit'));app.call('window',dict(action='legacy'))
        app.desktop.request.assert_called_once_with('exit')
        self.assertTrue(app.call('cloud',{})['locked'])
        app.cloud=self.cloud;self.link()
        self.assertFalse(app.call('cloud',{})['locked'])
        self.assertNotEqual(app.call('live',{})['mode'],'locked')
    def test_unlink(self):
        self.link()
        self.cloud.unlink()
        self.assertFalse(nuage.Cloud(self.cloud.path).linked)

class Archetypes(unittest.TestCase):
    pool=[lookup(ID(n)) for n in ('Entomb','Reanimate')]
    def test_plan_only_in_the_powered_cube(self):
        self.assertIn('Réanimation · 2 cartes clés',archetypes.plan(EVENT,self.pool)[0])
        self.assertEqual(archetypes.plan('Historic_Ladder',self.pool),[])
        self.assertEqual(archetypes.brief('Historic_Ladder',self.pool),'')
    def test_no_plan_without_a_clue(self):
        self.assertEqual(archetypes.plan(EVENT,[lookup(I)]),[])
    def test_brief_gives_roles_of_the_pack(self):
        text=archetypes.brief(EVENT,self.pool,self.pool)
        self.assertIn('PLAN POSSIBLE · Réanimation',text)
        self.assertIn('Carte clé Réanimation',text)
    def test_missing_guide_is_harmless(self):
        archetypes.load.cache_clear()
        self.addCleanup(archetypes.load.cache_clear)
        with mock.patch.object(archetypes,'GUIDE',Path('absent.json')):
            self.assertEqual((archetypes.plan(EVENT,self.pool),archetypes.brief(EVENT,self.pool),archetypes.roles(self.pool[0])),([],'',''))

if __name__=='__main__':unittest.main()
