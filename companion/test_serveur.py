"""Lancement du site local pour DeepSeek, avec un faux site : le vrai n’est jamais démarré ni arrêté."""
import socket,tempfile,threading,unittest
from http.server import BaseHTTPRequestHandler,HTTPServer
from pathlib import Path
from unittest import mock
import nuage,serveur

FAKE='''import {createServer} from "node:http";
createServer((q,r)=>r.end(JSON.stringify({status:"ok",supabaseConfigured:true}))).listen(Number(process.env.PORT));'''

def free():
    with socket.socket() as s:
        s.bind(('127.0.0.1',0))
        return s.getsockname()[1]

class Site(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory();self.addCleanup(folder.cleanup)
        self.script=Path(folder.name)/'site.mjs';self.script.write_text(FAKE,encoding='utf8')
        self.url=f'http://localhost:{free()}'
        for name,value in (('SCRIPT',self.script),('process',None)):
            p=mock.patch.object(serveur,name,value);p.start();self.addCleanup(p.stop)
        self.addCleanup(serveur.stop)
    def test_starts_once_then_stops(self):
        with mock.patch.object(serveur.subprocess,'Popen',wraps=serveur.subprocess.Popen) as run:
            asks=[threading.Thread(target=serveur.ensure,args=(self.url,)) for _ in range(3)]
            for t in asks:t.start()
            for t in asks:t.join()
            self.assertEqual(serveur.ensure(self.url),'');self.assertEqual(run.call_count,1)
            self.assertEqual(run.call_args[1]['creationflags'],serveur.subprocess.CREATE_NO_WINDOW)
        serveur.stop();self.assertEqual(serveur.state(self.url),'off')
    def test_leaves_the_players_own_site_alone(self):
        own=serveur.subprocess.Popen([serveur.node(),str(self.script)],env=serveur.os.environ|{'PORT':self.url.rsplit(':',1)[1]},creationflags=serveur.subprocess.CREATE_NO_WINDOW)
        self.addCleanup(own.wait);self.addCleanup(own.kill)
        for _ in range(60):
            if serveur.state(self.url)=='on':break
            serveur.time.sleep(.1)
        self.assertEqual(serveur.ensure(self.url),'');serveur.stop();self.assertIsNone(own.poll())
    def test_crash_and_missing_node(self):
        self.script.write_text('process.exit(1)',encoding='utf8');self.assertEqual(serveur.ensure(self.url),serveur.FAILED);self.assertIsNone(serveur.process)
        with mock.patch.object(serveur,'node',return_value=None):self.assertEqual(serveur.ensure(self.url),serveur.FAILED)
    def test_other_program_on_the_port(self):
        class Page(BaseHTTPRequestHandler):
            def do_GET(self):self.send_response(200);self.end_headers();self.wfile.write(b'<html>')
            def log_message(self,*a):pass
        other=HTTPServer(('127.0.0.1',0),Page);threading.Thread(target=other.serve_forever,daemon=True).start()
        self.addCleanup(other.server_close);self.addCleanup(other.shutdown)
        with mock.patch.object(serveur.subprocess,'Popen') as run:
            self.assertEqual(serveur.ensure(f'http://127.0.0.1:{other.server_port}'),serveur.OTHER);run.assert_not_called()
    def test_remote_site_is_never_started(self):
        with mock.patch.object(serveur,'state') as look:self.assertEqual(serveur.ensure('https://exemple.test'),'');look.assert_not_called()
    def test_question_is_not_sent_without_the_site(self):
        cloud=nuage.Cloud(None);cloud.state.update(url=self.url,token='t')
        with mock.patch.object(serveur,'ensure',return_value=serveur.FAILED),mock.patch.object(nuage,'post') as post:
            self.assertEqual(cloud.ask('Etat','Question',[]),serveur.FAILED);post.assert_not_called()
    def test_nothing_starts_before_linking(self):
        with mock.patch.object(serveur,'ensure') as run:nuage.Cloud(None).warm();run.assert_not_called()

if __name__=='__main__':unittest.main()
