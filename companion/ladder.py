"""Suivi Historique BO1 par liste et par saison. Aucune écriture dans Arena."""
import json
from functools import lru_cache
from extract import db,loc
from collections import Counter,defaultdict
from coach import lookup
from construit import azorius

class RankReader:
    def __init__(self,db):
        self.db=db
        db.execute('create table if not exists ladder_rank(game text primary key, season integer, division text, tier integer, step integer, maximum integer, inferred integer)')
        db.execute('create table if not exists ladder_tags(game text primary key, label text)')
        self.reset()
    def reset(self):
        self.previous=None
        self.pending=None
        self.grid={}
    def finish(self,uid,event,result):
        if event=='Historic_Ladder':self.pending=(uid,result)
        else:self.pending=None
    def read(self,raw):
        if b'"constructedRankInfo"' in raw:
            d=json.loads(raw[raw.index(b'{'):])
            season=d['currentSeason']
            grid=d['constructedRankInfo']
            missing=set(season.get('seasonConstructedRewards',{}))-{'Mythic'}-{x.get('rankClass') for x in grid}
            default='Bronze' if missing=={'Bronze'} else ''
            self.grid[season['seasonOrdinal']]=(default,{(x.get('rankClass',default),x.get('level')):x.get('steps') for x in grid})
        elif b'"constructedSeasonOrdinal"' in raw:
            d=json.loads(raw[raw.index(b'{'):])
            season=d['constructedSeasonOrdinal']
            counts=tuple(int(d.get('constructedMatches'+key,0)) for key in ('Won','Lost','Drawn'))
            prev=self.previous
            self.previous=(season,counts)
            pending=self.pending
            self.pending=None
            if not pending or not prev or prev[0]!=season:return
            uid,outcome=pending
            delta=tuple(n-p for n,p in zip(counts,prev[1]))
            if delta!={'V':(1,0,0),'D':(0,1,0),'N':(0,0,1)}[outcome]:return
            default,grid=self.grid.get(season,('',{}))
            rank=d.get('constructedClass') or d.get('constructedRankClass') or default
            tier=d.get('constructedLevel')
            self.db.execute('insert or ignore into ladder_rank values(?,?,?,?,?,?,?)',
                (uid,season,rank,tier,d.get('constructedStep',0),grid.get((rank,tier)),int(not (d.get('constructedClass') or d.get('constructedRankClass')))))

def rank_label(rank):
    if not rank:return 'Rang non relevé'
    season,division,tier,step,maximum,inferred=rank
    label={'Silver':'Argent','Gold':'Or','Platinum':'Platine','Diamond':'Diamant','Mythic':'Mythique'}.get(division,division or '?')
    roman={1:'I',2:'II',3:'III',4:'IV'}.get(tier,'')
    return f"{label}{'*' if inferred and division else ''} {roman} · {step}/{maximum or '?'}" if division!='Mythic' else label

