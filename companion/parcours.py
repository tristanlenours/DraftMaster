"""Journal personnel. Ne conserve ni journal brut, ni identité, ni main adverse."""
import sqlite3,json,re,hashlib,time
from pathlib import Path
from collections import Counter
from datetime import datetime
from coach import lookup
import moteur
from extract import event
from discussion import Chat,Context
from replay import Replay,settle
from ladder import RankReader
from vigilance import Watch
from capture import Capture,Client
from cube import event as cube_event

PATH=Path.home()/'AppData/Local/Lumen-MTGA/parcours.sqlite3'
def key(s):return hashlib.sha256(s.encode()).hexdigest()[:32]
def day(t):return datetime.fromtimestamp(t).strftime('%d/%m/%Y')
def names(cards):return ', '.join(lookup(n).name for n in cards)
def dump(data):return json.dumps(data,separators=(',',':'),ensure_ascii=False)

class Archive:
    def __init__(self,path=PATH):
        self.capture=Capture(None if path==':memory:' else Path(path).with_name('parties'))
        if path!=':memory:':Path(path).parent.mkdir(parents=True,exist_ok=True)
        self.db=sqlite3.connect(path)
        self.db.execute('create table if not exists records(id text primary key, kind text, ts real, event text, body text)')
        self.db.execute('create table if not exists review(id text primary key, topic text, note text)')
        self.db.execute('create table if not exists replays(id text primary key, frames integer, body text)')
        self.ladder=RankReader(self.db)
        self.version=0
        self.reset(time.time())
    def reset(self,mtime):
        self.capture.save()
        self.capture.clear()
        self.client=Client()
        self.ladder.reset()
        self.stamp=mtime
        self.rooms={}
        self.mid=''
        self.deck=[]
        self.side=[]
        self.is_auras=False
        self.botid=''
        self.newgame()
    def newgame(self):
        self.replay=Replay()
        self.watch=Watch()
        self.seat=None
        self.playing=False
        self.event=''
        self.number=0
        self.turn=0
        self.objects={}
        self.zone=None
        self.hand=[]
        self.opening=[]
        self.actions={}
        self.first=None
        self.team=None
    @property
    def followed(self):
        """Parties où Lumen conseille en direct."""
        return self.is_auras or cube_event(self.event)
    def flush(self):
        if not self.db.in_transaction:return False
        self.db.commit()
        self.version+=1
        return True
    def save(self,uid,kind,ts,event,body):
        self.db.execute('insert into records values(?,?,?,?,?) on conflict(id) do update set event=excluded.event,body=excluded.body where records.body!=excluded.body',(uid,kind,ts,event,dump(body)))
    def draft(self,s):
        if not s.uid or not s.current or s.uid=='demo':return
        if s.bot:
            if not self.botid or (s.current in [(0,0),(1,1)] and len(s.packs)==1):
                self.botid=key(str((s.uid,next(iter(s.packs.values())))))
            uid=self.botid
        else:uid=key(s.uid)
        picks=[[b,n,list(cards),list(s.picks.get((b,n),()))] for (b,n),cards in sorted(s.packs.items())]
        old=self.db.execute('select body,event from records where id=?',(uid,)).fetchone()
        if old:
            prev=json.loads(old[0])
            if prev['done'] and not s.done:return
            prior={(r[0],r[1]):r for r in prev['picks']}
            prior.update({(r[0],r[1]):r for r in picks})
            picks=sorted(prior.values())
        self.save(uid,'draft',self.stamp,s.event or (old[1] if old else ''),dict(picks=picks,done=s.done))
    def feed(self,raw):
        try:
            if b'"constructedSeasonOrdinal"' in raw or b'"constructedRankInfo"' in raw:
                self.ladder.read(raw)
            if b'UnityCrossThreadLogger]' in raw:
                m=re.search(rb'Logger\](\d\d/\d\d/\d{4} \d\d:\d\d:\d\d)',raw)
                if m:self.stamp=datetime.strptime(m[1].decode(),'%d/%m/%Y %H:%M:%S').timestamp()
            if reply:=self.client.feed(raw):
                payload,ts=reply
                self.capture.add('client',payload,ts or self.stamp*1000)
                self.answer(payload)
                return
            if b'gameRoomConfig' not in raw and b'greToClientEvent' not in raw:return
            obj=json.loads(raw[raw.index(b'{'):])
            ts=int(obj.get('timestamp') or 0)/1000
            if not 1e9<ts<5e9:ts=self.stamp
            info=obj.get('matchGameRoomStateChangedEvent',{}).get('gameRoomInfo',{})
            if room:=info.get('gameRoomConfig'):
                self.seats(room['matchId'],room['reservedPlayers'])
                self.capture.room(info,ts*1000)
            messages=obj.get('greToClientEvent',{}).get('greToClientMessages',[])
            # L’archive brute passe avant l’interprétation, qui peut échouer sur un message inédit.
            for msg in messages:self.capture.gre(msg,ts*1000)
            for msg in messages:self.receive(msg,ts)
        except (ValueError,KeyError,TypeError,AttributeError,IndexError,OverflowError):return
    def seats(self,mid,players):
        self.rooms[mid]={p['systemSeatId']:(p.get('eventId',''),p.get('teamId')) for p in players}
    def receive(self,msg,ts):
        seats=msg.get('systemSeatIds',[])
        if len(seats)==1:
            self.message(msg,seats[0],ts)
            self.replay.ask(msg)
    def answer(self,payload):
        if self.number:self.replay.answer(payload)
    def message(self,msg,seat,ts):
        if 'connectResp' in msg:
            deck=msg['connectResp'].get('deckMessage',{})
            self.deck=list(map(int,deck.get('deckCards',[])))
            self.side=list(map(int,deck.get('sideboardCards',[])))
            from construit import azorius
            self.is_auras=azorius(self.deck)
        g=msg.get('gameStateMessage',{})
        if not g:
            if self.number and any(k in msg for k in ('declareAttackersReq','declareBlockersReq','actionsAvailableReq','mulliganReq','selectTargetsReq')):self.replay.feed(msg,seat)
            if self.playing:self.watch.feed(msg,seat,self.replay)
            return
        i=g.get('gameInfo',{})
        mid=i.get('matchID',self.mid)
        if not mid:return
        if mid!=self.mid:
            self.mid=mid
            self.newgame()
        number=i.get('gameNumber',self.number)
        if number and number!=self.number:
            self.newgame()
            self.number=number
        self.event=self.rooms.get(mid,{}).get(seat,('',None))[0]
        if i.get('stage')=='GameStage_GameOver' or i.get('matchState')=='MatchState_MatchComplete':self.playing=False
        elif i.get('gameNumber') and self.event:self.playing=True
        self.replay.feed(msg,seat)
        self.seat=seat
        if self.playing:self.watch.feed(msg,seat,self.replay)
        for p in g.get('players',[]):
            if p.get('systemSeatNumber')==seat:self.team=p.get('teamId')
        for x in g.get('gameObjects',[]):
            if x.get('grpId') and x.get('ownerSeatId')==seat:self.objects[x['instanceId']]=x['grpId']
        for z in g.get('zones',[]):
            if z.get('type')=='ZoneType_Hand' and z.get('ownerSeatId')==seat:
                self.zone=z['zoneId']
                self.hand=z.get('objectInstanceIds',[])
        t=g.get('turnInfo',{})
        self.turn=t.get('turnNumber',self.turn)
        if self.turn==1 and not self.first and t.get('activePlayer'):
            self.first=1 if t['activePlayer']==seat else 2
            if self.hand and all(n in self.objects for n in self.hand):
                self.opening=[self.objects[n] for n in self.hand]
        for a in g.get('annotations',[]):
            if 'AnnotationType_ZoneTransfer' not in a.get('type',[]) or not self.zone:continue
            fields={v['key']:(v.get('valueInt32') or v.get('valueString') or [None])[0] for v in a.get('details',[])}
            if fields.get('zone_src')!=self.zone or fields.get('category') not in ('PlayLand','CastSpell'):continue
            target=a['affectedIds'][0]
            self.actions.setdefault((target,fields['category']),[self.turn,fields['category'],self.objects.get(target,0)])
        if i.get('stage')!='GameStage_GameOver' or not number:return
        event,team=self.rooms.get(mid,{}).get(seat,('',None))
        team=team or self.team
        if not event or event.startswith('NPE_') or not team:return
        results=[r for r in i.get('results',[]) if r.get('scope')=='MatchScope_Game']
        if not results:return
        r=results[-1]
        if r.get('result')=='ResultType_Draw':outcome='N'
        elif r.get('result')=='ResultType_WinLoss' and r.get('winningTeamId'):outcome='V' if r['winningTeamId']==team else 'D'
        else:return
        uid=key(f'{mid}/{number}')
        self.ladder.finish(uid,event,outcome)
        turns=self.replay.turns
        if turns:
            if self.replay.openers and turns[0]['no']==1:
                turns[0]['openers']=self.replay.openers
            if self.replay.mulligans and turns[0]['no']==1:
                turns[0]['mulligans']=self.replay.mulligans
            settle(turns)
            count=sum(len(t['frames']) for t in turns)
            self.db.execute('insert into replays values(?,?,?) on conflict(id) do update set frames=excluded.frames,body=excluded.body where excluded.frames>replays.frames or (excluded.frames=replays.frames and excluded.body!=replays.body)',(uid,count,dump(turns)))
        # Abandon déclaré par Arena : le perdant a quitté la partie avant la fin.
        end=dict(end='abandon' if r.get('reason')=='ResultReason_Concede' else 'jouée') if r.get('reason') else {}
        old=self.db.execute('select body from records where id=?',(uid,)).fetchone()
        if old:
            past=json.loads(old[0])
            if len(past['actions'])>=len(self.actions):
                if end and 'end' not in past:self.save(uid,'game',ts,event,dict(past,**end))
                return
        self.save(uid,'game',ts,event,dict(result=outcome,turn=self.turn,first=self.first,hand=self.opening,actions=list(self.actions.values()),deck=self.deck,side=self.side,**end))
    def replay_for(self,uid):
        row=self.db.execute('select body from replays where id=?',(uid,)).fetchone()
        turns=json.loads(row[0]) if row else []
        for t in turns:
            for f in t['frames']:f['events']=[event(e) for e in f['events']]
        return turns
    def rows(self):
        data=[]
        for uid,kind,ts,event,body,topic,note in self.db.execute('select r.*,v.topic,v.note from records r left join review v on r.id=v.id order by ts'):
            data.append(dict(id=uid,kind=kind,ts=ts,event=event,topic=topic or '',note=note or '',**json.loads(body)))
        return data
    def mark(self,uid,topic,note):
        self.db.execute('insert or replace into review values(?,?,?)',(uid,topic,note))
        self.flush()

