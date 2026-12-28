"""Exercices tirés de décisions observables. Le corrigé reste séparé de la question."""
from dataclasses import dataclass
from collections import Counter
import time
from construit import opening,azorius
from replay import name,describe_card
from coach import lookup

TOPICS={'open':'Main de départ','aura':'Porteur d’aura','land':'Mana','attack':'Attaque','block':'Blocage','protect':'Protection'}

@dataclass
class Exercise:
    uid:str
    game:str
    turn:int
    index:int
    kind:str
    frame:dict
    question:str
    options:dict
    original:str
    actor:dict
    evidence:str
    opponent:str=''
    proof:str=''

    def feedback(self,choice):
        if choice not in self.options:raise ValueError('Choix invalide')
        lines=['Ton choix aujourd’hui · '+self.options[choice],'Dans la partie · '+self.options[self.original]]
        if choice==self.original:lines.append('Tu reprends la même ligne. Voyons ce que tu gagnes et ce que tu risques.')
        else:lines.append('Tu changes de plan. Compare les deux lignes avec les informations disponibles à cet instant.')
        board=self.frame['board']
        alt=choice if choice!=self.original else next(k for k in self.options if k!=choice)
        if self.kind=='open':
            lines.append(opening(self.frame['hand']))
            lines.append('Garder conserve sept cartes. Avec un mulligan classique en BO1, tu repioches sept cartes puis tu dois en remettre une sous la bibliothèque si tu gardes à six.')
        if self.kind=='aura':
            for k in (self.original,alt):
                c=lookup(next(p['card'] for p in board if str(p['id'])==k))
                tip={72178:'Elle gagne +2/+2 par aura sur elle. Sa pioche au lancement ne dépend pas du porteur.',79445:'Une aura cherchée par sa capacité devra aussi aller sur Svelte-patte. Concentrer les bonus accélère la course et augmente le risque face à un retrait.',75964:'Augmenter sa force rend plus coûteux le paiement pour éviter ta pioche.',70512:'Le lien de vie aide à gagner la course. La sacrifier pour protéger une autre menace te coûte aussi ses auras.',70165:'Vol et lien de vie permettent de passer au-dessus des bloqueurs au sol et de regagner des points de vie.'}.get(c.id,'Ce porteur peut répartir tes dégâts. Vérifie s’il pourra attaquer et si tu peux le protéger.')
                lines.append(c.name+' · '+tip)
            if self.actor['card']==70547 and self.frame['life'].get('me',20)<=5:
                lines.append('À cinq points de vie ou moins, la vigilance des Yeux permet de garder un bloqueur après une attaque. Le lien de vie peut aussi renverser la course. Vérifie qui peut attaquer ce tour-ci.')
            if self.actor['card']==92090:lines.append('Si Protégé par les fantômes quitte le terrain, la carte exilée peut revenir. Choisis un porteur qui a de bonnes chances de survivre.')
        if self.kind=='land':
            chosen,other=lookup(int(self.original)),lookup(int(alt))
            colors=dict(W='blanc',U='bleu',B='noir',R='rouge',G='vert')
            for c in (chosen,other):
                col=', '.join(colors[x] for x in c.colors) or 'aucune couleur repérée'
                lines.append(f'{c.name} · {col}. '+land_tip(c))
            sources=set(''.join(lookup(p['card']).colors for p in board if p['side']=='me' and not p['tapped'] and lookup(p['card']).land))
            for n in self.frame['hand']:
                c=lookup(n)
                diff=(set(chosen.colors)^set(other.colors)) & (set(c.colors)-sources)
                if not c.land and diff:
                    best=chosen if diff & set(chosen.colors) else other
                    lines.append(f'Pour {c.name}, regarde la couleur que {best.name} peut apporter. Vérifie le coût total et les conditions du terrain avant de compter cette source.')
                    break
            else:lines.append('Les couleurs seules ne tranchent pas. Quel terrain te laisse le plus de possibilités après ta prochaine pioche ?')
        if self.kind=='attack':
            c=lookup(self.actor['card'])
            blockers=[p for p in board if p['side']=='opp' and not p['tapped'] and p['power'] is not None]
            lines.append(f"Attaquer avec {c.name} met la pression. Renoncer à cette attaque peut préserver un bloqueur si la créature devait s’engager.")
            if blockers:
                lines.append('Créatures adverses dégagées · '+', '.join(describe_card(p) for p in blockers)+'. Vérifie les restrictions de blocage et le risque d’échange.')
            else:lines.append('Aucune créature adverse dégagée visible. Un sort ou une capacité peut encore modifier le combat.')
            if c.en.startswith('Ragavan'):lines.append('Ragavan récompense les blessures de combat au joueur avec un Trésor et une carte potentiellement jouable. Cette récompense augmente la valeur de l’attaque.')
            if c.en=='Broadside Bombardiers':lines.append('Attaquer ouvre aussi la vantardise des Bombardiers. Évalue les dégâts supplémentaires et le permanent à sacrifier.')
        if self.kind=='block':
            b=self.actor
            lines.append('Ne pas bloquer avec cette créature la préserve pour la suite, mais peut te coûter des points de vie ou laisser passer une capacité de combat.')
            for k in dict.fromkeys([self.original,alt]):
                if k=='pass':continue
                a=next(p for p in board if str(p['id'])==k)
                text=f"{name(b['card'])} contre {name(a['card'])} · "
                if all(isinstance(p[v],int) for p in (a,b) for v in ('power','tough')):
                    loses=a['power']+b['damage']>=b['tough']
                    kills=b['power']+a['damage']>=a['tough']
                    text+=('les deux créatures risquent de mourir' if loses and kills else 'tu risques de perdre ton bloqueur sans éliminer l’attaquant' if loses else 'ton bloqueur peut éliminer l’attaquant et survivre' if kills else 'les deux créatures peuvent survivre')
                    text+=' en combat simple, hors capacités, autres bloqueurs et sorts.'
                else:text+='vérifie la force et l’endurance avant de choisir cet échange.'
                if lookup(a['card']).en=='Screaming Nemesis':text+=' Blesser la Némésis déclenche sa riposte. Laisser passer peut être raisonnable si tu peux encaisser ses blessures.'
                lines.append(text)
        if self.kind=='protect':
            lines.append(self.actor['tip']+' Le terrain dégagé est un indice. Le journal ne donne pas ton intention ni le mana exact.')
        if self.evidence:lines.append('Suite observée · '+self.evidence)
        return '\n\n'.join(lines)

