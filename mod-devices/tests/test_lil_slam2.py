#!/usr/bin/env python3
"""Audio tests of the built plug-in, run through a small offline LV2 host.
tools/check.sh sets PB_SO and PB_HOST; the sound itself is compared with the
original engine by tests/compare_engine.cpp.  Usage: test_lil_slam2.py [part]
NAME=lil-slam2-lite tests the LITE version."""
import os, struct, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
import numpy as np
from lv2test import Plugin, check, done, db, rms, thd, harmonic_pluck_train, tick_count, max_step

DEFAULTS = dict(input=0, gain=.9, scream=.6, gate_threshold=-60, bass=4, mid=-4, treble=5, presence=.8,
                volume=.85, output=-18, boost=1, bite=1, gate=1, boost_gain=.65, depth=.45, contour=0, comp=0,
                cab=0, ir_level=0, lv2_enabled=1)
NAME = os.environ.get('NAME', 'lil-slam2')
LITE = NAME == 'lil-slam2-lite'
METERS = ['in_level', 'out_level', 'raw_level', 'ir_loaded'] if LITE else [
    'in_level', 'out_level', 'raw_level', 'low_level', 'mid_level', 'high_level', 'gate_open', 'comp_reduction', 'tuner', 'ir_loaded']
p = Plugin(order=list(DEFAULTS) + METERS, defaults=dict(DEFAULTS, **{m: 0 for m in METERS}), atom_in=1, atom_out=1)
part = sys.argv[1] if len(sys.argv) > 1 else 'all'
sr = 48000


def sine(f, seconds, level, rate=sr):
    t = np.arange(int(seconds * rate)) / rate
    return level * np.sin(2 * np.pi * f * t) * np.minimum(1, t / .01) * np.minimum(1, (t[-1] - t) / .01)


