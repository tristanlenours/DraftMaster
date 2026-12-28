"""Note brute et note pour le deck : ce que le moteur commun change, et ce que Lumen affiche quand il manque."""
import tempfile,time,unittest
from pathlib import Path
from unittest import mock
import archetypes,commentaire,construction,lands,lecture,moteur,nuage,studio
from coach import lookup
from moteur import outside
from parcours import Archive
from overlay import demo_session
from extract import db

EVENT='CubeDraft_Powered_20261215'
def find(name):return lookup(db.execute('select c.GrpId from Cards c join Localizations_enUS l on l.LocId=c.TitleId where l.Formatted=1 and c.IsPrimaryCard=1 and l.Loc=?',(name,)).fetchone()[0])
def cards(*names):return [find(n) for n in names]
BLUE_GREEN=cards('Brazen Borrower','Cryptic Command','Force of Will','Elvish Mystic','Birds of Paradise','Ouroboroid','Daze','Tamiyo, Inquisitive Student','Malevolent Rumble','Faerie Mastermind','Sylvan Safekeeper','Oko, Thief of Crowns')

# Le plan ne vaut jamais plus de 0,3 point, la courbe pas davantage.
CAP=.3

class Ranking(unittest.TestCase):
    def setUp(self):self.cube=lands.load(lands.event_key(EVENT))
    def one(self,name,pool):return moteur.rank(cards(name),pool,self.cube)[0][0]
    def test_first_pick_is_raw(self):
        for a in moteur.rank(cards('Oust','Brazen Borrower','Skullclamp','Tropical Island'),[],self.cube)[0]:
            self.assertAlmostEqual(a.score,a.raw,delta=.001)
            self.assertEqual(a.parts,())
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
        self.assertEqual(find('Figure of Destiny').cost,'{R/W}')
        self.assertEqual(outside(find('Figure of Destiny'),BLUE_GREEN),'W')
        self.assertEqual(outside(find('Gitaxian Probe'),cards('Lightning Bolt','Fury')),'')
        self.assertEqual(outside(find('Lightning Helix'),BLUE_GREEN),'WR')
        self.assertIn(find('Vibrance'),moteur.colours([*BLUE_GREEN,find('Vibrance')],self.cube)[1])
    def test_counterspells_are_answers(self):
        self.assertIn('contre',find('Memory Lapse').tags)
        self.assertEqual(commentaire.kind(find('Memory Lapse')),'un contresort à 2 manas')
        self.assertGreater(moteur.rank(cards('Skullclamp'),BLUE_GREEN,self.cube)[1][3],1)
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
        self.assertIsNone(archetypes.guide('PremierDraft_ZZZ_2026'))
        for a in commentaire.advice(EVENT,tuple(c.id for c in cards('Loch Mare','Quantum Riddler','Skullclamp')),ids)[0]:
            self.assertLessEqual(sum(v for _,v in a.parts if v>0),CAP+.02)

    def test_unknown_card_comes_last(self):
        ranked=moteur.rank([lookup(-1),*cards('Oust')],BLUE_GREEN,self.cube)[0]
        self.assertEqual([a.card.id for a in ranked],[find('Oust').id,-1])
        self.assertIn('absente',ranked[1].why)

