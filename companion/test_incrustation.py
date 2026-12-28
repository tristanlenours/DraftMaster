"""Notes posées sur les cartes : ordre, calage et réglages. Aucune fenêtre d’Arena n’est nécessaire."""
import json,tempfile,tkinter as tk,unittest
from pathlib import Path
import incrustation as inc,medaillon
from coach import lookup
from overlay import demo_session
from parcours import Archive
from studio import Studio,draft
from tracking import Tail

W,H=2050,1153
GRID=[.05,.12,.14,.27]
class Grid(unittest.TestCase):
    def test_order(self):
        s=demo_session(0)
        order=inc.arrange(s.pack)
        self.assertEqual(sorted(order),sorted(s.pack))
        names=[lookup(n).en for n in order]
        # Mythiques par couleur, puis rares avec les terrains après les sorts, puis communes.
        self.assertEqual(names[:2],['Seasoned Cryomancer','Timetwister'])
        self.assertLess(names.index("Umezawa's Jitte"),names.index('Savannah'))
        self.assertLess(names.index('Savannah'),names.index('Witherbloom Apprentice'))
        self.assertEqual(names[-1],'Aether Spellbomb')
        self.assertEqual(inc.arrange([999999999,s.pack[0]])[-1],999999999)
    def test_two_clicks(self):
        for view in inc.VIEWS:
            grid=GRID if view=='liste' else [.02,.1,.09,.3]
            for count in (15,14,10,view=='liste' and 7 or 10):
                i=inc.target(view,count)
                a,b=(inc.corner(grid,view,k,W,H) for k in (0,i))
                for x,y in zip(grid,inc.solve(a,b,i,view,W,H)):self.assertAlmostEqual(x,y,4)
        self.assertIsNone(inc.target('liste',5))
        self.assertIsNone(inc.target('colonnes',8))
        self.assertIsNone(inc.solve((100,100),(100,100),14,'liste',W,H))
        self.assertIsNone(inc.solve((900,900),(100,100),14,'liste',W,H))
        self.assertIsNone(inc.corner(GRID,'liste',15,W,H))
    def test_same_grid_when_resized(self):
        self.assertEqual(inc.slot('liste',2050,1153),inc.slot('liste',1280,720))
        self.assertEqual(inc.slot('liste',1280,800),'liste 16:10')
        x,y=inc.corner(GRID,'liste',7,W,H)
        u,v=inc.corner(GRID,'liste',7,W/2,H/2)
        self.assertAlmostEqual(x/2,u);self.assertAlmostEqual(y/2,v)
    def test_hover(self):
        x,y=inc.corner(GRID,'liste',7,W,H)
        self.assertEqual(inc.hovered(GRID,'liste',15,(x+20,y+20),W,H),7)
        self.assertIsNone(inc.hovered(GRID,'liste',7,(x+20,y+20),W,H))
        self.assertIsNone(inc.hovered(GRID,'liste',15,(5,5),W,H))
    def test_badges(self):
        s=demo_session(2)
        items=draft(s.pack,s.pool,s.event,s.packs,s.current)[0]['items']
        order=inc.arrange(s.pack)
        labels=inc.badges(order,items)
        self.assertEqual(sorted(l.rank for l in labels),list(range(1,len(items)+1)))
        self.assertEqual(labels[order.index(items[0]['id'])].rank,1)
        self.assertTrue(any(l.raw.startswith('≈') for l in labels))
        self.assertTrue(any(l.back.endswith('%') for l in labels))
        self.assertEqual(sum(l.best for l in labels),1)
        self.assertEqual(inc.badges([5,5],[dict(id=5,power=None)]),[inc.Badge(1,'—','—')]*2)
    def test_two_readings(self):
        """La carte la plus forte seule est signalée quand le deck en préfère une autre, avec la raison chiffrée."""
        items=[dict(id=1,power=5.0,fit=5.1,parts=[('Sert ton plan',.1)],why='Sert ton plan'),dict(id=2,power=5.2,fit=5.0,parts=[],why=''),dict(id=3,power=6.8,fit=4.9,parts=[('Demande du blanc',-1.9)],why='')]
        a,b,c=inc.badges([1,2,3],items)
        self.assertTrue(a.best and b.close and c.strongest)
        self.assertFalse(a.strongest or b.strongest or c.best or c.close)
        self.assertEqual((c.fit,c.raw,c.reason),('4,9','6,8','Demande du blanc −1,9'))
        # Si la plus forte est aussi la meilleure pour le deck, un seul ruban suffit.
        self.assertFalse(any(x.strongest for x in inc.badges([1,3],[dict(items[2],fit=7),items[0]])))
    def test_drawing(self):
        with medaillon.Sheet(W,H) as blank:self.assertFalse(any(blank.pixels()))
        for view,grid in (('liste',GRID),('colonnes',[.02,.1,.09,.3])):
            with medaillon.Sheet(W,H) as sheet:
                labels=[inc.Badge(i+1,'7,2','≈6,8','40 %',score,i==0,i==2,i==1,'Demande du noir et du rouge, en plus d’une très longue raison −1,8' if i<3 else '') for i,score in enumerate([8,6,5,4,2]*3)]
                inc.paint(sheet,grid,view,labels)
                raw=sheet.pixels()
                self.assertTrue(any(raw))
                # Le centre d’une carte reste visible.
                x,y=inc.corner(grid,view,6,W,H)
                at=(int(y+grid[3]*H*.4)*W+int(x+grid[2]*W*.46))*4
                self.assertEqual(raw[at+3],0)
                self.assertEqual(sheet.png()[:4],b'\x89PNG')
        self.assertEqual([medaillon.tier(v) for v in (9,6,5,4,1)],['feu','or_','argent','bronze','faible'])

    def test_reason_leaves_text_readable(self):
        """La raison tient sur l’illustration : elle ne touche ni la ligne de type ni le texte de la carte."""
        for view,grid in (('liste',GRID),('colonnes',[.02,.1,.09,.3])):
            for score,best in ((8,True),(5.3,False),(2,False)):
                def drawn(reason):
                    with medaillon.Sheet(W,H) as sheet:
                        inc.paint(sheet,grid,view,[inc.Badge(1,'5,3','5,9',score=score,best=best,reason=reason)])
                        return sheet.pixels()
                with_,without=drawn('Une seule de tes couleurs −0,6'),drawn('')
                rows=[y for y in range(H) if with_[y*W*4:(y+1)*W*4]!=without[y*W*4:(y+1)*W*4]]
                top,tall=grid[1]*H,grid[3]*H*.96
                self.assertTrue(rows)
                self.assertGreater(rows[0],top+tall*.4)
                self.assertLess(rows[-1],top+tall*.55)

