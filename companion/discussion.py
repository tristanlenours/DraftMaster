"""Conseils sans modèle par défaut. Ollama uniquement sur demande au lancement."""
import sys
USE_OLLAMA='--ollama' in sys.argv[1:]
import re,json,urllib.request,threading,queue,tkinter as tk
from dataclasses import dataclass
from contexte import both,composition

SYSTEM="""Tu es Lumen, coach experte du draft Magic Arena. Réponds uniquement en français, avec les noms de cartes en anglais, tutoiement chaleureux, 2 à 4 phrases brèves. Donne un choix concret et une raison pédagogique. Les cartes du booster sont réellement disponibles. Base-toi sur les textes et le classement fournis. Le rang 1 est la recommandation du moteur, explique ses limites. N'invente ni cartes, ni capacités, ni chiffres. Si une info manque, dis-le. GIH est le taux de victoire observé par occurrence en main initiale ou piochée, pas une causalité. n = occurrences. Ne compare pas les pourcentages entre eux, le logiciel le fait déjà. Analyse le mana requis, le texte et les synergies. Évite les numéros de tour et le Markdown. Les archives peuvent être anciennes. Les questions précédentes peuvent concerner d’autres boosters."""

@dataclass
class Context:
    uid:str
    label:str
    body:str
    fallback:str
    comparison:str
    metrics:dict
    progress:str=""

def context(s,ranked,pool,dataset,advice):
    label=f'B{s.current[0]} · P{s.current[1]}' if s.current else 'Attente'
    lines=[label,('17Lands '+dataset.title if dataset else 'Sans statistiques 17Lands'),'Pool : '+(', '.join(map(both,pool)) or 'vide'),*filter(None,[composition(pool)]),'Booster par rang :']
    direct=[]
    for i,(c,v,why) in enumerate(ranked):
        line=f'{i+1}. {c.name} — {why}'
        if dataset:line+=' · '+dataset.describe(c)
        if dataset and dataset.rated and c.en:line+=f' · note brute {dataset.rating(c):.1f}, pour ce deck {v:.1f}'.replace('.',',')
        if i<2:direct.append(line)
        lines.append(line.replace(c.name,both(c),1)+'\n'+c.text[:(500 if i<3 else 280)])
    lines.append(advice)
    metrics={}
    if dataset:
        for c,_,_ in ranked:
            metrics[c.name]=dataset.describe(c,True)
    base='\n'.join(direct+[advice])
    comparison=base
    if len(ranked)>1:
        a,b=[r[0] for r in ranked[:2]]
        comparison+='\nCoûts : '+(a.text.split('\n')[0] or '?')+' contre '+(b.text.split('\n')[0] or '?')+'.'
        if dataset and (u:=dataset.measure(a)) and (v:=dataset.measure(b)):
            diff=abs(u[0]-v[0])
            comparison+=f'\nÉcart brut de GIH : {diff*100:.1f} point(s).'
            if diff<.01:comparison+=' Trop proche pour trancher sur ce seul chiffre.'
            else:comparison+=' Les decks et les joueurs peuvent expliquer une partie de cet écart.'
    return Context(s.uid,label,'\n'.join(lines),base,comparison,metrics)

def instant(ctx,q):
    if ctx.uid=='home' and q.strip().casefold()=='mon style':return ctx.comparison
    if ctx.progress and re.search(r'\b(mon parcours|mon bilan|mes erreurs|mes statistiques|ma progression|mes progrès|mon historique)\b',q,re.I):
        return ctx.progress
    if ctx.label=='Attente' and q in ('Compare les deux premiers choix.','Pourquoi ce premier choix ?','Que manque-t-il à mon pool ?'):
        return 'J’attends ton premier booster. Tu peux aussi essayer la démo ou me poser une question sur le draft.'
    if ctx.body.startswith('Partie de Powered Cube') and (q in ('Quelles réponses anticiper ?','Protection ?') or re.search(r'\b(gard\w*|keep|mull\w*|main de départ)\b',q,re.I)):
        return ctx.fallback
    if ctx.body.startswith('Construit'):
        if ctx.label.endswith('Main initiale') and re.search(r'\b(gard\w*|keep|mull\w*|main de départ)\b',q,re.I):
            return ctx.fallback
        if q in ('Quelles réponses anticiper ?','Protection ?'):return ctx.fallback
        if re.search(r'\b(danseuse|spiritdancer)\b',q,re.I) and re.search(r'\b(vie|pv|points|pioche\w*|effet|fonctionne)\b',q,re.I):
            from coach import lookup
            c=lookup(72178)
            return c.name+'\n'+c.text+'\nLe bonus de force et d’endurance ne fait pas gagner de points de vie.'
    if q=='Compare les deux premiers choix.':return ctx.comparison
    if q=='Pourquoi ce premier choix ?':return ctx.fallback
    if 'gih' in q.casefold() or '17lands' in q.casefold():
        values=[f'{name} · {value}' for name,value in ctx.metrics.items()
                if any(word in q.casefold() for word in re.findall(r"\w{4,}",name.casefold()))]
        if not values:values=[f'{n} · {v}' for n,v in list(ctx.metrics.items())[:3]]
        if not values:return "Pas de données 17Lands pour ce booster."
        return ("GIH = taux de victoire observé par exemplaire en main initiale ou pioché. n compte ces occurrences. En Powered Cube ma note part de ce taux, ailleurs l’effet ajuste mon score local. Ce taux ne prouve pas qu’une carte fait gagner.\n"+'\n'.join(values))
    return None

