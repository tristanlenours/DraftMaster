import unittest,tempfile,gzip,tkinter as tk
from unittest.mock import patch
from pathlib import Path
from overlay import demo_session,Overlay
from tracking import Tail,LOG
from lands import event_key,load
from coach import lookup
from moteur import rank
from import17 import aggregate
from discussion import instant
class Integration(unittest.TestCase):
    def test_csv(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'data.gz'
            with gzip.open(p,'wt') as f:
                f.write('game_time,won,opening_hand_X,drawn_X,tutored_X\n2026-01-01,True,1,1,0\n2026-01-02,False,0,1,4\n')
            self.assertEqual(aggregate(p)['cards']['X'],[2,3])
    def test_event(self):
        self.assertEqual(event_key('PremierDraft_TRK_20261101'),'TRK.PremierDraftCombined')
        self.assertIsNone(load(event_key('QuickDraft_TRK_20261101')))
        self.assertIsNone(load(event_key('CubeDraft_Other')))
        for path in Path('stats').glob('*.json'):
            self.assertGreater(load(path.stem).data['games'],0)
    def test_cube(self):
        s=demo_session(26)
        ds=load(event_key(s.event))
        pack,pool=[list(map(lookup,seq)) for seq in (s.pack,s.pool)]
        self.assertEqual(rank(pack,pool)[0][0].card.en,'Chrome Mox')
        self.assertEqual(rank(pack,pool,ds)[0][0].card.en,'Thraben Inspector')
        self.assertIsNone(ds.measure(lookup(-1)))
        self.assertEqual(ds.measure(lookup(21603))[1],6315)
    def test_chat(self):
        root=tk.Tk()
        root.withdraw()
        with tempfile.TemporaryDirectory() as d:
            o=Overlay(root,Tail(Path(d)/'missing'),0)
            chat=o.chat
            chat.open()
            chat.win.withdraw()
            self.assertIn('54,6%',instant(chat.ctx,'GIH Jitte ?'))
            chat.ask('Compare les deux premiers choix.')
            self.assertIn('60,9%',chat.history[-1][1])
            o.simulate(1)
            self.assertIn('Trop proche',instant(chat.ctx,'Compare les deux premiers choix.'))
            self.assertIn('Showdown of the Skalds',chat.ctx.body)
            self.assertEqual(len(chat.history),1)
            o.simulate(None)
            self.assertEqual(chat.history,[])
        root.destroy()
