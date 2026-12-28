"""Commentaire du draft : avant le choix, après le choix et à la fin de chaque booster.

Tout vient des boosters déjà vus, des choix faits et des notes locales. Rien n’est généré par une IA."""
from bisect import bisect_left,bisect_right
from functools import lru_cache
from pathlib import Path
import json
import archetypes,flux,lands,moteur
from coach import NAMES,lookup
from cube import fast

# Repères de construction pour 40 cartes, les mêmes que ceux du classement.
SPELLS,EARLY,ANSWERS=22,6,4
HISTORY=Path(__file__).resolve().parent.parent/'data/untapped_history/drafts_backup.json'
# Précisions de jeu données une fois, quand la carte est en tête ou choisie.
HINTS={
 "Umezawa's Jitte":'Prévois quatre manas pour le poser puis l’équiper.',
 'Phelia, Exuberant Shepherd':'Un jeton exilé avec elle ne revient pas.',
 'Balance':'Elle fait aussi sacrifier tes créatures.',
 'Stingcaster Mage':'Compte le coût du Mage plus celui du sort rejoué.',
 'Library of Alexandria':'Il faut exactement sept cartes en main pour piocher.',
 'Solitude':'Tu peux la lancer sans mana en exilant une autre carte blanche.',
 "Phlage, Titan of Fire's Fury":'Le premier lancer agit comme un sort, la créature vient plus tard depuis le cimetière.',
}

def number(v):return f'{v:.1f}'.replace('.',',')
def percent(v):return f'{v:.0%}'.replace('%',' %') if v>=.01 else 'moins de 1 %'
def plural(n,word):return f"{n} {word}{'s' if n>1 else ''}"
def rank(n):return 'première' if n==1 else f'{n}e'
def painted(colors):return '-'.join(NAMES[k] for k in 'WUBRG' if k in colors)
def also(parts):return ' et '.join([', '.join(parts[:-1]),parts[-1]]) if len(parts)>1 else ''.join(parts)

def advice(event,pack,pool):
    """Classement détaillé, partagé par le panneau, les incrustations et le commentaire."""
    return moteur.rank([lookup(n) for n in pack],[lookup(n) for n in pool],lands.load(lands.event_key(event)),archetypes.guide(event))
def ranking(event,pack,pool):
    ranked,stats=advice(event,pack,pool)
    return [(a.card,a.score,a.why) for a in ranked],stats

def note(event,c):
    data=lands.load(lands.event_key(event))
    return data.rating(c) if data else c.power
def measured(event,c):
    data=lands.load(lands.event_key(event))
    return bool(data and data.known(c))

@lru_cache(maxsize=4)
def levels(key):
    """Meilleure note brute de chaque booster relevé dans tes anciens drafts de cube, par numéro de choix."""
    try:drafts=json.loads(HISTORY.read_text(encoding='utf8')).values()
    except (OSError,ValueError):return {}
    data=lands.load(key)
    if not data or not data.rated:return {}
    best={}
    for d in drafts:
        for p in d['picks']:
            notes=[data.rating(c) for n in p['PackScores'] if (c:=lookup(int(n))).en]
            if notes:best.setdefault(p['PickNumber'],[]).append(round(max(notes),2))
    return {p:sorted(v) for p,v in best.items() if len(v)>=60}

def richness(event,pick,best):
    """Part des boosters relevés à ce choix dont la meilleure carte est plus faible. Les ex aequo comptent pour moitié."""
    key=flux.event(event)
    seen=levels(key).get(pick) if key else None
    return (bisect_left(seen,best)+bisect_right(seen,best))/2/len(seen) if seen else None

