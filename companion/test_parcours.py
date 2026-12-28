import tempfile,unittest,tkinter as tk
from parcours import *
from tracking import LOG,Tail,Session

def make_game(a,mid,team,win,number=1,event='PremierDraft_X',deck=None):
    a.rooms[mid]={2:(event,team)}
    a.message({'connectResp':{'deckMessage':{'deckCards':deck or [21603]}}},2,100)
    info=dict(matchID=mid,gameNumber=number,stage='GameStage_GameOver',results=[dict(scope='MatchScope_Game',result='ResultType_WinLoss',winningTeamId=win)])
    a.message({'gameStateMessage':{'gameInfo':info}},2,200+number)
    a.flush()

class MemoryTests(unittest.TestCase):
    def test_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'test.sqlite'
            a=Archive(path)
            make_game(a,'match',1,1)
            uid=a.rows()[0]['id']
            a.mark(uid,'Mana','Mon plan')
            a.db.close()
            a=Archive(path)
            make_game(a,'match',1,1)
            self.assertEqual(len(a.rows()),1)
            self.assertEqual(a.rows()[0]['result'],'V')
            self.assertEqual(a.rows()[0]['note'],'Mon plan')
            make_game(a,'match',1,2,2)
            self.assertEqual(balance(a.rows()),'1 V · 1 D')
            self.assertNotIn('récurrent confirmé',report(a.rows()))
            a.mark(a.rows()[1]['id'],'Mana','')
            self.assertIn('récurrent confirmé',report(a.rows()))
            a.db.close()
    def test_filter(self):
        a=Archive(':memory:')
        make_game(a,'1',2,1,event='NPE_Tutorial')
        make_game(a,'2',None,1)
        self.assertEqual(a.rows(),[])
    def test_draft(self):
        a=Archive(':memory:')
        s=Session(uid='x',event='PremierDraft_X')
        s.offer('x',(1,1),(21603,75276))
        s.picks[(1,1)]=(21603,)
        a.draft(s)
        s.picks.clear()
        a.draft(s)
        self.assertFalse(picks(a.rows()[0]))
        s.picks[(1,1)]=(21603,)
        s.done=True
        a.draft(s)
        make_game(a,'1',2,2)
        make_game(a,'2',2,2,deck=[75276])
        self.assertEqual(sum('draft' in g for g in linked(a.rows())),1)
    def test_progress(self):
        a=Archive(':memory:')
        for i in range(10):make_game(a,str(i),1,1 if i>=5 else 2)
        self.assertIn('0 V · 5 D → 5 V · 0 D',report(a.rows()))
    def test_window(self):
        a=Archive(':memory:')
        make_game(a,'match',1,1)
        r=tk.Tk()
        r.withdraw()
        j=Journal(r,a)
        j.open()
        j.topic.set('Combat')
        j.note.insert('1.0','Un blocage')
        j.save()
        j.close()
        j.open()
        self.assertEqual(j.note.get('1.0','end-1c'),'Un blocage')
        j.discuss()
        self.assertIn('blocages',j.coach.entries[-1][1])
        self.assertFalse(j.coach.pending)
        j.coach.close()
        j.change('PremierDraft_X')
        self.assertIn('Combat',j.summary)
        j.close()
        r.destroy()
    def test_real_logs(self):
        a=Archive(':memory:')
        for _ in range(2):
            for f in [LOG.with_name('Player-prev.log'),LOG]:Tail(f,a).poll()
        rows=linked(a.rows())
        if not any(r['event']=='CubeDraft_Powered_20261215' and r['kind']=='draft' for r in rows):self.skipTest('Archive remplacée')
        games=[g for g in rows if g.get('draft')]
        # Les journaux tournent : sans les parties de ce draft, il n’y a plus rien à comparer.
        if not games:self.skipTest('Parties absentes des journaux actuels')
        self.assertEqual(len(games),5)
        self.assertEqual(balance(games),'2 V · 3 D')
        self.assertTrue(all(len(g['hand'])==7 for g in games))
        self.assertEqual(sum('Départ' in signals(g) for g in games),2)
