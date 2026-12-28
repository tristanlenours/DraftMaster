"""Capture complète. Journaux simulés, écritures dans un dossier temporaire."""
import json,tempfile,unittest
from pathlib import Path
from unittest import mock
import capture
from capture import Capture,Client,header,read,replay
from parcours import Archive
from replay import cost
from tracking import LOG,Tail

LAND,SPELL,OTHER=69443,69111,77541
SECRET=9876543
T0=1798292193000

def server(*messages,t=T0):
    return ['[UnityCrossThreadLogger]26/12/2026 14:36:38: Match to ABC: GreToClientEvent',
            json.dumps(dict(transactionId='tx-prive',timestamp=str(t),greToClientEvent=dict(greToClientMessages=[dict(m,systemSeatIds=[1]) for m in messages])))]
def client(kind,resp=0,**data):
    body=dict(requestId=1,clientToMatchServiceMessageType='ClientToMatchServiceMessageType_ClientToGREMessage',timestamp='639338890008845814',
              transactionId='tx-prive',payload=dict(type='ClientMessageType_'+kind,respId=resp,**data))
    return ['[UnityCrossThreadLogger]26/12/2026 14:36:40: ABC to Match: ClientToGremessage',*json.dumps(body,indent=2).split('\n')]
def room(state='Playing',event='CubeDraft_Test',mid='match-1'):
    players=[dict(userId='compte-'+str(i),playerName='Pseudo'+str(i),sessionId='session',systemSeatId=i,teamId=i,eventId=event) for i in (1,2)]
    return [json.dumps(dict(timestamp=str(T0),matchGameRoomStateChangedEvent=dict(gameRoomInfo=dict(stateType='MatchGameRoomStateType_'+state,gameRoomConfig=dict(matchId=mid,reservedPlayers=players)))))]
def state(turn=0,phase='',**g):
    info=dict(type='GREMessageType_GameStateMessage',gameStateMessage=dict(type='GameStateType_Diff',**g))
    if turn:info['gameStateMessage']['turnInfo']=dict(turnNumber=turn,activePlayer=1,phase='Phase_'+phase)
    return info
def zone(i,kind,ids,owner=None):
    return dict(zoneId=i,type='ZoneType_'+kind,objectInstanceIds=ids,**({'ownerSeatId':owner} if owner else {}))
def obj(n,card,owner=1,public=False,**more):
    return dict(instanceId=n,grpId=card,ownerSeatId=owner,controllerSeatId=owner,visibility='Visibility_'+('Public' if public else 'Private'),**more)
def creature(**more):
    return obj(3,SPELL,public=True,power=dict(value=2),toughness=dict(value=2),**more)

