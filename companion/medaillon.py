"""Dessin lissé des incrustations avec GDI+, présent dans Windows. Aucune dépendance à installer."""
import ctypes as c
from ctypes import wintypes as w
import struct,zlib

G=c.WinDLL('gdiplus')
# Instances séparées : les types déclarés ici ne changent rien pour les autres modules.
U=c.WinDLL('user32')
D=c.WinDLL('gdi32')
U.GetDC.restype=c.c_void_p
D.CreateCompatibleDC.restype=D.CreateDIBSection.restype=D.SelectObject.restype=c.c_void_p
D.CreateCompatibleDC.argtypes=[c.c_void_p]
D.SelectObject.argtypes=[c.c_void_p,c.c_void_p]
D.DeleteObject.argtypes=D.DeleteDC.argtypes=[c.c_void_p]
D.CreateDIBSection.argtypes=[c.c_void_p,c.c_void_p,w.UINT,c.POINTER(c.c_void_p),c.c_void_p,w.DWORD]
P,F,I=c.c_void_p,c.c_float,c.c_int
class RectF(c.Structure):_fields_=[('x',F),('y',F),('w',F),('h',F)]
class PointF(c.Structure):_fields_=[('x',F),('y',F)]
class Header(c.Structure):_fields_=[('size',w.DWORD),('width',w.LONG),('height',w.LONG),('planes',w.WORD),('bits',w.WORD),('compression',w.DWORD),('image',w.DWORD),('px',w.LONG),('py',w.LONG),('used',w.DWORD),('important',w.DWORD)]
class Blend(c.Structure):_fields_=[('op',c.c_ubyte),('flags',c.c_ubyte),('alpha',c.c_ubyte),('format',c.c_ubyte)]
class Startup(c.Structure):_fields_=[('version',w.UINT),('callback',P),('thread',w.BOOL),('codecs',w.BOOL)]

def bind(name,*args):
    f=getattr(G,name)
    f.argtypes=args
    def call(*a):
        code=f(*a)
        if code:raise OSError(f'{name} : erreur GDI+ {code}')
    return call
OUT=c.POINTER(P)
fromscan=bind('GdipCreateBitmapFromScan0',I,I,I,I,P,OUT)
context=bind('GdipGetImageGraphicsContext',P,OUT)
smoothing=bind('GdipSetSmoothingMode',P,I)
hinting=bind('GdipSetTextRenderingHint',P,I)
brush=bind('GdipCreateSolidFill',w.DWORD,OUT)
gradient=bind('GdipCreateLineBrush',c.POINTER(PointF),c.POINTER(PointF),w.DWORD,w.DWORD,I,OUT)
pencil=bind('GdipCreatePen1',w.DWORD,F,I,OUT)
newpath=bind('GdipCreatePath',I,OUT)
bezier=bind('GdipAddPathBezier',P,*[F]*8)
arc=bind('GdipAddPathArc',P,*[F]*6)
closed=bind('GdipClosePathFigure',P)
fillpath=bind('GdipFillPath',P,P,P)
drawpath=bind('GdipDrawPath',P,P,P)
family=bind('GdipCreateFontFamilyFromName',c.c_wchar_p,P,OUT)
newfont=bind('GdipCreateFont',P,F,I,I,OUT)
format_=bind('GdipCreateStringFormat',I,w.WORD,OUT)
align=bind('GdipSetStringFormatAlign',P,I)
line=bind('GdipSetStringFormatLineAlign',P,I)
measure=bind('GdipMeasureString',P,c.c_wchar_p,I,P,c.POINTER(RectF),P,c.POINTER(RectF),P,P)
write=bind('GdipDrawString',P,c.c_wchar_p,I,P,c.POINTER(RectF),P,P)
FREE=dict(brush='GdipDeleteBrush',pen='GdipDeletePen',path='GdipDeletePath',font='GdipDeleteFont',family='GdipDeleteFontFamily',format='GdipDeleteStringFormat',graphics='GdipDeleteGraphics',image='GdipDisposeImage')
for f in FREE.values():getattr(G,f).argtypes=[P]
token=c.c_size_t()
G.GdiplusStartup(c.byref(token),c.byref(Startup(1,None,False,False)),None)

