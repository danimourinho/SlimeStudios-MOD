// Lil Slam2 for MOD - chromatic tuner.
// The original's detector (Source/PlusTuner.h: YIN difference function at 12 kHz)
// ran on the desktop's UI thread. A MOD plug-in has no such thread, so here the
// search is spread over the audio blocks: a few lags at a time, never a spike.
// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Simd.hpp"

namespace slam {

class Tuner {
public:
    void prepare(double sampleRate)
    {
        decimation = (int)(sampleRate / 12000. + .5);
        if (decimation < 1) decimation = 1;
        rate = (float)(sampleRate / decimation);
        shortest = (int)(rate / 1200.f); if (shortest < 2) shortest = 2;
        longest = (int)(rate / 38.f);    if (longest > kMaxLag - 2) longest = kMaxLag - 2;
        window = (kFrame - longest - 1) & ~3;
        filled = ticks = 0; acc = 0.f; lag = 0; hz = 0.f;
        std::memset(capture, 0, sizeof capture);
    }

    // Feeds n samples and does a bounded share of the search. Returns Hz, or 0 with no clear note.
    float run(const float* x, int n)
    {
        for (int i = 0; i < n; ++i) {
            acc += x[i];
            if (++ticks < decimation) continue;
            if (filled < kFrame) capture[filled++] = acc / (float)decimation;
            acc = 0.f; ticks = 0;
        }
        if (lag == 0 && filled == kFrame) begin();
        // A frame takes kFrame decimated samples to capture; finish its search in half of that.
        budget += n * 2 * (longest + 1);
        const int perLag = kFrame * decimation;
        while (budget >= perLag) {
            budget -= perLag;
            if (lag > 0) step();
        }
        return hz;
    }

private:
    static const int kFrame = 2304, kMaxLag = 512;

    void begin()
    {
        float mean = 0.f, power = 0.f;
        for (int i = 0; i < kFrame; ++i) mean += capture[i];
        mean /= (float)kFrame;
        for (int i = 0; i < kFrame; ++i) { frame[i] = capture[i] - mean; power += frame[i] * frame[i]; }
        filled = 0;
        if (power / (float)kFrame < 1e-8f) { hz = 0.f; return; }
        lag = 1; running = 0.f; d[0] = 1.f;
    }

    void step()
    {
        Vec4 acc4 = splat(0.f);
        for (int i = 0; i < window; i += 4) {
            const Vec4 diff = load(frame + i) - load(frame + i + lag);
            acc4 += diff * diff;
        }
        const float v = sum(acc4);
        running += v;
        d[lag] = running > 1e-20f ? v * (float)lag / running : 1.f;
        if (++lag > longest + 1) { finish(); lag = 0; }
    }

    void finish()
    {
        hz = 0.f;
        for (int j = shortest; j <= longest; ++j) {
            if (d[j] >= .14f) continue;
            while (j < longest && d[j + 1] < d[j]) ++j;
            const float a = d[j - 1], b = d[j], c = d[j + 1], curve = a - 2.f * b + c;
            const float shift = std::fabs(curve) > 1e-12f ? clampf(.5f * (a - c) / curve, -.5f, .5f) : 0.f;
            hz = rate / ((float)j + shift);
            return;
        }
    }

    float capture[kFrame], frame[kFrame], d[kMaxLag];
    float rate, acc, running, hz;
    int decimation, shortest, longest, window, filled, ticks, lag, budget = 0;
};

} // namespace slam
