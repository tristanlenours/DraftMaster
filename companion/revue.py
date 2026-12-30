"""Bilan à froid d’une partie terminée : ce qui a marché, les choix à revoir, et la part de l’adversaire ou de la pioche.

Lumen relit la partie enregistrée tour par tour et en tire un court bilan calculé. DeepSeek peut l’approfondir après un clic.
Une partie bien jouée peut être perdue : l’absence d’erreur est une réponse normale, jamais un trou à combler."""
import re
from collections import Counter
from coach import NAMES,lookup
from commentaire import also,plural
from construction import mana
from contexte import KINDS,RESULTS,label,listed
from extract import rename
from guide import faults,fold,short

CAUSES=dict(jeu='Tes choix ont fait la différence',adversaire='L’adversaire a bien joué',pioche='La pioche a pesé lourd',deck='La construction du deck a pesé',partage='Un peu de tout')
ROOM=22000

def own(t):return bool(t['me'])
def numbered(turns):
    """Numéro de chaque tour pour son propriétaire : Arena compte les tours des deux joueurs ensemble."""
    count=Counter();out={}
    for t in turns:
        count[t['me']]+=1
        out[t['no']]=count[t['me']]
    return out
def lands(f,who='me'):return [p for p in f['board'] if p['side']==who and lookup(p['card']).land and p['power'] is None]
def discards(t,before=None):
    """Cartes passées de ta main à ton cimetière sans être lancées, par étape, avec ce qui restait en main."""
    out={}
    for i,f in enumerate(t['frames']):
        old,before=before,f
        if not old or not old['handKnown'] or not f['handKnown']:continue
        name=lambda n:lookup(n).name
        drawn=[e.split(' · ',1)[1] for e in f['events'] if e.startswith('Tu pioches · ')]
        cast=Counter(e.split(' · ',2)[2] for e in f['events'] if e.startswith('Toi · sort · '))
        came=Counter(map(name,f['grave'].get('me',[])))-Counter(map(name,old['grave'].get('me',[])))
        gone=Counter(map(name,old['hand']))+Counter(drawn)-Counter(map(name,f['hand']))
        if lost:=(gone&came)-cast:out[i]='Tu défausses · '+', '.join(lost.elements())+' (tu gardes en main : '+(', '.join(map(name,f['hand'])) or 'rien')+')'
    return out
def stats(p):return f" {p['power']}/{p['tough']}" if p['power'] is not None else ''
def table(f,who):return ', '.join(label(p['card'])+stats(p)+(' engagé' if p['tapped'] and p['power'] is not None else '') for p in f['board'] if p['side']==who and not (lookup(p['card']).land and p['power'] is None)) or 'rien'

def ordinal(n):return '1er' if n==1 else f'{n}e'
def ending(row):
    """Abandon signalé par Arena, à distinguer d’une partie jouée jusqu’au bout."""
    if row.get('end')!='abandon':return ''
    return 'Tu as abandonné' if row['result']=='D' else 'L’adversaire a abandonné' if row['result']=='V' else ''

def held(t):
    """Sorts que tu pouvais payer pendant un tour, et que tu as laissés en main à la dernière occasion."""
    last=None
    for d in t.get('decisions',[]):
        if d['kind']!='action' or not isinstance(d.get('offers'),list):continue
        last=[a['card'] for a in d['offers'] if isinstance(a,dict) and a['kind']=='Cast' and a['auto'] and a['card']] if any(a['kind']=='Pass' for a in d['chosen']) else []
    return list(dict.fromkeys(last or []))

def fights(t):
    """Attaquants et bloqueurs déclarés, sans doublon entre les étapes du combat."""
    names={p['id']:label(p['card']) for f in t['frames'] for p in f['board']}
    hits={p['id'] for f in t['frames'] for p in f['board'] if p['attack']}
    blocks={(p['id'],n) for f in t['frames'] for p in f['board'] for n in p['block']}
    return ('Attaque : '+', '.join(names[n] for n in sorted(hits)) if hits else '')+(' · Blocages : '+', '.join(f'{names[a]} bloque {names.get(b,"?")}' for a,b in sorted(blocks)) if blocks else '')