def kind(c):
    """Ce que la carte est, en quelques mots."""
    cost=plural(c.cmc,'mana')
    family=c.text.split('\n')[0].split(' · ')[0].lower()
    if c.land:return 'une source de '+also([NAMES[k] for k in 'WUBRG' if k in c.colors]) if c.colors and len(c.colors)<5 else 'un terrain pour toutes les couleurs' if c.colors else 'un terrain utilitaire'
    if fast(c.id):return 'de l’accélération de mana'
    if 'planeswalker' in family:return 'un planeswalker à '+cost
    if 'contre' in c.tags and not c.creature:return 'un contresort à '+cost
    if c.creature:return f"une créature à {cost}"+(' qui sert aussi de réponse' if c.removal else ' qui pioche' if 'pioche' in c.tags else ' qui amène des jetons' if 'jetons' in c.tags else '')
    if c.removal:return 'une réponse à '+cost
    if 'équipement' in c.tags:return 'un équipement à '+cost
    if 'pioche' in c.tags:return 'de la pioche à '+cost
    if 'jetons' in c.tags:return 'des créatures en un seul sort, pour '+cost
    return 'un sort à '+cost

def answer(c):return c.removal or 'contre' in c.tags

class State:
    """Le deck au moment du choix. Lève moteur.Down quand le moteur ne répond pas."""
    def __init__(self,event,pool):
        self.cards=[lookup(n) for n in pool]
        self.data=lands.load(lands.event_key(event))
        self.pair,self.playable=moteur.colours(self.cards,self.data)
        self.early=sum(c.creature and c.cmc<=2 for c in self.playable)
        self.answers=sum(answer(c) for c in self.playable)
        self.creatures=sum(c.creature for c in self.playable)
        self.top=sum(c.cmc>=5 for c in self.playable)
        self.duals=sum(c.land and len(set(c.colors)&set(self.pair))>=2 for c in self.cards)
    def outside(self,c):
        """Couleurs demandées que le deck n’a pas encore."""
        return moteur.outside(c,self.cards,self.data) if self.pair else ''
    def role(self,c):
        """Ce que la carte apporte à ce deck, ou rien si l’apport n’est pas net."""
        if c.land:
            n=len(set(c.colors)&set(self.pair))
            return 'elle relie tes deux couleurs' if n>=2 else ''
        if self.outside(c):return ''
        if answer(c) and self.answers<ANSWERS:return f'ta {rank(self.answers+1)} réponse'
        if c.creature and c.cmc<=2 and self.early<EARLY:return f'ta {rank(self.early+1)} créature à deux manas ou moins'
        for a,b,text in [('blink','arrivée','elle rejoue des effets d’arrivée comme'),('arrivée','blink','son arrivée se rejoue avec'),('équipement','jetons','elle trouve des porteurs avec'),
                         ('jetons','équipement','ses jetons portent'),('jetons','sacrifice','ses jetons nourrissent'),('sacrifice','jetons','elle se nourrit des jetons de'),('attaque','jetons','elle renforce les jetons de'),('flashback','sort','elle rejoue un sort comme')]:
            if a in c.tags and (ally:=next((x for x in self.playable if b in x.tags and x.en!=c.en),None)):return f'{text} {ally.name}'
        if c.creature and len(self.playable)>7 and self.creatures<len(self.playable)*.5:return 'une menace de plus, et tu en manques'
        return ''

def odds(event,packs,k,c):
    """Chance habituelle de voir cette carte à ce choix, si elle est rare et bonne. None sinon."""
    table=flux.load(flux.event(event))
    b,p=k
    if not table or not c.en or note(event,c)<7:return None
    if p>flux.TABLE:
        v=table.wheel(c.en,p-flux.TABLE) if c.id in packs.get((b,p-flux.TABLE),()) else None
    else:v=table.stay(c.en,p) if p>=3 else None
    return v if v is not None and v<=.3 else None

def strongest(event,ranked):
    """La carte la plus forte sans regarder le deck, si ce n’est pas celle conseillée et que l’écart est net."""
    best=max((c for c,_,_ in ranked if c.en),key=lambda c:note(event,c),default=None)
    return best if best and best.id!=ranked[0][0].id and note(event,best)>=note(event,ranked[0][0])+.3 else None

