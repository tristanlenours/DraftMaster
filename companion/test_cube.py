"""Conseils de cube : main de départ, familles de menaces et suivi en direct. Parties simulées."""
import json,tempfile,unittest
from pathlib import Path
from types import SimpleNamespace as NS
import cube,construit,lands
from coach import lookup
from discussion import instant
from extract import db
from parcours import Archive
from studio import Studio
from test_capture import obj,room,server,state,zone

EVENT='CubeDraft_Powered_20261215'
ID=lambda en:db.execute('select c.GrpId from Cards c join Localizations_enUS l on l.LocId=c.TitleId where l.Formatted=1 and c.IsPrimaryCard=1 and c.IsToken=0 and l.Loc=?',(en,)).fetchone()[0]
P,I,S,M=map(ID,('Plains','Island','Swamp','Mountain'))
BOLT,HELIX,COUNTER,ADELINE,SOL=map(ID,('Lightning Bolt','Lightning Helix','Counterspell','Adeline, Resplendent Cathar','Mox Ruby'))

def card(n,side,tapped=False,power=None):
    return dict(id=n*10+len(side),card=n,side=side,tapped=tapped,power=power,tough=power,damage=0,attack=False,block=[])
def spot(opp,own=(),hand=(),colors='',seen=None,me=True,grave=(),known=True):
    f=dict(board=[*opp,*own],hand=list(hand),known=known,grave=dict(opp=list(grave),me=[]))
    return cube.turn(NS(replay=NS(turns=[dict(no=5,me=me,frames=[f])]),seat=1,watch=NS(seen=seen or {},colors=set(colors))))

class Hands(unittest.TestCase):
    def test_sources(self):
        self.assertEqual(cube.sources(P),{'W'})
        self.assertEqual(cube.sources(ID('Arid Mesa')),{'W','R'})
        self.assertEqual(cube.sources(ID('Plateau')),{'W','R'})
        self.assertEqual(cube.sources(ID('Ketria Triome')),{'G','U','R'})
        self.assertIn('R',cube.sources(SOL));self.assertTrue(cube.fast(SOL))
        self.assertFalse(cube.sources(BOLT));self.assertFalse(cube.fast(BOLT))
    def test_features(self):
        f=dict(zip(cube.FEATURES,cube.features([M,M,BOLT,HELIX,COUNTER,ADELINE,SOL],False,lambda c:5)))
        self.assertEqual((f['pioche'],f['deux_terrains'],f['deux_pioche'],f['acceleration'],f['bloquees'],f['qualite']),(1,1,1,1,3,0))
    def test_advice(self):
        good=cube.opening([P,M,P,HELIX,BOLT,ADELINE,SOL],True)
        bad=cube.opening([P,P,P,P,COUNTER,ID('Mystic Confluence'),ID('Emrakul, the Aeons Torn')],False)
        self.assertEqual(good.focus,'Garde')
        self.assertNotEqual(bad.focus,'Garde')
        self.assertIn('bleu',bad.tip)
        self.assertIn('Moyenne entre jeu et pioche',cube.opening([P,M,P,HELIX,BOLT,ADELINE,SOL]).evidence)
        # Hors des cas couverts par les données, aucun chiffre n’est inventé.
        for hand in ([BOLT]*7,[M]*7,[M]+[ADELINE]*6):self.assertNotIn('%',' '.join(vars(cube.opening(hand,True)).values()))
        self.assertIn('second mulligan',cube.opening([P,M,P,HELIX,BOLT,ADELINE,SOL],True,1).detail+cube.opening([P,M,P,HELIX,BOLT,ADELINE,SOL],True,1).watch)
    def test_without_statistics(self):
        data=cube.load
        try:
            cube.load=lambda:None
            self.assertEqual(cube.opening([P,M,P,HELIX,BOLT,ADELINE,SOL],True).focus,'Garde')
            self.assertEqual(spot([card(I,'opp')],colors='U').focus,'Développe ton jeu')
        finally:cube.load=data

