#!/usr/bin/env python3
"""Works every control of the face in Chrome, with mod-ui's own widget code.
Usage: test_face.py <mod-ui checkout>   (needs playwright, rdflib and Google Chrome)"""

import asyncio, http.server, json, os, re, sys, tempfile, threading
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT + '/tools')
import face_click_test as f

NAME = os.environ.get('NAME', 'lil-slam2')      # or lil-slam2-lite
BUNDLE = ROOT + '/bundle/%s.lv2' % NAME
G, M = BUNDLE + '/modgui', os.path.abspath(sys.argv[1]) + '/html'
PAGE = tempfile.mkdtemp() + '/face.html'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
B = f.load_bundle(BUNDLE)
PORTS = B['ports']


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def translate_path(self, p):
        p = p.split('?')[0]
        if p == '/':
            return PAGE
        return G + p[10:] if p.startswith('/resources') else M + p


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8141), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
r = lambda s: s.replace('{{{cns}}}', '_x').replace('{{{ns}}}', '?uri=a&v=1')
h = r(re.sub(r'\{\{#.*?\}\}.*?\{\{/.*?\}\}', '', open(G + '/icon-%s.html' % NAME).read(), flags=re.S))
css = r(open(G + '/stylesheet-%s.css' % NAME).read())
open(PAGE, 'w').write(
    '''<html><head><meta charset=utf-8><link rel=stylesheet href=/css/bootstrap.css><link rel=stylesheet href=/css/pedals.css><style>'''
    + css
    + '''</style><script src=/js/lib/jquery-1.9.1.min.js></script><script>var isSDK=true,desktop=null,VERSION='t',lilSlam2IntroShown=true</script><script src=/js/modgui.js></script></head><body style="margin:0"><div id=w class=mod-pedal>'''
    + h
    + '''</div><script>
var PORTS='''
    + json.dumps(PORTS)
    + ''',V={},log=[],D={},errors=[];Object.keys(PORTS).forEach(k=>V[k]=PORTS[k].ranges['default']);var icon=$('#w');
var method='''
    + open(G + '/script-%s.js' % NAME).read()
    + ''';
function fire(e){e.icon=icon;e.data=D;try{method(e,F)}catch(x){errors.push(String(x))}}
var F={set_port_value(s,v){V[s]=v;log.push([s,v]);$('[mod-role="input-control-port"][mod-port-symbol="'+s+'"]').each(function(){$(this).controlWidget('setValue',v,true)})}};
$('[mod-role="input-control-port"]').each(function(){var p=PORTS[this.getAttribute('mod-port-symbol')];$(this).controlWidget({port:p,dummy:false,change:(e,v)=>{V[p.symbol]=v;log.push([p.symbol,v]);fire({type:'change',symbol:p.symbol,value:v})}})});
setTimeout(()=>fire({type:'start',ports:Object.keys(V).map(k=>({symbol:k,value:V[k]}))}),100);</script></body></html>'''
)
ok = True


