"""Run the local static demo at phone and desktop viewport sizes."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import os
import shutil
from playwright.sync_api import sync_playwright


def exercise(page, width):
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.set_default_timeout(8000)
    page.goto(f'http://127.0.0.1:{http.server_port}/', wait_until='networkidle')
    assert not errors, errors
    assert page.evaluate('document.documentElement.scrollWidth') <= width
    page.set_input_files('#file',{'name':'test.csv','mimeType':'text/csv','buffer':b'sku,on_hand,weekly_units\nTEST,1,'+b'4 '*40})
    page.wait_for_selector('#rows button:has-text("TEST")')
    page.fill('#stock','3')
    page.click('#apply')
    assert 'order: 5.' in page.inner_text('#calculation')
    with page.expect_download() as info: page.click('#export')
    assert 'TEST,3,' in info.value.path().read_text()
    assert not errors, errors


    page.click('a[href="intake.html"]')
    page.wait_for_selector("#timeline button")
    assert page.locator("#timeline button").count()==20
    assert page.locator('figure img').evaluate('n => n.naturalWidth > 0')
    assert '+12,874' in page.inner_text('#total')
    page.locator('#timeline button').nth(6).click()
    assert '-1,034' in page.inner_text('#result')
    page.select_option('#objective','lines')
    assert 'Week 39' in page.inner_text('#week')
    assert '+320 net lines filled' in page.inner_text('#total')
    assert '312,278' in page.inner_text('#comparison')
    assert '887' in page.inner_text('#comparison')
    page.click('#catalog summary')
    page.wait_for_selector('#rank:enabled')
    assert '3,612' in page.inner_text('#outside')
    page.select_option('#catalogShare','50')
    assert page.locator('#setbacks li').count() == 2
    page.select_option('#rank','101')
    assert 'Week 45' in page.inner_text('#setbacks')
    assert 'Week 38' not in page.inner_text('#setbacks')
    assert 'Week 39' in page.inner_text('#week')
    assert '+320 net lines filled' in page.inner_text('#total')
    assert page.evaluate('document.documentElement.scrollWidth') <= width
    with page.expect_download() as results:
        page.click('a[href="cross-catalog.csv"]')
    assert len(results.value.path().read_text().splitlines()) == 401
    page.click('#catalog summary')
    page.locator('#share').press('End')
    assert '20 ties' in page.inner_text('#total')
    page.fill('#find','NOTPRESENT')
    assert '0 of 100' in page.inner_text('#count')
    with page.expect_download() as event:
        page.click('#export')
    assert len(event.value.path().read_text().splitlines()) == 101
    page.click('#reset')
    page.evaluate('scrollTo(0,0)')
    if os.getenv('CAPTURE'):
        page.screenshot(path=f'../review/intake-{width}.jpg',quality=87)
    assert page.evaluate('document.documentElement.scrollWidth') <= width

    def upload(code):
        data = 'sku,on_hand,weekly_units\n'+code+',1,'+'4 '*40
        page.set_input_files('#file',{'name':'example.csv','mimeType':'text/csv','buffer':data.encode()})

    upload('LOCAL')
    page.wait_for_selector('#rows td:has-text("LOCAL")')
    assert page.is_hidden('#replay')
    page.select_option('#objective','lines')
    with page.expect_download() as source:
        page.click('#export')
    assert source.value.path().read_text().strip().endswith(',local,lines')
    assert page.locator('#rows td').all_text_contents()==['LOCAL','1','3','1','1']
    upload('=FORMULA')
    page.wait_for_selector('#error:has-text("retained")')
    assert page.locator('#rows td').first.inner_text()=='LOCAL'
    page.click('#reset')
    assert page.is_visible('#replay')
    assert page.locator('#rows tr').count()==100
    assert not errors, errors


if __name__ == '__main__':
    host = partial(SimpleHTTPRequestHandler, directory='web')
    with ThreadingHTTPServer(('127.0.0.1', 0), host) as http:
        Thread(target=http.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.getenv('CHROME_BIN') or shutil.which('google-chrome'))
                for width, height in [(390, 844), (1366, 900)]:
                    page = browser.new_page(viewport={'width': width, 'height': height})
                    exercise(page, width)
                    page.close()
                    print(f'Passed {width} × {height}')
                browser.close()
        finally:
            http.shutdown()
