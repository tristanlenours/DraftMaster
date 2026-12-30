"""Cartes d’Arena telles que Lumen les connaît : couleurs, coût, familles et note de base estimée d’après le texte.

La note pour le deck vient du moteur commun, dans moteur.py."""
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
    # Coût au format du moteur commun : {1}{U}{U/P}.
    cost:str=''
    rules_en:str=''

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
    return Card(n,c['name'],en,colors,mv,creature,land,removal,REFERENCE.get(en,base),tags,text,c['fr'],''.join('{'+x.strip('()')+'}' for x in c['mana'].split()),rules)
