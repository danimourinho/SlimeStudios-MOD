// Lil Slam2 for MOD - a cabinet from an impulse response file.
//
// load() runs outside the audio thread and hands the finished kernel over
// through an atomic pointer. The audio thread fades the old response out, swaps
// pointers and fades in again; the next load() frees the old one.
// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Convolver.hpp"
#include "Filter.hpp"
#include <atomic>

namespace slam {

class IrCab {
public:
    IrCab() : incoming(nullptr), retired(nullptr), kernel(nullptr), fade(0.f), fadeStep(0.f), idle(true) { convolver.clear(); }
    ~IrCab() { delete incoming.load(); delete retired.load(); delete kernel; }

    // Not for the audio thread. `reference` is the level to match (guitarLevel()).
    // An unreadable file, or an empty path, unloads the current response.
    void load(const char* path, double rate, double reference)
    {
        Impulse h;
        WavFile file;
        if (path[0] != '\0' && file.read(path)) {
            trimStart(file.samples);
            h = resample(file.samples, file.rate, rate, Kernel::kMaxTaps);
            trimEnd(h, Kernel::kMaxTaps);
        }
        const double level = guitarLevel(h, rate);
        if (level < 1e-9) h.clear();
        for (float& v : h) v = (float)(v * reference / level);

        delete incoming.exchange(nullptr);           // from here on the audio thread can't swap,
        delete retired.exchange(nullptr);            // so this slot stays empty for the next swap
        incoming.store(new Kernel(h));
    }

    // Audio thread, from here on.
    void prepare(double rate)
    {
        fadeStep = (float)(1. / (.008 * rate));
        swap();
        rest();
    }

    bool loaded() const { return kernel != nullptr && !kernel->empty; }

    // Call while the response is not heard, so that a swap needs no fade.
    void rest()
    {
        if (!idle) convolver.clear();
        idle = true;
        fade = 1.f;
        swap();
    }

    // Replaces x with x through the cabinet.
    void run(float* x, int n)
    {
        idle = false;
        if (fade <= 0.f) swap();
        if (!loaded()) { std::memset(x, 0, n * sizeof(float)); return; }
        float y[kChunk];
        convolver.run(*kernel, x, y, n);
        const float target = incoming.load(std::memory_order_relaxed) != nullptr ? 0.f : 1.f;
        for (int i = 0; i < n; ++i) {
            fade = clampf(target, fade - fadeStep, fade + fadeStep);
            x[i] = y[i] * fade;
        }
    }

private:
    void swap()
    {
        Kernel* const next = incoming.exchange(nullptr);
        if (next == nullptr) return;
        retired.store(kernel);
        kernel = next;
    }

    std::atomic<Kernel*> incoming, retired;
    Kernel* kernel;
    Convolver convolver;
    float fade, fadeStep;
    bool idle;
};

} // namespace slam
