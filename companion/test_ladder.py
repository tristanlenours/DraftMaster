import unittest,tkinter as tk,json
from parcours import Archive
from classement import Dashboard
from ladder import identify,history,rank_label,UNKNOWN,adjustment,status,signature,delta
from tracking import LOG,Tail

DECK=[72178]*4+[70547]*4+[51307]*4+[92089]*2+[82096]+[75554]*6+[75556]*39
def save(a,uid,event='Historic_Ladder',deck=DECK):
    a.save(str(uid),'game',uid,event,dict(deck=deck,result='D',hand=[],actions=[],first=1,turn=5))
    a.flush()
class LadderTest(unittest.TestCase):
    def test_isolation(self):
        a=Archive(':memory:')
        save(a,1)
        save(a,2,'Historic_Play')
        save(a,3,'Historic_Ladder',[75556]*60)
        save(a,4,deck=DECK[::-1])
        save(a,5,deck=DECK[:-1]+[75554])
        self.assertEqual([x['version'] for x in history(a)],[1,1,2])
        self.assertIn('+1',delta(DECK,DECK[:-1]+[75554]))
        self.assertEqual(signature([75556]),signature([95192]))
    def test_rank(self):
        a=Archive(':memory:')
        def info(w,s=96):
            a.feed(json.dumps(dict(constructedSeasonOrdinal=s,constructedMatchesWon=w,constructedClass='Silver',constructedLevel=3,constructedStep=2)).encode())
        info(1)
        a.ladder.finish('a','Historic_Ladder','V')
        info(2)
        a.ladder.finish('b','Historic_Ladder','D')
        info(3)
        a.ladder.finish('c','Historic_Ladder','V')
        info(4,97)
        self.assertEqual(a.db.execute('select game,division,step from ladder_rank').fetchall(),[('a','Silver',2)])
    def test_ambiguity(self):
        self.assertEqual(identify(['Psychic Frog'])[0],UNKNOWN)
        self.assertEqual(identify(['Psychic Frog','Baleful Strix','Llanowar Elves','Gruul Spellbreaker'])[0],UNKNOWN)
        self.assertIn('Dimir',identify(['Psychic Frog','Baleful Strix'])[0])
    def test_threshold(self):
        g=dict(deck=DECK,version=1,label='Dimir · Grenouille',result='D',spells=['Bitter Triumph']*2)
        self.assertIn('conserve',adjustment([g]))
        self.assertIn('Essai possible',adjustment([g]*3))
        self.assertEqual(status([g]*2),'Découverte')
        self.assertEqual(status([g]*3),'À surveiller')
        self.assertEqual(status([g]*5),'À travailler')
        g['deck']=DECK[:-2]+[92089]*2
        self.assertNotIn('+1',adjustment([g]*5))
    def test_desk(self):
        a=Archive(':memory:')
        save(a,1)
        root=tk.Tk();root.withdraw()
        d=Dashboard(root,a);d.win.withdraw()
        d.tag.set('Dimir');d.correct()
        self.assertEqual(history(a)[0]['label'],'Dimir')
        d.tag.set('Détection auto');d.correct()
        self.assertFalse(history(a)[0]['manual'])
        d.close()
        root.destroy()
    def test_logs(self):
        a=Archive(':memory:')
        for _ in range(2):
            for f in [LOG.with_name('Player-prev.log'),LOG]:Tail(f,a).poll()
        rows=history(a)
        if [r['result'] for r in rows[:3]]!=['D','V','V'] or rows[0]['event']!='Historic_Ladder':self.skipTest('Journaux remplacés')
        if not rows[0]['rank'] or rows[0]['rank'][0]!=96:self.skipTest('Saison différente')
        self.assertEqual([r['rank'][3] for r in rows[:3]],[0,2,4])
        self.assertEqual(rank_label(rows[2]['rank']),'Bronze* IV · 4/6')
        self.assertEqual(len(set(g['label'] for g in rows[:3])),3)