EXERCISES={
 'Mana':'Avant de garder, nomme les couleurs nécessaires aux deux premiers sorts et les terrains qui les fournissent.',
 'Départ':'Avant de garder, annonce ton jeu au deuxième tour et une alternative si tu ne pioches aucun terrain.',
 'Mulligan':'Compare la main à six cartes réalistes. Quel est ton plan si tes deux prochaines pioches sont des terrains ?',
 'Courbe':'Au début du troisième booster, compte les créatures jouables à deux manas ou moins avant de choisir un autre haut de courbe.',
 'Combat':'Avant les attaques, simule les deux meilleurs blocages adverses et recompte les blessures.',
 'Séquençage':'Avant de poser un terrain, vérifie les sorts que tu veux représenter pendant le tour adverse.',
 'Draft':'À chaque choix serré, nomme la carte qui sortirait de tes quarante pour faire place à ton pick.',
 'Interaction':'Avant de dépenser une réponse, demande-toi quelle menace plus dangereuse resterait sans solution.'
}
def picks(r):return [n for b,p,pack,chosen in r['picks'] for n in chosen]

def signals(r):
    if r['kind']=='draft':
        if not r['done']:return {}
        pool=list(map(lookup,picks(r)))
        try:pair,spells=moteur.colours(pool)
        except moteur.Down:return {}
        early=sum(c.creature and c.cmc<=2 for c in spells)
        if len(spells)>=20 and early<5:return {'Courbe':f'{early} créatures à 0–2 dans les couleurs dominantes du pool. Un plan contrôle peut le justifier.'}
        return {}
    hand=list(map(lookup,r['hand']))
    if not hand or not all(c.en for c in hand):return {}
    signals={}
    lands=[c for c in hand if c.land]
    if len(lands)<=1 or len(lands)>=5:signals['Mulligan']=f'{len(lands)} terrain(s) sur {len(hand)} cartes au début du premier tour.'
    sources=set(''.join(c.colors for c in lands))
    missing=[c.name for c in hand if not c.land and 0<c.cmc<=2 and set(c.colors)-sources]
    if missing:signals['Mana']='Couleur à vérifier en main initiale pour '+', '.join(missing)+'. Estimation par les couleurs des terrains.'
    if r['first'] and r['turn']>r['first']+2 and r['actions'] and not any(k=='CastSpell' and t<=r['first']+2 for t,k,n in r['actions']):
        signals['Départ']='Aucun sort depuis ta main observé avant la fin de ton deuxième tour. Garder une réponse ouverte peut être intentionnel.'
    return signals

