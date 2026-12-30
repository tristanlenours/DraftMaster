"""Classement des cartes par le moteur de draft de DraftMaster, le même que sur le site.

Lumen fournit les cartes et leur note brute ; le moteur rend la note pour le deck et ses raisons. Il tourne sur ce PC,
dans un processus Node sans fenêtre ni réseau. S’il manque, seule la note brute reste : aucun calcul de secours ici.
Contrat : specs/027-moteur-draft-commun/contracts/draft-engine.md"""
import json,queue,subprocess,sys,threading,time
from dataclasses import dataclass
from functools import lru_cache
import serveur
from coach import NAMES,lookup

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

class Engine:
    def __init__(self):
        self.guard=threading.Lock()
        self.process=None
        self.lines=None
        self.born=0
        self.ready=False
        self.after=0
        self.count=0
    def launch(self):
        if self.process and self.process.poll() is None:return
        if time.monotonic()<self.after:raise Down()
        exe=serveur.node()
        self.after=time.monotonic()+REST
        if not exe or not SCRIPT.is_file():raise Down()
        try:
            self.process=subprocess.Popen([exe,'--no-warnings','--experimental-strip-types','--permission','--allow-fs-read=*',str(SCRIPT)],cwd=serveur.ROOT,stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,encoding='utf8',creationflags=subprocess.CREATE_NO_WINDOW)
        except OSError:raise Down() from None
        self.lines=queue.Queue()
        self.born=time.monotonic()
        self.ready=False
        threading.Thread(target=self.listen,args=(self.process,self.lines),daemon=True).start()
    def listen(self,process,lines):
        with process.stdout:
            for line in process.stdout:lines.put(line)
        lines.put('')
    def warm(self):
        """Lance Node en avance, sans attendre."""
        with self.guard:
            try:self.launch()
            except Down:pass
    def halt(self):
        process,self.process=self.process,None
        if not process:return
        process.kill()
        process.wait()
        # La fermeture envoie ce qui restait en attente à un processus déjà arrêté.
        try:process.stdin.close()
        except OSError:pass
        self.after=time.monotonic()+REST
    def stop(self):
        with self.guard:self.halt()
    def ask(self,item,guide=None):
        with self.guard:
            self.launch()
            self.count+=1
            uid=str(self.count)
            request=dict(v=1,id=uid,calibration=CALIBRATION,items=[item])
            if guide:request['guide']=guide
            end=time.monotonic()+WAIT if self.ready else max(self.born+START,time.monotonic()+WAIT)
            try:
                self.process.stdin.write(json.dumps(request,ensure_ascii=False)+'\n')
                self.process.stdin.flush()
                while True:
                    line=self.lines.get(timeout=max(0,end-time.monotonic()))
                    if not line:raise OSError
                    reply=json.loads(line)
                    # Réponse à une question abandonnée : on l’ignore.
                    if reply.get('id')==uid:break
            except (OSError,ValueError,queue.Empty):
                self.halt()
                raise Down() from None
            self.ready=True
            if 'error' in reply:
                print('Moteur de draft ·',reply['error']['message'],file=sys.stderr)
                raise Refused(reply['error']['message'])
            return reply['items'][0]

engine=Engine()

@lru_cache(maxsize=4000)
def assess(offered,pool,guide):
    """offered et pool : cartes déjà notées, sous une forme stable pour servir de clé."""
    # Les réglages d’Arena ne dépendent pas du numéro du choix, seulement du pool.
    return engine.ask(dict(pack=None,pick=None,offered=list(map(json.loads,offered)),pool=list(map(json.loads,pool))),guide)

def effect(c,dataset):
    """Écart donné par 17Lands dans les formats où il ne fait pas déjà partie de la note brute."""
    if not dataset or dataset.rated:return 0
    metric=dataset.measure(c)
    return metric[2] if metric and abs(metric[2])>=.05 else 0
def raw(c,dataset):return dataset.rating(c) if dataset and dataset.rated else c.power
def fact(c,dataset):
    return json.dumps(dict(id=c.id,name=c.en,note=round(max(0,min(10,raw(c,dataset)+effect(c,dataset))),4),cmc=c.cmc,manaCost=c.cost,
        colors=list(c.colors),land=c.land,produces=list(c.colors) if c.land else []),ensure_ascii=False)
def judge(offered,pool,dataset,guide=None):
    # Une carte absente de la base Arena n’a ni couleur ni coût : elle ne dit rien au moteur.
    return assess(tuple(fact(c,dataset) for c in offered if c.en),tuple(fact(c,dataset) for c in pool if c.en),guide)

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

def label(c,reason,pair,out):
    code=reason['code']
    if code=='color':
        if c.land:return 'Une seule de tes couleurs' if set(c.colors)&set(pair) else 'Hors de tes couleurs'
        return 'Demande du '+' et du '.join(NAMES[k] for k in out) if out else 'Couleur encore secondaire'
    if code=='fixing':return 'Donne accès à tes deux couleurs' if len(set(c.colors)&set(pair))>1 else 'Aide ton mana'
    if code=='curve':return f'Comble ta courbe à {c.cmc} mana'+('s' if c.cmc>1 else '')
    if code=='plan':return 'Clé de ton plan' if reason.get('role')=='key' else 'Sert ton plan'
    return 'Limite de la note'

def explain(c,row,pair,dataset):
    base=raw(c,dataset)
    out=''.join(row['missing'])
    parts=[('Résultats 17Lands',row['raw']-base)] if effect(c,dataset) else []
    parts+=[(label(c,r,pair,out),r['value']) for r in row['reasons']]
    parts.sort(key=lambda p:-abs(p[1]))
    seen=[text for text,v in parts if abs(v)>=.05]
    facts=[]
    if base>=7.5:facts.append('Très bons résultats en cube' if dataset and dataset.rated and dataset.known(c) else 'Priorité élevée en cube')
    if c.land and not c.colors:facts.append('Terrain utilitaire')
    elif not c.land and not c.colors:facts.append('Jouable partout')
    elif not c.land and pair and not out and 'Couleur encore secondaire' not in seen:facts.append('Dans tes couleurs')
    why=' · '.join((seen+facts)[:2]) or 'Compare le coût et l’impact immédiat'
    return Advice(c,base,row['score'],tuple((t,round(v,2)) for t,v in parts if round(v,2)),why,out)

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
    ranked=[explain(cards[row['id']],row,pair,dataset) for row in found['ranked']]
    return ranked+strangers,(pair,sum(c.creature and c.cmc<=2 for c in playable),sum(c.creature for c in playable),sum(c.removal or 'contre' in c.tags for c in playable))
