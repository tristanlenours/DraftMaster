"""Disposition des fenêtres Lumen et MTGA sous Windows."""
import ctypes as c
from ctypes import wintypes as w
import os,subprocess,time,sys,logging
from pathlib import Path
from studio import run,URL
U=c.windll.user32
U.SetProcessDPIAware()
HOME=Path(os.environ['LOCALAPPDATA'])/'Lumen-MTGA'
HOME.mkdir(exist_ok=True)
WIDEST=1600
EDGE=Path(os.environ['ProgramFiles(x86)'])/'Microsoft/Edge/Application/msedge.exe'
ARENA=Path(os.environ['ProgramFiles'])/'Wizards of the Coast/MTGA/MTGA.exe'
OLD={'Lumen · MTGA','Lumen · Azorius en direct','Lumen · Discussion','Lumen · Entraînement','Lumen · Ladder Azorius','Lumen · Mon parcours','Lumen · Tour par tour'}
def windows():
    result={}
    @c.WINFUNCTYPE(w.BOOL,w.HWND,w.LPARAM)
    def visit(h,_):
        text=c.create_unicode_buffer(512)
        U.GetWindowTextW(h,text,512)
        if text.value and U.IsWindowVisible(h):result[h]=text.value
        return True
    U.EnumWindows(visit,0)
    return result
def rect(hwnd):
    r=w.RECT()
    if hwnd:U.GetWindowRect(hwnd,c.byref(r))
    else:U.SystemParametersInfoW(48,0,c.byref(r),0)
    return (r.left,r.top,r.right-r.left,r.bottom-r.top)
def show(hwnd,area=None):
    if not hwnd:return
    if U.IsIconic(hwnd) or (area and U.IsZoomed(hwnd)):U.ShowWindowAsync(hwnd,9)
    if area:U.SetWindowPos(hwnd,0,*area,0x0040)
    else:U.BringWindowToTop(hwnd)
    U.SetForegroundWindow(hwnd)
def behind(hwnd,front):
    if hwnd and front and not U.IsIconic(hwnd):
        U.SetWindowPos(hwnd,front,0,0,0,0,0x0013)
