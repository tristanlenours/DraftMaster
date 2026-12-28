"""Reconstruire les indices publics au moment du choix et les réserves défensives."""
from collections import defaultdict, Counter
from coach import lookup
from exercices import Exercise
from ladder import identify, observe, UNKNOWN

ANSWERS = {
    92089: ('W','Shardmage’s Rescue donne la défense talismanique à la créature enchantée pour ce tour.'),
    79505: ('U','Spell Pierce demande un sort non-créature. Vérifie si deux manas restent payables en face.'),
    77487: ('W','Mana Tithe laisse à l’adversaire la possibilité de payer un mana.'),
    70512: ('*','Sacrifier Alseid of Life’s Bounty peut sauver un autre porteur. La protection peut aussi détacher des auras.'),
}

def sources(frame, color):
    return [p for p in frame['board'] if p['side']=='me' and not p['tapped']
            and lookup(p['card']).land and (color=='*' or color in lookup(p['card']).colors)]

def available(frame,n):
    if n==70512:
        return any(p['side']=='me' and p['card']==n for p in frame['board'])
    return n in frame['hand']

def reserve(uid,turn):
    frames=turn['frames']
    if not frames or turn['me'] is not True:return
    end=frames[-1]
    if not end['known'] or not end['handKnown']:return
    for i,f in enumerate(frames[:-1]):
        if not f['known'] or not f['handKnown'] or f['phase'] not in ('Main1','Main2'):continue
        own=[p for p in f['board'] if p['side']=='me' and p['power'] is not None]
        if not own:continue
        for n,(color,tip) in ANSWERS.items():
            if not available(f,n) or not sources(f,color):continue
            if n==70512 and len(own)<2:continue
            if not available(end,n):continue
            if not any(p['id']==q['id'] for p in own for q in end['board'] if q['side']=='me'):continue
            card=lookup(n).name
            held=bool(sources(end,color))
            label={'W':'blanche','U':'bleue','*':'de mana'}[color]
            state={k:f[k] for k in ('board','hand','life','phase')}
            return Exercise(uid+'/reserve/'+str(turn['no']),uid,turn['no'],i,'protect',state,
                f'Gardes-tu une source {label} dégagée pour {card} à la fin du tour ?',
                {'hold':'Conserver une source compatible','spend':'Ne garder aucune source compatible'},
                'hold' if held else 'spend',dict(card=n,tip=tip,color=color),
                f'{card} encore visible en fin de tour. Sources compatibles dégagées · {len(sources(end,color))}.')

def enrich(archive,rows,items):
    by_game=defaultdict(list)
    for x in items:
        if x.kind!='open':by_game[x.game].append(x)
    casts={}
    for r in rows:
        if r['kind']!='game':continue
        uid=r['id']
        turns=archive.replay_for(uid)
        seen={}
        positions=defaultdict(list)
        for x in by_game[uid]:positions[x.turn,x.index].append(x)
        names={lookup(n).name for n in ANSWERS if n!=70512}
        casts[uid]=[]
        for t,nxt in zip(turns,turns[1:]):
            if nxt['me'] is False and nxt['no']==t['no']+1:
                x=reserve(uid,t)
                if x:
                    items.append(x)
                    positions[x.turn,x.index].append(x)
        for t in turns:
            for i,f in enumerate(t['frames']):
                visible,_=observe([{'frames':[f]}])
                seen.update(visible)
                for e in f['events']:
                    if e.startswith('Toi · sort · ') and e.split(' · ',2)[2] in names:
                        casts[uid].append(e.split(' · ',2)[2])
                for x in positions[t['no'],i]:
                    label,proof=identify(seen)
                    x.opponent=label
                    x.proof=', '.join(seen[k] for k in proof[:3])
    return casts

def report(ids,items,casts,predictions):
    from jumeau import evaluate
    games=set(ids)
    stats={}
    opponents=defaultdict(list)
    for kind in ('open','land','protect','attack'):
        xs=[x for x in items if x.game in games and x.kind==kind]
        if not xs:continue
        stats[kind]=evaluate(ids,xs,predictions,kind)
        if kind=='land':
            choices=Counter(x.options[x.original] for x in xs)
            detail='Terrains posés quand plusieurs étaient proposés · '+', '.join(f'{k} × {v}' for k,v in choices.most_common(5))
        else:
            action,label={'open':('keep','Premières mains gardées'),'attack':('go','Créatures envoyées'),'protect':('hold','Source compatible conservée')}[kind]
            detail=f'{label} · {sum(x.original==action for x in xs)} / {len(xs)}'
        stats[kind]['detail']=detail
        if kind!='open':
            for x in xs:opponents[x.opponent or UNKNOWN].append(x)
    comparisons=[]
    for label,xs in opponents.items():
        counts=[]
        for kind,action,title in [('protect','hold','Réserve'),('attack','go','Attaque')]:
            subset=[x for x in xs if x.kind==kind]
            if subset:counts.append(f'{title} · {sum(x.original==action for x in subset)} / {len(subset)}')
        lands=Counter(x.options[x.original] for x in xs if x.kind=='land')
        if lands:counts.append('Mana · '+', '.join(f'{n} × {v}' for n,v in lands.most_common(3)))
        first=next((x for x in xs if x.kind=='protect'),xs[0])
        comparisons.append(dict(label=label, games=len({x.game for x in xs}), counts=counts, proof=first.proof,
                                game=first.game,turn=first.turn,index=first.index))
    return dict(stats=stats,opponents=comparisons,casts=dict(Counter(n for uid in ids for n in casts.get(uid,[]))))
