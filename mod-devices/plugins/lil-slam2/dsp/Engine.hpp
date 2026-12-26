// Lil Slam2 for MOD - the Studio Master amp engine.
//
// This is the signal path of Slime Studios' Source/Engine.h as the desktop
// plug-in runs it (Preamp mode off, Cabinet on, Studio Master voicing on), with
// the same filters, drive curves, gain staging and 96-sample latency. What
// changed is how it is computed: single precision, blocks of up to 32 samples
// and four-lane SIMD, so that it fits a MOD unit. The LITE plug-in
// computes less of it: see kLite and Fir.hpp. tests/compare_engine.cpp
// measures the difference against the untouched original. New here: the cabinet
// can be replaced by an impulse response, or left out (the original's own
// "Cabinet off" path, which its desktop version hides).
//
// Copyright (C) 2026 Slime Studios. SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Dynamics.hpp"
#include "Fir.hpp"
#include "IrCab.hpp"

namespace slam {

enum Cabinet { kCabOriginal, kCabIr, kCabOff };

struct Settings {
    float inputDb, gain, scream, thresholdDb, bassDb, midDb, trebleDb, presence, volume, outputDb;
    float boostGain, depth, irDb;
    int cabinet;
    bool boost, bite, gate, contour, comp;
};

class Engine {
public:
    static const int kLatency = Oversampler::kLatency + InputConditioner::kDelay;   // 96 samples

    void prepare(double sampleRate, const Settings& s)
    {
        rate = sampleRate;
        fastRate = sampleRate * kOver;
        const int nSmooth = sizeof smooth / sizeof smooth[0];
        for (int i = 0; i < nSmooth; ++i) smooth[i].prepare(rate);
        ir.prepare(rate);
        set(s);
        for (int i = 0; i < nSmooth; ++i) smooth[i].snap();

        conditioner.prepare(rate);
        oversampler.prepare();
        gate.prepare(rate, s.gate);
        compressor.prepare(rate);
        limiter.prepare(rate);
        setFixedFilters();
        for (int i = 0; i < kFastFilters; ++i) fast[i].clear();
        for (int i = 0; i < kHostFilters; ++i) host[i].clear();
        for (int i = 0; i < kEqControls; ++i) eqSeen[i] = 1e9f;     // force the first update
        lastGain = lastScream = lastBoost = lastTrim = 1e9f;
        phase = 0; rawPeak = trimmedPeak = 0.f;
    }

    void set(const Settings& s)
    {
        smooth[kInput].target     = fromDb(s.inputDb);
        smooth[kGain].target      = s.gain;
        smooth[kScream].target    = clampf(s.scream, 0.f, 1.f);
        smooth[kThreshold].target = fromDb(s.thresholdDb);
        smooth[kVolume].target    = s.volume;
        smooth[kOutput].target    = fromDb(s.outputDb);
        smooth[kBoostGain].target = s.boostGain;
        smooth[kBoost].target     = s.boost ? 1.f : 0.f;
        smooth[kGate].target      = s.gate ? 1.f : 0.f;
        smooth[kComp].target      = s.comp ? 1.f : 0.f;
        smooth[kBass].target      = s.bassDb;
        smooth[kMid].target       = s.midDb;
        smooth[kTreble].target    = s.trebleDb;
        smooth[kPresence].target  = (s.presence - .5f) * 10.f;
        smooth[kDepth].target     = (s.depth - .5f) * 10.f;
        smooth[kBite].target      = s.bite ? 1.f : 0.f;
        smooth[kContour].target   = s.contour ? 1.f : 0.f;
        // Without a usable file the IR setting plays the original cabinet.
        const int cabinet = s.cabinet == kCabIr && !ir.loaded() ? (int)kCabOriginal : s.cabinet;
        smooth[kCabMix].target    = cabinet == kCabOriginal ? 1.f : 0.f;
        smooth[kIrMix].target     = cabinet == kCabIr ? 1.f : 0.f;
        smooth[kNoCabMix].target  = cabinet == kCabOff ? 1.f : 0.f;
        smooth[kIrLevel].target   = fromDb(s.irDb);
    }

