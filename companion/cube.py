"""Conseils en partie de cube : main de départ et familles de menaces, d’après les replays publics 17Lands."""
from functools import lru_cache
import json,re
from math import exp
from pathlib import Path
from coach import lookup
from vigilance import Advice
import lands

BASICS={'plaine':'W','île':'U','marais':'B','montagne':'R','forêt':'G'}

@lru_cache(maxsize=4000)
def sources(n):
    """Couleurs qu’une carte peut fournir tôt : terrains, fetchlands et accélérateurs à deux manas ou moins."""
    c=lookup(n)
    text=c.text.lower()
    if not c.land and (c.cmc>2 or not re.search(r'ajoutez',text)):return frozenset()
    if re.search(r'(couleur de votre choix|n’importe quelle couleur|n\'importe quelle couleur|de la couleur)',text):return frozenset('WUBRG')
    found=set(re.findall(r'[WUBRG]',' '.join(re.findall(r'ajoutez[^.\n]*',text.replace('{w}','W').replace('{u}','U').replace('{b}','B').replace('{r}','R').replace('{g}','G')))))
    if c.land:
        if 'cherchez' in text:found|={k for w,k in BASICS.items() if w in text}
        # Le cadre des terrains à trois couleurs est doré : il ne sert que si le texte ne dit rien.
        if not found:found=set(c.colors)
    return frozenset(found)

@lru_cache(maxsize=4000)
def fast(n):
    """Accélération jouable aux deux premiers tours."""
    c=lookup(n)
    return not c.land and c.cmc<=2 and bool(re.search(r'ajoutez',c.text.lower()))

FEATURES=['pioche','un_terrain','deux_terrains','quatre_terrains','cinq_terrains','deux_pioche','tot','jouables','bloquees','cheres','acceleration','qualite']
def features(hand,play,rate):
    """Description de la main. « rate » donne la note de cube d’une carte."""
    cards=[lookup(n) for n in hand]
    lands=sum(c.land for c in cards)
    colors=set().union(*(sources(n) for n in hand)) if hand else set()
    spells=[c for c in cards if not c.land]
    ok=[c for c in spells if set(c.colors)<=colors]
    ramp=sum(map(fast,hand))
    return [int(not play),int(lands<=1),int(lands==2),int(lands==4),int(lands>=5),int(lands==2 and not play),
            sum(c.cmc<=2 for c in ok),sum(c.cmc<=lands+ramp+1 for c in ok),len(spells)-len(ok),sum(c.cmc>=5 for c in spells),
            min(3,ramp),sum(rate(c)-5 for c in spells)]

HOME=Path(__file__).parent/'stats'/'cube'
PRIOR=60
def opened(n):
    """Terrains adverses dégagés pendant ton tour, de 0 à 4 et plus."""
    return str(max(0,min(4,int(round(n)))))
def stage(n):
    """Terrains adverses attendus à son prochain tour, de 1 à 6 et plus."""
    return str(max(1,min(6,int(n))))

class Risk:
    """Fréquences par couleurs déjà vues. Les petits groupes sont rapprochés de la moyenne au même stade."""
    def __init__(self,table):
        self.table=table
        self.base={}
        for f,groups in table.items():
            for rows in groups.values():
                for b,(n,x) in rows.items():
                    q=self.base.setdefault((f,b),[0,0]);q[0]+=n;q[1]+=x
    def mean(self,f,b):
        n,x=self.base.get((f,b),(0,0))
        return x/n if n else 0
    def rate(self,f,colors,b):
        n,x=self.table.get(f,{}).get(colors,{}).get(b,(0,0))
        return (x+PRIOR*self.mean(f,b))/(n+PRIOR)
    def count(self,f,colors,b):return self.table.get(f,{}).get(colors,{}).get(b,(0,0))[0]

class Hint(Advice):
    """Conseil de cube, distinct de celui d’Azorius Auras."""

COLORS=dict(W='blanc',U='bleu',B='noir',R='rouge',G='vert')
FAMILIES=dict(contre='Contre',retrait='Retrait',balayage='Balayage',reanimation='Réanimation',tour='Tour supplémentaire')
# Fréquence minimale pour qu’un risque mérite d’être affiché.
FLOOR=dict(contre=.04,retrait=.04,balayage=.02,reanimation=.03,tour=.015)

def event(name):return lands.event_key(name or '').startswith('Cube_-_Powered')

class Data:
    def __init__(self,data):
        self.data=data
        self.risk=Risk(data['risk'])
        self.cards=data['cards']
        self.source=f"17Lands · Powered Cube · {data['games']:,} parties de 2025".replace(',',' ')
    def hand(self,hand,play):
        """Victoires estimées pour un joueur moyen : main gardée, mulligan, puis habitude des joueurs à 60 % et plus."""
        ds=lands.load(self.data['key'])
        def one(first):
            x=[1,0,0,*features(hand,first,ds.rating if ds else lambda c:c.power)]
            return [1/(1+exp(-sum(a*b for a,b in zip(w,x)))) for w in (self.data['keep'],self.data['mulligan'],self.data['habit'])]
        sides=[one(p) for p in ((True,False) if play is None else (play,))]
        return [sum(v)/len(v) for v in zip(*sides)]
    def names(self,family,colors,mana,seen):
        rows=[(n,k) for n,k in self.cards.get(family,{}).get(colors,[]) if n not in seen and cost(n)<=mana]
        return [french(n) for n,_ in rows[:3]]

