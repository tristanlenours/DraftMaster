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
        # Le contenu change à chaque session : on vérifie des règles, pas les chiffres d’un draft donné.
        a=Archive(':memory:');counts=[]
        for _ in range(2):
            for f in [LOG.with_name('Player-prev.log'),LOG]:Tail(f,a).poll()
            counts.append(len(a.rows()))
        self.assertEqual(*counts)
        rows=linked(a.rows())
        games=[g for g in rows if g.get('draft')]
        if not games:self.skipTest('Aucune partie de draft dans les journaux actuels')
        drafts={r['id']:r for r in rows if r['kind']=='draft'}
        for g in games:
            self.assertEqual(g['event'],drafts[g['draft']]['event'])
            self.assertFalse(Counter(picks(drafts[g['draft']]))-Counter(g['deck']+g['side']))
            self.assertIn(g['result'],'VDN');self.assertIn(g.get('end'),('abandon','jouée'));self.assertLessEqual(len(g['hand']),7)
