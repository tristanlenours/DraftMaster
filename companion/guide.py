"""Guide de jeu du deck conseillé après le draft : synergies, pièges, forces, faiblesses et plan de partie.

Lumen calcule un premier guide sur le PC. Claude peut l’approfondir à partir du texte exact des cartes : chaque point est relu,
puis contrôlé ici, et un point douteux est retiré sans perdre les autres."""
import json,re
from collections import Counter
from functools import lru_cache
from math import comb
import commentaire
from coach import NAMES,lookup
from commentaire import HINTS,also,answer,note,painted,percent,plural,fast
from construction import BASICS,mana,mox
from lecture import LINKS

DECK=40
WIDTH=280
LANDS=dict(zip('WUBRG',['plaine','île','marais','montagne','forêt']))

def pips(c,pair):
    """Symboles demandés dans chaque couleur du deck. Un hybride payable des deux façons compte pour moitié."""
    parts=c.text.split('\n')[0].split(' · ')
    cost=parts[1] if len(parts)>1 and not c.land else ''
    out=dict.fromkeys(pair,0)
    for g in re.findall(r'\(([^)]*)\)',cost):
        mine=[k for k in pair if k in g]
        for k in mine:out[k]+=1/len(mine)
    for k in re.sub(r'\([^)]*\)','',cost):
        if k in out:out[k]+=1
    return out

def chance(sources,wanted,seen):
    """Probabilité d’avoir au moins ce nombre de sources parmi les cartes vues."""
    return 1-sum(comb(sources,k)*comb(DECK-sources,seen-k) for k in range(wanted) if seen>=k)/comb(DECK,seen)

def basics(spells,lands,pair):
    """Partage des terrains de base qui rend les sorts lançables le plus souvent, avec les sources obtenues."""
    room=max(0,DECK-len(spells)-len(lands))
    fixed={k:sum(k in mana(c) for c in lands)+sum(mox(c)==k for c in spells) for k in pair}
    def value(n):
        have={pair[0]:fixed[pair[0]]+n,pair[1]:fixed[pair[1]]+room-n}
        total=0
        for c in spells:
            odds=1
            for k,v in pips(c,pair).items():
                if v>=1:odds*=chance(have[k],int(v),min(12,6+max(2,c.cmc)))
            total+=odds
        return total
    n=max(range(room+1),key=lambda n:(round(value(n),6),-abs(2*n-room)))
    split={pair[0]:n,pair[1]:room-n}
    return split,{k:fixed[k]+split[k] for k in pair}

def lines(c):return [x.strip().casefold() for x in c.text.split('\n')[1:]]
def has(c,word):return any(x==word or x.startswith(word+',') or x.startswith(word+' (') for x in lines(c))
def body(c):
    """Endurance imprimée, si elle est fixe."""
    m=re.search(r'·\s*[\d*]+/(\d+)\s*$',c.text.split('\n')[0])
    return int(m[1]) if m else None
def evasive(c):return c.creature and (has(c,'vol') or 'ne peut pas être bloqué' in c.text)
def short(c):
    """Nom sans son titre : une virgule de plus rend une liste illisible."""
    return c.name.split(',')[0]
def named(cards,limit=3):return also([short(c) for c in cards[:limit]])
def smooth(text):return re.sub(r'\b([Dd])e (?=[AEIOUÉÈÊÎÔ])',r'\1’',text)
def powered(c):
    """Capacité activée d’un permanent : « coût : effet »."""
    return any(re.match(r'(\{[^}]+\}|[+−-]?\d+\b|retirez|sacrifiez|payez)[^.]*? ?: ',x) for x in lines(c))

def style(spells):
    """Façon de gagner, d’après la composition."""
    bodies=[c for c in spells if c.creature]
    counters=[c for c in spells if 'contre' in c.tags and not c.creature]
    quick=[c for c in bodies if evasive(c) or has(c,'flash')]
    mean=sum(c.cmc for c in spells)/max(1,len(spells))
    if len(bodies)>=10 and len(counters)>=2 and len(quick)>=3:return 'tempo'
    if len(bodies)>=13 and mean<=2.8:return 'pression'
    if len(bodies)<=9 and sum(map(answer,spells))>=7:return 'contrôle'
    return 'équilibre'
PLANS=dict(
 tempo=('Tempo','Pose une menace tôt, protège-la et gagne avant que l’adversaire ne se stabilise.'),
 pression=('Pression','Occupe la table dès les premiers tours et force l’adversaire à répondre à chaque tour.'),
 contrôle=('Contrôle','Réponds à l’essentiel, prends l’avantage aux cartes, puis conclus avec peu de menaces.'),
 équilibre=('Milieu de partie','Échange tes cartes contre les siennes au début, puis impose tes meilleures menaces.'))