def versus(event,s,a,b):
    """Ce que b apporte et que a n’a pas, puis l’inverse."""
    def traits(c):
        out=[]
        if answer(c):out.append('une réponse')
        if c.creature and c.cmc<=2:out.append('un départ rapide')
        if 'pioche' in c.tags:out.append('de la pioche')
        if 'jetons' in c.tags:out.append('plusieurs corps')
        if c.creature and c.cmc>=4:out.append('une menace de milieu de partie')
        if c.land and len(set(c.colors)&set(s.pair))>=2:out.append('un mana plus fiable')
        if not c.colors and not c.land:out.append('une carte jouable partout')
        return out
    x,y=traits(a),traits(b)
    return [t for t in y if t not in x],[t for t in x if t not in y]

def before(event,k,pack,pool,packs=None,rows=None,turn=0):
    """Le conseil avant le choix. turn varie les tournures sans changer le fond."""
    ranked=rows or ranking(event,tuple(pack),tuple(pool))[0]
    if not ranked:return dict(kind='calme',title='En attente',text='En attente du prochain booster.')
    a,x,why=ranked[0]
    if why==moteur.OFF:return dict(kind='calme',title=moteur.OFF,text=moteur.SILENT)
    s=State(event,pool)
    if not a.en:return dict(kind='calme',title='Carte inconnue',text='Pas assez de données pour trancher.')
    if len(ranked)==1:
        return dict(kind='calme',title='Dernière carte',text=f'{a.name}, sans choix à faire.'+(' Elle peut quand même entrer dans ton deck.' if not s.outside(a) and not a.land and note(event,a)>=5 else ''))
    b,y,_=ranked[1]
    gap=x-y
    out=s.outside(a)
    role=s.role(a)
    what=kind(a)
    best=max(note(event,c) for c,_,_ in ranked)
    p=k[1] if k else 0
    rich=richness(event,p,round(best,2)) if k and 1<=p<=9 else None
    gift=odds(event,packs or {},k,a) if k else None
    first=f'{a.name} : {what}'+(f', {role}' if role and role not in what else '')+'.'
    gains,losses=versus(event,s,a,b)
    # L’alternative : ce qu’elle apporte, ce qu’on laisse, ou la couleur qu’elle impose.
    outb=s.outside(b)
    if outb and not out:second=f'{b.name} demande du {also([NAMES[c] for c in outb])}, hors de ton deck actuel.'
    elif gains and losses:second=f'{b.name} donnerait {also(gains[:2])}, mais tu laisserais {also(losses[:2])}.'
    elif gains:second=f'{b.name} ajouterait {also(gains[:2])}.'
    elif losses:second=f'Avec {b.name}, tu laisserais {also(losses[:2])}.'
    elif a.cmc!=b.cmc and not a.land and not b.land:second=f'{b.name} remplit un rôle proche, à {plural(b.cmc,"mana")}.'
    else:second=f'{b.name} remplit un rôle proche.'
    if gift is not None:
        title,mood='Un cadeau','haut'
        lead=[f'Elle n’est encore là que {percent(gift)} du temps à ce stade.',f'À ce choix, on ne la voit que {percent(gift)} du temps.',f'Surprise : {percent(gift)} de chances de la croiser ici.'][turn%3]
        text=f'{first} {lead}'+(f' {second}' if gap<1 else '')
    elif out and len(s.playable)>=5:
        title,mood='Tentation hors couleurs','pari'
        kept=next((c for c,_,_ in ranked[1:] if not s.outside(c) and not c.land),None)
        text=f'{a.name} : {what}, mais il faut du {also([NAMES[c] for c in out])}. Tu as déjà {plural(len(s.playable),"carte")} en {painted(s.pair)}.'+(f' Pour rester dans ton deck : {kept.name}.' if kept else ' Rien d’utile pour ton deck ici, donc aucun regret.')
    elif rich is not None and rich<=.12:
        title,mood='Booster maigre','bas'
        text=[f'Peu de choses ici.',f'Rien d’excitant cette fois.','Un creux, ça arrive.'][turn%3]+f' {first} {second}'
    elif gap<.5:
        title,mood='Choix serré','calme'
        text=f'{first} {second} '+(['Les deux se valent, suis ton plan.','Très proche : prends celle que tu veux jouer.','Presque à égalité, fie-toi à ton envie.'][turn%3])
    elif gap>=1.6:
        title,mood='Choix net','haut' if note(event,a)>=7.5 else 'calme'
        text=f'{first} '+[f'{b.name} vient loin derrière.',f'L’écart avec {b.name} est large.',f'{b.name} ne suit pas.'][turn%3]
    elif a.land:
        title,mood='Soigne ton mana','calme'
        text=f'{first} {second}'
    else:
        title,mood=('Garde tes options' if len(pool)<4 else 'Pour ton deck' if role else 'La plus solide'),'calme'
        text=f'{first} {second}'
    top=strongest(event,ranked)
    if top and top.name not in text and s.outside(top):text+=f' {top.name} est plus forte seule, mais il faut du {also([NAMES[c] for c in s.outside(top)])}.'
    if a.en in HINTS:text+=' '+HINTS[a.en]
    if not measured(event,a) and lands.load(lands.event_key(event)):text+=' Note estimée, sans statistiques.'
    return dict(kind=mood,title=title,text=text)

