"""Conseils locaux explicables. Chaque écart entre la note brute et la note pour le deck est nommé et chiffré.

Les couleurs portent presque tout l’effet mesurable du contexte : une carte hors couleurs perd une part de sa valeur.
Les autres repères (rôle, plan, courbe) départagent des cartes proches et ne renversent pas un écart net."""
from collections import Counter
from functools import lru_cache
from dataclasses import dataclass
import re
from extract import db,card,loc

PALETTE='WUBRG'
NAMES=dict(zip(PALETTE,'blanc bleu noir rouge vert'.split()))
# Repères individuels pour les cartes à forte incidence en cube.
REFERENCE={}
for weight,names in [
 (10,'Black Lotus|Time Walk|Ancestral Recall|Mox Pearl|Mox Sapphire|Mox Jet|Mox Ruby|Mox Emerald|Sol Ring|Mana Crypt'),
 (8.5,"Umezawa's Jitte|Ancient Tomb|Oko, Thief of Crowns|Orcish Bowmasters|Strip Mine|Library of Alexandria|Ragavan, Nimble Pilferer|Demonic Tutor|Broadside Bombardiers|Ajani, Nacatl Pariah|Phlage, Titan of Fire's Fury|Solitude|Lightning Bolt|Ouroboroid|Badgermole Cub"),
 (7.4,"Esper Sentinel|Sheoldred, the Apocalypse|Fatal Push|Swords to Plowshares|Galvanic Discharge|Lightning Helix|Phelia, Exuberant Shepherd|Palace Jailer|Fury|Seasoned Pyromancer|The Wandering Emperor|Vampiric Tutor|Mana Drain|Sheoldred's Edict|Hullbreacher|Screaming Nemesis|Dragon's Rage Channeler|Captain James T. Kirk|Stingcaster Mage|Chrome Mox|Hexdrinker|Reanimate|Thoughtseize|Brainstorm|Ponder"),
 (6.6,"Showdown of the Skalds|Loran of the Third Path|Restoration Angel|Hero of Bladehold|Reprieve|Oust|Abrade|Sear|Figure of Destiny|Samut, Hazoret's Champion|Kellan, Planar Trailblazer|Balance|Timetwister"),
 (2.4,"Doomsday|Chain of Smog|Grindstone|Unmarked Grave|Thassa's Oracle|Oath of Druids|Lion's Eye Diamond")]:
    REFERENCE.update(dict.fromkeys(names.split('|'),weight))

@dataclass(frozen=True)
class Card:
    id:int
    name:str
    en:str
    colors:str
    cmc:int
    creature:bool
    land:bool
    removal:bool
    power:float
    tags:frozenset
    text:str
    fr:str=''

@lru_cache(maxsize=6000)
def lookup(n):
    r=db.execute('select Types,FrameColors,Order_CMCWithXLast,AbilityIds,Power,Toughness,Rarity from Cards where GrpId=?',(n,)).fetchone()
    if not r:return Card(n,f'Carte inconnue · {n}','','',0,False,False,False,-100,frozenset(),'')
    types,frame,mv,abilities,p,t,rarity=r
    c=card(n)
    en=c['en']
    rules=' '.join(loc(x.split(':')[-1],'enUS') for x in abilities.split(',') if x).lower()
    land='5' in types.split(',')
    creature='2' in types.split(',')
    colors=''.join(PALETTE[int(i)-1] for i in frame.split(',') if i in ('1','2','3','4','5')) if land else ''.join(x for x in PALETTE if x in c['mana'])
    mv=(mv or 0)%1000
    removal=bool(re.search(r'(destroy|exile) (up to one |another )?target (non\w+ |tapped |attacking |blocking )?(creature|permanent)|deals? (\d+|x) damage to (any target|target (creature|permanent))|target creature gets -\d+/-\d+|destroy all creatures|exile all creatures',rules)) or en in ('Solitude','Galvanic Discharge','Oust',"Sheoldred's Edict",'Palace Jailer','Phlage, Titan of Fire\'s Fury')
    tags=frozenset(k for k,pattern in {
      'jetons':r'create[^.]*creature token','équipement':r'equip \{','arrivée':r'when [^.]{1,65}enters',
      'blink':r'exile [^.]*return (it|that card)','sort':r'(?!)' if not {'4','10'}.intersection(types.split(',')) else '.*',
      'prouesse':r'prowess|whenever you cast [^.]*noncreature','sacrifice':r'sacrifice (another|a creature)',
      'attaque':r'creatures you control (get|have)','contre':r'counter (up to one )?target','pioche':r'draw (a|two|three|\d+) cards?'
    }.items() if re.search(pattern,rules))
    if en in ('Phelia, Exuberant Shepherd','Flickerwisp','Restoration Angel'):
        tags=tags|{'blink'}
        removal=False
    if en in ('Captain James T. Kirk','Palace Jailer','Loran of the Third Path'):tags=tags|{'arrivée'}
    if en=='Stingcaster Mage':tags=tags|{'flashback'}
    if en=='Balance':removal=False
    base=3.1+0.22*max(0,rarity-2)
    if creature:
        base+=.7+.45*bool(re.search(r'flying|haste|menace|lifelink|deathtouch',rules))
        if p.isdigit() and t.isdigit():base+=max(-.6,min(.8,(int(p)+int(t)-2*mv)*.22))
    if removal:base+=2.1 if mv<=3 else 1.4
    if 'pioche' in tags:base+=.65
    if 'jetons' in tags:base+=.6
    if 'planeswalker' in c['kind'].lower():base+=1.8
    if land:base=5.1 if len(colors)>1 else 2.3
    if rarity==1 and land:base=.1
    text=' · '.join(filter(None,[c['kind'],c['mana'],c['pt']]))+'\n'+'\n'.join(c['rules'])
    return Card(n,c['name'],en,colors,mv,creature,land,removal,REFERENCE.get(en,base),tags,text,c['fr'])

