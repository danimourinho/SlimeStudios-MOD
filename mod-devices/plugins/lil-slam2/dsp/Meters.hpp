// Lil Slam2 for MOD - the signal levels that drive the animated face.
// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Simd.hpp"

namespace slam {

// A level with instant attack and an exponential fall, in dB.
struct PeakHold {
    float level;
    void update(float now, float fall) { level = maxf(now, level * fall); }
    // Half-dB steps: each change of an output port is a message to the browser.
    float dB() const
    {
        const float x = toDb(level);
        return x <= -90.f ? -90.f : (x >= 24.f ? 24.f : std::floor(x * 2.f + .5f) * .5f);
    }
};

// Signal energy below 180 Hz, up to 2.2 kHz, and above, taken from the raw
// input. Each lights its own pair of tubes.
class Bands {
public:
    void prepare(double rate)
    {
        lowK = onePole(rate, 1. / (6.283185307 * 180.));
        midK = onePole(rate, 1. / (6.283185307 * 2200.));
        lp = mp = 0.f;
        low.level = mid.level = high.level = 0.f;
    }
    void run(const float* x, int n, float fall)
    {
        float l = 0.f, m = 0.f, h = 0.f;
        for (int i = 0; i < n; ++i) {
            lp += lowK * (x[i] - lp);
            mp += midK * (x[i] - mp);
            l += lp * lp; m += (mp - lp) * (mp - lp); h += (x[i] - mp) * (x[i] - mp);
        }
        const float scale = 1.f / (float)n;
        low.update(std::sqrt(l * scale), fall);
        mid.update(std::sqrt(m * scale), fall);
        high.update(std::sqrt(h * scale), fall);
    }
    PeakHold low, mid, high;
private:
    float lowK, midK, lp, mp;
};

} // namespace slam
