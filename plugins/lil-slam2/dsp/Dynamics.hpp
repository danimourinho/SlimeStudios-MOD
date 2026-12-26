// Lil Slam2 for MOD - gate, studio compressor and output limiter.
// Behaviour and constants follow the original Source/Engine.h.
// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Filter.hpp"
#include "Fir.hpp"

namespace slam {

// A control smoothed with a 15 ms one-pole. fill() writes one value per sample.
struct Smooth {
    float v, target, k;

    void prepare(double rate)  { k = onePole(rate, .015); }
    void snap()                { v = target; }
    bool settled() const       { return v == target; }

    void fill(float* out, int n)
    {
        if (settled()) { for (int i = 0; i < n; ++i) out[i] = v; return; }
        for (int i = 0; i < n; ++i) out[i] = v += (target - v) * k;
        land();
    }
    void advance(int n)
    {
        if (settled()) return;
        for (int i = 0; i < n; ++i) v += (target - v) * k;
        land();
    }
private:
    // In float a one-pole stalls just short of its target, so finish the last step.
    void land() { if (std::fabs(target - v) <= 1e-5f * (1.f + std::fabs(target))) v = target; }
};

// Noise gate keyed from the trimmed input. One latch drives two envelopes: one
// ahead of the distortion, and one after it that clears the amp's own noise.
class Gate {
public:
    void prepare(double rate, bool startClosed)
    {
        envFall = 1.f - onePole(rate, .060);
        preOpen = onePole(rate, .0008);   preClose = onePole(rate, .065);
        postOpen = onePole(rate, .00065); postClose = onePole(rate, .045);
        holdSamples = (int)(.080 * rate);
        env = 0.f; hold = 0; open = false;
        pre = post = startClosed ? 0.f : 1.f;
    }

    // Writes the two gains for each sample of the key signal.
    void run(const float* key, const float* threshold, float* preGain, float* postGain, int n)
    {
        for (int i = 0; i < n; ++i) {
            env = maxf(std::fabs(key[i]), env * envFall);
            if (env >= threshold[i])                       { open = true; hold = holdSamples; }
            else if (hold > 0)                             --hold;
            else if (env < threshold[i] * .39810717f)      open = false;    // 8 dB hysteresis
            const float t = open ? 1.f : 0.f;
            pre  += (t - pre)  * (open ? preOpen  : preClose);
            post += (t - post) * (open ? postOpen : postClose);
            preGain[i] = pre;
            postGain[i] = post;
        }
        if (open && post > 1.f - 1e-6f) post = 1.f;
        if (!open && post < 1e-9f) post = 0.f;
        if (!open && pre < 1e-9f) pre = 0.f;
    }
    float opening() const { return pre; }

private:
    float env, envFall, pre, post, preOpen, preClose, postOpen, postClose;
    int hold, holdSamples;
    bool open;
};

// A gain that is worked out every kGainStep samples and glides in between.
static const int kGainStep = kLite ? 8 : 1;
struct Glide {
    float v, step;
    void set(float x)   { v = x; step = 0.f; }
    void aim(float x)   { step = (x - v) * (1.f / kGainStep); }
    float next()        { return v += step; }
};

// Studio Comp: a gentle input leveller before the amp and a bus compressor after it.
class StudioCompressor {
public:
    void prepare(double rate)
    {
        inAttack = onePole(rate, .014);  inRelease = onePole(rate, .120);
        rmsK = onePole(rate, .010);      busAttack = onePole(rate, .011);
        fastRelease = onePole(rate, .048); slowRelease = onePole(rate, .175);
        programK = onePole(rate, .085);
        sidechain.set(Filter::HighPass, rate, 125.);
        clear();
    }
    void clear()
    {
        sidechain.clear();
        inEnv = rmsSq = rms = fastEnv = slowEnv = program = reductionDb = gr = 0.f;
        inGain.set(1.f); busGain.set(1.f);
        inTick = busTick = 0;
    }

