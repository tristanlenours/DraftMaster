"""Brief du deck : calcul, contrôle des textes de Claude, deck validé dans Arena, bouton et rappels en partie."""
import json,tempfile,time,unittest
from pathlib import Path
from unittest import mock
import guide,narration as N,studio
from coach import lookup
from extract import db
from overlay import demo_session
from parcours import Archive
from test_commentaire import finished
from tracking import Session,Tail

EVENT='CubeDraft_Powered_20261215'
def find(name):return db.execute('select c.GrpId from Cards c join Localizations_enUS l on l.LocId=c.TitleId where l.Formatted=1 and c.IsPrimaryCard=1 and l.Loc=? order by c.rowid',(name,)).fetchone()[0]
SPELLS=['Mana Crypt','Fractured Identity','Oust','Adeline, Resplendent Cathar','Teferi, Hero of Dominaria','Stock Up','Thraben Inspector','Mana Leak','Counterspell','Jennifer Walters','Containment Priest','Clarion Conqueror',
 'Oracle of the Alpha','Malcolm, Alluring Scoundrel','Brazen Borrower','Seasoned Cryomancer','Walking Ballista','Suspicious Stowaway','Repurposed Enforcer','Zero, Incorporeal Sensate',"Proft's Eidetic Memory",'Flickerwisp','Expedition Map']
ID={n:find(n) for n in SPELLS+['Hallowed Fountain','Plains','Island']}
DECK=tuple(sorted([ID[n] for n in SPELLS]+[ID['Hallowed Fountain']]+[ID['Plains']]*8+[ID['Island']]*8))
PAIR=guide.colours(EVENT,DECK)
BASE=guide.base(EVENT,DECK,PAIR)
def named(rows):return [{lookup(n).en for n in x['cards']} for x in rows]
def answer(**more):
    n=lambda x:'«'+lookup(ID[x]).name+'»'
    r=dict(plan='Pose une menace et protège-la.',synergies=[dict(cartes=[lookup(ID['Containment Priest']).name,lookup(ID['Flickerwisp']).name],texte=f'Avec {n("Containment Priest")}, la créature exilée par {n("Flickerwisp")} ne revient pas.'),
        dict(cartes=[lookup(ID['Jennifer Walters']).name,lookup(ID['Teferi, Hero of Dominaria']).name],texte='Elle protège ton tour.')],
        pieges=[dict(cartes=[lookup(ID['Stock Up']).name],texte='Mettre en main n’est pas piocher.')],forces=['Du vol.'],faiblesses=['Peu de réponses.'],jouer=[dict(moment=x,texte='Garde tes couleurs.') for x in ('Main','Début','Fin')])
    return dict(r,**more)

class Computed(unittest.TestCase):
    def test_interactions_of_the_real_deck(self):
        self.assertIn({'Containment Priest','Flickerwisp'},named(BASE['synergies']))
        self.assertIn({'Containment Priest','Flickerwisp'},named(BASE['traps']))
        own=next(x for x in named(BASE['traps']) if 'Clarion Conqueror' in x)
        self.assertTrue({'Mana Crypt','Walking Ballista','Teferi, Hero of Dominaria'}<=own)
        self.assertTrue(BASE['strengths'] and BASE['weaknesses'] and len(BASE['play'])>=4)
    def test_chance(self):
        self.assertAlmostEqual(guide.chance(8,2,9),.59,2)
        self.assertEqual(guide.chance(40,2,9),1)
    def test_mana_counts_the_real_lands(self):
        self.assertIn('9 sources',BASE['mana']);self.assertNotIn('Ajoute',BASE['mana'])
        worse=tuple(sorted([n for n in DECK if n not in (ID['Plains'],ID['Island'])]+[ID['Plains']]*14+[ID['Island']]*2))
        self.assertIn('plus réguliers',guide.base(EVENT,worse,PAIR)['mana'])