    // Loads a cabinet impulse response. Not for the audio thread.
    void loadIr(const char* path, double sampleRate) { ir.load(path, sampleRate, cabinetLevel(sampleRate)); }
    bool irLoaded() const { return ir.loaded(); }

    void run(const float* in, float* out, int n)
    {
        while (n > 0) {
            // The tone controls update every 32 samples, so never straddle an update.
            int m = kChunk - phase;
            if (m > n) m = n;
            chunk(in, out, m);
            phase = (phase + m) % kChunk;
            in += m; out += m; n -= m;
        }
    }

    // Read-only levels for the meters. The peaks reset when taken.
    float takeInputPeak()         { const float p = trimmedPeak; trimmedPeak = 0.f; return p; }
    float takeRawOutputPeak()     { const float p = rawPeak; rawPeak = 0.f; return p; }
    float gateOpening() const     { return gate.opening(); }
    float gainReductionDb() const { return smooth[kComp].v > 0.f ? compressor.gainReductionDb() : 0.f; }

private:
    // The seven tone controls come first: the EQ update watches exactly those.
    enum Control { kBass, kMid, kTreble, kContour, kBite, kPresence, kDepth, kEqControls,
                   kInput = kEqControls, kGain, kScream, kThreshold, kVolume, kOutput,
                   kBoostGain, kBoost, kGate, kComp,
                   kCabMix, kIrMix, kNoCabMix, kIrLevel, kControls };
    // Filters at the oversampled rate, and at the host rate in processing order.
    enum { kScreamLow, kScreamMid, kScreamEdge, kTight, kPreShape, kBoostCut, kInter1, kInter2,
           kStageLow, kDepthShelf, kPresenceShelf, kFastFilters };
    enum { kPostDc, kBassShelf, kMidPeak, kTrebleShelf, kBitePeak, kDistShape, kForward, kFizz,
           kCabHigh, kCabBody, kCabMid, kCabRes, kCabNotch, kCabEdge, kCabAttack, kCabLow1, kCabLow2,
           kToneLow, kToneWarm, kToneEdge, kPostFilters, kInputDc = kPostFilters, kHostFilters };

    void setFixedFilters()
    {
        fast[kScreamLow].set(Filter::LowShelf, fastRate, 230., .707, -11.);
        fast[kScreamMid].set(Filter::Peak, fastRate, 850., .85, 5.5);
        fast[kScreamEdge].set(Filter::Peak, fastRate, 2400., .85, 2.5);
        fast[kTight].set(Filter::LowShelf, fastRate, 145., .707, -10.);
        fast[kPreShape].set(Filter::Peak, fastRate, 850., .75, 3.);
        fast[kBoostCut].set(Filter::LowShelf, fastRate, 280., .707, -9.);
        fast[kInter1].set(Filter::HighPass, fastRate, 62.);
        fast[kInter2].set(Filter::LowShelf, fastRate, 240., .707, -5.);
        fast[kStageLow].set(Filter::LowPass, fastRate, 10500.);

        host[kInputDc].set(Filter::HighPass, rate, 29.);
        host[kPostDc].set(Filter::HighPass, rate, 28.);
        host[kDistShape].set(Filter::Peak, rate, 900., .8, -4.5);
        setCabinet(host, rate);
        host[kToneLow].set(Filter::LowShelf, rate, 210., .707, 4.5);
        host[kToneWarm].set(Filter::HighShelf, rate, 5800., .707, -2.);
        host[kToneEdge].set(Filter::Peak, rate, 3600., 1.6, -2.5);
    }