def make(call,*args):
    h=P()
    call(*args,c.byref(h))
    return h
def tint(color,alpha=255):return alpha<<24|int(color[1:],16)

class Sheet:
    """Image transparente, dessinée puis posée sur une fenêtre superposée."""
    def __init__(self,width,height):
        self.width,self.height=width,height
        self.bits=P()
        head=Header(c.sizeof(Header),width,-height,1,32)
        self.dc=D.CreateCompatibleDC(None)
        self.bitmap=D.CreateDIBSection(self.dc,c.byref(head),0,c.byref(self.bits),None,0)
        if not self.bitmap:
            D.DeleteDC(self.dc)
            raise OSError('Image indisponible')
        self.before=D.SelectObject(self.dc,self.bitmap)
        self.image=make(fromscan,width,height,width*4,0xE200B,self.bits)
        self.g=make(context,self.image)
        smoothing(self.g,4)
        hinting(self.g,4)
        self.family=make(family,'Segoe UI',None)
        self.middle=make(format_,0x1000,0)
        align(self.middle,1)
        line(self.middle,1)
        self.fonts={}
    def close(self):
        for f in self.fonts.values():G.GdipDeleteFont(f)
        G.GdipDeleteStringFormat(self.middle)
        G.GdipDeleteFontFamily(self.family)
        G.GdipDeleteGraphics(self.g)
        G.GdipDisposeImage(self.image)
        D.SelectObject(self.dc,self.before)
        D.DeleteObject(self.bitmap)
        D.DeleteDC(self.dc)
    def __enter__(self):return self
    def __exit__(self,*_):self.close()
    def font(self,size):
        size=round(size,1)
        if size not in self.fonts:self.fonts[size]=make(newfont,self.family,size,1,2)
        return self.fonts[size]
    def breadth(self,text,size):
        box=RectF()
        measure(self.g,text,-1,self.font(size),c.byref(RectF(0,0,4000,400)),self.middle,c.byref(box),None,None)
        return box.w
    def text(self,x,y,text,size,color='#ffffff'):
        """Texte centré sur le point donné."""
        b=make(brush,tint(color))
        write(self.g,text,-1,self.font(size),c.byref(RectF(x-1000,y-size,2000,size*2)),self.middle,b)
        G.GdipDeleteBrush(b)
    def shape(self,build,fill=None,edge=None,thick=1,alpha=255,fade=None):
        """fade : (y haut, y bas, couleur basse) pour un dégradé vertical."""
        path=make(newpath,0)
        build(path)
        if fill:
            b=make(gradient,PointF(0,fade[0]-1),PointF(0,fade[1]+1),tint(fill,alpha),tint(fade[2],alpha),3) if fade else make(brush,tint(fill,alpha))
            fillpath(self.g,b,path)
            G.GdipDeleteBrush(b)
        if edge:
            p=make(pencil,tint(edge,alpha),thick,2)
            drawpath(self.g,p,path)
            G.GdipDeletePen(p)
        G.GdipDeletePath(path)
    def box(self,x,y,width,height,r,**style):
        r=min(r,width/2,height/2)
        def build(p):
            for a,b,start in ((x+width-2*r,y,270),(x+width-2*r,y+height-2*r,0),(x,y+height-2*r,90),(x,y,180)):arc(p,a,b,2*r,2*r,start,90)
            closed(p)
        self.shape(build,**style)
    def pill(self,x,y,text,size,color='#dce8f0',fill='#0d1824',edge='#33495b',alpha=235):
        """Étiquette centrée sur le point donné. Rend sa largeur."""
        width=self.breadth(text,size)+size*.7
        self.box(x-width/2,y-size*.78,width,size*1.56,size*.8,fill=fill,edge=edge,thick=max(1,size*.09),alpha=alpha)
        self.text(x,y,text,size,color)
        return width
    def present(self,hwnd,x,y):
        """Pose l’image sur une fenêtre superposée, pixel par pixel."""
        G.GdipFlush(self.g,1)
        screen=U.GetDC(None)
        put=lambda:U.UpdateLayeredWindow(w.HWND(hwnd),w.HDC(screen),c.byref(w.POINT(x,y)),c.byref(w.SIZE(self.width,self.height)),w.HDC(self.dc),c.byref(w.POINT(0,0)),0,c.byref(Blend(0,0,255,1)),2)
        try:
            ok=put()
            if not ok:
                # Tk pose une transparence globale, incompatible avec le dessin pixel par pixel. Retirer puis remettre le style l’efface.
                style=U.GetWindowLongW(w.HWND(hwnd),-20)
                U.SetWindowLongW(w.HWND(hwnd),-20,style&~0x80000)
                U.SetWindowLongW(w.HWND(hwnd),-20,style|0x80000)
                ok=put()
        finally:U.ReleaseDC(None,w.HDC(screen))
        if not ok:raise OSError('Incrustation refusée par Windows')
    def pixels(self):
        G.GdipFlush(self.g,1)
        return c.string_at(self.bits,self.width*self.height*4)
    def png(self):
        """Copie de l’image, pour les essais."""
        raw=bytearray(self.pixels())
        for i in range(0,len(raw),4):
            b,g,r,a=raw[i:i+4]
            raw[i:i+4]=bytes(min(255,v*255//a) for v in (r,g,b))+bytes([a]) if a else b'\0\0\0\0'
        stride=self.width*4
        lines=b''.join(b'\0'+raw[i:i+stride] for i in range(0,len(raw),stride))
        chunk=lambda kind,data:struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data))
        return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',self.width,self.height,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(lines))+chunk(b'IEND',b'')

