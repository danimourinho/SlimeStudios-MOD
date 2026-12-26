#!/usr/bin/env python3
"""The face inside mod-ui's real plug-in GUI class, with a small stand-in for the unit:
presets that live on the device, and the cabinet picker.
Usage: test_face_device.py <mod-ui checkout>   (needs playwright, rdflib and Google Chrome)"""
import asyncio, http.server, json, os, re, sys, threading
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT + '/tools')
import face_click_test as f

NAME = os.environ.get('NAME', 'lil-slam2')      # or lil-slam2-lite
BUNDLE, M = ROOT + '/bundle/%s.lv2' % NAME, os.path.abspath(sys.argv[1]) + '/html'
URI = 'https://github.com/danimourinho/' + ('lil-slam2-lite' if NAME == 'lil-slam2-lite' else 'lil-slam2-mod')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
PORTS = f.load_bundle(BUNDLE)['ports']
IRS = '/data/user-files/Speaker Cabinets IRs/'

ttl = open(BUNDLE + '/presets.ttl').read()
FACTORY = [(uri, label, {s: float(v) for s, v in re.findall(r'lv2:symbol "(\w+)" ; pset:value (\S+)', body)})
           for uri, label, body in re.findall(r'\n<(\S+)>\n    a pset:Preset ;.*?rdfs:label "(.*?)" ;(.*?) \.\n', ttl, re.S)]


def port(index, symbol):
    r = PORTS[symbol]['ranges']
    p = dict(PORTS[symbol], index=index, symbol=symbol, name=symbol, shortName=symbol, comment='', designation='',
             ranges=r, units={}, scalePoints=[], properties=[], rangeSteps=0)
    if symbol == 'cab':
        p.update(properties=['enumeration', 'integer'],
                 scalePoints=[dict(value=i, label=n, valid=True) for i, n in enumerate(['Original', 'IR File', 'Off'])])
    return p


OUT = ['in_level', 'out_level', 'raw_level', 'low_level', 'mid_level', 'high_level', 'gate_open', 'comp_reduction', 'tuner', 'ir_loaded']
OUT = [s for s in OUT if s in PORTS]
INPUTS = [s for s in PORTS if s not in OUT and s != 'lv2_enabled']
audio = lambda s: [dict(symbol=s, name=s, index=0, valid=True, shortName=s, comment='', designation='', properties=[], ranges={})]
none = dict(input=[], output=[])
EFFECT = dict(uri=URI, name='Lil Slam2', label='Lil Slam2', brand='Slime Studios', version='1.1', author=dict(name='', email='', homepage=''),
              buildEnvironment='', builder=0, minorVersion=3, microVersion=0, release=0, comment='', category=[], licensed=0,
              gui=dict(iconTemplate='i', stylesheet='s', javascript='j', resourcesDirectory='r', ports=[], brand='', label='', monitoredOutputs=OUT),
              ports=dict(audio=dict(input=audio('in'), output=audio('out')), midi=none, cv=none,
                         control=dict(input=[port(i, s) for i, s in enumerate(INPUTS)],
                                      output=[dict(symbol=s, index=50 + i, name=s, ranges=dict(minimum=-90, maximum=1500, default=0), properties=[]) for i, s in enumerate(OUT)])),
              parameters=[dict(uri=URI + '#ir', label='Cabinet IR', type='http://lv2plug.in/ns/ext/atom#Path', fileTypes=['cabsim'], supportedExtensions=[],
                               ranges=dict(minimum='', maximum='', default=''), units={}, comment='', shortName='IR', writable=True, readable=True, properties=[])],
              presets=[dict(uri=u, label=l, path='') for u, l, _ in FACTORY])
FILES = [dict(fullname=IRS + d + n, basename=n, dirname=d.strip('/'), basepath=IRS.rstrip('/'), filetype='cabsim')
         for d, n in (('', 'Mesa_412_V30.wav'), ('Bogner/', 'A very long name for one impulse response 57.WAV'), ('', 'other.flac'))]

