"""Situation remise aux assistants : tout ce que Lumen sait à cet instant, et rien de plus.

En direct, seules les informations déjà visibles sont décrites. En relecture, la partie s’arrête à l’étape affichée."""
from collections import Counter
from math import comb
import re
from coach import lookup,NAMES
from extract import ability,counter,rename

ROOM=15000
PHASES=dict(Beginning='début de tour',Main1='première phase principale',Combat='combat',Main2='seconde phase principale',Ending='fin de tour')
KINDS=dict(Cast='lancer',Play='poser',Activate='activer',Activate_Mana='mana',Special='action spéciale')
RESULTS=dict(V='victoire',D='défaite',N='nulle')

def both(c):
    """Nom affiché, suivi du nom anglais s’il est différent."""
    return c.name if not c.en or c.en==c.name else f'{c.name} ({c.en})'
def label(n):return lookup(n).name if n else 'carte non identifiée'
def listed(ids,say=label):
    return ', '.join((f'{k}× ' if k>1 else '')+say(n) for n,k in Counter(ids).items())
def english(n):return both(lookup(n))
def clip(text,room):return text if len(text)<=room else text[:room-1].rsplit(' ',1)[0]+'…'

def composition(cards):
    """Courbe et rôles d’un pool ou d’un deck."""
    spells=[c for c in cards if not c.land]
    if not spells:return ''
    curve=Counter(min(c.cmc,6) for c in spells)
    colors=Counter(k for c in spells for k in c.colors)
    return (f"{len(spells)} sorts dont {sum(c.creature for c in spells)} créatures et {sum(c.removal or 'contre' in c.tags for c in spells)} réponses, {len(cards)-len(spells)} terrains"
        +' · courbe '+', '.join(f"{'6+' if k==6 else k} mana : {n}" for k,n in sorted(curve.items()))
        +(' · couleurs '+', '.join(f'{NAMES[k]} {n}' for k,n in colors.most_common()) if colors else ''))

def texts(ids,room,each=500):
    """Texte des cartes, dans l’ordre d’importance, tant que la place le permet."""
    lines=[]
    for n in dict.fromkeys(ids):
        c=lookup(n) if n else None
        if not c or not c.en or c.land and len(c.text)<60:continue
        line='- '+both(c)+' · '+clip(c.text.replace('\n',' / '),each)
        if len(line)+1>room:break
        room-=len(line)+1
        lines.append(line)
    return '\n'.join(lines)

def permanent(p,names,live=None):
    o=live.replay.objects.get(p['id'],{}) if live else {}
    text=label(p['card'])
    if p['power'] is not None:text+=f" {p['power']}/{p['tough'] if p['tough'] is not None else '?'}"
    notes=['engagé'] if p['tapped'] else []
    if p['power'] is not None and o.get('hasSummoningSickness'):notes.append('mal d’invocation')
    if 'loyalty' in o:notes.append(f"loyauté {o['loyalty'].get('value',0)}")
    for host,kind,k in live.watch.counters.values() if live else ():
        # La loyauté est déjà donnée. La force affichée compte déjà les marqueurs +1/+1.
        if host==p['id'] and k and 'loyalty' not in o:notes.append(f"{k} marqueur(s) {counter(kind) or 'de type inconnu'}")
    if p['damage']:notes.append(f"{p['damage']} blessures")
    if p['attack']:notes.append('attaque')
    if p['block']:notes.append('bloque '+', '.join(names.get(n,'?') for n in p['block']))
    host=live.watch.attached.get(p['id']) if live else None
    if host in names:notes.append('attaché à '+names[host])
    return text+(f" [{', '.join(notes)}]" if notes else '')

def side(f,who,live=None):
    mine=[p for p in f['board'] if p['side']==who]
    names={p['id']:label(p['card']) for p in f['board']}
    lands=[p for p in mine if lookup(p['card']).land and p['power'] is None]
    rest=[permanent(p,names,live) for p in mine if p not in lands]
    ready=[p['card'] for p in lands if not p['tapped']]
    used=[p['card'] for p in lands if p['tapped']]
    return ('Permanents : '+(', '.join(rest) or 'aucun')
        +f'\nTerrains dégagés ({len(ready)}) : '+(listed(ready) or 'aucun')+f' · engagés ({len(used)}) : '+(listed(used) or 'aucun'))

def opposing(turns):
    """Cartes adverses déjà montrées, dans les étapes fournies."""
    seen={}
    for t in turns:
        for f in t['frames']:
            for n in [p['card'] for p in f['board'] if p['side']=='opp']+f.get('grave',{}).get('opp',[])+f.get('exile',{}).get('opp',[]):
                if n and not lookup(n).land:seen[n]=1
    return list(seen)