def link(a,b,text):return dict(cards=[a.id,b.id],text=smooth(text))
def pairs(cards):
    """Synergies et pièges que le texte des cartes suffit à prouver."""
    good,bad=[],[]
    blinks=[c for c in cards if 'blink' in c.tags]
    for keeper in (c for c in cards if "n’a pas été lancée, exilez" in c.text.replace("'",'’') ):
        for c in blinks:
            good.append(link(keeper,c,f'Avec {short(keeper)} en jeu, une créature adverse exilée par {short(c)} ne revient pas.'))
            bad.append(link(keeper,c,f'N’exile pas tes propres créatures avec {short(c)} tant que {short(keeper)} est en jeu : elles seraient perdues.'))
    for c in cards:
        m=re.search(r'capacités activées des ([^.]*?) ne peuvent pas être activées',c.text)
        if not m:continue
        kinds=[k for k in ('artefact','créature','planeswalker') if k in m[1]]
        hit=[x for x in cards if x.id!=c.id and not x.land and any(k in x.text.split('\n')[0].casefold() for k in kinds) and powered(x)]
        if hit:bad.append(dict(cards=[c.id,*[x.id for x in hit[:5]]],text=f'{short(c)} bloque aussi {named(hit,5)} de ton côté. Pose-le quand il gêne plus l’adversaire que toi.'))
    for c in cards:
        if re.search(r'adversaires ne peuvent pas lancer de sorts pendant votre tour',c.text):
            big=sorted((x for x in cards if x.id!=c.id and not x.land and x.cmc>=3 and not has(x,'flash') and 'éphémère' not in x.text.split('\n')[0].casefold()),key=lambda x:-x.cmc)
            if big:good.append(dict(cards=[c.id,big[0].id],text=f'Avec {short(c)} en jeu, l’adversaire ne peut pas contrer {short(big[0])} pendant ton tour.'))
    used=set()
    for (x,y),text in LINKS.items():
        for a in (c for c in cards if x in c.tags):
            b=next((c for c in cards if y in c.tags and c.creature and c.id!=a.id and (a.id,x) not in used),None)
            if b:
                used.add((a.id,x))
                good.append(link(a,b,text.format(a=short(a),b=short(b))))
    return good,bad

