"""Sélection locale et pondération prudente des statistiques 17Lands."""
import re,json,unicodedata
from functools import lru_cache
from import17 import folder

def normalized(name):
    return unicodedata.normalize('NFKC',name.split(' // ')[0]).replace('’',"'").casefold().strip()

def event_key(event):
    if re.match(r'^CubeDraft_Powered(?:_|$)',event):return 'Cube_-_Powered.PremierDraft'
    if re.match(r'^(?:TradCubeDraft_Powered|CubeDraft_Trad_Powered)(?:_|$)',event):return 'Cube_-_Powered.TradDraft'
    m=re.match(r'^(PremierDraft|TradDraft|QuickDraft|PickTwoDraft)_([A-Za-z0-9]{2,6})(?:_|$)',event)
    if m:
        fmt,exp=m.groups()
        key=exp.upper()+'.'+fmt
        return key+'Combined' if not (folder/(key+'.json')).exists() and (folder/(key+'Combined.json')).exists() else key
    return ''

# Repères mesurés sur 423 sorts du Powered Cube Premier 2025 : pente du GIH selon l’estimation par le texte,
# point moyen, puis échelle qui conserve la dispersion de l’ancienne note (écart-type 1,57 pour 3,26 points de GIH).
SLOPE,CENTER,MEAN,SCALE,PRIOR=.0094,4.93,.5528,48,600

# Une carte moyenne du cube vaut 5. Un écart-type vaut 1,75 point.
WIDTH=1.75

class Dataset:
    def __init__(self,data,notes=None):
        self.data=data
        self.notes=notes or {}
        self.rated=data['key'].startswith('Cube_')
        self.title=data['key'].replace('Cube_-_Powered','Powered Cube').replace('.',' · ')+' · '+data['end'][:7]
        self.cards={normalized(name):pair for name,pair in data['cards'].items()}
        self.mean=sum(w for w,n in self.cards.values())/sum(n for w,n in self.cards.values())
    def measure(self,c):
        pair=self.cards.get(normalized(c.en))
        if not pair:return None
        w,n=pair
        # Réduction vers la moyenne des occurrences, influence plafonnée.
        scale=.65 if self.data['key'].startswith('Cube_') else 1
        delta=scale*max(-1.6,min(1.6,32*(w-n*self.mean)/(n+600))) if n>=100 else 0
        return w/n,n,delta
    def note(self,c):
        """Relevés réunis par notes.py, ou rien."""
        return self.notes.get(normalized(c.en)) if c.en else None
    def known(self,c):
        """Vrai si la note brute s’appuie sur des parties ou des relevés, et non sur le texte ou l’Elo d’un autre cube."""
        note=self.note(c)
        return bool(self.measure(c) or note and 'catalog' not in note)
    def rating(self,c):
        """Note brute sur 10, sans tenir compte du deck. Sans relevé, l’estimation par le texte reste proche de la moyenne."""
        if not c.en:return c.power
        if not self.rated:
            metric=self.measure(c)
            delta=metric[2] if metric and abs(metric[2])>=.05 else 0
            return max(0,min(10,c.power+delta))
        if note:=self.note(c):return max(0,min(10,5+WIDTH*note['z']))
        prior=self.mean if c.land else MEAN+SLOPE*(c.power-CENTER)
        w,n=self.cards.get(normalized(c.en),(0,0))
        return max(0,min(10,5+SCALE*((w+PRIOR*prior)/(n+PRIOR)-self.mean)))
    def describe(self,c,detail=False):
        result=self.measure(c)
        note=self.note(c) or {}
        if not result and 'recent' in note:
            rate,n=note['recent']
            label=f'GIH {rate:.1f}% · n={n:,}'
        elif not result:
            label='Note Untapped %d/55'%note['untapped'] if 'untapped' in note else 'Sans données'
            if self.rated and detail and 'untapped' not in note:label+=' · note estimée d’après '+('l’Elo CubeCobra' if 'catalog' in note else 'le texte')
        else:label=f'GIH {result[0]:.1%} · n={result[1]:,}'
        label=label.replace(',',' ').replace('.',',')
        if detail and self.rated:label+=f' · note brute {self.rating(c):.1f}/10'.replace('.',',')
        elif detail and result:label+=f' · effet {result[2]:+.2f} pt' if result[1]>=100 else ' · trop peu de données'
        return label
@lru_cache(maxsize=24)
def load(key):
    if not key:return None
    try:
        path=folder/'notes'/(key.split('.')[0]+'.json')
        notes=json.loads(path.read_text(encoding='utf8'))['cards'] if path.exists() else None
        return Dataset(json.loads((folder/(key+'.json')).read_text(encoding='utf8')),notes)
    except (OSError,ValueError,TypeError,KeyError,ZeroDivisionError):return None