def offers(actions):
    """Actions proposées par Arena. Seules celles avec une solution de paiement sont dites payables."""
    rows=[]
    for a in actions:
        if a['kind'] in ('Pass','Activate_Mana','FloatMana') or not a['card']:continue
        rows.append(KINDS.get(a['kind'],a['kind'].lower())+' '+label(a['card'])+(f" ({a['cost']})" if a['cost'] else '')
            +('' if a['auto'] or not a['cost'] else ' [paiement non confirmé]'))
    return ' ; '.join(dict.fromkeys(rows))

def until(turns,i,j):
    """La partie telle qu’elle était à l’étape demandée, sans la suite."""
    return [*turns[:i],dict(turns[i],frames=turns[i]['frames'][:j+1])]

def story(turns,room=900):
    lines=[]
    for t in turns[-3:]:
        events=[e for f in t['frames'] for e in f['events']]
        if events:lines.append(f"Tour {t['no']} ({owner(t)}) : "+' ; '.join(events))
    text='\n'.join(lines)
    return text if len(text)<=room else '…'+text[-room:]

def owner(t):return 'le tien' if t['me'] else 'celui de l’adversaire' if t['me'] is False else 'joueur inconnu'

def table(turns,deck=(),live=None,stack=(),actions='',room=ROOM):
    """Plateau complet à la dernière étape fournie, puis le texte des cartes qui comptent."""
    t=turns[-1]
    f=t['frames'][-1]
    life=f['life']
    lines=[f"Tour {t['no']} de la partie, {owner(t)} · {PHASES.get(f['phase'],f['phase'] or 'phase inconnue')}. Les tours des deux joueurs sont comptés.",
        f"Points de vie · toi {life.get('me','?')}, adversaire {life.get('opp','?')}"]
    if live and live.watch.held is not None:lines.append(f'Cartes en main adverse, contenu inconnu : {live.watch.held}')
    if not f['known']:lines.append('Attention : plateau incomplet dans le journal.')
    if stack:lines.append('PILE, du sommet vers le bas : '+' ; '.join(text for _,text in stack))
    lines+=['TA MAIN : '+((listed(f['hand']) or 'vide') if f['handKnown'] else 'inconnue'),
        'TON CÔTÉ\n'+side(f,'me',live),'CÔTÉ ADVERSE\n'+side(f,'opp',live)]
    for key,title in [('grave','Cimetière'),('exile','Exil')]:
        for who,whose in [('me','le tien'),('opp','adverse')]:
            if ids:=f.get(key,{}).get(who):lines.append(f'{title}, {whose} : '+listed(ids))
    if actions:lines.append('ACTIONS PROPOSÉES PAR ARENA : '+actions)
    seen=opposing(turns)
    if seen:lines.append('CARTES ADVERSES DÉJÀ VUES : '+listed(seen,english))
    if past:=story(turns):lines.append('DÉROULÉ RÉCENT\n'+past)
    if deck:lines.append('TON DECK DE DÉPART : '+listed(deck,english)+'\n'+composition(list(map(lookup,deck))))
    text='\n'.join(lines)
    board=lambda who:[p['card'] for p in f['board'] if p['side']==who]
    rules=texts([n for n,_ in stack]+f['hand']+board('opp')+board('me')+f.get('grave',{}).get('opp',[])+f.get('grave',{}).get('me',[]),room-len(text)-20)
    return text+('\nTEXTE DES CARTES\n'+rules if rules else '')

def pile(a):
    """Sorts et capacités en attente, avec leurs cibles."""
    rows=[]
    objects=a.replay.objects
    for n in a.watch.stack:
        o=objects.get(n,{})
        card=a.replay.card(n)
        power=o.get('type')=='GameObjectType_Ability'
        if power:card=o.get('objectSourceGrpId') or 0
        effect=clip(rename(ability(o.get('grpId',0)),[(lookup(card).fr,lookup(card).name)] if card else []).replace('\n',' / '),300) if power else ''
        who='toi' if o.get('controllerSeatId')==a.seat else 'adversaire' if o.get('controllerSeatId') else 'joueur inconnu'
        targets=[('toi' if x==a.seat else 'l’adversaire') if x in (1,2) else label(a.replay.card(x)) for x in a.watch.targets.get(n,())]
        rows.append((card,('capacité de ' if power else '')+label(card)+(f' « {effect} »' if effect else '')+f' ({who})'+(' → '+', '.join(targets) if targets else '')))
    return rows

