"""Commentaire du draft écrit par Claude (CLI) ou par une IA locale (Ollama), à partir du dossier calculé par commentaire.py.

L’IA ne classe rien. Chaque phrase est contrôlée : cartes citées, coûts, chiffres et capacités.
Avec Claude, le dossier du draft part chez Anthropic avec le compte du joueur. Avec Ollama, rien ne quitte le PC."""
import json,os,queue,re,shutil,subprocess,tempfile,threading,time,urllib.error,urllib.request
from pathlib import Path
from functools import lru_cache
import assistants,commentaire
from coach import lookup

URL='http://127.0.0.1:11434'
MODELS=('VladimirGav/gemma4-26b-16GB-VRAM:latest','qwen3.8:latest','qwen2.5-coder:14b')
# Couches confiées à la carte graphique. Le reste va au processeur pour laisser de la mémoire à Arena.
LAYERS=22
ENGINES=('claude','ollama')
# Modèle rapide : au dernier choix d’un booster, il ne reste que quelques secondes.
CLAUDE='haiku'
# Le guide de jeu demande de croiser le texte des cartes. Il est écrit une fois par draft, sans contrainte de temps.
EXPERT='sonnet'
FORMAT='{"reaction":"…","conseil":"…"}'
# Un nouveau processus par tranche : la conversation garde le fil sans grossir pendant tout le draft.
LENGTH=15
CONNECT='Claude n’est pas connecté sur ce PC. Dans un terminal, lance : claude auth login'
SYSTEM="""Tu es Lumen, coach de draft Magic, chaleureuse, vive et franche. Tu vis ce draft avec le joueur. Tu le tutoies. Tu réagis à ses hauts et à ses bas, comme une amie experte assise à côté de lui. Tes phrases seront lues à voix haute : français naturel, phrases courtes.

Tu écris deux textes.
reaction : une ou deux phrases sur le bloc CHOIX PRÉCÉDENT seulement. Raconte ce que ce choix change dans l’histoire de ce draft. S’il diffère de la préférence de Lumen, dis franchement ce qu’il gagne ou perd, sans faire la leçon. S’il n’y a pas de choix précédent, laisse vide.
conseil : deux ou trois phrases sur le bloc BOOSTER ACTUEL seulement. Recommande la carte numéro 1, donne la raison précise pour CE deck, puis cite la numéro 2 ou 3 et ce qu’elle offrirait. Si le dossier signale une PLUS FORTE SEULE, dis en quelques mots pourquoi elle ne passe pas devant dans CE deck. Fais sentir l’ÉCART indiqué avec tes mots, sans dire « l’écart est ».

Interdits : inventer une carte, une capacité, un coût, un chiffre ou une interaction. Recommander la carte déjà prise. Citer une note ou un score. Listes et Markdown. Les mots anglais comme early game, sauf les noms des cartes, à citer en entier sans les traduire. Les formules toutes faites comme excellent choix ou solide. Promettre une victoire. Prêter à une carte un plan que le deck n’a pas.
Dans reaction, nomme la carte prise. Écris les noms des cartes exactement comme dans le dossier, entre « et ». Une carte marquée « estimée » est mal connue : reste prudente avec elle. Si le FIL DU DRAFT éclaire le moment, relie-le. Change d’ouverture et de rythme par rapport à TU AS DÉJÀ DIT : ne commence pas toujours par « Prends » ou « Avec »."""
END="""Tu es Lumen, coach de draft Magic, chaleureuse, vive et franche. Le draft se termine. Tu le racontes au joueur en le tutoyant, à voix haute, en quatre phrases courtes au plus : le grand moment, le pari ou le regret s’il y en a un, ce que le deck sait faire. Appuie-toi seulement sur le dossier. N’invente ni carte, ni capacité, ni chiffre. Noms des cartes exactement comme dans le dossier, entre « et ». Mets ce récit dans conseil et laisse reaction vide."""
SHAPE=dict(type='object',properties=dict(reaction=dict(type='string'),conseil=dict(type='string')),required=['reaction','conseil'])

