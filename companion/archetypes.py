"""Fiche du Powered Cube, partagée avec DraftMaster. Affichée, transmise au coach, et utilisée pour départager des cartes proches."""
import html,json
from functools import lru_cache
from pathlib import Path
from lands import event_key,normalized

GUIDE=Path(__file__).resolve().parent.parent/'data/arena-cubes/arena_powered/guide.json'
COLORS=dict(W='blanc',U='bleu',B='noir',R='rouge',G='vert')
KEY,SUPPORT=3,1

@lru_cache(maxsize=1)
def load():
    try:guide=json.loads(GUIDE.read_text(encoding='utf8'))
    except (OSError,ValueError):return None
    for a in guide['archetypes']:
        a['roles']={normalized(n):SUPPORT for n in a['support']}|{normalized(n):KEY for n in a['key']}
        a['reasons']={normalized(n):why for n,why in a['key'].items()}
    return guide

def covers(event):return event_key(event or '').startswith('Cube_-_Powered')

def leading(pool,limit=2):
    """Plans les plus proches du pool, avec leurs cartes. Il faut une carte clé ou trois cartes de soutien."""
    guide=load()
    if not guide:return []
    rows=[]
    for a in guide['archetypes']:
        owned=[(a['roles'][normalized(c.en)],c) for c in pool if normalized(c.en) in a['roles']]
        points=sum(w for w,_ in owned)
        if points>=KEY:rows.append((points,a,[c for w,c in owned if w==KEY],[c for w,c in owned if w==SUPPORT]))
    rows.sort(key=lambda r:-r[0])
    return rows[:limit]

def roles(card,limit=2):
    guide=load()
    if not guide:return ''
    n=normalized(card.en)
    found=sorted(((a['roles'][n],a['name']) for a in guide['archetypes'] if n in a['roles']),key=lambda r:-r[0])
    return ' · '.join(('Carte clé' if w==KEY else 'Soutien')+' '+name for w,name in found[:limit])

def compass(event,pool):
    """Rôle d’une carte dans le plan le plus proche du pool, pour départager deux cartes voisines. Rien tant qu’aucun plan ne se dégage."""
    best=leading(pool,1) if covers(event) else []
    # Une carte isolée ne fait pas un plan.
    if not best or len(best[0][2])+len(best[0][3])<2:return None
    roles=best[0][1]['roles']
    return lambda card:roles.get(normalized(card.en),0)

def plural(n,word):return f"{n} {word}{'s' if n>1 else ''}"

def plan(event,pool):
    """Quelques lignes pour le panneau."""
    if not covers(event):return []
    lines=[]
    for _,a,keys,others in leading(pool):
        lines.append(f"{a['name']} · {plural(len(keys),'carte clé').replace('carte clés','cartes clés')}, {len(others)} en soutien")
    if lines:lines.append('Il te faut · '+' ; '.join(leading(pool,1)[0][1]['needs']))
    return lines

def brief(event,pool,pack=()):
    """Extrait de la fiche remis au coach : les plans proches du pool et le rôle des cartes proposées."""
    guide=load()
    if not guide or not covers(event):return ''
    lines=['FICHE DU CUBE · '+guide['summary'],*('- '+p for p in guide['principles'])]
    for _,a,keys,others in leading(pool,3):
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
