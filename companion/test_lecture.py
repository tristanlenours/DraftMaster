"""Lecture d’ensemble du bandeau, tri du pool et repères de construction. Aucune fenêtre d’Arena n’est nécessaire."""
import tempfile,unittest
from pathlib import Path
import commentaire,construction,coupes,flux,lecture,medaillon,studio
from coach import lookup,missing
from overlay import demo_session
from parcours import Archive
from tracking import Session

s=demo_session(44)
POOL=tuple(n for k in sorted(s.picks) for n in s.picks[k])+(s.packs[(3,15)][0],)
def said(k,packs=s.packs,picks=s.picks,event=s.event):return lecture.read(event,packs,picks,k)

class Ribbon(unittest.TestCase):
    def test_no_repeat_and_short(self):
        rows=[r for k in sorted(s.packs) if (r:=said(k))]
        self.assertGreater(len(rows),25)
        for r in rows:self.assertLessEqual(len(r['text']),lecture.LIMIT)
        texts=[r['text'] for r in rows if r['topic'] not in ('calme','niveau')]
        self.assertEqual(len(texts),len(set(texts)))
        self.assertGreater(len({r['topic'] for r in rows}),6)
    def test_only_the_past(self):
        for k in ((1,9),(2,4),(3,10)):
            self.assertEqual(said(k),said(k,{q:v for q,v in s.packs.items() if q<=k},{q:v for q,v in s.picks.items() if q<k}))
    def test_rare_cards_are_noticed(self):
        # Marche temporelle encore là au choix 3, puis Déférence revenue au choix 11.
        r=said((1,3));self.assertEqual(r['topic'],'tardive');self.assertIn('Time Walk',r['text'])
        r=said((2,11));self.assertEqual(r['topic'],'tour');self.assertIn('Remand',r['text'])
    def test_level_matches_real_boosters(self):
        # Sur les boosters du relevé, le rang moyen est de moitié par construction.
        key=flux.event(s.event)
        for p in (1,5,9):
            v=[commentaire.richness(s.event,p,x) for x in commentaire.levels(key)[p]]
            self.assertAlmostEqual(sum(v)/len(v),.5,2)
        self.assertGreater(commentaire.richness(s.event,1,9.9),.95)
        self.assertLess(commentaire.richness(s.event,1,1),.05)
    def test_other_format(self):
        for k in ((1,1),(1,9),(2,2),(3,15)):
            r=said(k,event='PremierDraft_ZZZ_20261201')
            if r:self.assertNotIn('%',r['text']);self.assertNotIn('sur dix',r['text'])
    def test_missing_booster(self):
        self.assertIsNone(said((3,16)))

