"""Notes de Lumen posées sur les cartes du draft. Fenêtre transparente aux clics, sans lecture de la mémoire d’Arena."""
import ctypes as c
from ctypes import wintypes as w
import re,time,tkinter as tk
from dataclasses import dataclass
import medaillon

U=c.windll.user32
# Un -1 simple est tronqué à 32 bits et l’appel échoue sans prévenir.
TOP=c.c_void_p(-1)
VIEWS=dict(liste=(5,3),colonnes=(8,2))
# Écart de note en dessous duquel deux cartes se valent.
NEAR=.3
# Hauteur de la raison sur la carte : bas de l’illustration, au-dessus de la ligne de type et du texte.
REASON=.5
FORMATS={'16:9':16/9,'16:10':1.6,'4:3':4/3}

def arrange(pack):
    """Ordre d’Arena dans un booster : rareté, terrains en dernier, couleur, titre. Colonnes de tri de sa base locale."""
    from extract import db
    def key(n):
        row=db.execute('select Order_MythicToCommon,Order_LandLast,Order_ColorOrder,Order_Title from Cards where GrpId=?',(n,)).fetchone()
        return row or (99,9,99,'')
    return sorted(pack,key=key)

def shape(width,height):
    return min(FORMATS,key=lambda k:abs(FORMATS[k]-width/height))

def slot(view,width,height):return view+' '+shape(width,height)

