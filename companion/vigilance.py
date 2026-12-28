"""Conseils sur les seules informations déjà visibles dans la partie courante."""
from dataclasses import dataclass
from coach import lookup
from ladder import identify,UNKNOWN

PLANS={
 'Vert · accélération':'Compte le mana supplémentaire des terrains enchantés. Outcaster Trailblazer peut faire piocher à l’arrivée d’une autre créature de force 4 ou plus.',
 'Dimir · Grenouille':'Retrait ou contre possible. Évite de concentrer tes auras sur une cible sans protection.',
 'Gruul · aggro':'Créature avec célérité possible. Compte les dégâts du retour avant de tout engager.',
 'Aggro · boosts rouges':'Un boost ou le piétinement peut changer un blocage. Garde une marge de vie.',
 'Azorius · contrôle':'Contre ou destruction de masse possible. Garde une seconde menace en main.',
 'Rakdos · attrition':'Défausse et retraits possibles. Répartis les menaces plutôt que tout investir sur une seule.',
 'Gobelins':'Anticipe une attaque avec célérité et plusieurs nouveaux attaquants.',
 'Elfes':'Le mana adverse peut exploser. Ne te fie pas au seul nombre de terrains.',
 'Auras':'Surveille le lien de vie et le vol avant de te lancer dans une course.',
 'Affinité':'Une menace peut grossir très vite. Vérifie les artefacts et les bloqueurs volants.',
 'Réanimation':'Surveille le cimetière et garde si possible un contre pour le sort de réanimation.',
 'Anges':'Le gain de vie peut casser ta course. Privilégie une menace évasive qui grossit.',
 'Sorciers':'Un sort peu coûteux peut modifier le combat. Préserve ta vie et ton porteur.',
}
KILL={'Shoot the Sheriff','Fatal Push','Bitter Triumph','Go for the Throat','Heartless Act','Infernal Grasp','Cut Down','Murder','Doom Blade','Power Word Kill'}
BURN={'Collision','Lightning Bolt','Unholy Heat','Play with Fire','Lightning Helix','Galvanic Discharge','Burst Lightning','Torch the Tower','Shock'}
EXILE={'Swords to Plowshares','Path to Exile','March of Otherworldly Light','Vanishing Verse','Prismatic Ending','Solitude','Leyline Binding','Portable Hole','Sheltered by Ghosts'}
BOUNCE={'Fading Hope','Into the Roil','Brazen Borrower','Unsummon','Otawara, Soaring City'}
WIPE={'Supreme Verdict','Wrath of God','Sunfall','Day of Judgment','Farewell','Damnation'}
COUNTER={'Force Spike','Spell Pierce','Mana Tithe','Counterspell','No More Lies','Negate','Dovin’s Veto',"Dovin's Veto",'Mana Leak'}
BOOST={'Scale Up','Monstrous Rage','Giant Growth','Groundswell','Titanic Growth','Might of the Meek','Blossoming Defense'}
REMOVAL=KILL|BURN|EXILE|BOUNCE

@dataclass(frozen=True)
class Advice:
    label:str
    evidence:str
    focus:str
    tip:str
    watch:str
    detail:str

