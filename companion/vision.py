"""Visionneuse de partie terminée."""
import tkinter as tk
from replay import name,describe_card,alternatives
from discussion import Chat,Context
from coach import lookup

BG='#101b29'
PANEL='#1c2d40'
TEXT='#edf4fa'
MINT='#95ead4'
GOLD='#ffd296'
ROSE='#ffb3a5'
DIM='#a6bbce'
PHASE={'Beginning':'Début','Main1':'Avant combat','Combat':'Combat','Main2':'Après combat','Ending':'Fin'}

def button(parent,title,fn):
    return tk.Button(parent,text=title,command=fn,bg='#284258',fg=TEXT,activebackground=MINT,bd=0,padx=10,pady=6,cursor='hand2',font=('Segoe UI',10))
def label(parent,title,color=MINT,size=11):
    return tk.Label(parent,text=title,bg=BG,fg=color,font=('Segoe UI',size,'bold'),anchor='w')

def box(parent,height):
    b=tk.Text(parent,bg=PANEL,fg=TEXT,relief='flat',height=height,width=1,wrap='word',font=('Segoe UI',10),cursor='arrow',padx=10,pady=6,spacing3=3)
    for k,color in [('gold',GOLD),('sub',DIM),('mint',MINT),('opp',ROSE)]:
        b.tag_config(k,foreground=color)
    return b

