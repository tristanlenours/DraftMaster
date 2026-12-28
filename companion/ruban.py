from bureau import *
import tkinter as tk
import urllib.request,json
from incrustation import Overlay,TOP
from coupes import Marks
root=tk.Tk()
root.withdraw()
root.overrideredirect(True)
root.configure(bg='#101f30')
# À gauche le constat, à droite l’explication sur deux lignes. Le détail des cartes est déjà posé sur elles.
side=tk.Frame(root,bg='#101f30')
side.pack(side='left',fill='y',padx=(20,18))
title=tk.Label(side,bg='#101f30',fg='#85ebd7',font=('Segoe UI',14,'bold'),anchor='w')
title.pack(fill='x',pady=(8,0))
place=tk.Label(side,bg='#101f30',fg='#8fa9bd',font=('Segoe UI',10),anchor='w')
place.pack(fill='x')
note=tk.Label(root,bg='#101f30',fg='#f9dfab',font=('Segoe UI',13),anchor='w',justify='left')
note.pack(side='left',fill='both',expand=True,padx=(0,20))
root.geometry('1x1+0+0')
root.update_idletasks()
h=U.GetParent(root.winfo_id())
U.SetWindowLongW(h,-20,U.GetWindowLongW(h,-20)|0x08000000|0x80|0x80000|0x20)
U.SetLayeredWindowAttributes(h,0,255,2)
root.deiconify()
desk=Desktop()
path=Path(__file__).with_name('conseil-direct.txt')
def call(op,**d):
 req=urllib.request.Request(URL+'/api',data=json.dumps(dict(d,op=op)).encode(),headers={'Origin':URL,'X-Lumen':'local'})
 return json.load(urllib.request.urlopen(req,timeout=1))
def message(d):
 """Lecture d’ensemble, ou conseil écrit à la main dans conseil-direct.txt pour ce choix."""
 if path.exists():
  key,_,msg=path.read_text(encoding='utf-8-sig').strip().partition('|')
  if key==d['title'] and d.get('items'):return 'Conseil direct',msg
 r=d.get('reading')
 return (r['title'],r['text']) if r else None
overlay=Overlay(root,lambda **d:call('overlay',**d))
cuts=Marks(root,HOME/'liste.bmp')
def update():
 try:
  desk.locate()
  if not desk.game or not desk.panel:
   cuts.stop()
   cuts.reader.close()
   return root.destroy()
  x,y,a,b=rect(desk.game)
  d=call('live')
  overlay.feed(d,desk.game,U.GetForegroundWindow() in (desk.game,desk.panel))
  cuts.feed(d,desk.game,U.GetForegroundWindow() in (desk.game,desk.panel))
  said=message(d) if d['mode']=='draft' else None
  if path.exists() and path.read_text(encoding='utf-8-sig').partition('|')[0].strip()=='STOP':return root.destroy()
  if not said or U.IsIconic(desk.game) or y+b+74>rect(None)[3] or U.GetForegroundWindow() not in (desk.game,desk.panel):
   U.ShowWindow(h,0)
  else:
   title.config(text='✧  '+said[0])
   place.config(text=d['title'])
   side.update_idletasks()
   note.config(text=said[1],wraplength=max(200,a-side.winfo_reqwidth()-70))
   root.geometry(f"{a}x72+{x}+{y+b+2}");root.update_idletasks()
   U.SetWindowPos(h,TOP,x,y+b+2,a,72,0x50)
 except Exception as error:
  (HOME/"ruban.log").write_text(str(error), encoding="utf8")
  U.ShowWindow(h,0)
  overlay.stop()
  cuts.stop()
 root.after(150,update)
def follow():
 overlay.tick()
 root.after(80,follow)
update()
follow()
root.mainloop()
