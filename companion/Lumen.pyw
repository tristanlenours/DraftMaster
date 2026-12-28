"""Point d'entrée sans console. Une seule fenêtre par session Windows."""
import ctypes
import os
import tkinter as tk

win=ctypes.windll
win.user32.SetProcessDPIAware()
win.kernel32.CreateMutexW.restype=ctypes.c_void_p
mutex=win.kernel32.CreateMutexW(None,False,'Local\LumenMTGA_Overlay')
if win.kernel32.GetLastError()==183:
    hwnd=win.user32.FindWindowW(None,'Lumen · MTGA')
    if hwnd:win.user32.SetForegroundWindow(hwnd)
    raise SystemExit
try:
    from overlay import Overlay
    root=tk.Tk()
    app=Overlay(root)
    root.mainloop()
except Exception as exc:
    win.user32.MessageBoxW(None,'Démarrage impossible. Vérifie que MTGA est installé et à jour.\n'+str(exc),'Lumen',16)
