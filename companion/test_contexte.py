"""Ce que reçoit l’assistant : complet, limité à l’instant présent, et noté sur ce PC."""
import tempfile,unittest
from pathlib import Path
from types import SimpleNamespace as NS
from unittest import mock
import contexte,echanges,studio
from coach import lookup
from test_cube import BOLT,COUNTER,EVENT,HELIX,I,ID,M,P,card
from test_nuage import draft,game

def frame(**kw):
    return dict(board=[card(P,'me'),card(M,'me',tapped=True),card(COUNTER,'opp')],hand=[BOLT],life=dict(me=12,opp=7),known=True,handKnown=True,
        grave=dict(me=[HELIX],opp=[]),exile=dict(me=[],opp=[]),events=[],options=[],phase='Main1')|kw
def turn(no=5,me=True,frames=None,**kw):return dict(no=no,me=me,frames=frames or [frame()])|kw

class Table(unittest.TestCase):
    def test_everything_needed_is_there(self):
        text=contexte.table([turn()],[BOLT,BOLT,P])
        for part in ('Tour 5','le tien','première phase principale','toi 12, adversaire 7','TA MAIN : '+lookup(BOLT).name,'dégagés (1) : '+lookup(P).name,'engagés (1) : '+lookup(M).name,
                     'Cimetière, le tien : '+lookup(HELIX).name,'2× Lightning Bolt','Counterspell'):
            with self.subTest(part):self.assertIn(part,text)
    def test_review_stops_at_the_shown_step(self):
        later=turn(6,False,[frame(hand=[HELIX],events=['Adversaire · sort · plus tard'])])
        text=contexte.game(game(),[turn(frames=[frame(),frame(events=['aussi plus tard'])]),later],0,0)
        self.assertNotIn('plus tard',text)
        self.assertIn('Tour 5',text)
    def test_own_choice_is_marked(self):
        a=dict(kind='Cast',id=1,card=BOLT,cost='R',auto=1)
        text=contexte.game(game(),[turn(decisions=[dict(kind='action',at=0,chosen=[a],offers=[a])])],0,0)
        self.assertIn('à ne citer que si le joueur en parle : lancer '+lookup(BOLT).name,text)
    def test_room_is_respected(self):
        ids=[ID(n) for n in ('Entomb','Reanimate','Oko, Thief of Crowns')]+[BOLT,HELIX,COUNTER]
        self.assertLessEqual(len(contexte.table([turn(frames=[frame(hand=ids)])],ids*3,room=2000)),2000)
        self.assertLess(len(contexte.pool(ids*8)),7600)
    def test_unpaid_action_is_flagged(self):
        a=dict(kind='Cast',id=1,card=BOLT,cost='R',auto=0)
        self.assertIn('paiement non confirmé',contexte.offers([a]))
        self.assertNotIn('paiement',contexte.offers([a|dict(auto=1)]))
    def test_loyalty_costs(self):
        self.assertIn('+2 : ',lookup(ID('Oko, Thief of Crowns')).text)

class Opening(unittest.TestCase):
    deck=[P]*16+[BOLT]*24
    def test_facts_for_the_first_turns(self):
        text='\n'.join(contexte.opening([P,P,P,BOLT,HELIX,COUNTER,BOLT],self.deck,True,0))
        for part in ('3 terrains sur 7','fournies : blanc','(il manque : rouge)','avant ton tour 2, 64 %'):
            with self.subTest(part):self.assertIn(part,text)
        self.assertIn(' 39 % avant ton tour 2',text)
        self.assertNotIn('Mulligans',text)
    def test_tapped_lands_are_named(self):
        from test_cube import ID
        text='\n'.join(contexte.opening([ID('Ketria Triome'),ID('Breeding Pool'),P],self.deck,True,0))
        line=next(x for x in text.split('\n') if x.startswith('Arrivent toujours engagés'))
        self.assertIn('Triome',line)
        self.assertNotIn('Bassin',line)
    def test_costly_cards_are_dated(self):
        from test_cube import ID
        text='\n'.join(contexte.opening([P,P,ID('Oko, Thief of Crowns')],self.deck,True,0))
        self.assertRegex(text,r'Trop chers avant le tour 3.*Oko.*\(3 manas\)')
    def test_cards_to_put_back(self):
        self.assertIn('tu mets 2 carte(s)','\n'.join(contexte.opening([P]*7,self.deck,False,2)))
    def test_unknown_first_player_gives_no_odds(self):
        self.assertNotIn('Chances','\n'.join(contexte.opening([P]*7,self.deck,None,0)))

class Question(unittest.TestCase):
    def ask(self,d,**kw):
        s=object.__new__(studio.Studio)
        s.__dict__.update(rows=[game(),draft()],report='',current=dict(mode='idle'),desktop=NS(capture_arena=lambda:b'png'),tail=NS(error='',session=None),
            ctx=studio.discussion.Context('x','Attente','Corps','','',{}),a=NS(playing=False,number=0,replay_for=lambda uid:[turn()]))
        s.__dict__.update(kw)
        return s.call('chat',d)
    def test_draft_review_gets_the_shown_pick(self):
        ctx,image,drafting=self.ask(dict(game='b'*32,pick=0,provider='deepseek'))
        self.assertTrue(drafting)
        self.assertIn('CHOIX AFFICHÉ',ctx.body)
        self.assertIn('Carte prise : '+lookup(BOLT).name,ctx.body)
        self.assertIsNone(image)
    def test_capture_only_while_playing_or_drafting(self):
        self.assertIsNone(self.ask(dict(provider='deepseek'))[1])
        self.assertEqual(self.ask(dict(provider='deepseek'),current=dict(mode='draft'))[1],b'png')
        self.assertIsNone(self.ask(dict(provider='codex'),current=dict(mode='draft'))[1])
        self.assertEqual(self.ask(dict(provider='codex',capture=True))[1],b'png')

class Log(unittest.TestCase):
    def test_exchange_is_readable_and_pruned(self):
        with tempfile.TemporaryDirectory() as folder:
            folder=Path(folder)
            with mock.patch.object(echanges,'KEPT',2):
                for i in range(3):path=echanges.record('deepseek',f'Q{i}',[['avant','oui']],'CONTEXTE',b'png','Réponse',1.2,folder=folder)
            self.assertEqual(len(list(folder.glob('*.md'))),2)
            self.assertEqual(len(list(folder.glob('*.png'))),2)
            text=path.read_text(encoding='utf8')
            for part in ('Q2','Réponse','CONTEXTE','avant',path.stem+'.png'):self.assertIn(part,text)
    def test_disk_error_is_silent(self):
        with mock.patch.object(Path,'mkdir',side_effect=OSError):self.assertIsNone(echanges.record('x','','','',None,'',0))

if __name__=='__main__':unittest.main()
