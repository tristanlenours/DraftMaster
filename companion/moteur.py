"""Classement des cartes par le moteur de draft de DraftMaster, le même que sur le site.

Lumen fournit les cartes et leur note brute ; le moteur rend la note pour le deck et ses raisons. Il tourne sur ce PC,
dans un processus Node sans fenêtre ni réseau. S’il manque, seule la note brute reste : aucun calcul de secours ici.
Contrat : specs/027-moteur-draft-commun/contracts/draft-engine.md"""
import json,math,queue,subprocess,sys,threading,time
from dataclasses import dataclass
from functools import lru_cache
import serveur
from coach import lookup

SCRIPT=serveur.ROOT/'src/cli/draft-engine.ts'
CALIBRATION='arena-powered@1'
# Un conseil arrive en quelques millièmes de seconde. Au-delà, le moteur est bloqué.
WAIT=.5
# Le tout premier conseil attend aussi le lancement de Node.
START=3
# Après une panne, délai avant un nouveau lancement.
REST=3
OFF='Note brute seulement'
SILENT='Le moteur de draft ne répond pas. Je classe par note brute, sans tenir compte de ton deck.'

class Down(Exception):
    """Le moteur ne répond pas. Une fonction gardée par lru_cache n’enregistre jamais cette erreur comme un résultat."""

class Refused(Down):
    """Demande refusée : une erreur de Lumen, pas une panne. Elle ne doit pas arrêter un draft pour autant."""

def checked(reply,item,revision):
    """Le client ne doit jamais exploiter un classement tronqué ou étranger à la demande."""
    def require(ok):
        if not ok:raise ValueError('réponse du moteur incomplète')
    def string(x):return isinstance(x,str) and bool(x.strip())
    def number(x):return type(x) in (float,int) and math.isfinite(x)
    def colors(row):return isinstance(row,list) and all(c in ('W','U','B','R','G') for c in row)
    require(reply['v']==1 and reply['revision']==revision and reply['calibration']==CALIBRATION)
    require(string(reply['engine']) and string(reply['data']) and len(reply['data'])==64)
    require(isinstance(reply['items'],list) and len(reply['items'])==1)
    result=reply['items'][0]
    deck,rows=result['deck'],result['ranked']
    pool=[c['id'] for c in item.get('pool',[])]
    def owned(ids):return isinstance(ids,list) and all(type(n) is int and n in pool for n in ids)
    require(colors(deck['colors']) and owned(deck['playable']))
    if 'plan' in result:
        p=result['plan']
        require(string(p['id']) and string(p['name']) and owned(p['keys']) and owned(p['support']))
    if 'mindset' in result:
        signals=result['mindset']['signals']
        require(isinstance(signals,list) and result['mindset']['primaryCue']==next(iter(signals),None))
        for cue in signals:
            require(number(cue['priority']) and all(string(cue[key]) for key in ('id','title','message')))
    require(isinstance(rows,list) and sorted(r['id'] for r in rows)==sorted(c['id'] for c in item.get('offered',[])))
    for r in rows:
        require(type(r['id']) is int and number(r['raw']) and number(r['score']) and colors(r['missing']) and string(r['why']))
        require('detail' not in r or string(r['detail']))
        require(isinstance(r['reasons'],list) and all(string(v['label']) and number(v['value']) for v in r['reasons']))
    result['trace']={k:reply[k] for k in ('revision','engine','calibration','data')}
    return result