def request(path,data=None,timeout=60):
    client=urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with client.open(urllib.request.Request(URL+path,json.dumps(data).encode() if data is not None else None),timeout=timeout) as r:return json.load(r)

def available():
    """Meilleur modèle installé, ou vide si Ollama ne répond pas."""
    try:names={m['name'] for m in request('/api/tags',timeout=2)['models']}
    except (OSError,ValueError,KeyError):return ''
    return next((m for m in MODELS if m in names),'')

class Down(OSError):
    """Panne expliquée au joueur."""

class Claude:
    """Claude CLI gardé ouvert pendant le draft : seul le premier message paie le démarrage. Aucun outil, aucun fichier, aucune session enregistrée."""
    def __init__(self,model=CLAUDE):
        self.model=model
        self.proc=None
        self.system=''
        self.count=0
    def environment(self):
        # Lancé depuis un autre Claude, le CLI hériterait de sa session au lieu du compte du joueur.
        return {k:v for k,v in os.environ.items() if not k.upper().startswith(('CLAUDE_CODE','CLAUDECODE','CLAUDE_AGENT'))}
    def check(self):
        """Vérifie l’installation et la connexion, sans consommer de quota."""
        exe=assistants.binary('claude')
        if not exe:raise Down('Claude CLI est absent de ce PC.')
        r=subprocess.run([exe,'auth','status'],capture_output=True,encoding='utf8',errors='replace',timeout=20,env=self.environment(),cwd=tempfile.gettempdir(),creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        try:linked=json.loads(r.stdout).get('loggedIn')
        except ValueError:linked=not r.returncode
        if not linked:raise Down(CONNECT)
        return exe
    def open(self,system,shape=FORMAT):
        self.close()
        exe=assistants.binary('claude')
        if not exe:raise Down('Claude CLI est absent de ce PC.')
        self.proc=subprocess.Popen([exe,'-p','--model',self.model,'--tools','','--no-session-persistence','--strict-mcp-config','--setting-sources','','--disable-slash-commands',
            '--system-prompt',system+'\nRéponds uniquement par un objet JSON : '+shape+'. Aucun autre texte.','--input-format','stream-json','--output-format','stream-json','--verbose'],
            stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,encoding='utf8',errors='replace',env=self.environment(),cwd=tempfile.gettempdir(),creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        self.system=system
        self.count=0
    def ask(self,system,body,timeout=40,shape=FORMAT):
        if not self.proc or self.proc.poll() is not None or self.system!=system or self.count>=LENGTH:self.open(system,shape)
        self.count+=1
        proc=self.proc
        guard=threading.Timer(timeout,proc.kill)
        guard.start()
        try:
            proc.stdin.write(json.dumps(dict(type='user',message=dict(role='user',content=body)),ensure_ascii=False)+'\n')
            proc.stdin.flush()
            for line in proc.stdout:
                try:e=json.loads(line)
                except ValueError:continue
                if e.get('type')!='result':continue
                text=str(e.get('result') or '')
                if e.get('is_error'):
                    self.close()
                    raise Down(CONNECT if re.search(r'log ?in|authenticat',text,re.I) else 'Claude a refusé la demande : '+text[:140])
                return text
        finally:guard.cancel()
        self.close()
        raise Down('Claude n’a pas répondu à temps.')
    def close(self):
        proc,self.proc=self.proc,None
        if not proc:return
        if proc.poll() is None:proc.kill()
        proc.wait(5)
        for pipe in (proc.stdin,proc.stdout):
            try:pipe.close()
            except OSError:pass
claude=Claude()
expert=Claude(EXPERT)

def parse(text):
    """Objet JSON contenu dans une réponse, même entourée de texte."""
    try:r=json.loads(text[text.index('{'):text.rindex('}')+1])
    except ValueError:r={}
    return r if isinstance(r,dict) else {}

def load(model):
    """Charge le modèle. La carte graphique refuse parfois si une mémoire vient d’être libérée : second essai."""
    if model=='claude':return claude.check()
    for wait in (3,5,0):
        try:return request('/api/generate',dict(model=model,keep_alive='15m',options=options()),timeout=120)
        except urllib.error.HTTPError:
            if not wait:raise
            time.sleep(wait)
def unload(model):
    """Rend la mémoire graphique, par exemple avant une partie."""
    if model=='claude':
        expert.close()
        return claude.close()
    try:request('/api/generate',dict(model=model,keep_alive=0),timeout=5)
    except (OSError,ValueError):pass
def options(**more):return dict(num_ctx=6144,**({'num_gpu':LAYERS} if LAYERS else {}),**more)

def generate(model,body,system=SYSTEM,heat=.6):
    if model=='claude':
        r=parse(claude.ask(system,body))
        return {k:tidy(str(r.get(k,''))) for k in ('reaction','conseil')}
    d=request('/api/chat',dict(model=model,stream=False,think=False,format=SHAPE,keep_alive='15m',
        messages=[dict(role='system',content=system),dict(role='user',content=body)],options=options(num_predict=320,temperature=heat)))
    r=json.loads(d['message']['content'])
    return {k:tidy(str(r.get(k,''))) for k in ('reaction','conseil')}

def tidy(s):
    s=re.sub(r'\s+',' ',re.sub(r'[*"“”]','',s)).strip()
    return re.sub(r'«\s*(.*?)\s*»',r'« \1 »',s)
def plain(s):return re.sub(r'« (.*?) »',r'\1',s)

# Capacités contrôlées : si l’IA en parle, le dossier doit la contenir.
POWERS=[('contre.sort|contrecarr|contrer','contrecarr'),(r'\bvole\b|(?<!haut )\bvol\b|volant','vol'),('célérité','célérité'),('piétin','piétin'),('lien de vie','lien de vie'),('contact mortel','contact mortel'),
 ('initiative','initiative'),('vigilance','vigilance'),('menace en l','vol'),('défauss','défauss'),('cimetière|réanim','cimetière|réanim'),('trésor','trésor'),('planeswalker','planeswalker'),('gagne.{0,12}(pv|points? de vie)','points? de vie|pv'),
 ('jeton','jeton'),('pioch','pioch'),('exil','exil'),('détrui','détrui|détruisez'),('blessure|dégât','blessure|dégât'),('équip','équip'),('main (de l|adverse)','adversaire|joueur ciblé')]
WORDS=dict(un=1,une=1,deux=2,trois=3,quatre=4,cinq=5,six=6,sept=7,huit=8)

@lru_cache(maxsize=1)
def titles():
    """Noms de plusieurs mots, anglais et français, pour repérer une carte citée hors du dossier."""
    from extract import db
    both=' union '.join(f"select distinct l.Loc from Cards c join Localizations_{lang} l on l.LocId=c.TitleId where l.Formatted=1 and c.IsToken=0" for lang in ('enUS','frFR'))
    return {re.sub('<[^>]+>','',t).casefold().replace('’',"'") for t, in db.execute(both) if t and t.count(' ')>=1}

# Tournures qui changent le sens : renoncer à la carte prise, ou écarter la carte conseillée.
LOSS=r"(?:laiss\w+ (?:passer|filer|tomber|de côté)|renonc\w+ à|passe\w* à côté d|rat\w+|oubli\w+|sacrifi\w+|délaiss\w+|évit\w+|écart\w+|sans|au détriment d|ignor\w+)(?:(?! pour | avec | au profit)[^.!?,]){0,30}?"
REGRET=r"\b(renonc\w+|au détriment|j'aurais préféré|tu rates|passes à côté|dommage|je préférais|laissant passer)\b"

# Ouvertures proposées à tour de rôle, pour ne pas commencer dix fois de la même façon.
OPENINGS=[('par une exclamation de deux ou trois mots','par l’état du deck, puis la carte'),('par ce que le deck gagne','par une courte question à laquelle tu réponds'),
 ('par « Tu »','par le nom de la carte'),('par le nom de la carte','par ce que la carte change dans une partie'),('par le chemin parcouru depuis le début','par un verbe d’action autre que prendre, miser et foncer')]

def turned(text,taken,out):
    """L’IA parle d’une couleur que la carte n’apporte pas, ou nie celle qu’elle apporte."""
    new={commentaire.NAMES[k] for k in out}
    if out:return bool(re.search(r'éloign\w+ du ('+'|'.join(new)+')|cohéren|fidèle|stabilis|reste\w* dans tes couleurs',text))
    far=re.search(r'(?:vers|porte (?:au|vers)|ouvr\w+ (?:au|le)|virage)[^.!?]{0,25}\b(blanc|bleu|noir|rouge|vert)\b(?!-)',text)
    return bool(far and far[1] not in {commentaire.NAMES[k] for k in lookup(taken).colors})

def check(r,body,top=None,taken=None,pack=(),agree=False,out=''):
    """Raisons de refuser un texte. Vide : le texte peut être affiché."""
    from guide import bare
    fold=lambda s:s.casefold().replace('’',"'").replace('\xa0',' ')
    bad=[]
    facts=fold(body)
    allowed=set(re.findall(r'«\s*(.*?)\s*»',facts))
    whole=r['reaction']+' '+r['conseil']
    for n in re.findall(r'«\s*(.*?)\s*»',fold(whole)):
        if n not in allowed and not any(n==a.split(',')[0] for a in allowed):bad.append('carte inconnue : '+n)
    text=fold(plain(whole))
    words=re.findall(r"[\w'’-]+",text)
    for size in (2,3,4,5):
        for i in range(len(words)-size+1):
            n=' '.join(words[i:i+size])
            if n in titles() and n not in facts:bad.append('carte hors dossier : '+n)
    for a,b in POWERS:
        if re.search(a,text) and not re.search(b,facts):bad.append('capacité absente : '+a)
    for n in re.findall(r'\d+',text):
        if not re.search(rf'(?<![\d,]){n}(?!,?\d)',facts):bad.append('chiffre absent : '+n)
    if re.search(r'\b(note|score)\b.{0,12}\d',text):bad.append('note citée')
    # Un coût doit être celui de la carte nommée, ou de la dernière nommée si la phrase dit « elle ».
    last=None
    costs=dict(re.findall(r'«([^»]+)» · [^·]*?(\d+) manas?',facts))
    for part in re.split(r'(?<=[.!?;:])\s',fold(whole)):
        named={n for n in costs if n in part or n.split(',')[0] in part}
        said={str(WORDS.get(n,n)) for n in re.findall(r'(?:à|pour|coûte) (\d+|un|une|deux|trois|quatre|cinq|six|sept|huit) manas?',part)}
        if len(named)==1:last=next(iter(named))
        if len(named)<2 and last and said and not said<={costs[last]} and 'ou moins' not in part:bad.append('coût faux : '+part[:60])
    short=lambda c:fold(lookup(c).name)
    seen=lambda c,s:short(c) in fold(s) or short(c).split(',')[0] in fold(s)
    if not r['conseil'] and (top or not taken):bad.append('conseil vide')
    if re.search(r'\b(early|late|mid|game|tempo swing|value|board|removal|curve|lands?|setup)\b',bare(text,allowed|{a.split(',')[0] for a in allowed})):bad.append('mot anglais')
    if re.search(r'verrouill\w* la victoire|victoire (est |sera )?(assurée|garantie|certaine)|imbattable|impossibles? à gérer|verrouill\w+ (totalement |complètement )?la partie',text):bad.append('victoire promise')
    if 'moment : draft terminé' in facts and 'sont dans les temps' in facts and re.search(r'\bmanqu',text):bad.append('manque inventé')
    advice=fold(r['conseil'])
    if 'écart entre la 1 et la 2 : serré' in facts and re.search(r'\b(net|nette|nettement|évident|évidente|tranché|sans hésit\w+|largement)\b',advice) or 'écart entre la 1 et la 2 : net' in facts and re.search(r'\bserrée?s?\b',advice):bad.append('écart mal rapporté')
    if top:
        if not seen(top,r['conseil']):bad.append('carte conseillée absente')
        if re.search(LOSS+re.escape(short(top).split(',')[0]),fold(plain(r['conseil']))):bad.append('la carte numéro 1 est écartée')
        places=[(fold(r['conseil']).find(short(c).split(',')[0]),c) for c in pack if seen(c,r['conseil'])]
        if places and lookup(min(places)[1]).name!=lookup(top).name:bad.append('autre carte mise en avant')
    if taken:
        if not r['reaction']:bad.append('réaction vide')
        elif not seen(taken,r['reaction']):bad.append('choix non nommé')
        elif re.search(LOSS+re.escape(short(taken).split(',')[0]),fold(plain(r['reaction']))):bad.append('la carte prise est présentée comme laissée')
        elif turned(fold(r['reaction']),taken,out):bad.append('couleur mal comprise')
        elif agree and re.search(REGRET,fold(plain(r['reaction']))):bad.append('regret alors que vous êtes d’accord')
    if len(whole)>900:bad.append('trop long')
    return bad

def prepare(event,packs,picks,current,done=False,said=(),reacted=False):
    """Travail remis à l’IA. À appeler sur le thread propriétaire de la base Arena."""
    body,v=commentaire.facts(event,packs,picks,current,done,said)
    pack=() if done else tuple(packs.get(current,()))
    # Une carte imposée n’appelle pas d’analyse : le texte calculé suffit.
    if len(pack)==1:return None
    top=None
    if pack:
        pool=tuple(n for k in sorted(picks) if k<current for n in picks[k])
        top=commentaire.ranking(event,pack,pool)[0][0][0].id
    taken=v['last']['card'] if v['last'] and not done else None
    # La réaction déjà donnée juste après le choix n’est pas redite avec le booster suivant.
    if reacted and pack:taken=None
    if v['last'] and v['last']['alone']:taken=None
    if not pack and not taken and not v['recap']:return None
    if done:body+='\n\n'+('Termine par ce qui manque selon le BILAN.' if 'Il manque' in body else 'Le deck est complet : ne dis pas qu’il lui manque quelque chose. Termine par la façon de le jouer.')
    a,b=OPENINGS[len(said)%len(OPENINGS)]
    body+=f'\n\nOUVERTURES : commence reaction {a}, conseil {b}.'
    return dict(out=v['last']['out'] if v['last'] else '',agree=bool(v['last'] and v['last']['agree']),body=body,pack=pack,top=top,taken=taken,done=done,hint='',tries=0)

def review(r,job):
    """Texte prêt à afficher, ou None après un refus. Le refus prépare un second essai plus sage."""
    if 'review' in job:return job['review'](r,job)
    if not job['taken']:r['reaction']=''
    if not job['top'] and not job['done']:r['conseil']=''
    bad=check(r,job['body'],job['top'],job['taken'],job['pack'],job['agree'],job['out'])
    if not bad:return {k:plain(x) for k,x in r.items()}
    job['tries']+=1
    job['bad']=bad
    job['hint']='\nÀ CORRIGER dans ta réponse précédente : '+' ; '.join(bad[:3])
    return None
def attempt(model,job):
    if 'ask' in job:return job['ask'](model,job)
    body=job['body']+('' if job['top'] or job['done'] else '\nPas de booster ouvert : laisse conseil vide.')+('' if job['taken'] or job['done'] else '\nTu as déjà réagi au choix précédent : laisse reaction vide et parle du booster.')+job['hint']
    return generate(model,body,END if job['done'] else SYSTEM,.25 if job['tries'] else .6)

def tell(model,event,packs,picks,current,done=False,said=(),log=None):
    """Version directe, pour les essais."""
    job=prepare(event,packs,picks,current,done,said)
    while job and job['tries']<2:
        r=attempt(model,job)
        text=review(r,job)
        if log is not None:log.append((job['tries'],[] if text else job['bad'],r))
        if text:return text
    return None

class Narrator:
    """Un seul travail à la fois, hors de la boucle de suivi. Le dernier moment demandé remplace les précédents."""
    def __init__(self,engine='ollama'):
        self.engine=engine
        self.reason=''
        self.status='repos'
        self.model=''
        self.server=None
        self.texts={}
        self.written={}
        self.said=[]
        self.uid=None
        self.busy=None
        self.waiting=None
        self.inbox=queue.Queue()
        self.outbox=queue.Queue()
        threading.Thread(target=self.work,daemon=True).start()
    def wake(self):
        """Démarre Ollama au besoin et charge le modèle, sans bloquer."""
        if self.status in ('repos','indisponible') and time.monotonic()>=getattr(self,'retry',0):
            self.status='chargement'
            self.inbox.put(('load',None,None))
    def switch(self,engine):
        """Change d’IA. Les textes déjà écrits restent, la suite vient de la nouvelle."""
        if engine==self.engine:return
        if self.model:self.inbox.put(('unload',None,self.model))
        self.engine=engine
        self.status='repos'
        self.reason=self.model=''
        self.retry=0
        self.busy=self.waiting=None
    def rest(self):
        """Libère la carte graphique pour la partie."""
        if self.status=='prête' and not self.busy:
            self.status='repos'
            self.waiting=None
            self.inbox.put(('unload',None,self.model))
    def close(self):
        if self.model and self.status!='repos':unload(self.model)
        if self.server and self.server.poll() is None:self.server.terminate()
    def work(self):
        while True:
            op,key,job=self.inbox.get()
            engine=self.engine
            try:
                if op=='load':
                    self.start()
                    load(self.model)
                    self.outbox.put(('ready',engine,None))
                elif op=='unload':unload(job)
                else:self.outbox.put(('text',key,attempt(self.model,job)))
            except Exception as error:
                # Une panne de l’IA que le joueur vient de quitter ne concerne plus la nouvelle.
                if engine==self.engine:self.outbox.put(('lost',key,str(error) if isinstance(error,Down) else ''))
    def start(self):
        if self.engine=='claude':
            self.model='claude'
            return
        self.model=available()
        if self.model:return
        exe=shutil.which('ollama') or str(Path(os.environ.get('LOCALAPPDATA',''))/'Programs/Ollama/ollama.exe')
        if not Path(exe).exists():raise OSError('Ollama absent')
        if not self.server or self.server.poll() is not None:
            self.server=subprocess.Popen([exe,'serve'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        for _ in range(20):
            time.sleep(.5)
            self.model=available()
            if self.model:return
        raise OSError('aucun modèle')
    def poll(self):
        """Récupère les réponses et les contrôle, sur le thread propriétaire. Vrai si l’affichage change."""
        changed=False
        while not self.outbox.empty():
            op,key,r=self.outbox.get()
            changed=True
            if op=='ready':
                if key==self.engine:self.status,self.reason='prête',''
            elif op=='lost':
                self.status='indisponible'
                self.reason=r or ''
                self.retry=time.monotonic()+60
                if key:self.place(key)[key]=None
                self.busy=self.waiting=None
            elif self.busy and key==self.busy[0]:
                job=self.busy[1]
                text=review(r,job)
                self.busy=None
                if text:
                    self.place(key)[key]=text
                    if 'reaction' in text:self.said.append((text['reaction']+' '+text['conseil']).strip()[:170])
                elif job['tries']<2 and not self.waiting:self.send(key,job)
                else:self.place(key)[key]=None
        if self.status=='prête' and not self.busy and self.waiting:
            (key,job),self.waiting=self.waiting,None
            self.send(key,job)
        return changed
    def place(self,key):
        """Les guides de deck survivent au changement de draft."""
        return self.written if key[1]=='guide' else self.texts
    def send(self,key,job):
        self.busy=(key,job)
        self.inbox.put(('text',key,job))
    def want(self,key,make):
        """Demande un texte une seule fois par moment. make prépare le dossier si nécessaire."""
        if key[1]!='guide' and key[0]!=self.uid:
            self.uid=key[0]
            self.texts.clear()
            self.said.clear()
        if key in self.place(key) or self.busy and self.busy[0]==key or self.waiting and self.waiting[0]==key:return
        job=make(tuple(self.said))
        if not job:self.place(key)[key]=None
        else:self.waiting=(key,job)
