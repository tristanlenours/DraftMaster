"""Lumen pour Windows · fenêtre indépendante de MTGA."""
import ctypes,json,sys,tkinter as tk
from pathlib import Path
import commentaire,discussion,lands,webbrowser,construit
from atelier import Atelier
from tracking import Session,Tail,LOG
from parcours import Archive,Journal
from coach import lookup,recommend,NAMES

HERE=Path(__file__).parent
BG='#131e2c'
PANEL='#203345'
MINT='#96ecd3'
GOLD='#ffd294'
TEXT='#f2f5f9'
DIM='#b2c5d5'
PREF=Path.home()/'AppData/Local/Lumen-MTGA/position.json'

def demo_session(i):
    rows=json.loads((HERE/'draft.js').read_text(encoding='utf8').split('=',1)[1])['rows']
    s=Session(uid='demo',event='CubeDraft_Powered_20261215')
    for j,r in enumerate(rows[:i+1]):
        k=j//15+1,j%15+1
        s.offer('demo',k,tuple(r['pack']))
        if j<i:s.picks[k]=(r['pick'],)
    return s

class Overlay:
    def __init__(self,root,tail=None,demo=None):
        self.root=root
        archive=Archive() if tail is None else (tail.archive or Archive(':memory:'))
        if tail is None:
            Tail(LOG.with_name('Player-prev.log'),archive).poll()
        self.tail=tail or Tail(archive=archive)
        self.journal=Journal(root,archive)
        self.demo=demo
        self.folded=False
        self.view='top'
        self.detail=None
        root.title('Lumen · MTGA')
        root.overrideredirect(True)
        root.attributes('-topmost',True)
        root.configure(bg='#456075',padx=1,pady=1)
        self.width=350
        self.x,self.y=max(0,root.winfo_screenwidth()-self.width-24),86
        try:
            x,y=json.loads(PREF.read_text())
            if 0<=x<=root.winfo_screenwidth()-self.width and 0<=y<root.winfo_screenheight()-80:self.x,self.y=int(x),int(y)
        except (OSError,ValueError,TypeError):pass
        self.bar=tk.Frame(root,bg=PANEL)
        self.bar.pack(fill='x')
        self.title=self.label(self.bar,'✧  Lumen',MINT,11,True)
        self.title.pack(side='left',padx=9,pady=6)
        for w in (self.bar,self.title):
            w.configure(cursor='fleur')
            w.bind('<ButtonPress-1>',self.press)
            w.bind('<B1-Motion>',self.drag)
            w.bind('<ButtonRelease-1>',self.save)
        self.btn(self.bar,'×',root.destroy).pack(side='right')
        self.fold=self.btn(self.bar,'–',self.toggle)
        self.fold.pack(side='right')
        self.body=tk.Frame(root,bg=BG,padx=12,pady=9)
        self.body.pack(fill='both',expand=True)
        self.chat=discussion.Chat(root)
        self.snapshot=None
        self.tick()
        self.draw()

    def press(self,e):self.offset=(e.x_root-self.x,e.y_root-self.y)
    def drag(self,e):
        self.x=max(0,min(self.root.winfo_screenwidth()-self.width,e.x_root-self.offset[0]))
        self.y=max(0,min(self.root.winfo_screenheight()-self.root.winfo_height(),e.y_root-self.offset[1]))
        self.root.geometry(f'+{self.x}+{self.y}')
    def save(self,e):
        try:
            PREF.parent.mkdir(parents=True,exist_ok=True)
            PREF.write_text(json.dumps([self.x,self.y]))
        except OSError:pass

    def label(self,parent,text,color=TEXT,size=10,bold=False):
        return tk.Label(parent,bg=parent['bg'],fg=color,text=text,font=('Segoe UI',size,'bold' if bold else 'normal'),anchor='w',justify='left',wraplength=self.width-38)
    def btn(self,parent,text,fn):
        return tk.Button(parent,text=text,command=fn,bg=PANEL,fg=TEXT,activebackground='#32536a',activeforeground=MINT,font=('Segoe UI',10),bd=0,padx=8,pady=3,cursor='hand2')
    def line(self,*args):
        self.label(self.body,*args).pack(fill='x',pady=2)
    def toggle(self):
        self.folded=not self.folded
        self.fold.config(text='+' if self.folded else '–')
        if self.folded:self.body.pack_forget()
        else:self.body.pack(fill='both',expand=True)
        self.draw()
    def tick(self):
        try:
            changed=self.tail.poll()
            updated=self.journal.update()
            snapshot=construit.live(self.journal.archive)
            if snapshot!=self.snapshot:
                self.snapshot=snapshot
                updated=True
            if changed and (self.demo is None or self.tail.session.pack):
                self.demo=None
                self.show('top')
            elif updated:self.draw()
        finally:self.root.after(350,self.tick)
    def show(self,view,detail=None):
        self.view,self.detail=view,detail
        self.draw()
    def simulate(self,i):
        self.demo=i
        self.show('top')
    def scroll(self,text):
        box=tk.Text(self.body,wrap='word',height=12,bg=PANEL,fg=TEXT,font=('Segoe UI',10),bd=0,padx=6,pady=5)
        bar=tk.Scrollbar(self.body,command=box.yview)
        box.configure(yscrollcommand=bar.set)
        box.insert('1.0',text)
        box.config(state='disabled')
        bar.pack(side='right',fill='y')
        box.pack(fill='both',expand=True)
    def draw(self):
        for w in self.body.winfo_children():w.destroy()
        s=self.tail.session if self.demo is None else demo_session(self.demo)
        pool=list(map(lookup,s.pool))
        dataset=lands.load(lands.event_key(s.event))
        ranked,stats=recommend(list(map(lookup,s.pack)),pool,dataset)
        tip=commentaire.before(s.event,s.current,s.pack,s.pool,s.packs)['text'] if ranked else 'Aucun booster ouvert. Ne propose aucune carte absente du pool.'
        self.journal.update()
        ctx=discussion.context(s,ranked,pool,dataset,tip)
        if self.demo is None:
            ctx.progress=self.journal.summary
            ctx.body+='\nHistorique personnel, signaux à vérifier : '+ctx.progress
        if self.demo is None and self.snapshot:ctx=construit.chat_context(self.snapshot)
        self.chat.update(ctx)
        self.btn(self.body,'Mon parcours  ›',self.journal.open).pack(side='bottom',fill='x',pady=(6,0))
        def with_stats(c,why,detail=False):
            return why+('\n'+dataset.describe(c,detail) if dataset else '')
        pair,early,creatures,answers=stats
        status='DIRECT' if self.demo is None else 'DÉMO'
        if s.current:status+=f'   B{s.current[0]} · P{s.current[1]}'
        self.title.config(text='✧  Lumen    '+status,fg=MINT if self.demo is None else GOLD)
        if self.demo is not None:
            row=tk.Frame(self.body,bg=BG)
            row.pack(fill='x')
            self.btn(row,'‹',lambda:self.simulate(max(0,self.demo-1))).pack(side='left')
            self.btn(row,'Suivant ›',lambda:self.simulate(min(44,self.demo+1))).pack(side='left',padx=4)
            self.btn(row,'Quitter la démo',lambda:self.simulate(None)).pack(side='right')
        if self.snapshot and self.demo is None and not self.tail.error:
            self.title.config(text='✧  '+ctx.label)
            self.line('Historique · Azorius Auras',MINT,11,True)
            if len(self.snapshot)>4:
                hint=self.snapshot[4]
                self.line(hint.label,MINT,10,True)
                self.line(hint.evidence,DIM,9)
                self.line(hint.detail,DIM,9)
                self.line(hint.focus,GOLD,11,True)
                self.line(hint.tip,TEXT)
                self.line(hint.watch,DIM,9)
            else:self.line(ctx.fallback,GOLD)
            self.btn(self.body,'Discuter de ce tour',self.chat.open).pack(fill='x',pady=4)
            self.btn(self.body,'Exercices',lambda:Atelier(self.root,self.journal.archive)).pack(fill='x')
            self.root.update_idletasks()
            h=min(self.root.winfo_screenheight(),self.root.winfo_reqheight())
            self.y=min(self.y,self.root.winfo_screenheight()-h)
            self.root.geometry(f'{self.width}x{h}+{self.x}+{self.y}')
            return
        if self.tail.error and self.demo is None:self.line(self.tail.error,GOLD)
        elif s.disabled:self.line('Active les journaux détaillés dans Arena.',GOLD)
        elif not s.current or s.done:
            if s.done:self.line(f'Bravo, draft terminé ! {len(pool)} cartes suivies.',MINT,11,True)
            else:
                self.line('Prête pour ton prochain draft.',TEXT,11,True)
                self.line('Journal Arena détecté. J’attends le premier booster.',DIM)
            if self.journal.rows:
                self.line(self.journal.summary.splitlines()[0],MINT,10,True)
                self.line(self.journal.summary.splitlines()[-1],GOLD,9)
            self.btn(self.body,'✧  Exercices et construit',lambda:Atelier(self.root,self.journal.archive)).pack(fill='x',pady=3)
            self.btn(self.body,'Discuter avec Lumen',self.chat.open).pack(fill='x',pady=3)
            self.btn(self.body,'Essayer sur le draft enregistré',lambda:self.simulate(0)).pack(fill='x',pady=6)
        else:
            source=self.label(self.body,'17Lands · '+(dataset.title if dataset else 'aucune archive associée'),MINT,9)
            source.config(cursor='hand2')
            source.pack(fill='x')
            source.bind('<Button-1>',lambda e:webbrowser.open('https://www.17lands.com/public_datasets'))
            if self.demo is None and 'Point récurrent confirmé' in self.journal.summary:
                self.line(self.journal.summary.splitlines()[-1],MINT,9)
            if s.warning:self.line(s.warning,GOLD,9)
            if s.bot:self.line('Draft contre bots · expérimental',GOLD,9)
            if any(not c.en for c in pool) or any(not c.en for c,_,_ in ranked):self.line('Cartes inconnues · estimation partielle',GOLD,9)
            self.line(f'{len(pool)} picks   ·   '+(' / '.join(NAMES[k] for k in pair) or 'Couleurs ouvertes'),GOLD,10,True)
            self.line(f'En couleurs · {creatures} créatures dont {early} à 0–2 · {answers} réponses',DIM,9)
            row=tk.Frame(self.body,bg=BG)
            row.pack(fill='x',pady=5)
            for key,title in [('top','Conseil'),('pack','Booster'),('pool','Pool'),('talk','Discuter')]:
                b=self.btn(row,title,lambda k=key:self.chat.open() if k=='talk' else self.show(k))
                b.config(fg=MINT if key==self.view else TEXT)
                b.pack(side='left',fill='x',expand=True,padx=1)
            if self.detail:
                self.line(self.detail.name,MINT,11,True)
                info=''
                if dataset:
                    info=dataset.describe(self.detail,True)+'\nGIH = victoires par occurrence en main initiale ou piochée. Effet sur le score local, en points.\n\n'
                self.scroll(info+(self.detail.text or 'Texte indisponible'))
            elif self.view=='pool':
                self.scroll('\n'.join(f'{i+1}. {c.name}' for i,c in enumerate(pool)) or 'Aucun choix pour le moment.')
            elif self.view=='pack':
                self.scroll('\n\n'.join(f'{i+1}. {c.name}\n{with_stats(c,why,True)}' for i,(c,v,why) in enumerate(ranked)) or 'En attente du prochain booster.')
            elif ranked:
                for i,(c,v,why) in enumerate(ranked[:3]):
                    b=self.btn(self.body,f'{i+1}   {c.name}',lambda x=c:self.show('top',x))
                    b.config(anchor='w',wraplength=self.width-60,justify='left',fg=MINT if i==0 else TEXT,font=('Segoe UI',10,'bold'))
                    b.pack(fill='x',pady=(5,0))
                    self.line(with_stats(c,why),DIM,9)
                self.line(tip,GOLD)
                self.line('GIH · victoires en main ou piochée · clic pour détails' if dataset else 'Estimation locale · clic pour lire la carte',DIM,8)
            else:
                if pool:self.line('Dernier choix · '+pool[-1].name,MINT)
                self.line('En attente du prochain booster…',DIM)
        self.root.update_idletasks()
        h=min(self.root.winfo_screenheight(),self.root.winfo_reqheight())
        self.y=min(self.y,self.root.winfo_screenheight()-h)
        self.root.geometry(f'{self.width}x{h}+{self.x}+{self.y}')

if __name__=='__main__':
    ctypes.windll.user32.SetProcessDPIAware()
    root=tk.Tk()
    app=Overlay(root,demo=0 if '--demo' in sys.argv else None)
    root.mainloop()