PAGE = '''<!DOCTYPE html><html><head><meta charset=utf-8><link rel=stylesheet href=/css/bootstrap.css><link rel=stylesheet href=/css/pedals.css>
<link rel=stylesheet href=/css/main.css>''' + ''.join('<script src=/js/%s></script>' % s for s in (
    'lib/jquery-1.9.1.min.js', 'lib/jquery-ui-1.10.1.custom.min.js', 'lib/jquery.ba-resize.min.js', 'lib/mustache.js', 'lib/sprintf-0.6.js',
    'lib/jquery.mousewheel.min.js', 'lib/jquery.textareaAutoResize.js', 'common.js', 'modgui.js')) + '''</head>
<body style="margin:0;background:#3a4a5a"><script>
var isSDK=false, VERSION='t', SAMPLERATE=48000, lilSlam2IntroShown=true, calls=[], errors=[], TEMPLATES={}, V={}, bank={}, nextName='', gui;
window.onerror=m=>errors.push(m); const ce=console.error; console.error=(...a)=>{errors.push(a.join(' '));ce(...a)};
var desktop={ParameterSet:()=>{},openPresetSaveWindow:(title,name,cb)=>{calls.push(['window',title,name]);cb(nextName)}, pedalboard:{data:()=>null,pedalboard:()=>null}};
var FACTORY=%s; FACTORY.forEach(([u,l,v])=>bank[u]=v);
const effect=%s; effect.ports.control.input.forEach(p=>V[p.symbol]=p.ranges.default);
// what the unit does: remember, and report back control by control
function load(uri){calls.push(['load',uri]);setTimeout(()=>{gui.selectPreset(uri);const v=bank[uri];Object.keys(v).forEach((s,i)=>setTimeout(()=>{V[s]=v[s];gui.setPortWidgetsValue(s,v[s],null,false)},i*5))},50)}
const options={change:(s,v)=>{s=s.split('/').pop();V[s]=v;calls.push(['set',s,v])},patchSet:(u,t,v)=>{calls.push(['patch',u,t,v]);setTimeout(()=>out('ir_loaded',1),100)},patchGet(){},
 presetLoad:load,presetSaveNew:(n,cb)=>{calls.push(['new',n]);const uri='file:///p/'+n;bank[uri]={...V};setTimeout(()=>cb({ok:true,uri,bundle:'/p/'+n}),30)},
 presetSaveReplace:(u,p,n,cb)=>{calls.push(['replace',n]);bank[u]={...V};cb({ok:true,uri:u,bundle:p})},
 presetDelete:(u,p,cb)=>{calls.push(['delete',u]);delete bank[u];cb()},
 bypassed:false, defaultSettingsTemplate:SETTINGS};
function out(s,v){gui.setOutputPortValue(s,v)}
</script></body></html>'''
SETTINGS = open(M + '/resources/settings.html').read()
PAGE = PAGE.replace('%s', json.dumps(FACTORY), 1).replace('%s', json.dumps(EFFECT), 1).replace('SETTINGS}', json.dumps(SETTINGS).replace('</', '<\\/') + '}')


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        p = self.path.split('?')[0]
        if p.startswith('/resources/art') or p.startswith('/resources/original'):
            path = BUNDLE + '/modgui' + p[10:]
        elif p.startswith('/effect/file/'):
            path = BUNDLE + '/modgui/' + dict(iconTemplate='icon-%s.html' % NAME, stylesheet='stylesheet-%s.css' % NAME, javascript='script-%s.js' % NAME)[p.split('/')[-1]]
        else:
            path = M + p
        data = PAGE.encode() if p == '/' else json.dumps(dict(ok=True, files=FILES)).encode() if p.startswith('/files/list') else \
            open(path, 'rb').read() if os.path.isfile(path) else None
        self.send_response(200 if data is not None else 404)
        kind = {'css': 'text/css', 'js': 'text/plain' if 'effect' in p else 'text/javascript', 'webp': 'image/webp'}.get(p.split('.')[-1], 'text/html')
        self.send_header('Content-Type', 'application/json' if p.startswith('/files') else kind)
        self.end_headers()
        self.wfile.write(data or b'')


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8142), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
ok = True