class Settings(unittest.TestCase):
    def test_scene(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'Player.log'
            line='[UnityCrossThreadLogger]Client.SceneChange {"fromSceneName":"Home","toSceneName":"%s","initiator":"User"}\n'
            p.write_text(line%'Draft')
            t=Tail(p);t.poll()
            self.assertEqual(t.scene,'Draft')
            with p.open('a') as f:f.write(line%'Store')
            self.assertTrue(t.poll())
            self.assertEqual(t.scene,'Store')
            self.assertFalse(t.session.warning)
    def test_studio(self):
        with tempfile.TemporaryDirectory() as d:
            a=Archive(Path(d)/'essai.sqlite3')
            s=Studio(a)
            try:
                self.assertIsNone(s.settings)
                s.settings=Path(d)/'incrustation.json'
                s.call('overlay',dict(ask=True))
                self.assertTrue(s.call('live',{})['overlay']['ask'])
                self.assertFalse(s.settings.exists())
                s.call('overlay',dict(ask=False,key='liste 16:9',grid=GRID,on=True))
                saved=json.loads(s.settings.read_text(encoding='utf8'))
                self.assertEqual(saved,dict(on=True,view='liste',grids={'liste 16:9':GRID},ai=True,engine='claude'))
                for bad in [dict(key='liste 16:9',grid=[1,2]),dict(key='x 16:9',grid=GRID),dict(key='liste 16:9',grid=[.1,.1,.1,'x'])]:
                    with self.assertRaises(ValueError):s.call('overlay',bad)
                s.call('overlay',dict(view='inconnue'))
                self.assertEqual(json.loads(s.settings.read_text(encoding='utf8')),saved)
                s.tail.session=demo_session(3)
                s.tail.error=''
                for scene,seen in [('Draft',True),('Home',False)]:
                    s.tail.scene=scene
                    live=s.live()
                    self.assertEqual((live['mode'],live['visible'],len(live['order'])),('draft',seen,12))
            finally:a.db.close()

class Clicks(unittest.TestCase):
    def test_window(self):
        root=tk.Tk();root.withdraw()
        try:
            n=inc.Notes(root)
            front=inc.U.GetForegroundWindow()
            for _ in range(2):
                n.draw((-9000,-9000,W,H),GRID,'liste',[inc.Badge(1,'7,5','6,9',score=7.5,best=True)]*15);root.update()
                style=inc.U.GetWindowLongW(n.h,-20)
                self.assertTrue(inc.U.IsWindowVisible(n.h))
                # Premier plan, transparente aux clics, sans focus.
                self.assertTrue(style&8 and style&0x20 and style&0x08000000)
                n.hide();root.update()
                self.assertFalse(inc.U.IsWindowVisible(n.h))
            self.assertEqual(front,inc.U.GetForegroundWindow())
        finally:root.destroy()
    def test_aim(self):
        root=tk.Tk();root.withdraw()
        got=[]
        try:
            # Hors de l’écran, pour ne rien recouvrir.
            aim=inc.Aim(root,(-9000,-9000,W,H),'liste',list(range(15)),str,got.append)
            aim.click(*inc.corner(GRID,'liste',0,W,H));self.assertIn('« 14 »',aim.label['text'])
            aim.click(3,3);self.assertIn('On reprend',aim.label['text'])
            for i in (0,14):aim.click(*inc.corner(GRID,'liste',i,W,H))
            for x,y in zip(GRID,got[0]):self.assertAlmostEqual(x,y,3)
            aim.close();self.assertEqual(len(got),1)
        finally:root.destroy()

if __name__=='__main__':unittest.main()