def geometry(work):
    x,y,width,height=work
    side=min(530,max(360,round(width*.19)))
    gw=min(width-side-8,round((height-40)*16/9)+16)
    gh=round((gw-16)*9/16)+39
    return (x,y+(height-gh)//2,gw,gh),(x+gw+8,y,width-gw-8,height)
def app_window(path):
    subprocess.Popen([str(EDGE),'--user-data-dir='+str(HOME/'Navigateur'),'--no-first-run','--no-default-browser-check','--disable-sync','--disable-background-mode','--app='+URL+path])
class Desktop:
    def __init__(self):
        self.hidden=[]
        self.site=self.panel=self.game=None
        self.last=0
        self.mode='play'
        self.action=None
        self.ready=False
        self.foreground=None
        self.ribbon=None
    def locate(self):
        wins=windows()
        self.game=next((h for h,t in wins.items() if t=='MTGA'),None)
        self.site=next((h for h,t in wins.items() if t=='Lumen — Analyse'),None)
        self.panel=next((h for h,t in wins.items() if t=='Lumen — Compagnon'),None)
    def capture_arena(self):
        import struct
        import zlib

        self.locate()
        hwnd=self.game
        if not hwnd or U.IsIconic(hwnd):return None
        _,_,width,height=rect(hwnd)
        if not 0<width<=7680 or not 0<height<=4320:return None
        gdi=c.windll.gdi32
        dc=U.GetWindowDC(hwnd)
        memory=gdi.CreateCompatibleDC(dc)
        bitmap=gdi.CreateCompatibleBitmap(dc,width,height)
        previous=gdi.SelectObject(memory,bitmap)
        try:
            if not U.PrintWindow(hwnd,memory,2):return None
            if width>WIDEST:
                # Assez net pour lire les cartes, assez léger pour l’envoi.
                small=(WIDEST,round(height*WIDEST/width))
                bitmap2=gdi.CreateCompatibleBitmap(dc,*small)
                memory2=gdi.CreateCompatibleDC(dc)
                previous2=gdi.SelectObject(memory2,bitmap2)
                gdi.SetStretchBltMode(memory2,4)
                gdi.StretchBlt(memory2,0,0,*small,memory,0,0,width,height,0xCC0020)
                gdi.SelectObject(memory,previous)
                gdi.DeleteObject(bitmap)
                gdi.DeleteDC(memory)
                memory,bitmap,previous=memory2,bitmap2,previous2
                width,height=small
            pixels=c.create_string_buffer(width*height*4)
            if gdi.GetBitmapBits(bitmap,len(pixels),pixels)!=len(pixels):return None
            raw=pixels.raw
            rgb=bytearray(width*height*3)
            rgb[0::3]=raw[2::4]
            rgb[1::3]=raw[1::4]
            rgb[2::3]=raw[0::4]
            if not any(rgb):return None
            stride=width*3
            scanlines=b''.join(b'\0'+rgb[i:i+stride] for i in range(0,len(rgb),stride))

            def chunk(kind,data):
                return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data))

            header=struct.pack('>IIBBBBB',width,height,8,2,0,0,0)
            return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(scanlines))+chunk(b'IEND',b'')
        finally:
            gdi.SelectObject(memory,previous)
            gdi.DeleteObject(bitmap)
            gdi.DeleteDC(memory)
            U.ReleaseDC(hwnd,dc)

    def launch_game(self):
        if not self.game:
            game,_=geometry(rect(None))
            subprocess.Popen([str(ARENA),'-screen-fullscreen','0','-screen-width',str(game[2]-16),'-screen-height',str(game[3]-39)],cwd=ARENA.parent)
    def begin(self):
        self.locate()
        if not self.site:app_window('/')
        self.start=time.monotonic()
        self.due=self.start+1.6
        self.launch_game()
    def request(self,action):
        if action in ('play','analysis','exit','legacy'):self.action=action
    def restore(self):
        for h in self.hidden:
            if U.IsWindow(h):U.ShowWindowAsync(h,4)
        self.hidden=[]
    def layout(self):
        game,side=geometry(rect(None))
        if self.site:show(self.site,rect(None))
        if self.game:
            if not U.GetWindowLongW(self.game,-16)&0xc00000:
                show(self.game)
                if U.GetForegroundWindow()==self.game:
                    for key,flags in [(18,0),(13,0),(13,2),(18,2)]:U.keybd_event(key,0,flags,0)
                    time.sleep(.45)
            show(self.game,game)
        show(self.panel,side)
        behind(self.game,self.panel)
        behind(self.site,self.game)
        if self.game:U.SetForegroundWindow(self.game)
        self.ready=bool(self.game and self.panel and self.site)
        if self.ready and (not self.ribbon or self.ribbon.poll() is not None):
            self.ribbon=subprocess.Popen([sys.executable,str(Path(__file__).with_name('ruban.py'))],
                                         creationflags=subprocess.CREATE_NO_WINDOW)
    def tick(self):
        now=time.monotonic()
        if not self.action and now-self.last<.5:return True
        self.last=now
        self.locate()
        focus=U.GetForegroundWindow()
        if self.ready and not self.action and focus!=self.foreground and self.game and self.panel:
            if focus==self.game:behind(self.panel,self.game)
            elif focus==self.panel:behind(self.game,self.panel)
        self.foreground=focus
        if self.action=='exit':
            for h in (self.panel,self.site):
                if h:U.PostMessageW(h,16,0,0)
            return False
        if self.action=='legacy':
            self.restore()
            self.action=None
        if self.due and now>self.due:
            if not self.panel:app_window('/direct')
            self.due=0
        if not self.site and not self.panel and (self.ready or now-self.start>30):return False
        if self.action:
            self.mode=self.action
            self.action=None
            if self.mode=='analysis':
                if self.site:show(self.site,rect(None))
                else:app_window('/')
            else:
                if not self.panel:app_window('/direct')
                if not self.site:app_window('/')
                self.launch_game()
                self.ready=False
        if not self.ready and self.panel and self.site and self.mode=='play':
            if not self.hidden:
                for h,title in windows().items():
                    if title in OLD and not U.IsIconic(h):
                        self.hidden.append(h)
                        U.ShowWindowAsync(h,0)
            if self.game:self.layout()
            elif now-self.start>30:
                show(self.panel,geometry(rect(None))[1])
                self.ready=True
        return True

def start():
    c.windll.kernel32.CreateMutexW.restype=c.c_void_p
    mutex=c.windll.kernel32.CreateMutexW(None,False,'Local\\LumenStudio')
    if c.windll.kernel32.GetLastError()==183:
        import urllib.request
        req=urllib.request.Request(URL+'/api',data=b'{"op":"window","action":"play"}',headers={'Origin':URL,'X-Lumen':'local'})
        urllib.request.urlopen(req,timeout=4).close()
        return
    desk=Desktop()
    try:run(desk)
    finally:desk.restore()

if __name__=='__main__':
    with (HOME/'studio.log').open('a',encoding='utf8') as log:
        sys.stderr=log
        try:start()
        except Exception:
            logging.exception('Lumen')
            U.MessageBoxW(None,'Lancement interrompu. Consulte le journal studio.log dans le dossier Lumen-MTGA.','Lumen',16)
