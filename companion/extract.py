"""Extraction locale en lecture seule. Seules les cartes sont exportées."""
from pathlib import Path
import json,re,sqlite3
from functools import lru_cache
root=Path(__file__).parent
db=sqlite3.connect(max(Path(r'C:\Program Files\Wizards of the Coast\MTGA\MTGA_Data\Downloads\Raw').glob('Raw_CardDatabase*'),key=lambda p:p.stat().st_mtime).as_uri()+'?mode=ro',uri=True)
def loc(i,lang='frFR'):
    row=db.execute(f'select Loc from Localizations_{lang} where LocId=? order by Formatted=1 desc,Formatted limit 1',(i,)).fetchone()
    text=re.sub('<[^>]+>','',row[0]) if row else ''
    return re.sub(r'[{]o([^}]+)[}]',lambda m:'{'+m[1].replace('o','')+'}',text)
def rule(item):
    """Texte d’une capacité, précédé de son coût en loyauté pour un planeswalker."""
    ability,_,text=item.rpartition(':')
    row=db.execute('select LoyaltyCost from Abilities where Id=?',(ability,)).fetchone() if ability else None
    return (f'{row[0]} : ' if row and row[0] else '')+loc(text)
def ability(n):
    row=db.execute('select TextId from Abilities where Id=?',(n,)).fetchone()
    text=loc(row[0]) if row else ''
    # Arena marque ainsi les capacités sans texte affichable.
    return '' if text.startswith('#') else text
def counter(kind):
    row=db.execute("select LocId from Enums where Type='CounterType' and Value=?",(kind,)).fetchone()
    return loc(row[0]) if row else ''
def rename(text,pairs):
    """Remplace des noms français de cartes par leur nom anglais. pairs : (français, anglais)."""
    straight=lambda s:s.replace('’',"'")
    for fr,en in sorted(dict.fromkeys(pairs),key=lambda x:-len(x[0])):
        # « Gingembre » suffit souvent pour « Gingembre, reine des sucreries ».
        for a,b in [(fr,en)]+([(fr.split(',')[0],en.split(',')[0])] if ',' in fr else []):
            if not a or a==b or straight(a) not in straight(text):continue
            text=re.sub(r'(?<!\w)'+re.escape(straight(a)).replace("'","['’]")+r'(?!\w)',lambda m:b,text)
    return text
@lru_cache(maxsize=1)
def titles():
    """Nom anglais de chaque nom français."""
    # Arena entoure les traits d’union de balises, absentes des noms affichés.
    bare=lambda s:re.sub('<[^>]+>','',s)
    return {bare(fr).replace('’',"'"):bare(en) for fr,en in db.execute('select f.Loc,e.Loc from Cards c join Localizations_frFR f on f.LocId=c.TitleId and f.Formatted=1 join Localizations_enUS e on e.LocId=c.TitleId and e.Formatted=1 order by c.IsPrimaryCard') if fr and en}
EVENT=re.compile(r"^(Tu pioches · |(?:Toi|Adversaire) · (?:terrain|sort) · )(.+)$")
def event(text):
    """Une ligne de relevé, avec les noms anglais. Les parties enregistrées avant gardent des noms français."""
    to=lambda s:titles().get(s.replace('’',"'"),s)
    if m:=EVENT.match(text):return m[1]+to(m[2])
    if m:=re.match(r'^(.+) → (.+) · (\d+ blessures?)$',text):return f"{to(m[1])} → {m[2] if m[2] in ('toi','adversaire') else to(m[2])} · {m[3]}"
    return text
def card(n):
    """Règles en français, noms en anglais : c’est la langue du client Arena du joueur."""
    a,b,c,m,p,t,ids=db.execute('select TitleId,TypeTextId,SubtypeTextId,OldSchoolManaText,Power,Toughness,AbilityIds from Cards where GrpId=?',(n,)).fetchone()
    fr,en=loc(a),loc(a,'enUS')
    return dict(name=en or fr,en=en,fr=fr or en,kind=loc(b)+' '+loc(c),mana=m.replace('o',' ' ).strip(),pt=f'{p}/{t}' if p else '',rules=[rename(rule(x),[(fr,en)]) if en else rule(x) for x in ids.split(',') if x])
def extract(path):
    drafts={}
    for line in path.open(encoding='utf8',errors='replace'):
        if 'Draft.Notify {' in line:
            d=json.loads(line.split('Draft.Notify ')[1])
            drafts.setdefault(d['draftId'],{})[d['SelfPack'],d['SelfPick']]=dict(pack=list(map(int,d['PackCards'].split(','))))
        elif '==> EventPlayerDraftMakePick {' in line:
            d=json.loads(json.loads(line.split('EventPlayerDraftMakePick ')[1])['request'])
            row=drafts.get(d['DraftId'],{}).get((d['Pack'],d['Pick']))
            if row and d['GrpIds'][0] in row['pack']: row['pick']=d['GrpIds'][0]
    for draft in drafts.values():
        rows=[draft[k] for k in sorted(draft)]
        if len(rows)==45 and all('pick' in r for r in rows) and rows[0]['pick']==75276 and rows[-1]['pick']==86993:
            cards={n:card(n) for r in rows for n in r['pack']}
            (root/'draft.js').write_text('const data='+json.dumps(dict(rows=rows,cards=cards),ensure_ascii=False),encoding='utf8')
            return True
if __name__=='__main__':
    folder=Path.home()/'AppData/LocalLow/Wizards Of The Coast/MTGA'
    if not any(extract(p) for p in folder.glob('Player*.log')): raise SystemExit('Session non retrouvée')