    // The original's analytical cabinet voicing; there is no impulse response in it.
    static void setCabinet(Filter* host, double rate)
    {
        host[kCabHigh].set(Filter::HighPass, rate, 78., .78);
        host[kCabBody].set(Filter::Peak, rate, 135., 1.05, 12.);
        host[kCabMid].set(Filter::Peak, rate, 340., 1., -3.8);
        host[kCabRes].set(Filter::Peak, rate, 830., 1.05, .5);
        host[kCabAttack].set(Filter::Peak, rate, 2300., .85, .5);
        host[kCabNotch].set(Filter::Peak, rate, 4200., 2., -.6);
        host[kCabEdge].set(Filter::Peak, rate, 3650., 1.25, 2.6);
        host[kCabLow1].set(Filter::LowPass, rate, 6100., .74);
        host[kCabLow2].set(Filter::LowPass, rate, 6500., .71);
    }

    // Loudness of that cabinet, for impulse responses to match.
    static double cabinetLevel(double rate)
    {
        Filter cab[kHostFilters];
        setCabinet(cab, rate);
        Impulse h(1024);
        h[0] = 1.f;
        for (int f = kCabHigh; f <= kCabLow2; ++f) { cab[f].clear(); cab[f].run(h.data(), (int)h.size()); }
        return guitarLevel(h, rate);
    }

    void updateTone()
    {
        bool moved = false;
        for (int i = 0; i < kEqControls; ++i) {
            moved = moved || eqSeen[i] != smooth[i].v;
            eqSeen[i] = smooth[i].v;
        }
        if (!moved) return;
        const double bass = smooth[kBass].v, mid = smooth[kMid].v, treble = smooth[kTreble].v;
        const double contour = smooth[kContour].v, bite = smooth[kBite].v, presence = smooth[kPresence].v;
        const double brightTreble = treble > 0. ? treble : 0., brightPresence = presence > 0. ? presence : 0.;
        // Treble, Bite and Presence share one budget so they cannot stack into harshness.
        const double budget = 1. / (1. + brightTreble / 12.);
        const double presenceDb = presence > 0. ? presence * budget : presence;

        host[kBassShelf].set(Filter::LowShelf, rate, 145., .707, bass);
        host[kMidPeak].set(Filter::Peak, rate, 1000., .78, mid);
        host[kTrebleShelf].set(Filter::HighShelf, rate, 2500. + 1500. * contour, .707, treble);
        host[kBitePeak].set(Filter::Peak, rate, 2200. - 700. * contour, .85, 3.5 * bite * budget);
        host[kForward].set(Filter::Peak, rate, 2500. + 500. * contour, 1.2, 2.5 * brightTreble / 16. + 3. * brightPresence / 5.);
        host[kFizz].set(Filter::HighShelf, rate, 5900., .707, -3. * brightTreble / 16.);
        const double shelfRate = kLite ? rate : fastRate;
        fast[kPresenceShelf].set(Filter::HighShelf, shelfRate, 3300., .707, presenceDb * .8);
        fast[kDepthShelf].set(Filter::LowShelf, shelfRate, 100., .707, smooth[kDepth].v * .8);
    }

    // One tube stage: x = tanh(x * drive + bias) - tanh(bias).
    static Vec4 tube(Vec4 x, float drive, float bias, float offset) { return tanh4(x * drive + bias) - offset; }

    static void tubeStage(float* w, int n, const float* drive, float bias)
    {
        const float offset = std::tanh(bias);
        for (int i = 0; i < n; ++i, w += kOver) {
            for (int k = 0; k < kOver; k += 4) store(w + k, tube(load(w + k), drive[i], bias, offset));
        }
    }

    // A side path that is driven and then mixed over the clean signal (Scream, Boost).
    static void blendStage(float* w, const float* side, int n, const float* drive, float bias, float level, const float* mix)
    {
        const float offset = std::tanh(bias);
        for (int i = 0; i < n; ++i) {
            for (int k = 0; k < kVecs; ++k, w += 4, side += 4) {
                const Vec4 clean = load(w);
                store(w, clean + (tube(load(side), drive[i], bias, offset) * level - clean) * mix[i]);
            }
        }
    }