def answer(ctx,history,question):
    if not USE_OLLAMA:
        if re.search(r'compar|alternative',question,re.I) and ctx.comparison:return ctx.comparison
        if 'pool' in question.lower():
            return next((s for s in ctx.body.splitlines() if s.startswith('Pool :')),ctx.fallback)
        return 'Mode sans IA · voici le bilan disponible pour cette situation.\n\n'+ctx.fallback
    messages=[dict(role='system',content=SYSTEM)]
    if ctx.body.startswith('Analyse rétrospective'):
        messages[0]['content']="Tu es Lumen, coach de Magic. Réponds en français, noms de cartes en anglais, en trois phrases. Utilise seulement les faits fournis. Ne tire pas de conclusion sur les cartes piochées. En cas de doute pose une question."
    if ctx.body.startswith('Construit'):
        messages[0]['content']='Tu es Lumen, coach bienveillante de Magic en construit BO1. En français, noms de cartes en anglais, trois phrases. Explique les risques liés au mana et aux retraits. Distingue les faits des hypothèses. Ne devine pas la main adverse ni les actions légales. Ne confonds pas les cartes déjà vues et les sorts actuellement sur la pile. L’archétype reste une hypothèse.'
        messages[0]['content']+=' Les bonus +X/+Y modifient la force et l’endurance, jamais les points de vie. Cite le nom de la carte qui fournit chaque capacité. N’attribue aucun effet absent du texte fourni.'
    for q,a in history[-3:]:
        messages.extend([dict(role='user',content=q),dict(role='assistant',content=a)])
    instruction='Appuie-toi strictement sur les observations, sans classement.' if ctx.body.startswith(('Analyse rétrospective','Construit')) else 'Appuie-toi strictement sur le texte des cartes. Explique le rang 1 sans le modifier. Ne donne aucun pourcentage.'
    messages.append(dict(role='user',content=ctx.body[:9000]+'\nQuestion : '+question+'\n'+instruction))
    payload=dict(model='qwen2.5-coder:14b',stream=False,think=False,messages=messages,keep_alive='10m',options=dict(num_ctx=4096,num_predict=220,temperature=.18))
    client=urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with client.open('http://127.0.0.1:11434/api/chat',json.dumps(payload).encode(),timeout=90) as r:
        result=json.load(r)['message']['content'].strip()
        if not result:raise ValueError('Réponse vide')
        return result