if part in ('all', 'sound'):
    x = harmonic_pluck_train(sr, 8.0)
    y = p.run(x, sr)[:, 0]
    ratio = db(rms(y)) - db(rms(x))
    check('default loudness against bypass (RMS)', abs(ratio) < 12, '%+.1f dB' % ratio)
    check('no ticks on plucks', tick_count(y, sr) == 0)

    # Drive: twice the input barely changes the level, and a mid note grows harmonics.
    quiet, loud = (rms(p.run(sine(330, 1.5, v), sr, gate=0)[sr // 2:sr, 0]) for v in (.05, .1))
    y = p.run(sine(330, 1.5, .1), sr, gate=0)[sr // 2:sr, 0]
    check('saturates at guitar level', db(loud / quiet) < 1 and thd(y, sr, 330) > 10,
          '+6 dB in gives %+.1f dB out, %.0f %% THD' % (db(loud / quiet), thd(y, sr, 330)))

    y = p.run(sine(3700, 1.5, .1), sr, gain=1, gate=0)[sr // 2:sr, 0]
    s = np.abs(np.fft.rfft(y * np.hanning(len(y)))); f = np.fft.rfftfreq(len(y), 1 / sr)
    # Whatever is not a multiple of 3.7 kHz can only be an alias.
    off = np.abs(f - 3700 * np.round(f / 3700)) > 40
    alias = db(s[off & (f > 60)].max() / s.max())
    # -40 dB is the original's own figure at this extreme; the port must not add to it.
    # LITE oversamples by 4 instead of 8.
    check('aliases at full gain, 3.7 kHz in', alias < (-33 if LITE else -38), '%.0f dB' % alias)

    y = p.run(np.zeros(sr), sr)
    check('silence in, silence out', np.abs(y).max() < 1e-6)

    noise = 10 ** (-75 / 20) * np.random.default_rng(3).standard_normal(2 * sr)
    y = p.run(noise, sr)[sr:, 0]
    loud = p.run(noise, sr, gate=0)[sr:, 0]
    check('gate silences pickup noise', db(rms(y)) < db(rms(loud)) - 60, '%.0f dB, ungated %.0f dB' % (db(rms(y)), db(rms(loud))))

    x = np.zeros(sr); x[sr // 2] = .5
    y = p.run(x, sr, gate=0, gain=0, scream=0, boost=0)[:, 0]
    d = int(np.abs(y).argmax()) - sr // 2
    delay = 48 if LITE else 96
    check('latency is %d samples plus the filters' % delay, delay <= d <= delay + 14, '%d samples' % d)

if part in ('all', 'switching'):
    x = sine(220, 2, .2)
    y = p.run(x, sr, events=[(sr, 'lv2_enabled', 0)])[:, 0]
    check('bypass: dry at exactly unity', np.abs(y[int(1.1 * sr):] - x[int(1.1 * sr):].astype(np.float32)).max() == 0)
    own = max_step(y[sr // 2:sr - 300])
    check('bypass: no click', max_step(y[sr - 300:sr + 1000]) <= own * 1.1)
    y = p.run(x, sr, lv2_enabled=0)[:, 0]
    check('loads bypassed without a fade', np.abs(y - x.astype(np.float32)).max() == 0)
    # Zipper check: moving a control in one jump may not add a step bigger than the sound's own.
    for name, a, b in (('volume', .3, .9), ('gain', .2, 1), ('scream', 0, 1), ('bass', -16, 16), ('treble', -16, 16),
                       ('presence', 0, 1), ('boost', 0, 1), ('comp', 0, 1), ('output', -30, -6)):
        y = p.run(x, sr, events=[(sr, name, b)], **{name: a})[:, 0]
        own = max(max_step(y[sr // 2:sr - 300]), max_step(y[int(1.4 * sr):int(1.9 * sr)]))
        check('no click moving %s' % name, max_step(y[sr - 300:sr + 9600]) <= own * 1.35,
              '%.2f of the sound\'s own step' % (max_step(y[sr - 300:sr + 9600]) / own))

if part in ('all', 'torture'):
    rng = np.random.default_rng(1)
    up = dict(input=18, gain=1, scream=1, bass=16, mid=16, treble=16, presence=1, volume=1, output=6, boost_gain=1,
              depth=1, contour=1, comp=1)
    down = dict(input=-24, gain=0, scream=0, bass=-16, mid=-16, treble=-16, presence=0, volume=0, output=-30,
                boost_gain=0, depth=0, boost=0, bite=0, gate=0)
    for rate in (44100, 48000, 96000):
        x = .8 * rng.standard_normal(2 * rate)
        y = p.run(x, rate, **up)
        check('everything up, hot noise, %d Hz' % rate, np.isfinite(y).all() and np.abs(y).max() <= .9501, 'peak %.3f' % np.abs(y).max())
        y = p.run(x, rate, **down)
        check('everything down, hot noise, %d Hz' % rate, np.isfinite(y).all() and np.abs(y).max() < 1, 'peak %.3f' % np.abs(y).max())
    x = sine(220, 1, .1); x[sr // 4] = np.nan; x[sr // 4 + 1] = np.inf
    check('recovers from bad input samples', np.isfinite(p.run(x, sr)).all())

if part in ('all', 'meters'):
    for rate in () if LITE else (44100, 48000, 96000):
        for f in (82.41, 110.0, 196.0, 329.63):
            t = np.arange(int(1.2 * rate)) / rate
            x = sum(np.sin(2 * np.pi * f * h * t) / h for h in range(1, 6)) * .05
            hz = p.run(x, rate, trace='tuner')[1][-1]
            cents = 1200 * np.log2(max(hz, 1) / f)
            check('tuner %.2f Hz at %d' % (f, rate), abs(cents) < 3, '%+.1f cents' % cents)
    if not LITE:
        check('tuner shows nothing in silence', p.run(np.zeros(sr), sr, trace='tuner')[1][-1] == 0)
    x = sine(220, 1.5, .1)
    v = p.run(x, sr, trace='in_level')[1]
    check('input meter reads the peak', abs(v[len(v) // 2] + 20) <= .5, '%.1f dB' % v[len(v) // 2])
    v = p.run(x, sr, trace='in_level', input=12)[1]
    check('input meter follows Input Level', abs(v[len(v) // 2] + 8) <= .5, '%.1f dB' % v[len(v) // 2])
    a, v = p.run(x, sr, trace='out_level')
    check('output meter reads the peak', abs(v[len(v) // 2] - db(np.abs(a[sr // 2:sr]).max())) <= 1)
    if not LITE:
        v = p.run(np.concatenate([x, np.zeros(2 * sr)]), sr, trace='gate_open')[1]
        check('gate light opens and closes', v[len(v) // 5] == 1 and v[-1] == 0)
        v = p.run(x * 3, sr, trace='comp_reduction', comp=1)[1]
        check('compressor reports its reduction', v[len(v) // 2] > .5, '%.1f dB' % v[len(v) // 2])

if part in ('all', 'cabinet'):
    IR = 'https://github.com/danimourinho/%s#ir' % ('lil-slam2-lite' if LITE else 'lil-slam2-mod')
    folder = tempfile.mkdtemp()

    def wav(name, h, rate=sr, bits=24, channels=1, extensible=False):
        h = np.asarray(h, float)
        data = np.zeros((len(h), channels)); data[:, 0] = h          # the other channels stay silent
        if bits in (16, 24, 32):
            i = np.round(np.clip(data, -1, 1) * (2 ** (bits - 1) - 1)).astype('<i4')
            raw = (i.reshape(-1, 1) << (32 - bits)).view('u1').reshape(-1, 4)[:, 4 - bits // 8:].tobytes()
        else:
            bits = -bits; raw = data.astype('<f%d' % (bits // 8)).tobytes(); extensible = extensible or 'float'
        real = 3 if extensible == 'float' else 1
        fmt = struct.pack('<HHIIHH', 0xFFFE if extensible is True else real, channels, rate, rate * channels * bits // 8,
                          channels * bits // 8, bits)
        if extensible is True:
            fmt += struct.pack('<HHIH14s', 22, bits, 0, 1, b'\0\0\0\0\x10\0\x80\0\0\xaa\0\x38\x9b\x71')
        chunks = b'fmt ' + struct.pack('<I', len(fmt)) + fmt + b'LIST' + struct.pack('<I', 3) + b'abc\0' \
            + b'data' + struct.pack('<I', len(raw)) + raw
        path = os.path.join(folder, name + '.wav')
        open(path, 'wb').write(b'RIFF' + struct.pack('<I', 4 + len(chunks)) + b'WAVE' + chunks)
        return path

    def cab(length, rate=sr, seed=5):                                # a made-up speaker: band-passed decaying noise
        from scipy.signal import butter, lfilter
        n = np.random.default_rng(seed).standard_normal(length) * np.exp(-np.arange(length) / (length / 9))
        n[0] = 6
        h = lfilter(*butter(2, [90, 4500], 'bandpass', fs=rate), n)
        return h / np.abs(h).max() * .8

    x = harmonic_pluck_train(sr, 4.0)
    free = dict(gate=0, output=-30)                                  # keep the limiter and the gate out of it
    base = p.run(x, sr, **free)[:, 0]
    a, v = p.run(x, sr, cab=1, trace='ir_loaded', **free)
    check('IR setting without a file plays the original cab', np.array_equal(a[:, 0], base) and v[-1] == 0)
    a, v = p.run(x, sr, cab=1, trace='ir_loaded', restore=(IR, folder + '/missing.wav'), **free)
    check('missing file plays the original cab', np.array_equal(a[:, 0], base) and v[-1] == 0)
    open(folder + '/junk.wav', 'wb').write(b'RIFF....WAVEfmt \xff\xff\xff\xff' + bytes(range(256)))
    v = p.run(x[:sr], sr, cab=1, trace='ir_loaded', restore=(IR, folder + '/junk.wav'))[1]
    check('damaged file is refused', v[-1] == 0)

    # Without a cabinet, plus the same response applied here: that must be what the plug-in plays.
    # Tone controls are flat so that the output trims of both settings differ by a constant only.
    flat = dict(bass=0, mid=0, treble=0, presence=.5, contour=0, bite=0, gate=0, output=-30, volume=.5)
    dry = p.run(x, sr, cab=2, **flat)[:, 0].astype(float)
    for length in (60, 128, 700, 4000):
        h = cab(length)
        y = p.run(x, sr, cab=1, restore=(IR, wav('len%d' % length, h, bits=-32)), **flat)[:, 0].astype(float)
        want = np.convolve(dry, h)[:len(y)]
        want *= (want @ y) / (want @ want)
        check('convolution is exact, %d taps' % length, db(rms(y - want) / rms(y)) < -60, '%.0f dB' % db(rms(y - want) / rms(y)))

    h = cab(2000); ref = p.run(x, sr, cab=1, restore=(IR, wav('ref', h, bits=-32)), **free)[:, 0]
    for name, path in (('16 bit', wav('b16', h, bits=16)), ('24 bit stereo', wav('b24', h, bits=24, channels=2)),
                       ('32 bit', wav('b32', h, bits=32)), ('64 bit float', wav('b64', h, bits=-64)),
                       ('extensible', wav('ext', h, bits=24, extensible=True)),
                       ('20 dB quieter, 50 ms late', wav('late', np.concatenate([np.zeros(2400), h * .1]), bits=-32))):
        y = p.run(x, sr, cab=1, restore=(IR, path), **free)[:, 0]
        check('reads %s' % name, db(rms(y - ref) / rms(ref)) < -50, '%.0f dB' % db(rms(y - ref) / rms(ref)))
    from scipy.signal import resample_poly
    y = p.run(x, sr, cab=1, restore=(IR, wav('r96', resample_poly(h, 2, 1), rate=96000, bits=-32)), **free)[:, 0]
    s, r = (np.abs(np.fft.rfft(v)) for v in (y, ref)); f = np.fft.rfftfreq(len(y), 1 / sr); m = (f > 80) & (f < 8000)
    check('converts a 96 kHz file', abs(db(np.sqrt((s[m] ** 2).sum() / (r[m] ** 2).sum()))) < .3 and
          np.corrcoef(s[m], r[m])[0, 1] > .999, 'spectrum correlation %.5f' % np.corrcoef(s[m], r[m])[0, 1])

    check('IR is as loud as the original cab', abs(db(rms(ref) / rms(base))) < 3, '%+.1f dB' % db(rms(ref) / rms(base)))
    off = p.run(x, sr, cab=2, **free)[:, 0]
    check('no cab is in the same range', abs(db(rms(off) / rms(base))) < 12, '%+.1f dB' % db(rms(off) / rms(base)))
    y = p.run(x, sr, cab=1, ir_level=-6, restore=(IR, folder + '/ref.wav'), **free)[:, 0]
    check('IR Level', abs(db(rms(y) / rms(ref)) + 6) < .1)

    s = sine(220, 3, .2); own = {}
    for a in (0, 1, 2):
        own[a] = max_step(p.run(s, sr, cab=a, restore=(IR, folder + '/ref.wav'))[sr:2 * sr, 0])
    for a, b in ((0, 1), (1, 0), (0, 2), (2, 1), (1, 2)):
        y = p.run(s, sr, cab=a, events=[(sr, 'cab', b)], restore=(IR, folder + '/ref.wav'))[sr - 300:sr + 9600, 0]
        check('no click, cab %d to %d' % (a, b), max_step(y) <= max(own[a], own[b]) * 1.25, '%.2f' % (max_step(y) / max(own[a], own[b])))
    y = p.run(s, sr, cab=1, restore=(IR, folder + '/ref.wav'), files=[(sr, IR, wav('two', cab(900, seed=8)))])[:, 0]
    loudest = max(own[1], max_step(y[2 * sr:3 * sr - 1000]))
    check('no click loading another file', max_step(y[sr - 300:sr + 9600]) <= loudest * 1.25, '%.2f' % (max_step(y[sr - 300:sr + 9600]) / loudest))
    y, v = p.run(s, sr, cab=1, trace='ir_loaded', files=[(sr, IR, folder + '/ref.wav'), (2 * sr, IR, '')])
    check('loads while playing, unloads again', v[sr // 256 - 4] == 0 and v[int(1.5 * sr) // 256] == 1 and v[-1] == 0)
    want = p.run(s, sr, cab=1, restore=(IR, folder + '/ref.wav'))[int(1.8 * sr):int(1.9 * sr), 0]
    check('loaded while playing = loaded at start', np.abs(y[int(1.8 * sr):int(1.9 * sr), 0] - want).max() < 1e-3)
    import shutil; shutil.rmtree(folder)

done()