def tip(event,k,pack,pool,packs=None):
    """Le commentaire du choix, même si le moteur s’arrête pendant qu’on l’écrit."""
    try:return before(event,k,pack,pool,packs)['text']
    except moteur.Down:return moteur.SILENT

def after(event,k,pack,pool,chosen,packs=None,turn=0):
    """La réaction au choix. Le conseil de Lumen n’est pas la vérité : un écart faible reste un bon choix."""
    ranked,_=ranking(event,tuple(pack),tuple(pool))
    c=lookup(chosen)
    place=next((i for i,(x,_,_) in enumerate(ranked) if x.id==chosen),None)
    if place is None or not c.en:return None
    s,t=State(event,pool),State(event,(*pool,chosen))
    a,top,_=ranked[0]
    gap=top-ranked[place][1]
    gift=odds(event,packs or {},k,c)
    out=s.outside(c)
    gains,losses=versus(event,s,a,c)
    data=dict(agree=place==0,alone=len(pack)==1,out=out,card=c.id,best=a.id,gap=round(gap,2),place=place+1,pick=k)
    def done(mood,title,text):
        step=progress(s,t)
        return dict(kind=mood,title=title,text=(text+' '+step).strip(),**data)
    if len(ranked)==1:return done('calme','Fin de booster',f'{c.name} ferme la marche.')
    if place==0 or gap<.01:
        if gift is not None:return done('haut','Belle prise',[f'{c.name} au choix {k[1]}, on ne laisse pas passer ça !',f'{c.name} à ce stade, c’est un vrai cadeau !',f'Bien vu, {c.name} n’aurait pas dû arriver jusqu’à toi.'][turn%3])
        if note(event,c)>=7.5:return done('haut','Du lourd',[f'{c.name}, une des meilleures cartes du cube.',f'{c.name} : voilà de quoi gagner des parties.',f'J’adore. {c.name} porte un deck.'][turn%3])
        if len(ranked)>1 and top-ranked[1][1]<.5:return done('calme','D’accord avec toi',[f'{c.name}, de peu devant {ranked[1][0].name}.',f'{c.name} passe devant {ranked[1][0].name} d’un cheveu.',f'{c.name} ou {ranked[1][0].name}, les deux allaient.'][turn%3])
        return done('calme','D’accord avec toi',[f'{c.name}, sans hésiter.',f'{c.name}, je prenais la même.',f'{c.name}, le choix logique.',f'Oui pour {c.name}.'][turn%4])
    if gap<.5 or measured(event,c) and not measured(event,a) and gap<1:
        if measured(event,c) and not measured(event,a):return done('haut','Ton choix se défend mieux',f'{c.name} s’appuie sur de vrais résultats. Ma préférence, {a.name}, n’était qu’une estimation.')
        table=flux.load(flux.event(event))
        u,v=(table.wheel(a.en,k[1]),table.wheel(c.en,k[1])) if table else (None,None)
        if u is not None and v is not None and u>=.4 and u-v>=.2:return done('haut','Bien joué',f'{c.name} d’abord, et {a.name} revient {percent(u)} du temps.')
        return done('calme','Ça se défend',f'{c.name} vaut {a.name} à peu de chose près.'+(f' Tu gagnes {also(gains[:2])}.' if gains else ''))
    raw=note(event,c)-note(event,a)
    if out and s.pair:
        if raw>.3:return done('pari','Pari sur la puissance',f'{c.name} est plus forte que {a.name}, mais demande du {also([NAMES[x] for x in out])}. À confirmer vite.')
        if len(s.playable)>=5:return done('pari','Porte ouverte',f'{c.name} t’emmène vers le {also([NAMES[x] for x in out])}. Je restais en {painted(s.pair)} avec {a.name}.')
    if c.land:return done('calme','Priorité au mana',f'{c.name} avant {a.name}. Un mana stable se paie, ici en puissance.')
    if gap<1.5:return done('calme','Autre route',f'{c.name} plutôt que {a.name}.'+(f' Tu gagnes {also(gains[:2])}'+(f' et tu laisses {also(losses[:2])}.' if losses else '.') if gains else f' Tu laisses {also(losses[:2])}.' if losses else ' L’écart reste modéré.'))
    return done('pari','Je n’aurais pas osé',f'{a.name} me semblait nettement devant {c.name}'+(f', surtout pour {also(losses[:2])}' if losses else '')+'. Si tu as un plan, tiens-le.')

