"""Noms de cartes en anglais partout, comme dans le client Arena du joueur. Les règles restent en français."""
import json,unittest
import assistants,contexte,coupes,extract,guide,narration as N,nuage,studio
from coach import lookup
from parcours import Archive,dump
from test_guide import ID,DECK
from test_revue import TURNS,HAND,row,answer,frame,turn

class Names(unittest.TestCase):
    def test_cards(self):
        c=lookup(ID["Proft's Eidetic Memory"])
        self.assertEqual((c.name,c.fr),(c.en,'Mémoire eidétique de Proft'.replace("'","’")))
        # Le texte de la carte se cite avec le même nom.
        self.assertIn("Quand la Proft's Eidetic Memory arrive, piochez une carte",c.text);self.assertNotIn('Mémoire eidétique',c.text)
        self.assertIn('Quand Zero arrive',lookup(ID['Zero, Incorporeal Sensate']).text)
        self.assertEqual(contexte.both(c),c.en)
    def test_old_games(self):
        for old,new in (('Tu pioches · Crypte de mana','Tu pioches · Mana Crypt'),('Toi · sort · Mémoire eidétique de Proft',"Toi · sort · Proft's Eidetic Memory"),('Adversaire · terrain · forêt','Adversaire · terrain · Forest'),
            ('Conquérant clairon → adversaire · 4 blessures','Clarion Conqueror → adversaire · 4 blessures'),('Crypte de mana → toi · 3 blessures','Mana Crypt → toi · 3 blessures'),('Toi · sort · Mana Crypt','Toi · sort · Mana Crypt'),('Adversaire · sort · Remue-méninges','Adversaire · sort · Brainstorm'),('État observé','État observé')):
            self.assertEqual(extract.event(old),new)
        a=Archive(':memory:');self.addCleanup(a.db.close)
        a.db.execute('insert into replays values(?,?,?)',('x',1,dump([turn(1,True,[frame(events=['Tu pioches · Voloscille'])])])))
        self.assertEqual(a.replay_for('x')[0]['frames'][0]['events'],['Tu pioches · Flickerwisp'])
    def test_repeated_removal_is_still_counted(self):
        """Le suivi du ladder reconnaît les retraits lus dans une partie enregistrée en français."""
        import ladder
        from unittest import mock
        _,spells=ladder.observe([dict(frames=[dict(board=[],events=[extract.event('Adversaire · sort · '+n) for n in ('Foudre','Poussée fatale')])])])
        deck=[92089,82096];g=dict(version=1,deck=deck,result='D',spells=spells,label='x')
        with mock.patch.object(ladder,'status',lambda rows:'En observation'):self.assertIn('retraits répétés',ladder.adjustment([g]).casefold())
    def test_saved_texts_are_corrected_once(self):
        a=Archive(':memory:');self.addCleanup(a.db.close);app=studio.Studio(a);key=('partie','guide','g')
        app.shelf.put(key,dict(summary='Conquérant clairon et Zéro ont tenu.',good=[dict(turn=3,text='Voloscille a frappé.')],review=[]))
        r=app.saved(key,lambda:DECK)
        self.assertEqual((r['summary'],r['good'][0]),('Clarion Conqueror et Zero ont tenu.',dict(turn=3,text='Flickerwisp a frappé.')))
        self.assertEqual(app.saved(key,lambda:self.fail('déjà fait')),r)
    def test_construction_reads_both_languages(self):
        card=dict(name='Flickerwisp',en='Flickerwisp',fr='Voloscille')
        for text in ('Flickerwisp','Voloscille'):self.assertIs(coupes.match(text,[card]),card)
    def test_site_keeps_both_names(self):
        self.assertEqual(nuage.export(dict(row(),topic='',note=''))['body']['cards'][str(ID['Flickerwisp'])][:2],['Flickerwisp','Voloscille'])
    def test_every_assistant_is_told(self):
        self.assertIn('cartes en anglais',assistants.prompt(studio.discussion.Context('x','x','Corps','','',{}),'Que jouer ?',[]))
        for text in (guide.SYSTEM,N.SYSTEM,studio.revue.SYSTEM):self.assertIn('sauf les noms des cartes',text)

class Checks(unittest.TestCase):
    def test_a_name_is_not_an_english_word(self):
        deck={'land tax':1};self.assertEqual(guide.faults('Garde «Land Tax» pour plus tard.','land tax',deck,set()),[])
        self.assertIn('mot anglais',guide.faults('Garde «Land Tax» pour le late.','land tax',deck,set()))
    def test_cards_outside_the_game_are_caught_in_both_languages(self):
        for n in ('Black Lotus','Lotus noir'):self.assertIn('carte hors deck : '+n.casefold(),guide.faults(f'Garde {n} en main.','',{},N.titles()))

if __name__=='__main__':unittest.main()
