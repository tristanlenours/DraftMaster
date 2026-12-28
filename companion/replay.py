"""Reconstruction des états publics et de la main locale, par partie."""
from coach import lookup

def name(n):
    return lookup(n).name if n else 'Carte non identifiée'

def attrs(a):
    return {v['key']:(v.get('valueInt32') or v.get('valueString') or [None])[0] for v in a.get('details',[])}

MANA=dict(White='W',Blue='U',Black='B',Red='R',Green='G',Colorless='C',Phyrexian='P',Snow='S',X='X',Y='Y',AnyColor='*',TwoGeneric='2')
def cost(items):
    text=''
    for m in items or []:
        colors=[c.removeprefix('ManaColor_') for c in m.get('color',[])]
        n=m.get('count',1)
        if colors==['Generic']:text+=str(n)
        else:text+='/'.join(MANA.get(c,'?') for c in colors)*n if len(colors)==1 else ('('+'/'.join(MANA.get(c,'?') for c in colors)+')')*n
    return text

# Une réponse du joueur n’est rattachée qu’à la demande qui lui correspond.
ANSWERS={'MulliganResp':('mulligan','mulliganReq'),'GroupResp':('group','groupReq'),'PerformActionResp':('action','actionsAvailableReq'),
 'SubmitAttackersReq':('attack','declareAttackersReq'),'SubmitBlockersReq':('block','declareBlockersReq'),
 'SelectTargetsResp':('target','selectTargetsReq'),'SelectNResp':('select','selectNReq'),'OptionalActionResp':('optional','optionalActionMessage'),
 'SearchResp':('search','searchReq'),'CancelActionReq':('cancel',None),'UndoReq':('undo',None),'ConcedeReq':('concede',None)}
REQUESTS={req for _,req in ANSWERS.values() if req}

