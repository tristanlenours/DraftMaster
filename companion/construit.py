"""Conseils de construit à partir de la liste jouée et de la main locale."""
from coach import lookup
from collections import Counter

ENGINES={72178,79445}
PROTECT={70512,71818,92089,79505,77487}
def azorius(deck):
    return len(deck)==60 and any(lookup(n).en in ("Kor Spiritdancer","Light-Paws, Emperor's Voice") for n in deck) and sum(is_aura(n) for n in deck)>=8 and any('U' in lookup(n).colors for n in deck)
def is_aura(n):
    return bool(n and 'aura' in lookup(n).text.partition('\n')[0].lower())
def opening(hand):
    cards=list(map(lookup,hand))
    lands=[c for c in cards if c.land]
    creatures=[c for c in cards if c.creature and c.cmc<=2]
    colors=set(''.join(c.colors for c in lands))
    if 75310 in hand:colors.add('U')
    if not lands or len(lands)>=6:return 'Je prendrais un mulligan. Le déséquilibre entre terrains et sorts rend les deux premiers tours fragiles.'
    if not creatures:return 'Je penche pour un mulligan. Sans créature à un ou deux manas, tes auras risquent d’attendre un porteur.'
    if 'W' not in colors:return 'Je penche pour un mulligan. Tu as des créatures, mais pas de source blanche repérée pour les lancer.'
    if len(lands)==1:return 'Un seul terrain. Compare ce que tu peux réellement jouer sans deuxième pioche de terrain à une nouvelle main à six.'
    if len(lands)>=5:return 'Cinq terrains laissent peu de menaces. Une main à six peut offrir un meilleur équilibre.'
    engine=next((c for c in creatures if c.id in ENGINES),None)
    if not any(is_aura(n) for n in hand):return 'Tu peux développer une créature. Sans aura pour démarrer, évalue si tes autres sorts te font gagner assez de temps.'
    if engine:
        note=f'Je penche pour garder. {engine.name} et une aura donnent un plan. '
        if PROTECT.intersection(hand):note+='Prévois le mana nécessaire pour défendre ton porteur avant de charger tes auras.'
        elif len(creatures)==1:
            note+='C’est ton seul porteur rapide. Un retrait en réponse à ta première aura peut te coûter deux cartes.'
            if engine.id==72178:note+=' Kor Spiritdancer peut te faire piocher dès le lancement de l’aura, même si celle-ci échoue ensuite.'
            if 92090 in hand:note+=' La parade de Sheltered by Ghosts arrive seulement une fois l’aura attachée.'
        else:note+='Sans protection repérée, envisage de répartir les menaces.'
        if any('U' in c.colors for c in cards if not c.land) and 'U' not in colors:note+=' Tes sorts bleus attendront une autre source.'
        return note
    return 'Tu as un porteur et du mana. Sans Kor Spiritdancer ni Light-Paws, compare une sortie rapide au risque de manquer de cartes.'
def coach(hand,board):
    own={p['card'] for p in board if p['side']=='me'}
    if 70512 in own and (any(is_aura(n) for n in hand) or any(is_aura(n) for n in own)):
        return 'Attention à Alseid of Life’s Bounty : la protection contre le blanc peut aussi faire tomber tes propres auras blanches. Vérifie leur couleur avant de la sacrifier.'
    if 92089 in hand:return 'Shardmage’s Rescue en main. Si possible, garde un blanc pour répondre au sort qui cible ton porteur.'
    if 79505 in hand:return 'Spell Pierce protège contre un sort non-créature si l’adversaire ne paie pas deux. Avant de tout engager, vérifie son mana et le tien.'
    if 71818 in own:return 'Selfless Savior protège une autre créature de la destruction, pas de l’exil. Faut-il vraiment tout placer sur le même porteur ?'
    if 79445 in own:return 'Avec Light-Paws, vérifie les noms des auras déjà sur ton terrain et la valeur de mana de celle que tu lances.'
    if 72178 in own:return 'Une aura lancée avec Kor Spiritdancer en jeu peut te faire piocher, même si tu l’attaches ailleurs.'
    return 'Avant le combat, compare tes dégâts avec ceux du retour. Garde une deuxième menace si tu crains un retrait.'
def profile(rows):
    games=[r for r in rows if r['kind']=='game' and r['event'].startswith('Historic') and azorius(r['deck'])]
    if not games:return '',[]
    deck=games[-1]['deck']
    same=[r for r in games if Counter(r['deck'])==Counter(deck) and r['event']==games[-1]['event']]
    lands=[n for n in deck if lookup(n).land]
    blue=sum(n==75310 or 'U' in lookup(n).colors for n in lands)
    results=Counter(g['result'] for g in same)
    text=f"Azorius Auras · {games[-1]['event']}\n{results['V']} V · {results['D']} D · {results['N']} N   /   même liste de 60\n{len(lands)} terrains · {blue} sources bleues potentielles · {sum(is_aura(n) for n in deck)} auras\n"
    text+='Objectif de séance · avant chaque aura, identifie le retrait qui te coûterait deux cartes et la réponse que tu peux encore payer.'
    return text,same
def live(archive):
    import cube
    if archive.playing and archive.number and cube.event(archive.event):return cube.live(archive)
    if not archive.playing or not archive.number or not archive.is_auras:return None
    if not archive.event.startswith('Historic'):return None
    if not archive.replay.turns:
        if not archive.replay.openers:return None
        return (archive.mid,0,tuple(archive.replay.openers[-1]),[])
    t=archive.replay.turns[-1]
    f=t['frames'][-1]
    return (archive.mid,t['no'],tuple(f['hand']),f['board'],archive.watch.analyze(archive.replay,archive.seat))

def chat_context(snapshot):
    import cube
    from discussion import Context
    from replay import describe_card,name
    mid,t,hand,board,*extra=snapshot
    if extra and isinstance(extra[0],cube.Hint):return cube.chat_context(snapshot)
    title='Azorius · '+(f'Tour {t}' if t else 'Main initiale')
    tip=coach(hand,board) if t else opening(hand)
    if extra:
        hint=extra[0]
        tip='\n'.join([hint.label,hint.evidence,hint.detail,hint.focus,hint.tip,hint.watch])
    body='Construit Historique BO1, Azorius Auras. '+title+'\nConseil : '+tip
    body+='\nMain visible : '+', '.join(map(name,hand))
    for k,title2 in [('me','Ton champ'),('opp','En face')]:
        body+='\n'+title2+' : '+', '.join(describe_card(p) for p in board if p['side']==k)
    for n in list(dict.fromkeys(list(hand)+[p['card'] for p in board]))[:14]:
        if n and not lookup(n).land:body+='\n'+name(n)+' · '+lookup(n).text[:300]
    return Context(mid,title,body,tip,tip,{})