    void runInput(float* x, const float* mix, int n)
    {
        for (int i = 0; i < n; ++i) {
            const float a = std::fabs(x[i]);
            inEnv += (a - inEnv) * (a > inEnv ? inAttack : inRelease);
            if (--inTick < 0) {
                inTick = kGainStep - 1;
                inGain.aim(fromDb(1.6f - softKnee(toDb(inEnv), -20.f, 1.f - 1.f / 2.4f)));
            }
            x[i] *= 1.f + (inGain.next() - 1.f) * mix[i];
        }
    }

    void runBus(float* y, const float* mix, int n)
    {
        float side[64];
        std::memcpy(side, y, n * sizeof(float));
        sidechain.run(side, n);
        for (int i = 0; i < n; ++i) {
            const float sc = side[i];
            rmsSq += (sc * sc - rmsSq) * rmsK;
            const bool due = --busTick < 0;
            if (due) { busTick = kGainStep - 1; rms = std::sqrt(maxf(0.f, rmsSq)); }
            const float level = .62f * rms + .38f * std::fabs(sc);
            // Quick recovery on palm mutes, slow on ringing chords.
            program += (rms - program) * programK;
            const float sustain = clampf((program - .18f) * (1.f / .75f), 0.f, 1.f);
            const float release = fastRelease + sustain * (slowRelease - fastRelease);
            fastEnv += (level - fastEnv) * (level > fastEnv ? busAttack : release);
            slowEnv += (level - slowEnv) * (level > slowEnv ? busAttack * .35f : slowRelease);
            if (due) {
                const float knee = softKnee(toDb(maxf(fastEnv, slowEnv * .82f)), -3.5f, 1.f - 1.f / 3.5f);
                gr = knee < 14.f ? knee : 14.f;
                busGain.aim(fromDb(2.6f - gr));
            }
            reductionDb = gr * mix[i];
            y[i] *= 1.f + .82f * (busGain.next() - 1.f) * mix[i];
        }
    }
    float gainReductionDb() const { return reductionDb; }

private:
    // Gain reduction in dB with a 6 dB quadratic knee.
    static float softKnee(float levelDb, float thresholdDb, float slope)
    {
        const float over = levelDb - thresholdDb;
        if (over <= -3.f) return 0.f;
        if (over >= 3.f) return over * slope;
        const float d = over + 3.f;
        return slope * d * d * (1.f / 12.f);
    }
    Filter sidechain;
    Glide inGain, busGain;
    int inTick, busTick;
    float rms, gr;
    float inEnv, inAttack, inRelease, rmsSq, rmsK, fastEnv, slowEnv, busAttack;
    float fastRelease, slowRelease, programK, program, reductionDb;
};

// Zero-latency peak gain control at -0.45 dBFS: 12 ms hold, then a release that
// quickens in real gaps so quiet passages come back up.
class Limiter {
public:
    static float ceiling() { return .95f; }

    void prepare(double rate)
    {
        release = onePole(rate, .090); quietRelease = onePole(rate, .024);
        envFall = (float)std::exp(-1. / (rate * .008));
        holdSamples = (int)(.012 * rate);
        gain = 1.f; env = 0.f; hold = 0;
    }

    void run(float* x, int n)
    {
        // At rest it only has to know that nothing here comes near the ceiling.
        if (gain == 1.f && peakOf(x, n) <= ceiling()) { env = 0.f; hold = 0; return; }
        for (int i = 0; i < n; ++i) {
            const float level = std::fabs(x[i]);
            env = maxf(level, env * envFall);
            const float needed = level > ceiling() ? ceiling() / level : 1.f;
            if (needed < gain) { gain = needed; hold = holdSamples; }
            else if (hold > 0) --hold;
            else if (gain < 1.f) {
                const float quiet = clampf((.18f - env) * (1.f / .12f), 0.f, 1.f);
                gain += (1.f - gain) * (release + quiet * quiet * (quietRelease - release));
                if (gain > needed) gain = needed;
                if (gain > 1.f - 1e-6f) gain = 1.f;
            }
            x[i] *= gain;
        }
    }

private:
    float gain, env, envFall, release, quietRelease;
    int hold, holdSamples;
};

} // namespace slam