def land_tip(c):
    if c.en in ('Plains','Swamp','Forest','Island','Mountain'):return 'Ce terrain de base garde tes terrains utilitaires pour plus tard.'
    if c.en=='Strip Mine':return 'Sa capacité peut priver l’autre joueur d’un terrain, mais te coûte aussi une source.'
    if c.en=='Arid Mesa':return 'Chercher une plaine ou une montagne coûte un point de vie. Vérifie les cibles restantes.'
    if c.en=='Multiversal Passage':return 'Choisis le type à l’arrivée. Pour disposer immédiatement du mana, il faut payer deux points de vie.'
    if 'arrive engagé' in c.text:return 'Vérifie son arrivée engagée avant de prévoir un sort ce tour-ci.'
    return 'Consulte ses capacités et ses conditions de production de mana.'

def generate(uid,turn):
    frames=turn['frames']
    used=set()
    for i,aura,ids,actual in turn.get('auras',[]):
        f=frames[i]
        options={str(p['id']):describe_card(p) for p in f['board'] if p['side']=='me' and p['id'] in ids and p['card']}
        if str(actual) not in options or len(set(options.values()))!=len(options) or len(options)<2:continue
        public={k:f[k] for k in ('board','hand','life','phase')}
        yield Exercise(f"{uid}/{turn['no']}/aura/{i}",uid,turn['no'],i,'aura',public,f"À laquelle de tes créatures attaches-tu {name(aura)} ?",options,str(actual),{'card':aura},'')

    for i,f in enumerate(frames[:-1]):
        if not f['known'] or not f['handKnown'] or not f['options']:continue
        board={p['id']:p for p in f['board']}
        later=frames[i+1:]
        # L’état présenté ne contient ni continuation, ni annotation de résultat.
        public={k:f[k] for k in ('board','hand','life','phase')}
        for opt in f['options']:
            kind,*args=opt
            if kind not in TOPICS:continue
            marker=(kind,args[0] if kind!='land' else 0)
            if marker in used:continue
            actor={}
            evidence=''
            if kind=='land':
                if turn['me'] is not True:continue
                choices={str(n):name(n) for n in args if n in f['hand'] and lookup(n).land}
                if len(set(choices.values()))<2:continue
                played=next((e.split(' · ',2)[2] for u in later for e in u['events'] if e.startswith('Toi · terrain · ')),None)
                matches=[k for k,v in choices.items() if v==played]
                if len(matches)!=1:continue
                actual=matches[0]
                question='Quel terrain poses-tu maintenant ?'
            else:
                actor=board.get(args[0])
                if not actor or actor['side']!='me' or not actor['card'] or actor['attack'] or actor['block'] or actor['tapped']:continue
                combat=[]
                for u in later:
                    if u['phase'] not in ('Combat',f['phase']):break
                    combat.append(u)
                if not combat:continue
                people=[p for u in combat for p in u['board']]
                mine=[p for p in people if p['id']==actor['id']]
                evidence=next((e for u in combat for e in u['events'] if 'blessure' in e and name(actor['card']) in e),'')
                if kind=='attack':
                    if turn['me'] is not True:continue
                    public=dict(public,attackers=[o[1] for o in f['options'] if o[0]=='attack'])
                    if any(p['attack'] for p in mine):actual='go'
                    elif any(p['side']=='me' and p['attack'] for p in people) and any(not p['attack'] for p in mine):actual='stay'
                    else:continue
                    question=f"Est-ce que tu attaques avec {name(actor['card'])} ?"
                    choices={'go':'Attaquer avec cette créature','stay':'La garder en retrait'}
                else:
                    if turn['me'] is not False:continue
                    targets=[board[o[2]] for o in f['options'] if o[:2]==['block',actor['id']] and o[2] in board and board[o[2]]['attack']]
                    if not targets:continue
                    choices={'pass':'Ne pas bloquer avec cette créature'}
                    for p in targets:choices[str(p['id'])]='Bloquer '+describe_card(p).replace(' · engagé','').replace(' · attaque','')
                    if len(set(choices.values()))!=len(choices):continue
                    blocks={str(x) for p in mine for x in p['block']}
                    if len(blocks)==1:actual=next(iter(blocks))
                    elif not blocks and mine and (any(p['side']=='me' and p['block'] for p in people) or any(e.startswith(name(a['card'])+' → toi · ') for a in targets for u in combat for e in u['events'])):actual='pass'
                    else:continue
                    if actual not in choices:continue
                    question=f"Comment utilises-tu {name(actor['card'])} en défense ?"
                    if actual=='pass' and not evidence:
                        evidence=next((e for a in targets for u in combat for e in u['events'] if e.startswith(name(a['card'])+' → toi · ')),'')
            used.add(marker)
            key=f"{uid}/{turn['no']}/{kind}/{marker[1]}"
            yield Exercise(key,uid,turn['no'],i,kind,public,question,dict(sorted(choices.items(),key=lambda x:x[1])),actual,actor,evidence)

