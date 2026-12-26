// Lil Slam2 for MOD - reads a cabinet impulse response from a WAV file and makes
// it fit: host sample rate, no dead time in front, sensible length, and as loud
// as the built-in cabinet. Runs in the host's worker thread, never in run().
// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <vector>

namespace slam {

typedef std::vector<float> Impulse;

class WavFile {
public:
    double rate = 0.;
    Impulse samples;                 // the first channel

    bool read(const char* path)
    {
        FILE* const f = std::fopen(path, "rb");
        if (f == nullptr) return false;
        const bool ok = parse(f);
        std::fclose(f);
        return ok;
    }

private:
    static const uint32_t kMaxFrames = 192000;       // no cabinet rings for longer than that

    static uint32_t u16(const uint8_t* p) { return p[0] | p[1] << 8; }
    static uint32_t u32(const uint8_t* p) { return u16(p) | u16(p + 2) << 16; }

    bool parse(FILE* f)
    {
        uint8_t head[12], fmt[40] = {};
        if (std::fread(head, 1, 12, f) != 12 || std::memcmp(head, "RIFF", 4) != 0 || std::memcmp(head + 8, "WAVE", 4) != 0)
            return false;
        bool haveFormat = false;
        while (std::fread(head, 1, 8, f) == 8) {
            const uint32_t size = u32(head + 4);
            if (std::memcmp(head, "data", 4) == 0) return haveFormat && decode(f, fmt, size);
            uint32_t used = 0;
            if (std::memcmp(head, "fmt ", 4) == 0 && size >= 16) {
                used = size < sizeof fmt ? size : (uint32_t)sizeof fmt;
                if (std::fread(fmt, 1, used, f) != used) return false;
                haveFormat = true;
            }
            if (std::fseek(f, (long)(size - used + (size & 1)), SEEK_CUR) != 0) return false;
        }
        return false;
    }

    bool decode(FILE* f, const uint8_t* fmt, uint32_t size)
    {
        uint32_t type = u16(fmt);
        const uint32_t channels = u16(fmt + 2), bits = u16(fmt + 14), bytes = bits / 8, frame = channels * bytes;
        if (type == 0xFFFE) type = u16(fmt + 24);    // WAVE_FORMAT_EXTENSIBLE keeps the real type here
        rate = u32(fmt + 4);
        const bool pcm = type == 1 && (bits == 16 || bits == 24 || bits == 32);
        const bool real = type == 3 && (bits == 32 || bits == 64);
        if (!(pcm || real) || channels == 0 || channels > 64 || rate < 8000. || rate > 768000.) return false;

        uint32_t frames = size / frame;
        if (frames > kMaxFrames) frames = kMaxFrames;
        std::vector<uint8_t> raw(frames * frame);
        frames = raw.empty() ? 0 : (uint32_t)(std::fread(raw.data(), 1, raw.size(), f) / frame);
        samples.resize(frames);
        for (uint32_t i = 0; i < frames; ++i) {
            const float v = real ? decodeFloat(&raw[i * frame], bits) : decodeInt(&raw[i * frame], bytes);
            // Compare rather than isfinite(): the build uses -ffast-math.
            samples[i] = v > -1e6f && v < 1e6f ? v : 0.f;
        }
        return frames > 0;
    }

    static float decodeInt(const uint8_t* p, uint32_t bytes)
    {
        uint32_t v = 0;                              // left-justified in 32 bits
        for (uint32_t b = 0; b < bytes; ++b) v |= (uint32_t)p[b] << (8 * (4 - bytes + b));
        return (float)((int32_t)v / 2147483648.);
    }
    static float decodeFloat(const uint8_t* p, uint32_t bits)
    {
        if (bits == 32) { float v; std::memcpy(&v, p, 4); return v; }
        double v; std::memcpy(&v, p, 8); return (float)v;
    }
};

// Drops the silence before the first arrival. It would only add latency.
inline void trimStart(Impulse& h)
{
    float peak = 0.f;
    for (float v : h) peak = std::fabs(v) > peak ? std::fabs(v) : peak;
    size_t start = 0;
    while (start < h.size() && std::fabs(h[start]) <= peak * .003f) ++start;
    h.erase(h.begin(), h.begin() + (std::ptrdiff_t)start);
}

// Windowed-sinc conversion from one sample rate to another.
inline Impulse resample(const Impulse& x, double from, double to, size_t maxLength)
{
    if (from == to) return x;
    const double pi = 3.14159265358979323846, step = from / to;
    const double cutoff = (step > 1. ? 1. / step : 1.) * .95, half = 32. / cutoff;
    size_t length = (size_t)(x.size() / step) + 1;
    if (length > maxLength) length = maxLength;
    Impulse y(length);
    for (size_t i = 0; i < length; ++i) {
        const double centre = i * step;
        const long first = (long)std::ceil(centre - half), last = (long)std::floor(centre + half);
        double sum = 0.;
        for (long k = first < 0 ? 0 : first; k <= last && k < (long)x.size(); ++k) {
            const double t = k - centre, a = pi * cutoff * t;
            sum += x[(size_t)k] * (a == 0. ? 1. : std::sin(a) / a) * (.5 + .5 * std::cos(pi * t / half));
        }
        y[i] = (float)(sum * cutoff * step);
    }
    return y;
}

// Ends the response where only 1e-7 of its energy (-70 dB) is left, and fades
// out one that is longer than maxLength.
inline void trimEnd(Impulse& h, size_t maxLength)
{
    if (h.size() > maxLength) h.resize(maxLength);
    const size_t fade = h.size() == maxLength ? maxLength / 8 : 0;
    for (size_t i = 0; i < fade; ++i) h[h.size() - 1 - i] *= (float)i / fade;
    double total = 0., tail = 0.;
    for (float v : h) total += (double)v * v;
    size_t end = h.size();
    while (end > 1 && (tail += (double)h[end - 1] * h[end - 1]) < total * 1e-7) --end;
    h.resize(end);
}

// How loud a distorted guitar comes out of this response: its power at equal
// weight per octave from 80 Hz to 8 kHz.
inline double guitarLevel(const Impulse& h, double rate)
{
    const int bands = 80;
    double power = 0.;
    for (int b = 0; b < bands; ++b) {
        const double w = 2. * 3.14159265358979323846 * 80. * std::pow(100., (b + .5) / bands) / rate;
        const double c = std::cos(w), s = std::sin(w);
        double re = 0., im = 0.;
        for (size_t i = h.size(); i-- > 0;) {        // Horner: ((h[n] z + h[n-1]) z + ...), z = e^-jw
            const double r = re * c + im * s + h[i];
            im = im * c - re * s; re = r;
        }
        power += re * re + im * im;
    }
    return std::sqrt(power / bands);
}

} // namespace slam