# Chaque hypothèse exige au moins deux cartes distinctes, dont une signature.
RULES={
 'Vert · accélération':(['Outcaster Trailblazer','Kiora, Behemoth Beckoner','Nykthos, Shrine to Nyx'],['Utopia Sprawl','Polukranos Reborn','Old-Growth Troll','Cavalier of Thorns']),
 'Dimir · Grenouille':(['Psychic Frog'],['Tamiyo, Inquisitive Student','Baleful Strix','Thoughtseize','Fatal Push','Orcish Bowmasters']),
 'Gruul · aggro':(['Gruul Spellbreaker','Zhur-Taa Goblin','Reckless Stormseeker'],['Zhur-Taa Goblin','Llanowar Elves','Bonecrusher Giant','Questing Beast','Embercleave']),
 'Aggro · boosts rouges':(['Heartfire Hero','Cacophony Scamp','Emberheart Challenger'],['Cacophony Scamp','Monastery Swiftspear','Slickshot Show-Off','Demonic Ruckus','Monstrous Rage']),
 'Azorius · contrôle':(['Teferi, Hero of Dominaria','Supreme Verdict','No More Lies'],['The Wandering Emperor','Absorb','Shark Typhoon','Memory Deluge','Dovin’s Veto']),
 'Rakdos · attrition':(['Bloodtithe Harvester','Kroxa, Titan of Death’s Hunger','Fable of the Mirror-Breaker'],['Thoughtseize','Fatal Push','Orcish Bowmasters','Sheoldred, the Apocalypse']),
 'Gobelins':(['Muxus, Goblin Grandee','Goblin Matron','Goblin Warchief'],['Skirk Prospector','Conspicuous Snoop','Goblin Chieftain','Krenko, Mob Boss']),
 'Elfes':(['Elvish Archdruid','Elvish Warmaster','Allosaurus Shepherd'],['Llanowar Elves','Elvish Mystic','Elvish Clancaller','Leaf-Crowned Visionary']),
 'Auras':(['Kor Spiritdancer',"Light-Paws, Emperor's Voice"],['Ethereal Armor','All That Glitters',"Sentinel's Eyes",'Sheltered by Ghosts']),
 'Affinité':(['Thought Monitor','Myr Enforcer','Patchwork Automaton'],['Ornithopter','Springleaf Drum','Cranial Plating','Nettlecyst']),
 'Réanimation':(['Persist','Unburial Rites','Priest of Fell Rites'],['Atraxa, Grand Unifier','Faithless Looting','Unmarked Grave','Archon of Cruelty']),
 'Anges':(['Giada, Font of Hope','Righteous Valkyrie'],['Bishop of Wings','Resplendent Angel','Youthful Valkyrie']),
 'Sorciers':(['Symmetry Sage','A-Symmetry Sage','Dreadhorde Arcanist'],['Soul-Scar Mage','Balmor, Battlemage Captain','Wizard’s Lightning']),
}
UNKNOWN='Non identifié'
def identify(seen):
    candidates=[]
    for label,(keys,other) in RULES.items():
        keys=[x.replace('’',"'") for x in keys]
        other=[x.replace('’',"'") for x in other]
        evidence=set(keys+other)&set(seen)
        if len(evidence)>=2 and set(keys)&evidence:candidates.append((len(evidence),label,sorted(evidence)))
    candidates.sort(reverse=True)
    if not candidates or len(candidates)>1 and candidates[0][0]==candidates[1][0]:return UNKNOWN,[]
    return candidates[0][1],candidates[0][2]

@lru_cache(maxsize=1)
def signatures_fr():
    names={n.replace('’',"'") for rule in RULES.values() for group in rule for n in group}
    mapping={}
    for title,en in db.execute("select distinct titleid,loc from cards join localizations_enUS on locid=titleid where formatted in (0,1)"):
        if en.replace('’',"'") in names:
            # Les parties déjà enregistrées portent parfois le nom français.
            for shown in (loc(title),en):mapping[shown]=en.replace('’',"'")
    return mapping

def observe(turns):
    seen={}
    spells=[]
    for turn in turns:
        for f in turn['frames']:
            for p in f['board']:
                if p['side']=='opp' and p['card']:
                    c=lookup(p['card'])
                    if c.en and not c.land:seen[c.en.replace('’',"'")]=c.name
            spells.extend(e.split(' · ',2)[2] for e in f['events'] if e.startswith('Adversaire · sort · '))
    for spell in spells:
        if spell in signatures_fr():seen[signatures_fr()[spell]]=spell
    return seen,spells

def signature(deck):
    return tuple(sorted((lookup(n).en or str(n)) for n in deck))

def result(games):
    counter=Counter(g['result'] for g in games)
    w,l,d=counter['V'],counter['D'],counter['N']
    return f'{w} V  {l} D'+(f'  {d} N' if d else '')+(f'   ·   {w/(w+l):.0%}' if w+l else '')

def status(games):
    if not games or games[0]['label']==UNKNOWN:return 'À classer'
    cnt=Counter(r['result'] for r in games)
    n=cnt['V']+cnt['D']
    if n<3:return 'Découverte'
    if cnt['D']>cnt['V']:return 'À travailler' if n>=5 else 'À surveiller'
    return 'En observation'