class Trim(unittest.TestCase):
    def test_forty_cards_two_colours(self):
        t=construction.trim(POOL,s.event)
        pair=commentaire.State(s.event,POOL).pair
        self.assertEqual(sorted(c['id'] for c in t['cards']),sorted(POOL))
        self.assertEqual(t['spells']+t['lands'],40);self.assertEqual(sum(t['curve']),t['spells'])
        for c in t['cards']:
            card=lookup(c['id'])
            if card.land:continue
            self.assertEqual(c['kind']=='couleur',bool(missing(card,pair)),c['en'])
            self.assertEqual(bool(c['tag']),bool(c['kind']))
        self.assertLessEqual(sum(c['kind']=='limite' for c in t['cards']),2)
    def test_raw_scores(self):
        from extract import db
        island=db.execute("select c.GrpId from Cards c join Localizations_enUS l on l.LocId=c.TitleId where l.Formatted=1 and c.IsPrimaryCard=1 and l.Loc='Island'").fetchone()[0]
        t=construction.trim(POOL+(island,),s.event)
        for c in t['cards']:
            if c['en']=='Island':self.assertEqual(c['raw'],'')
            else:self.assertEqual(c['raw'].lstrip('≈'),commentaire.number(max(0,min(10,commentaire.note(s.event,lookup(c['id']))))),c['en'])
    def test_a_mox_of_your_colours_is_a_land(self):
        from extract import db
        find=lambda name:lookup(db.execute('select c.GrpId from Cards c join Localizations_enUS l on l.LocId=c.TitleId where l.Formatted=1 and c.IsPrimaryCard=1 and l.Loc=?',(name,)).fetchone()[0])
        moxen=dict(W='Mox Pearl',U='Mox Sapphire',B='Mox Jet',R='Mox Ruby',G='Mox Emerald')
        for k,name in moxen.items():self.assertEqual(construction.mox(find(name)),k)
        # Ceux qui demandent une condition ne remplacent pas un terrain, ni les autres accélérations.
        for name in ('Chrome Mox','Mox Diamond','Mox Opal','Sol Ring','Mana Crypt','Island'):self.assertEqual(construction.mox(find(name)),'',name)
        pool=tuple(n for n in POOL if not construction.mox(lookup(n)));pair=commentaire.State(s.event,pool).pair
        fill=next(c['id'] for c in construction.trim(pool,s.event)['cards'] if not c['land'] and not c['kind'])
        pool+=(fill,)*25
        plain=construction.trim(pool,s.event);self.assertEqual((plain['spells'],plain['lands'],plain['mox']),(23,17,0))
        for k,name in moxen.items():
            t=construction.trim(pool+(find(name).id,),s.event)
            self.assertEqual((t['spells'],t['lands'],t['mox']),(24,16,1) if k in pair else (23,17,0),name)
    def test_no_colours_no_advice(self):
        self.assertIsNone(construction.trim((),s.event))
    def test_lands(self):
        from extract import db
        find=lambda name:lookup(db.execute('select c.GrpId from Cards c join Localizations_enUS l on l.LocId=c.TitleId where l.Formatted=1 and c.IsPrimaryCard=1 and l.Loc=?',(name,)).fetchone()[0])
        # Payer deux points de vie évite d’arriver engagé.
        self.assertFalse(construction.slow(find('Breeding Pool')))
        self.assertTrue(construction.slow(find('Undercity Sewers')))

CARDS=[dict(id=i,en=en,name=fr,kind=kind,tag=tag) for i,(en,fr,kind,tag) in enumerate([('Mana Crypt','Crypte de mana','',''),('Malcolm, Alluring Scoundrel','Malcolm, vaurien attirant','',''),
    ('Dauthi Voidwalker','Marchevide dauthi','couleur','Demande du noir'),('Expedition Map','Carte d’expédition','limite','À discuter · 2,8'),('Salt Vampire','Vampire de sel','couleur','Demande du noir')])]
