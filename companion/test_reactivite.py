"""Le panneau est prévenu dès que l’affichage change, et seulement dans ce cas."""
import threading,time,unittest
import unittest.mock
from types import SimpleNamespace as NS
import studio

def bare(states):
    s=object.__new__(studio.Studio)
    s.pulse=studio.Pulse()
    s.current=None
    s.live=lambda:states.pop(0)
    return s

class Wake(unittest.TestCase):
    def test_only_a_visible_change_counts(self):
        s=bare([dict(mode='idle'),dict(mode='idle'),dict(mode='match')])
        s.show();s.show()
        self.assertEqual(s.pulse.beat,1)
        s.show()
        self.assertEqual((s.pulse.beat,s.current['mode']),(2,'match'))
    def test_waiting_panel_wakes_at_once(self):
        p=studio.Pulse()
        threading.Timer(.05,p.stir).start()
        start=time.monotonic()
        p.wait(0)
        self.assertLess(time.monotonic()-start,.6)
        self.assertEqual(p.beat,1)
    def test_late_panel_does_not_wait(self):
        p=studio.Pulse()
        p.stir()
        start=time.monotonic()
        p.wait(0)
        self.assertLess(time.monotonic()-start,.2)
    def test_quiet_wait_ends(self):
        with unittest.mock.patch.object(studio,'HOLD',.05):
            start=time.monotonic()
            studio.Pulse().wait(0)
            self.assertLess(time.monotonic()-start,.6)
    def test_alert_while_playing_or_drafting(self):
        s=object.__new__(studio.Studio)
        for playing,current,done,expected in [(True,(),False,True),(False,(1,3),False,True),(False,(3,15),True,False),(False,(),False,False)]:
            with self.subTest(current=current,done=done):
                s.a=NS(playing=playing);s.tail=NS(session=NS(current=current,done=done))
                self.assertEqual(s.alert,expected)

if __name__=='__main__':unittest.main()