def opening(hand,deck,first,mulligans):
    """Faits calculés sur la main de départ : le modèle n’a ni à compter ni à deviner."""
    from cube import sources
    cards=list(map(lookup,hand))
    lands=[c for c in cards if c.land]
    colors=set().union(*(sources(c.id) for c in lands)) if lands else set()
    names=lambda keys:', '.join(NAMES[k] for k in NAMES if k in keys) or 'aucune'
    lines=['MAIN DE DÉPART À GARDER OU NON : '+listed(hand),f'{len(lands)} terrains sur {len(hand)} cartes · couleurs fournies : {names(colors)}']
    if mulligans:lines.append(f'Mulligans déjà pris : {mulligans}. Si tu gardes, tu mets {mulligans} carte(s) de cette main sous ta bibliothèque.')
    slow=[c for c in lands if re.search(r'^[^.,]*arrive engagée?\.?$',c.text,re.M)]
    if slow:lines.append('Arrivent toujours engagés : '+listed([c.id for c in slow])+'. À poser de préférence un tour où ce mana ne manque pas, souvent le tour 1 sans sort à lancer.')
    for turn in (1,2):
        early=[c for c in cards if not c.land and (c.cmc==turn or turn==1 and c.cmc==0)]
        if early:lines.append(f'Sorts pour le tour {turn} : '+' ; '.join(both(c)+(' (couleurs disponibles)' if set(c.colors)<=colors else f' (il manque : {names(set(c.colors)-colors)})') for c in early))
        else:lines.append(f'Sorts pour le tour {turn} : aucun')
    late=sorted((c for c in cards if not c.land and c.cmc>2),key=lambda c:c.cmc)
    if late:lines.append('Trop chers avant le tour 3, sauf accélération : '+' ; '.join(f'{both(c)} ({c.cmc:g} manas)' for c in late))
    rest=len(deck)-len(hand)
    left=sum(lookup(n).land for n in deck)-len(lands)
    if first is not None and rest>0 and left>=0:
        chance=lambda draws:round(100*(1-comb(rest-left,draws)/comb(rest,draws)))
        by=1 if first else 2
        lines.append(f'Chances de piocher au moins un terrain : {chance(by)} % avant ton tour 2, {chance(by+1)} % avant ton tour 3')
    return lines

def live(a):
    """Partie en cours, quel que soit le deck. Vide tant que la main de départ est inconnue."""
    r=a.replay
    head='Format '+a.event+(f' · tu as commencé' if a.first==1 else ' · l’adversaire a commencé' if a.first==2 else '')
    turns=[t for t in r.turns if t['frames']]
    if not turns:
        if not r.openers:return ''
        hand=r.openers[-1]
        first='' if r.active is None else ' · tu commences' if r.active==a.seat else ' · l’adversaire commence'
        return '\n'.join([f'Format {a.event}{first}',*opening(hand,a.deck,None if r.active is None else r.active==a.seat,len(r.openers)-1),
            'TON DECK : '+listed(a.deck,english),composition(list(map(lookup,a.deck))),'TEXTE DES CARTES\n'+texts(hand,4000)])
    q=r.last
    fresh=q and q['key']=='actionsAvailableReq' and q['turn'] is r.turns[-1] and q['at']==len(turns[-1]['frames'])-1
    actions=offers(map(r.offer,q['data'].get('actions',[]))) if fresh else ''
    return head+'\n'+table(turns,a.deck,a,pile(a),actions)

def game(row,turns,i=None,j=None,room=ROOM):
    """Partie terminée. Sans étape choisie, on décrit la dernière."""
    lines=[f"Format {row['event']} · "+{1:'tu as commencé',2:'l’adversaire a commencé'}.get(row['first'],'premier joueur inconnu')
        +f" · résultat final : {RESULTS.get(row['result'],'inconnu')}, qui ne prouve pas qu’un choix était bon ou mauvais"]
    if row['hand']:lines.append('Main de départ gardée : '+listed(row['hand']))
    for m in (turns[0].get('mulligans',[]) if turns else []):
        if not m['keep']:lines.append('Main renvoyée : '+listed(m['hand']))
    chosen=i is not None
    turns=turns if chosen else [t for t in turns if t['frames']]
    if not turns:return '\n'.join([*lines,'Aucun détail de tour disponible.','TON DECK : '+listed(row['deck'],english)])
    i=len(turns)-1 if i is None else i
    j=len(turns[i]['frames'])-1 if j is None else j
    made=[d for d in turns[i].get('decisions',[]) if d['kind']=='action' and d['at']==j]
    actions=offers([a for d in made for a in d['offers']])
    played=' ; '.join(KINDS.get(a['kind'],a['kind'].lower())+' '+label(a['card']) if a['card'] else 'passer' for d in made for a in d['chosen'])
    if chosen:lines.append(f"Le joueur regarde le tour {turns[i]['no']} à cette étape. Réponds sur cet instant, pas sur le deck en général, sauf s’il le demande.")
    text='\n'.join(lines)+'\n'+table(until(turns,i,j),row['deck'],actions=actions,room=room-200)
    return text+(f'\nCHOIX FAIT À CETTE ÉTAPE, à ne citer que si le joueur en parle : {played}' if played else '')

def pool(ids,room=7000):
    """Pool complet avec coûts et textes, pour construire un deck."""
    cards=[lookup(n) for n in ids]
    room-=len(head:=composition(cards))
    names=sum(len(both(c))+6 for c in cards)
    each=max(30,(room-names)//max(1,len(cards)))
    return head+'\n'+'\n'.join('- '+both(c)+' · '+clip(c.text.replace('\n',' / '),each) for c in sorted(cards,key=lambda c:(c.land,c.colors,c.cmc)))
