"""Bilans de parties terminées, sans appel au modèle ni lecture de la partie active."""
from collections import Counter

from construit import azorius
from parcours import EXERCISES


def groups(rows):
    batches = []
    for r in sorted(rows, key=lambda x: x['ts']):
        if r['kind'] != 'game' or r['result'] not in ('V', 'D', 'N'):
            continue
        key = (r['event'], azorius(r['deck']))
        if not batches or batches[-1][0] != key or r['ts'] - batches[-1][1][-1]['ts'] >= 3600:
            batches.append((key, []))
        batches[-1][1].append(r)
    return batches


def profile(games, exercises):
    ids = {g['id'] for g in games}
    choices = [x for x in exercises if x.game in ids]
    metrics = []
    def metric(label, count, total, detail):
        metrics.append(dict(label=label, count=count, total=total, detail=detail))

    starts = [g for g in games if g['first'] in (1, 2) and g['turn'] > g['first'] + 2 and g['actions']]
    early = [g for g in starts if any(k=='CastSpell' and 0 < t <= g['first']+2 for t,k,_ in g['actions'])]
    metric('Départ actif', len(early), len(starts), 'Sort depuis la main avant la fin de ton deuxième tour, si la partie a continué.')
    for kind, label, action, detail in [
        ('open','Mains gardées','keep','Premières mains reconstituées avec Azorius.'),
        ('attack','En attaque','go','Créatures envoyées parmi les décisions reconstituées avec au moins une attaque.'),
        ('block','Sans bloquer','pass','Décisions individuelles de laisser passer parmi les blocages reconstitués.')]:
        options = [x for x in choices if x.kind == kind]
        metric(label, sum(x.original == action for x in options), len(options), detail)

    observations = []
    if early:
        observations.append(f'Sur {len(starts)} départs observés, tu as lancé un sort tôt à {len(early)} reprises. '
                            + ('Tes sorties sont régulières sur cette série.' if len(early)>=3 and len(early)==len(starts)
                               else 'Un départ patient peut aussi servir ton plan.'))
    attacks = [x for x in choices if x.kind=='attack']
    split = {(x.game,x.turn) for x in attacks if x.original=='stay'}
    if split:
        observations.append(f'À {len(split)} reprise'+('s' if len(split)>1 else '')+', tu as attaqué en laissant au moins une créature en retrait. Au tour suivant, son rôle en défense justifiait-il de renoncer à ces dégâts ?')
    topics = Counter(g['topic'] for g in games if g.get('topic') in EXERCISES)
    topic = topics.most_common(1)[0] if topics else None
    weak = [g for g in starts if g not in early]
    if topic:
        title = f'{topic[0]} · {topic[1]} bilan(s) annoté(s)'
        goal = EXERCISES[topic[0]]
    elif weak:
        title = 'Tester ton plan de départ'
        goal = f'{len(weak)} départ(s) sans sort observé avant la fin de ton deuxième tour. À la prochaine main, annonce ton premier sort et la couleur dont il dépend.'
    elif any(x.kind=='aura' for x in choices):
        title = 'Choisir le porteur de la prochaine aura'
        goal = 'Avant de cibler, nomme le retrait qui te coûterait le plus. Compare une aura sur ton moteur de pioche et une aura sur une seconde menace.'
    else:
        title = 'Comparer deux lignes de jeu'
        goal = EXERCISES['Combat'] if attacks else EXERCISES['Séquençage']
    examples = []
    for g in reversed(games):
        options = [x for x in choices if x.game==g['id'] and x.kind!='open']
        if options:
            x = min(options, key=lambda x: (x.kind!='aura', x.kind not in ('attack','block'), x.turn))
            examples.append(dict(game=x.game,turn=x.turn,index=x.index,question=x.question))
    return dict(metrics=metrics, observations=observations, title=title, goal=goal, examples=examples[:3],
                exercises=len(choices), ids=[g['id'] for g in games])


def summaries(rows, exercises):
    result, previous = [], {}
    for key, games in groups(rows):
        data = profile(games, exercises)
        data.update(auras=key[1], previous=previous.get(key))
        previous[key] = data['metrics']
        result.append(data)
    return result[::-1]
