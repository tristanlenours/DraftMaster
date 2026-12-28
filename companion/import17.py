"""Agrégation des données publiques 17Lands. Aucun identifiant de joueur conservé."""
from pathlib import Path
import csv,gzip,json,tempfile,urllib.request,shutil,re,sys

folder=Path(__file__).parent/'stats'
def aggregate(path):
    with gzip.open(path,'rt',encoding='utf-8-sig',newline='') as f:
        header=next(csv.reader(f))
        outcome=header.index('won')
        first=header.index(next(c for c in header if c.startswith('opening_hand_')))
        fields={}
        totals={}
        for i,col in enumerate(header[first:]):
            if col.startswith(('opening_hand_','drawn_')):
                name=col.removeprefix('opening_hand_').removeprefix('drawn_')
                fields[i]=name
                totals[name]=[0,0]
        games=0
        start=end=''
        for row in csv.reader(f):
            if len(row)!=len(header) or row[outcome].lower() not in ('true','false','1','0'):raise ValueError('CSV inattendu')
            day=row[header.index('game_time')][:10]
            start=min(start or day,day)
            end=max(end,day)
            games+=1
            win=int(row[outcome].lower() in ('true','1'))
            for i,name in fields.items():
                value=row[first+i]
                if value!='0':
                    n=int(value)
                    totals[name][0]+=n*win
                    totals[name][1]+=n
        if not games or not totals:raise ValueError('Archive vide')
        return dict(start=start,end=end,games=games,cards={k:v for k,v in totals.items() if v[1]})
def build(key,path=None):
    if not re.fullmatch(r'[A-Za-z0-9_-]+\.[A-Za-z]+',key):raise ValueError(key)
    url=f'https://data.17landscapes.com/analysis_data/game_data/game_data_public.{key}.csv.gz'
    with tempfile.TemporaryDirectory() as d:
        if not path:
            path=Path(d)/'archive.gz'
            with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Lumen-MTGA/1.0 (personal draft analysis)'}),timeout=60) as src,path.open('wb') as out:shutil.copyfileobj(src,out)
        stats=aggregate(path)
        stats.update(source=url,key=key)
        folder.mkdir(exist_ok=True)
        target=folder/(key+'.json')
        tmp=target.with_suffix('.tmp')
        tmp.write_text(json.dumps(stats,ensure_ascii=False),encoding='utf8')
        tmp.replace(target)
        print(key,stats['games'],stats['start'],stats['end'],len(stats['cards']),flush=True)
if __name__=='__main__':build(*sys.argv[1:])
