"""Lien avec DraftMaster : envoi des parties terminées et questions au coach du site.

Rien ne part tant que Lumen n’est pas connecté. Les données viennent du thread propriétaire des bases,
le réseau reste sur un thread à part et n’attend jamais la boucle de suivi."""
import subprocess
import base64,gzip,hashlib,json,os,queue,re,socket,threading,time
import urllib.error,urllib.parse,urllib.request
from collections import Counter
from datetime import datetime,timezone
from pathlib import Path
import ladder,moteur,serveur
from assistants import Failure,Quick
from coach import PALETTE,lookup
from parcours import picks

SETTINGS=Path(os.environ['LOCALAPPDATA'])/'Lumen-MTGA'/'draftmaster.json'
BATCH=10
CONTEXT=20000
RETRY=60
ACCOUNT='Connecte d’abord Lumen à DraftMaster, dans Mon compte.'

class Refused(Exception):
    def __init__(self,message,status=0):
        super().__init__(message)
        self.status=status

class NoRedirect(urllib.request.HTTPRedirectHandler):
    # Une redirection emporterait la clé de cet appareil vers une autre adresse.
    def redirect_request(self,*args):return None
opener=urllib.request.build_opener(NoRedirect)

def address(text):
    """Sépare « adresse#CODE ». Seul un site en https, ou ce PC, reçoit des données."""
    url,_,code=text.strip().partition('#')
    parts=urllib.parse.urlsplit(url)
    local=parts.hostname in ('localhost','127.0.0.1')
    if not code.strip() or not parts.hostname or parts.username or parts.scheme!='https' and not (local and parts.scheme=='http'):
        raise Refused('Colle le lien complet affiché dans Mes matchs, avec son code.')
    return f'{parts.scheme}://{parts.netloc}',code.strip()

def post(url,path,data,token='',timeout=20):
    headers={'Content-Type':'application/json','User-Agent':'Lumen'}
    if token:headers['Authorization']='Bearer '+token
    req=urllib.request.Request(url+'/api/lumen/device'+path,data=json.dumps(data,ensure_ascii=False).encode(),headers=headers)
    try:
        with opener.open(req,timeout=timeout) as r:return json.load(r)
    except urllib.error.HTTPError as err:
        try:message=json.load(err).get('error') or ''
        except (ValueError,AttributeError,OSError):message=''
        raise Refused(message or f'DraftMaster a répondu {err.code}.',err.code) from None
    except (OSError,ValueError):
        if serveur.local(url):raise Refused(serveur.OFF) from None
        raise Refused('DraftMaster est injoignable.') from None

def painted(cards,least=1):
    count=Counter(k for c in cards if not c.land for k in c.colors)
    return ''.join(k for k in PALETTE if count[k]>=least)

def digest(value):return hashlib.sha256(json.dumps(value,sort_keys=True).encode()).hexdigest()

def pending(rows,tags,frames,sent):
    """Parties et drafts terminés, nouveaux ou modifiés depuis le dernier envoi."""
    out=[]
    for r in rows:
        if r['kind']=='draft' and not r['done'] or r['kind']=='game' and r['result'] not in 'VDN':continue
        mark=digest([{k:v for k,v in r.items() if k!='ts'},tags.get(r['id'],''),frames.get(r['id'],0)])
        if sent.get(r['id'])!=mark:out.append((r,mark))
    return out

def export(r,turns=(),label=''):
    """Une partie au format de DraftMaster. Ni pseudo, ni identifiant de compte, ni main adverse."""
    game=r['kind']=='game'
    if game:
        body=dict(hand=r['hand'],actions=r['actions'],deck=r['deck'],side=r['side'])
        ids={*r['hand'],*r['deck'],*r['side'],*(n for _,_,n in r['actions'])}
        deck=[lookup(n) for n in r['deck']]
        colors=painted(deck,3) or painted(deck)
        seen={p['card'] for t in turns for f in t['frames'] for p in f['board'] if p['side']=='opp' and p['card']}
        for t in turns:
            for f in t['frames']:
                ids|={p['card'] for p in f['board'] if p['card']}|set(f['hand'])
                for zone in ('grave','exile'):
                    for side in f.get(zone,{}).values():ids|=set(side)
        opposing=painted(map(lookup,seen))
    else:
        body=dict(picks=r['picks'])
        ids={n for _,_,pack,chosen in r['picks'] for n in (*pack,*chosen)}
        pair=moteur.colours([lookup(n) for n in picks(r)])[0]
        colors,opposing=''.join(k for k in PALETTE if k in pair),''
    ids={n for n in ids if isinstance(n,int) and n>0}
    body.update(topic=r['topic'],note=r['note'],cards={str(n):[c.en,c.fr or c.name,int(c.land)] for n in sorted(ids) for c in [lookup(n)]})
    packed=base64.b64encode(gzip.compress(json.dumps(turns,separators=(',',':'),ensure_ascii=False).encode(),mtime=0)).decode() if turns else None
    return dict(id=r['id'],kind=r['kind'],event=r['event'],playedAt=datetime.fromtimestamp(r['ts'],timezone.utc).isoformat(),
        result=r['result'] if game else None,onPlay={1:True,2:False}.get(r['first']) if game else None,turns=r['turn'] if game else None,
        colors=colors,opponentColors=opposing,opponent='' if label==ladder.UNKNOWN else label,draftId=r.get('draft'),body=body,replay=packed)