class Engine:
    def __init__(self):
        self.guard=threading.RLock()
        self.background=False
        self.starting=threading.Event()
        self.packet=None
        self.revision=None
        self.process=None
        self.lines=None
        self.born=0
        self.ready=False
        self.after=0
        self.count=0
    def pin(self):
        with self.guard:
            if self.packet:return self.revision
            if time.monotonic()<self.after:raise Down()
            node=serveur.node()
            if not node:raise Down()
            try:
                result=subprocess.run([node,'--permission','--allow-fs-read=*',str(serveur.ROOT/'mtgcoachdraft/update.mjs'),'--pin'],
                    stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,encoding='utf8',
                    creationflags=subprocess.CREATE_NO_WINDOW,timeout=START,check=True)
                self.revision=json.loads(json.loads(result.stdout)['payload'])['revision']
                self.packet=result.stdout
                return self.revision
            except (OSError,ValueError,TypeError,KeyError,subprocess.SubprocessError):
                self.after=time.monotonic()+REST
                raise Down() from None
    def launch(self):
        if self.process and self.process.poll() is None:return
        if self.process:self.halt()
        if time.monotonic()<self.after:raise Down()
        self.pin()
        exe=serveur.node()
        self.after=time.monotonic()+REST
        if not exe or not SCRIPT.is_file():raise Down()
        try:
            self.process=subprocess.Popen([exe,'--no-warnings','--experimental-strip-types','--permission','--allow-fs-read=*',str(SCRIPT),'--pinned'],cwd=serveur.ROOT,stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,encoding='utf8',creationflags=subprocess.CREATE_NO_WINDOW)
        except OSError:raise Down() from None
        self.lines=queue.Queue()
        self.outbox=queue.Queue()
        self.outbox.put(self.packet)
        threading.Thread(target=self.write,args=(self.process,self.outbox,self.lines),daemon=True).start()
        self.born=time.monotonic()
        self.ready=False
        threading.Thread(target=self.listen,args=(self.process,self.lines),daemon=True).start()
    @staticmethod
    def write(process,outbox,lines):
        try:
            with process.stdin:
                for line in iter(outbox.get,None):
                    process.stdin.write(line+'\n')
                    process.stdin.flush()
        except OSError:lines.put('')
    @staticmethod
    def listen(process,lines):
        try:
            with process.stdout:
                for line in process.stdout:lines.put(line)
        except (OSError,ValueError):pass
        finally:lines.put('')
    def warm(self):
        """Le panneau reste disponible pendant la sélection et la première requête."""
        self.background=True
        if self.ready or self.starting.is_set() or time.monotonic()<self.after:return
        self.starting.set()
        def start():
            try:self.ask(dict(pack=None,pick=None,offered=[],pool=[]))
            except Down:self.after=time.monotonic()+REST
            finally:self.starting.clear()
        threading.Thread(target=start,daemon=True).start()
    def halt(self):
        self.ready=False
        process,self.process=self.process,None
        if not process:return
        self.outbox.put(None)
        try:
            process.kill()
            process.wait(timeout=.1)
        except (OSError,subprocess.TimeoutExpired):pass
        self.after=time.monotonic()+REST
    def stop(self):
        with self.guard:self.halt()
    def ask(self,item,guide=None):
        with self.guard:
            self.launch()
            self.count+=1
            uid=str(self.count)
            request=dict(v=1,id=uid,calibration=CALIBRATION,items=[item],mindset=bool(guide and item.get('offered')))
            if guide:request['guide']=guide
            end=time.monotonic()+WAIT if self.ready else max(self.born+START,time.monotonic()+WAIT)
            try:
                self.outbox.put(json.dumps(request,ensure_ascii=False))
                while True:
                    remaining=end-time.monotonic()
                    if remaining<=0:raise queue.Empty
                    line=self.lines.get(timeout=remaining)
                    if not line:raise OSError
                    reply=json.loads(line)
                    # Réponse à une question abandonnée : on l’ignore.
                    if not isinstance(reply,dict):raise ValueError
                    if reply.get('id')==uid:break
                if 'error' in reply:
                    message=reply['error']['message']
                    print('Moteur de draft ·',message,file=sys.stderr)
                    raise Refused(message)
                result=checked(reply,item,self.revision)
            except (OSError,ValueError,queue.Empty,KeyError,TypeError,IndexError,OverflowError,RecursionError):
                self.halt()
                raise Down() from None
            self.ready=True
            return result

engine=Engine()