def chronicle(turns):
    """La partie en clair, un paragraphe par tour."""
    rows=[]
    who=numbered(turns)
    before=None
    for t in turns:
        if not t['frames']:continue
        lost,before=discards(t,before),t['frames'][-1]
        a,z=t['frames'][0],t['frames'][-1]
        events=[e for i,f in enumerate(t['frames']) for e in f['events']+([lost[i]] if i in lost else [])]
        text=f"TOUR {t['no']} · "+(f"ton {ordinal(who[t['no']])} tour" if own(t) else f"{ordinal(who[t['no']])} tour adverse")+f" · points de vie toi {a['life'].get('me','?')}, adversaire {a['life'].get('opp','?')}"
        if own(t) and a['handKnown']:text+='\n  Main au début : '+(listed(a['hand']) or 'vide')
        if events:text+='\n  '+' ; '.join(events)
        if said:=fights(t):text+='\n  '+said
        mine=lands(z)
        text+=f"\n  À la fin : terrains dégagés {sum(not p['tapped'] for p in mine)} sur {len(mine)} · ton côté : {table(z,'me')} · en face : {table(z,'opp')}, {plural(len(lands(z,'opp')),'terrain')}"
        if left:=held(t):text+='\n  Tu as passé avec ces sorts payables en main : '+', '.join(map(label,left))
        if not z['known']:text+='\n  Plateau incomplet dans le journal.'
        rows.append(text)
    return '\n'.join(rows)

def opponent(turns):
    """Sorts adverses observés, avec leur tour."""
    return [(t['no'],m[1]) for t in turns for f in t['frames'] for e in f['events'] if (m:=re.match(r'Adversaire · sort · (.+)',e))]

def drawn(row,turns):
    """Cartes vues : main de départ puis pioches lues dans le journal."""
    names=[m[1] for t in turns for f in t['frames'] for e in f['events'] if (m:=re.match(r'Tu pioches · (.+)',e))]
    known={lookup(n).name:n for n in row['deck']+[n for t in turns for f in t['frames'] for n in f['hand']]}
    return list(row['hand'])+[known[n] for n in names if n in known]

def base(row,turns):
    """Bilan calculé : seulement ce que le journal montre sans interprétation."""
    turns=[t for t in turns if t['frames']]
    who=numbered(turns)
    good,review=[],[]
    seen=[lookup(n) for n in drawn(row,turns)]
    mine=[t for t in turns if own(t)]
    amount=sum(c.land for c in seen)
    share=amount/len(seen) if seen else 0
    usual=sum(lookup(n).land for n in row['deck'])/max(1,len(row['deck']))
    luck=''
    if len(seen)>=9 and abs(share-usual)>=.15:luck=f'Tu as vu {plural(amount,"terrain")} sur {len(seen)} cartes, {"bien plus" if share>usual else "bien moins"} que la moyenne de ton deck.'
    late=next((t for t in mine if 2<=who[t['no']]<=4 and len(lands(t['frames'][-1]))<who[t['no']] and not any(lookup(n).land for n in t['frames'][-1]['hand'])),None)
    if late and not luck:luck=f'Il t’a manqué un terrain dès ton tour {who[late["no"]]}.'
    # Une couleur absente alors que des sorts l’attendent en main.
    if mine:
        z=mine[-1]['frames'][-1]
        have=set().union(*(mana(lookup(p['card'])) for p in lands(z))) if lands(z) else set()
        stuck=[lookup(n) for n in z['hand'] if not lookup(n).land and set(lookup(n).colors)-have and len(lookup(n).colors)==1]
        if len(stuck)>=2:luck=(luck+' ' if luck else '')+f'{also([short(c) for c in stuck[:3]])} sont restés en main faute de {also(sorted({NAMES[k] for c in stuck for k in c.colors}-{NAMES[k] for k in have}))}.'
    hurt=Counter()
    for t in turns:
        for f in t['frames']:
            for e in f['events']:
                if m:=re.match(r'(.+?) → adversaire · (\d+) blessure',e):hurt[m[1]]+=int(m[2])
    if hurt:
        n,v=hurt.most_common(1)[0]
        good.append(dict(turn=0,text=f'{n} a infligé {v} des {sum(hurt.values())} blessures reçues par l’adversaire.'))
    cast=opponent(turns)
    big=sorted({n:t for t,n in reversed(cast)}.items(),key=lambda r:r[1])
    text=f"{RESULTS.get(row['result'],'Résultat inconnu').capitalize()} au tour {row['turn']}"
    end=turns[-1]['frames'][-1]['life'] if turns else {}
    if end:text+=f", à {end.get('me','?')} points de vie contre {end.get('opp','?')}"
    if quit:=ending(row):text+='. '+quit
    return dict(title=RESULTS.get(row['result'],'Partie').capitalize(),cause='',summary=text+'.',good=good,review=review,opponent=f"Sorts adverses observés : {also([n for n,_ in big[:6]])}." if big else '',luck=luck,keep='')

def involved(row,turns):
    """Cartes de la partie, les plus vues d’abord."""
    n=Counter()
    for t in turns:
        for f in t['frames']:
            for x in {p['card'] for p in f['board']}|set(f['hand'])|{x for z in ('grave','exile') for ids in f.get(z,{}).values() for x in ids}:
                if x:n[x]+=1
    for x in row['hand']:n[x]+=1
    return [x for x,_ in n.most_common()]

