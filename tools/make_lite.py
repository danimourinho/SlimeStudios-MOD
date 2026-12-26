#!/usr/bin/env python3
"""Makes bundle/lil-slam2-lite.lv2 from the full version's bundle: everything except
its own artwork (modgui/art) and pictures. Run it after any change to bundle/lil-slam2.lv2."""
import os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FULL, LITE = ROOT + '/bundle/lil-slam2.lv2/', ROOT + '/bundle/lil-slam2-lite.lv2/'
MINOR, MICRO = 3, 2                         # = SLAM_VERSION 1.1.2 in plugins/lil-slam2-lite
DROPPED = ('low_level', 'mid_level', 'high_level', 'gate_open', 'comp_reduction', 'tuner')


def rename(text):
    text = text.replace('github.com/danimourinho/lil-slam2-mod', 'github.com/danimourinho/lil-slam2-lite')
    text = re.sub(r"(?<=[</'-])lil-slam2(?=\.ttl|_dsp|\.presets|\.html|\.css|\.js|\.png)", 'lil-slam2-lite', text)
    return text.replace('"Lil Slam2"', '"Lil Slam2 LITE"')


def script(text):
    out, mode = [], None
    for line in text.split('\n'):
        mark = re.match(r' *//~ (full|lite|end)$', line)
        if mark:
            mode = None if mark[1] == 'end' else mark[1]
        elif mode == 'lite':
            assert line.startswith('//|'), line
            out.append(line[4:])
        elif mode is None:
            out.append(line)
    text = re.sub(r'\n{3,}', '\n\n', '\n'.join(out))
    text = re.sub(r' \* tools/make_lite.py makes.*?\n \*\n', ' * Made by tools/make_lite.py from the full version: no tuner, no reel of slime, and\n * one picture of the lit valves for the light.\n *\n', text, flags=re.S)
    return rename(text)


def plugin(text):
    head, body = text.split('    lv2:port [\n        a lv2:InputPort, lv2:ControlPort', 1)
    ports, tail = ('        a lv2:InputPort, lv2:ControlPort' + body).split('\n    ] ;', 1)
    ports = [p for p in ports.split('\n    ] ,\n    [\n') if not re.search('lv2:symbol "(%s)"' % '|'.join(DROPPED), p)]
    first = int(re.search(r'lv2:index (\d+)', ports[0])[1])
    ports = [re.sub(r'lv2:index \d+', 'lv2:index %d' % (first + i), p) for i, p in enumerate(ports)]
    text = head + '    lv2:port [\n' + '\n    ] ,\n    [\n'.join(ports) + '\n    ] ;' + tail
    text = text.replace('Lil Slam2 was created', 'LITE sounds like the full version and uses about half the CPU: less oversampling, no tuner and a face with fewer animations.\n\nLil Slam2 was created')
    text = re.sub(r'lv2:minorVersion \d+ ;\n( *)lv2:microVersion \d+', r'lv2:minorVersion %d ;\n\1lv2:microVersion %d' % (MINOR, MICRO), text)
    text = text.replace('with the original engine and animated face.', 'with the original\'s sound and artwork.')
    return rename(text)


def write(name, text):
    os.makedirs(os.path.dirname(LITE + name), exist_ok=True)
    open(LITE + name, 'w').write(text)


read = lambda name: open(FULL + name).read()
write('lil-slam2-lite.ttl', plugin(read('lil-slam2.ttl')))
write('manifest.ttl', rename(read('manifest.ttl')))
write('presets.ttl', rename(read('presets.ttl')))
gui = rename(read('modgui.ttl'))
for symbol in DROPPED:
    gui = gui.replace(' [ lv2:symbol "%s" ],' % symbol, '')
write('modgui.ttl', re.sub(r'\n +(?=\n)', '', gui))
write('modgui/script-lil-slam2-lite.js', script(read('modgui/script-lil-slam2.js')))
write('modgui/stylesheet-lil-slam2-lite.css', re.sub(r'.*\.ls-intro.*\n', '', read('modgui/stylesheet-lil-slam2.css')))
write('modgui/icon-lil-slam2-lite.html', read('modgui/icon-lil-slam2.html'))
