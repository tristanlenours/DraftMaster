"""Note brute et note pour le deck : ce que le contexte change, et de combien."""
import unittest
import archetypes,commentaire,lands
from coach import CAP,appraise,lookup,missing,needs,profile
from overlay import demo_session
from extract import db

EVENT='CubeDraft_Powered_20261215'
def find(name):return lookup(db.execute('select c.GrpId from Cards c join Localizations_enUS l on l.LocId=c.TitleId where l.Formatted=1 and c.IsPrimaryCard=1 and l.Loc=?',(name,)).fetchone()[0])
def cards(*names):return [find(n) for n in names]
BLUE_GREEN=cards('Brazen Borrower','Cryptic Command','Force of Will','Elvish Mystic','Birds of Paradise','Ouroboroid','Daze','Tamiyo, Inquisitive Student','Malevolent Rumble','Faerie Mastermind','Sylvan Safekeeper','Oko, Thief of Crowns')

class Engine(unittest.TestCase):
    def setUp(self):self.cube=lands.load(lands.event_key(EVENT))
    def one(self,name,pool):return appraise(cards(name),pool,self.cube)[0][0]
    def test_first_pick_is_raw(self):
        for a in appraise(cards('Oust','Brazen Borrower','Skullclamp','Tropical Island'),[],self.cube)[0]:
            self.assertEqual((a.score,a.parts),(a.raw,()))
    def test_parts_explain_the_whole_gap(self):
        s=demo_session(30)
        for a in commentaire.advice(s.event,tuple(s.pack),tuple(s.pool))[0]:
            self.assertAlmostEqual(a.raw+sum(v for _,v in a.parts),a.score,delta=.03)
    def test_colours_cost_a_share(self):
        """Une carte forte hors couleurs perd plus de points qu’une carte faible, et davantage quand le deck est formé."""
        strong,weak=self.one('Lightning Bolt',BLUE_GREEN),self.one('Carnage Interpreter',BLUE_GREEN)
        self.assertIn('rouge',strong.parts[0][0])
        self.assertLess(strong.parts[0][1],weak.parts[0][1])
        self.assertLess(weak.parts[0][1],0)
        self.assertGreater(self.one('Lightning Bolt',BLUE_GREEN[:2]).score,strong.score)
    def test_habits_never_beat_a_clear_gap(self):
        """Régression du 26 décembre : les bonus de courbe et de rôle passaient devant la force des cartes."""
        for name in ('Carnivorous Cultivator','Memory Lapse','Flitterwing Nuisance'):
            a=self.one(name,BLUE_GREEN)
            self.assertLessEqual(a.score-a.raw,CAP+.01)
    def test_hybrid_and_phyrexian(self):
        self.assertEqual(needs(find('Figure of Destiny')),('WR',))
        self.assertEqual(missing(find('Figure of Destiny'),'UR'),'')
        self.assertEqual(missing(find('Gitaxian Probe'),'RG'),'')
        self.assertEqual(missing(find('Lightning Helix'),'UG'),'WR')
        self.assertIn(find('Vibrance'),profile([*BLUE_GREEN,find('Vibrance')])[1])
    def test_counterspells_are_answers(self):
        self.assertIn('contre',find('Memory Lapse').tags)
        self.assertEqual(commentaire.kind(find('Memory Lapse')),'un contresort à 2 manas')
        self.assertGreater(appraise(cards('Skullclamp'),BLUE_GREEN,self.cube)[1][3],1)
    def test_lands(self):
        own,half,none=(self.one(n,BLUE_GREEN) for n in ('Tropical Island','Stomping Ground','Sacred Foundry'))
        self.assertGreater(own.score,own.raw)
        self.assertGreater(half.score,none.score)
    def test_sources(self):
        """Une carte ajoutée depuis novembre 2025 s’appuie sur un relevé récent, pas sur son texte."""
        card=find('Orcish Bowmasters')
        self.assertIsNone(self.cube.cards.get(lands.normalized(card.en)))
        self.assertTrue(self.cube.known(card))
        self.assertGreater(self.cube.rating(card),8)
        self.assertIn('GIH',self.cube.describe(card))
        self.assertFalse(self.cube.known(find('Hexdrinker')))
    def test_plan_only_breaks_ties(self):
        ids=tuple(c.id for c in BLUE_GREEN)
        self.assertIsNone(archetypes.compass('PremierDraft_ZZZ_2026',BLUE_GREEN))
        for a in commentaire.advice(EVENT,tuple(c.id for c in cards('Loch Mare','Quantum Riddler','Skullclamp')),ids)[0]:
            self.assertLessEqual(sum(v for _,v in a.parts if v>0),CAP+.02)

if __name__=='__main__':unittest.main()