class Viewer:
    def __init__(self,parent,game,turns,archive=None):
        self.game=game
        self.turns=turns
        self.t=self.f=0
        self.chat=None
        self.keys=[(i,j,msg) for i,t in enumerate(turns) for j,msg in alternatives(t)]
        w=self.win=tk.Toplevel(parent)
        w.title('Lumen · Tour par tour')
        w.attributes('-topmost',True)
        w.config(bg=BG,padx=15,pady=12)
        w.geometry(f'{min(1060,w.winfo_screenwidth()-60)}x{min(740,w.winfo_screenheight()-100)}+25+35')
        w.minsize(790,545)
        nav=tk.Frame(w,bg=BG)
        nav.pack(fill='x',pady=(0,8))
        self.head=label(nav,'',MINT,15)
        self.head.pack(side='left')
        button(nav,'Discuter de cet instant',self.discuss).pack(side='right')
        if archive:
            from atelier import Atelier
            button(nav,'Exercices',lambda:Atelier(w,archive,game['id'])).pack(side='right',padx=3)
        self.next=button(nav,f'Décision suivante  ›  ({len(self.keys)})',self.jump)
        self.next.pack(side='right',padx=8)
        if not self.keys:self.next.config(state='disabled')
        bottom=tk.Frame(w,bg=BG)
        bottom.pack(side='bottom',fill='x',pady=(8,0))
        self.coach=box(bottom,4)
        self.coach.pack(fill='x')
        panel=tk.Frame(w,bg=BG)
        panel.pack(fill='both',expand=True)
        sidebar=tk.Frame(panel,bg=BG)
        sidebar.pack(side='left',fill='y',padx=(0,12))
        label(sidebar,'Tours   ·   ✧ choix',GOLD).pack(fill='x')
        self.list=tk.Listbox(sidebar,width=17,exportselection=False,bg=PANEL,fg=TEXT,selectbackground='#336257',font=('Segoe UI',11),bd=0,highlightthickness=0)
        self.list.pack(fill='y',expand=True)
        for i,t in enumerate(turns):
            who={True:'Toi',False:'Adversaire',None:'?'}[t['me']]
            self.list.insert('end',f" {t['no']:02}  {who}"+('  ✧' if any(k[0]==i for k in self.keys) else ''))
        self.list.bind('<<ListboxSelect>>',self.select)
        right=tk.Frame(panel,bg=BG)
        right.pack(side='right',fill='y',padx=(12,0))
        label(right,'Fil du tour',GOLD).pack(fill='x')
        self.steps=tk.Listbox(right,width=32,exportselection=False,bg=PANEL,fg=TEXT,selectbackground='#336257',font=('Segoe UI',10),bd=0,highlightthickness=0)
        self.steps.pack(fill='y',expand=True)
        scroll=tk.Scrollbar(right,orient='horizontal',command=self.steps.xview)
        scroll.pack(fill='x')
        self.steps.configure(xscrollcommand=scroll.set)
        self.steps.bind('<<ListboxSelect>>',self.select_frame)
        self.area=tk.Frame(panel,bg=BG)
        self.area.pack(fill='both',expand=True)
        self.area.columnconfigure(0,weight=1)
        self.titles={}
        self.zones={}
        for i,(k,title,col) in enumerate([('opp','Adversaire',ROSE),('me','Ton champ de bataille',MINT),('hand','Ta main',GOLD)]):
            self.titles[k]=label(self.area,title,col)
            self.titles[k].grid(row=i*2,column=0,sticky='ew')
            self.area.rowconfigure(i*2+1,weight=2 if i!=2 else 1)
            self.zones[k]=box(self.area,2)
            self.zones[k].grid(row=i*2+1,column=0,sticky='nsew')
        bar=tk.Frame(self.area,bg=BG)
        bar.grid(row=6,column=0,sticky='ew',pady=(6,0))
        button(bar,'‹',lambda:self.step(-1)).pack(side='left')
        button(bar,'›',lambda:self.step(1)).pack(side='right')
        self.position=label(bar,'',DIM,10)
        self.position.pack(side='left',padx=8)
        w.bind('<Left>',lambda e:self.step(-1))
        w.bind('<Right>',lambda e:self.step(1))
        self.show(0,0)
    def jump(self):
        i,j,_=next((k for k in self.keys if k[:2]>(self.t,self.f)),self.keys[0])
        self.show(i,j)
    def select(self,e):
        if self.list.curselection():self.show(self.list.curselection()[0],0)
    def select_frame(self,e):
        if self.steps.curselection():self.show(self.t,self.steps.curselection()[0])
    def step(self,d):
        i,j=self.t,self.f+d
        if j<0 and i:i-=1;j=len(self.turns[i]['frames'])-1
        if j>=len(self.turns[i]['frames']) and i+1<len(self.turns):i+=1;j=0
        if 0<=j<len(self.turns[i]['frames']):self.show(i,j)
    def card_info(self,n):
        c=lookup(n)
        w=tk.Toplevel(self.win)
        w.title(c.name)
        w.attributes('-topmost',True)
        w.geometry('410x315')
        b=box(w,10)
        b.pack(fill='both',expand=True)
        b.insert('end',c.name+'\n\n','mint')
        b.insert('end',c.text+'\n\nTexte de la base locale, face principale.','sub')
        b.config(state='disabled')
    def show(self,i,j):
        rebuild=i!=self.t or not self.steps.size()
        self.t,self.f=i,j
        t=self.turns[i]
        frames=t['frames']
        f=frames[j]
        self.head.config(text=f"Tour {t['no']}   ·   "+self.game['event'])
        if rebuild:
            self.steps.delete(0,'end')
            for index,u in enumerate(frames):
                changes=[]
                if index:
                    old={p['id']:p for p in frames[index-1]['board']}
                    new={p['id']:p for p in u['board']}
                    changes+=['+ '+name(new[n]['card']) for n in new.keys()-old.keys()]
                    changes+=['− '+name(old[n]['card']) for n in old.keys()-new.keys()]
                    changes+=[describe_card(p) for n,p in new.items() if n in old and old[n]!=p]
                desc=' · '.join(u['events'] or changes) or PHASE.get(u['phase'],'État observé')
                mark=any(k[:2]==(i,index) for k in self.keys)
                self.steps.insert('end',('✧ ' if mark else '  ')+desc)
                if mark:self.steps.itemconfig(index,fg=GOLD)
        for widget,index in [(self.list,i),(self.steps,j)]:
            widget.selection_clear(0,'end')
            widget.selection_set(index)
            widget.see(index)
        self.position.config(text=f"{j+1} / {len(frames)}   ·   {PHASE.get(f['phase'],'Phase inconnue')}   ·   clic sur une carte")
        self.notes=[]
        for k,b in self.zones.items():
            b.config(state='normal')
            b.delete('1.0','end')
            if k=='hand':
                title='Ta main'
                cards=[(n,name(n),False) for n in f['hand']]
                known=f['handKnown']
            else:
                title=('Toi' if k=='me' else 'Adversaire')+f"   ·   {f['life'].get(k,'?')} PV"
                permanents=[p for p in f['board'] if p['side']==k]
                cards=[(p['card'],describe_card(p),p['tapped']) for p in sorted(permanents,key=lambda x:lookup(x['card']).land)]
                known=f['known']
            self.titles[k].config(text=title+f'    ({len(cards)})')
            self.notes.append(title+' : '+', '.join(c[1] for c in cards))
            if not cards:b.insert('end','Vide' if known else 'Non observé','sub')
            for idx,(n,txt,tapped) in enumerate(cards):
                tag='card'+str(idx)
                if idx:b.insert('end','    •    ' if k=='hand' else '\n','sub')
                b.insert('end',txt,(tag,'sub' if tapped else 'mint' if k=='me' else 'opp' if k=='opp' else 'gold'))
                b.tag_bind(tag,'<Button-1>',lambda e,num=n:self.card_info(num))
                b.tag_bind(tag,'<Enter>',lambda e:e.widget.config(cursor='hand2'))
                b.tag_bind(tag,'<Leave>',lambda e:e.widget.config(cursor='arrow'))
            b.config(state='disabled')
            b.yview_moveto(0)
        self.explain=' '.join(s for a,b,s in self.keys if (a,b)==(i,j))
        self.coach.config(state='normal')
        self.coach.delete('1.0','end')
        self.coach.insert('end',' · '.join(f['events']) or self.steps.get(j).strip(' ✧'),'mint')
        self.coach.insert('end','\n'+(self.explain or 'Aucune alternative établie à cet instant. ✧ indique les décisions à examiner.'),'gold')
        self.coach.config(state='disabled')
        if self.chat and self.chat.win:self.prepare()
    def prepare(self):
        t=self.turns[self.t]
        label=f"Tour {t['no']} · étape {self.f+1}"
        events=[e for f in t['frames'][:self.f+1] for e in f['events']]
        context='Analyse rétrospective. '+label+('. Ton tour.' if t['me'] else '. Tour adverse.')+'\n'+'\n'.join(self.notes+events+[self.explain])
        f=t['frames'][self.f]
        ids=list(dict.fromkeys([p['card'] for p in f['board']]+f['hand']))
        for n in sorted(ids,key=lambda n:name(n) not in self.explain)[:16]:
            if n and not lookup(n).land:context+='\n'+name(n)+' · '+lookup(n).text[:300]
        context+='\nLes actions alternatives sont des hypothèses. Ne suppose pas la main adverse, le mana disponible ou le résultat.'
        self.chat.update(Context(f"{self.game['id']}/{self.t}/{self.f}",label,context,self.explain,self.explain,{},''))
        if not self.chat.entries:
            self.chat.entries.append(('Lumen · '+label,self.explain or 'Quelle décision veux-tu examiner à cet instant ?'))
            if self.chat.win:self.chat.paint()
    def discuss(self):
        if not self.chat:self.chat=Chat(self.win)
        self.prepare()
        self.chat.open()