# Paliers de la note pour le deck : seuil, contour clair, contour sombre, fond, chiffre.
TIERS=dict(feu=(7,'#ffc24d','#e0381b','#4a120c','#fff3d6'),or_=(5.8,'#ffe08a','#b07b16','#2f2408','#ffe9ae'),argent=(4.6,'#eef4f8','#7d8d9b','#1c2732','#ffffff'),bronze=(3.3,'#e0a27c','#7c4a2f','#291a13','#f6d8c6'),faible=(-99,'#75828d','#3b4650','#161c22','#a9b5be'))
def tier(score):return next(k for k,v in TIERS.items() if score>=v[0])

def shield(sheet,x,y,size,score,label):
    """Écusson centré, avec des flammes pour le palier le plus haut."""
    name=tier(score)
    _,light,dark,back,ink=TIERS[name]
    def outline(k):
        a,h=size*.5*k,size*.58*k
        def build(p):
            bezier(p,x-a,y-h*.72,x-a*.5,y-h*.74,x-a*.2,y-h*.84,x,y-h)
            bezier(p,x,y-h,x+a*.2,y-h*.84,x+a*.5,y-h*.74,x+a,y-h*.72)
            bezier(p,x+a,y-h*.72,x+a*1.06,y+h*.2,x+a*.66,y+h*.72,x,y+h)
            bezier(p,x,y+h,x-a*.66,y+h*.72,x-a*1.06,y+h*.2,x-a,y-h*.72)
            closed(p)
        return build
    if name=='feu':
        for k,shade in ((1.32,18),(1.2,34),(1.1,60)):sheet.shape(outline(k),fill='#ff5a1f',alpha=shade)
        for dx,high,wide in ((-.34,.98,.17),(.34,.98,.17),(-.13,1.16,.17),(.15,1.3,.19)):
            fx,base,top,a=x+dx*size,y-size*.3,y-size*high,size*wide
            def flame(p):
                bezier(p,fx-a,base,fx-a*1.3,base-size*.22,fx-a*.1,top+size*.2,fx+a*.15,top)
                bezier(p,fx+a*.15,top,fx+a*.35,top+size*.24,fx+a*1.5,base-size*.2,fx+a,base)
                closed(p)
            sheet.shape(flame,fill='#ffd45e',fade=(top,base,'#e8391a'))
    sheet.shape(outline(1.12),fill='#05090e',alpha=200)
    sheet.shape(outline(1),fill=light,fade=(y-size*.58,y+size*.58,dark))
    sheet.shape(outline(.8),fill=back)
    sheet.text(x,y-size*.02,label,size*.41,ink)