def progress(s,t):
    """Le cap du deck, dit seulement quand il change."""
    if len(t.pair)==2 and set(t.pair)!=set(s.pair):
        if len(s.pair)<2:return f'Ton deck prend forme en {painted(t.pair)}.'
        if len(s.playable)>=4:return f'Le deck bascule de {painted(s.pair)} vers {painted(t.pair)}.'
        return f'Ton duo du moment : {painted(t.pair)}.'
    if len(t.playable)!=len(s.playable) and len(t.playable) in (10,SPELLS):
        return f'{len(t.playable)} cartes jouables en {painted(t.pair)}'+(', le deck est complet : vise maintenant la qualité.' if len(t.playable)==SPELLS else ', le cap se confirme.')
    if t.answers==ANSWERS and s.answers<ANSWERS:return 'Quatre réponses, l’interaction est là.'
    if t.early==EARLY and s.early<EARLY:return 'Six créatures rapides, ton début de partie est solide.'
    return ''

def story(event,packs,picks,limit=None):
    """Toutes les réactions du draft, dans l’ordre. Ne regarde que les choix antérieurs à limit."""
    pool=[];out=[];used={}
    for k in sorted(picks):
        if limit and k>=limit:break
        if len(picks[k])==1 and k in packs:
            r=after(event,k,packs[k],tuple(pool),picks[k][0],packs,used.get('n',0))
            if r:
                n=used.get(r['title'],0)
                if n:r=after(event,k,packs[k],tuple(pool),picks[k][0],packs,n)
                used[r['title']]=n+1
                out.append(r)
        pool+=picks[k]
    return out

