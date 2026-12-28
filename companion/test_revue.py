"""Bilan d’une partie finie : relevé, faits calculés, contrôle des textes de Claude, bouton et abandon."""
import json,tempfile,time,unittest
from pathlib import Path
from unittest import mock
import echanges,narration as N,revue,studio
from coach import lookup
from parcours import Archive,dump
from test_guide import EVENT,ID,DECK
from tracking import Session

name=lambda x:lookup(ID[x]).name
def put(n,card,side='me',power=None,tough=None,tapped=False,attack=False):
    return dict(id=n,card=ID[card],side=side,tapped=tapped,power=power,tough=tough,damage=0,attack=attack,block=[])
def frame(board=(),hand=(),events=(),me=20,opp=20,phase='Main1'):
    return dict(board=list(board),hand=[ID[x] for x in hand],life=dict(me=me,opp=opp),known=True,handKnown=True,grave=dict(me=[],opp=[]),exile=dict(me=[],opp=[]),events=list(events),options=[],phase=phase)
def turn(no,me,frames,decisions=()):return dict(no=no,me=me,frames=frames,decisions=list(decisions))
HAND=['Island','Counterspell','Mana Leak','Jennifer Walters','Flickerwisp','Containment Priest','Stock Up']
PASS=dict(kind='action',at=0,chosen=[dict(kind='Pass',id=0,card=0,cost='',auto=0)],offers=[dict(kind='Cast',id=1,card=ID['Mana Leak'],cost='1U',auto=1),dict(kind='Cast',id=2,card=ID['Jennifer Walters'],cost='1W',auto=0)])
TURNS=[turn(1,True,[frame([put(1,'Island')],HAND[1:],['Toi · terrain · '+name('Island')])]),
    turn(2,False,[frame([put(1,'Island'),put(9,'Adeline, Resplendent Cathar','opp',1,4)],HAND[1:],['Adversaire · sort · '+name('Adeline, Resplendent Cathar')])]),
    turn(3,True,[frame([put(1,'Island'),put(2,'Island'),put(9,'Adeline, Resplendent Cathar','opp',1,4)],HAND[1:],[],15)],[PASS]),
    turn(4,False,[frame([put(1,'Island'),put(2,'Island'),put(9,'Adeline, Resplendent Cathar','opp',1,4,attack=True)],HAND[1:],[name('Adeline, Resplendent Cathar')+' → toi · 5 blessures'],10,phase='Combat')])]
def row(**more):return dict(dict(id='g1',kind='game',ts=1,event=EVENT,result='D',turn=4,first=1,hand=[ID[x] for x in HAND],actions=[],deck=list(DECK),side=[]),**more)
def answer(**more):
    return dict(dict(cause='adversaire',resume='Son départ rapide t’a mis sous pression.',positifs=[dict(tour=1,texte='Tu as posé ton terrain.')],a_revoir=[dict(tour=3,visible=True,texte=f'«{name("Mana Leak")}» était payable, mais tu n’avais pas de cible.')],adversaire=f'«{name("Adeline, Resplendent Cathar")}» est arrivée très tôt.',pioche='',retenir='Garde une main qui a tes couleurs.'),**more)
def clean(r):return revue.clean(r,revue.dossier(row(),TURNS),row(),TURNS,N.titles())

class Record(unittest.TestCase):
    def test_every_turn_is_told(self):
        text=revue.chronicle(TURNS)
        for x in ('TOUR 1 · ton 1er tour','TOUR 2 · 1er tour adverse','TOUR 3 · ton 2e tour','Attaque : '+name('Adeline, Resplendent Cathar'),'5 blessures'):self.assertIn(x,text)
    def test_only_payable_spells_are_reproached(self):
        self.assertEqual(revue.held(TURNS[2]),[ID['Mana Leak']]);self.assertEqual(revue.held(TURNS[0]),[])
    def test_a_later_cast_clears_the_reproach(self):
        cast=dict(PASS,chosen=[dict(PASS['offers'][0])])
        self.assertEqual(revue.held(dict(TURNS[2],decisions=[PASS,cast])),[])
    def test_concession(self):
        self.assertIn('Tu as abandonné',revue.dossier(row(end='abandon'),TURNS));self.assertIn('Tu as abandonné.',revue.base(row(end='abandon'),TURNS)['summary'])
        self.assertIn('L’adversaire a abandonné',revue.dossier(row(end='abandon',result='V'),TURNS))
        for r in (row(),row(end='jouée')):self.assertNotIn('abandonné',revue.dossier(r,TURNS))
    def test_missing_colour_is_a_fact(self):self.assertIn('blanc',revue.base(row(),TURNS)['luck'])
    def test_no_turns(self):self.assertEqual(revue.base(row(),[])['review'],[])