class Risks(unittest.TestCase):
    def test_open_mana(self):
        up=spot([card(I,'opp'),card(I,'opp')],colors='U')
        down=spot([card(I,'opp',True),card(I,'opp',True)],colors='U')
        self.assertEqual(up.focus,'Un contre est plausible')
        self.assertNotEqual(down.focus,up.focus)
        self.assertIn('Contre',up.watch);self.assertIn('moyenne',up.watch)
        self.assertNotIn('Contre ',spot([card(M,'opp'),card(P,'opp')],colors='WR').watch)
    def test_seen_card_is_not_announced_again(self):
        name=lookup(COUNTER).name
        self.assertIn('Contre',spot([card(I,'opp')]*3,colors='U',seen={'Counterspell':name}).watch)
        data=cube.load()
        self.assertNotIn(name,data.names('contre','U',9,{'Counterspell':name}))
        self.assertTrue(all(cube.cost(n)<=2 for n,_ in data.cards['contre']['U'] if cube.french(n) in data.names('contre','U',2,{})))
    def test_board(self):
        own=[card(ADELINE,'me',power=4)]*3
        h=spot([card(P,'opp',True)]*3+[card(I,'opp',True)],own,[ADELINE],'WU')
        self.assertEqual(h.focus,'Garde une menace en main')
        self.assertEqual(spot([card(S,'opp')]*3,colors='B',grave=[ID('Archon of Cruelty')]).focus,'Surveille son cimetière')
        self.assertEqual(spot([card(S,'opp')],colors='').label,'Couleurs adverses inconnues')
        self.assertNotIn('%',spot([card(S,'opp')],colors='B',known=False).watch)
    def test_small_groups_lean_on_average(self):
        r=cube.Risk(dict(contre=dict(U={'2':[1000,200]},W={'2':[1,1]})))
        self.assertAlmostEqual(r.rate('contre','G','2'),r.mean('contre','2'))
        self.assertLess(r.rate('contre','W','2'),.25)

class Live(unittest.TestCase):
    def play(self,event=EVENT):
        hand=[P,M,P,HELIX,BOLT,ADELINE,SOL]
        a=Archive(':memory:')
        def push(lines):
            for l in lines:a.feed(l.encode())
        push(room(event=event))
        push(server(state(gameInfo=dict(matchID='match-1',gameNumber=1,stage='GameStage_Start'),players=[dict(systemSeatNumber=1,teamId=1,lifeTotal=20)],
            zones=[zone(31,'Hand',list(range(1,8)),1),zone(35,'Hand',[90],2)],gameObjects=[obj(i+1,n) for i,n in enumerate(hand)]+[obj(90,COUNTER,2)]),
            dict(type='GREMessageType_MulliganReq',msgId=4,mulliganReq={})))
        start=construit.live(a)
        push(server(state(3,'Main1',zones=[zone(28,'Battlefield',[50,51])],gameObjects=[dict(obj(n,I,2,True),type='GameObjectType_Card') for n in (50,51)])))
        return a,start,construit.live(a)
    def test_from_log(self):
        a,start,later=self.play()
        try:
            self.assertEqual(start[1],0);self.assertEqual(start[4].focus,'Garde')
            self.assertEqual(later[4].label,'Adversaire bleu');self.assertEqual(later[4].focus,'Un contre est plausible')
            ctx=construit.chat_context(start)
            self.assertIn('Garde',instant(ctx,'Je garde ou pas ?'))
            # La main adverse n’entre jamais dans le conseil, même si le journal la contenait.
            self.assertNotIn(COUNTER,[p['card'] for p in later[3]]);self.assertFalse(a.watch.seen)
            self.assertNotIn('Azorius',construit.chat_context(later).label+construit.chat_context(later).body)
        finally:a.db.close()
    def test_other_formats(self):
        for e in ('PremierDraft_TRK_20261201','CubeDraft_Test','Historic_Ladder'):
            a,start,later=self.play(e)
            try:self.assertIsNone(start);self.assertIsNone(later)
            finally:a.db.close()
    def test_panel(self):
        a,_,_=self.play()
        s=Studio(a);s.tail.error=''
        try:
            d=s.live()
            self.assertEqual((d['mode'],d['cube'],d['hint']['focus']),('match',True,'Un contre est plausible'))
            json.dumps(d)
            s.current=d
            game=s.call('live',{})['gameKey']
            s.call('coach_note',dict(game=game,text='Garde ton contre.'))
            self.assertEqual([n['text'] for n in s.call('live',{})['coachNotes']],['Garde ton contre.'])
            a.number+=1
            self.assertEqual(s.call('live',{})['coachNotes'],[])
            with self.assertRaises(ValueError):
                s.call('coach_note',dict(game=game,text='Ancien tour'))
        finally:a.db.close()

if __name__=='__main__':unittest.main()
