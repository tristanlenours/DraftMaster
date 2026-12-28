"""Site DraftMaster de ce PC : lancé sans fenêtre quand DeepSeek en a besoin, arrêté avec Lumen.

Un site déjà lancé par le joueur est utilisé tel quel et n’est jamais arrêté."""
import http.client,json,os,shutil,socket,subprocess,threading,time,urllib.parse
from pathlib import Path

ROOT=Path(__file__).resolve().parent.parent
SCRIPT=ROOT/'scripts/serve-web.mjs'
LOCAL=('localhost','127.0.0.1')
WAIT=25
OFF='Le site DraftMaster n’est pas lancé sur ce PC. Il démarre quand tu poses une question à DeepSeek.'
FAILED='Le site DraftMaster n’a pas pu démarrer sur ce PC. Essaie npm run web dans le dossier DraftMaster pour voir l’erreur.'
OTHER='Un autre programme occupe l’adresse du site DraftMaster sur ce PC. Ferme-le, puis réessaie.'
guard=threading.Lock()
process=None

def local(url):
    p=urllib.parse.urlsplit(url)
    return p.scheme=='http' and p.hostname in LOCAL
def state(url):
    """« on » : DraftMaster répond. « off » : rien n’écoute. « other » : autre chose répond."""
    p=urllib.parse.urlsplit(url)
    # Windows met deux secondes à refuser une connexion locale ; un site qui écoute l’accepte aussitôt.
    try:socket.create_connection((p.hostname,p.port or 80),.3).close()
    except OSError:return 'off'
    link=http.client.HTTPConnection(p.hostname,p.port or 80,timeout=3)
    try:
        link.request('GET','/health')
        reply=json.loads(link.getresponse().read(4096))
        return 'on' if isinstance(reply,dict) and 'supabaseConfigured' in reply else 'other'
    except (OSError,ValueError,http.client.HTTPException):return 'other'
    finally:link.close()
def node():
    path=Path(os.environ.get('ProgramFiles','C:/Program Files'))/'nodejs/node.exe'
    return shutil.which('node') or (str(path) if path.is_file() else None)
def ensure(url):
    """Rend '' quand le site répond, sinon la phrase à montrer. Peut attendre : jamais depuis la boucle de suivi."""
    global process
    if not local(url):return ''
    with guard:
        now=state(url)
        if now=='on':return ''
        if now=='other':return OTHER
        exe=node()
        if not exe or not SCRIPT.is_file():return FAILED
        try:
            process=subprocess.Popen([exe,'--no-warnings','--experimental-strip-types',str(SCRIPT)],cwd=ROOT,
                env=os.environ|{'PORT':str(urllib.parse.urlsplit(url).port or 80)},stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW)
        except OSError:return FAILED
        end=time.monotonic()+WAIT
        while time.monotonic()<end and process.poll() is None:
            if state(url)=='on':return ''
            time.sleep(.25)
        halt()
        return FAILED
def halt():
    global process
    if process and process.poll() is None:
        process.terminate()
        try:process.wait(5)
        except subprocess.TimeoutExpired:process.kill()
    process=None
def stop():
    """À la fermeture de Lumen. Attend un démarrage en cours, pour ne pas laisser un site orphelin."""
    with guard:halt()
