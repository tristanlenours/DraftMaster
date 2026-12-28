import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from types import SimpleNamespace
import assistants
import discussion

class Codex(unittest.TestCase):
    def test_newest_cli_of_the_app(self):
        with tempfile.TemporaryDirectory() as tmp,patch.dict(os.environ,LOCALAPPDATA=tmp),patch('assistants.HOME',Path(tmp)/'rien'),patch('assistants.Path.home',return_value=Path(tmp)),patch('assistants.shutil.which',return_value=None):
            self.assertIsNone(assistants.binary('codex'))
            for i,name in enumerate(('zz-ancien','aa-recent')):
                exe=Path(tmp)/'OpenAI/Codex/bin'/name/'codex.exe';exe.parent.mkdir(parents=True);exe.write_bytes(b'');os.utime(exe,(1000+i,1000+i))
            self.assertEqual(assistants.binary('codex'),str(exe))
    def test_no_memory_no_web_no_agents(self):
        with patch('assistants.binary',return_value='cli.exe'),patch('assistants.subprocess.run',return_value=SimpleNamespace(returncode=0,stdout='ok',stderr='')) as run:
            assistants.answer('codex',SimpleNamespace(body='Etat'),'Question',[],b'png')
        args=run.call_args[0][0]
        for flag in ('--strict-config','--ephemeral','--ignore-user-config','web_search="disabled"','memories','multi_agent'):self.assertIn(flag,args)
        self.assertEqual(args[args.index('--sandbox')+1],'read-only');self.assertEqual(args[-2:],['--','-'])

class Routing(unittest.TestCase):
    def setUp(self):
        self.ctx=discussion.Context('test','B1','Cartes visibles','Repère','Comparaison',{})

    @patch('discussion.USE_OLLAMA',False)
    @patch('urllib.request.build_opener')
    def test_no_local(self,connect):
        self.assertIn('Repère',discussion.answer(self.ctx,[],'Question'))
        connect.assert_not_called()

    @patch('assistants.binary',return_value='cli.exe')
    @patch('assistants.subprocess.run')
    def test_provider(self,run,exe):
        for key in assistants.NAMES:
            msg='Réponse'
            if key=='agy':msg=json.dumps(dict(event='result',result=dict(response=msg)))
            run.return_value=SimpleNamespace(stdout=msg,stderr='',returncode=0)
            self.assertEqual(assistants.answer(key,self.ctx,'Que prendre ?',[]),'Réponse')
            self.assertIn('Cartes visibles',run.call_args.kwargs['input'])
            self.assertNotIn('Que prendre ?',run.call_args.args[0])
        self.assertEqual(run.call_count,3)

    @patch('assistants.binary',return_value='claude.exe')
    @patch('assistants.subprocess.run')
    def test_no_fallback(self,run,exe):
        run.return_value=SimpleNamespace(stdout='',stderr='not logged in',returncode=1)
        reply=assistants.answer('claude',self.ctx,'Test',[])
        self.assertIn('claude auth login',reply)
        self.assertIsInstance(reply,assistants.Failure)
        run.assert_called_once()