class Replay:
    def __init__(self):
        self.turns=[]
        self.openers=[]
        self.mulligans=[]
        self.asked={}
        self.last=None
        self.targets={}
        self.clear()
        self.seen=set()
        self.turn=0
        self.active=None
        self.phase=''
    def clear(self):
        self.board=None
        self.hand=None
        self.life={}
        self.objects={}
        self.zones={}
        self.piles={}
    def card(self,n):
        o=self.objects.get(n,{})
        return o.get('grpId',0) if o.get('visibility')=='Visibility_Public' or (self.hand and n in self.hand) else 0
    def permanent(self,n,seat):
        o=self.objects.get(n,{})
        ctl=o.get('controllerSeatId',o.get('ownerSeatId'))
        return dict(id=n,card=self.card(n),side='me' if ctl==seat else 'opp' if ctl else '?',
            tapped=bool(o.get('isTapped')),power=o['power'].get('value',0) if 'power' in o else None,tough=o['toughness'].get('value',0) if 'toughness' in o else None,
            damage=o.get('damage',0),attack=o.get('attackState')=='AttackState_Attacking',
            block=o.get('blockInfo',{}).get('attackerIds',[]) if o.get('blockState')=='BlockState_Blocking' else [])
    def pile(self,kind,seat):
        # L’exil est commun aux deux joueurs. On le répartit selon le propriétaire des cartes.
        view={'me':[],'opp':[]}
        for (k,owner),ids in self.piles.items():
            if k!=kind:continue
            for n in ids:
                who=owner or self.objects.get(n,{}).get('ownerSeatId')
                if who:view['me' if who==seat else 'opp'].append(self.card(n))
        return view
    def ask(self,msg):
        key=next((k for k in REQUESTS if k in msg),None)
        if not key:return
        data=msg[key]
        turn=self.turns[-1] if self.turns else None
        q=dict(key=key,turn=turn,at=max(0,len(turn['frames'])-1) if turn else 0,data=data,hand=[self.card(n) for n in self.hand or []])
        if msg.get('msgId'):self.asked[msg['msgId']]=q
        self.last=q
    def answer(self,p):
        kind,key=ANSWERS.get(p.get('type','').removeprefix('ClientMessageType_'),(None,None))
        if not kind:return
        q=self.asked.get(p.get('respId')) or self.last
        if key and (not q or q['key']!=key):return
        cards=lambda ids:[[n,self.card(n)] for n in ids]
        if kind=='mulligan':
            option=p['mulliganResp'].get('decision','').removeprefix('MulliganOption_')
            if option in ('AcceptHand','Mulligan'):self.mulligans.append(dict(hand=q['hand'],keep=option=='AcceptHand'))
            return
        if kind=='group':
            context=q['data'].get('context','').removeprefix('GroupingContext_')
            groups=[[g.get('zoneType','').removeprefix('ZoneType_'),g.get('subZoneType','').removeprefix('SubZoneType_'),cards(g.get('ids',[]))] for g in p['groupResp'].get('groups',[])]
            if context=='LondonMulligan':
                if self.mulligans:self.mulligans[-1]['bottom']=[c for zone,sub,ids in groups if zone=='Library' for _,c in ids]
                return
            d=dict(context=context,groups=groups)
        elif kind=='action':
            r=p['performActionResp']
            d=dict(chosen=[self.offer(a) for a in r.get('actions') or [r['action']]],
                   offers=[self.offer(a) for a in q['data'].get('actions',[]) if a.get('actionType') not in ('ActionType_Pass','ActionType_Activate_Mana','ActionType_FloatMana')])
        elif kind=='attack':
            d=dict(offers=cards(a['attackerInstanceId'] for a in q['data'].get('qualifiedAttackers',[])))
        elif kind=='block':
            d=dict(offers=[[b['blockerInstanceId'],self.card(b['blockerInstanceId']),b.get('attackerInstanceIds',[])] for b in q['data'].get('blockers',[])])
        elif kind=='target':
            d=dict(source=self.card(q['data'].get('sourceId',0)),chosen=cards(t['targetInstanceId'] for t in p['selectTargetsResp'].get('target',{}).get('targets',[])))
        elif kind=='select':d=dict(chosen=cards(p['selectNResp'].get('ids',[])))
        elif kind=='search':d=dict(chosen=cards(p['searchResp'].get('itemsFound',[])))
        elif kind=='optional':d=dict(chosen=p.get('optionalResp',{}).get('response','').removeprefix('OptionResponse_'))
        else:d={}
        turn=q['turn'] if key else (self.turns[-1] if self.turns else None)
        if turn:turn.setdefault('decisions',[]).append(dict(kind=kind,at=q['at'] if key else max(0,len(turn['frames'])-1),**d))
    def offer(self,a):
        # Arena propose aussi des sorts sans mana suffisant. auto=1 signale seulement qu’il a joint une solution de paiement.
        n=a.get('instanceId',0)
        return dict(kind=a.get('actionType','').removeprefix('ActionType_'),id=n,card=a.get('grpId') or self.card(n),cost=cost(a.get('manaCost')),
                    auto=int(bool(a.get('autoTapSolution') or a.get('assumeCanBePaidFor'))))
    def feed(self,msg,seat):
        g=msg.get('gameStateMessage',{})
        if g.get('type')=='GameStateType_Full':self.clear()
        t=g.get('turnInfo',{})
        number=t.get('turnNumber') or self.turn
        if number<self.turn:return
        if number!=self.turn:
            self.turn=number
            self.active=None
            self.phase=''
            self.turns.append(dict(no=number,me=None,frames=[]))
        if t.get('activePlayer'):self.active=t['activePlayer']
        if t.get('phase'):self.phase=t['phase'].removeprefix('Phase_')
        for p in g.get('players',[]):
            if 'lifeTotal' in p:self.life['me' if p['systemSeatNumber']==seat else 'opp']=p['lifeTotal']
        for z in g.get('zones',[]):
            self.zones[z['zoneId']]=z['type']
            if z['type'] in ('ZoneType_Graveyard','ZoneType_Exile'):self.piles[z['type'],z.get('ownerSeatId')]=z.get('objectInstanceIds',[])
            if z['type']=='ZoneType_Battlefield':self.board=z.get('objectInstanceIds',[])
            if z['type']=='ZoneType_Hand' and z.get('ownerSeatId')==seat:self.hand=z.get('objectInstanceIds',[])
        for o in g.get('gameObjects',[]):
            n=o['instanceId']
            if o.get('visibility')=='Visibility_Public' or (self.hand and n in self.hand):self.objects[n]=o
            else:self.objects.pop(n,None)
        if 'mulliganReq' in msg and self.hand:
            cards=[self.card(n) for n in self.hand]
            if len(cards)==7 and all(cards) and (not self.openers or self.openers[-1]!=cards):
                self.openers.append(cards)
        if not number:return
        turn=self.turns[-1]
        if self.active:turn['me']=self.active==seat
        events=[]
        req=msg.get('selectTargetsReq',{})
        if req.get('sourceId') and req.get('targets'):
            source=req['sourceId']
            n=self.card(source)
            target=req['targets'][0]
            if n and 'aura' in lookup(n).text.partition('\n')[0].lower() and not target.get('selectedTargets'):
                candidates=[v['targetInstanceId'] for v in target.get('targets',[]) if v.get('legalAction')=='SelectAction_Select']
                ours=[v for v in candidates if v in (self.board or []) and self.objects.get(v,{}).get('controllerSeatId')==seat]
                if len(ours)>1 and self.objects[source].get('ownerSeatId')==seat:
                    self.targets[source]=(turn,len(turn['frames'])-1,n,ours)
        for a in g.get('annotations',[]):
            if 'id' not in a or a['id'] in self.seen:continue
            self.seen.add(a['id'])
            d=attrs(a)
            for n in a.get('affectedIds',[]):
                if 'AnnotationType_AttachmentCreated' in a.get('type',[]) and a.get('affectorId') in self.targets:
                    original,index,aura,options=self.targets.pop(a['affectorId'])
                    if n in options and index>=0 and original is turn:
                        turn.setdefault('auras',[]).append([index,aura,options,n])
                if 'AnnotationType_ZoneTransfer' in a.get('type',[]):
                    k=d.get('category')
                    if k=='Draw' and self.hand and n in self.hand:events.append('Tu pioches · '+name(self.card(n)))
                    if k in ('CastSpell','PlayLand') and self.card(n):
                        ctl=self.objects[n].get('controllerSeatId') or self.objects[n].get('ownerSeatId')
                        who='Toi' if ctl==seat else 'Adversaire' if ctl else 'Joueur'
                        events.append(who+(' · terrain · ' if k=='PlayLand' else ' · sort · ')+name(self.card(n)))
                if 'AnnotationType_DamageDealt' in a.get('type',[]) and d.get('damage'):
                    target=('toi' if n==seat else 'adversaire') if n in (1,2) else name(self.card(n))
                    events.append(f"{name(self.card(a.get('affectorId')))} → {target} · {d['damage']} blessures")
        board=[self.permanent(n,seat) for n in self.board or []]
        hand=[self.card(n) for n in self.hand or []]
        options=[]
        if 'declareBlockersReq' in msg:
            options=[['block',b['blockerInstanceId'],n] for b in msg['declareBlockersReq'].get('blockers',[]) for n in b.get('attackerInstanceIds',[])]
        if 'declareAttackersReq' in msg:
            options=[['attack',a['attackerInstanceId']] for a in msg['declareAttackersReq'].get('qualifiedAttackers',[]) if any(j.get('playerSystemSeatId') not in (None,seat) for j in a.get('legalDamageRecipients',[]))]
        if turn['me'] and 'actionsAvailableReq' in msg:
            lands=list(dict.fromkeys(x['grpId'] for x in msg['actionsAvailableReq'].get('actions',[]) if x.get('actionType')=='ActionType_Play' and x.get('grpId') in hand and lookup(x['grpId']).land))
            if len(lands)>1:options=[['land',*lands]]
        state=dict(board=board,hand=hand,life=self.life.copy(),known=self.board is not None,handKnown=self.hand is not None)
        piles=dict(grave=self.pile('ZoneType_Graveyard',seat),exile=self.pile('ZoneType_Exile',seat))
        frames=turn['frames']
        if frames and not events and (not options or self.phase==frames[-1]['phase']) and all(frames[-1][k]==v for k,v in state.items()):
            if options and not frames[-1]['options']:frames[-1]['options']=options
            frames[-1].update(piles)
            return
        frames.append(dict(**state,**piles,events=events,options=options,phase=self.phase))

