"""Imitation rétrospective des décisions, sur parties terminées."""
from collections import defaultdict, Counter
from itertools import groupby
from construit import azorius


def situation(x):
    """Seules les observations disponibles avant la déclaration sont utilisées."""
    board = x.frame['board']
    power = x.actor.get('power')
    if not isinstance(power, int) or any(not p.get('card') for p in board):
        return None
    ready = [p for p in board if p['power'] is not None and not p['tapped']]
    pressure = any(p['side']=='opp' for p in ready)
    qualified = set(x.frame.get('attackers', []))
    if x.actor['id'] not in qualified or not qualified.issubset({p['id'] for p in ready}):
        return None
    larger = any(p['side']=='me' and p['id'] in qualified and p['power']>power for p in ready)
    return pressure, larger



from coach import lookup
from ladder import UNKNOWN

def context(x):
    if x.kind=='attack':
        state=situation(x)
        if state is None:return
        pressure,larger=state
        why=('Au moins une créature adverse dégagée' if pressure else 'Aucune créature adverse dégagée')
        why+=(' et Arena proposait aussi un attaquant plus fort.' if larger else ' et cette créature était parmi les plus fortes proposées pour attaquer.')
        return state,why
    if x.kind=='open':
        cards=list(map(lookup,x.frame['hand']))
        if len(cards)!=7 or any(not c.en for c in cards):return
        n=sum(c.land for c in cards)
        group='0–1' if n<2 else '2–3' if n<=3 else '4' if n==4 else '5–7'
        early=any(c.creature and c.cmc<=2 for c in cards)
        return (group,early),group+' terrains, '+('avec' if early else 'sans')+' créature à deux manas ou moins.'
    if x.kind=='land':
        return (tuple(sorted(x.options)),x.turn<=2),'Mêmes terrains proposés '+('au premier tour personnel.' if x.turn<=2 else 'après le premier tour personnel.')
    if x.kind=='protect':
        return x.actor['card'],'Même réponse disponible · '+lookup(x.actor['card']).name+'.'

def majority(actions):
    counts=Counter(actions)
    if counts:
        action,n=counts.most_common(1)[0]
        if n>sum(counts.values())/2:return action

def predict(rows, exercises):
    by_game=defaultdict(list)
    for x in exercises:
        if x.kind in ('open','land','protect','attack'):by_game[x.game].append(x)
    history=defaultdict(list)
    predictions={}
    games=sorted((r for r in rows if r['kind']=='game' and r.get('result') in ('V','D','N')),key=lambda r:r['ts'])
    for _,batch in groupby(games,key=lambda r:r['ts']):
        pending=defaultdict(list)
        for r in batch:
            category=r['event'],azorius(r['deck'])
            for x in by_game[r['id']]:
                ctx=context(x)
                if ctx is None:continue
                state,why=ctx
                key=category,x.kind,state
                opp=getattr(x,'opponent','')
                specific=opp and opp!=UNKNOWN and x.kind!='open'
                pending[key,None,r['id']].append(x)
                if specific:pending[key,opp,r['id']].append(x)
                local=history[key,opp][-12:] if specific else []
                adapted=len(local)>=2
                examples=local if adapted else history[key,None][-12:]
                action=majority(e['action'] for e in examples)
                if len(examples)<2 or not action:continue
                why+=(' Même hypothèse adverse · '+opp+'.' if adapted else ' Tendance générale de cette file et catégorie de deck.')
                predictions[x.uid]=dict(action=action,why=why,adapted=adapted,
                    label=getattr(x,'options',{}).get(action,action),
                    votes=sum(e['action']==action for e in examples),total=len(examples),examples=examples[::-1][:3])
        for (key,opp,game),choices in pending.items():
            action=majority(x.original for x in choices)
            if not action:continue
            x=next(x for x in choices if x.original==action)
            history[key,opp].append(dict(game=game,turn=x.turn,index=x.index,
                question=x.question,action=action,label=getattr(x,'options',{}).get(action,action)))
    return predictions


def evaluate(ids, exercises, predictions, kind='attack'):
    games=set(ids)
    items=[x for x in exercises if x.game in games and x.kind==kind]
    tested=[x for x in items if x.uid in predictions]
    return dict(total=len(items),tested=len(tested),
                matches=sum(predictions[x.uid]['action']==x.original for x in tested),
                baseline=sum(x.original=='go' for x in tested),
                adapted=sum(predictions[x.uid]['adapted'] for x in tested))
