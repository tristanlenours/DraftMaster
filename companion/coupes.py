"""Repères posés sur la liste du deck pendant la construction : quelles cartes retirer, et pourquoi.

Arena n’écrit pas dans son journal où en est la liste. Lumen lit donc les noms affichés avec la reconnaissance de texte de Windows,
sur ce PC. Seule la zone de la liste est copiée, dans un fichier temporaire effacé à la fin."""
import ctypes as c
from ctypes import wintypes as w
import difflib,json,re,struct,subprocess,threading,unicodedata
from collections import Counter
from functools import lru_cache
from incrustation import Layer,U,client,cursor

# Zone de la liste, en part de la hauteur de la fenêtre et mesurée depuis son bord droit : elle garde sa taille quand la fenêtre s’élargit.
NAMES=(.325,.079)
ROW=(.379,.015)
TOP,BOTTOM=.095,.895
HEIGHT=.040
PAUSE=.25
# Cartes du pool, à gauche de la liste. Un titre plus grand est celui de la carte agrandie sous la souris.
POOL=(.17,.95)
TITLE=(.007,.0165)
CLEAR=.09
SURE=.75
STYLE=dict(couleur=('#ff7a6b','#3a1512','#ffd9d3','✕'),faible=('#ffb45e','#33210c','#ffe6c4','✕'),terrain=('#8fb7d6','#12263a','#dcecfa','⇄'),limite=('#ffe08a','#2f2608','#fff3cc','?'))

# Reste ouvert pendant la construction : seul le premier appel paie le démarrage.
SCRIPT=r'''
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=New-Object Text.UTF8Encoding $false
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime]
$task=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0]
function Wait-Op($o,$t){$k=$task.MakeGenericMethod($t).Invoke($null,@($o));$k.Wait();$k.Result}
$engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
while($path=[Console]::In.ReadLine()){
 $rows=New-Object Collections.ArrayList
 try{
  $file=[IO.File]::OpenRead($path)
  try{
   $decoder=Wait-Op ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync([System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($file))) ([Windows.Graphics.Imaging.BitmapDecoder])
   $bitmap=Wait-Op ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
   $read=Wait-Op ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
   foreach($line in $read.Lines){
    $top=1e9;$low=0;$left=1e9
    foreach($word in $line.Words){$b=$word.BoundingRect;$top=[Math]::Min($top,$b.Y);$low=[Math]::Max($low,$b.Y+$b.Height);$left=[Math]::Min($left,$b.X)}
    $null=$rows.Add(@{text=$line.Text;x=$left;y=($top+$low)/2;h=$low-$top})
   }
  }finally{$file.Dispose()}
 }catch{}
 [Console]::Out.WriteLine((ConvertTo-Json -Compress -InputObject @($rows)))
}
'''

@lru_cache(maxsize=2000)
def letters(text):
    """Lettres seules, sans accents : la lecture confond volontiers symboles et ponctuation."""
    return ''.join(x for x in unicodedata.normalize('NFKD',text).casefold() if 'a'<=x<='z')

def match(text,cards):
    """Carte du pool dont le nom, anglais ou français, ressemble au texte lu. Arena coupe les noms longs."""
    said=letters(text)
    if len(said)<3:return None
    best=max(((difflib.SequenceMatcher(None,said,n if len(n)<=len(said)+2 else n[:len(said)+1]).ratio(),i) for i,card in enumerate(cards) for n in (letters(card['en']),letters(card['name']),letters(card.get('fr',''))) if n),default=(0,0))
    return cards[best[1]] if best[0]>=SURE else None

def total(rows):
    """Nombre de cartes annoncé par Arena, seulement pour un deck de 40."""
    for r in rows:
        if m:=re.search(r'(\d{1,3})\s*/\s*40\b',r['text']):return int(m[1])

def marks(rows,cards):
    """Lignes à annoter : (hauteur dans la zone lue, carte). Une carte sans note ni conseil reste sans repère."""
    return tuple((r['y'],card) for r in rows if (card:=match(r['text'],cards)) and (card['kind'] or card.get('raw')))

def titles(rows,cards,height):
    """Titres des cartes du pool : (gauche, hauteur, carte). Un titre a l’illustration sous lui, jamais une autre ligne de texte."""
    out=[]
    for r in rows:
        if not TITLE[0]*height<=r['h']<=TITLE[1]*height or len(letters(r['text']))<4:continue
        if any(0<o['y']-r['y']<CLEAR*height and abs(o['x']-r['x'])<.05*height for o in rows if o is not r):continue
        card=match(r['text'],cards)
        if card and card.get('raw'):out.append((r['x'],r['y'],card))
    return tuple(out)