def chk(n, c, x=''):
    global ok
    ok &= bool(c)
    print('PASS' if c else 'FAIL', n, '' if c else x, flush=True)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        g = await b.new_page(viewport={'width': 1000, 'height': 547})
        g.on('pageerror', lambda e: print('PAGEERR', e))
        await g.goto('http://127.0.0.1:8142/')
        await g.evaluate("localStorage.setItem('%s.presets', JSON.stringify({'Old riff':{gain:.42,bass:-3}}))" % NAME)
        await g.evaluate("gui=new GUI(effect,options);gui.render('/graph/lil',(icon,settings)=>{document.body.appendChild(icon[0]);window.settings=settings})")
        await g.wait_for_selector('.live', timeout=300000)
        # What the display says comes from the canvas text calls
        await g.evaluate("""window.texts=[];const ft=CanvasRenderingContext2D.prototype.fillText;
            CanvasRenderingContext2D.prototype.fillText=function(t,...a){texts.push(t);return ft.call(this,t,...a)};
            // a frame starts by clearing the canvas on the page, so texts holds the frame on screen
            const cr=CanvasRenderingContext2D.prototype.clearRect;window.frames_=0;
            CanvasRenderingContext2D.prototype.clearRect=function(...a){if(this.canvas.isConnected){texts=[];frames_++}return cr.apply(this,a)};out('in_level',-50);""")

        async def shown():
            await g.wait_for_timeout(600)
            return await g.evaluate('new Promise(r=>requestAnimationFrame(()=>r(texts)))')
        rows = lambda s: g.locator(s + ' div:not(.level)').all_text_contents()
        calls = lambda: g.evaluate('calls.splice(0)')

        async def pick(button, panel, text):
            await g.click(button)
            await g.locator(panel + ' div', has_text=text).first.click(timeout=30000)

        # -- Presets on the unit --
        chk('starts on the reference', 'STUDIO MASTER REFER…' in ' '.join(await shown()), await shown())
        await g.click('.ls-preset')
        r = await rows('.ls-preset-list')
        chk('list: factory presets, then those of this browser', r == [n for _, n, _ in FACTORY] + ['In this browser only:', 'Old riff'], r)
        await g.click('.ls-preset')
        await calls()
        await pick('.ls-preset', '.ls-preset-list', 'Doom Wall')
        await g.wait_for_timeout(1800)
        t = await shown()
        chk('loads through the unit, shows clean', await g.evaluate("calls[0][0]") == 'load' and 'DOOM WALL' in t, (t, await calls()))
        await g.evaluate("gui.setPortValue('gain',.11,null)")
        t = await shown()
        chk('a change marks it', '* DOOM WALL' in t, t)
        await calls()
        await g.click('.ls-delete')
        chk('factory presets stay', (await g.text_content('.ls-toast')) == 'FACTORY PRESET' and not await calls())
        await g.evaluate("nextName='My Riff'")
        await g.click('.ls-save')
        await g.wait_for_timeout(1700)
        c, t = await calls(), await shown()
        chk('save goes to the unit, under a new name', c[:2] == [['window', 'Saving Preset', 'Doom Wall'], ['new', 'My Riff']] and 'MY RIFF' in t, (c, t))
        await g.evaluate("gui.setPortValue('gain',.77,null)")
        await calls()
        await pick('.ls-save', '.ls-preset-list', 'Save over')
        c, t = await calls(), await shown()
        chk('save over', c == [['replace', 'My Riff']] and 'MY RIFF' in t and await g.evaluate("bank['file:///p/My Riff'].gain") == .77, (c, t))
        await pick('.ls-save', '.ls-preset-list', 'Save as new')
        await g.wait_for_timeout(100)
        chk('save as new', ['new', 'My Riff'] in await calls())
        await g.evaluate("gui.selectPreset('%s')" % FACTORY[1][0])
        t = await shown()
        chk('follows a preset loaded elsewhere', 'TIGHT CHUG' in t, t)
        await pick('.ls-preset', '.ls-preset-list', 'Old riff')
        t = await shown()
        chk('old browser preset still works', 'OLD RIFF' in t and abs(await g.evaluate('V.gain') - .42) < 1e-6 and await g.evaluate('V.bass') == -3, t)
        await pick('.ls-preset', '.ls-preset-list', 'Tight Chug')
        await g.wait_for_timeout(1700)
        t = await shown()
        chk('and back to one on the unit', 'TIGHT CHUG' in t, t)
        await pick('.ls-preset', '.ls-preset-list', 'My Riff')
        await g.wait_for_timeout(300)
        await calls()
        await g.click('.ls-delete'); await g.click('.ls-delete')
        c = await calls()
        await g.click('.ls-preset')
        chk('delete, on the second click', len(c) == 1 and c[0][0] == 'delete', c)
        await g.click('.ls-preset')

        if NAME == 'lil-slam2-lite':
            await g.wait_for_timeout(3000)
            n = await g.evaluate('frames_')
            await g.wait_for_timeout(1500)
            chk('draws nothing while nothing changes', await g.evaluate('frames_') == n)
            await g.evaluate("out('in_level',-20)")
            await g.wait_for_timeout(500)
            chk('draws again when a meter moves', await g.evaluate('frames_') > n)
            light = """(()=>{const c=document.querySelector('.ls-canvas'),k=c.width/1872;
                const d=c.getContext('2d').getImageData(850*k,430*k,40*k,100*k).data;let s=0;for(let i=0;i<d.length;i+=4)s+=d[i]+d[i+1]+d[i+2];return s/d.length})()"""
            loud = await g.evaluate(light)
            await g.evaluate("out('in_level',-90)")
            await g.wait_for_timeout(2500)
            quiet = await g.evaluate(light)
            chk('the valves light up with the input', loud > quiet * 1.2, (loud, quiet))

        # -- Cabinet --
        chk('cabinet display', 'ORIGINAL' in await shown())
        await g.click('.ls-cab')
        await g.wait_for_function("document.querySelectorAll('.ls-cab-list div').length>5")
        r = await rows('.ls-cab-list')
        chk('cabinet list', r == ['Original cabinet', 'No cabinet', 'IR files:', 'Mesa_412_V30', 'Bogner / A very long name for one impulse response 57'], r)
        await g.screenshot(path='/tmp/face_cab.png')
        await calls()
        await g.locator('.ls-cab-list div', has_text='Mesa').click()
        c = await calls()
        chk('picks a file and switches to it', ['patch', URI + '#ir', 'p', IRS + 'Mesa_412_V30.wav'] in c and ['set', 'cab', 1] in c, c)
        t = await shown()
        chk('shows its name', 'MESA 412 V30' in t, t)
        await g.click('.ls-cab')
        await g.locator('.ls-cab-list button').nth(1).click()
        chk('IR level + 1 dB, list stays open', await g.evaluate('V.ir_level') == 1 and '+1 dB' in await g.text_content('.ls-cab-list .level'))
        await g.locator('.ls-cab-list div', has_text='No cabinet').click()
        t = await shown()
        chk('no cabinet', await g.evaluate('V.cab') == 2 and 'NO CABINET' in t, t)
        # The unit reports another file, as it does after loading a preset or pedalboard
        await g.evaluate("gui.lv2PatchSet('%s#ir','p','%sBogner/A very long name for one impulse response 57.WAV',null);gui.setPortWidgetsValue('cab',1,null,false)" % (URI, IRS))
        t = await shown()
        chk('follows a file loaded elsewhere', any(x.startswith('A VERY LONG') and x.endswith('…') for x in t), t)
        await g.screenshot(path='/tmp/face_ir.png')
        await g.evaluate("gui.disable&&settings.find('[mod-port-symbol=cab]').addClass('disabled')")
        await g.click('.ls-cab')
        await calls()
        await g.locator('.ls-cab-list div', has_text='Original').click()
        chk('leaves a cabinet switch assigned to a footswitch alone', not await calls() and await g.text_content('.ls-toast') == 'ASSIGNED TO THE UNIT')
        chk('no script errors', not await g.evaluate('errors.length'), await g.evaluate('errors'))
        await b.close()


asyncio.run(main())
sys.exit(not ok)
