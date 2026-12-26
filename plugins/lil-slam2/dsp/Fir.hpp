// Lil Slam2 for MOD - the engine's two linear-phase filters.
// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Simd.hpp"

namespace slam {

static const int kChunk = 32;        // host samples processed together (one EQ update)

// The LITE plug-in (SLAM_LITE) oversamples 4x with shorter filters, which roll
// off earlier above 13 kHz, where the cabinet lets nothing through. 2x would be
// cheaper still, but puts false notes 17 dB below a high lead note.
#ifdef SLAM_LITE
static const bool kLite = true;
static const int kOver = 4, kPhaseTaps = 16, kConditionerDelay = 32;
#else
static const bool kLite = false;
static const int kOver = 8, kPhaseTaps = 32, kConditionerDelay = 64;
#endif
static const int kVecs = kOver / 4;  // vectors per host sample at the oversampled rate

inline double blackmanSinc(int i, int size, double fc)
{
    const double pi = 3.14159265358979323846, k = i - (size - 1) / 2.;
    const double sinc = k == 0. ? 2. * fc : std::sin(2. * pi * fc * k) / (pi * k);
    return sinc * (.42 - .5 * std::cos(2. * pi * i / (size - 1)) + .08 * std::cos(4. * pi * i / (size - 1)));
}

// Interpolation and decimation around the distortion: the original's
// 257-tap Blackman-windowed sinc (65 taps in LITE). Its two end taps are exactly
// zero, which leaves a whole number of vectors in each phase and in the decimator.
class Oversampler {
public:
    static const int kTaps = kPhaseTaps * kOver + 1, kLatency = kPhaseTaps;

    void prepare()
    {
        double h[kTaps], total = 0.;
        for (int i = 0; i < kTaps; ++i) total += h[i] = blackmanSinc(i, kTaps, .445 / kOver);
        for (int t = 0; t < kPhaseTaps; ++t)
            for (int p = 0; p < kOver; ++p)
                up[t][p / 4][p % 4] = (float)(h[t * kOver + p] / total * kOver);
        for (int i = 0; i < kTaps - 1; ++i) down[i / 4][i % 4] = (float)(h[i + 1] / total);
        clear();
    }
    void clear() { std::memset(host, 0, sizeof host); std::memset(fast, 0, sizeof fast); }

    // n host samples in, kOver * n out. The result is written in place in this object's
    // decimator buffer; process it there, then call decimate().
    float* interpolate(const float* x, int n)
    {
        std::memcpy(host + kPhaseTaps - 1, x, n * sizeof(float));
        float* const out = fast + kTaps - 1;
        for (int i = 0; i < n; ++i) {
            const float* s = host + kPhaseTaps - 1 + i;
            Vec4 a[kVecs], c[kVecs];
            for (int k = 0; k < kVecs; ++k) a[k] = c[k] = splat(0.f);
            for (int t = 0; t < kPhaseTaps; t += 4, s -= 4) {
                const Vec4 v = load(s - 3);
                for (int k = 0; k < kVecs; ++k) {
                    a[k] = madd<3>(a[k], up[t][k], v);
                    c[k] = madd<2>(c[k], up[t + 1][k], v);
                    a[k] = madd<1>(a[k], up[t + 2][k], v);
                    c[k] = madd<0>(c[k], up[t + 3][k], v);
                }
            }
            for (int k = 0; k < kVecs; ++k) store(out + i * kOver + k * 4, a[k] + c[k]);
        }
        std::memmove(host, host + n, (kPhaseTaps - 1) * sizeof(float));
        return out;
    }

    void decimate(float* y, int n)
    {
        // The original reads its decimator at each frame's first sub-sample.
        for (int i = 0; i < n; ++i) {
            const float* s = fast + i * kOver + 1;
            Vec4 a = splat(0.f), b = a, c = a, d = a;
            for (int t = 0; t < (kTaps - 1) / 4; t += 4, s += 16) {
                a += down[t] * load(s);         b += down[t + 1] * load(s + 4);
                c += down[t + 2] * load(s + 8); d += down[t + 3] * load(s + 12);
            }
            y[i] = sum((a + b) + (c + d));
        }
        std::memmove(fast, fast + n * kOver, (kTaps - 1) * sizeof(float));
    }

private:
    Vec4 up[kPhaseTaps][kVecs], down[(kTaps - 1) / 4];
    float host[kPhaseTaps - 1 + kChunk];
    float fast[kTaps - 1 + kChunk * kOver];
};

// Smooths fizz off the input at extreme gain. The delay is constant, so the
// amount can follow the controls without moving the signal in time.
class InputConditioner {
public:
    static const int kDelay = kConditionerDelay;

    void prepare(double rate)
    {
        const double cutoff = rate * .026 > 4200. ? rate * .026 : 4200.;
        double h[kSize], total = 0.;
        for (int i = 0; i < kSize; ++i) total += h[i] = blackmanSinc(i, kSize, cutoff / rate);
        for (int i = 0; i < kDelay; ++i) taps[i / 4][i % 4] = (float)(h[i] / total);
        centre = (float)(h[kDelay] / total);
        clear();
    }
    void clear() { std::memset(history, 0, sizeof history); }

    static float amount(float gain, float trebleDb, float inputGain)
    {
        const float highGain = clampf((gain - .75f) * 4.f, 0.f, 1.f);
        const float demand = maxf(clampf((trebleDb - 4.f) * .125f, 0.f, 1.f), clampf((inputGain - 1.f) / 1.5f, 0.f, 1.f));
        return .94f * highGain * demand;
    }

    void run(const float* x, const float* mix, float* delayed, float* filtered, int n)
    {
        std::memcpy(history + kSize - 1, x, n * sizeof(float));
        // Four samples at a time. The last group may run past n; every buffer has room for that.
        for (int i = 0; i < n; i += 4) {
            const float* s = history + i;
            const Vec4 dry = load(s + kDelay);
            store(delayed + i, dry);
            store(filtered + i, dry);
            if (mix[i] <= 0.f && mix[i + 3] <= 0.f) continue;
            Vec4 a = splat(0.f), b = a, c = a, d = a;
            for (int t = 0; t < kDelay; t += 4) {    // symmetric taps
                a = madd<0>(a, load(s + t)     + load(s + kSize - 1 - t), taps[t / 4]);
                b = madd<1>(b, load(s + t + 1) + load(s + kSize - 2 - t), taps[t / 4]);
                c = madd<2>(c, load(s + t + 2) + load(s + kSize - 3 - t), taps[t / 4]);
                d = madd<3>(d, load(s + t + 3) + load(s + kSize - 4 - t), taps[t / 4]);
            }
            store(filtered + i, dry + load(mix + i) * (dry * centre + (a + b) + (c + d) - dry));
        }
        std::memmove(history, history + n, (kSize - 1) * sizeof(float));
    }

private:
    static const int kSize = 2 * kDelay + 1;
    Vec4 taps[kDelay / 4];
    float centre;
    float history[kSize - 1 + kChunk];
};

} // namespace slam