    // Per-sample gains that follow a control through a dB curve, recomputed only when it moves.
    static void driveCurve(const float* control, float* gain, int n, float& last, float& held, float base, float span)
    {
        for (int i = 0; i < n; ++i) {
            if (control[i] != last) { last = control[i]; held = fromDb(base + span * last); }
            gain[i] = held;
        }
    }

    void distort(float* w, int n)
    {
        const int m = n * kOver;
        float control[kChunk], mix[kChunk], drive[kChunk], drive2[kChunk], drive3[kChunk];
        float* const side = scratch;

        if (smooth[kScream].v > 0.f || !smooth[kScream].settled()) {
            smooth[kScream].fill(mix, n);
            driveCurve(mix, drive, n, lastScream, screamDrive, 0.f, 12.f);
            std::memcpy(side, w, m * sizeof(float));
            Filter::chain(fast, kScreamLow, kScreamEdge, side, m);
            blendStage(w, side, n, drive, .025f, 1.f, mix);
        }
        Filter::chain(fast, kTight, kPreShape, w, m);

        smooth[kBoostGain].fill(control, n);
        if (smooth[kBoost].v > 0.f || !smooth[kBoost].settled()) {
            smooth[kBoost].fill(mix, n);
            driveCurve(control, drive, n, lastBoost, boostDrive, 4.f, 18.f);
            std::memcpy(side, w, m * sizeof(float));
            fast[kBoostCut].run(side, m);
            blendStage(w, side, n, drive, .04f, .95f, mix);
        }

        for (int i = 0; i < n; ++i) {
            const float g = gainNow[i];
            if (g != lastGain) {
                lastGain = g;
                stageDrive[0] = fromDb(6.f + 30.f * g);
                stageDrive[1] = fromDb(20.f * g);
                stageDrive[2] = fromDb(-1.f + 13.f * g);
            }
            drive[i] = stageDrive[0]; drive2[i] = stageDrive[1]; drive3[i] = stageDrive[2];
        }
        tubeStage(w, n, drive, .075f);
        fast[kInter1].run(w, m);
        tubeStage(w, n, drive2, .14f);
        fast[kInter2].run(w, m);
        tubeStage(w, n, drive3, -.09f);
        Filter::chain(fast, kStageLow, kLite ? kStageLow : kPresenceShelf, w, m);
    }

    // Static, setting-dependent headroom plus the output trims, in dB.
    float outputGainDb(float volume) const
    {
        const float bass = smooth[kBass].v, mid = smooth[kMid].v, treble = smooth[kTreble].v;
        const float forward = 2.5f * maxf(0.f, treble) / 16.f + 3.f * maxf(0.f, smooth[kPresence].v) / 5.f;
        const float noCab = smooth[kNoCabMix].v;
        const float trim = (1.f - noCab) * (2.7f + forward * .65f)
                         + noCab * (forward * .2f + .6f * maxf(maxf(0.f, bass), maxf(mid, treble)));
        return -21.f + 25.f * volume - (12.f * maxf(0.f, volume - .5f) + 3.f + trim);
    }