def settle(turns):
    """Complète les combats validés par ce que le plateau a montré. None si la suite manque."""
    for i,turn in enumerate(turns):
        for d in turn.get('decisions',[]):
            if d['kind'] not in ('attack','block'):continue
            later=turn['frames'][d['at']+1:]
            mine={}
            for f in later:
                if f['phase']!='Combat':break
                for p in f['board']:
                    if p['side']=='me' and (p['attack'] if d['kind']=='attack' else p['block']):mine[p['id']]=p
            d['chosen']=None if not later and i==len(turns)-1 else [[p['id'],p['card'],*([p['block']] if d['kind']=='block' else [])] for p in mine.values()]

def describe_card(p):
    text=name(p['card'])
    if p['power'] is not None:text+=f"  {p['power']}/{p['tough'] if p['tough'] is not None else '?'}"
    if p['tapped']:text+=' · engagé'
    if p['damage']:text+=f" · {p['damage']} bless."
    if p['attack']:text+=' · attaque'
    if p['block']:text+=' · bloque'
    return text

def alternatives(turn):
    frames=turn['frames']
    found={}
    for i,f in enumerate(frames):
        board={p['id']:p for p in f['board']}
        later=[p for frame in frames[i:] for p in frame['board']]
        for kind,*args in f['options']:
            if kind in found:continue
            if kind=='land':
                played=next((e.split(' · ',2)[-1] for frame in frames[i:] for e in frame['events'] if e.startswith('Toi · terrain · ')),None)
                if not played or played not in [name(n) for n in args]:continue
                alt=next((n for n in args if name(n)!=played),None)
                if not alt:continue
                c=lookup(alt)
                colors=' / '.join(dict(W='blanc',U='bleu',B='noir',R='rouge',G='vert')[k] for k in c.colors)
                reason='Couleurs associées à cette option : '+(colors or 'aucune repérée')+'.'
                if c.en in ('Plains','Mountain','Island','Swamp','Forest'):reason+=' Un terrain de base peut aussi préserver ton terrain utilitaire pour plus tard.'
                chosen=next(lookup(n) for n in args if name(n)==played)
                sources=set(''.join(lookup(p['card']).colors for p in board.values() if p['side']=='me' and not p['tapped'] and lookup(p['card']).land))
                for n in f['hand']:
                    spell=lookup(n)
                    if spell.land or not spell.colors or spell.cmc>3:continue
                    needed=set(spell.colors)-sources
                    better=needed & (set(chosen.colors)^set(c.colors))
                    if better:
                        useful=chosen if better & set(chosen.colors) else c
                        reason=f"Pour {spell.name}, {useful.name} couvre une couleur que l’autre terrain ne fournit pas directement. Vérifie aussi son arrivée engagée et le coût total."
                        break
                found[kind]=(i,f"Tu as posé {played}. Arena proposait aussi {c.name}. {reason}")
            elif kind=='attack':
                p=board.get(args[0])
                if not p or p['side']!='me':continue
                attacked=any(x['id']==p['id'] and x['attack'] for x in later)
                blockers=[x for x in board.values() if x['side']=='opp' and x['power'] is not None and not x['tapped']]
                if not blockers:
                    text='Aucune créature adverse dégagée visible. Une attaque met la pression, mais peut réduire ta défense au retour.'
                else:
                    text=f"En face, {name(blockers[0]['card'])} est dégagée. Vérifie les restrictions de blocage avant de risquer un échange."
                if attacked:
                    found[kind]=(i,f"{name(p['card'])} a attaqué. Si l’attaque était facultative, tu pouvais envisager de ne pas l’engager au combat. {text}")
                else:
                    found[kind]=(i,f"Arena proposait une attaque avec {name(p['card'])}. Je ne retrouve pas d’attaque confirmée de cette créature ici. {text}")
            elif kind=='block':
                b,a=map(board.get,args)
                if not a or not b or b['side']!='me':continue
                blocked=any(x['id']==b['id'] and a['id'] in x['block'] for x in later)
                text=f"{describe_card(b)} face à {describe_card(a)}. "
                if blocked:text+='Blocage observé. Laisser passer, si possible, préservait le bloqueur au prix de points de vie ou d’un effet de combat.'
                else:text+='Arena proposait ce blocage. Compare la valeur du bloqueur aux blessures évitées, en vérifiant le piétinement et les capacités de combat.'
                if not blocked and all(isinstance(v,int) for v in (a['power'],a['tough'],b['power'],b['tough'])):
                    if a['power']>=b['tough'] and b['power']<a['tough']:
                        text=f"Arena proposait {name(b['card'])} ({b['power']}/{b['tough']}) contre {name(a['card'])} ({a['power']}/{a['tough']}). À forces et endurances constantes, un blocage seul risque de perdre ta créature sans tuer l’attaquant."
                        if lookup(a['card']).en=='Screaming Nemesis':
                            text+=' En plus, blesser la Némésis déclenche sa riposte. Laisser passer préserve ton bloqueur.'
                found[kind]=(i,text)
    for i,f in enumerate(frames):
        for event in f['events']:
            if not event.startswith('Toi · sort · '):continue
            spell=event.split(' · ',2)[-1]
            before=frames[max(0,i-1)]
            c=next((lookup(n) for n in before['hand'] if name(n)==spell),None)
            if not c:continue
            reason={
                'Lightning Bolt':'Lightning Bolt peut aussi finir la partie. Si la menace pouvait attendre, compare les dégâts évités à la possibilité de garder trois points pour le joueur adverse.',
                'Lightning Helix':'Garder Hélice pour le combat peut changer une course grâce aux trois points de vie. Attendre expose aussi à une protection. Vérifie si une menace imposait une réponse immédiate.',
                'Reprieve':'Reprieve te fait gagner du temps et remplace la carte. Si l’adversaire pouvait relancer son sort immédiatement, quelle autre cible aurait mieux rentabilisé ces deux manas ?',
                'Solitude':'Si tu envisages l’évocation, compare le coût de la carte blanche exilée à celui de laisser la menace en jeu. Avec cinq manas, tu conserves aussi une créature avec le lien de vie.',
                "Umezawa's Jitte":'Équiper coûte encore deux manas. Sans porteur disponible, compare cette ligne à développer une créature avant de poser le Jitte.',
                'Oust':'Oust donne trois points de vie à l’adversaire si la créature lui appartient. Est-ce que le passage libéré vaut ce prix dès ce combat ?',
            }.get(c.en)
            if not reason and c.creature and f['phase']=='Main1' and any(x['power'] is not None and not x['tapped'] and x['side']=='me' for x in before['board']):
                reason='Si cette créature ne modifie pas le combat et peut attendre, la poser après les attaques laisse planer le doute sur ton mana disponible. Vérifie la célérité et les effets d’arrivée.'
            if reason:found.setdefault('spell',(max(0,i-1),f"Tu as lancé {spell}. "+reason))
    return sorted(found.values())
