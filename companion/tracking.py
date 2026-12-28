"""Lecture incrémentale de Player.log, sans écrire dans Arena."""
import json,re
from pathlib import Path
from dataclasses import dataclass,field

LOG=Path.home()/'AppData/LocalLow/Wizards Of The Coast/MTGA/Player.log'

def ids(value):
    if isinstance(value,str): value=value.split(',')
    return tuple(int(i) for i in value)

@dataclass
class Session:
    uid:str=''
    current:tuple=()
    packs:dict=field(default_factory=dict)
    picks:dict=field(default_factory=dict)
    pending:dict=field(default_factory=dict)
    reply:str=''
    done:bool=False
    disabled:bool=False
    warning:str=''
    bot:bool=False
    event:str=''
    next_event:str=''

    @property
    def pool(self):
        return [n for k in sorted(self.picks) for n in self.picks[k]]

    @property
    def pack(self):
        if self.done or self.current in self.picks:return ()
        return self.packs.get(self.current,())

    def offer(self,uid,k,pack,bot=False):
        if uid!=self.uid or (bot and (self.done or k<self.current and k in [(0,0),(1,1)])):
            self.__init__(uid=uid,bot=bot,event=uid if bot else self.next_event)
        if k<self.current or self.done:return
        if self.current and k>self.current and self.current not in self.picks:
            self.warning='Pool incomplet · choix manquant'
        if not self.current and not bot and k!=(1,1):
            self.warning='Pool partiel · début absent'
        self.current=k
        self.packs[k]=pack

    def feed(self,line):
        try:return self.parse(line)
        except (ValueError,TypeError,KeyError,IndexError,AttributeError):
            self.warning='Événement illisible · pool à vérifier'
            return True

    def parse(self,line):
        if '==> EventJoin {' in line:
            d=json.loads(line.split('EventJoin ',1)[1])
            self.next_event=json.loads(d['request']).get('EventName','')
            return False
        if '"CurrentModule":"PlayerDraft"' in line and '"InternalEventName"' in line:
            m=re.search(r'"InternalEventName":"([^"]+)"',line)
            if m:self.next_event=m[1]
            return False
        if 'DETAILED LOGS:' in line:
            self.disabled='DISABLED' in line
        elif 'Draft.Notify {' in line:
            d=json.loads(line.split('Draft.Notify ',1)[1])
            self.offer(d['draftId'],(int(d['SelfPack']),int(d['SelfPick'])),ids(d['PackCards']))
        elif '==> EventPlayerDraftMakePick {' in line:
            outer=json.loads(line.split('EventPlayerDraftMakePick ',1)[1])
            d=json.loads(outer['request'])
            k=(int(d['Pack']),int(d['Pick']))
            group=ids(d['GrpIds'])
            if self.uid!=d['DraftId'] or not group or not all(n in self.packs.get(k,()) for n in group):return False
            self.pending[outer['id']]=(k,group)
            self.picks[k]=group
        elif '<== EventPlayerDraftMakePick(' in line:
            self.reply=line.split('MakePick(',1)[1].split(')')[0]
            return False
        elif '"IsPickSuccessful"' in line and self.reply:
            d=json.loads(line[line.index('{'):])
            req=self.pending.pop(self.reply,None)
            self.reply=''
            if not req:return False
            k,group=req
            if not d['IsPickSuccessful']:
                if self.picks.get(k)==group:self.picks.pop(k)
                self.warning='Choix refusé · vérifie dans Arena'
            elif d.get('IsPickingCompleted') and self.current==k:self.done=True
        elif 'DraftStatus' in line or 'BotDraft_DraftPick {' in line or ('"EventName"' in line and '"PickNumber"' in line and '"CardId' in line):
            if '{' not in line:return False
            d=json.loads(line[line.index('{'):])
            if 'request' in d:d=json.loads(d['request'])
            if 'DraftStatus' in d:
                if d['DraftStatus']=='PickNext':
                    self.offer(d['EventName'],(int(d['PackNumber']),int(d['PickNumber'])),ids(d['DraftPack']),True)
                elif self.bot and d['DraftStatus'] in ('Completed','DraftComplete'):self.done=True
                else:return False
            elif self.bot and d.get('EventName')==self.uid:
                k=(int(d['PackNumber']),int(d['PickNumber']))
                group=ids(d.get('CardIds') or [d['CardId']])
                if group and all(n in self.packs.get(k,()) for n in group):self.picks[k]=group
            else:return False
        else:return False
        return True

class Tail:
    def __init__(self,path=LOG,archive=None):
        self.archive=archive
        self.path=path
        self.session=Session()
        self.offset=0
        self.anchor=b''
        self.partial=b''
        self.error=None
        self.identity=None
        self.scene=''
        self.decks={}

    def course(self,line):
        """Liste validée par « Done », relue aussi à l’ouverture d’Arena. Oubliée dès que l’épreuve est finie ou qu’un nouveau draft commence."""
        try:
            d=json.loads(line[line.index('{'):])
            rows=d.get('Courses') or [d.get('Course') or d]
            before=dict(self.decks)
            for r in rows:
                event=r.get('InternalEventName')
                main=(r.get('CourseDeck') or {}).get('MainDeck') or []
                if not event:continue
                self.decks.pop(event,None)
                if main and r.get('CurrentModule')=='CreateMatch':
                    self.decks[event]=tuple(sorted(int(x['cardId']) for x in main for _ in range(int(x['quantity']))))
            return self.decks!=before
        except (ValueError,TypeError,KeyError,AttributeError):return False
    def built(self,event=''):
        """Épreuve et deck de limité prêts à jouer : celui du draft en cours, sinon le dernier vu."""
        rows={k:v for k,v in self.decks.items() if 40<=len(v)<60}
        if event:return (event,rows[event]) if event in rows else None
        return list(rows.items())[-1] if rows else None

    def poll(self):
        try:
            st=self.path.stat()
            identity=(st.st_ino,st.st_ctime_ns)
            if identity==self.identity and not self.error and st.st_size==self.offset:return False
            with self.path.open('rb') as f:
                f.seek(self.offset-len(self.anchor))
                reset=identity!=self.identity or st.st_size<self.offset or f.read(len(self.anchor))!=self.anchor
                changed=reset or bool(self.error)
                if reset:
                    self.session=Session()
                    self.scene=''
                    self.decks={}
                    if self.archive:self.archive.reset(st.st_mtime)
                    self.partial=self.anchor=b''
                    self.offset=0
                    self.identity=identity
                f.seek(self.offset)
                while chunk:=f.read(262144):
                    self.offset+=len(chunk)
                    self.anchor=(self.anchor+chunk)[-96:]
                    *lines,self.partial=(self.partial+chunk).split(b'\n')
                    for raw in lines:
                        if b'Client.SceneChange {' in raw:
                            m=re.search(rb'"toSceneName":"(\w+)"',raw)
                            if m:
                                self.scene=m[1].decode()
                                changed=True
                        if b'"CurrentModule":' in raw and b'"InternalEventName"' in raw:changed |= self.course(raw.decode('utf8','replace'))
                        if any(w in raw for w in (b'Draft',b'EventJoin',b'IsPickSuccessful',b'DETAILED LOGS:',b'PickNumber')):
                            event_changed=self.session.feed(raw.decode('utf8','replace').strip())
                            changed |= event_changed
                            if self.archive and event_changed:self.archive.draft(self.session)
                        if self.archive:self.archive.feed(raw)
                if self.archive:changed |= self.archive.flush()
                self.error=''
                return changed
        except OSError:
            changed=not self.error
            self.error='Journal indisponible · lance Arena'
            return changed