@lru_cache(maxsize=1)
def load():
    p=HOME/'Cube_-_Powered.PremierDraft.json'
    return Data(json.loads(p.read_text(encoding='utf8'))) if p.exists() else None

@lru_cache(maxsize=1000)
def card(en):
    from extract import db
    r=db.execute('select GrpId from Cards where TitleId in (select LocId from Localizations_enUS where Loc=? and Formatted=1) and IsPrimaryCard=1 and IsToken=0 order by rowid',(en,)).fetchone()
    return lookup(r[0]) if r else None
# Ces sorts se lancent souvent sans payer leur coût.
FREE={'Force of Will','Force of Negation','Daze','Snuff Out','Dismember','Solitude','Fury'}
def cost(en):
    c=card(en)
    return 0 if en in FREE or not c else c.cmc
def french(en):
    c=card(en)
    return c.name if c else en
def percent(p):return f'{p:.0%}'.replace('%',' %') if p>=.01 else 'moins de 1 %'
def plural(n,word):return f"{n} {word}{'s' if n>1 else ''}"
def painted(colors):return '-'.join(COLORS[k] for k in 'WUBRG' if k in colors)

def opening(hand,play=None,mulligans=0):
    """Main de départ. En cube BO1, Arena lisse les mains : la plupart ont deux à quatre terrains."""
    data=load()
    f=dict(zip(FEATURES,features(hand,play is not False,lambda c:c.power)))
    n=sum(lookup(x).land for x in hand)
    spells=[lookup(x) for x in hand if not lookup(x).land]
    colors=set().union(*map(sources,hand)) if hand else set()
    missing={k for c in spells for k in c.colors}-colors
    why=[plural(n,'terrain'),plural(f['tot'],'sort')+f" à deux manas ou moins dans tes couleurs"]
    if f['acceleration']:why.append('accélération de mana')
    if f['bloquees']:why.append(plural(f['bloquees'],'carte')+' dont la couleur manque'+(f" ({painted(missing)})" if missing else ''))
    if f['cheres']>1:why.append(plural(f['cheres'],'carte')+' à cinq manas ou plus')
    text=', '.join(why)+'.'
    side='' if play is not None else ' Moyenne entre jeu et pioche.'
    if mulligans:
        rows=(data.data['after']['2'] if data else {})
        rate=[x/m for k,(m,x) in rows.items() if m and (play is None or k==('jeu' if play else 'pioche'))]
        note=f"Après un second mulligan, les joueurs ne gagnent plus que {percent(sum(rate)/len(rate))} des parties." if rate else ''
        focus='Mulligan possible' if n in (0,6,7) else 'Garde si tu peux jouer'
        return Hint('Après mulligan',text[0].upper()+text[1:],focus,'Garde les terrains et les sorts jouables tôt. Remets dessous ce qui coûte cher ou manque de couleur.',note,data.source if data else '')
    if n in (0,6,7) or n==1 and not f['acceleration']:
        return Hint('Cas rare dans les données',text[0].upper()+text[1:],'Mulligan' if n!=1 else 'Main très risquée','Trop peu de mains semblables pour donner un chiffre fiable. Le bon sens va vers le mulligan.','',data.source if data else '')
    if not data:return Hint('Sans statistiques','',('Garde' if 2<=n<=4 and f['tot'] else 'Main fragile'),text[0].upper()+text[1:],'','Estimation d’après les cartes.')
    keep,mull,habit=data.hand(hand,play)
    gap=keep-mull
    focus='Garde' if gap>=.06 else 'Garde, main fragile' if gap>=0 else 'Main limite'
    tip=text[0].upper()+text[1:]
    if gap<0:tip+=' Garder ou repartir se valent dans les données. Écoute ton plan de jeu.'
    elif gap<.06:tip+=' Elle reste préférable à un mulligan, qui coûte une carte.'
    return Hint(f'Gardée {percent(keep)} · mulligan {percent(mull)}',f'Victoires estimées pour un joueur moyen avec une main de ce profil.{side}',focus,tip,
        f'Les joueurs à 60 % et plus gardent {percent(habit)} des mains semblables.',data.source)