def target(view,count):
    """Carte la plus éloignée de la première en ligne et en colonne, pour un calage précis."""
    cols,rows=VIEWS[view]
    far=[i for i in range(min(count,cols*rows)) if i%cols and i//cols]
    return max(far,key=lambda i:(i%cols+i//cols,i)) if far else None

def solve(first,second,index,view,width,height):
    """Grille en fractions de la fenêtre, d’après le coin haut gauche de deux cartes."""
    cols,_=VIEWS[view]
    dx=(second[0]-first[0])/(index%cols)/width
    dy=(second[1]-first[1])/(index//cols)/height
    if not (.04<dx<.25 and .08<dy<.5):return None
    return [round(v,5) for v in (first[0]/width,first[1]/height,dx,dy)]

def corner(grid,view,i,width,height):
    cols,rows=VIEWS[view]
    if i>=cols*rows:return None
    x,y,dx,dy=grid
    return (x+i%cols*dx)*width,(y+i//cols*dy)*height

def hovered(grid,view,count,point,width,height):
    for i in range(count):
        at=corner(grid,view,i,width,height)
        if at and at[0]<=point[0]<=at[0]+grid[2]*width*.93 and at[1]<=point[1]<=at[1]+grid[3]*height*.96:return i

@dataclass(frozen=True)
class Badge:
    """Ce qui s’affiche sur une carte. fit : note pour ton deck. raw : note brute, sans ton deck."""
    rank:int
    fit:str
    raw:str
    back:str=''
    score:float=0
    best:bool=False
    strongest:bool=False
    close:bool=False
    reason:str=''

def signed(v):return ('+' if v>0 else '−')+f'{abs(v):.1f}'.replace('.',',')

def because(item,best=False):
    """La raison qui pèse le plus sur l’écart avec la note brute."""
    parts=[p for p in item.get('parts') or () if abs(p[1])>=.1]
    if parts:
        text,v=parts[0]
        return f'{text} {signed(v)}'
    return re.sub(r' · .*','',item.get('why') or '') if best else ''

def badges(order,items):
    """Une étiquette par carte affichée. Les exemplaires multiples partagent la même note."""
    number=lambda v:'—' if v is None else f'{v:.1f}'.replace('.',',')
    rated=[i for i in items if i.get('fit') is not None and i.get('power') is not None]
    strongest=max(rated,key=lambda i:i['power'])['id'] if len(rated)>1 else None
    ranks={}
    for i,item in enumerate(items):ranks.setdefault(item['id'],(i+1,item))
    out=[]
    for n in order:
        if n not in ranks:out.append(None);continue
        rank,item=ranks[n]
        fit=item.get('fit')
        back=item.get('back')
        close=rank==2 and fit is not None and items[0].get('fit') is not None and items[0]['fit']-fit<=NEAR
        top=n==strongest and rank>1 and item['power']>=items[0]['power']+NEAR
        out.append(Badge(rank,number(fit),('≈' if item.get('guess') and item.get('power') is not None else '')+number(item.get('power')),
            '' if back is None else f'{back:.0%}'.replace('%',' %'),fit or 0,rank==1 and fit is not None and len(items)>1,top,close,
            because(item,rank==1) if rank<=3 or top else ''))
    return out

GOLD,MINT,VIOLET='#ffcf68','#70ffda','#c3a6ff'
def paint(sheet,grid,view,labels):
    """Dessine toutes les étiquettes. Écusson : note pour ton deck. Pastille : note brute."""
    width,height=sheet.width,sheet.height
    wide,tall=grid[2]*width*.93,grid[3]*height*.96
    unit=min(wide/178,tall/250)
    size=max(10,12.5*unit)
    spots=[(label,at) for i,label in enumerate(labels) if label and (at:=corner(grid,view,i,width,height))]
    for label,(x,y) in spots:
        if label.best:
            for grow,alpha in ((7,38),(4.5,70),(2,120)):sheet.box(x-grow*unit,y-grow*unit,wide+2*grow*unit,tall+2*grow*unit,12*unit,edge=MINT,thick=3*unit,alpha=alpha)
            sheet.box(x,y,wide,tall,10*unit,edge=MINT,thick=3.2*unit)
        elif label.strongest:sheet.box(x,y,wide,tall,10*unit,edge=VIOLET,thick=2.4*unit)
        elif label.close:sheet.box(x,y,wide,tall,10*unit,edge=GOLD,thick=2*unit,alpha=210)
    for label,(x,y) in spots:
        middle,foot=x+wide/2,y+tall-4*unit
        if label.best:sheet.pill(middle,y+2*unit,'★ MEILLEUR CHOIX',size*1.02,'#06241f',MINT,'#d6fff5',255)
        elif label.strongest:sheet.pill(middle,y+2*unit,'PLUS FORTE SEULE',size,'#1b0f33',VIOLET,'#ece2ff',255)
        elif label.close:sheet.pill(middle,y+2*unit,'PRESQUE À ÉGALITÉ',size,'#2f2204',GOLD,'#fff0cc',255)
        if label.reason:
            text,small=label.reason,size*.94
            while sheet.breadth(text,small)>wide-small*1.2 and small>size*.74:small*=.95
            while sheet.breadth(text,small)>wide-small*1.2 and len(text)>12:text=re.sub(r'\s*\S+(\s\S+)$',r'…\1',text) if re.search(r'\s[+−]\S+$',text) and text.count(' ')>2 else text[:-2].rstrip()+'…'
            sheet.pill(middle,y+tall*REASON,text,small,'#ffb9a8' if '−' in text else '#bff5e6',edge='#4a6478')
        medaillon.shield(sheet,middle,foot-(22 if label.best else 19)*unit,(48 if label.best else 42)*unit,label.score,label.fit)
        gap=(48 if label.best else 42)*unit*.5+4*unit
        text='brut '+label.raw
        sheet.pill(middle-gap-(sheet.breadth(text,size*.9)+size*.63)/2,foot-3*unit,text,size*.9)
        tail='↻ '+label.back.replace(' ','') if label.back else ''
        if tail:sheet.pill(middle+gap+(sheet.breadth(tail,size*.9)+size*.63)/2,foot-3*unit,tail,size*.9,'#a9c5d9')

def client(hwnd):
    r,p=w.RECT(),w.POINT(0,0)
    U.GetClientRect(hwnd,c.byref(r))
    U.ClientToScreen(hwnd,c.byref(p))
    return p.x,p.y,r.right,r.bottom

def handle(win):
    win.update_idletasks()
    return U.GetParent(win.winfo_id())

def cursor():
    p=w.POINT()
    U.GetCursorPos(c.byref(p))
    return p.x,p.y

class Layer:
    """Fenêtre transparente posée sur Arena, redessinée seulement quand son contenu change."""
    def __init__(self,root):
        t=self.win=tk.Toplevel(root)
        t.withdraw()
        t.overrideredirect(True)
        t.attributes('-topmost',True)
        t.geometry('1x1+0+0')
        t.deiconify()
        self.h=handle(t)
        # Superposée, transparente aux clics, sans focus ni bouton dans la barre des tâches.
        U.SetWindowLongW(self.h,-20,U.GetWindowLongW(self.h,-20)|0x08000000|0x80|0x80000|0x20)
        U.ShowWindow(self.h,0)
        self.sig=None
        self.shown=False
    def hide(self):
        if self.shown:U.ShowWindow(self.h,0)
        self.shown=False
    def put(self,area,content,draw):
        x,y,width,height=area
        sig=(area,content)
        if sig!=self.sig:
            with medaillon.Sheet(width,height) as sheet:
                draw(sheet)
                sheet.present(self.h,x,y)
            self.sig=sig
        if not self.shown:U.SetWindowPos(self.h,TOP,x,y,width,height,0x50)
        self.shown=True

class Notes(Layer):
    """Étiquettes au bord des cartes. Elles s’effacent quand la souris s’arrête sur une carte."""
    rest=0
    def draw(self,area,grid,view,labels):
        self.put(area,(tuple(grid),view,tuple(labels)),lambda sheet:paint(sheet,grid,view,labels))
    def reading(self,area,grid,view,count):
        """Vrai quand la souris repose sur une carte : Arena y affiche son agrandissement."""
        x,y=cursor()
        over=hovered(grid,view,count,(x-area[0],y-area[1]),*area[2:])
        if over is None:self.rest=0
        elif not self.rest:self.rest=time.monotonic()
        return bool(self.rest and time.monotonic()-self.rest>.3)

class Aim:
    """Calage en deux clics, reçus par Lumen et non par Arena. Clic droit pour annuler."""
    def __init__(self,root,area,view,order,name,done):
        self.area,self.view,self.order,self.name,self.done=area,view,order,name,done
        self.index=target(view,len(order))
        self.first=None
        self.until=time.monotonic()+45
        x,y,width,height=area
        self.net=tk.Toplevel(root,bg='#101f30',cursor='crosshair')
        self.net.overrideredirect(True)
        self.net.attributes('-alpha',.01,'-topmost',True)
        self.net.geometry(f'{width}x{height}+{x}+{y}')
        self.net.bind('<Button-1>',lambda e:self.click(e.x,e.y))
        self.net.bind('<Button-3>',lambda e:self.close())
        self.tip=tk.Toplevel(root,bg='#101f30')
        self.tip.overrideredirect(True)
        self.tip.attributes('-topmost',True)
        self.label=tk.Label(self.tip,bg='#101f30',fg='#85ebd7',font=('Segoe UI',14,'bold'),padx=18,pady=10,justify='left')
        self.label.pack()
        for t in (self.net,self.tip):
            h=handle(t)
            U.SetWindowLongW(h,-20,U.GetWindowLongW(h,-20)|0x08000000|0x80)
        self.ask()
    def ask(self,extra=''):
        n=self.order[0 if self.first is None else self.index]
        self.label.config(text=f"{extra}{1 if self.first is None else 2}/2 · Clique sur le coin haut gauche de « {self.name(n)} »\nClic droit pour annuler. Ces clics n’atteignent pas Arena.")
        self.tip.update_idletasks()
        x,y,width,height=self.area
        self.tip.geometry(f'+{x+(width-self.tip.winfo_reqwidth())//2}+{y+height-self.tip.winfo_reqheight()-12}')
        self.tip.lift()
    def click(self,x,y):
        if self.first is None:
            self.first=(x,y)
            return self.ask()
        grid=solve(self.first,(x,y),self.index,self.view,*self.area[2:])
        if grid:return self.close(grid)
        self.first=None
        self.ask('Ces deux points ne correspondent pas à la vue choisie. On reprend.\n')
    def close(self,grid=None):
        if not self.net:return
        self.net.destroy()
        self.tip.destroy()
        self.net=None
        self.done(grid)

class Overlay:
    """Relie l’état du serveur local à la fenêtre d’Arena. « post » renvoie les réglages au serveur."""
    def __init__(self,root,post):
        self.root,self.post=root,post
        self.notes=Notes(root)
        self.aim=None
        self.state=None
    def stop(self):
        self.state=None
        self.notes.hide()
    def feed(self,d,hwnd,front):
        o=d.get('overlay') or {}
        order=d.get('order') or []
        area=client(hwnd)
        ready=d.get('mode')=='draft' and d.get('visible') and front and order and area[2]>0 and not U.IsIconic(hwnd)
        if self.aim and self.aim.net:
            if not ready or self.aim.order!=order or self.aim.area!=area or time.monotonic()>self.aim.until:self.aim.close()
            return self.stop()
        view=o.get('view','liste')
        if ready and o.get('ask'):
            self.stop()
            if target(view,len(order)) is None:return self.post(ask=False)
            names={i['id']:i['name'] for i in d['items']}
            key=slot(view,*area[2:])
            self.aim=Aim(self.root,area,view,order,lambda n:names.get(n,'?'),lambda grid:self.post(ask=False,**(dict(key=key,grid=grid,on=True) if grid else {})))
            return
        grid=(o.get('grids') or {}).get(slot(view,*area[2:])) if ready and o.get('on') else None
        if not grid:return self.stop()
        self.state=(area,grid,view,badges(order,d['items']))
        self.tick()
    def tick(self):
        """Suit la souris entre deux lectures du serveur."""
        if not self.state:return
        area,grid,view,labels=self.state
        if self.notes.reading(area,grid,view,len(labels)):self.notes.hide()
        else:self.notes.draw(area,grid,view,labels)