def journal(event='CubeDraft_Test',attack=False,end=True):
    lines=room(event=event)
    first=state(gameInfo=dict(matchID='match-1',gameNumber=1,stage='GameStage_Start'),players=[dict(systemSeatNumber=1,teamId=1,lifeTotal=20)],
        zones=[zone(31,'Hand',[1,2],1),zone(35,'Hand',[9],2)],gameObjects=[obj(1,LAND),obj(2,OTHER),obj(9,SECRET,2)])
    lines+=server(first,dict(type='GREMessageType_MulliganReq',msgId=4,mulliganReq={}))
    lines+=client('MulliganResp',4,mulliganResp=dict(decision='MulliganOption_Mulligan'))
    lines+=server(state(zones=[zone(31,'Hand',[4,5],1)],gameObjects=[obj(4,LAND),obj(5,SPELL)]),dict(type='GREMessageType_MulliganReq',msgId=6,mulliganReq={}))
    lines+=client('MulliganResp',6,mulliganResp=dict(decision='MulliganOption_AcceptHand'))
    lines+=server(dict(type='GREMessageType_GroupReq',msgId=7,groupReq=dict(context='GroupingContext_LondonMulligan',instanceIds=[4,5])))
    lines+=client('GroupResp',7,groupResp=dict(groups=[dict(ids=[4],zoneType='ZoneType_Hand'),dict(ids=[5],zoneType='ZoneType_Library',subZoneType='SubZoneType_Bottom')]))
    white=[dict(color=['ManaColor_White'],count=2)]
    lines+=server(state(1,'Main1',zones=[zone(28,'Battlefield',[3]),zone(31,'Hand',[4],1),zone(33,'Graveyard',[7],1),zone(29,'Exile',[8])],
                        gameObjects=[creature(),obj(7,OTHER,public=True),obj(8,SPELL,2,True)]),
        dict(type='GREMessageType_ActionsAvailableReq',msgId=10,actionsAvailableReq=dict(actions=[
            dict(actionType='ActionType_Cast',grpId=SPELL,instanceId=5,manaCost=white),
            dict(actionType='ActionType_Cast',grpId=OTHER,instanceId=2,manaCost=white,autoTapSolution=dict(autoTapActions=[])),
            dict(actionType='ActionType_Play',grpId=LAND,instanceId=4),dict(actionType='ActionType_Pass')])))
    lines+=client('UIMessage',uiMessage=dict(onHover=dict(objectId=40)))
    lines+=client('PerformActionResp',10,performActionResp=dict(actions=[dict(actionType='ActionType_Pass')]))
    lines+=server(state(1,'Combat'),dict(type='GREMessageType_DeclareAttackersReq',msgId=12,declareAttackersReq=dict(qualifiedAttackers=[dict(attackerInstanceId=3,legalDamageRecipients=[dict(playerSystemSeatId=2)])])))
    lines+=client('SubmitAttackersReq',12)
    if attack:lines+=server(state(1,'Combat',gameObjects=[creature(attackState='AttackState_Attacking')]))
    lines+=server(state(1,'Main2',players=[dict(systemSeatNumber=1,lifeTotal=19)]))
    if end:
        lines+=server(state(gameInfo=dict(matchID='match-1',gameNumber=1,stage='GameStage_GameOver',results=[dict(scope='MatchScope_Game',result='ResultType_WinLoss',winningTeamId=1)])))
        lines+=room('MatchCompleted',event)
    return ('\r\n'.join(lines)+'\r\n').encode()

