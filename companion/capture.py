"""Archive brute des parties, locale et compressée. Sans pseudo ni identifiant de joueur.

Un fichier par match dans %LOCALAPPDATA%\\Lumen-MTGA\\parties, une observation JSON par ligne :
en-tête, puis room (sièges), gre (messages du serveur) et client (réponses du joueur local).
"""
import gzip,hashlib,json,os,sys,time
from pathlib import Path

VERSION=1
MAX_LINES=20000

def public(msg):
    """Retire d’un message du serveur tout objet privé que le joueur local ne voit pas."""
    seats=msg.get('systemSeatIds',[])
    g=msg.get('gameStateMessage')
    if not g or not g.get('gameObjects'):return msg
    objects=[]
    for o in g['gameObjects']:
        hidden=o.get('visibility')!='Visibility_Public' and o.get('ownerSeatId') not in seats and not set(seats)&set(o.get('viewers',[]))
        objects.append({k:o[k] for k in ('instanceId','zoneId','ownerSeatId','visibility') if k in o} if hidden else o)
    return dict(msg,gameStateMessage=dict(g,gameObjects=objects))

class Client:
    """Reconstitue les réponses du joueur, écrites sur plusieurs lignes par Arena."""
    def __init__(self):
        self.lines=None
        self.armed=False
    def feed(self,raw):
        line=raw.rstrip(b'\r\n')
        if self.lines is None:
            if self.armed and line==b'{':
                self.lines=[line]
                self.armed=False
            elif b'to match: clienttogremessage' in line.lower():self.armed=True
            elif line:self.armed=False
            return None
        if line.startswith(b'[UnityCrossThreadLogger]') or len(self.lines)>MAX_LINES:
            self.__init__()
            return self.feed(raw)
        self.lines.append(line)
        if line!=b'}':return None
        text=b'\n'.join(self.lines)
        self.__init__()
        try:d=json.loads(text)
        except ValueError:return None
        payload=d.get('payload')
        # Les survols et émoticônes n’apprennent rien sur la partie.
        if not isinstance(payload,dict) or payload.get('type') in (None,'ClientMessageType_UIMessage'):return None
        # Horodatage .NET en dixièmes de microseconde depuis l’an 1, converti en millisecondes Unix.
        ticks=int(d.get('timestamp') or 0)
        return payload,max(0,(ticks-621355968000000000)//10000)

class Capture:
    """Garde le match en mémoire et ne touche le disque qu’en fin de partie."""
    def __init__(self,folder=None):
        self.folder=Path(folder) if folder else None
        self.error=''
        self.clear()
    def clear(self):
        self.mid=''
        self.event=''
        self.start=0
        self.items=[]
        self.states=0
    def match(self,mid):
        if not mid or mid==self.mid:return
        if self.mid:
            self.save()
            self.clear()
        self.mid=mid
    def add(self,kind,data,t):
        if not self.folder:return
        if not self.start:self.start=int(t)
        self.items.append(json.dumps({'t':int(t),kind:data},separators=(',',':'),ensure_ascii=False))
    def room(self,info,t):
        config=info.get('gameRoomConfig') or {}
        players=config.get('reservedPlayers') or []
        if not config.get('matchId') or not players:return
        self.match(config['matchId'])
        self.event=next((p['eventId'] for p in players if p.get('eventId')),self.event)
        data=dict(match=config['matchId'],state=info.get('stateType',''),
                  players=[{k:p[k] for k in ('systemSeatId','teamId','eventId') if k in p} for p in players])
        if info.get('finalMatchResult'):
            data['result']=info['finalMatchResult'].get('resultList',[])
        self.add('room',data,t)
        if 'MatchCompleted' in data['state']:
            self.save()
            self.clear()
    def gre(self,msg,t):
        if msg.get('type')=='GREMessageType_UIMessage':return
        info=msg.get('gameStateMessage',{}).get('gameInfo',{})
        self.match(info.get('matchID'))
        self.states+='gameStateMessage' in msg
        self.add('gre',public(msg),t)
        if info.get('stage')=='GameStage_GameOver':self.save()
    def path(self):
        day=time.strftime('%Y%m%d',time.localtime(self.start/1000))
        return self.folder/f"{day}-{hashlib.sha256(self.mid.encode()).hexdigest()[:12]}-{self.start}.jsonl.gz"
    def save(self):
        if not self.folder or not self.mid or not self.states or self.event.startswith('NPE_'):return
        path=self.path()
        tmp=path.with_name(f'{path.name}.{os.getpid()}.tmp')
        try:
            # La relecture d’un journal tronqué ne doit jamais remplacer une archive plus complète.
            if path.exists() and header(path).get('count',0)>=len(self.items):return
            self.folder.mkdir(parents=True,exist_ok=True)
            head=json.dumps(dict(v=VERSION,match=self.mid,event=self.event,start=self.start,count=len(self.items)))
            with gzip.open(tmp,'wt',encoding='utf8',newline='\n') as f:f.write('\n'.join([head,*self.items])+'\n')
            tmp.replace(path)
            self.error=''
        except (OSError,EOFError,ValueError) as e:
            # Le conseil en direct reste prioritaire sur l’archive.
            self.error=f'Archive non écrite · {type(e).__name__}'
            try:tmp.unlink(missing_ok=True)
            except OSError:pass

def header(path):
    try:
        with gzip.open(path,'rt',encoding='utf8') as f:return json.loads(f.readline())
    except (OSError,EOFError,ValueError):return {}

def read(path):
    with gzip.open(path,'rt',encoding='utf8') as f:
        next(f)
        for line in f:yield json.loads(line)

def replay(path,archive):
    """Rejoue une archive dans un parcours, par exemple Archive(':memory:') après une évolution du moteur."""
    for item in read(path):
        ts=item['t']/1000
        if 'room' in item:archive.seats(item['room']['match'],item['room']['players'])
        elif 'gre' in item:archive.receive(item['gre'],ts)
        elif 'client' in item:archive.answer(item['client'])
    archive.flush()
    return archive

def main():
    from collections import Counter
    from parcours import PATH,Archive
    folder=PATH.with_name('parties')
    files=sorted(folder.glob('*.jsonl.gz'))
    if not files:print('Aucune partie archivée. La première arrivera à la fin de ta prochaine partie avec Lumen ouvert.')
    for path in files:
        head=header(path)
        kinds=Counter(x['client']['type'].removeprefix('ClientMessageType_') for x in read(path) if 'client' in x)
        a=replay(path,Archive(':memory:'))
        decisions=Counter(d['kind'] for r in a.rows() for t in a.replay_for(r['id']) for d in t.get('decisions',[]))
        print(f"{path.name}  {path.stat().st_size//1024} Ko  {head.get('event')}  {head.get('count')} observations")
        print('   Réponses · '+(', '.join(f'{k} {n}' for k,n in kinds.most_common()) or 'aucune'))
        print('   Décisions relues · '+(', '.join(f'{k} {n}' for k,n in decisions.most_common()) or 'aucune'))

if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf8')
    main()