def balance(games):
    count=Counter(g['result'] for g in games)
    return f"{count['V']} V · {count['D']} D"+(f" · {count['N']} N" if count['N'] else '')

def linked(rows):
    drafts=[r for r in rows if r['kind']=='draft' and r['done']]
    for game in rows:
        if game['kind']!='game':continue
        cards=Counter(game['deck']+game['side'])
        matches=[r for r in drafts if r['event']==game['event'] and picks(r) and Counter(picks(r))<=cards]
        if len(matches)==1:game['draft']=matches[0]['id']
    return rows

def report(rows):
    games=[r for r in rows if r['kind']=='game']
    drafts=[r for r in rows if r['kind']=='draft']
    lines=[f"{len(drafts)} draft{'s' if len(drafts)!=1 else ''} · {len(games)} partie{'s' if len(games)!=1 else ''} · {balance(games)}"]
    if len(games)>=10:
        lines.append('Par blocs de cinq parties, tous formats confondus : '+balance(games[-10:-5])+' → '+balance(games[-5:]))
    elif games:lines.append('Première comparaison après dix parties. Ne déduis pas ton niveau de quelques résultats.')
    if len(games)>=10:
        played=[g for g in games if g['hand'] and g['first'] and g['turn']>g['first']+2 and g['actions']]
        if len(played)>=10:
            counts=[sum('Départ' in signals(g) for g in group) for group in (played[-10:-5],played[-5:])]
            lines.append(f'Départs sans sort depuis la main à ton tour 2 inclus · {counts[0]}/5 → {counts[1]}/5')
    recent=rows[-30:]
    confirmed=Counter(r['topic'] for r in recent if r['topic'] in EXERCISES)
    observed=Counter(k for r in recent if not r['topic'] for k in signals(r))
    for title,counts in [('Erreurs que tu as identifiées',confirmed),('Situations à examiner, sans verdict',observed)]:
        if counts:lines.append(title+' (30 derniers bilans) · '+', '.join(f'{k} ×{v}' for k,v in counts.most_common()))
    top=confirmed.most_common(1) or observed.most_common(1)
    if top:
        topic,n=top[0]
        if confirmed and n>=2:lines.append('Point récurrent confirmé sur plusieurs bilans · '+topic)
        lines.append('Exercice · '+EXERCISES[topic])
    else:lines.append('Exercice · '+EXERCISES['Draft'])
    return '\n'.join(lines)

