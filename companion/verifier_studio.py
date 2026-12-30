"""Contrôle manuel sur une copie en mémoire du parcours local, avec Edge et Playwright."""
import threading,time,sqlite3
from playwright.sync_api import sync_playwright
URL='http://127.0.0.1:17438'

def serve_copy():
    import studio
    from parcours import PATH,Archive
    studio.PORT=17438
    studio.URL=URL
    a=Archive(':memory:')
    src=sqlite3.connect(PATH.as_uri()+'?mode=ro',uri=True)
    src.backup(a.db)
    src.close()
    studio.Archive=lambda:a
    # Ni les réglages de connexion ni le réseau.
    cloud=studio.nuage.Cloud(None)
    cloud.tick=lambda app:None
    cloud.update_engine=lambda:None
    studio.nuage.Cloud=lambda *args:cloud
    studio.nuage.post=lambda *args,**kw:dict(token='essai',player='Essai')
    studio.assistants.answer=lambda key,*args:'Simulation '+key
    studio.echanges.FOLDER=None
    # Un draft terminé dans le journal demanderait sinon un récit à l’IA.
    studio.narration.Narrator=lambda *args:None
    studio.run()

if __name__=='__main__':

    threading.Thread(target=serve_copy,daemon=True).start()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='msedge')
        p=browser.new_page(viewport=dict(width=1460,height=1000))
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(5000)
        import urllib.request
        for _ in range(40):
            try:
                urllib.request.urlopen(URL,timeout=1).close()
                break
            except OSError:time.sleep(.1)
        # Sans compte : rien d’autre que la connexion, dans les deux fenêtres.
        d=browser.new_page(viewport=dict(width=420,height=900))
        d.on('pageerror',lambda e:errors.append(str(e)))
        for page,where in ((d,'/direct'),(p,'/')):
            page.goto(URL+where)
            page.wait_for_selector('#cloudLink')
            assert not page.locator('nav,.talk,#live').count()
            page.screenshot(path='connexion'+('-direct' if where!='/' else '')+'.png')
        p.fill('#cloudLink','https://exemple.test#ABCD-EFGH')
        p.locator('[data-a=link]').click()
        d.wait_for_selector('#live')
        d.close()
        def click(action):
            p.locator('[data-a='+action+']').first.click()
        def nav(where):
            p.locator('nav [data-v='+where+']').click()
        p.wait_for_selector('nav')
        p.screenshot(path='analyse.png')
        nav('sessions')
        p.wait_for_selector('#sessionPicker')
        assert p.locator('.stats .panel').count()==4
        p.screenshot(path='sessions.png',full_page=True)
        for kind in ['open','land','protect']:
            b=p.locator('[data-a=habit][data-v^="'+kind+'|"]')
            if b.count():
                b.first.click()
                click('choose')
                click('answer')
                p.wait_for_selector('[data-a=next]')
                nav('sessions')
                p.wait_for_selector('#sessionPicker')
        if p.locator('[data-a=twin]').count():
            click('twin')
            p.wait_for_selector('#choices')
            assert not p.locator('#twinReview').count()
            click('choose')
            click('answer')
            p.wait_for_selector('#twinReview')
            p.locator('#twinReview summary').click()
            p.locator('#twinReview .moment-link').first.click()
            p.wait_for_selector('#frame')
            nav('sessions')
            p.wait_for_selector('#sessionPicker')
        if p.locator('#sessionPicker option').count()>1:
            old=p.query_selector('#sessionPicker')
            p.select_option('#sessionPicker',index=1)
            p.wait_for_function("old=>!old.isConnected",arg=old)
            p.wait_for_function("location.hash.endsWith(document.querySelector('#sessionPicker').value) && document.querySelector('#sessionPicker').selectedIndex===1")
        target=p.locator('.moment-link').first.get_attribute('data-v').split('/')
        p.locator('.moment-link').first.click()
        p.wait_for_selector('#frame')
        p.wait_for_function("n=>document.querySelector('#frame')?.value===n",arg=target[-1])
        assert p.input_value('#frame')==target[-1]
        assert 'Tour '+target[-2]+' ·' in p.inner_text('#moment')
        nav('sessions')
        click('train')
        p.wait_for_selector('#choices')
        nav('home')
        p.locator('[data-v^="game/"]').first.click()
        click('jump')
        click('step')
        p.fill('#note','Bilan <em>test</em>')
        click('save')
        p.get_by_text('Bilan enregistré').wait_for()
        nav('notes')
        p.get_by_text('Bilan <em>test</em>').wait_for()
        nav('drafts')
        with p.expect_popup() as popup:
            p.locator('a[href="/cube"]').first.click()
        guide=popup.value
        guide.wait_for_selector('h1')
        assert guide.locator('article').nth(1).locator('section').count()==12
        guide.close()
        p.locator('[data-v^="draft/"]').first.click()
        p.select_option('#pick','8')
        p.wait_for_timeout(400)
        assert p.input_value('#pick')=='8'
        assert p.input_value('#provider')=='deepseek'
        for key in ('agy','claude','codex'):
            p.select_option('#provider',key)
            p.fill('form input','Test draft')
            p.locator('form button').click()
            p.get_by_text('Simulation '+key,exact=False).wait_for()
        if p.locator('[data-a=build]').count():
            click('build')
            p.wait_for_selector('#modal[open]')
            for box in p.locator('#modal textarea').all():
                assert sum(int(row.split()[0]) for row in box.input_value().splitlines()[1:])==40
            click('close')
        click('card')
        click('close')
        nav('ladder')
        click('tag')
        p.fill('#tag','Test matchup')
        click('settag')
        p.wait_for_selector('#modal:not([open])',state='attached')
        p.select_option('#matchup',label='Test matchup',timeout=2000)
        nav('train')
        click('train')
        click('choose')
        click('answer')
        click('review')
        click('next')
        p.wait_for_selector('#reason')
        p.set_viewport_size(dict(width=457,height=1000))
        p.goto(URL+'/direct')
        p.wait_for_selector('#status')
        p.screenshot(path='panneau.png')
        chooser=p.get_by_role('combobox',name='Assistant IA')
        for width in (360,457):
            p.set_viewport_size(dict(width=width,height=1000))
            chooser.focus()
            chooser.press('Home')
            assert chooser.input_value()=='codex'
            chooser.press('ArrowDown')
            assert chooser.input_value()=='agy'
            assert p.evaluate("document.activeElement.id==='provider' && document.documentElement.scrollWidth<=innerWidth")
            chooser.press('Tab')
            assert p.evaluate("document.activeElement.id!=='provider'")
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        for key in ('agy','claude','codex'):
            p.select_option('#provider',key)
            p.fill('form input','Test')
            p.locator('form button').click()
            p.get_by_text('Simulation '+key,exact=False).wait_for()
        if p.get_by_text('Ma progression',exact=True).count():
            p.get_by_text('Ma progression',exact=True).click()
            p.wait_for_selector('form button:enabled')
            assert 'indisponible' not in p.locator('.messages').inner_text()
        assert not errors,errors
        print('OK')
        browser.close()