class Choices(unittest.TestCase):
    """Seasoned Cryomancer : deux terrains défaussés alors que Stock Up aurait engagé une créature."""
    def looting(self,lost,events=()):
        kept=['Stock Up','Plains','Island'];left=[x for x in kept if x not in lost]
        a=frame([],kept,['Toi · sort · '+name('Seasoned Cryomancer')]);b=frame([],left,events);b['grave']['me']=[ID[x] for x in lost]
        return [turn(1,True,[a,b])]
    def test_discards_are_told_with_what_was_kept(self):
        self.assertIn('Tu défausses · Plains, Island (tu gardes en main : Stock Up)',revue.chronicle(self.looting(['Plains','Island'])))
    def test_a_resolved_spell_is_not_a_discard(self):
        self.assertNotIn('défausses',revue.chronicle(self.looting(['Stock Up'],['Toi · sort · Stock Up'])))
    def test_drawn_then_discarded(self):
        a=frame([],['Plains']);b=frame([],['Plains'],['Tu pioches · Island']);b['grave']['me']=[ID['Island']]
        self.assertIn('Tu défausses · Island',revue.chronicle([turn(1,True,[a,b])]))
    def test_discard_between_turns(self):
        a=frame([],['Plains','Island']);b=frame([],['Plains']);b['grave']['me']=[ID['Island']]
        self.assertIn('Tu défausses · Island',revue.chronicle([turn(1,True,[a]),turn(2,False,[b])]))
    def test_tapped_creatures(self):
        t=[turn(1,True,[frame([put(1,'Flickerwisp','opp',3,1,tapped=True),put(2,'Jennifer Walters','opp',2,3)],HAND)])]
        self.assertIn('en face : Flickerwisp 3/1 engagé, Jennifer Walters 2/3,',revue.chronicle(t))
    def test_advice_and_note(self):
        said=[dict(turn=3,question='Que faire ?',answer='Défausse Voloscille.'),dict(turn=99,question='Autre partie ?',answer='Attends.')]
        text=revue.dossier(row(note='Je n’ai pas lu la carte.'),TURNS,said)
        self.assertIn('TOUR 3 · question : Que faire ? · conseil : Défausse Flickerwisp.',text);self.assertIn('Je n’ai pas lu la carte.',text);self.assertNotIn('Autre partie',text)
        self.assertNotIn('CONSEILS DU COACH',revue.dossier(row(),TURNS))
    def test_only_the_advice_of_this_game(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp)
            def note(at,context,failed=False):
                p=echanges.record('claude','Que faire ?',[('Avant ?','Passe.')],context,None,'Défausse Stock Up.',1,failed,folder)
                p.rename(folder/(time.strftime('%Y-%m-%d_%H%M%S',time.localtime(at))+f'-{at%1000:03d}-claude.md'))
            live='Partie de Powered Cube.\nTour 12 de la partie, le tien · combat.'
            for at,context,failed in ((1000,live,False),(2000,live,False),(2100,live,True),(2200,'Analyse rétrospective.\n'+live,False),(2300,'Pool : vide',False),(2400,'Format\nMAIN DE DÉPART À GARDER OU NON',False),(9000,live,False)):note(1700000000+at,context,failed)
            r=echanges.during(1700001500,1700003000,folder)
        self.assertEqual(r,[dict(turn=12,question='Que faire ?',answer='Défausse Stock Up.'),dict(turn=0,question='Que faire ?',answer='Défausse Stock Up.')])
        self.assertEqual(echanges.during(0,1,Path('absent')),[])

class Checked(unittest.TestCase):
    def test_good_answer(self):
        r=clean(answer())
        self.assertEqual((r['cause'],r['good'][0]['when'],r['review'][0]['when'],r['partial']),('adversaire','Ton tour 1','Ton tour 2',False))
        self.assertNotIn('«',json.dumps(r,ensure_ascii=False))
    def test_nothing_to_review_is_welcome(self):
        d=revue.show(revue.base(row(),TURNS),clean(answer(a_revoir=[])))
        self.assertEqual(d['review'],[]);self.assertTrue(d['clear']);self.assertEqual(d['cause'],revue.CAUSES['adversaire'])
    def test_invented_points_are_removed(self):
        for bad in (dict(tour=3,texte='«Dragon de Shiv» aurait gagné.'),dict(tour=99,texte='Tu pouvais attaquer.'),dict(tour=3,texte='Il te restait 47 cartes.')):
            r=clean(answer(a_revoir=[bad]))
            self.assertEqual(r['review'],[]);self.assertTrue(r['partial'])
            # Un point retiré ne devient pas un sans-faute.
            self.assertFalse(revue.show(revue.base(row(),TURNS),r)['clear'])
    def test_summary_is_required(self):self.assertIsNone(clean(answer(resume='')));self.assertIsNone(clean({}))
    def test_computed_version_gives_no_verdict(self):
        d=revue.show(revue.base(row(),TURNS),None);self.assertEqual(d['cause'],'');self.assertFalse(d['clear'])