def recap(event,packs,picks,boosters,moments,final=False):
    """Où en est le deck à la fin d’un booster : cap, manques et moment clé."""
    pool=[n for k in sorted(picks) for n in picks[k] if k[0] in boosters]
    s=State(event,pool)
    n=len(boosters)
    share=min(1,n/3)
    size=len(s.playable)
    lines=[]
    if len(s.pair)==2:lines.append(f'{painted(s.pair).capitalize()}, {plural(size,"carte")} jouable{"s" if size>1 else ""} sur les {SPELLS} à 23 qu’il te faut.')
    else:lines.append('Pas encore de duo de couleurs net. C’est le moment d’en choisir un.')
    gaps=[(s.early/EARLY,f'des créatures à deux manas ou moins ({s.early})'),(s.answers/ANSWERS,f'des réponses ({s.answers})'),(s.duals/2,f'des terrains pour tes deux couleurs ({s.duals})')]
    short=[t for v,t in sorted(gaps,key=lambda x:x[0]) if v<share*.8]
    if s.pair and s.creatures<size*.45:short.insert(0,f'des menaces ({s.creatures} créatures)')
    if short:lines.append(('Il manque ' if final else 'À chercher : ')+also(short[:2])+'.')
    elif s.pair:lines.append('Début de partie, réponses et mana sont dans les temps.')
    if s.top>5:lines.append(f'Attention au haut de courbe : {s.top} cartes à cinq manas ou plus.')
    mine=[m for m in moments if m['pick'][0] in (boosters if final else boosters[-1:])]
    if mine:
        high=max((m for m in mine if m['kind']=='haut'),key=lambda m:note(event,lookup(m['card'])),default=None)
        low=max((m for m in mine if m['kind']=='pari'),key=lambda m:m['gap'],default=None)
        where=lambda m:(f'booster {boosters.index(m["pick"][0])+1}, ' if final else '')+f'choix {m["pick"][1]}'
        if high:lines.append(f'Le grand moment : {lookup(high["card"]).name} ({where(high)}).')
        if low:lines.append(f'Le pari : {lookup(low["card"]).name} ({where(low)}), là où je penchais pour {lookup(low["best"]).name}.')
        same=sum(m['place']==1 for m in mine)
        if final:lines.append(f'Nous étions d’accord sur {same} choix sur {len(mine)}. Ce n’est pas une note : les parties diront qui avait raison.')
    if not final and n==1:
        table=flux.load(flux.event(event))
        if table and len(s.pair)==2:
            looks=[(p,[lookup(x).en for x in cards]) for (b,p),cards in packs.items() if b==boosters[0]]
            f=table.flow(looks,flux.palette())
            low=min(s.pair,key=f.get)
            if f[low]<=-1.5:lines.append(f'Le {NAMES[low]} est passé moins que d’habitude. Indice faible, mais prévois une couleur de secours.')
    title='Draft terminé' if final else f'Fin du booster {n}'
    return dict(kind='bilan',title=title,text='\n'.join(lines))

def speak(event,packs,picks,current,done=False):
    """Ce que Lumen dit maintenant. Les paquets et choix postérieurs à current sont ignorés."""
    known={k:v for k,v in packs.items() if done or k<=current}
    past={k:v for k,v in picks.items() if done or k<current}
    moments=story(event,known,past)
    boosters=sorted({k[0] for k in past})
    out=dict(now=None,last=moments[-1] if moments else None,recap=None,moments=moments)
    if done:
        if past:out['recap']=recap(event,known,past,boosters,moments,True)
        return out
    if boosters and current[0]>boosters[-1]:out['recap']=recap(event,known,past,boosters,moments)
    # Une réaction n’a de sens que pour le choix qui précède immédiatement.
    if out['last'] and past and out['last']['pick']!=max(past):out['last']=None
    if current in packs:
        pool=tuple(n for k in sorted(past) for n in past[k])
        out['now']=before(event,current,packs[current],pool,known,turn=len(past))
    return out

def sheet(event,c):
    """Une carte telle que l’IA doit la connaître : nom, nature et texte exact."""
    text=' '.join(c.text.split('\n'))
    return f'«{c.name}» · {kind(c)} · {also([NAMES[k] for k in "WUBRG" if k in c.colors]) or "incolore"} · note brute {number(note(event,c))}{"" if measured(event,c) else " (estimée)"} · {text[:330]}'

def verdict(ranked):
    gap=ranked[0][1]-ranked[1][1] if len(ranked)>1 else 9
    return 'une seule carte' if len(ranked)==1 else 'serré' if gap<.5 else 'modéré' if gap<1.2 else 'net'