class CaptureTest(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir=Path(tmp.name)
        self.log=self.dir/'Player.log'
    def run_log(self,data,step=0):
        a=Archive(self.dir/'parcours.sqlite3')
        self.addCleanup(a.db.close)
        t=Tail(self.log,a)
        for i in range(step or len(data),len(data)+(step or 1),step or len(data)):
            self.log.write_bytes(data[:i])
            t.poll()
        return a
    def files(self):return sorted((self.dir/'parties').glob('*')) if (self.dir/'parties').exists() else []
    def turn(self,a):return a.replay_for(a.rows()[0]['id'])[0]

    def test_archive_and_privacy(self):
        self.run_log(journal())
        path,=self.files()
        items=list(read(path))
        self.assertEqual(header(path)['count'],len(items))
        self.assertEqual(header(path)['event'],'CubeDraft_Test')
        text=json.dumps(items)
        for secret in ('Pseudo','compte-','session','tx-prive',str(SECRET),'onHover'):self.assertNotIn(secret,text)
        self.assertEqual([x['client']['type'][18:] for x in items if 'client' in x],
            ['MulliganResp','MulliganResp','GroupResp','PerformActionResp','SubmitAttackersReq'])

    def test_decisions(self):
        t=self.turn(self.run_log(journal()))
        self.assertEqual(t['mulligans'],[dict(hand=[LAND,OTHER],keep=False),dict(hand=[LAND,SPELL],keep=True,bottom=[SPELL])])
        action,attack=t['decisions']
        self.assertEqual(action['chosen'][0]['kind'],'Pass')
        self.assertEqual([(o['card'],o['cost'],o['auto']) for o in action['offers']],[(SPELL,'WW',0),(OTHER,'WW',1),(LAND,'',0)])
        self.assertEqual(attack['offers'],[[3,SPELL]])
        self.assertEqual(attack['chosen'],[])
        self.assertEqual(t['frames'][-1]['grave'],dict(me=[OTHER],opp=[]))
        self.assertEqual(t['frames'][-1]['exile'],dict(me=[],opp=[SPELL]))
        self.assertNotIn(str(SECRET),json.dumps(t))

    def test_observed_attack(self):
        t=self.turn(self.run_log(journal(attack=True)))
        self.assertEqual(t['decisions'][1]['chosen'],[[3,SPELL]])

    def test_partial_reads(self):
        whole=self.turn(self.run_log(journal()))
        for p in self.files():p.unlink()
        a=Archive(':memory:')
        t=Tail(self.log,a)
        data=journal()
        self.log.unlink()
        for i in range(0,len(data)+97,97):
            self.log.write_bytes(data[:i])
            t.poll()
        self.assertEqual(self.turn(a),whole)

    def test_no_downgrade(self):
        self.run_log(journal())
        path,=self.files()
        before=path.read_bytes()
        self.run_log(journal())
        self.assertEqual([p.read_bytes() for p in self.files()],[before])
        # Journal coupé avant la fin, puis remplacé par celui de la session suivante.
        a=self.run_log(journal(end=False))
        a.reset(0)
        self.assertEqual([p.read_bytes() for p in self.files()],[before])

    def test_interrupted(self):
        a=self.run_log(journal(end=False))
        self.assertFalse(self.files())
        a.reset(0)
        self.assertEqual(len(self.files()),1)

    def test_reread(self):
        a=self.run_log(journal())
        b=replay(self.files()[0],Archive(':memory:'))
        self.assertEqual(b.rows()[0]['id'],a.rows()[0]['id'])
        self.assertEqual(self.turn(b),self.turn(a))

    def test_tutorial_ignored(self):
        self.run_log(journal('NPE_Tutorial'))
        self.assertFalse(self.files())

    def test_disk_error(self):
        with mock.patch.object(capture.gzip,'open',side_effect=PermissionError):a=self.run_log(journal())
        self.assertTrue(a.capture.error)
        self.assertEqual(a.rows()[0]['result'],'V')

    def test_unrelated_answer(self):
        a=Archive(':memory:')
        a.feed(room()[0].encode())
        for line in server(state(1,'Main1',gameInfo=dict(matchID='match-1',gameNumber=1))):a.feed(line.encode())
        a.answer(dict(type='ClientMessageType_PerformActionResp',respId=99,performActionResp=dict(actions=[])))
        self.assertNotIn('decisions',a.replay.turns[0])

    def test_client_interrupted(self):
        c=Client()
        lines=client('ConcedeReq')
        for line in lines[:6]:self.assertIsNone(c.feed(line.encode()))
        found=[x for line in lines if (x:=c.feed(line.encode()))]
        self.assertEqual(found[0][0]['type'],'ClientMessageType_ConcedeReq')
        self.assertEqual(found[0][1]//1000,1798292200)

    def test_cost(self):
        m=lambda n,*c:dict(count=n,color=['ManaColor_'+x for x in c])
        self.assertEqual(cost([m(2,'Generic'),m(1,'White','Blue'),m(2,'Red')]),'2(W/U)RR')

    def test_real_format(self):
        c=Client()
        path=LOG.with_name('Player-prev.log')
        if not path.exists():self.skipTest('Journal absent')
        raw=path.read_bytes()
        found=[x for line in raw.split(b'\n') if (x:=c.feed(line))]
        expected=raw.count(b': ClientToGremessage')
        if not expected:self.skipTest('Aucune réponse dans ce journal')
        self.assertEqual(len(found),expected)

if __name__=='__main__':unittest.main()