@lru_cache(maxsize=8)
def base(event,ids,pair):
    """Guide calculé. ids : le deck construit, ou les cartes gardées par le tri quand les terrains de base manquent."""
    cards=[lookup(n) for n in ids]
    plain=[c for c in cards if c.land and c.en in BASICS.values()]
    spells,lands=[c for c in cards if not c.land],[c for c in cards if c.land and c not in plain]
    bodies=[c for c in spells if c.creature]
    rate=lambda c:-note(event,c)
    split,sources=basics(spells,lands,pair) if len(pair)==2 else ({},{k:len(lands)+len(plain) for k in pair})
    ideal=dict(split)
    if plain:
        split={k:sum(c.en==BASICS[k] for c in plain) for k in pair}
        sources={k:sum(k in mana(c) for c in lands+plain)+sum(mox(c)==k for c in spells) for k in pair}
    kind=style(spells)
    good,bad=pairs(spells)
    fly=sorted(filter(evasive,bodies),key=rate)
    ramp=[c for c in spells if fast(c.id)]
    late=sorted((c for c in spells if c.cmc>=4 and 'contre' not in c.tags),key=rate)
    draw=sorted((c for c in spells if 'pioche' in c.tags),key=rate)
    solid=[c for c in spells if c.removal]
    counters=[c for c in spells if 'contre' in c.tags and not c.creature]
    early=sorted((c for c in bodies if c.cmc<=2),key=rate)
    frail=[c for c in bodies if (body(c) or 9)<=2]
    best=sorted((c for c in bodies if c.cmc<=3),key=rate)[:2]
    strong,weak=[],[]
    if len(fly)>=3:strong.append(f'{plural(len(fly),"créature")} difficiles à bloquer, dont {named(fly)}.')
    if ramp:strong.append(f'Des départs explosifs avec {named(ramp)}.')
    if late:strong.append(f'De quoi conclure une longue partie : {named(late)}.')
    if len(draw)>=3:strong.append(f'{plural(len(draw),"source")} de pioche, dont {named(draw,2)}.')
    if len(early)>=6:strong.append(f'Un début de partie régulier : {plural(len(early),"créature")} à deux manas ou moins.')
    if len(solid)>=6:strong.append(f'{plural(len(solid),"réponse")} aux menaces déjà posées.')
    if len(solid)<6:weak.append((f'{plural(len(solid),"carte")} seulement pour éliminer une menace déjà posée : {named(solid,4)}.' if solid else 'Rien pour éliminer une menace déjà posée.')+(' Un contresort n’aide plus une fois la créature en jeu.' if counters else ''))
    if bodies and len(frail)>=len(bodies)*.55:weak.append(f'{len(frail)} créatures sur {len(bodies)} ont deux d’endurance ou moins : crains les sorts qui balaient la table.')
    double={k:[c for c in spells if pips(c,pair)[k]>=2 and c.cmc<=3] for k in pair}
    for k in pair:
        if len(double[k])>=2:
            odds=chance(sources[k],2,9)
            if odds<.75:weak.append(f'{plural(len(double[k]),"carte")} demandent deux manas de {NAMES[k]} : tu les auras au tour 3 environ {percent(odds)} du temps.')
    if len(early)<4:weak.append(f'Peu de présence au début : {plural(len(early),"créature")} à deux manas ou moins.')
    if len(late)<2 and len(draw)<3:weak.append('Peu de ressources si la partie dure.')
    if len(bodies)<9 and not late:weak.append(f'{plural(len(bodies),"menace")} seulement : protège-les.')
    start=f'Garde une main avec {" et ".join("du "+NAMES[k] for k in pair)}, deux à quatre terrains et un sort à jouer avant le tour 3.'
    play=[dict(when='Main de départ',text=start)]
    if best:play.append(dict(when='Premiers tours',text=f'Tes meilleures créatures à trois manas ou moins : {named(best)}.'+(' Garde ensuite du mana pour un contresort.' if kind=='tempo' and counters else '')))
    instant=[c for c in bodies if has(c,'flash')]
    if instant and counters:play.append(dict(when='Tour adverse',text=f'Passe avec du mana disponible : contre le sort qui compte, sinon pose {named(instant)} en fin de tour.'))
    play.append(dict(when='Contre un deck rapide',text='Bloque et échange tôt. '+(f'Garde {named(sorted(solid,key=lambda c:c.cmc),2)} pour la menace qui te dépasse.' if solid else 'Ta vie est une ressource limitée.')))
    play.append(dict(when='Contre un deck contrôle',text='Une ou deux menaces en jeu suffisent : garde les autres en main contre un sort qui balaie la table.'))
    if late:play.append(dict(when='Fin de partie',text=f'Cherche {named(late,2)} et protège ton avance.'))
    head=PLANS[kind]
    return dict(title=head[0],plan=head[1],synergies=good[:5],traps=bad[:3],strengths=strong[:4],weaknesses=weak[:4],play=play[:6],
        mana=footing(split,ideal,sources,bool(plain)))

def footing(split,ideal,sources,built):
    """Sources de mana du deck et, si le partage peut nettement s’améliorer, la correction."""
    count=lambda d:also([f'{n} marais' if k=='B' else plural(n,LANDS[k]) for k,n in d.items() if n])
    have=' et '.join(f'{n} sources pour le {NAMES[k]}' for k,n in sources.items())
    if not built:return f'Ajoute {count(split)} : {have}.' if any(split.values()) else ''
    # Un seul terrain d’écart ne change presque rien.
    better=len(ideal)==2 and sum(ideal.values())==sum(split.values()) and any(abs(ideal[k]-split[k])>1 for k in ideal)
    return have[:1].upper()+have[1:]+'.'+(f' {count(ideal).capitalize()} rendraient tes sorts plus réguliers.' if better else '')

