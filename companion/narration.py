"""Récit du draft terminé, écrit par DeepSeek à partir du dossier calculé par commentaire.py.

L’IA ne classe rien. Chaque phrase est contrôlée : cartes citées, coûts, chiffres et capacités.
Le dossier passe par DraftMaster, qui garde la clé et les consignes : le joueur n’a besoin d’aucune IA sur son PC."""
import json,queue,re,threading,time
from functools import lru_cache
import commentaire,nuage
from coach import lookup

def parse(text):
    """Objet JSON contenu dans une réponse, même entourée de texte."""
    try:r=json.loads(text[text.index('{'):text.rindex('}')+1])
    except ValueError:r={}
    return r if isinstance(r,dict) else {}

def attempt(cloud,job):
    """Appel réseau : jamais depuis la boucle de suivi. DraftMaster fait relire les briefs et les bilans avant de répondre."""
    r=parse(cloud.write(job['kind'],job['body'],job['hint']))
    return r if 'review' in job else {k:tidy(str(r.get(k,''))) for k in ('reaction','conseil')}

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
    body+=f'\n\nOUVERTURE : commence {b}.' if done else f'\n\nOUVERTURES : commence reaction {a}, conseil {b}.'
    return dict(kind='draft',out=v['last']['out'] if v['last'] else '',agree=bool(v['last'] and v['last']['agree']),body=body,pack=pack,top=top,taken=taken,done=done,hint='',tries=0)

def review(r,job):
    """Texte prêt à afficher, ou None après un refus. Le refus prépare un second essai plus sage."""
    if 'review' in job:return job['review'](r,job)
    if not job['taken']:r['reaction']=''
    if not job['top'] and not job['done']:r['conseil']=''
    bad=check(r,job['body'],job['top'],job['taken'],job['pack'],job['agree'],job['out'])
    if not bad:return {k:plain(x) for k,x in r.items()}
    job['tries']+=1
    job['bad']=bad
    job['hint']='À CORRIGER dans ta réponse précédente : '+' ; '.join(bad[:3])
    return None
class Narrator:
    """Un seul travail à la fois, hors de la boucle de suivi. Le dernier moment demandé remplace les précédents."""
    def __init__(self,cloud):
        self.cloud=cloud
        self.reason=''
        self.status='repos'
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
        """Vérifie le lien avec DraftMaster, sans bloquer."""
        if self.status in ('repos','indisponible') and time.monotonic()>=getattr(self,'retry',0):
            self.status='chargement'
            self.inbox.put(('load',None,None))
    def work(self):
        while True:
            op,key,job=self.inbox.get()
            try:
                if op=='load':
                    self.cloud.check()
                    self.outbox.put(('ready',None,None))
                else:self.outbox.put(('text',key,attempt(self.cloud,job)))
            except Exception as error:self.outbox.put(('lost',key,str(error) if isinstance(error,nuage.Refused) else ''))
    def poll(self):
        """Récupère les réponses et les contrôle, sur le thread propriétaire. Vrai si l’affichage change."""
        changed=False
        while not self.outbox.empty():
            op,key,r=self.outbox.get()
            changed=True
            if op=='ready':
                self.status,self.reason='prête',''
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
