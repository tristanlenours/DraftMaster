"""Note de cube et lecture de table. Drafts simulés, sans réseau."""
import csv,gzip,tempfile,unittest
from pathlib import Path
import flux,lands,moteur
from coach import lookup
from flux import Table,aggregate
from studio import draft
from overlay import demo_session

EVENT='CubeDraft_Powered_20261215'
def archive(path,drafts):
    names=[f'Carte, {i}' for i in range(20)]
    with gzip.open(path,'wt',encoding='utf8',newline='') as f:
        w=csv.writer(f)
        w.writerow(['draft_id','pack_number','pick_number','pick',*['pack_card_'+n for n in names],*['pool_'+n for n in names]])
        for uid,looks in drafts:
            for b,p,cards,pick in looks:w.writerow([uid,b-1,p-1,names[pick],*[int(i in cards) for i in range(20)],*[0]*20])
    return names

class Reading(unittest.TestCase):
    def test_aggregate(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'a.gz'
            names=archive(p,[('x',[(1,1,range(15),0),(1,9,[3,4,5,6,7,8,9],3)]),('y',[(1,1,range(15),1),(1,9,[4],4)])])
            data=aggregate(p)
        self.assertEqual(data['drafts'],2)
        c=data['cards'][names[3]]
        self.assertEqual((c['seen'][0],c['seen'][8],c['base'][0],c['back'][0],c['taken']),(2,1,2,1,[9,1]))
        # La carte prise ne compte pas parmi celles qui pouvaient revenir.
        self.assertEqual(data['cards'][names[0]]['base'][0],1)
    def test_flow(self):
        cards={k+str(i):dict(seen=[1000]+[500]*14,base=[0]*7,back=[0]*7,taken=[1,1]) for k in 'WUBRG' for i in range(20)}
        t=Table(dict(drafts=1,cards=cards))
        colors=lambda n:n[0].upper()
        z=t.flow([(p,['R1','R2','R3','R4','U1']) for p in range(2,9)],colors)
        self.assertEqual(max(z,key=z.get),'R')
        self.assertGreater(z['R'],1.5)
        self.assertLess(z['G'],0)
        even=t.flow([(p,['W1','U1','B1','R1','G1']) for p in range(2,9)],colors)
        self.assertTrue(all(abs(v)<1e-6 for v in even.values()))
        self.assertEqual(set(t.flow([],colors).values()),{0})
    def test_local_data(self):
        t=flux.load(flux.event(EVENT))
        self.assertGreater(t.drafts,40000)
        # Presque jamais laissé : trop peu de cas pour annoncer un retour.
        self.assertIsNone(t.wheel('Black Lotus',1))
        self.assertTrue(0<t.wheel('Ajani, Nacatl Pariah',3)<.1)
        self.assertGreater(t.wheel('Savannah',1),t.wheel('Lightning Bolt',1))
        self.assertIsNone(t.wheel('Black Lotus',9))
        self.assertIsNone(t.wheel('Carte absente',1))
        self.assertFalse(flux.event('PremierDraft_TRK_20261101'))
        self.assertFalse(flux.event('PickTwoDraft_TRK_20261101'))
        self.assertTrue(flux.event('TradCubeDraft_Powered_20261215'))
    def test_live_uses_only_seen_packs(self):
        s=demo_session(8)
        a=draft(s.pack,s.pool,s.event,s.packs,s.current)[0]
        self.assertEqual(s.current,(1,9))
        self.assertTrue(any('Jitte' in x for x in a['table']))
        self.assertTrue(all(i['back'] is None for i in a['items']))
        for i in range(45):
            t=demo_session(i)
            notes=draft(t.pack,t.pool,t.event,t.packs,t.current)[0]['table']
            if any('passe plus' in x for x in notes):self.assertTrue(t.current[0]==2 and t.current[1]<=3)
            if any('inattendu' in x for x in notes):self.assertTrue(9<=t.current[1]<=12)
        plain=draft(s.pack,s.pool,s.event)[0]
        self.assertEqual([i['id'] for i in a['items']],[i['id'] for i in plain['items']])
        self.assertEqual(plain['table'],[])

class Rating(unittest.TestCase):
    def setUp(self):
        self.cube=lands.load(lands.event_key(EVENT))
        colors=flux.palette()
        from extract import db
        self.find=lambda name:lookup(db.execute('select c.GrpId from Cards c join Localizations_enUS l on l.LocId=c.TitleId where l.Formatted=1 and c.IsPrimaryCard=1 and l.Loc=?',(name,)).fetchone()[0])
    def test_results_lead(self):
        rate=lambda n:self.cube.rating(self.find(n))
        self.assertGreater(rate('Luminarch Aspirant'),rate('Vampiric Tutor'))
        self.assertGreater(rate('Black Lotus'),8)
        # Une carte sans données reste proche de la moyenne, sans être exclue.
        self.assertIn('estimée',self.cube.describe(self.find('Hexdrinker'),True))
        self.assertTrue(4<rate('Hexdrinker')<7)
    def test_other_formats_unchanged(self):
        ds=lands.load('TRK.PremierDraftCombined')
        c=self.find('Luminarch Aspirant')
        self.assertFalse(ds.rated)
        self.assertEqual(ds.rating(c),c.power)
    def test_every_card_can_be_ranked(self):
        # Régression : certaines synergies réciproques arrêtaient le conseil en plein draft.
        s=demo_session(44)
        cards=list({n:lookup(n) for p in s.packs.values() for n in p}.values())
        for i in range(0,len(cards)-15,9):
            ranked=moteur.rank(cards[i:i+15],cards,self.cube)[0]
            self.assertEqual(len(ranked),15)
            self.assertNotEqual(ranked[0].why,moteur.OFF)

if __name__=='__main__':unittest.main()