# Part de valeur perdue hors couleurs, au début puis quand le deck est formé. Relevé sur 1 076 choix de Powered Cube :
# un tiers dès les premiers choix, la moitié ensuite.
OPEN,SETTLED=.33,.5
# Perte ajoutée pour un terrain qui ne produit aucune couleur du deck.
STRAY=.35
# En dessous, une carte n’a plus de valeur à perdre.
FLOOR=1.8
# Les repères de coaching ne s’ajoutent pas au-delà.
CAP=.5
PAIRS=[('blink','arrivée'),('flashback','sort'),('prouesse','sort'),('équipement','jetons'),('sacrifice','jetons'),('attaque','jetons')]

@lru_cache(maxsize=6000)
def needs(c):
    """Couleurs exigées, une entrée par symbole distinct. Un symbole hybride se paie avec l’une ou l’autre ; le mana phyrexian, avec des points de vie."""
    if c.land:return ()
    head=c.text.split('\n')[0]
    groups=re.findall(r'\(([^)]*)\)',head)
    if not groups:return tuple(c.colors)
    solid=''.join(k for k in PALETTE if re.search(rf'(?:^|[ \d]){k}+(?:$|[ (\d])',re.sub(r'\([^)]*\)',' ',head.split(' · ')[1] if ' · ' in head else '')))
    hybrid={''.join(k for k in PALETTE if k in g) for g in groups if 'P' not in g and '2' not in g}
    return tuple(solid)+tuple(sorted(g for g in hybrid if g and not set(g)&set(solid)))

def missing(c,pair):
    """Couleurs demandées que le duo ne fournit pas."""
    return ''.join(dict.fromkeys(k for g in needs(c) if not set(g)&set(pair) for k in g[:1]))

def votes(pool,rate):
    count=Counter()
    for c in pool:
        if c.land:
            # Un biland penche un peu vers ses couleurs, sans engager le deck.
            if 1<len(c.colors)<4:
                for k in c.colors:count[k]+=.1
            continue
        for k in c.colors:count[k]+=max(.2,min(2,rate(c)/5))/len(c.colors)
    return count

def profile(pool,rate=lambda c:c.power):
    count=votes(pool,rate)
    pair=''.join(k for k,v in count.most_common(2) if v>=.6)
    playable=[c for c in pool if not c.land and c.en and not missing(c,pair)]
    return pair,playable

@dataclass(frozen=True)
class Advice:
    """Une carte du booster : note brute, note pour ce deck et raisons chiffrées de l’écart."""
    card:Card
    raw:float
    score:float
    parts:tuple
    why:str

