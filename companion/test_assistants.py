import json
import unittest
from unittest.mock import patch
from types import SimpleNamespace
import assistants
import discussion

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
