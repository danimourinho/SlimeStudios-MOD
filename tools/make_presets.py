#!/usr/bin/env python3
"""Writes the factory presets into the bundle (presets.ttl and its entries in manifest.ttl).
The tones below are matched in loudness to the reference by measuring the built plug-in.
Usage: PB_SO=bin/lil-slam2.lv2/lil-slam2_dsp.so PB_HOST=<lv2host> tools/make_presets.py"""
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT + '/tools')
from lv2test import Plugin, harmonic_pluck_train, rms, db

URI = 'https://github.com/danimourinho/lil-slam2-mod'
BUNDLE = ROOT + '/bundle/lil-slam2.lv2/'

# The original's only preset (Presets/Studio_Master_Reference.chugpreset), which is also the plug-in's default.
REFERENCE = dict(input=0, gain=.9, scream=.6, gate_threshold=-60, bass=4, mid=-4, treble=5, presence=.8,
                 volume=.85, output=-18, boost=1, bite=1, gate=1, boost_gain=.65, depth=.45, contour=0, comp=0)
# New for MOD; each lists what differs from the reference.
TONES = [
    ('Tight Chug', dict(gain=.75, scream=.75, gate_threshold=-52, bass=2, mid=-2, presence=.75, boost_gain=.55, depth=.35)),
    ('Scooped Slam', dict(gain=.95, scream=.7, gate_threshold=-54, bass=7, mid=-9, treble=6, depth=.65)),
    ('Doom Wall', dict(gain=.8, scream=.2, gate_threshold=-65, bass=7, mid=3, treble=2, presence=.45, boost=0, depth=.8, contour=1)),
    ('Singing Lead', dict(scream=.45, gate_threshold=-66, bass=2, mid=5, treble=2, presence=.6, bite=0, comp=1)),
    ('Classic Crunch', dict(gain=.35, scream=.15, gate_threshold=-66, bass=2, mid=3, treble=4, presence=.6, boost=0)),
    ('Edge of Breakup', dict(gain=.05, scream=0, gate_threshold=-70, bass=2, mid=1, treble=4, presence=.6, boost=0, bite=0, volume=1)),
]


def main():
    order = re.findall(r'lv2:symbol "(\w+)"', open(BUNDLE + 'lil-slam2.ttl').read())[4:]
    plugin = Plugin(order=order, defaults=dict({s: 0 for s in order}, lv2_enabled=1), atom_in=1, atom_out=1)
    x = harmonic_pluck_train(48000, 8.)
    loudness = lambda v: db(rms(plugin.run(x, 48000, **v)))
    target = loudness(REFERENCE)
    # The reference also resets the cabinet. The tones leave it alone, so they work with any IR.
    presets = [('Studio Master Reference', dict(REFERENCE, cab=0, ir_level=0))]
    for name, changes in TONES:
        v = dict(REFERENCE, **changes)
        for _ in range(3):
            v['output'] = max(-30., min(6., round(v['output'] + target - loudness(v), 1)))
        print('%-18s output %+.1f dB, %+.1f dB from the reference' % (name, v['output'], loudness(v) - target))
        presets.append((name, v))

    slug = lambda name: '<%s#%s>' % (URI, name.lower().replace(' ', '-'))
    out = '@prefix lv2:  <http://lv2plug.in/ns/lv2core#> .\n@prefix pset: <http://lv2plug.in/ns/ext/presets#> .\n' \
          '@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .\n'
    entries = ''
    for name, values in presets:
        ports = ' ,\n             '.join('[ lv2:symbol "%s" ; pset:value %s ]' % (s, float(v)) for s, v in values.items())
        out += '\n%s\n    a pset:Preset ;\n    lv2:appliesTo <%s> ;\n    rdfs:label "%s" ;\n    lv2:port %s .\n' % (slug(name), URI, name, ports)
        entries += '\n%s\n    a pset:Preset ;\n    lv2:appliesTo <%s> ;\n    rdfs:label "%s" ;\n    rdfs:seeAlso <presets.ttl> .\n' % (slug(name), URI, name)
    open(BUNDLE + 'presets.ttl', 'w').write(out)

    marker = '\n# Factory presets, written by tools/make_presets.py\n'
    manifest = open(BUNDLE + 'manifest.ttl').read().split(marker)[0]
    if 'pset:' not in manifest:
        manifest = manifest.replace('@prefix rdfs:', '@prefix pset: <http://lv2plug.in/ns/ext/presets#> .\n@prefix rdfs:', 1)
    open(BUNDLE + 'manifest.ttl', 'w').write(manifest + marker + entries)


main()
