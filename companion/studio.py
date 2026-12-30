"""Service local Lumen. Un seul thread accède aux bases Arena et parcours."""
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import json,time,threading,queue,traceback
from dataclasses import asdict,replace
from types import SimpleNamespace
from tracking import LOG,Tail
from parcours import Archive,key as identity,linked,signals,report,EXERCISES,debrief
from exercices import Practice,TOPICS
from coach import lookup
from extract import rename
from replay import alternatives
import construit,cube,discussion,ladder,lands
import sessions
import jumeau
import habitudes
import assistants,construction,echanges
import commentaire,flux,guide,incrustation,lecture,narration,revue
import archetypes,contexte,moteur,nuage,serveur
import os

ROOT=Path(__file__).parent
PORT=17436
# Arena écrit par rafales. Pendant une partie ou un draft, on regarde la taille du journal en continu.
ALERT,CALM=.015,.15
# Durée maximale d’une attente du panneau quand rien ne bouge.
HOLD=1
SETTINGS=Path(os.environ['LOCALAPPDATA'])/'Lumen-MTGA'/'incrustation.json'
URL=f'http://127.0.0.1:{PORT}'

def draft(pack,pool,event,packs=None,current=None):
    data=lands.load(lands.event_key(event))
    advice,stats=commentaire.advice(event,tuple(pack),tuple(pool))
    choices=[(a.card,a.score,a.why) for a in advice]
    tip=commentaire.tip(event,current,pack,pool,packs) if choices else 'En attente du prochain booster.'
    back,table=flux.advise(event,packs or {},current,choices)
    items=[dict(id=c.id,name=c.name,power=round(a.raw,1) if c.en else None,why=why,metric=data.describe(c) if data else '',back=back.get(c.id),role=archetypes.roles(c) if archetypes.covers(event) else '',guess=bool(data and data.rated and not data.known(c)),fit=round(max(0,min(10,a.score)),1) if c.en else None,parts=a.parts,trace=a.trace) for a in advice for c,why in [(a.card,a.why)]]
    return dict(items=items,stats=stats,tip=tip,table=table,plan=archetypes.plan(event,[lookup(n) for n in pool],advice),source=data.title if data else '',pool=pool),choices,data

class Pulse:
    """Réveille les panneaux dès que l’affichage change, sans qu’ils aient à redemander sans cesse."""
    def __init__(self):
        self.beat=0
        self.moved=threading.Condition()
    def stir(self):
        with self.moved:
            self.beat+=1
            self.moved.notify_all()
    def wait(self,seen):
        with self.moved:self.moved.wait_for(lambda:self.beat!=seen,timeout=HOLD)

