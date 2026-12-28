"""Banc d’essai du conseil de draft, sur les drafts Powered Cube notés par Draftsmith dans DraftMaster.

Pour chaque choix : Lumen place-t-il en tête la carte la mieux notée pour ce deck, et combien de points perd-il sinon ?
Draftsmith est un repère indépendant, pas la vérité. Ses notes statiques entrent dans la note brute de Lumen :
seule la ligne « résultats seuls » mesure sans ce lien."""
import json,sys
from pathlib import Path
from statistics import mean
import archetypes,lands,moteur
from coach import lookup

HISTORY=Path(__file__).resolve().parent.parent/'data/untapped_history/drafts_backup.json'
EVENT='CubeDraft_Powered'
FIXTURE=HISTORY.parents[2]/'tests/fixtures/coaching/arena-powered-choices.json'

def choices():
    """(booster, choix), notes pour le deck et pool, quand tout le booster est noté."""
    for d in json.loads(HISTORY.read_text(encoding='utf8')).values():
        for p in d['picks']:
            scores={int(k):v['dynamicScore'] for k,v in p['PackScores'].items() if isinstance(v['dynamicScore'],(int,float))}
            if len(scores)<4 or len(scores)<len(p['PackScores']):continue
            try:yield (p['PackNumber'],p['PickNumber']),scores,[lookup(int(n)) for n in p['PickedCards']],[lookup(n) for n in scores]
            except TypeError:continue

def measure(rows,rank):
    hits=[]
    for k,scores,pool,pack in rows:
        lost=max(scores.values())-scores[rank(pack,pool)]
        hits.append((k[0],lost))
    line=lambda r:f'{mean(v==0 for v in r):.1%} d’accord · {mean(r):.2f} points perdus sur 55'
    return line([v for _,v in hits])+' · par booster '+' / '.join(f'{mean(v==0 for b,v in hits if b==n):.0%}' for n in (1,2,3))

def main():
    data=lands.load(lands.event_key(EVENT))
    rows=list(choices())
    fitted=lambda pack,pool:moteur.rank(pack,pool,data,archetypes.guide(EVENT))[0][0].card.id
    raw=lambda pack,pool:max(pack,key=data.rating).id
    print(len(rows),'choix')
    print('note pour le deck ·',measure(rows,fitted))
    print('note brute        ·',measure(rows,raw))
    # Sans les notes statiques d’Untapped : 17Lands seul, avec l’ancienne note brute.
    data.notes={}
    print('résultats seuls, pour le deck ·',measure(rows,fitted))
    print('résultats seuls, brute        ·',measure(rows,raw))

def export():
    """Le même banc pour les tests du site, qui n’ont pas la base Arena. Ni date, ni identifiant de draft."""
    data=lands.load(lands.event_key(EVENT))
    cards,picks={},[]
    for _,scores,pool,pack in choices():
        for c in (*pool,*pack):cards.setdefault(c.id,json.loads(moteur.fact(c,data)))
        picks.append([[c.id for c in pool],[[c.id,scores[c.id]] for c in pack]])
    lines=',\n'.join('    '+json.dumps(c,ensure_ascii=False) for _,c in sorted(cards.items()))
    rows=',\n'.join('    '+json.dumps(p,separators=(',',':')) for p in picks)
    FIXTURE.write_text('{\n  "source": "companion/banc.py --export",\n  "cards": [\n'+lines+'\n  ],\n  "picks": [\n'+rows+'\n  ]\n}\n',encoding='utf8',newline='\n')
    print(len(picks),'choix,',len(cards),'cartes ·',FIXTURE.name)

if __name__=='__main__':export() if '--export' in sys.argv else main()