class Chat:
    def __init__(self,parent):
        self.parent=parent
        self.win=None
        self.ctx=None
        self.history=[]
        self.entries=[]
        self.pending=False
        self.output=queue.Queue()
        self.generation=0
        self.poll()
    def update(self,ctx):
        if self.ctx and self.ctx.uid!=ctx.uid:
            self.history.clear()
            self.entries.clear()
            self.generation+=1
            self.pending=False
            if self.win:self.input.delete(0,'end')
        self.ctx=ctx
        if self.win:self.paint()
    def open(self):
        if self.win:
            self.win.lift()
            self.input.focus_set()
            return
        w=self.win=tk.Toplevel(self.parent)
        w.title('Lumen · Discussion')
        w.attributes('-topmost',True)
        w.configure(bg='#131e2c',padx=10,pady=10)
        x=self.parent.winfo_rootx()
        x=x-410 if x>=410 else x+355
        w.geometry(f'390x440+{x}+{max(40,min(self.parent.winfo_rooty(),w.winfo_screenheight()-500))}')
        w.protocol('WM_DELETE_WINDOW',self.close)
        self.head=tk.Label(w,bg='#131e2c',fg='#96ecd3',font=('Segoe UI',10,'bold'))
        self.head.pack(anchor='w')
        row=tk.Frame(w,bg='#131e2c')
        row.pack(fill='x',side='bottom',pady=4)
        self.send=tk.Button(row,text='Envoyer',command=self.ask,bg='#96ecd3',bd=0,padx=8,pady=5)
        self.send.pack(side='right')
        self.input=tk.Entry(row,bg='#203345',fg='white',insertbackground='white',font=('Segoe UI',11),bd=3,relief='flat')
        self.input.pack(side='left',fill='x',expand=True,ipady=4)
        self.input.bind('<Return>',lambda e:self.ask())
        self.input.focus_set()
        quick=tk.Frame(w,bg='#131e2c')
        quick.pack(side='bottom',fill='x')
        prompts=[('Pourquoi ?', 'Pourquoi ce premier choix ?'),('Comparer','Compare les deux premiers choix.'),('Mon pool','Que manque-t-il à mon pool ?'),('GIH','GIH ?')]
        if self.ctx.body.startswith('Analyse rétrospective'):
            prompts=[('Exercice','Propose-moi un exercice précis.'),('Alternative','Quel autre plan puis-je envisager ?'),('Progression','Ma progression')]
        if self.ctx.label.startswith('Tour '):
            prompts=[('Combat','Que faut-il vérifier avant ce combat ?'),('Alternative','Quel autre plan puis-je envisager ?'),('Mana','Que dois-je vérifier pour mon mana ?')]
        if self.ctx.body.startswith('Construit'):
            prompts=[('Protection','Comment protéger mon porteur ?'),('Réponses','Quelles réponses anticiper ?'),('Mana','Que garder ouvert ?')]
        for title,q in prompts:
            tk.Button(quick,text=title,bg='#203345',fg='white',bd=0,pady=4,command=lambda t=q:self.ask(t)).pack(side='left',expand=True,fill='x',padx=1)
        self.box=tk.Text(w,wrap='word',font=('Segoe UI',10),bg='#192838',fg='white',padx=10,pady=8,bd=0)
        self.box.tag_config('label',foreground='#ffd294',font=('Segoe UI',9,'bold'))
        self.box.pack(fill='both',expand=True,pady=6)
        self.paint()
    def close(self):
        self.win.destroy()
        self.win=None
    def paint(self):
        self.head.config(text=self.ctx.label+('   ·   Ollama activé' if USE_OLLAMA else '   ·   Sans IA'))
        self.send.config(state='disabled' if self.pending else 'normal')
        self.box.config(state='normal')
        self.box.delete('1.0','end')
        if not self.entries:self.box.insert('end','Un doute sur un pick ? Demande-moi de comparer deux cartes ou de t’expliquer une synergie.\n')
        for title,body in self.entries:
            self.box.insert('end',title+'\n','label')
            self.box.insert('end',body+'\n\n')
        if self.pending:self.box.insert('end','Je réfléchis… Le premier chargement peut prendre une minute.','label')
        self.box.see('end')
        self.box.config(state='disabled')
    def ask(self,q=None):
        if self.pending:return
        q=(q or self.input.get()).strip()[:600]
        if not q:return
        ctx=self.ctx
        self.entries.append(('Toi · '+ctx.label,q))
        self.input.delete(0,'end')
        quick=instant(ctx,q)
        if quick:
            self.entries.append(('Lumen · '+ctx.label,quick))
            self.history.append((ctx.label+' '+q,quick))
            self.paint()
            return
        self.pending=True
        self.paint()
        history=self.history[-3:]
        generation=self.generation
        def run():
            try:
                reply=answer(ctx,history,q)
                success=True
            except Exception:
                reply='Ollama indisponible. Ouvre Ollama et vérifie le modèle qwen2.5-coder:14b.\n\n'+ctx.fallback
                success=False
            self.output.put((generation,ctx.label,q,reply,success))
        threading.Thread(target=run,daemon=True).start()
    def poll(self):
        while not self.output.empty():
            gen,label,q,reply,success=self.output.get()
            if gen!=self.generation:continue
            self.pending=False
            if success:self.history.append((label+' '+q,reply))
            self.entries.append(('Lumen · '+label,reply))
            if self.win:self.paint()
        self.parent.after(120,self.poll)