def facts(event,packs,picks,current,done=False,said=()):
    """Dossier remis à l’IA. Tout y est calculé ici : elle commente, elle ne classe pas."""
    v=speak(event,packs,picks,current,done)
    past={k:x for k,x in picks.items() if done or k<current}
    pool=tuple(n for k in sorted(past) for n in past[k])
    s=State(event,pool)
    title=lands.event_key(event).replace('_-_',' ').replace('_',' ').split('.')[0] or 'format inconnu'
    lines=[f'FORMAT : {title}, draft à trois boosters de 15 cartes, deck final de 40 cartes dont environ {SPELLS} à 23 sorts. '+('Cube : chaque carte est unique et puissante, les archétypes vont de l’aggro à la réanimation.' if 'Cube' in title else '')]
    lines.append('MOMENT : draft terminé.' if done else f'MOMENT : booster {current[0]} sur 3, choix {current[1]} sur 15.')
    lines.append(f'DECK : {len(pool)} cartes prises. '+(f'Couleurs {painted(s.pair)}, {len(s.playable)} cartes jouables, {s.creatures} créatures, {s.early} à deux manas ou moins, {s.answers} réponses, {s.duals} terrains pour les deux couleurs.' if s.pair else 'Pas encore de couleurs.'))
    if pool:lines.append('CARTES DU DECK : '+', '.join(dict.fromkeys(f'«{lookup(n).name}»' for n in pool)))
    thread=[f"{'grand moment' if m['kind']=='haut' else 'pari'} au booster {m['pick'][0]}, choix {m['pick'][1]} : «{lookup(m['card']).name}»" for m in v['moments'] if m['kind'] in ('haut','pari') and m is not v['last']]
    if thread:lines.append('FIL DU DRAFT : '+' ; '.join(thread[-5:])+'.')
    m=v['last']
    if m:
        c,a=lookup(m['card']),lookup(m['best'])
        lines.append('\n=== CHOIX PRÉCÉDENT (déjà fait, la carte est dans le deck) ===')
        alone=len(packs[m['pick']])==1
        lines.append(f'PRISE : «{c.name}»'+(' (dernière carte du booster, imposée : ce n’est pas un choix, n’y vois pas de stratégie).' if alone else ' (la préférée de Lumen aussi : vous êtes d’accord).' if m['place']==1 else f' (classée {rank(m["place"])}). Lumen préférait «{a.name}», '+('de très peu.' if m['gap']<.5 else 'modérément.' if m['gap']<1.5 else 'nettement.')))
        lines.append('ANALYSE : '+m['title']+'. '+m['text'])
        lines.append(f'COULEURS : cette carte demande du {also([NAMES[x] for x in m["out"]])}, une couleur que le deck n’avait pas. La prendre rapproche de cette couleur.' if m['out'] else 'COULEURS : cette carte ne change pas le cap du deck.')
        if c.en in HINTS:lines.append('À SAVOIR : '+HINTS[c.en])
        lines.append('TEXTE : '+sheet(event,c))
    if v['recap']:lines.append('\nBILAN : '+v['recap']['title']+'. '+v['recap']['text'].replace('\n',' '))
    n=v['now']
    if n:
        ranked,_=ranking(event,tuple(packs[current]),pool)
        lines.append('\n=== BOOSTER ACTUEL (à choisir maintenant) ===')
        lines.append('ANALYSE : '+n['title']+'. '+n['text'])
        lines.append('ÉCART entre la 1 et la 2 : '+verdict(ranked)+'.')
        table=flux.load(flux.event(event))
        detail={a.card.id:a.parts for a in advice(event,tuple(packs[current]),pool)[0]}
        top=strongest(event,ranked)
        if top:lines.append(f'PLUS FORTE SEULE : «{top.name}», mais '+(' et '.join(t[0].lower()+t[1:] for t,x in detail[top.id] if x<0) or 'elle sert moins ce deck')+'. ')
        for i,(c,x,_) in enumerate(ranked[:4]):
            back=table.wheel(c.en,current[1]) if table else None
            lines.append(f'{i+1}. '+sheet(event,c)+(f' · note pour ce deck {number(x)}')+(' · raisons : '+' ; '.join(t for t,_ in detail[c.id]) if detail[c.id] else '')+(f' · revient {percent(back)} du temps si on la laisse' if back is not None else ''))
        if len(ranked)>4:lines.append('AUTRES CARTES : '+', '.join(f'«{c.name}»' for c,_,_ in ranked[4:]))
        _,notes=flux.advise(event,{k:x for k,x in packs.items() if k<=current},current,ranked)
        if notes:lines.append('LECTURE DE TABLE : '+' '.join(notes))
    if said:lines.append('\nTU AS DÉJÀ DIT (ne pas répéter ces tournures) : '+' / '.join(said[-3:]))
    return '\n'.join(lines),v