class Checked(unittest.TestCase):
    def clean(self,r):return guide.clean(r,guide.dossier(EVENT,DECK,PAIR,BASE),DECK,N.titles())
    def test_good_answer(self):
        g=self.clean(answer())
        self.assertEqual((len(g['synergies']),len(g['traps']),len(g['play'])),(2,1,3));self.assertNotIn('«',g['synergies'][0]['text'])
    def test_only_the_faulty_point_is_removed(self):
        r=answer();r['pieges']+=[dict(cartes=['Lotus noir'],texte='Attention.'),dict(cartes=[lookup(ID['Oust']).name],texte='« Lotus noir » arrive.'),dict(cartes=[lookup(ID['Oust']).name],texte='Coûte 97 manas.')]
        self.assertEqual(len(self.clean(r)['traps']),1)
    def test_too_little_left(self):
        for r in ({},answer(synergies=[]),answer(jouer='non'),answer(faiblesses=None)):self.assertIsNone(self.clean(r))

class Validated(unittest.TestCase):
    """Ce qu’Arena écrit dans son journal après « Done »."""
    def course(self,module='CreateMatch',deck=DECK,event=EVENT):
        c=dict(CourseId='x',InternalEventName=event,CurrentModule=module)
        if deck:c['CourseDeck']=dict(MainDeck=[dict(cardId=n,quantity=deck.count(n)) for n in set(deck)])
        return c
    def tail(self,*rows):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'log';p.write_text(''.join(json.dumps(r,separators=(',',':'))+'\n' for r in rows),encoding='utf8')
            t=Tail(p);t.poll();return t
    def test_done_gives_the_list(self):
        t=self.tail(self.course('DeckSelect',None),self.course())
        self.assertEqual(t.built(EVENT),(EVENT,DECK));self.assertEqual(t.built(),(EVENT,DECK));self.assertIsNone(t.built('Autre'))
    def test_courses_list(self):self.assertEqual(self.tail(dict(Courses=[self.course()])).built(),(EVENT,DECK))
    def test_forgotten(self):
        for m,deck in (('ClaimPrize',DECK),('DeckSelect',None)):self.assertIsNone(self.tail(self.course(),self.course(m,deck)).built())
    def test_constructed_is_ignored(self):self.assertIsNone(self.tail(self.course(deck=DECK+DECK[:20])).built())