def verdict(n):
    if n is None:return ''
    return 'Le compte est bon : 40 cartes' if n==40 else f'Encore {n-40} à retirer' if n>40 else f'Il manque {40-n} carte'+('s' if n<39 else '')

def zone(width,height):
    return round(width-NAMES[0]*height),round(TOP*height),round((NAMES[0]-NAMES[1])*height),round((BOTTOM-TOP)*height)
def shelf(width,height):
    """Zone des cartes du pool."""
    return 0,round(POOL[0]*height),max(1,round(width-(ROW[0]+.01)*height)),round((POOL[1]-POOL[0])*height)

G=c.WinDLL('gdi32')
P=c.c_void_p
D=c.WinDLL('user32')
D.GetDC.restype=G.CreateCompatibleDC.restype=G.CreateCompatibleBitmap.restype=G.SelectObject.restype=P
D.GetDC.argtypes=[P];D.ReleaseDC.argtypes=[P,P];D.PrintWindow.argtypes=[P,P,w.UINT]
G.CreateCompatibleDC.argtypes=G.DeleteDC.argtypes=G.DeleteObject.argtypes=[P]
G.CreateCompatibleBitmap.argtypes=[P,c.c_int,c.c_int];G.SelectObject.argtypes=[P,P]
G.BitBlt.argtypes=[P,c.c_int,c.c_int,c.c_int,c.c_int,P,c.c_int,c.c_int,w.DWORD]
G.GetDIBits.argtypes=[P,P,w.UINT,w.UINT,P,P,w.UINT]

def snapshot(hwnd,size,area):
    """Copie d’une zone de la fenêtre d’Arena, au format BMP. Les incrustations n’y figurent pas."""
    x,y,width,height=area
    screen=D.GetDC(None)
    dcs,maps=[],[]
    try:
        for a,b in (size,(width,height)):
            dc=G.CreateCompatibleDC(screen);dcs.append(dc)
            m=G.CreateCompatibleBitmap(screen,a,b);maps.append((dc,m,G.SelectObject(dc,m)))
        # 3 : zone cliente seulement, contenu accéléré compris.
        if not D.PrintWindow(hwnd,dcs[0],3) or not G.BitBlt(dcs[1],0,0,width,height,dcs[0],x,y,0xCC0020):return None
        dc,m,old=maps[1]
        G.SelectObject(dc,old)
        head=struct.pack('<IiiHHIIiiII',40,width,-height,1,32,0,width*height*4,0,0,0,0)
        info=c.create_string_buffer(head,len(head)+16)
        raw=c.create_string_buffer(width*height*4)
        if G.GetDIBits(dc,m,0,height,raw,info,0)!=height:return None
        return struct.pack('<2sIHHI',b'BM',54+len(raw),0,0,54)+head+raw.raw
    finally:
        for dc,m,old in maps:
            G.SelectObject(dc,old);G.DeleteObject(m)
        for dc in dcs:G.DeleteDC(dc)
        D.ReleaseDC(None,screen)

class Reader:
    """Lecture hors de la boucle d’affichage. Un seul programme Windows, arrêté dès que la construction se termine."""
    def __init__(self,path):
        self.path=path
        self.goal=None
        self.rows=None
        self.pool=()
        self.proc=None
        self.wake=threading.Event()
        threading.Thread(target=self.work,daemon=True).start()
    def aim(self,goal):
        """goal : (fenêtre, largeur, hauteur), ou None pour s’arrêter."""
        if goal==self.goal:return
        self.goal,self.rows,self.pool=goal,None,()
        self.wake.set()
    def work(self):
        while True:
            goal=self.goal
            if not goal:
                self.close()
                self.wake.wait()
                self.wake.clear()
                continue
            try:
                rows=self.read(goal)
                # Le pool n’est lu que sur l’écran d’un deck de 40.
                pool=self.read(goal,shelf) or () if rows and total(rows) is not None else ()
            except (OSError,ValueError):
                self.close()
                rows,pool=None,()
            if goal==self.goal:self.rows,self.pool=rows,pool
            self.wake.wait(PAUSE if rows is not None else 2)
            self.wake.clear()
    def read(self,goal,where=zone):
        hwnd,*size=goal
        image=snapshot(hwnd,size,where(*size))
        if not image:return None
        self.path.write_bytes(image)
        return self.ask()
    def ask(self):
        if not self.proc or self.proc.poll() is not None:
            self.proc=subprocess.Popen(['powershell','-NoProfile','-NonInteractive','-Command',SCRIPT],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,encoding='utf8',creationflags=subprocess.CREATE_NO_WINDOW)
        # Sans réponse, le programme est arrêté et relancé au tour suivant.
        guard=threading.Timer(15,self.proc.kill)
        guard.start()
        try:
            self.proc.stdin.write(str(self.path)+'\n')
            self.proc.stdin.flush()
            return json.loads(self.proc.stdout.readline())
        finally:guard.cancel()
    def close(self):
        proc,self.proc=self.proc,None
        if proc:
            proc.kill();proc.wait(5)
            for pipe in (proc.stdin,proc.stdout):
                try:pipe.close()
                except OSError:pass
        self.path.unlink(missing_ok=True)

