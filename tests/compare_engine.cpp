// Measures the MOD engine against the original one (Slime Studios Source/Engine.h).
//   compare_engine            null test over a grid of settings
//   compare_engine speed      time both engines
// Build: g++ -O2 -ffast-math -I<SlimeStudios>/Source -Iplugins/lil-slam2/dsp tests/compare_engine.cpp
#include <algorithm>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <vector>
#include "original_engine.h"
#include "Engine.hpp"

static double dB(double x) { return 20. * std::log10(x + 1e-12); }

// Plucked, palm-muted low notes with gaps, peaking near -14 dBFS like a hot pickup.
static std::vector<float> guitar(double rate, double seconds)
{
    std::vector<float> x((size_t)(rate * seconds));
    static const double notes[] = { 69.3, 82.4, 138.6, 61.7, 329.6, 110. };
    for (size_t i = 0; i < x.size(); ++i) {
        const double t = i / rate, beat = std::fmod(t, .5);
        const double f = notes[(int)(t / .5) % 6];
        double v = 0.;
        for (int h = 1; h <= 14; ++h)
            v += std::sin(2. * M_PI * f * h * t + h * h) / h * std::exp(-beat * (3. + h * 1.6));
        x[i] = (float)(.075 * v * (1. - std::exp(-beat * 600.)));
        if (std::fmod(t, 3.) > 2.5) x[i] = 0.f;
    }
    return x;
}

struct Case { const char* name; slam::Settings s; };

static death::Settings original(const slam::Settings& s)
{
    death::Settings o;
    o.input = s.inputDb; o.gain = s.gain; o.scream = s.scream; o.gateThreshold = s.thresholdDb;
    o.bass = s.bassDb; o.mid = s.midDb; o.treble = s.trebleDb; o.presence = s.presence; o.depth = s.depth;
    o.volume = s.volume; o.output = s.outputDb; o.boostGain = s.boostGain;
    o.boost = s.boost; o.bite = s.bite; o.gate = s.gate; o.contour = s.contour; o.comp = s.comp;
    o.preamp = false; o.cab = true;      // as Source/Plugin.cpp forces them
    return o;
}

int main(int argc, char** argv)
{
    //                    input gain scr  thr  bass mid treb pres vol  out  bstG dep  boost bite  gate  cont  comp
    const slam::Settings d = { 0, .9f, .6f, -60, 4, -4, 5, .8f, .85f, -18, .65f, .45f, 0, slam::kCabOriginal, true, true, true, false, false };
    std::vector<Case> cases;
    Case c = { "defaults", d }; cases.push_back(c);
    c.name = "studio comp"; c.s = d; c.s.comp = true; cases.push_back(c);
    c.name = "low gain, no boost"; c.s = d; c.s.gain = .1f; c.s.scream = 0; c.s.boost = c.s.bite = false; cases.push_back(c);
    c.name = "everything up"; c.s = d; c.s.inputDb = 18; c.s.gain = c.s.scream = c.s.presence = c.s.boostGain = c.s.depth = 1; c.s.trebleDb = c.s.bassDb = c.s.midDb = 16; c.s.contour = true; cases.push_back(c);
    c.name = "everything down"; c.s = d; c.s.inputDb = -12; c.s.gain = c.s.scream = c.s.presence = c.s.boostGain = c.s.depth = 0; c.s.trebleDb = c.s.bassDb = c.s.midDb = -16; c.s.gate = false; cases.push_back(c);
    c.name = "into the limiter"; c.s = d; c.s.volume = 1; c.s.outputDb = 6; cases.push_back(c);
    c.name = "gate chattering"; c.s = d; c.s.thresholdDb = -28; cases.push_back(c);

    static death::Engine a;
    static slam::Engine b;
    if (argc > 1) {
        const std::vector<float> x = guitar(48000, 10);
        std::vector<float> y(x.size());
        double t[2];
        for (int which = 0; which < 2; ++which) {
            a.prepare(48000, original(d), true); b.prepare(48000, d);
            const std::chrono::steady_clock::time_point t0 = std::chrono::steady_clock::now();
            if (which == 0) for (size_t i = 0; i < x.size(); ++i) y[i] = (float)a.run(x[i]);
            else for (size_t i = 0; i + 128 <= x.size(); i += 128) b.run(&x[i], &y[i], 128);
            t[which] = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count() * 10.;
        }
        std::printf("one core, realtime share: original %.2f%%  MOD port %.2f%%  (%.1fx faster)\n", t[0], t[1], t[0] / t[1]);
        return 0;
    }

    bool ok = true;
    const double rates[] = { 48000, 44100, 96000 };
    for (int r = 0; r < 3; ++r) {
        const std::vector<float> x = guitar(rates[r], 6);
        for (size_t k = 0; k < cases.size(); ++k) {
            std::vector<float> y(x.size());
            a.prepare(rates[r], original(cases[k].s), true);
            b.prepare(rates[r], cases[k].s);
            double sig = 0, err = 0;
            // Uneven blocks, so chunk boundaries are covered too.
            for (size_t i = 0, n; i < x.size(); i += n) {
                n = std::min<size_t>(x.size() - i, 1 + (i * 7919) % 200);
                b.run(&x[i], &y[i], (int)n);
            }
            for (size_t i = 0; i < x.size(); ++i) {
                const double o = a.run(x[i]);
                sig += o * o; err += (o - y[i]) * (o - y[i]);
            }
            const double null = dB(std::sqrt(err / sig));
            const bool pass = null < -50.;
            ok = ok && pass;
            std::printf("%s %6.0f Hz  %-20s difference %6.1f dB below the signal, level %6.1f dBFS\n",
                        pass ? "ok  " : "FAIL", rates[r], cases[k].name, -null, dB(std::sqrt(sig / x.size())));
        }
    }
    return ok ? 0 : 1;
}