def history(a):
    rows=[]
    tags=dict(a.db.execute('select * from ladder_tags'))
    ranks={r[0]:r[1:] for r in a.db.execute('select * from ladder_rank')}
    versions={}
    for g in a.rows():
        if g['kind']!='game' or g['event']!='Historic_Ladder' or not azorius(g['deck']):continue
        uid=g['id']
        seen,spells=observe(a.replay_for(uid))
        raw,proof=identify(seen)
        rank=ranks.get(uid)
        version=versions.setdefault(signature(g['deck']),len(versions)+1)
        g.update(version=version,rank=rank,season=rank[0] if rank else None,auto=raw,label=tags.get(uid,raw),manual=uid in tags,
                 evidence=[seen[k] for k in proof],spells=spells,seen=list(seen.values()))
        rows.append(g)
    return rows

def groups(rows):
    by=defaultdict(list)
    for r in rows:by[r['label']].append(r)
    return sorted(by.items(),key=lambda pair:({'À travailler':0,'À surveiller':1,'Découverte':2,'En observation':3,'À classer':4}[status(pair[1])],-len(pair[1]),pair[0]))

def adjustment(rows):
    if not rows:return 'Aucune partie classée pour cette sélection.'
    rows=[g for g in rows if g['version']==rows[-1]['version']]
    counts=Counter(lookup(n).en for n in rows[-1]['deck'])
    losses=[g for g in rows if g['result']=='D']
    if len(losses)>=3 and len(losses)<=sum(g['result']=='V' for g in rows) and not any(status(v) in ('À surveiller','À travailler') for _,v in groups(rows)):
        return 'Ta liste ne présente pas de matchup déficitaire récurrent dans cette sélection. Garde cette version et continue à suivre tes défaites.'
    removal=['Shoot the Sheriff','Bitter Triumph','Fatal Push','Unholy Heat','Swords to Plowshares','Lightning Bolt','Path to Exile']
    heavy=[g for g in losses if sum(s in removal for s in g['spells'])>=2]
    bad=[(k,v) for k,v in groups(rows) if status(v) in ('À surveiller','À travailler')]
    fast=[g for g in losses if g['label'] in ('Aggro · boosts rouges','Gruul · aggro','Gobelins','Elfes','Sorciers')]
    hints=[]
    if heavy:
        hints.append((len(heavy),'retraits répétés dans '+str(len(heavy))+' défaite(s)',92089,[82096,69803,77487],
          'Shardmage’s Rescue donne la défense talismanique au tour où il arrive. Garde un blanc dégagé. Tu perds une option proactive et restes vulnérable aux destructions de masse.'))
    if fast:
        hints.append((len(fast),'départs agressifs dans '+str(len(fast))+' défaite(s)',77138,[77487,82096,70739],
          'Portable Hole peut retirer une menace de valeur de mana 2 ou moins pour un blanc. Il réduit la place pour les auras ou la protection et ne répond pas aux grosses créatures.'))
    if bad and bad[0][0]=='Azorius · contrôle':
        hints.append((len(bad[0][1]),'contrôle en tête des difficultés',79505,[77138,69803],
          'Spell Pierce protège contre certains sorts non-créature. Il exige du bleu disponible et perd en efficacité quand l’adversaire peut payer deux.'))
    for n,signal,add,options,why in sorted(hints,reverse=True):
        if not 0<counts[lookup(add).en]<4:continue
        cut=next((x for x in options if counts[lookup(x).en]),None)
        if not cut:continue
        title='Essai possible' if n>=3 else 'Piste à confirmer · conserve la liste pour le moment'
        return f'{title}\n{signal.capitalize().replace("1 défaite(s)","1 défaite").replace("défaite(s)","défaites")}.\n\nSi la tendance persiste, teste un seul échange en BO1.\n+1  {lookup(add).name}\n−1  {lookup(cut).name}\n\n{why}\n\nCompare ensuite les mêmes matchups sur les deux versions.'
    return 'Garde cette version. Aucune tendance ne justifie encore un échange précis. Note après chaque défaite si tu manquais de mana, de protection ou de pression.'

def delta(previous,current):
    def names(deck):return Counter(lookup(n).name for n in deck)
    a,b=names(previous),names(current)
    return '  ·  '.join(f'{sign}{n} {name}' for sign,changes in [('+',b-a),('−',a-b)] for name,n in changes.items())