ECHO='''import {createInterface} from "node:readline";
for await (const line of createInterface({input:process.stdin})) {
  const {id}=JSON.parse(line);
  %s
}'''
REPLY='console.log(JSON.stringify({v:1,id:%s,items:[{deck:{colors:["U"],playable:[]},ranked:[]}]}));'
class Process(unittest.TestCase):
    """Avec un faux moteur : ses pannes ne doivent jamais arrêter ni bloquer Lumen."""
    def setUp(self):
        folder=tempfile.TemporaryDirectory();self.addCleanup(folder.cleanup)
        self.script=Path(folder.name)/'moteur.ts'
        self.engine=moteur.Engine()
        for name,value in (('SCRIPT',self.script),('REST',0)):
            p=mock.patch.object(moteur,name,value);p.start();self.addCleanup(p.stop)
        # Le processus se ferme avant le dossier : Windows garde sinon le fichier ouvert.
        self.addCleanup(self.engine.stop)
    def write(self,body):self.script.write_text(ECHO%body,encoding='utf8')
    def test_one_hidden_process(self):
        self.write(REPLY%'id')
        with mock.patch.object(moteur.subprocess,'Popen',wraps=moteur.subprocess.Popen) as run:
            for _ in range(3):self.assertEqual(self.engine.ask({})['deck']['colors'],['U'])
            self.assertEqual(run.call_count,1)
            self.assertEqual(run.call_args[1]['creationflags'],moteur.subprocess.CREATE_NO_WINDOW)
        process=self.engine.process
        self.engine.stop()
        self.assertIsNotNone(process.poll())
    def test_late_answer_is_ignored(self):
        self.write(REPLY%'"ancienne"'+REPLY.replace('["U"]','["G"]')%'id')
        self.assertEqual(self.engine.ask({})['deck']['colors'],['G'])
    def test_silent_engine_is_cut_then_restarted(self):
        self.write(REPLY%'id')
        self.engine.ask({})
        self.engine.stop()
        self.write('')
        with mock.patch.object(moteur,'START',.4),self.assertRaises(moteur.Down):self.engine.ask({})
        self.assertIsNone(self.engine.process)
        self.write(REPLY%'id')
        self.assertTrue(self.engine.ask({}))
    def test_ready_engine_never_holds_the_loop(self):
        self.write('if(id==="1"){'+REPLY%'id'+'}')
        self.engine.ask({})
        start=time.monotonic()
        with self.assertRaises(moteur.Down):self.engine.ask({})
        self.assertLess(time.monotonic()-start,moteur.WAIT+.3)
    def test_crash_and_missing_node(self):
        self.write('process.exit(1)')
        with self.assertRaises(moteur.Down):self.engine.ask({})
        with mock.patch.object(moteur.serveur,'node',return_value=None),self.assertRaises(moteur.Down):self.engine.ask({})
    def test_refused_request_is_a_bug_not_an_outage(self):
        self.write('console.log(JSON.stringify({v:1,id,error:{code:"INVALID_REQUEST",message:"note hors de 0 à 10"}}));')
        with self.assertRaisesRegex(moteur.Refused,'note hors'):self.engine.ask({})
        self.assertIsNone(self.engine.process.poll())

class Outage(unittest.TestCase):
    """Moteur absent : note brute seulement, annoncée, et rien d’inventé."""
    def setUp(self):
        self.s=demo_session(30)
        moteur.assess.cache_clear()
        self.p=mock.patch.object(moteur.engine,'ask',side_effect=moteur.Down);self.p.start();self.addCleanup(self.p.stop)
        self.addCleanup(moteur.assess.cache_clear)
    def test_draft_falls_back_to_raw_notes(self):
        s=self.s
        d,choices,_=studio.draft(s.pack,s.pool,s.event,s.packs,s.current)
        self.assertTrue(all(c['why']==moteur.OFF and not c['parts'] and c['fit']==c['power'] for c in d['items']))
        self.assertEqual([v for _,v,_ in choices],sorted((v for _,v,_ in choices),reverse=True))
        self.assertEqual((d['tip'],d['stats'][0]),(moteur.SILENT,''))
        self.assertEqual(lecture.read(s.event,s.packs,s.picks,s.current)['title'],moteur.OFF)
    def test_panel_says_so(self):
        app=studio.Studio(Archive(':memory:'))
        app.tail.session,app.tail.error=self.s,''
        self.assertEqual(app.live()['warning'],moteur.SILENT)
    def test_nothing_is_built_on_a_guess(self):
        for work in (lambda:construction.trim(tuple(self.s.pool),self.s.event),lambda:construction.build(self.s.pool,self.s.event)):
            with self.assertRaises(moteur.Down):work()
    def test_stopping_mid_comment(self):
        s=self.s
        with mock.patch.object(commentaire,'before',side_effect=moteur.Down):self.assertEqual(commentaire.tip(s.event,s.current,s.pack,s.pool,s.packs),moteur.SILENT)
    def test_outage_is_not_remembered(self):
        s=self.s
        self.assertEqual(commentaire.advice(s.event,s.pack,s.pool)[0][0].why,moteur.OFF)
        self.p.stop()
        try:self.assertNotEqual(commentaire.advice(s.event,s.pack,s.pool)[0][0].why,moteur.OFF)
        finally:self.p.start()

if __name__=='__main__':unittest.main()