class Button(unittest.TestCase):
    def app(self,ask):
        a=Archive(':memory:');self.addCleanup(a.db.close)
        for x in (mock.patch.object(N,'load'),mock.patch.object(N,'unload'),mock.patch.object(N.Claude,'ask',ask),mock.patch.object(N,'attempt',self.attempt),mock.patch.object(N.Narrator,'start',lambda n:setattr(n,'model','claude'))):x.start();self.addCleanup(x.stop)
        app=studio.Studio(a);app.tail.error='';app.narrator=N.Narrator('claude');app.tail.session=Session()
        self.asked=[]
        return app
    @staticmethod
    def attempt(model,job):return job['ask'](model,job) if 'ask' in job else dict(reaction='',conseil='Un beau draft.')
    def wait(self,app,until):
        end=time.time()+5
        while time.time()<end:
            app.tick();b=app.live()['brief']
            if until(b):return b
            time.sleep(.01)
        self.fail(b)
    def reply(self,text):
        def ask(claude,system,body,*rest):
            self.asked.append(body);return text
        return ask
    def test_nothing_without_a_click(self):
        app=self.app(self.reply(json.dumps(answer())));app.tail.decks={EVENT:DECK}
        for _ in range(15):app.tick();b=app.live()['brief'];time.sleep(.005)
        self.assertTrue(b['ready'] and not b['asked']);self.assertEqual(self.asked,[])
    def test_click(self):
        app=self.app(self.reply(json.dumps(answer())));app.tail.decks={EVENT:DECK}
        app.call('analyse',{})
        b=app.live()['brief']
        # Le guide calculé est là tout de suite, celui de Claude le remplace après sa relecture.
        self.assertTrue(b['asked'] and b['wait'] and b['guide']['synergies'])
        b=self.wait(app,lambda b:b['deep'])
        self.assertEqual((len(self.asked),self.asked[1],b['wait']),(2,guide.AGAIN,False))
        self.assertEqual(b['guide']['mana'],BASE['mana'])
        for _ in range(10):app.tick();app.live()
        self.assertEqual(len(self.asked),2)
    def test_click_before_done(self):
        app=self.app(self.reply(json.dumps(answer())));app.tail.session=finished();app.tail.session.event=EVENT;app.tail.scene='DeckBuilder'
        self.assertFalse(app.live()['brief']['ready'])
        app.call('analyse',{});self.assertTrue(app.live()['brief']['early']);self.assertEqual(self.asked,[])
        app.tail.decks={EVENT:DECK}
        self.assertTrue(self.wait(app,lambda b:b.get('deep')))
        # Le récit du draft suit, sans se bloquer.
        end=time.time()+5
        while time.time()<end and not app.live()['bilan']['story']:app.tick();time.sleep(.01)
        self.assertEqual(app.live()['bilan']['story'],'Un beau draft.')
    def test_refusal_keeps_the_computed_guide(self):
        app=self.app(self.reply('{}'));app.tail.decks={EVENT:DECK};app.call('analyse',{})
        b=self.wait(app,lambda b:b['problem'])
        self.assertFalse(b['wait'] or b['deep']);self.assertEqual(b['guide'],BASE);self.assertEqual(len(self.asked),4)
    def test_without_ai(self):
        app=self.app(self.reply('{}'));app.tail.decks={EVENT:DECK};app.overlay['ai']=False;app.call('analyse',{})
        b=app.live()['brief'];self.assertTrue(b['asked']);self.assertFalse(b['wait'] or b['problem']);self.assertEqual(self.asked,[])

class Coach(unittest.TestCase):
    def test_reminders_need_the_cards(self):
        card=lambda n,side='me':dict(card=ID[n],side=side)
        self.assertEqual(guide.reminders(BASE,[ID['Clarion Conqueror']],[]),[])
        self.assertEqual(guide.reminders(BASE,[ID['Clarion Conqueror']],[card('Mana Crypt','opp')]),[])
        r=guide.reminders(BASE,[ID['Clarion Conqueror']],[card('Mana Crypt')])
        self.assertEqual([x['kind'] for x in r],['traps'])
        both=guide.reminders(BASE,[ID['Flickerwisp']],[card('Containment Priest')])
        self.assertEqual([x['kind'] for x in both],['traps','synergies'])
        # Le Crypte seul n’est pas un piège : c’est le Conquérant qui le bloque.
        self.assertEqual(guide.reminders(BASE,[ID['Mana Crypt'],ID['Walking Ballista']],[]),[])
    def test_in_game(self):
        a=Archive(':memory:');self.addCleanup(a.db.close)
        app=studio.Studio(a);app.tail.error='';app.tail.session=Session()
        a.playing,a.number,a.mid,a.event,a.deck,a.seat=True,1,'m',EVENT,list(DECK),1
        hand=[ID[n] for n in ('Clarion Conqueror','Mana Crypt','Oust','Adeline, Resplendent Cathar')]+[ID['Plains']]*2+[ID['Island']]
        a.replay.openers.append(hand)
        d=app.live()
        self.assertEqual(d['mode'],'match');self.assertEqual(d['brief']['now'][0]['kind'],'traps')
        self.assertIn('BRIEF DU DECK',app.ctx.body);self.assertIn('Piège · ',app.ctx.body)
    def test_shelf(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'g.json';s=guide.Shelf(p,2)
            for i in range(3):s.put(('g',i),dict(n=i))
            s=guide.Shelf(p,2);self.assertIsNone(s.get(('g',0)));self.assertEqual(s.get(('g',2)),dict(n=2))
            p.write_text('abîmé',encoding='utf8');self.assertEqual(guide.Shelf(p).rows,{})

if __name__=='__main__':unittest.main()