def turn(archive):
    """Risques du moment, d’après les seules cartes et couleurs adverses déjà visibles."""
    r,seat=archive.replay,archive.seat
    t=r.turns[-1]
    f=t['frames'][-1]
    own=[p for p in f['board'] if p['side']=='me']
    opp=[p for p in f['board'] if p['side']=='opp']
    land=lambda p:lookup(p['card']).land
    ready=lambda side:sum(land(p) and not p['tapped'] for p in side)
    total=sum(map(land,opp))
    seen=archive.watch.seen
    colors=''.join(k for k in 'WUBRG' if k in archive.watch.colors)
    detail=f'Terrains dégagés · toi {ready(own)}  /  en face {ready(opp)}'
    evidence='Vu · '+', '.join(list(seen.values())[-4:]) if seen else 'Aucun sort adverse vu pour l’instant.'
    label='Adversaire '+painted(colors) if colors else 'Couleurs adverses inconnues'
    data=load()
    if not f['known'] or not data or not colors:
        return Hint(label,evidence,'Développe ton jeu','Pose tes menaces dans l’ordre de ta courbe. Je préciserai les risques dès que ses couleurs seront visibles.','',detail)
    mine=bool(t['me'])
    free=ready(opp)
    now,later=opened(free),stage(total+(1 if mine else 0))
    p={k:data.risk.rate(k,colors,now if k in ('contre','retrait') else later) for k in FAMILIES}
    avg={k:data.risk.mean(k,now if k in ('contre','retrait') else later) for k in FAMILIES}
    def line(k,mana):
        names=data.names(k,colors,mana,seen)
        return f"{FAMILIES[k]} {percent(p[k])} (moyenne {percent(avg[k])})"+(' · surtout '+', '.join(names) if names else '')
    # Un risque ordinaire n’est pas une information : il doit dépasser le seuil et la moyenne.
    high={k for k in FAMILIES if p[k]>=max(FLOOR[k],avg[k])}
    quick=[line(k,free) for k in ('contre','retrait') if k in high]
    slow=[line(k,total+1) for k in ('balayage','reanimation','tour') if k in high]
    watch=[]
    if quick:watch+=['Pendant ton tour, avec '+plural(free,'terrain')+' dégagé'+('s' if free>1 else '')+' en face',*quick]
    if slow:watch+=['À son prochain tour' if mine else 'Pendant son tour',*slow]
    if not watch:watch=['Aucune grande famille de réponses ne ressort avec ces couleurs et ce mana.']
    creatures=[x for x in own if x['power'] is not None and lookup(x['card']).creature]
    held=[lookup(n) for n in f['hand'] if n and lookup(n).creature]
    grave=[lookup(n) for n in f.get('grave',{}).get('opp',[]) if n and lookup(n).creature and lookup(n).cmc>=6]
    if grave and 'B' in colors:
        focus,tip='Surveille son cimetière',f'{grave[-1].name} peut revenir en jeu. Garde de quoi répondre ou exiler, si tu en as.'
    elif mine and p['contre']>=.1:
        focus,tip='Un contre est plausible','Commence par le sort que tu acceptes de perdre. Garde le plus important pour un tour où il aura moins de mana.'
    elif 'balayage' in high and len(creatures)>=3 and held:
        focus,tip='Garde une menace en main',f'Tu as déjà {len(creatures)} créatures en jeu. Si elles suffisent à gagner, n’ajoute pas {held[0].name} sans raison.'
    elif mine and 'retrait' in high and p['retrait']>=.05:
        focus,tip='Un retrait est plausible','Évite de miser ton tour sur une seule créature. Équipement et bonus passent mieux quand il n’a plus de mana.'
    elif p['reanimation']>=.05:
        focus,tip='Réanimation plausible','Une grosse créature défaussée ou mise au cimetière est un signal. Accélère si tu n’as pas de réponse.'
    else:focus,tip='Développe ton jeu','Pas de risque marqué. Utilise tout ton mana et compare tes dégâts à ceux du retour.'
    watch.append('Fréquences observées, pas une lecture de sa main. '+data.source)
    return Hint(label,evidence,focus,tip,'\n'.join(watch),detail)

def live(archive):
    r=archive.replay
    if not r.turns or not r.turns[-1]['frames']:
        if not r.openers:return None
        hand=tuple(r.openers[-1])
        play=None if r.active is None else r.active==archive.seat
        return (archive.mid,0,hand,[],opening(hand,play,len(r.openers)-1))
    t=r.turns[-1]
    f=t['frames'][-1]
    return (archive.mid,t['no'],tuple(f['hand']),f['board'],turn(archive))

def chat_context(snapshot):
    from discussion import Context
    from replay import describe_card,name
    mid,t,hand,board,h=snapshot
    title='Cube · '+(f'Tour {t}' if t else 'Main initiale')
    tip='\n'.join(x for x in (h.focus,h.tip,h.label,h.evidence,h.watch,h.detail) if x)
    body='Partie de Powered Cube. '+title+'\nConseil : '+tip+'\nMain visible : '+', '.join(name(n) for n in hand if n)
    for k,where in [('me','Ton champ'),('opp','En face')]:
        body+='\n'+where+' : '+', '.join(describe_card(p) for p in board if p['side']==k)
    for n in list(dict.fromkeys(list(hand)+[p['card'] for p in board]))[:14]:
        if n and not lookup(n).land:body+='\n'+name(n)+' · '+lookup(n).text[:300]
    return Context(mid,title,body,tip,tip,{})