class Practice:
    def __init__(self,archive):
        self.archive=archive
        self.db=archive.db
        self.db.execute('create table if not exists attempts(id integer primary key, exercise text, ts real, choice text, original text, reason text, review integer default 0)')
    def exercises(self,rows,kind=None):
        items=[]
        for r in rows:
            if r['kind']=='game':
                turns=self.archive.replay_for(r['id'])
                if turns and turns[0].get('openers') and azorius(r['deck']) and (not kind or kind=='open'):
                    hands=turns[0]['openers']
                    if len(hands)>1 or Counter(hands[0])==Counter(r['hand']):
                        state=dict(board=[],hand=hands[0],life={},phase='Main de départ')
                        q='Tu commences.' if r['first']==1 else 'Tu es sur la pioche.' if r['first']==2 else ''
                        items.append(Exercise(r['id']+'/open',r['id'],1,0,'open',state,q+' Gardes-tu ces sept cartes ?',{'keep':'Garder','mull':'Prendre un mulligan'},'mull' if len(hands)>1 else 'keep',{},''))
                for t in turns:
                    items.extend(x for x in generate(r['id'],t) if not kind or x.kind==kind)
        return items
    def plan(self,items,rows,limit=5):
        history={}
        counts=Counter()
        for uid,review in self.db.execute('select exercise,review from attempts order by id'):
            history[uid]=review
            counts[uid]+=1
        topics=Counter(r['topic'] for r in rows[-30:])
        recent={r['id']:i for i,r in enumerate(rows)}
        scored=[]
        for x in items:
            affinity=topics['Combat'] if x.kind in ('attack','block') else topics['Mulligan'] if x.kind=='open' else topics['Interaction'] if x.kind=='aura' else topics['Mana']+topics['Séquençage']
            scored.append(((2 if history.get(x.uid) else 1 if x.uid not in history else 0,affinity,-counts[x.uid],recent.get(x.game,0),-x.turn),x))
        chosen=[]
        while scored and len(chosen)<limit:
            def priority(pair):
                (status,affinity,*tail),x=pair
                return status,not any(y.kind==x.kind for y in chosen),affinity,not any(y.game==x.game for y in chosen),not any(y.game==x.game and y.turn==x.turn for y in chosen),*tail
            best=max(scored,key=priority)
            chosen.append(best[1])
            scored.remove(best)
        return chosen
    def record(self,x,choice,reason):
        if choice not in x.options:raise ValueError('Choix requis')
        with self.db:
            return self.db.execute('insert into attempts(exercise,ts,choice,original,reason) values(?,?,?,?,?)',(x.uid,time.time(),x.options[choice],x.options[x.original],reason)).lastrowid
    def revisit(self,attempt,flag):
        with self.db:self.db.execute('update attempts set review=? where id=?',(int(flag),attempt))
