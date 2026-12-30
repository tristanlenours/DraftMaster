"""Fiche du Powered Cube, partagée avec DraftMaster. Affichée, transmise au coach, et utilisée pour départager des cartes proches."""
import html,json,moteur
from functools import lru_cache
from pathlib import Path
from lands import event_key,normalized

GUIDE=Path(__file__).resolve().parent.parent/'data/arena-cubes/arena_powered/guide.json'
COLORS=dict(W='blanc',U='bleu',B='noir',R='rouge',G='vert')
KEY,SUPPORT='key','support'

@lru_cache(maxsize=1)
def load():
    try:guide=json.loads(GUIDE.read_text(encoding='utf8'))
    except (OSError,ValueError):return None
    for a in guide['archetypes']:
        a['roles']={normalized(n):SUPPORT for n in a['support']}|{normalized(n):KEY for n in a['key']}
    return guide

def covers(event):return event_key(event or '').startswith('Cube_-_Powered')

def leading(pool):
    """Seul le plan retenu par MTGCoachDraft. Ne jamais en deviner un si le moteur est absent."""
    guide=load()
    if not guide:return []
    try:plan=moteur.judge((),pool,None,GUIDE.parent.name).get('plan')
    except moteur.Down:return []
    return selected(pool,plan)

def selected(pool,plan):
    guide=load()
    if not guide or not plan:return []
    cards={c.id:c for c in pool}
    return [(plan['id'],a,[cards[n] for n in plan['keys']],[cards[n] for n in plan['support']])
            for a in guide['archetypes'] if a['id']==plan['id']]

def roles(card,limit=2):
    guide=load()
    if not guide:return ''
    n=normalized(card.en)
    found=[(a['roles'][n],a['name']) for a in guide['archetypes'] if n in a['roles']]
    return ' · '.join(('Carte clé' if w==KEY else 'Soutien')+' '+name for w,name in found[:limit])

def guide(event):
    """Nom de la fiche que le moteur de draft doit suivre pour départager deux cartes voisines."""
    return GUIDE.parent.name if covers(event) else None

def plural(n,word):return f"{n} {word}{'s' if n>1 else ''}"

def plan(event,pool,advice=None):
    """Quelques lignes pour le panneau."""
    if not covers(event):return []
    lines=[]
    rows=leading(pool) if advice is None else selected(pool,advice[0].plan if advice else None)
    for _,a,keys,others in rows:
        lines.append(f"{a['name']} · {plural(len(keys),'carte clé').replace('carte clés','cartes clés')}, {len(others)} en soutien")
        lines.append('Il te faut · '+' ; '.join(a['needs']))
    return lines

def brief(event,pool,pack=()):
    """Extrait de la fiche remis au coach : les plans proches du pool et le rôle des cartes proposées."""
    guide=load()
    if not guide or not covers(event):return ''
    lines=['FICHE DU CUBE · '+guide['summary'],*('- '+p for p in guide['principles'])]
    for _,a,keys,others in leading(pool):
        lines+=[f"PLAN POSSIBLE · {a['name']} ({', '.join(COLORS[c] for c in a['colors'])}) : {a['plan']}",
                'Il faut : '+' ; '.join(a['needs'])+'.','Piège : '+a['pitfall'],
                'Déjà prises : '+', '.join(c.name for c in keys+others)+'.']
    offered=[f"{c.name} : {roles(c,3)}" for c in pack if roles(c)]
    if offered:lines.append('RÔLES DANS LE BOOSTER · '+' ; '.join(offered))
    return '\n'.join(lines)

def page():
    """Les plans de la fiche, pour le guide du site local."""
    guide=load()
    if not guide:return '<p>Fiche du cube introuvable.</p>'
    e=html.escape
    return ''.join(f'<section class="panel"><span class="eyebrow">{e(" / ".join(COLORS[c] for c in a["colors"]))}</span><h2>{e(a["name"])}</h2>'
        f'<p>{e(a["plan"])}</p><ul>'+''.join(f'<li><b>{e(n)}</b> · {e(why)}</li>' for n,why in a['key'].items())+
        f'</ul><p><b>Il te faut</b> · {e(" ; ".join(a["needs"]))}</p><p><b>Piège</b> · {e(a["pitfall"])}</p></section>' for a in guide['archetypes'])