class Cloud:
    def __init__(self,path=SETTINGS):
        self.path=path
        self.state=dict(url='',token='',player='',sent={},revoked=False)
        self.message=''
        self.done=queue.Queue()
        self.busy=False
        self.after=0
        self.lock=threading.Lock()
        if path and path.exists():
            try:
                saved=json.loads(path.read_text(encoding='utf8'))
                self.state.update({k:saved[k] for k in self.state if type(saved.get(k)) is type(self.state[k])})
            except (OSError,ValueError,AttributeError):pass
    @property
    def linked(self):return bool(self.state['token']) and not self.state['revoked']
    def save(self):
        if not self.path:return
        self.path.parent.mkdir(parents=True,exist_ok=True)
        temp=self.path.with_suffix('.tmp')
        temp.write_text(json.dumps(self.state,ensure_ascii=False),encoding='utf8')
        temp.replace(self.path)
    def status(self):
        return dict(linked=self.linked,player=self.state['player'],url=self.state['url'],sent=len(self.state['sent']),busy=self.busy,message=self.message)
    def link(self,text):
        """Appel réseau : jamais depuis la boucle de suivi."""
        url,code=address(text)
        reply=post(url,'/pair',dict(code=code,label=socket.gethostname()[:40]))
        with self.lock:
            self.state=dict(url=url,token=reply['token'],player=str(reply['player']),sent={},revoked=False)
            self.message=''
            self.after=0
            self.save()
    def unlink(self):
        with self.lock:
            self.state=dict(url='',token='',player='',sent={},revoked=False)
            self.message=''
            self.save()
    def check(self):
        """Lien et site prêts, sinon la phrase à montrer."""
        if not self.linked:raise Refused(ACCOUNT)
        if problem:=serveur.ensure(self.state['url']):raise Refused(problem)
    def write(self,kind,facts,hint=''):
        """Récit de draft, brief de deck ou bilan de partie, écrit par DeepSeek avec la clé de DraftMaster."""
        self.check()
        token=self.state['token']
        try:return post(self.state['url'],'/write',dict(kind=kind,facts=facts,hint=hint),token,timeout=170)['text']
        except Refused as err:raise Refused('Le site DraftMaster doit être mis à jour pour écrire ce texte.' if err.status==404 else self.explain(err,token),err.status) from None
    def ask(self,context,question,history,image=None,draft=False):
        try:self.check()
        except Refused as err:return Failure(str(err))
        # Le début du contexte guide le serveur : la consigne se place juste après.
        head,cut,rest=context.partition('\n')
        context=head+'\nNomme toujours les cartes en anglais, comme dans Arena.'+cut+rest
        data=dict(context=context,question=question,history=history,primaryOnly=True)
        # Pendant un draft, seul DeepSeek répond : aucun modèle de secours.
        if draft:data['draft']=True
        if image:data['image']='data:image/png;base64,'+base64.b64encode(image).decode()
        token=self.state['token']
        try:reply=post(self.state['url'],'/coach',data,token,timeout=60)
        except Refused as err:return Failure(self.explain(err,token))
        # Le site peut passer par son modèle de secours : on nomme celui qui a répondu.
        text=reply['answer'] if 'DeepSeek' in reply['provider'] else f"[{reply['provider']}] {reply['answer']}"
        return Quick(text) if reply.get('hurried') else text
    def update_engine(self):
        """GET public sans jeton. Le processus de notation en cours conserve sa version."""
        if not self.linked:return
        def fetch():
            try:moteur.engine.pin()
            except moteur.Down:return
            node=serveur.node()
            if not node:return
            try:
                subprocess.run([node,str(serveur.ROOT/'mtgcoachdraft/update.mjs')],stdin=subprocess.DEVNULL,
                    stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW,timeout=12)
            except (OSError,subprocess.TimeoutExpired):pass
        threading.Thread(target=fetch,daemon=True).start()
    def warm(self):
        """DeepSeek choisi dans la liste : le site de ce PC démarre sans attendre la question."""
        if self.linked:threading.Thread(target=serveur.ensure,args=(self.state['url'],),daemon=True).start()
    def explain(self,err,token):
        """Phrase à montrer. Un compte supprimé ou un PC déconnecté depuis le site ferme aussi Lumen."""
        if err.status!=401:return str(err)
        with self.lock:
            if token==self.state['token']:
                self.state['revoked']=True
                self.save()
        return 'Lumen n’est plus connecté à DraftMaster. Reconnecte-le dans Mon compte.'
    def tick(self,studio):
        """Sur le thread propriétaire : relève le dernier envoi, puis prépare le suivant."""
        while not self.done.empty():
            token,marks,error=self.done.get()
            self.busy=False
            with self.lock:
                if token!=self.state['token']:continue
                self.message=error
                if error:self.after=time.monotonic()+RETRY
                else:
                    self.state['sent'].update(marks)
                    self.save()
        if not self.linked or self.busy or studio.a.playing or time.monotonic()<self.after:return
        self.after=time.monotonic()+5
        tags={g['id']:g['label'] for g in studio.ladder}
        frames=dict(studio.a.db.execute('select id,frames from replays'))
        waiting=pending(studio.rows,tags,frames,self.state['sent'])
        if not waiting:return
        matches,marks=[],{}
        blocked=False
        for r,mark in reversed(waiting):
            if blocked and r['kind']=='draft':continue
            try:matches.append(export(r,studio.a.replay_for(r['id']) if r['kind']=='game' else (),tags.get(r['id'],'')))
            # Sans le moteur, un draft partirait sans ses couleurs : il attend, les parties non.
            except moteur.Down:
                blocked=True
                continue
            marks[r['id']]=mark
            if len(matches)==BATCH:break
        matches.reverse()
        if not matches:return
        self.busy=True
        threading.Thread(target=self.send,args=(self.state['url'],self.state['token'],matches,marks),daemon=True).start()
    def send(self,url,token,matches,marks):
        error=''
        try:post(url,'/matches',dict(matches=matches),token)
        except Refused as err:error=self.explain(err,token)
        except Exception:error='Envoi interrompu.'
        self.done.put((token,marks,error))