def describe(r,rows):
    lines=[]
    if r['kind']=='draft':
        pool=picks(r)
        games=[g for g in rows if g.get('draft')==r['id']]
        lines.append(f"{len(pool)} cartes · "+('draft terminé' if r['done'] else 'suivi partiel ou en cours')+f" · {len(games)} parties liées · {balance(games)}")
        lines.append('Choix enregistrés · compare avec les autres cartes disponibles.')
        for b,p,pack,chosen in r['picks']:
            rest=pack.copy()
            for n in chosen:
                if n in rest:rest.remove(n)
            lines.append(f"B{b} · P{p}   {names(chosen) or 'Choix inconnu'}"+('\nAutres options · '+names(rest) if rest else ''))
    else:
        start={1:'Tu commences',2:'Tu pioches en second'}.get(r['first'],'Début non observé')
        lines.append(start+' · '+('Pool du draft retrouvé' if r.get('draft') else 'Sans lien certain avec un draft'))
        lines.append('Main au premier tour\n'+(names(r['hand']) or 'Non observée'))
        lines.append('Depuis ta main · tours de table numérotés par Arena, adversaire compris\n'+'\n'.join(f"T{t}   "+('Terrain' if k=='PlayLand' else 'Sort')+' · '+lookup(n).name for t,k,n in r['actions']))
        lines.append('Deck observé à la connexion\n'+(names(r['deck']) or 'Non disponible'))
    return '\n\n'.join([*signals(r).values(),*lines])