def dossier(row,turns,advice=()):
    """advice : conseils donnés pendant la partie, voir echanges.during."""
    turns=[t for t in turns if t['frames']]
    rows=[f"PARTIE : Magic Arena, une manche, {'tu as commencé' if row['first']==1 else 'l’adversaire a commencé' if row['first']==2 else 'premier joueur inconnu'}. Résultat : {RESULTS.get(row['result'],'inconnu')} au tour {row['turn']}.",
        'Main de départ gardée : '+listed(row['hand'])]
    if quit:=ending(row):rows.append('FIN : '+quit+' à cette dernière position. Personne n’était à 0 point de vie dans le relevé.')
    for m in (turns[0].get('mulligans',[]) if turns else []):
        if not m['keep']:rows.append('Main renvoyée : '+listed(m['hand']))
    first=base(row,turns)
    if first['luck']:rows.append('PIOCHE, calcul de Lumen : '+first['luck'])
    rows+=['','RELEVÉ TOUR PAR TOUR',chronicle(turns)]
    if row.get('note'):rows+=['','NOTE ÉCRITE PAR LE JOUEUR SUR CETTE PARTIE',row['note'][:600]]
    said=[x for x in advice if x['turn']<=row['turn']][-15:]
    if said:
        pairs=[(c.fr,c.name) for c in map(lookup,dict.fromkeys(involved(row,turns)+row['deck'])) if c.en]
        rows+=['','CONSEILS DU COACH']+[(f"TOUR {x['turn']}" if x['turn'] else 'Main de départ')+' · question : '+x['question'][:160]+' · conseil : '+rename(' '.join(x['answer'].split()),pairs)[:420] for x in said]
    rows+=['','TEXTE DES CARTES']
    text='\n'.join(rows)
    room=max(4000,ROOM-len(text))
    for n in involved(row,turns):
        c=lookup(n)
        line=f"«{c.name}» · "+' '.join(c.text.split('\n'))[:520]
        if not c.en or line in text or len(line)>room:continue
        room-=len(line)
        text+='\n'+line
    return text

def clean(r,facts,row,turns,titles):
    """Bilan de DeepSeek après contrôle. None si le résumé lui-même ne tient pas."""
    deck={}
    for n in involved(row,turns)+row['deck']:
        name=fold(lookup(n).name)
        deck[name]=n;deck.setdefault(name.split(',')[0],n)
    facts=fold(facts)
    known={t['no'] for t in turns if t['frames']}
    who=numbered([t for t in turns if t['frames']])
    tidy=lambda x:re.sub(r'\s+',' ',re.sub(r'[*"“”]','',x)).strip() if isinstance(x,str) else ''
    plain=lambda x:re.sub(r'«\s*(.*?)\s*»',r'\1',x)
    ok=lambda x:bool(x) and not faults(x,facts,deck,titles,300)
    one=lambda k:plain(x) if ok(x:=tidy(r.get(k))) else ''
    def many(k,limit):
        out=[]
        for x in r.get(k) if isinstance(r.get(k),list) else []:
            if isinstance(x,dict) and x.get('tour') in known and ok(text:=tidy(x.get('texte'))):
                mine=next(own(t) for t in turns if t['no']==x['tour'])
                out.append(dict(turn=x['tour'],when=('Ton tour ' if mine else 'Tour adverse ')+str(who[x['tour']]),text=plain(text),**({'visible':x.get('visible') is not False} if k=='a_revoir' else {})))
        return out[:limit]
    out=dict(cause=r.get('cause') if r.get('cause') in CAUSES else 'partage',summary=one('resume'),good=many('positifs',3),review=many('a_revoir',2),opponent=one('adversaire'),luck=one('pioche'),keep=one('retenir'))
    # Un point retiré par le contrôle ne doit pas passer pour une partie sans faute.
    out['partial']=len(out['review'])<len(r.get('a_revoir') or [])
    return out if out['summary'] else None

def show(first,deep):
    """Texte affiché. Le verdict vient de DeepSeek ; sans lui, Lumen s’en tient aux faits."""
    d=dict(first,**(deep or {}))
    d['cause']=CAUSES.get(d['cause'],'')
    d['clear']=bool(deep) and not d['review'] and not d.get('partial')
    return d

def request(row,turns,advice=()):
    from narration import titles
    from guide import job
    body=dossier(row,turns,advice)
    known=titles()
    return job('game',body,lambda r:clean(r,body,row,turns,known),'bilan incomplet')
