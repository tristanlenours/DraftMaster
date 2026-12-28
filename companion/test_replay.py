import tempfile,unittest,json
from pathlib import Path
from replay import Replay,alternatives
from tracking import LOG,Tail
from parcours import Archive
from vision import Viewer,tk

def state():
    return dict(type='GameStateType_Full',gameInfo=dict(matchID='game',gameNumber=1),turnInfo=dict(turnNumber=1,activePlayer=1,phase='Phase_Main1'),
        players=[dict(systemSeatNumber=1,lifeTotal=20),dict(systemSeatNumber=2,lifeTotal=19)],
        zones=[dict(zoneId=28,type='ZoneType_Battlefield',objectInstanceIds=[101]),
               dict(zoneId=31,type='ZoneType_Hand',ownerSeatId=1,objectInstanceIds=[102]),
               dict(zoneId=35,type='ZoneType_Hand',ownerSeatId=2,objectInstanceIds=[103])],
        gameObjects=[dict(instanceId=101,grpId=90800,ownerSeatId=1,controllerSeatId=2,visibility='Visibility_Public',isTapped=True),
                     dict(instanceId=102,grpId=77541,ownerSeatId=1,visibility='Visibility_Private'),
                     dict(instanceId=103,grpId=9876543,ownerSeatId=2,visibility='Visibility_Private')])

class ReplayTest(unittest.TestCase):
    def test_privacy_and_delta(self):
        r=Replay()
        r.feed(dict(gameStateMessage=state()),1)
        r.feed(dict(gameStateMessage=dict(players=[dict(systemSeatNumber=1,lifeTotal=16)])),1)
        frames=r.turns[0]['frames']
        self.assertNotIn('9876543',json.dumps(frames))
        self.assertEqual(frames[0]['life']['me'],20)
        self.assertEqual(frames[-1]['life'],{'me':16,'opp':19})
        self.assertEqual(frames[-1]['hand'],[77541])
        self.assertEqual(frames[-1]['board'][0]['side'],'opp')
        r.feed(dict(gameStateMessage=dict(zones=[dict(zoneId=28,type='ZoneType_Battlefield')])),1)
        self.assertFalse(frames[-1]['board'])
        self.assertTrue(frames[0]['board'][0]['tapped'])
    def test_persistence(self):
        with tempfile.TemporaryDirectory() as d:
            db=Path(d)/'archive'
            for i in range(2):
                a=Archive(db)
                a.rooms['game']={1:('Historic',1)}
                a.message(dict(gameStateMessage=state()),1,100)
                a.message(dict(gameStateMessage=dict(gameInfo=dict(stage='GameStage_GameOver',results=[dict(scope='MatchScope_Game',result='ResultType_WinLoss',winningTeamId=1)]))),1,101)
                a.flush()
                self.assertEqual(a.db.execute('select count(*) from replays').fetchone()[0],1)
                uid=a.rows()[0]['id']
                self.assertTrue(a.replay_for(uid))
                if not i:a.mark(uid,'Combat','Ma note')
                else:self.assertEqual(a.rows()[0]['note'],'Ma note')
                a.db.close()
    def test_no_cast_assumption(self):
        r=Replay()
        r.feed(dict(gameStateMessage=state()),1)
        r.feed(dict(actionsAvailableReq=dict(actions=[dict(actionType='ActionType_Cast',grpId=77541)])),1)
        self.assertFalse(alternatives(r.turns[0]))
    def test_navigation(self):
        t=Replay()
        t.feed(dict(gameStateMessage=state()),1)
        t.feed(dict(gameStateMessage=dict(turnInfo=dict(turnNumber=2,activePlayer=2))),1)
        root=tk.Tk()
        root.withdraw()
        v=Viewer(root,dict(event='Test',id='game'),t.turns)
        v.win.withdraw()
        v.discuss()
        v.chat.win.withdraw()
        v.step(1)
        self.assertEqual(v.chat.ctx.label,'Tour 2 · étape 1')
        self.assertNotIn('9876543',v.chat.ctx.body)
        v.step(-1)
        self.assertEqual(v.t,0)
        v.chat.close()
        root.destroy()
    def test_recorded(self):
        a=Archive(':memory:')
        for path in [LOG.with_name('Player-prev.log'),LOG]:Tail(path,a).poll()
        games=[g for g in a.rows() if g['event']=='CubeDraft_Powered_20261215' and g.get('turn')==11 and g.get('result')=='V']
        if not games:self.skipTest('Journaux remplacés')
        t=a.replay_for(games[0]['id'])[7]
        self.assertEqual(t['no'],8)
        self.assertEqual(t['frames'][-1]['life']['me'],16)
        self.assertTrue(any('Némésis' in text and 'Samut' in text for _,text in alternatives(t)))