class Button(unittest.TestCase):
    def app(self,text,turns=TURNS):
        a=Archive(':memory:');self.addCleanup(a.db.close)
        self.asked=[]
        def ask(claude,system,body,*rest):
            self.asked.append((system,body));return text
        for x in (mock.patch.object(N,'load'),mock.patch.object(N,'unload'),mock.patch.object(N.Claude,'ask',ask),mock.patch.object(N.Narrator,'start',lambda n:setattr(n,'model','claude'))):x.start();self.addCleanup(x.stop)
        r=row()
        a.save(r['id'],'game',r['ts'],r['event'],{k:v for k,v in r.items() if k not in ('id','kind','ts','event')})
        if turns:a.db.execute('insert into replays values(?,?,?)',(r['id'],len(turns),dump(turns)))
        a.flush()
        app=studio.Studio(a);app.tail.error='';app.narrator=N.Narrator('claude');app.tail.session=Session()
        return app
    def wait(self,app,until):
        end=time.time()+5
        while time.time()<end:
            app.tick();g=app.call('revue',dict(id='g1'))
            if until(g):return g
            app.live();time.sleep(.01)
        self.fail(g)
    def test_nothing_without_a_click(self):
        app=self.app(json.dumps(answer()))
        for _ in range(15):app.tick();g=app.live()['game'];time.sleep(.005)
        self.assertFalse(g['asked']);self.assertNotIn('review',g);self.assertEqual(self.asked,[])
    def test_click(self):
        app=self.app(json.dumps(answer()));app.call('bilan',dict(id='g1'))
        g=app.live()['game'];self.assertTrue(g['asked'] and g['wait'] and g['review']['summary'])
        g=self.wait(app,lambda g:g['deep'])
        self.assertEqual([b for _,b in self.asked][1],revue.AGAIN);self.assertEqual(g['review']['keep'],'Garde une main qui a tes couleurs.')
        for _ in range(10):app.tick();app.live()
        self.assertEqual(len(self.asked),2)
    def test_redo(self):
        app=self.app(json.dumps(answer()));app.call('bilan',dict(id='g1'));self.wait(app,lambda g:g['deep'])
        app.call('bilan',dict(id='g1'));self.assertFalse(app.live()['game']['deep']);self.wait(app,lambda g:g['deep']);self.assertEqual(len(self.asked),4)
    def test_deck_and_game_do_not_replace_each_other(self):
        app=self.app(json.dumps(answer()));app.tail.decks={EVENT:DECK}
        app.call('bilan',dict(id='g1'));app.call('analyse',{})
        self.wait(app,lambda g:g['deep'])
        self.assertEqual({s for s,_ in self.asked},{revue.SYSTEM,__import__('guide').SYSTEM})
    def test_a_new_game_does_not_stop_it(self):
        app=self.app(json.dumps(answer()));app.call('bilan',dict(id='g1'));app.a.playing=True
        self.assertIsNone(app.live()['game']);self.wait(app,lambda g:g['deep'])
    def test_refusal_keeps_the_facts(self):
        app=self.app('{}');app.call('bilan',dict(id='g1'));g=self.wait(app,lambda g:g['problem'])
        self.assertTrue(g['retry'] and g['review']['summary']);self.assertFalse(g['wait'] or g['deep']);self.assertEqual(len(self.asked),4)
    def test_no_detail_no_request(self):
        app=self.app(json.dumps(answer()),());app.call('bilan',dict(id='g1'));g=app.live()['game']
        self.assertIn('détail',g['problem']);self.assertFalse(g['wait'] or g['retry']);self.assertEqual(self.asked,[])
    def test_without_ai(self):
        app=self.app(json.dumps(answer()));app.overlay['ai']=False;app.call('bilan',dict(id='g1'));g=app.live()['game']
        self.assertTrue(g['asked']);self.assertFalse(g['wait'] or g['problem']);self.assertEqual(self.asked,[])

class Ending(unittest.TestCase):
    def finish(self,a,reason):
        a.rooms['m']={2:(EVENT,1)}
        info=dict(matchID='m',gameNumber=1,stage='GameStage_GameOver',results=[dict(scope='MatchScope_Game',result='ResultType_WinLoss',winningTeamId=2,**({'reason':reason} if reason else {}))])
        a.message({'gameStateMessage':{'gameInfo':info}},2,200);a.flush()
        return a.rows()[0].get('end')
    def test_reason_is_kept_and_completed(self):
        a=Archive(':memory:');self.addCleanup(a.db.close)
        self.assertIsNone(self.finish(a,''))
        # Une partie déjà enregistrée reçoit l’information à la relecture du journal.
        self.assertEqual(self.finish(a,'ResultReason_Concede'),'abandon')
        self.assertEqual(self.finish(a,'ResultReason_Game'),'abandon')
        b=Archive(':memory:');self.addCleanup(b.db.close);self.assertEqual(self.finish(b,'ResultReason_Game'),'jouée')

if __name__=='__main__':unittest.main()