class Watch:
    def __init__(self):
        self.seen={}
        self.colors=set()
        self.stack=[]
        self.targets={}
        self.links={}
        self.counters={}
        # Nombre de cartes en main adverse, une information publique.
        self.held=None
        self.attackers=()
        self.blocking=False
        self.step=''
        self.state=-1
        self.last_turn=0
        self.last_target=None
    @property
    def attached(self):
        """Aura ou équipement → permanent qui le porte."""
        return dict(self.links.values())
    def feed(self,msg,seat,replay):
        g=msg.get('gameStateMessage',{})
        if g:
            if g.get('type')=='GameStateType_Full':
                self.stack=[]
                self.targets={}
                self.links={}
                self.counters={}
                self.state=-1
            if g.get('gameStateId',0)<self.state:return
            self.state=g.get('gameStateId',-1)
            if self.last_turn!=replay.turn:
                self.step=''
                self.last_turn=replay.turn
            self.step=g.get('turnInfo',{}).get('step',self.step).removeprefix('Step_')
            self.attackers=()
            self.blocking=False
            for z in g.get('zones',[]):
                if z['type']=='ZoneType_Hand' and z.get('ownerSeatId') not in (None,seat):self.held=len(z.get('objectInstanceIds',[]))
                if z['type']=='ZoneType_Stack':
                    self.stack=z.get('objectInstanceIds',[])
                    self.targets={k:v for k,v in self.targets.items() if k in self.stack}
            for n in g.get('diffDeletedPersistentAnnotationIds',[]):
                self.links.pop(n,None)
                self.counters.pop(n,None)
            for a in g.get('persistentAnnotations',[]):
                if 'AnnotationType_Attachment' in a.get('type',[]) and a.get('affectorId') and a.get('affectedIds'):
                    self.links[a['id']]=(a['affectorId'],a['affectedIds'][0])
                if 'AnnotationType_Counter' in a.get('type',[]) and a.get('affectedIds'):
                    d={v['key']:(v.get('valueInt32') or [0])[0] for v in a.get('details',[])}
                    self.counters[a['id']]=(a['affectedIds'][0],d.get('counter_type',0),d.get('count',0))
            for a in g.get('annotations',[])+g.get('persistentAnnotations',[]):
                if 'AnnotationType_TargetSpec' in a.get('type',[]) and a.get('affectorId') in self.stack:
                    self.targets[a['affectorId']]=tuple(a.get('affectedIds',[]))
            for n in list(replay.board or [])+self.stack:
                o=replay.objects.get(n,{})
                if o.get('visibility')!='Visibility_Public' or o.get('ownerSeatId') in (None,seat) or o.get('type')!='GameObjectType_Card':continue
                if n in self.stack and o.get('controllerSeatId')==seat:continue
                card=lookup(replay.card(n))
                if len(card.colors)<=2:self.colors|=set(card.colors)
                if card.en and not card.land:
                    self.seen[card.en]=card.name
            for source,ids in self.targets.items():
                o=replay.objects.get(source,{})
                if o.get('type')!='GameObjectType_Card' or o.get('controllerSeatId') in (None,seat) or o.get('visibility')!='Visibility_Public':continue
                for target in ids:
                    if target in (replay.board or []) and replay.objects.get(target,{}).get('controllerSeatId')==seat:
                        self.last_target=(replay.turn,source,lookup(replay.card(source)).name,lookup(replay.card(target)).name)
        if msg.get('gameStateId',self.state)<self.state:return
        if 'declareAttackersReq' in msg:
            self.attackers=tuple(x['attackerInstanceId'] for x in msg['declareAttackersReq'].get('qualifiedAttackers',[]) if any(j.get('playerSystemSeatId') not in (None,seat) for j in x.get('legalDamageRecipients',[])))
        if 'declareBlockersReq' in msg:self.blocking=True

    def analyze(self,replay,seat):
        turn=replay.turns[-1]
        f=turn['frames'][-1]
        own=[p for p in f['board'] if p['side']=='me']
        opp=[p for p in f['board'] if p['side']=='opp']
        ready=lambda side:[lookup(p['card']) for p in side if not p['tapped'] and lookup(p['card']).land]
        us,them=ready(own),ready(opp)
        sources=set(''.join(c.colors for c in us))
        hand={lookup(n).en for n in f['hand']}
        field={lookup(p['card']).en for p in own}
        label,proof=identify(self.seen)
        evidence=' · '.join(self.seen[k] for k in (proof[:3] or list(self.seen)[-2:])) or 'Pas encore de carte caractéristique'
        threats=[v for k,v in self.seen.items() if k in REMOVAL|COUNTER|BOOST|WIPE]
        plan=PLANS.get(label,'Un terrain dégagé ne prouve pas qu’une réponse est en main.')
        if label==UNKNOWN and 'Utopia Sprawl' in self.seen:
            plan='Utopia Sprawl vue. Si elle enchante encore une forêt, celle-ci peut produire un mana supplémentaire. Vérifie le terrain avant de compter le mana adverse.'
        watch=('Déjà vu · '+', '.join(threats[-2:])+'\n' if threats else '')+plan
        if label=='Dimir · Grenouille' and any(c.en=='Psychic Frog' for c in [lookup(p['card']) for p in opp]):
            watch+=' La Grenouille peut grossir par défausse.'
        if self.last_target and self.last_target[0]==replay.turn and self.last_target[1] not in self.stack:
            watch=f'{self.last_target[2]} a ciblé {self.last_target[3]}.\n'+plan
        visible=f"Terrains dégagés · toi {len(us)}  /  en face {len(them)}"
        def advice(focus,tip):
            return Advice('Hypothèse · '+label if label!=UNKNOWN else 'Archétype incertain',evidence,focus,tip,watch,visible)
        def protect(spell='',victim=None):
            if "Shardmage's Rescue" in hand and 'W' in sources:
                return 'Garde un blanc pour Shardmage’s Rescue. En réponse au ciblage, la défense talismanique peut le faire échouer.'
            if 'Spell Pierce' in hand and 'U' in sources and len(them)<2 and spell not in ('Solitude','Otawara, Soaring City'):
                return 'Garde un bleu pour Spell Pierce contre un sort non-créature. Vérifie si deux manas restent payables autrement.'
            if 'Mana Tithe' in hand and 'W' in sources and not them:
                return 'Mana Tithe peut contrer un sort si l’adversaire ne peut pas payer un de plus.'
            if 'Selfless Savior' in field and spell not in EXILE|BOUNCE and any(lookup(p['card']).en=='Selfless Savior' and p['id']!=victim for p in own):
                return 'Selfless Savior peut rendre une autre créature indestructible. Il ne couvre ni exil ni renvoi en main.'
            if "Alseid of Life's Bounty" in field and us and any(lookup(p['card']).en=="Alseid of Life's Bounty" and p['id']!=victim for p in own):
                return 'Alseid of Life’s Bounty peut donner la protection contre une couleur pour un mana et son sacrifice. Le blanc peut détacher tes auras blanches.'
            if spell in EXILE|BOUNCE:return 'L’indestructible ne suffit pas. Vérifie une protection contre le ciblage ou un contre.'
            if spell:return 'Aucune protection évidente repérée. Vérifie les capacités utilisables et évite de dépenser une aura sans effet protecteur.'
            return 'Pas de protection évidente repérée. Évite une aura supplémentaire si tu risques de perdre deux cartes.'
        # Ne conseiller une réponse à la pile que pour un sort public au sommet.
        if self.stack:
            n=self.stack[0]
            o=replay.objects.get(n,{})
            if o.get('controllerSeatId') not in (None,seat) and o.get('visibility')=='Visibility_Public' and o.get('type')=='GameObjectType_Card':
                c=lookup(replay.card(n))
                target=next((p for p in own if p['id'] in self.targets.get(n,()) and p['power'] is not None),None)
                if c.en in WIPE:
                    return advice('Sort de masse · '+c.name,'La défense talismanique ne protège pas contre un effet sans cible. Vérifie si le sort détruit ou exile avant de sacrifier Selfless Savior.')
                if c.en in COUNTER:
                    return advice('Contre · '+c.name,'Vérifie le coût supplémentaire sur la pile. Protéger une créature sur le terrain ne protège pas le sort en cours.')
                if c.en in BOOST:
                    return advice('Boost · '+c.name,'Recalcule les blessures et le piétinement. Spell Pierce peut répondre si tu as du bleu et que l’autre joueur ne paie pas deux.' if 'Spell Pierce' in hand and 'U' in sources else 'Recalcule les blessures et vérifie le piétinement avant la résolution.')
                if target:
                    reason=protect(c.en,target['id']) if c.en in REMOVAL else 'Un sort cible ta créature. Lis son effet avant de dépenser une protection.'
                    return advice('Cible · '+lookup(target['card']).name,c.name+' sur la pile. '+reason)
                return advice('Sur la pile · '+c.name,'Vérifie les cibles et les coûts avant de répondre. '+('Un retrait est visible.' if c.en in REMOVAL else ''))
            return advice('Résolution en cours','Attends la résolution avant de compter les dégâts ou de réinvestir dans une aura.')
        enemies=[p for p in opp if p['power'] is not None]
        blockers=[p for p in enemies if not p['tapped']]
        attackers=[p for p in own if p['id'] in self.attackers and p['power'] is not None]
        incoming=[p for p in enemies if p['attack']]
        pressure=sum(max(0,p['power']) for p in enemies)
        hp=f['life'].get('me')
        if not f['known'] or any(not p['card'] for p in f['board']):
            return advice('Plateau incomplet','Vérifie les permanents dans Arena avant de décider.')
        if turn['me'] is False and replay.phase=='Combat' and (self.blocking or incoming) and self.step not in ('CombatDamage','EndCombat','FirstStrikeDamage'):
            return advice('Avant les blessures',f"Force visible des attaquants · {sum(max(0,p['power']) for p in incoming)}. "+('Contre les boosts, un blocage à égalité peut devenir perdant. Vérifie le piétinement.' if label=='Aggro · boosts rouges' else 'Vérifie les capacités de combat et la valeur de ton porteur avant de bloquer.'))
        if turn['me'] and attackers:
            power=sum(max(0,p['power']) for p in attackers)
            rival=f['life'].get('opp')
            danger=hp is not None and hp<=pressure
            if not blockers and rival and power>=rival:
                return advice('Fenêtre de victoire',f'{power} de force pour {rival} PV adverses. Aucun bloqueur dégagé visible. Vérifie les réponses et le gain de vie avant de tout engager.')
            if danger:
                return advice('Préserve ta défense',f'En face, {pressure} de force visible pour tes {hp} PV. Garde un bloqueur si la course est défavorable. Vérifie vigilance et lien de vie.')
            if not blockers and them and (label in ('Dimir · Grenouille','Rakdos · attrition') or any(k in REMOVAL for k in self.seen)):
                return advice('Attaque sous protection','Pas de bloqueur dégagé visible. '+protect())
            if not blockers:
                return advice('Passe à l’offensive',f'Aucun bloqueur dégagé visible. {power} de force proposée. '+(protect() if them else 'Profite de la fenêtre sans ajouter une aura inutile. Vérifie les capacités activées.'))
            return advice('Choisis tes attaques',f"{power} de force proposée face à {len(blockers)} créature(s) dégagée(s). Compare les échanges, le vol et le lien de vie avant d’envoyer ton porteur.")
        if turn['me'] and replay.phase=='Main1' and not any(p['power'] is not None for p in own):
            if 'Portable Hole' in hand and any(lookup(p['card']).en=='Utopia Sprawl' for p in opp):
                return advice('Freiner son mana','Portable Hole peut exiler Utopia Sprawl. Tu ralentis sa sortie, mais tu renonces à garder Portable Hole pour un bloqueur à bas coût.')
            if 'Kor Spiritdancer' in hand and hand.intersection({"Sentinel's Eyes",'Staggering Insight','Sheltered by Ghosts','Ethereal Armor'}):
                return advice('Prépare ta pioche','Kor Spiritdancer peut te faire piocher dès que tu lances une aura. Si tu la joues sans mana pour enchaîner, elle reste exposée avant ta première pioche.')
        if turn['me'] and replay.phase=='Main1' and any(p['power'] is not None for p in own):
            if hp is not None and hp<=pressure and enemies:
                return advice('Prévois le retour',f'En face, {pressure} de force visible pour tes {hp} PV. Vérifie le lien de vie et garde un bloqueur avant de chercher les derniers dégâts.')
            if them and (label in ('Dimir · Grenouille','Rakdos · attrition','Azorius · contrôle') or any(k in REMOVAL|COUNTER for k in self.seen)):
                return advice('Protège ton porteur',protect())
            if not blockers and not them:
                return advice('Prépare ton attaque','Aucun terrain ni bloqueur dégagé visible en face. Vérifie la célérité ou le mal d’invocation avant d’investir une aura.')
            if 0<len(them) and hand.intersection({"Shardmage's Rescue",'Spell Pierce','Mana Tithe'}):return advice('Garde une réponse',protect())
        if turn['me'] is False and any(p['power'] is not None for p in own) and them and label=='Dimir · Grenouille':
            return advice('Surveille le retrait',protect())
        if "Alseid of Life's Bounty" in field and any('aura' in lookup(p['card']).text.partition('\n')[0].lower() and 'W' in lookup(p['card']).colors for p in own):
            return advice('Protection à double tranchant','La protection contre le blanc peut détacher tes auras blanches. Compare cette perte au risque de perdre le porteur.')
        if turn['me'] is None:return advice('Tour non identifié','Attends le prochain état transmis par Arena.')
        if any(p['power'] is not None for p in own) and them and hand.intersection({"Shardmage's Rescue",'Spell Pierce','Mana Tithe'}):return advice('Garde une réponse',protect())
        if not turn['me']:return advice('Tour adverse','Regarde ce que ton adversaire engage avant de dépenser ta protection.')
        if replay.phase in ('Main2','Ending'):return advice('Prépare le retour','Quel mana faut-il garder pour défendre ta créature pendant le tour adverse ?')
        return advice('Ton tour','Compare les dégâts des deux prochaines attaques et la valeur de ton meilleur bloqueur.')
