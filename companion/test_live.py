import json,tempfile,unittest
from pathlib import Path
from overlay import demo_session,Overlay,tk
from tracking import Tail,Session,LOG
from coach import lookup
from moteur import rank

def notify(uid='a',i=1):
    return 'Draft.Notify '+json.dumps(dict(draftId=uid,SelfPack=1,SelfPick=i,PackCards='21603,75276'))
def pick():
    return '==> EventPlayerDraftMakePick '+json.dumps(dict(id='r',request=json.dumps(dict(DraftId='a',Pack=1,Pick=1,GrpIds=[75276]))))

class LiveTests(unittest.TestCase):
    def test_tail(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'Player.log'
            t=Tail(p)
            t.poll()
            self.assertTrue(t.error)
            p.write_bytes(notify().encode()[:17])
            t.poll()
            self.assertFalse(t.session.pack)
            with p.open('ab') as f:f.write(notify().encode()[17:]+b'\n')
            t.poll()
            self.assertEqual(t.session.pack,(21603,75276))
            self.assertFalse(t.poll())
            with p.open('a') as f:f.write(pick()+'\n')
            t.poll()
            self.assertEqual(t.session.pool,[75276])
            p.write_text(notify('b')+'\n')
            t.poll()
            self.assertEqual(t.session.uid,'b')
            self.assertFalse(t.session.pool)

    def test_reply(self):
        s=Session()
        for line in [notify(),pick(),pick(),'<== EventPlayerDraftMakePick(r)','{"IsPickSuccessful":false}']:s.feed(line)
        self.assertFalse(s.pool)
        self.assertTrue(s.pack)
        for line in [pick(),notify(i=2),'<== EventPlayerDraftMakePick(r)','{"IsPickSuccessful":true}',notify()]:s.feed(line)
        self.assertEqual(s.pool,[75276])
        self.assertEqual(s.current,(1,2))
        s.feed(notify('b'))
        self.assertFalse(s.pool)

    def test_quick_sample(self):
        s=Session()
        s.feed('{"DraftStatus":"PickNext","EventName":"Quick","PackNumber":1,"PickNumber":1,"DraftPack":[21603,75276]}')
        self.assertEqual(s.pack,(21603,75276))
        s.feed('==> BotDraft_DraftPick {"EventName":"Quick","PackNumber":1,"PickNumber":1,"CardId":21603}')
        self.assertEqual(s.pool,[21603])

    def test_colors(self):
        pack=list(map(lookup,[77521,59675]))
        def top(pool):return rank(pack,list(map(lookup,pool)))[0][0].card.id
        self.assertEqual(top([77541]*12),77521)
        self.assertEqual(top([77679,71509]*6),59675)

    def test_demo_ui(self):
        root=tk.Tk()
        root.withdraw()
        with tempfile.TemporaryDirectory() as d:
            o=Overlay(root,Tail(Path(d)/'empty'),0)
            for i in range(45):
                o.simulate(i)
                s=demo_session(i)
                self.assertEqual(len(s.pool),i)
                self.assertEqual(len(s.pack),15-i%15)
                self.assertTrue(all(lookup(n).en for n in s.pack))
                self.assertIn(f'P{i%15+1}',o.title['text'])
            o.show('pool')
            o.show('pack')
            o.show('top',lookup(21603))
            o.toggle()
            o.toggle()
            o.simulate(None)
        root.destroy()

    def test_recorded_stream(self):
        old=LOG.with_name('Player-prev.log')
        if not old.exists():self.skipTest('Journal archivé absent')
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'stream'
            t=Tail(p)
            count=0
            with old.open('rb') as f,p.open('wb') as out:
                for line in f:
                    if not any(w in line for w in (b'Draft.Notify',b'EventPlayerDraftMakePick',b'IsPickSuccessful')):continue
                    out.write(line)
                    out.flush()
                    t.poll()
                    if b'Draft.Notify' in line:
                        if not count and t.session.pack!=demo_session(0).pack:self.skipTest('Autre draft')
                        s=demo_session(count)
                        self.assertEqual(t.session.pool,s.pool)
                        self.assertEqual(t.session.pack,s.pack)
                        count+=1
            if count==0:self.skipTest('Archive remplacée')
            self.assertEqual(count,45)
            self.assertEqual(len(t.session.pool),45)
            self.assertTrue(t.session.done)
            self.assertFalse(t.session.pending)
            self.assertFalse(t.session.warning)