def chk(n, c, x=''):
    global ok
    ok &= bool(c)
    print('PASS' if c else 'FAIL', n, x)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        c = await b.new_context(viewport={'width': 1100, 'height': 600}, has_touch=True)
        g = await c.new_page()
        g.on('pageerror', lambda e: print('PAGEERR', e))
        await g.goto('http://127.0.0.1:8141/')
        await g.wait_for_selector('.live', timeout=20000)
        V = lambda: g.evaluate('({...V})')

        async def drag(s, dy):
            q = await g.locator(f'[mod-port-symbol={s}]').bounding_box()
            x, y = q['x'] + q['width'] / 2, q['y'] + q['height'] / 2
            await g.mouse.move(x, y)
            await g.mouse.down()
            for i in range(1, 11):
                await g.mouse.move(x, y + dy * i / 10)
            await g.mouse.up()

        for s in [k for k in PORTS if await g.locator(f'[mod-port-symbol={k}]').count() and k not in ('boost', 'bite', 'gate')]:
            a = (await V())[s]
            await drag(s, 30)
            b2 = (await V())[s]
            rg = PORTS[s]['ranges']
            span = rg['maximum'] - rg['minimum']
            chk(f'drag {s} 30 px down = 15 % of range', abs((a - b2) / span - 0.15) < 0.02, f'{a:.2f} -> {b2:.2f}')
            hit = await g.evaluate(
                f"(()=>{{const r=document.querySelector('[mod-port-symbol={s}]').getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2).getAttribute('mod-port-symbol')}})()"
            )
            chk('  nothing covers it', hit == s)
        chk('dirty mark', await g.evaluate("log.length>50"))
        await g.dblclick('.ls-gain')
        chk('double click resets gain', abs((await V())['gain'] - 0.9) < 1e-6, (await V())['gain'])
        v0 = (await V())['input']
        await g.dblclick('.ls-input')
        v = await V()
        chk('double click input = comp on, input untouched', v['comp'] == 1 and v['input'] == v0)
        chk('toast', (await g.text_content('.ls-toast')) == 'STUDIO COMP: ON')
        await g.dblclick('.ls-input')
        chk('comp off again', (await V())['comp'] == 0)
        await g.click('.ls-bass')
        chk('single click leaves a knob alone', (await V())['bass'] == (v)['bass'])
        for s in ('boost', 'bite', 'gate'):
            await g.click('.ls-' + s)
            chk(s + ' off', (await V())[s] == 0)
        saved = await V()
        await g.click('.ls-save')
        await g.keyboard.type('My <b>riff</b>')
        await g.keyboard.press('Enter')
        chk('saved', (await g.text_content('.ls-toast')) == 'PRESET SAVED')
        await g.click('.ls-preset')
        rows = await g.locator('.ls-preset-list div').all_text_contents()
        chk('list', rows == ['Studio Master Reference', 'My <b>riff</b>'], rows)
        await g.locator('.ls-preset-list div').nth(0).click()
        v = await V()
        chk(
            'factory recall',
            all(abs(v[k] - PORTS[k]['ranges']['default']) < 1e-3 for k in v if k != 'lv2_enabled'),
            {k: v[k] for k in v if abs(v[k] - PORTS[k]['ranges']['default']) > 1e-3},
        )
        await g.evaluate("document.querySelector('.ls-treble').classList.add('disabled')")
        await g.click('.ls-preset')
        await g.locator('.ls-preset-list div').nth(1).click()
        v = await V()
        chk(
            'user recall, addressed knob left alone',
            all(abs(v[k] - saved[k]) < 1e-3 for k in v if k != 'treble') and abs(v['treble'] - 5) < 1e-3,
        )
        await g.evaluate("document.querySelector('.ls-treble').classList.remove('disabled')")
        await g.click('.ls-delete')
        await g.click('.ls-delete')
        await g.click('.ls-preset')
        chk('deleted', await g.locator('.ls-preset-list div').count() == 1)
        await g.click('.ls-preset')
        q = await g.locator('.ls-mid').bounding_box()
        x, y = q['x'] + 20, q['y'] + 20
        await g.touchscreen.tap(x, y)
        await g.touchscreen.tap(x, y)
        chk('double tap resets mid', abs((await V())['mid'] + 4) < 1e-6, (await V())['mid'])
        chk('no script errors', not await g.evaluate('errors.length'), await g.evaluate('errors'))
        # removing the pedal stops the loop
        await g.evaluate(
            "window.n=0;const o=requestAnimationFrame;window.requestAnimationFrame=f=>{n++;return o(f)};document.querySelector('#w').remove()"
        )
        await g.wait_for_timeout(6500)
        n1 = await g.evaluate('n')
        await g.wait_for_timeout(500)
        chk('loop stops after removal', await g.evaluate('n') == n1)
        await b.close()


asyncio.run(main())
sys.exit(not ok)
