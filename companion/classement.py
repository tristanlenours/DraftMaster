"""Tableau de bord local pour le ladder BO1."""
import tkinter as tk
from collections import Counter
from tkinter import ttk
from datetime import datetime
from ladder import history,groups,result,status,rank_label,adjustment,delta,RULES,UNKNOWN
from vision import BG,PANEL,GOLD,TEXT,MINT,DIM,button,label,box,Viewer
from tracking import LOG,Tail

class Dashboard:
    def __init__(self,parent,archive,listener=None):
        self.parent,self.archive,self.listener=parent,archive,listener
        self.win=w=tk.Toplevel(parent)
        w.title('Lumen · Ladder Azorius')
        w.attributes('-topmost',True)
        w.geometry(f'{min(1100,w.winfo_screenwidth()-60)}x{min(745,w.winfo_screenheight()-90)}+35+45')
        w.minsize(890,620)
        w.config(bg=BG,padx=19,pady=14)
        w.protocol('WM_DELETE_WINDOW',self.close)
        top=tk.Frame(w,bg=BG)
        top.pack(fill='x')
        label(top,'✧  Azorius Auras   /   Historique BO1',MINT,16).pack(side='left')
        self.filters=[]
        for title in ['Toutes les versions','Toutes les saisons']:
            item=ttk.Combobox(top,state='readonly',width=21)
            item.set(title)
            item.pack(side='right',padx=3)
            item.bind('<<ComboboxSelected>>',lambda e:self.render())
            self.filters.append(item)
        self.version,self.season=self.filters
        self.metrics=label(w,'',GOLD,12)
        self.metrics.pack(fill='x',pady=(12,3))
        self.path=label(w,'',TEXT,10)
        self.path.pack(fill='x')
        self.caption=label(w,'',DIM,9)
        self.caption.pack(fill='x',pady=(2,10))
        body=tk.Frame(w,bg=BG)
        body.pack(fill='both',expand=True)
        body.rowconfigure(0,weight=1)
        body.columnconfigure(0,weight=6,uniform='x')
        body.columnconfigure(1,weight=5,uniform='x')
        left=tk.Frame(body,bg=BG)
        left.grid(row=0,column=0,sticky='nsew',padx=(0,12))
        right=tk.Frame(body,bg=BG)
        right.grid(row=0,column=1,sticky='nsew')
        label(left,'Matchups · sélectionne une ligne',MINT).pack(anchor='w')
        self.matchups=self.listbox(left,6)
        self.matchups.bind('<<ListboxSelect>>',self.choose_group)
        label(left,'Parties · les plus récentes en haut',MINT).pack(anchor='w')
        self.games=self.listbox(left,5)
        self.games.bind('<<ListboxSelect>>',self.inspect)
        self.details=box(left,5)
        self.details.pack(fill='both',expand=True,pady=4)
        row=tk.Frame(left,bg=BG)
        row.pack(fill='x',pady=3)
        self.tag=ttk.Combobox(row,values=['Détection auto',*RULES,UNKNOWN],width=23)
        self.tag.pack(side='left',expand=True,fill='x')
        button(row,'Corriger',self.correct).pack(side='left',padx=4)
        button(row,'Replay',self.replay).pack(side='left')
        label(right,'L’avis de Lumen',GOLD).pack(anchor='w')
        self.tip=box(right,15)
        self.tip.pack(fill='both',expand=True,pady=(4,9))
        label(right,'Versions · mêmes 60 cartes regroupées',MINT).pack(anchor='w')
        self.versions=box(right,5)
        self.versions.pack(fill='both',expand=True,pady=(4,8))
        button(right,'Exercices sur les parties sélectionnées',self.train).pack(fill='x')
        self.footer=label(w,'',DIM,9)
        self.footer.pack(fill='x',pady=(6,0))
        self.group=None
        self.last=None
        self.tick()
    def close(self):
        self.win.destroy()
        if getattr(self.parent,'ladder_only',False):self.parent.destroy()
    def tick(self):
        if not self.win.winfo_exists():return
        if self.listener:self.listener.poll()
        a=self.archive
        fingerprint=(a.version,a.db.execute('pragma data_version').fetchone()[0])
        if self.last!=fingerprint:
            self.last=fingerprint
            self.reload()
        self.footer.config(text=('Journal indisponible · historique local' if self.listener and self.listener.error else 'Suivi local')+'     •     Suggestions sans modification du deck     •     Tu peux corriger un matchup ou saisir son nom.')
        self.win.after(1500,self.tick)
    @staticmethod
    def listbox(parent,height):
        holder=tk.Frame(parent,bg=PANEL)
        holder.pack(fill='both',expand=True,pady=(4,9))
        b=tk.Listbox(holder,height=height,exportselection=False,bg=PANEL,fg=TEXT,selectbackground='#336257',font=('Segoe UI',10),bd=0,highlightthickness=0)
        bar=tk.Scrollbar(holder,command=b.yview)
        bar.pack(side='right',fill='y')
        b.config(yscrollcommand=bar.set)
        b.pack(fill='both',expand=True)
        return b
    @staticmethod
    def write(widget,content):
        widget.config(state='normal')
        widget.delete('1.0','end')
        widget.insert('end',content)
        widget.config(state='disabled')
    def reload(self):
        self.rows=history(self.archive)
        for combo,values in [(self.version,['Toutes les versions']+[f"V{v}" for v in sorted({g['version'] for g in self.rows})]),(self.season,['Toutes les saisons']+[f"Saison {v}" for v in sorted({g['season'] for g in self.rows if g['season']})])]:
            combo.config(values=values)
            if combo.get() not in values:combo.set(values[0])
        self.render()
    def render(self):
        self.filtered=[g for g in self.rows if (self.version.current()<=0 or self.version.get()==f"V{g['version']}") and (self.season.current()<=0 or self.season.get()==f"Saison {g['season']}")]
        rows=self.filtered
        latest=rows[-1] if rows else None
        self.metrics.config(text=(f"{len(rows)} parties   ·   {result(rows)}     |     Dernier relevé de la sélection    {rank_label(latest['rank'])}     |     V{latest['version']}" if latest else 'Aucune partie Azorius Auras classée dans cette sélection.'))
        self.path.config(text='    →    '.join(f"{r['result']}  {rank_label(r['rank'])}" for r in rows[-4:]))
        self.caption.config(text='* Bronze déduit de la grille de saison. Rang construit après chaque partie retenue. Les autres decks peuvent aussi le faire évoluer.')
        self.buckets=[(None,rows)]+groups(rows)
        self.matchups.delete(0,'end')
        for k,g in self.buckets:
            line=f"  {k or 'Tous les matchups'}    ·    {result(g)}"
            if k:line+='    /    '+status(g)
            self.matchups.insert('end',line)
            if k and status(g) in ('À surveiller','À travailler'):self.matchups.itemconfig('end',fg=GOLD)
        self.matchups.selection_set(next((i for i,(k,_) in enumerate(self.buckets) if k==self.group),0))
        self.choose_group()
    def choose_group(self,event=None):
        if not self.matchups.curselection():return
        self.group,rows=self.buckets[self.matchups.curselection()[0]]
        self.subset=rows[::-1]
        self.games.delete(0,'end')
        for g in self.subset:
            date=datetime.fromtimestamp(g['ts']).strftime('%d/%m  %H:%M')
            self.games.insert('end',f"  {date}   ·   {g['result']}   ·   V{g['version']}   ·   {g['label']}"+(' ✓' if g['manual'] else ''))
        self.selected=None
        self.tag.set('')
        self.write(self.details,'')
        if rows:self.games.selection_set(0);self.inspect()
        note=f"V{rows[-1]['version']} · {self.group or 'tous les matchups'}\n\n" if rows else ''
        self.write(self.tip,note+adjustment(rows))
        summary=[]
        for v in sorted({g['version'] for g in self.rows},reverse=True):
            games=[g for g in self.rows if g['version']==v and (not self.group or g['label']==self.group) and (self.season.current()<=0 or self.season.get()==f"Saison {g['season']}")]
            if not games:continue
            summary.append(f"V{v}    {result(games)}   ·   {len(games)} partie(s)")
            if v>1:
                prev=next(r for r in self.rows if r['version']==v-1)
                summary.append('Depuis V'+str(v-1)+'   '+delta(prev['deck'],games[0]['deck']))
        self.write(self.versions,'\n'.join(summary)+'\n\nSignal à partir de 3 parties décisives si les défaites dominent. Priorité à partir de 5. Les petits échantillons restent incertains.')
    def inspect(self,event=None):
        if not self.games.curselection():return
        g=self.selected=self.subset[self.games.curselection()[0]]
        self.tag.set(g['label'] if g['manual'] else 'Détection auto')
        proof=' · '.join(g['evidence']) or 'Pas assez de cartes caractéristiques.'
        spells=Counter(g['spells'])
        text=f"{rank_label(g['rank'])}  ·  Saison {g['season'] or '?'}\nHypothèse · {g['auto']}\n{proof}\nSorts vus · "+', '.join(k+(f' ×{n}' if n>1 else '') for k,n in spells.items())
        self.write(self.details,text)
    def correct(self):
        if not self.selected:return
        value=self.tag.get().strip()[:48]
        if not value:return
        a=self.archive
        with a.db:
            if value=='Détection auto':a.db.execute('delete from ladder_tags where game=?',(self.selected['id'],))
            else:a.db.execute('insert or replace into ladder_tags values(?,?)',(self.selected['id'],value))
        self.group=None
        self.reload()
    def replay(self):
        if self.selected:
            turns=self.archive.replay_for(self.selected['id'])
            if turns:Viewer(self.win,self.selected,turns,self.archive)
    def train(self):
        from atelier import Atelier
        if self.subset:Atelier(self.win,self.archive,selection={r['id'] for r in self.subset})

if __name__=='__main__':
    from parcours import Archive
    import ctypes
    ctypes.windll.user32.SetProcessDPIAware()
    root=tk.Tk()
    root.withdraw()
    root.ladder_only=True
    a=Archive()
    Tail(LOG.with_name('Player-prev.log'),a).poll()
    app=Dashboard(root,a,Tail(LOG,a))
    root.mainloop()