SYSTEM="""Tu es Lumen, coach de Magic experte. Le draft est fini. Tu expliques au joueur, en le tutoyant, comment gagner avec CE deck. Français simple, phrases courtes, aucun mot anglais sauf les noms des cartes, à citer sans les traduire, aucun Markdown.

Tu disposes du texte exact de chaque carte. C’est ta seule source : n’ajoute aucune capacité de mémoire, aucune carte absente, aucun chiffre absent du dossier.
Avant d’écrire une interaction, vérifie les deux textes mot à mot : qui est visé, à quel moment, « jusqu’à » ou « chaque », jeton ou carte, lancée ou mise en jeu.
Un Mox de ses couleurs compte comme un terrain : ne reproche pas au joueur d’avoir un terrain de moins pour chaque Mox.
Règles utiles : mettre une carte en main n’est pas piocher. Une capacité de mana d’artefact est une capacité activée. Une carte qui revient de l’exil n’a pas été lancée. Un jeton exilé disparaît. Les blessures de combat arrivent après le début du combat. Une restriction qui ne dit pas « adversaire » te touche aussi. Un contresort ne fait rien contre un permanent déjà en jeu.

Champs :
plan : une ou deux phrases, la façon de gagner.
synergies : 3 à 5 duos ou trios de cartes, les plus utiles et les moins évidents, avec le geste à faire et son ordre.
pieges : 0 à 3 cas où une carte du deck en gêne une autre ou se joue facilement mal.
forces : 2 à 4 phrases. faiblesses : 2 à 4 phrases franches, avec la parade quand elle existe.
jouer : 5 à 6 conseils concrets, un par moment : main de départ, premiers tours, tour adverse, contre un deck rapide, contre un deck contrôle, contre un deck combo ou fin de partie. Cite les cartes.
Chaque texte fait au plus 230 caractères. Écris les noms des cartes exactement comme dans le dossier, entre « et ». Ne promets pas de victoire."""
SHAPE='{"plan":"…","synergies":[{"cartes":["nom","nom"],"texte":"…"}],"pieges":[{"cartes":["nom"],"texte":"…"}],"forces":["…"],"faiblesses":["…"],"jouer":[{"moment":"…","texte":"…"}]}'
AGAIN='Relis maintenant ton guide en arbitre sévère. Pour chaque phrase, retrouve dans le dossier les mots exacts qui la prouvent. Corrige ou supprime tout point faux, douteux ou banal. Renvoie le guide complet corrigé, dans le même format JSON, sans commentaire.'

def dossier(event,ids,pair,first):
    """Faits remis à Claude : le deck conseillé, le texte des cartes et ce que Lumen a déjà calculé."""
    count=Counter(ids)
    cards=[lookup(n) for n in count]
    rows=[f'DECK : 40 cartes, {painted(pair)}, Magic Arena, cube en draft, parties en une manche.',first['mana'],
        'CALCULS DE LUMEN : style '+first['title']+'. '+' '.join(first['strengths']+first['weaknesses']),'','SORTS :']
    show=lambda c:f'«{short(c)}» · '+' '.join(c.text.split('\n'))+(' · À SAVOIR : '+HINTS[c.en] if c.en in HINTS else '')
    rows+=[show(c) for c in cards if not c.land]
    basic=[c for c in cards if c.land and c.en in BASICS.values()]
    if basic:rows.append('\nTERRAINS DE BASE : '+', '.join(f'{count[c.id]} «{c.name}»' for c in basic))
    rows+=['','TERRAINS SPÉCIAUX :']+[show(c) for c in cards if c.land and c not in basic]
    return '\n'.join(rows)

fold=lambda s:s.casefold().replace('’',"'").replace('\xa0',' ')
def bare(text,names):
    """Texte sans les noms de cartes, qui sont en anglais."""
    for n in sorted(names,key=len,reverse=True):text=text.replace(n,' ')
    return text
def faults(text,facts,deck,titles,width=WIDTH):
    """Raisons de retirer un point du guide."""
    bad=[]
    if not text or len(text)>width:bad.append('longueur')
    said=fold(text)
    for n in re.findall(r'«\s*(.*?)\s*»',said):
        if n not in deck:bad.append('carte inconnue : '+n)
    words=re.findall(r"[\w'-]+",re.sub(r'[«»]',' ',said))
    for size in (2,3,4,5):
        for i in range(len(words)-size+1):
            n=' '.join(words[i:i+size])
            if n in titles and n not in facts:bad.append('carte hors deck : '+n)
    for n in re.findall(r'\d+',said):
        if not re.search(rf'(?<![\d,]){n}(?!,?\d)',facts):bad.append('chiffre absent : '+n)
    if re.search(r'\b(early|late|midgame|game|board|removal|curve|lands?|setup|value|sweepers?|wipes?)\b',bare(said,deck)):bad.append('mot anglais')
    if re.search(r'victoire (est |sera )?(assurée|garantie|certaine)|imbattable',said):bad.append('victoire promise')
    return bad

