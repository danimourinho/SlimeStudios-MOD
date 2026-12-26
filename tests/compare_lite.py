#!/usr/bin/env python3
"""Compares the LITE version's sound with the full version's, as built for this machine
(make && make NAME=lil-slam2-lite).  Usage: PB_HOST=<lv2host> compare_lite.py"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT + '/tools')
import re
import numpy as np
from lv2test import Plugin, check, done, db, rms, harmonic_pluck_train

SR, DELAY = 48000, 48                       # LITE answers this many samples sooner
REFERENCE = dict(gain=.9, scream=.6, gate_threshold=-60, bass=4, mid=-4, treble=5, presence=.8, volume=.85, output=-18,
                 boost=1, bite=1, gate=1, boost_gain=.65, depth=.45, lv2_enabled=1)


def load(name):
    order = re.findall(r'lv2:symbol "(\w+)"', open('%s/bundle/%s.lv2/%s.ttl' % (ROOT, name, name)).read())[4:]
    return Plugin(so='%s/bin/%s.lv2/%s_dsp.so' % (ROOT, name, name), order=order,
                  defaults=dict({s: 0 for s in order}, **REFERENCE), atom_in=1, atom_out=1)


def bands(y):                               # level in third octaves, 80 Hz to 16 kHz
    f, p = np.fft.rfftfreq(len(y), 1 / SR), np.abs(np.fft.rfft(y)) ** 2
    edges = 80 * 2 ** (np.arange(24) / 3)
    return np.array([db(np.sqrt(p[(f >= a) & (f < b)].sum())) for a, b in zip(edges, edges[1:])])


full, lite = load('lil-slam2'), load('lil-slam2-lite')
x = harmonic_pluck_train(SR, 6., notes=(69.3, 82.4, 138.6, 61.7, 329.6, 110))
for name, limit, values in (('reference', -50, {}), ('clean', -50, dict(gain=.05, scream=0, boost=0, bite=0)),
                            ('no cabinet', -45, dict(cab=2)), ('studio compressor', -45, dict(comp=1)),
                            ('everything up', -26, dict(gain=1, scream=1, boost_gain=1, presence=1, treble=16, input=12))):
    a = full.run(x, SR, **values)[DELAY:, 0].astype(float)
    b = lite.run(x, SR, **values)[:len(a), 0].astype(float)
    difference = db(rms(a - b) / rms(a))
    tone = np.abs(bands(a) - bands(b)).max()
    check('LITE sounds like the full version: ' + name, difference < limit and tone < 1.5,
          'difference %.0f dB below the sound, tone within %.2f dB' % (-difference, tone))
done()
