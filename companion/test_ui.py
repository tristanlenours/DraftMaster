from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='msedge')
    page=browser.new_page(viewport={'width':1360,'height':930})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(Path('index.html').resolve().as_uri())
    page.set_default_timeout(2000)
    page.screenshot(path='preview.png')
    print(errors)
    page.locator('textarea').fill('Test <3')
    page.click('#star')
    for i in range(45):
        assert page.locator('.card').count()==15-i%15
        page.locator('.card').first.click()
        page.click('aside .primary')
        assert page.locator('aside .mint .link').count()==1
        page.click('aside .primary')
    for i in range(2):
        page.locator('.tabs button').nth(i).click()
        page.get_by_text('Exporter',exact=True).click()
        lines=page.locator('dialog textarea').input_value().splitlines()[1:]
        print(len(lines),sum(int(line.split()[0]) for line in lines))
        assert len(set(lines))==len(lines)==30 and sum(int(line.split()[0]) for line in lines)==40
        page.keyboard.press('Escape')
    page.reload()
    page.click('nav button:last-child')
    assert page.locator('main .panel').count()==45 and 'Test <3' in page.inner_text('main')
    page.set_viewport_size({'width':390,'height':830})
    page.locator('main .panel button').first.click()
    print(page.evaluate('document.body.scrollWidth'),errors)
    assert not errors
    browser.close()
