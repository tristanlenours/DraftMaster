from bureau import *
import tkinter as tk
import urllib.request,json
desk=Desktop();desk.locate()
original=rect(desk.panel)
x,y,width,height=original
build='--build' in sys.argv
size=288 if build else 194
area=x,y+size,width,height-size
root=tk.Tk();root.withdraw();root.overrideredirect(True)
root.geometry(f'{width}x{size}+{x}+{y}')
root.configure(bg='#112435')
def line(color,font):
 label=tk.Label(root,bg='#112435',fg=color,anchor='w',justify='left',font=('Segoe UI',font),wraplength=width-35)
 label.pack(fill='x',padx=15,pady=2)
 return label
head=line('#8debd9',11);tip=line('#ffffff',11);bilan=line('#f9d489',10)
root.update_idletasks()
h=U.GetParent(root.winfo_id())
U.SetWindowLongW(h,-20,U.GetWindowLongW(h,-20)|0x08000000|0x80)
def update():
 desk.locate()
 if not desk.panel:return root.destroy()
 d=json.load(urllib.request.urlopen(urllib.request.Request(URL+'/api',data=b'{"op":"live"}',headers={'Origin':URL,'X-Lumen':'local'}),timeout=2))
 if build:
  if d['mode']!='idle' or d.get('title')=='Partie en cours' or time.monotonic()-began>1200:return root.destroy()
 elif d['mode']!='draft':return root.destroy()
 if U.GetForegroundWindow() not in (desk.game,desk.panel) or U.IsIconic(desk.panel):U.ShowWindow(h,0)
 else:
  if rect(desk.panel)==original:U.SetWindowPos(desk.panel,0,*area,0x14)
  k,_,msg=Path('conseil-direct.txt').read_text(encoding='utf-8-sig').strip().partition('|')
  head.config(text='✦   Codex    /    '+d['title'])
  tip.config(text=msg if k==d['title'] else ('Je regarde le booster…' if d['items'] else 'Choix enregistré. En attente du booster suivant.'))
  bilan.config(text=Path('bilan-direct.txt').read_text(encoding='utf-8-sig').strip())
  if build:
   head.config(text='✦   Codex    /    Simic · 24 sorts + 16 terrains')
   tip.config(text=Path('coupes-direct.txt').read_text(encoding='utf-8-sig').strip())
   bilan.config(text='7 Island · 5 Forest · Breeding Pool · Tropical Island · Ketria Triome · Restless Vinestalk. Retire les autres terrains.')
  U.SetWindowPos(h,c.c_void_p(-1),x,y,width,size,0x50)
 root.after(420,update)
began=time.monotonic()
try:
 root.after(10,update);root.mainloop()
finally:
 if desk.panel and rect(desk.panel)==area:U.SetWindowPos(desk.panel,0,*original,0x14)