class Studio:
    # Lumen demande un compte DraftMaster. Une archive de test s’en passe.
    members_only=False
    def __init__(self,archive=None,desktop=None):
        self.desktop=desktop
        self.pulse=Pulse()
        self.current=None
        # Une archive de test ne lit ni n’écrit les réglages personnels.
        self.settings=SETTINGS if archive is None else None
        self.overlay=dict(on=False,view='liste',grids={},ai=True)
        self.final=(None,None)
        # Textes de DeepSeek déjà écrits, deck dont l’analyse est demandée, et demande faite avant « Done ».
        self.shelf=guide.Shelf(SETTINGS.with_name('guides.json') if archive is None else None)
        self.order=None
        self.early=False
        # Parties dont le bilan est demandé, dans l’ordre des clics.
        self.reviews=[]
        self.sheets={}
        self.renamed=set()
        # Une archive de test ne parle à aucun serveur.
        self.cloud=nuage.Cloud() if archive is None else nuage.Cloud(None)
        self.members_only=archive is None
        self.narrator=narration.Narrator(self.cloud) if archive is None else None
        if self.settings and self.settings.exists():
            try:
                saved=json.loads(self.settings.read_text(encoding='utf8'))
                self.adjust(saved,save=False)
            except (ValueError,TypeError,AttributeError,OSError):pass
        # Node démarre pendant la lecture des journaux.
        if archive is None:moteur.engine.warm()
        self.a=archive or Archive()
        self.coach_game=None
        self.coach_messages=[]
        self.practice=Practice(self.a)
        self.tail=Tail(LOG,self.a)
        self.asking=False
        self.rev=None
        self.cache=None
        self.ctx=None
        if archive is None:
            Tail(LOG.with_name('Player-prev.log'),self.a).poll()
            self.tail.poll()
        self.update()
    def adjust(self,d,save=True):
        o=dict(self.overlay,grids=dict(self.overlay['grids']))
        if 'on' in d:o['on']=bool(d['on'])
        if 'ai' in d:o['ai']=bool(d['ai'])
        if d.get('view') in incrustation.VIEWS:o['view']=d['view']
        grids=dict(d.get('grids') or {})
        if d.get('key'):grids[d['key']]=d['grid']
        for key,grid in grids.items():
            view,_,form=key.partition(' ')
            if view not in incrustation.VIEWS or form not in incrustation.FORMATS or len(grid)!=4 or not all(isinstance(v,(int,float)) and 0<=v<1 for v in grid):raise ValueError(key)
            o['grids'][key]=list(grid)
        self.overlay=o
        if save and self.settings:
            temp=self.settings.with_suffix('.tmp')
            temp.write_text(json.dumps(o,ensure_ascii=False),encoding='utf8')
            temp.replace(self.settings)
    def update(self):
        stamp=(self.a.version,self.a.db.execute('pragma data_version').fetchone()[0])
        if self.rev!=stamp:
            self.rev=stamp
            self.cache=None
            self.rows=linked(self.a.rows())
            self.report=report(self.rows)
            self.ladder=ladder.history(self.a)
            self.version=time.time_ns()//1000
        self.show()
    def show(self):
        now=self.live()
        if now!=self.current:
            self.current=now
            self.pulse.stir()
    @property
    def alert(self):
        return self.a.playing or bool(self.tail.session.current and not self.tail.session.done)
    def tick(self):
        """Suit l’IA sans attendre une nouvelle ligne du journal."""
        if self.narrator and self.narrator.poll():self.show()
        if self.current and self.current.get('mode')=='draft' and self.current.get('items') and self.current['items'][0]['why']==moteur.OFF:
            if moteur.engine.ready:self.show()
            else:moteur.engine.warm()
    def voice(self):
        """Bilan du draft terminé. Pendant les choix, Lumen se tait : aucun texte et rien d’envoyé à l’IA."""
        s,n=self.tail.session,self.narrator
        if not s.done or not s.picks:return None
        key=(s.uid,'fin',tuple(s.picks[max(s.picks)]))
        if self.final[0]!=key:
            try:self.final=(key,commentaire.speak(s.event,s.packs,s.picks,s.current,True))
            except moteur.Down:return None
        v=self.final[1]
        told=[dict(at=f'Booster {m["pick"][0]}, choix {m["pick"][1]}',title=m['title'],text=m['text'],kind=m['kind']) for m in sorted((m for m in v['moments'] if m['kind'] in ('haut','pari')),key=lambda m:-m['gap'] if m['kind']=='pari' else -commentaire.note(s.event,lookup(m['card']))/10)[:4]]
        out=dict(key=repr(key),title=v['recap']['title'],text=v['recap']['text'],moments=told,story='',wait=False,status=n.status if n and self.overlay['ai'] else 'coupée',problem=n.reason if n and self.overlay['ai'] else '')
        if said:=self.saved(key,lambda:[n for pack in s.packs.values() for n in pack]+s.pool):return dict(out,story=said)
        if not n or not self.overlay['ai']:return out
        # L’analyse demandée passe avant le récit.
        if self.pending:return dict(out,wait=True)
        if key in n.texts:
            said=(n.texts[key] or {}).get('conseil','')
            if said:self.shelf.put(key,said)
            return dict(out,story=said)
        if self.a.playing:return out
        n.wake()
        if n.status=='indisponible':return dict(out,status=n.status,problem=n.reason)
        try:n.want(key,lambda lines:narration.prepare(s.event,s.packs,s.picks,s.current,True,lines))
        except moteur.Down:return out
        return dict(out,status=n.status,wait=key not in n.texts)
    def deck(self):
        """Deck réellement joué : celui de la partie, sinon la liste validée dans Arena."""
        if self.a.playing:return (self.a.event,tuple(sorted(self.a.deck))) if 40<=len(self.a.deck)<60 else None
        s=self.tail.session
        return self.tail.built(s.event if s.current else '')
    def guide_key(self,ids):return ('analyse','guide',ids)
    @property
    def pending(self):
        """Première demande faite à DeepSeek et pas encore arrivée : le deck d’abord, puis les parties."""
        n=self.narrator
        if not n or not self.overlay['ai'] or n.status=='indisponible':return None
        keys=([self.guide_key(self.order)] if self.order else [])+[self.review_key(uid) for uid in self.reviews]
        return next((k for k in keys if not self.shelf.get(k) and k not in n.written),None)
    def saved(self,key,ids):
        """Texte gardé de DeepSeek. Ceux écrits avant le passage aux noms anglais sont corrigés une fois."""
        value=self.shelf.get(key)
        if not value or key in self.renamed:return value
        pairs=[(c.fr,c.name) for c in map(lookup,dict.fromkeys(ids())) if c.en]
        def fix(x):
            if isinstance(x,str):return rename(x,pairs)
            if isinstance(x,list):return [fix(v) for v in x]
            return {k:fix(v) for k,v in x.items()} if isinstance(x,dict) else x
        self.shelf.put(key,fix(value))
        self.renamed.add(key)
        return self.shelf.get(key)
    def review_key(self,uid):return ('partie','guide',uid)
    def reviewed(self,uid):
        """Clic sur « Bilan de la partie », ou « Refaire le bilan »."""
        self.shelf.drop(self.review_key(uid))
        if uid not in self.reviews:self.reviews.append(uid)
        if self.narrator:
            self.narrator.written.pop(self.review_key(uid),None)
            self.narrator.retry=0
        self.show()
        return True
    def advice(self,row):
        """Conseils du coach pendant cette partie, depuis la fin de la précédente. Une archive de test n’en lit aucun."""
        if not self.settings:return []
        before=max((r['ts'] for r in self.rows if r['kind']=='game' and r['ts']<row['ts']),default=0)
        return echanges.during(before,row['ts']+5)
    def follow(self):
        """Fait avancer les bilans demandés, même si une autre partie a commencé."""
        n=self.narrator
        if not n:return
        for uid in self.reviews:
            key=self.review_key(uid)
            if n.written.get(key):self.shelf.put(key,n.written[key])
        key=self.pending
        if not key or key[0]!='partie':return
        row=next((r for r in self.rows if r['id']==key[2]),None)
        turns=self.a.replay_for(key[2]) if row else []
        if not any(t['frames'] for t in turns):
            n.written[key]=None
            return
        n.wake()
        if n.status!='indisponible':n.want(key,lambda lines:revue.request(row,turns,self.advice(row)))
    def sheet(self,row):
        """Bilan d’une partie. Sans clic, seulement de quoi afficher le bouton."""
        uid=row['id']
        key=self.review_key(uid)
        out=dict({k:row.get(k) for k in ('id','event','ts','result')},asked=False)
        deep=self.saved(key,lambda:revue.involved(row,self.a.replay_for(uid))+row['deck'])
        if uid not in self.reviews and not deep:return out
        first,full=self.sheets.get((uid,self.rev)) or (None,False)
        if not first:
            turns=self.a.replay_for(uid)
            first,full=revue.base(row,turns),any(t['frames'] for t in turns)
            self.sheets={(uid,self.rev):(first,full)}
        n=self.narrator
        problem=''
        if not deep:
            if not full:problem='Lumen n’a pas gardé le détail de cette partie.'
            elif n and key in n.written:problem=n.reason or 'DeepSeek n’a pas donné de bilan assez fiable.'
            elif n and n.status=='indisponible' and self.overlay['ai']:problem=n.reason or 'DeepSeek est indisponible.'
        wait=bool(not deep and not problem and self.pending)
        return dict(out,asked=True,deep=bool(deep),wait=wait,problem=problem,retry=bool(problem and full),review=revue.show(first,deep))
    def analyse(self):
        """Clic sur « Analyser le deck ». Avant « Done », la demande est gardée."""
        found=self.deck()
        self.early=not found
        if found:
            self.order=found[1]
            if self.narrator:
                self.narrator.written.pop(self.guide_key(self.order),None)
                self.narrator.retry=0
        self.show()
        return True
    def brief(self):
        """Analyse du deck construit. Le guide calculé est immédiat, celui de DeepSeek le complète."""
        found=self.deck()
        if not found:
            s=self.tail.session
            return dict(ready=False,early=self.early) if s.done and s.pool and not self.a.playing else None
        event,ids=found
        try:pair=guide.colours(event,ids)
        except moteur.Down:return None
        if not pair:return None
        if self.early:self.order,self.early=ids,False
        key=self.guide_key(ids)
        first=guide.base(event,ids,pair)
        deep=self.saved(key,lambda:ids)
        n=self.narrator
        problem=''
        if not deep and self.pending==key:
            n.wake()
            if n.status!='indisponible':n.want(key,lambda lines:guide.request(event,ids,pair))
        if n and not deep and key in n.written:
            deep=n.written[key]
            if deep:self.shelf.put(key,deep)
            else:problem=n.reason or 'DeepSeek n’a pas donné d’analyse assez fiable.'
        elif n and not deep and self.order==ids and n.status=='indisponible':problem=n.reason or 'DeepSeek est indisponible.'
        return dict(ready=True,asked=bool(deep) or self.order==ids,deep=bool(deep),wait=self.pending==key,problem=problem,colors=commentaire.painted(pair),guide=guide.merge(first,deep))
    def bilan(self):
        """Bilan et tri du pool, jusqu’à la première partie jouée avec ce deck."""
        s=self.tail.session
        row=next((r for r in reversed(self.rows) if r['kind']=='draft' and r['id']==identity(s.uid)),None)
        played=row and any(r.get('draft')==row['id'] for r in self.rows)
        if not s.done or not s.pool or self.a.playing or played and self.tail.scene!='DeckBuilder':return None
        try:cards=construction.trim(tuple(s.pool),s.event)
        except moteur.Down:cards=None
        return dict(self.voice() or {},id=row['id'] if row else '',**(cards or {}))
    def live(self):
        s=self.tail.session
        self.follow()
        active=construit.live(self.a)
        brief=self.brief() if self.a.playing or s.done or not s.current else None
        if active and not self.tail.error:
            self.ctx=construit.chat_context(active)
            self.ctx.body+=self.guide(self.a.event,self.a.deck)
            if brief and brief['ready']:
                brief['now']=guide.reminders(brief['guide'],active[2],active[3])
                self.ctx.body+='\n\n'+guide.text(brief['guide'])
            return dict(mode='match',brief=brief,cube=isinstance(active[-1],cube.Hint),title=self.ctx.label,hint=asdict(active[4]) if len(active)>4 else None,tip=self.ctx.fallback,hand=active[2])
        if s.current and not s.done and not self.tail.error and not self.a.playing:
            d,r,ds=draft(s.pack,s.pool,s.event,s.packs,s.current)
            self.ctx=discussion.context(s,r,list(map(lookup,s.pool)),ds,d['tip'])
            self.ctx.body+=self.guide(s.event,s.pool,s.pack)
            if d['table']:self.ctx.body+='\nTable : '+' '.join(d['table'])
            return dict(mode='draft',reading=lecture.read(s.event,s.packs,s.picks,s.current),title=f'Booster {s.current[0]} · Choix {s.current[1]}',warning=s.warning or (moteur.SILENT if d['items'] and d['items'][0]['why']==moteur.OFF else ''),visible=self.tail.scene in ('','Draft'),order=incrustation.arrange(s.pack),**d)
        status=self.tail.error or ('Active les journaux détaillés dans Arena.' if s.disabled else '')
        batches=self.summary()['sessions'] if not self.a.playing else []
        latest=batches[0] if batches else None
        style=('Dernière session · '+str(len(latest['ids']))+' parties\n'+'\n'.join(latest['observations']+[latest['goal']])) if latest else 'Aucune session terminée à analyser.'
        self.ctx=discussion.Context('home','Attente','Analyse rétrospective. Aucun booster actif. '+self.report+'\n'+style,self.report,style,{},self.report)
        last=self.ladder[-1] if self.ladder else None
        recent=[{k:r.get(k) for k in ('kind','id','event','ts','result')} for r in self.rows[-3:]][::-1]
        if self.tail.session.done and self.tail.session.pool and not self.a.playing:
            pool=', '.join(lookup(n).en for n in self.tail.session.pool)
            self.ctx=discussion.Context('construction','Construction','Draft terminé. Propose 40 cartes avec terrains de base. Pool complet : '+pool,pool,pool,{},self.report)
            self.ctx.body+=self.guide(self.tail.session.event,self.tail.session.pool)
        # Le bouton suit la partie qui vient de finir, jusqu’au prochain draft.
        game=self.sheet(self.rows[-1]) if self.rows and self.rows[-1]['kind']=='game' and not self.a.playing else None
        return dict(mode='idle',game=game,brief=brief,bilan=self.bilan(),building=self.tail.scene=='DeckBuilder',recent=recent,title='Partie en cours' if self.a.playing else 'Prête à jouer',warning=status,
                    tip=latest['goal'] if latest else self.report.splitlines()[-1].removeprefix('Exercice · '),
                    record=ladder.result(self.ladder) if last else '',rank=ladder.rank_label(last['rank']) if last else '')
    def situation(self):
        """Tout ce qui est connu maintenant, préparé seulement quand une question part."""
        ctx=self.ctx
        if self.tail.error:return ctx
        if self.a.playing and self.a.number:
            seen=contexte.live(self.a)
            if not seen:return ctx
            extra=self.guide(self.a.event,self.a.deck)
            if brief:=self.brief():extra+='\n\n'+guide.text(brief['guide'])
            if self.current['mode']=='match':
                return replace(ctx,body=ctx.body.partition('\n')[0]+'\nRepère du moteur local, à vérifier : '+ctx.fallback+'\n'+seen+extra)
            tip='Pas de conseil local pour ce deck. Pose ta question à un assistant IA, qui reçoit tout le plateau visible.'
            return discussion.Context(self.a.mid,'Partie en cours','Partie en cours.\n'+seen+extra,tip,tip,{},self.report)
        s=self.tail.session
        if ctx.uid=='construction':
            return replace(ctx,body='Draft terminé. Propose 40 cartes, terrains de base compris, et donne les coupes. Pool complet · '+contexte.pool(s.pool)+self.guide(s.event,s.pool))
        if ctx.uid=='home' and (last:=next((r for r in reversed(self.rows) if r['kind']=='game'),None)):
            return replace(ctx,body=ctx.body+'\n\nDERNIÈRE PARTIE TERMINÉE\n'+contexte.game(last,self.a.replay_for(last['id'])))
        return ctx
    def drafted(self,row,index):
        """Draft terminé : le choix affiché, avec le pool d’alors, puis le pool final."""
        final=[n for r in row['picks'] for n in r[3]]
        text=''
        if isinstance(index,int) and 0<=index<len(row['picks']):
            b,p,pack,chosen=row['picks'][index]
            before=[n for r in row['picks'][:index] for n in r[3]]
            packs={(r[0],r[1]):r[2] for r in row['picks'][:index+1]}
            shown,ranked,data=draft(pack,before,row['event'],packs,(b,p))
            text='CHOIX AFFICHÉ\n'+discussion.context(SimpleNamespace(uid='',current=(b,p)),ranked,list(map(lookup,before)),data,shown['tip']).body
            text+='\nCarte prise : '+', '.join(contexte.english(n) for n in chosen)+'\n\n'
        return text+'POOL FINAL : '+contexte.listed(final,contexte.english)+'\n'+contexte.composition(list(map(lookup,final)))+self.guide(row['event'],final)
    def guide(self,event,pool,pack=()):
        text=archetypes.brief(event,[lookup(n) for n in pool],[lookup(n) for n in pack])
        return '\n\n'+text if text else ''
    def summary(self):
        if self.cache:return self.cache
        self.exercises=self.practice.exercises(self.rows)
        casts=habitudes.enrich(self.a,self.rows,self.exercises)
        self.twins=jumeau.predict(self.rows,self.exercises)
        batches=sessions.summaries(self.rows,self.exercises)
        for batch in batches:
            batch['twin']=jumeau.evaluate(batch['ids'],self.exercises,self.twins)
            batch['habits']=habitudes.report(batch['ids'],self.exercises,casts,self.twins)
        self.cache=dict(rows=self.rows,sessions=batches,report=self.report,topics=list(EXERCISES),types=TOPICS,count=len(self.exercises),
            attempts=self.a.db.execute('select count(*) from attempts').fetchone()[0],
            ladder=[dict(g,position=ladder.rank_label(g['rank'])) for g in self.ladder],
            groups=[dict(label=k,balance=ladder.result(v),status=ladder.status(v)) for k,v in ladder.groups(self.ladder)],
            suggestion=ladder.adjustment(self.ladder),version=self.version)
        return self.cache
    @property
    def locked(self):return self.members_only and not self.cloud.linked
    def call(self,op,d):
        if op=='cloud':return dict(self.cloud.status(),locked=self.locked)
        if self.locked and not (op=='window' and d.get('action')!='legacy'):
            # Sans compte, rien n’est montré. Le suivi continue : les parties jouées restent sur ce PC.
            return dict(mode='locked',beat=self.pulse.beat,gameKey=None,coachNotes=[],message=self.cloud.message)
        if op=='mode':return {k:bool(assistants.binary(k)) for k in assistants.NAMES}|{assistants.CLOUD:self.cloud.linked}
        if op=='warm':return self.cloud.warm()
        if op=='unlink':
            self.cloud.unlink()
            self.pulse.stir()
            return dict(self.cloud.status(),locked=self.locked)
        if op in ('live','coach_note'):
            game=f'{self.a.mid}/{self.a.number}' if self.current['mode']=='match' and self.a.playing else None
            if self.coach_game!=game:
                self.coach_game=game
                self.coach_messages=[]
            if op=='coach_note':
                text=d.get('text')
                if not game or d.get('game')!=game or not isinstance(text,str) or not 1<=len(text.strip())<=600:
                    raise ValueError('Conseil ou partie invalide')
                self.coach_messages.append(dict(id=time.time_ns()//1000,text=text.strip()))
                self.coach_messages=self.coach_messages[-30:]
                self.pulse.stir()
                return True
            return dict(self.current,beat=self.pulse.beat,gameKey=game,coachNotes=self.coach_messages,arenaCapture=bool(self.desktop and self.desktop.game),version=self.version,overlay=dict(self.overlay,ask=self.asking))
        if op=='overlay':
            if 'ask' in d:self.asking=bool(d['ask'])
            if set(d)-{'ask'}:self.adjust(d)
            self.pulse.stir()
            return dict(self.overlay,ask=self.asking)
        if op=='analyse':return self.analyse()
        if op=='summary':return self.summary()
        if op=='version':return self.version
        if op=='cards':
            return {str(n):dict(name=lookup(int(n)).name,en=lookup(int(n)).en,text=lookup(int(n)).text) for n in d['ids'][:300]}
        if op=='card':
            c=lookup(int(d['id']))
            return dict(name=c.name,en=c.en,text=c.text)
        if op=='chat':
            ctx=None if d.get('game') else self.situation()
            drafting=not d.get('game') and self.current['mode']=='draft'
            if d.get('game'):
                row=next(g for g in self.rows if g['id']==d['game'])
                review=debrief(row)
                drafting=row['kind']=='draft'
                if row['kind']=='game':
                    turns=self.a.replay_for(row['id'])
                    step=(d.get('turn',0),d.get('frame',0)) if turns else (None,None)
                    body=contexte.game(row,turns,*step)+self.guide(row['event'],row['deck'])
                else:body=self.drafted(row,d.get('pick'))
                ctx=discussion.Context(row['id'],'Analyse','Analyse rétrospective. '+review+'\n'+body,review,review,{},self.report)
            # DeepSeek voit l’écran dès qu’une partie ou un draft est en cours. Codex, sur demande.
            wanted=not d.get('game') and (d.get('provider')=='codex' and d.get('capture') or d.get('provider')==assistants.CLOUD and (self.a.playing or self.current['mode']=='draft'))
            try:image=self.desktop.capture_arena() if wanted and self.desktop else None
            except (ImportError,OSError):image=None
            return ctx,image,drafting
        if op=='window':
            if self.desktop:self.desktop.request(d['action'])
            return True
        if op=='training':
            self.summary()
            items=[x for x in self.exercises if (not d.get('kind') or x.kind==d['kind']) and (not d.get('games') or x.game in d['games'])]
            if d.get('twin'):items=[x for x in items if x.uid in self.twins]
            return [dict(uid=x.uid,frame=x.frame,kind=x.kind,turn=x.turn,question=x.question,options=x.options,opponent=x.opponent,proof=x.proof,aura=x.actor.get('card') if x.kind=='aura' else None) for x in self.practice.plan(items,self.rows)]
        if op=='answer':
            self.summary()
            x=next(x for x in self.exercises if x.uid==d['uid'])
            feedback=x.feedback(d['key'])
            twin=self.twins.get(x.uid)
            n=self.practice.record(x,d['key'],str(d['note'])[:2000])
            self.rev=None
            self.update()
            return dict(text=feedback,id=n,game=x.game,turn=x.turn,index=x.index,twin=twin)
        if op=='review':
            self.practice.revisit(int(d['id']),bool(d['flag']))
            return True
        row=next(g for g in self.rows if g['id']==d['id'])
        if op=='build' and row['kind']=='draft':
            try:return construction.build([n for r in row['picks'] for n in r[3]],row['event'])
            except moteur.Down:return None
        if op=='tag':
            with self.a.db:
                label=d['label'].strip()[:48]
                if label:self.a.db.execute('insert or replace into ladder_tags values(?,?)',(row['id'],label))
                else:self.a.db.execute('delete from ladder_tags where game=?',(row['id'],))
            self.rev=None
            self.update()
            return True
        if op=='note':
            if d['topic'] not in ['',*EXERCISES,'Choix assumé']:raise ValueError()
            self.a.mark(row['id'],d['topic'],str(d['note'])[:5000])
            self.update()
            return True
        if op=='bilan' and row['kind']=='game':return self.reviewed(row['id'])
        if op=='revue' and row['kind']=='game':return self.sheet(row)
        if op=='game':
            turns=self.a.replay_for(row['id'])
            for t in turns:t['choices']=alternatives(t)
            return dict(turns=turns,debrief=debrief(row),signals=signals(row))
        if op=='pick':
            i=int(d['index'])
            b,p,pack,chosen=row['picks'][i]
            pool=[n for r in row['picks'][:i] for n in r[3]]
            packs={(r[0],r[1]):r[2] for r in row['picks'][:i+1]}
            try:said=commentaire.after(row['event'],(b,p),pack,tuple(pool),chosen[0],packs,i) if len(chosen)==1 else None
            except moteur.Down:said=None
            return dict(draft(pack,pool,row['event'],packs,(b,p))[0],chosen=chosen,reaction=said)
        raise ValueError(op)

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def send(self,data,kind='application/json',code=200):
        if not isinstance(data,bytes):data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type',kind+'; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.headers.get('Host')!=URL[7:]:return self.send({},code=403)
        path=self.path.split('?')[0]
        files={'/':('studio.html','text/html'),'/direct':('studio.html','text/html'),'/studio.js':('studio.js','text/javascript'),'/studio.css':('studio.css','text/css'),'/lumen.svg':('lumen.svg','image/svg+xml'),'/sky.svg':('sky.svg','image/svg+xml')}
        files['/cube']=('cube.html','text/html')
        files['/analyse.svg']=('analyse.svg','image/svg+xml')
        if path not in files:return self.send({},code=404)
        file,mime=files[path]
        body=(ROOT/file).read_bytes()
        if path=='/cube':body=body.replace(b'<!--plans-->',archetypes.page().encode())
        if path=='/':body=body.replace(b'/lumen.svg',b'/analyse.svg')
        self.send(body,mime)
    def do_POST(self):
        if self.path!='/api' or self.headers.get('Host')!=URL[7:] or self.headers.get('Origin')!=URL or self.headers.get('X-Lumen')!='local':
            return self.send({},code=403)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=32768:return self.send({},code=400)
            d=json.loads(self.rfile.read(size))
            op=d.pop('op')
            if op=='link':
                # Appel réseau : il reste sur ce thread, hors de la boucle de suivi.
                try:self.server.cloud.link(str(d.get('link',''))[:300])
                except nuage.Refused as err:return self.send(dict(error=str(err)))
                self.server.cloud.update_engine()
                self.server.pulse.stir()
                return self.send(self.server.cloud.status())
            # L’attente reste sur ce thread : la boucle de suivi n’est jamais bloquée.
            if op=='live' and isinstance(d.get('seen'),int):self.server.pulse.wait(d['seen'])
            dest=queue.Queue()
            self.server.jobs.put((op,d,dest))
            ok,result=dest.get(timeout=15)
            if not ok:return self.send({},code=400)
            if op=='chat':
                if isinstance(result,dict):return self.send(dict(error=nuage.ACCOUNT))
                q=d['q'][:600]
                provider=d.get('provider','')
                history=d.get('history',[])[-2:]
                ctx,image,drafting=result
                if provider:
                    if provider not in assistants.PROVIDERS:return self.send({},code=400)
                    if d.get('capture') and provider=='codex' and not d.get('game') and not image:
                        return self.send(dict(error='Capture Arena indisponible. Garde la fenêtre Arena ouverte et réessaie.'))
                    ctx=replace(ctx,body=ctx.body[:nuage.CONTEXT if provider==assistants.CLOUD else assistants.CONTEXT])
                    shown=dict(image=image) if image else {}
                    start=time.monotonic()
                    try:result=self.server.cloud.ask(ctx.body,q,history,draft=drafting,**shown) if provider==assistants.CLOUD else assistants.answer(provider,ctx,q,history,**shown)
                    except Exception:result=assistants.Failure('Assistant inaccessible. Vérifie son installation et sa connexion. Aucun autre assistant sollicité.')
                    failed=isinstance(result,assistants.Failure)
                    echanges.record(provider,q,history,ctx.body,image,result,time.monotonic()-start,failed)
                    if failed:result=dict(error=result)
                else:result=discussion.instant(ctx,q) or discussion.answer(ctx,history,q)
            self.send(result)
        except (ConnectionError,TimeoutError):pass
        except Exception:self.send({},code=400)

def run(desktop=None):
    srv=ThreadingHTTPServer(('127.0.0.1',PORT),Handler)
    srv.jobs=queue.Queue()
    app=Studio(desktop=desktop)
    app.cloud.update_engine()
    srv.cloud=app.cloud
    srv.pulse=app.pulse
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    if desktop:desktop.begin()
    look=chores=0
    while True:
        now=time.monotonic()
        foreign=False
        if now>=chores:
            chores=now+.23
            if desktop and desktop.tick() is False:break
            foreign=app.rev[1]!=app.a.db.execute('pragma data_version').fetchone()[0]
        if now>=look or foreign:
            old=app.tail.offset
            if app.tail.poll() or old!=app.tail.offset or foreign:app.update()
            look=time.monotonic()+(ALERT if app.alert else CALM)
        app.tick()
        app.cloud.tick(app)
        try:op,d,out=srv.jobs.get(timeout=max(.001,min(.08,look-time.monotonic())))
        except queue.Empty:continue
        try:out.put((True,app.call(op,d)))
        except Exception:
            traceback.print_exc()
            out.put((False,None))
    srv.shutdown()
    srv.server_close()
    serveur.stop()
    moteur.engine.stop()
if __name__=='__main__':run()