@lru_cache(maxsize=4000)
def assess(revision,offered,pool,guide):
    """offered et pool : cartes déjà notées, sous une forme stable pour servir de clé."""
    # Les réglages d’Arena ne dépendent pas du numéro du choix, seulement du pool.
    return engine.ask(dict(pack=None,pick=None,offered=list(map(json.loads,offered)),pool=list(map(json.loads,pool))),guide)

def static(c,dataset):return round(max(0,min(10,dataset.rating(c) if dataset else c.power)),4)
def raw(c,dataset):return math.floor(static(c,dataset)*1000+.5)/1000
def fact(c,dataset,context=False,cube=False):
    extra=dict(tags=sorted(c.tags),display=c.name) if context else {}
    if cube:extra.update(creature=c.creature,removal=c.removal,rules=c.rules_en)
    return json.dumps(dict(id=c.id,name=c.en,note=static(c,dataset),cmc=c.cmc,manaCost=c.cost,
        colors=list(c.colors),land=c.land,produces=list(c.colors) if c.land else [],**extra),ensure_ascii=False)
def judge(offered,pool,dataset,guide=None):
    # Une carte absente de la base Arena n’a ni couleur ni coût : elle ne dit rien au moteur.
    if engine.background and not engine.ready:
        engine.warm()
        raise Down()
    cube=bool(guide and offered)
    def facts(cards):return tuple(fact(c,dataset,True,cube) for c in cards if c.en)
    return assess(engine.pin(),facts(offered),facts(pool),guide)

def colours(pool,dataset=None):
    """Couleurs du deck, la principale d’abord, et cartes jouables."""
    deck=judge((),pool,dataset)['deck']
    return ''.join(deck['colors']),list(map(lookup,deck['playable']))
def outside(c,pool,dataset=None):
    """Couleurs que cette carte demande et que le deck n’a pas."""
    return ''.join(judge((c,),pool,dataset)['ranked'][0]['missing']) if c.en else ''

@dataclass(frozen=True)
class Advice:
    """Une carte du booster : note brute, note pour ce deck, raisons chiffrées de l’écart et couleurs manquantes."""
    card:object
    raw:float
    score:float
    parts:tuple
    why:str
    out:str=''
    trace:dict|None=None
    detail:str=""
    plan:dict|None=None

def explain(c,row,found):
    parts=tuple((r['label'],round(r['value'],2)) for r in row['reasons'] if round(r['value'],2))
    return Advice(c,row['raw'],row['score'],parts,row['why'],''.join(row['missing']),found['trace'],row.get('detail',''),found.get('plan'))

def unknown(c):return Advice(c,c.power,c.power,(),'Carte absente de la base Arena.')

def rank(pack,pool,dataset=None,guide=None):
    """Classement du booster et compteurs du deck : couleurs, débuts de partie, créatures, réponses."""
    strangers=[unknown(c) for c in pack if not c.en]
    known=[c for c in pack if c.en]
    try:found=judge(known,pool,dataset,guide)
    except Down:
        rows=[Advice(c,raw(c,dataset),raw(c,dataset),(),OFF) for c in known]
        return sorted(rows,key=lambda a:-a.score)+strangers,('',0,0,0)
    pair=''.join(found['deck']['colors'])
    playable=list(map(lookup,found['deck']['playable']))
    cards={c.id:c for c in known}
    ranked=[explain(cards[row['id']],row,found) for row in found['ranked']]
    return ranked+strangers,(pair,sum(c.creature and c.cmc<=2 for c in playable),sum(c.creature for c in playable),sum(c.removal or 'contre' in c.tags for c in playable))

def mindset(pack,pool,dataset=None,guide=None):
    """Signaux tactiques renvoyés par le moteur partagé MTGCoachDraft, si la révision signée les expose."""
    if not guide:return None
    known=[c for c in pack if c.en]
    if not known:return None
    try:found=judge(known,pool,dataset,guide)
    except Down:return None
    return found.get('mindset')