def clean(r,facts,ids,titles):
    """Points de Claude qui passent le contrôle, ou None s’il n’en reste pas assez pour un guide."""
    deck={}
    for n in ids:
        name=fold(lookup(n).name)
        deck[name]=n
        deck.setdefault(name.split(',')[0],n)
    facts=fold(facts)
    tidy=lambda x:re.sub(r'\s+',' ',re.sub(r'[*"“”]','',str(x or ''))).strip()
    plain=lambda x:re.sub(r'«\s*(.*?)\s*»',r'\1',x)
    ok=lambda x:not faults(x,facts,deck,titles)
    many=lambda k:r.get(k) if isinstance(r.get(k),list) else []
    def linked(k,least,limit):
        out=[]
        for x in many(k):
            if not isinstance(x,dict):continue
            text=tidy(x.get('texte'))
            names=[fold(tidy(n)).strip('« »') for n in x.get('cartes') or [] if isinstance(n,str)]
            if len(names)>=least and all(n in deck for n in names) and ok(text):out.append(dict(cards=list(dict.fromkeys(deck[n] for n in names))[:4],text=plain(text)))
        return out[:limit]
    simple=lambda k:[plain(t) for x in many(k) if ok(t:=tidy(x))][:4]
    play=[dict(when=tidy(x.get('moment'))[:40],text=plain(t)) for x in many('jouer') if isinstance(x,dict) and x.get('moment') and ok(t:=tidy(x.get('texte')))][:6]
    plan=tidy(r.get('plan'))
    out=dict(plan=plain(plan) if ok(plan) else '',synergies=linked('synergies',2,5),traps=linked('pieges',1,3),strengths=simple('forces'),weaknesses=simple('faiblesses'),play=play)
    return out if len(out['synergies'])>=2 and len(play)>=3 and out['weaknesses'] else None

def merge(first,deep):
    """Le calcul garde le mana et comble ce que Claude n’a pas fourni."""
    return dict(first,**{k:v for k,v in (deep or {}).items() if v})

def job(system,shape,again,body,check,reason):
    """Demande à Claude en deux temps : écrire, puis se relire. Rien n’est montré sans la relecture ni le contrôle."""
    from narration import expert,parse
    def ask(model,job):
        try:
            expert.ask(system,body+job['hint'],150,shape)
            return parse(expert.ask(system,again,150,shape))
        finally:expert.close()
    def review(r,job):
        out=check(r)
        if out:return out
        job['tries']+=1
        job['bad']=[reason]
        return None
    return dict(body=body,tries=0,hint='',bad=[],ask=ask,review=review)

def request(event,ids,pair):
    """Travail remis au narrateur. À appeler sur le thread propriétaire de la base Arena."""
    from narration import titles
    first=base(event,ids,pair)
    body=dossier(event,ids,pair,first)
    known=titles()
    return job(SYSTEM,SHAPE,AGAIN,body,lambda r:clean(r,body,ids,known),'guide incomplet')

@lru_cache(maxsize=16)
def colours(event,ids):return commentaire.State(event,ids).pair

def text(g):
    """Guide transmis au coach pendant la partie."""
    rows=['BRIEF DU DECK, préparé avant la partie. Rappelle un piège ou une synergie quand les cartes citées sont en main ou en jeu.','Plan · '+g['title']+'. '+g['plan']]
    for k,title in (('synergies','Synergie'),('traps','Piège')):rows+=[title+' · '+x['text'] for x in g[k]]
    rows+=['Force · '+x for x in g['strengths']]+['Faiblesse · '+x for x in g['weaknesses']]+[x['when']+' · '+x['text'] for x in g['play']]
    return '\n'.join(rows)

def reminders(g,hand,board,limit=2):
    """Pièges puis synergies dont les cartes sont réunies dans ta main ou sur ton champ."""
    same=lambda n:lookup(n).en
    mine={same(n) for n in hand if n}|{same(p['card']) for p in board if p['side']=='me' and p['card']}
    out=[]
    for kind in ('traps','synergies'):
        for x in g[kind]:
            names=[same(n) for n in x['cards']]
            # La première carte porte le piège : sans elle, rien à craindre.
            if sum(n in mine for n in names)>=min(2,len(names)) and (kind=='synergies' or names[0] in mine):out.append(dict(kind=kind,text=x['text']))
    return out[:limit]

class Shelf:
    """Textes déjà écrits, pour ne pas redemander un guide à chaque ouverture de Lumen."""
    def __init__(self,path=None,limit=60):
        self.path,self.limit=path,limit
        self.rows={}
        try:self.rows=json.loads(path.read_text(encoding='utf8')) if path else {}
        except (OSError,ValueError):pass
        if not isinstance(self.rows,dict):self.rows={}
    def get(self,key):return self.rows.get(repr(key))
    def drop(self,key):self.rows.pop(repr(key),None)
    def put(self,key,value):
        if self.rows.get(repr(key))==value:return
        self.rows.pop(repr(key),None)
        self.rows[repr(key)]=value
        self.rows=dict(list(self.rows.items())[-self.limit:])
        if not self.path:return
        try:self.path.write_text(json.dumps(self.rows,ensure_ascii=False),encoding='utf8')
        except OSError:pass