    // Everything after the distortion: tone stack, cabinet and final voicing.
    void finish(float* x, int n)
    {
        if (smooth[kCabMix].v == 1.f && smooth[kCabMix].settled()) {
            Filter::chain(host, 0, kPostFilters - 1, x, n);
            ir.rest();
            smooth[kIrLevel].snap();
            return;
        }
        Filter::chain(host, 0, kFizz, x, n);

        float mix[kChunk], level[kChunk], wet[kChunk], total[kChunk];
        smooth[kNoCabMix].fill(mix, n);
        for (int i = 0; i < n; ++i) total[i] = x[i] * mix[i];

        if (smooth[kCabMix].v > 0.f || !smooth[kCabMix].settled()) {
            smooth[kCabMix].fill(mix, n);
            std::memcpy(wet, x, n * sizeof(float));
            Filter::chain(host, kCabHigh, kCabLow2, wet, n);
            for (int i = 0; i < n; ++i) total[i] += wet[i] * mix[i];
        }
        else for (int f = kCabHigh; f <= kCabLow2; ++f) host[f].clear();

        smooth[kIrLevel].fill(level, n);
        if (smooth[kIrMix].v > 0.f || !smooth[kIrMix].settled()) {
            smooth[kIrMix].fill(mix, n);
            std::memcpy(wet, x, n * sizeof(float));
            ir.run(wet, n);
            for (int i = 0; i < n; ++i) total[i] += wet[i] * mix[i] * level[i];
        }
        else ir.rest();

        std::memcpy(x, total, n * sizeof(float));
        Filter::chain(host, kToneLow, kToneEdge, x, n);
    }

    void chunk(const float* in, float* out, int n)
    {
        float a[kChunk] = {}, x[kChunk], key[kChunk], inGain[kChunk], pre[kChunk], post[kChunk], comp[kChunk], gateMix[kChunk];

        for (int c = 0; c < kEqControls; ++c) smooth[c].advance(n);
        if (phase == 0) updateTone();
        smooth[kInput].fill(inGain, n);
        smooth[kGain].fill(gainNow, n);

        // Input: fizz control, trim, DC filter, gate.
        for (int i = 0; i < n; ++i) a[i] = InputConditioner::amount(gainNow[i], smooth[kTreble].v, inGain[i]);
        conditioner.run(in, a, key, x, n);
        for (int i = 0; i < n; ++i) {
            key[i] *= inGain[i]; x[i] *= inGain[i];
        }
        trimmedPeak = maxf(trimmedPeak, peakOf(key, n));
        host[kInputDc].run(x, n);
        smooth[kThreshold].fill(a, n);
        gate.run(key, a, pre, post, n);
        smooth[kGate].fill(gateMix, n);
        for (int i = 0; i < n; ++i) x[i] *= 1.f + gateMix[i] * (pre[i] - 1.f);

        const bool compOn = smooth[kComp].v > 0.f || !smooth[kComp].settled();
        if (compOn) {
            smooth[kComp].fill(comp, n);
            compressor.runInput(x, comp, n);
        }

        // Amp: 8x oversampled distortion, then the linear part.
        distort(oversampler.interpolate(x, n), n);
        oversampler.decimate(out, n);
        if (kLite) Filter::chain(fast, kDepthShelf, kPresenceShelf, out, n);   // nearly the same at this rate
        finish(out, n);
        for (int i = 0; i < n; ++i) out[i] *= 1.f + gateMix[i] * (post[i] - 1.f);
        if (compOn) compressor.runBus(out, comp, n);
        else compressor.clear();

        // Output: volume and trims, then the limiter.
        smooth[kVolume].fill(a, n);
        smooth[kOutput].fill(x, n);
        for (int i = 0; i < n; ++i) {
            const float dB = outputGainDb(a[i]);
            if (dB != lastTrim) { lastTrim = dB; outputDrive = fromDb(dB) * .65f; }
            out[i] *= outputDrive * x[i];
        }
        rawPeak = maxf(rawPeak, peakOf(out, n));
        limiter.run(out, n);
    }

    double rate, fastRate;
    Smooth smooth[kControls];
    InputConditioner conditioner;
    Oversampler oversampler;
    Gate gate;
    StudioCompressor compressor;
    Limiter limiter;
    IrCab ir;
    Filter fast[kFastFilters], host[kHostFilters];
    float scratch[kChunk * kOver], gainNow[kChunk];
    float eqSeen[kEqControls];
    float lastGain, lastScream, lastBoost, lastTrim;
    float stageDrive[3], screamDrive, boostDrive, outputDrive;
    float rawPeak, trimmedPeak;
    int phase;
};

} // namespace slam