class Marks(unittest.TestCase):
    def test_names(self):
        for text,i in [('Mana Crypt',0),('Malcolm, Alluring Sco...',1),('Malcolm, Alluring',1),('Marchevide dauthi',2),('Ex dition Ma',3),('Salt Vampire 1',4)]:
            self.assertEqual(coupes.match(text,CARDS)['id'],i,text)
        for text in ('Island','lx','Done','Draft Deck','53/40 Cards',''):self.assertIsNone(coupes.match(text,CARDS),text)
    def test_count(self):
        self.assertEqual(coupes.total([dict(text='Draft Deck',y=1),dict(text='53/40 Cards',y=2)]),53)
        # Un deck de construit n’est pas concerné.
        self.assertIsNone(coupes.total([dict(text='61/60 Cards',y=2)]))
        self.assertEqual([coupes.verdict(n) for n in (53,40,39,37,None)],['Encore 13 à retirer','Le compte est bon : 40 cartes','Il manque 1 carte','Il manque 3 cartes',''])
    def test_only_marked_rows(self):
        rows=[dict(text=c['en'],y=100+50*i) for i,c in enumerate(CARDS)]
        self.assertEqual([(y,c['id']) for y,c in coupes.marks(rows,CARDS)],[(200,2),(250,3),(300,4)])
    def test_pool_titles(self):
        H=1153;line=lambda text,x,y,h=13:dict(text=text,x=x,y=y,h=h)
        cards=[c|dict(raw='5,0') for c in CARDS]
        rows=[line('Mana Crypt',72,100),line('Artifact',72,300),line('Salt Vampire',380,100),line('Creature - Vampire',384,298),
            # Nom cité dans un texte de règles, titre de la carte agrandie, lecture trop courte, puis carte absente du pool.
            line('Expedition Map',690,330,11),line('and draw a card.',691,345,11),line('Dauthi Voidwalker',1163,120,25),line('Mal',990,100),line('Island',1302,100)]
        self.assertEqual([(x,y,k['id']) for x,y,k in coupes.titles(rows,cards,H)],[(72,100,0),(380,100,4)])
        self.assertEqual(coupes.titles(rows,CARDS,H),())
    def test_drawing_scores(self):
        W,H=2050,1153;y=coupes.zone(W,H)[1]
        kept,cut,twice=CARDS[0]|dict(raw='≈8,8'),CARDS[2]|dict(raw='5,1'),CARDS[1]|dict(raw='6,0',copies=2)
        with medaillon.Sheet(W,H) as sheet:
            coupes.paint(sheet,((100,kept),(200,cut),(300,twice)),None,False,((400,500,kept),));raw=sheet.pixels()
        alpha=lambda x,y:raw[(int(y)*W+int(x))*4+3];left=W-coupes.ROW[0]*H
        for row in (100,200):self.assertTrue(alpha(left+30,y+row))
        # Deux exemplaires : le nombre écrit par Arena reste visible, la note passe à gauche.
        self.assertEqual(alpha(left+24,y+300),0);self.assertTrue(alpha(left-20,y+300))
        for row in (100,200,300):
            for x in (.30,.2,.1,.03):self.assertEqual(alpha(W-x*H,y+row),0)
        self.assertTrue(alpha(430,500-.0265*H))
        for x in (400,430,470):self.assertEqual(alpha(x,500),0)
    def test_pool_stays_clear_of_the_list(self):
        for W,H in ((2050,1153),(1454,1153),(2560,1440)):
            x,_,w,_=coupes.shelf(W,H);self.assertLess(x+w,W-coupes.ROW[0]*H)
    def test_drawing(self):
        W,H=2050,1153
        with medaillon.Sheet(W,H) as sheet:
            coupes.paint(sheet,((200,CARDS[2]),),53);raw=sheet.pixels()
        alpha=lambda x,y:raw[(int(y)*W+int(x))*4+3]
        y=coupes.zone(W,H)[1]+200
        self.assertTrue(alpha(W-coupes.ROW[0]*H+8,y))
        # Le nom et le coût de la carte restent lisibles.
        for x in (.30,.2,.1,.03):self.assertEqual(alpha(W-x*H,y),0)
    def test_reader(self):
        """Le vrai programme de lecture de Windows, sur un texte dessiné ici."""
        import struct
        W,H=700,120
        with medaillon.Sheet(W,H) as sheet:
            sheet.box(0,0,W,H,1,fill='#ffffff');sheet.text(W/2,H/2,'Dauthi Voidwalker',40,'#101010');raw=sheet.pixels()
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'texte.bmp'
            r=coupes.Reader(p)
            try:
                for _ in range(2):
                    p.write_bytes(struct.pack('<2sIHHI',b'BM',54+len(raw),0,0,54)+struct.pack('<IiiHHIIiiII',40,W,-H,1,32,0,len(raw),0,0,0,0)+raw)
                    rows=r.ask()
                self.assertEqual(coupes.match(rows[0]['text'],CARDS)['id'],2);self.assertAlmostEqual(rows[0]['y'],H/2,delta=12)
            finally:r.close()
            self.assertFalse(p.exists())

class Panel(unittest.TestCase):
    def test_review_only_after_the_draft(self):
        a=Archive(':memory:');self.addCleanup(a.db.close)
        app=studio.Studio(a);app.tail.error='';app.tail.session=demo_session(20);app.tail.scene='Draft'
        d=app.live()
        self.assertEqual(d['mode'],'draft');self.assertNotIn('voice',d);self.assertTrue(d['reading']['text'])
        full=demo_session(44);full.picks[(3,15)]=(full.packs[(3,15)][0],);full.done=True
        app.tail.session=full;app.tail.scene='DeckBuilder'
        d=app.live()
        self.assertTrue(d['building']);self.assertEqual(len(d['bilan']['cards']),45)
        self.assertEqual(d['bilan']['title'],'Draft terminé');self.assertLessEqual(len(d['bilan']['moments']),4)
        app.tail.session=Session();self.assertIsNone(app.live()['bilan'])

if __name__=='__main__':unittest.main()