def appraise(pack,pool,dataset=None,plan=None):
    """Classement du booster. plan donne le rôle d’une carte dans le plan le plus proche du pool : 3 pour une carte clé, 1 pour un soutien."""
    rated=bool(dataset and dataset.rated)
    rate=dataset.rating if rated else lambda c:c.power
    pair,playable=profile(pool,rate)
    count=votes(pool,rate)
    order=[v for _,v in count.most_common(2)]+[0,0]
    # Une couleur compte pleinement si elle pèse autant que la deuxième du deck.
    bar=max(order[1],.35*order[0],.5)
    fit=lambda group:max(min(1,count[k]/bar) for k in group)
    early=sum(c.creature and c.cmc<=2 for c in playable)
    answers=sum(c.removal or 'contre' in c.tags for c in playable)
    creatures=sum(c.creature for c in playable)
    top=sum(c.cmc>=5 for c in playable)
    tags=Counter(tag for c in playable for tag in c.tags)
    spells=sum(not c.land for c in pool)
    depth=min(1,spells/12)
    loss=0 if not spells else OPEN+(SETTLED-OPEN)*depth
    def evaluate(c):
        raw=rate(c)
        if not c.en:return Advice(c,raw,raw,(),'Carte absente de la base Arena.')
        parts=[]
        facts=[]
        value=max(0,raw-FLOOR)
        if dataset and not rated and (metric:=dataset.measure(c)) and abs(metric[2])>=.05:parts.append(('Résultats 17Lands',metric[2]))
        if c.land:
            held=sorted((min(1,count[k]/bar) for k in c.colors),reverse=True)
            both=len(set(c.colors)&set(pair))>=2
            if not c.colors:facts.append('Terrain utilitaire')
            if spells and c.colors and not both:
                # Un biland étranger au deck ne fait pas changer de couleurs : il perd plus qu’un sort.
                second=held[1] if len(held)>1 else 0
                share=min(.8,loss*(1-second)*depth**.5+STRAY*(1-held[0]))
                if share*value>=.05:
                    match=[k for k in pair if k in c.colors]
                    parts.append(('Une seule de tes couleurs' if match else 'Hors de tes couleurs',-share*value))
            if both:parts.append(('Donne accès à tes deux couleurs',.5*depth))
        else:
            gaps=sorted((1-fit(g) for g in needs(c)),reverse=True) if spells else []
            share=min(.8,loss*gaps[0]+.15*sum(gaps[1:])) if gaps else 0
            out=missing(c,pair) if pair else ''
            if share*value>=.05:
                label='Demande du '+' et du '.join(NAMES[k] for k in out) if out else 'Couleur encore secondaire'
                parts.append((label,-share*value))
            elif needs(c) and pair:facts.append('Dans tes couleurs')
            elif not needs(c):facts.append('Jouable partout')
            if spells and not out:
                bonus=[]
                role=plan(c) if plan else 0
                if role:bonus.append(('Clé de ton plan' if role>1 else 'Sert ton plan',.3 if role>1 else .15))
                if c.creature and c.cmc<=2 and early<6*depth:bonus.append((f'Début de partie, {early} sur 6',.2))
                if (c.removal or 'contre' in c.tags) and answers<4*depth:bonus.append((f'Réponse, {answers} sur 4',.2))
                if c.creature and len(playable)>7 and creatures<len(playable)*.45:bonus.append(('Il te manque des créatures',.15))
                for a,b in PAIRS:
                    if a in c.tags and tags[b] or b in c.tags and tags[a]:
                        want=b if a in c.tags and tags[b] else a
                        ally=next((x for x in playable if want in x.tags and x.en!=c.en),None)
                        if ally:bonus.append(('Synergie avec '+ally.name,.1))
                        break
                scale=min(1,CAP/sum(v for _,v in bonus)) if bonus else 1
                # Un besoin compte peu tant que le deck n’existe pas.
                parts+=[(t,v*scale*max(.35,depth)) for t,v in bonus]
                if c.cmc>=5 and top>=4:parts.append((f'Déjà {top} cartes à cinq manas ou plus',-.6))
        score=raw+sum(v for _,v in parts)
        ordered=sorted(parts,key=lambda x:-abs(x[1]))
        if raw>=7.5:facts.insert(0,'Très bons résultats en cube' if rated and dataset.known(c) else 'Priorité élevée en cube')
        words=[t for t,_ in ordered]+facts
        return Advice(c,raw,score,tuple((t,round(v,2)) for t,v in ordered),' · '.join(words[:2]) or 'Compare le coût et l’impact immédiat')
    ranked=sorted(map(evaluate,pack),key=lambda a:-a.score)
    return ranked,(pair,early,creatures,answers)

def recommend(pack,pool,dataset=None,plan=None):
    ranked,stats=appraise(pack,pool,dataset,plan)
    return [(a.card,a.score,a.why) for a in ranked],stats
