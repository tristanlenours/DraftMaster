"""Atelier personnel, accessible depuis l’overlay ou directement."""
import tkinter as tk
from exercices import Practice,TOPICS
from construit import profile
from vision import BG,MINT,TEXT,GOLD,DIM,PANEL,button,label,box,Viewer
from replay import name,describe_card
from coach import lookup

class Atelier:
    def __init__(self,parent,archive,game=None,selection=None):
        self.selection=selection
        self.practice=Practice(archive)
        self.archive=archive
        self.game=game
        self.parent=parent
        self.win=w=tk.Toplevel(parent)
        w.title('Lumen · Entraînement')
        w.attributes('-topmost',True)
        w.config(bg=BG,padx=22,pady=18)
        w.geometry(f'{min(1030,w.winfo_screenwidth()-60)}x{min(710,w.winfo_screenheight()-90)}+35+45')
        w.minsize(800,550)
        w.protocol('WM_DELETE_WINDOW',self.close)
        self.hidden=[]
        self.listener=None
        self.chat=None
        ancestor=parent
        while isinstance(ancestor,tk.Toplevel):
            if ancestor.winfo_viewable():
                ancestor.withdraw()
                self.hidden.append(ancestor)
            ancestor=ancestor.master
        self.home()
    def ladder(self):
        from classement import Dashboard
        from tracking import Tail,LOG
        if getattr(self.parent,'standalone',False) and not self.listener:self.listener=Tail(LOG,self.archive)
        Dashboard(self.win,self.archive,self.listener)
    def direct(self):
        from tracking import Tail,LOG
        from discussion import Chat
        from construit import live,chat_context
        if not self.chat:self.chat=Chat(self.win)
        self.clear()
        w=self.win
        w.minsize(360,285)
        w.geometry(f'385x425+{max(0,w.winfo_screenwidth()-410)}+95')
        w.title('Lumen · Azorius en direct')
        label(w,'✧  Azorius Auras   /   BO1',MINT,14).pack(anchor='w')
        bar=tk.Frame(w,bg=BG)
        bar.pack(side='bottom',fill='x',pady=(8,0))
        button(bar,'Exercices',self.home).pack(side='left')
        button(bar,'Ladder',self.ladder).pack(side='left',padx=3)
        ask=button(bar,'Discuter',self.chat.open)
        ask.pack(side='right')
        tip=box(w,10)
        tip.tag_config('head',font=('Segoe UI',12,'bold'),foreground=GOLD)
        tip.tag_config('window',font=('Segoe UI',12,'bold'),foreground=MINT)
        tip.tag_config('alert',font=('Segoe UI',12,'bold'),foreground='#ffb3a5')
        tip.pack(fill='both',expand=True,pady=(8,0))
        if not self.listener:self.listener=Tail(LOG,self.archive)
        self.last=False
        def listen():
            if not tip.winfo_exists():return
            self.listener.poll()
            current=live(self.archive) if not self.listener.error else None
            token=(current,self.listener.error)
            if token!=self.last:
                self.last=token
                tip.config(state='normal')
                tip.delete('1.0','end')
                if current:
                    ctx=chat_context(current)
                    self.chat.update(ctx)
                    if len(current)>4:
                        h=current[4]
                        tip.insert('end',f'T{current[1]}   ·   {h.label}\n','mint')
                        tip.insert('end',h.evidence+'\n'+h.detail+'\n\n','sub')
                        tag='alert' if h.focus.startswith(('Cible','Contre','Boost','Préserve','Sort de masse')) else 'window' if h.focus in ('Passe à l’offensive','Fenêtre de victoire') else 'head'
                        tip.insert('end',h.focus+'\n',tag)
                        tip.insert('end',h.tip+'\n\n')
                        tip.insert('end',h.watch,'sub')
                    else:
                        tip.insert('end','Main de départ\n\n','mint')
                        tip.insert('end',ctx.fallback)
                    ask.config(state='normal')
                else:
                    summary,_=profile(self.archive.rows())
                    stats=summary.splitlines()[1] if summary else ''
                    tip.insert('end',(self.listener.error or 'En attente · Historique')+'\n','mint')
                    tip.insert('end',stats+'\n\n','sub')
                    tip.insert('end','Prête pour la prochaine partie.\n','head')
                    tip.insert('end','Je guette les cartes révélées, les terrains dégagés et les cibles sur la pile.\n\n')
                    tip.insert('end','Le matchup reste une hypothèse. La main adverse est inconnue.','sub')
                    ask.config(state='disabled')
                tip.config(state='disabled')
                tip.yview_moveto(0)
            w.after(220,listen)
        listen()
    def close(self):
        for ancestor in reversed(self.hidden):ancestor.deiconify()
        self.win.destroy()
        if getattr(self.parent,'standalone',False):self.parent.destroy()
    def clear(self):
        for widget in self.win.winfo_children():widget.destroy()
    def home(self):
        if self.chat and self.chat.win:self.chat.close()
        self.clear()
        w=self.win
        w.title('Lumen · Entraînement')
        w.minsize(800,550)
        w.geometry(f'{min(1030,w.winfo_screenwidth()-60)}x{min(710,w.winfo_screenheight()-90)}+35+45')
        rows=self.archive.rows()
        self.rows=[r for r in rows if (not self.game or r['id']==self.game) and (self.selection is None or r['id'] in self.selection)]
        self.items=self.practice.exercises(self.rows)
        summary,self.uw=profile(self.rows)
        label(w,'✧  Lumen     /     Entraînement',MINT,19).pack(anchor='w',pady=8)
        label(w,f'{len(self.items)} décisions disponibles   ·   séries de 5 maximum',DIM).pack(anchor='w')
        if getattr(self.parent,'standalone',False):
            button(w,'Activer le coaching Azorius en direct',self.direct).pack(fill='x',pady=6)
        if not self.selection and not self.game:button(w,'Ladder · rang, matchups et ajustements',self.ladder).pack(fill='x',pady=3)
        if not self.items:
            label(w,'Il manque des décisions documentées pour cette sélection.',GOLD).pack(pady=25)
            return
        if summary:
            card=tk.Label(w,text=summary,justify='left',bg=PANEL,fg=TEXT,padx=16,pady=12,font=('Segoe UI',11),wraplength=730,anchor='w')
            card.pack(fill='x',pady=(18,5))
            button(w,'Jouer une série Azorius Auras   →',lambda:self.start('uw')).pack(fill='x')
        label(w,'Tes replays',GOLD,14).pack(anchor='w',pady=(20,6))
        button(w,'Série personnalisée   →',lambda:self.start('all')).pack(fill='x')
        bar=tk.Frame(w,bg=BG)
        bar.pack(fill='x',pady=8)
        for k,title in TOPICS.items():
            n=sum(x.kind==k for x in self.items)
            if n:button(bar,f'{title} · {n}',lambda v=k:self.start(v)).pack(side='left',expand=True,fill='x',padx=2)
        count=self.practice.db.execute('select count(*) from attempts').fetchone()[0]
        label(w,f'{count} réponses enregistrées sur ce PC',MINT).pack(anchor='w',pady=10)
        tk.Label(w,text='Les décisions à revoir passent en premier, puis les situations inédites. Tes bilans orientent le choix des thèmes. Aucun point pour avoir imité ton ancien choix.',wraplength=720,justify='left',bg=BG,fg=DIM,font=('Segoe UI',10)).pack(anchor='w')
    def start(self,mode):
        self.mode=mode
        allowed={g['id'] for g in self.uw}
        items=[x for x in self.items if mode=='all' or x.kind==mode or (mode=='uw' and x.game in allowed)]
        self.series=self.practice.plan(items,self.uw if mode=='uw' else self.rows)
        self.pos=0
        self.ask()
    def ask(self):
        self.clear()
        self.revealed=False
        self.choice=None
        x=self.current=self.series[self.pos]
        w=self.win
        top=tk.Frame(w,bg=BG)
        top.pack(fill='x')
        button(top,'Accueil',self.home).pack(side='right')
        label(top,f'✧   {self.pos+1} / {len(self.series)}     ·     {TOPICS[x.kind]}     ·     '+('Avant la partie' if x.kind=='open' else f'Tour {x.turn}'),MINT,15).pack(side='left')
        tk.Label(w,text=x.question,bg=BG,fg=TEXT,justify='left',wraplength=760,font=('Georgia',17)).pack(anchor='w',pady=14)
        body=tk.Frame(w,bg=BG)
        body.pack(fill='both',expand=True)
        for i in [0,1]:body.columnconfigure(i,weight=1,uniform='col')
        body.rowconfigure(0,weight=1)
        left=tk.Frame(body,bg=BG)
        left.grid(row=0,column=0,sticky='nsew',padx=(0,12))
        self.right=tk.Frame(body,bg=BG)
        self.right.grid(row=0,column=1,sticky='nsew')
        label(left,'Cartes visibles   ·   clique pour lire',DIM,10).pack(anchor='w')
        b=box(left,6)
        b.pack(fill='both',expand=True,pady=6)
        def add(n,text):
            tag='n'+str(n)
            b.insert('end',text+'\n',tag)
            b.tag_bind(tag,'<Button-1>',lambda e:self.card(n))
            b.tag_bind(tag,'<Enter>',lambda e:b.config(cursor='hand2'))
            b.tag_bind(tag,'<Leave>',lambda e:b.config(cursor='arrow'))
        if x.kind=='aura':add(x.actor['card'],'Aura · '+name(x.actor['card']))
        if x.kind!='open':
            for k,title in [('opp','Adversaire'),('me','Toi')]:
                b.insert('end',title+f"   ·   {x.frame['life'].get(k,'?')} PV\n",'opp' if k=='opp' else 'mint')
                side=[p for p in x.frame['board'] if p['side']==k]
                if not side:b.insert('end','Aucun permanent\n','sub')
                for p in sorted(side,key=lambda p:lookup(p['card']).land):add(p['card'],describe_card(p))
                b.insert('end','\n')
        b.insert('end','Ta main\n','gold')
        for n in x.frame['hand']:add(n,name(n)+'   ·   '+lookup(n).text.partition('\n')[0])
        b.config(state='disabled')
        right=self.right
        label(right,'Que ferais-tu aujourd’hui ?',GOLD).pack(anchor='w',pady=6)
        self.buttons={}
        self.submit=button(right,'Valider et découvrir la suite  →',self.reveal)
        self.submit.config(state='disabled')
        self.submit.pack(side='bottom',fill='x',pady=6)
        for key,text in x.options.items():
            btn=button(right,text,lambda k=key:self.pick(k))
            btn.config(anchor='w',wraplength=340)
            btn.pack(fill='x',pady=3)
            self.buttons[key]=btn
        label(right,'Ton raisonnement · facultatif',DIM,10).pack(anchor='w',pady=(14,4))
        self.note=box(right,3)
        self.note.config(cursor='xterm',insertbackground=TEXT)
        self.note.pack(fill='x')
    def card(self,n):
        c=lookup(n)
        w=tk.Toplevel(self.win)
        w.attributes('-topmost',True)
        w.title(c.name)
        w.geometry('410x290')
        b=box(w,8)
        b.pack(fill='both',expand=True)
        b.insert('end',c.name+'\n\n','mint')
        b.insert('end',c.text)
        b.config(state='disabled')
    def pick(self,key):
        if self.revealed:return
        self.choice=key
        for k,b in self.buttons.items():b.config(bg=MINT if k==key else '#284258',fg=BG if k==key else TEXT)
        self.submit.config(state='normal')
    def reveal(self):
        if self.revealed or self.choice is None:return
        x=self.current
        reason=self.note.get('1.0','end-1c').strip()
        feedback=x.feedback(self.choice)
        previous=self.practice.db.execute('select choice,reason from attempts where exercise=? order by id desc limit 1',(x.uid,)).fetchone()
        self.attempt=self.practice.record(x,self.choice,reason)
        self.revealed=True
        for child in self.right.winfo_children():child.destroy()
        label(self.right,'Retour de Lumen',GOLD,13).pack(anchor='w')
        line=tk.Frame(self.right,bg=BG)
        line.pack(side='bottom',fill='x',pady=4)
        self.flag=False
        self.star=button(line,'☆ À revoir',self.toggle)
        self.star.pack(side='left')
        button(line,'Replay',self.replay).pack(side='left',padx=4)
        button(line,'Suivant  →' if self.pos+1<len(self.series) else 'Terminer',self.next).pack(side='right')
        b=box(self.right,5)
        b.pack(fill='both',expand=True,pady=6)
        b.insert('end',feedback)
        if reason:b.insert('end','\n\nTon raisonnement · '+reason,'mint')
        if previous:b.insert('end','\n\nEssai précédent · '+' — '.join(v for v in previous if v),'sub')
        b.config(state='disabled')
    def toggle(self):
        self.flag=not self.flag
        self.practice.revisit(self.attempt,self.flag)
        self.star.config(text='★ À revoir' if self.flag else '☆ À revoir')
    def replay(self):
        if not self.revealed:return
        x=self.current
        row=next(r for r in self.rows if r['id']==x.game)
        turns=self.archive.replay_for(x.game)
        view=Viewer(self.win,row,turns)
        view.show(next(i for i,t in enumerate(turns) if t['no']==x.turn),x.index)
    def next(self):
        if not self.revealed:return
        for child in self.win.winfo_children():
            if isinstance(child,tk.Toplevel):child.destroy()
        self.pos+=1
        if self.pos==len(self.series):self.home()
        else:self.ask()

if __name__=='__main__':
    from parcours import Archive
    from tracking import LOG,Tail
    import ctypes
    ctypes.windll.user32.SetProcessDPIAware()
    root=tk.Tk()
    root.withdraw()
    root.standalone=True
    archive=Archive()
    for path in [LOG.with_name('Player-prev.log'),LOG]:Tail(path,archive).poll()
    import sys
    app=Atelier(root,archive)
    if "--coach" in sys.argv:app.direct()
    root.mainloop()