def debrief(r):
    observations=signals(r)
    if r['kind']=='draft':
        pool=list(map(lookup,picks(r)))
        facts=f'{len(pool)} cartes choisies.'
        try:pair,spells=moteur.colours(pool)
        except moteur.Down:pass
        else:facts+=f' Dans tes couleurs dominantes, je compte {sum(c.creature for c in spells)} créatures et {sum(c.removal for c in spells)} réponses possibles, avant les coupes.'
    else:
        hand=list(map(lookup,r['hand']))
        lands=[c for c in hand if c.land]
        facts=('Terrains au départ · '+(', '.join(c.name for c in lands) or 'aucun')+'.') if hand else 'Main de départ inconnue.'
        spells=[(t,n) for t,k,n in r['actions'] if k=='CastSpell']
        if spells:
            t,n=spells[0]
            facts+=f" Premier sort observé depuis ta main au tour {t} de la partie · {lookup(n).name}."
        for c in hand:
            if not c.land and c.cmc<=2 and c.colors and set(c.colors)-set(''.join(l.colors for l in lands)):
                facts+=f" {c.name} coûte {c.text.splitlines()[0].split(' · ')[1] if ' · ' in c.text.splitlines()[0] else c.colors}."
    if r['topic']=='Choix assumé':return facts+' Tu as indiqué que ce choix était intentionnel. Que faudrait-il changer pour que tu décides autrement ?'
    topic=r['topic'] or next(iter(observations),'Draft' if r['kind']=='draft' else 'Séquençage')
    return facts+'\n\n'+('\n'.join(observations.values())+'\n' if observations else '')+'Pour la prochaine fois · '+EXERCISES[topic]