PLAIN=('#4a6478','#0d1824','#eaf4fb')
def paint(sheet,found,count,reasons=True,pool=()):
    """Dans la liste : note brute à la place du « 1x », contour, signe et raison des cartes à retirer. Dans le pool : note brute sur le bord haut."""
    width,height=sheet.width,sheet.height
    _,top,_,_=zone(width,height)
    left,right=width-ROW[0]*height,width-ROW[1]*height
    tall,size=HEIGHT*height,max(10,.0145*height)
    for y,card in found:
        raw,marked=card.get('raw'),card['kind']
        edge,fill,ink,sign=STYLE[marked] if marked else (*PLAIN,'')
        middle,lead=top+y,left
        if marked:sheet.box(left,middle-tall/2,right-left,tall,tall*.4,edge=edge,thick=max(2,.0026*height))
        # Le nombre d’exemplaires reste lisible quand le pool en contient plusieurs : la note passe à gauche.
        if raw and card.get('copies',1)>1:lead-=size*.4+sheet.pill(left-size*.4-(sheet.breadth(raw,size)+size*.7)/2,middle,raw,size,ink,fill,edge)
        elif raw or marked:sheet.box(left,middle-tall/2,tall*1.05,tall,tall*.4,fill=fill,edge=edge,thick=max(1,.0015*height),alpha=240)
        if raw and card.get('copies',1)==1:
            sheet.text(left+tall*(.6 if marked else .52),middle,raw,size*1.05,ink)
            if marked:
                r=tall*.27
                sheet.box(left-r*1.5,middle-r,2*r,2*r,r,fill=fill,edge=edge,thick=max(1,.0015*height),alpha=255)
                sheet.text(left-r*.5,middle,sign,size*.9,edge)
                lead-=r*1.5
        elif marked and not raw:sheet.text(left+tall*.52,middle,sign,size*1.25,edge)
        if marked and reasons:sheet.pill(lead-size*.6-(sheet.breadth(card['tag'],size)+size*.7)/2,middle,card['tag'],size,ink,fill,edge)
    for x,y,card in pool:
        text='brut '+card['raw']
        sheet.pill(x+(sheet.breadth(text,size)+size*.7)/2,y-.0265*height,text,size,PLAIN[2],PLAIN[1],PLAIN[0],245)
    if text:=verdict(count):
        good=count==40
        big=size*1.15
        sheet.pill(left-size*.6-(sheet.breadth(text,big)+big*.7)/2,.945*height,text,big,'#d6fff5' if good else '#ffe6c4','#06241f' if good else '#33210c','#70ffda' if good else '#ffb45e',250)

class Marks:
    """Relie la lecture de la liste aux conseils du serveur."""
    def __init__(self,root,path):
        self.layer=Layer(root)
        self.reader=Reader(path)
    def stop(self):
        self.reader.aim(None)
        self.layer.hide()
    def feed(self,d,hwnd,front):
        area=client(hwnd)
        cards=(d.get('bilan') or {}).get('cards') if d.get('building') and (d.get('overlay') or {}).get('on') else None
        if not cards or U.IsIconic(hwnd) or area[2]<=0:return self.stop()
        if not front:return self.layer.hide()
        self.reader.aim((hwnd,*area[2:]))
        rows=self.reader.rows
        count=total(rows) if rows else None
        # Sans le compteur sur 40, ce n’est pas la liste du draft.
        if count is None:return self.layer.hide()
        # Arrondi : un pixel d’écart entre deux lectures ne redessine rien.
        held=Counter(k['id'] for k in cards)
        cards=[k|dict(copies=held[k['id']]) for k in cards]
        found=tuple((round(y/3)*3,card) for y,card in marks(rows,cards))
        down=shelf(*area[2:])[1]
        pool=tuple((round(x/3)*3,down+round(y/3)*3,card) for x,y,card in titles(self.reader.pool,cards,area[3]))
        x,_=cursor()
        # Sur la liste, Arena agrandit la carte survolée à gauche : la raison lui laisse la place.
        over=x-area[0]>area[2]-ROW[0]*area[3]
        self.layer.put(area,(count,over,tuple((y,k['id']) for y,k in found),tuple((x,y,k['id']) for x,y,k in pool)),lambda sheet:paint(sheet,found,count,not over,pool))