class Journal:
    def __init__(self,parent,archive):
        self.parent,self.archive=parent,archive
        self.coach=None
        self.win=None
        self.version=-1
        self.update()
    def update(self):
        if self.version==self.archive.version:return False
        self.rows=linked(self.archive.rows())
        self.version=self.archive.version
        self.summary=report(self.rows)
        if self.win:self.refresh()
        return True
    def open(self):
        import tkinter as tk
        if self.win:
            self.win.lift()
            return
        w=self.win=tk.Toplevel(self.parent)
        w.title('Lumen · Mon parcours')
        w.attributes('-topmost',True)
        w.geometry('850x680+60+50')
        w.minsize(680,540)
        bg='#131e2c'
        pane='#203345'
        mint='#96ecd3'
        gold='#ffd294'
        w.config(bg=bg,padx=16,pady=14)
        w.protocol('WM_DELETE_WINDOW',self.close)
        from atelier import Atelier
        tk.Button(w,text='✧  Exercices',command=lambda:Atelier(w,self.archive),bg=mint,bd=0,padx=12,pady=5).place(relx=1.0,x=-4,y=1,anchor='ne')
        tk.Label(w,text='Mon parcours',font=('Georgia',19),fg=mint,bg=bg).pack(anchor='w')
        self.info=tk.Label(w,bg=bg,fg=gold,justify='left',wraplength=790,font=('Segoe UI',10))
        self.info.pack(anchor='w',pady=8)
        body=tk.Frame(w,bg=bg)
        body.pack(fill='both',expand=True)
        left=tk.Frame(body,bg=bg)
        left.pack(side='left',fill='y',padx=(0,12))
        self.filter=tk.StringVar(value='Tout')
        self.menu=tk.OptionMenu(left,self.filter,'Tout',command=lambda _:self.refresh())
        self.menu.config(bg=pane,fg='white',highlightthickness=0)
        self.menu.pack(fill='x')
        self.items=tk.Listbox(left,width=32,font=('Segoe UI',10),bg=pane,fg='white',selectbackground='#37665e',highlightthickness=0,bd=0,exportselection=False)
        self.items.pack(fill='both',expand=True,pady=4)
        self.items.bind('<<ListboxSelect>>',self.select)
        right=tk.Frame(body,bg=bg)
        right.pack(fill='both',expand=True)
        self.title=tk.Label(right,bg=bg,fg=mint,font=('Segoe UI',11,'bold'))
        self.title.pack(anchor='w')
        bottom=tk.Frame(right,bg=bg)
        bottom.pack(side='bottom',fill='x')
        tk.Label(bottom,text='Mon bilan · indique une erreur seulement si tu la reconnais',bg=bg,fg=gold).pack(anchor='w')
        self.topic=tk.StringVar(value='À examiner')
        menu=tk.OptionMenu(bottom,self.topic,'À examiner','Choix assumé',*EXERCISES)
        menu.config(bg=pane,fg='white',highlightthickness=0)
        menu.pack(fill='x')
        self.note=tk.Text(bottom,height=3,bg=pane,fg='white',insertbackground='white',font=('Segoe UI',10),wrap='word')
        self.note.pack(fill='x',pady=4)
        self.commit=tk.Button(bottom,text='Enregistrer le bilan',command=self.save,bg=mint,bd=0,pady=5)
        self.commit.pack(fill='x')
        tk.Button(bottom,text='Revoir avec Lumen',command=self.discuss,bg=pane,fg=mint,bd=0,pady=5).pack(fill='x',pady=4)
        self.replay_button=tk.Button(bottom,text='Tour par tour',command=self.watch,bg=gold,bd=0,pady=5)
        self.text=tk.Text(right,wrap='word',font=('Segoe UI',10),bg=pane,fg='white',bd=0,padx=9,pady=9)
        bar=tk.Scrollbar(right,command=self.text.yview)
        bar.pack(side='right',fill='y')
        self.text.config(yscrollcommand=bar.set)
        self.text.pack(fill='both',expand=True,pady=6)
        self.selected=None
        self.unsaved={}
        self.refresh()
    def close(self):
        self.win.destroy()
        self.win=None
    def remember(self):
        if self.selected:self.unsaved[self.selected]=(self.topic.get(),self.note.get('1.0','end-1c'))
    def refresh(self):
        self.remember()
        menu=self.menu['menu']
        menu.delete(0,'end')
        for ev in ['Tout']+sorted({r['event'] for r in self.rows if r['event']}):
            menu.add_command(label=ev,command=lambda e=ev:self.change(e))
        self.visible=[r for r in reversed(self.rows) if self.filter.get() in ('Tout',r['event'])]
        self.info.config(text=report(self.visible[::-1]))
        self.items.delete(0,'end')
        index=0
        for i,r in enumerate(self.visible):
            if r['id']==self.selected:index=i
            label='Draft' if r['kind']=='draft' else {'V':'Victoire','D':'Défaite','N':'Nulle'}[r['result']]
            self.items.insert('end',datetime.fromtimestamp(r['ts']).strftime('%d/%m %H:%M')+'  '+label+'  '+r['topic'])
        if self.visible:
            self.items.selection_set(index)
            self.items.see(index)
            self.select()
        else:self.commit.config(state='disabled')
    def change(self,event):
        self.filter.set(event)
        self.refresh()
    def select(self,e=None):
        if not self.items.curselection():return
        self.remember()
        r=self.visible[self.items.curselection()[0]]
        self.selected=r['id']
        self.replay_button.pack_forget()
        if r['kind']=='game' and self.archive.db.execute('select 1 from replays where id=?',(self.selected,)).fetchone():
            self.replay_button.pack(fill='x')
        topic,note=self.unsaved.get(self.selected,(r['topic'],r['note']))
        self.topic.set(topic or 'À examiner')
        self.note.delete('1.0','end')
        self.note.insert('1.0',note)
        self.commit.config(state='normal',text='Enregistrer le bilan')
        self.title.config(text=day(r['ts'])+' · '+(r['event'] or 'Format inconnu'))
        self.text.config(state='normal')
        self.text.delete('1.0','end')
        self.text.insert('1.0',describe(r,self.rows))
        self.text.config(state='disabled')
    def watch(self):
        from vision import Viewer
        r=next(r for r in self.rows if r['id']==self.selected)
        turns=self.archive.replay_for(self.selected)
        if turns:
            self.viewer=Viewer(self.win,r,turns,self.archive)
    def discuss(self):
        if not self.selected:return
        if not self.coach:self.coach=Chat(self.parent)
        r=next(r for r in self.rows if r['id']==self.selected)
        label=day(r['ts'])+' · '+('Partie '+r['result'] if r['kind']=='game' else 'Draft')
        info=describe(r,self.rows)
        if r['kind']=='draft':
            info='Choix réalisés : '+names(picks(r))+'\n'+info[:700]
        if r['kind']=='game':
            info+='\nCoûts et textes des cartes de départ :\n'+'\n'.join(lookup(n).name+' '+lookup(n).text[:175] for n in r['hand'])
        prompt=('Analyse rétrospective. Aucun booster en direct. Ne propose pas de classement. '
                'W blanc, U bleu, B noir, R rouge, G vert. Une plaine de base donne seulement W, une montagne seulement R. '
                'Un mulligan remplace la main entière. Ne prétends pas connaître les pioches ou les motivations. '
                'Distingue les faits des hypothèses. Une défaite ou une main lente ne prouve aucune erreur. '
                'Les tours incluent les tours adverses. Les actions ne couvrent que les sorts et terrains depuis la main. '
                'Ne suppose rien du plateau adverse. Donne un exercice concret.\n'+label+'\n'+info+
                '\nBilan personnel : '+self.topic.get()+' '+self.note.get('1.0','end-1c')[:500]+'\n'+self.summary)
        self.coach.update(Context(r['id'],label,prompt,info[:600],info[:600],{},self.summary))
        self.coach.open()
        if not self.coach.entries:
            self.coach.entries.append(('Bilan du journal · '+label,debrief(r)))
            self.coach.paint()
    def save(self):
        self.remember()
        topic,note=self.unsaved[self.selected]
        self.archive.mark(self.selected,'' if topic=='À examiner' else topic,note)
        self.update()
        self.commit.config(text='Bilan enregistré ✓')
