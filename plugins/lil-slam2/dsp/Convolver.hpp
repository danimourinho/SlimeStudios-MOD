// Lil Slam2 for MOD - convolution without added latency.
//
// The first 128 taps are a plain FIR. The rest runs in 128-sample partitions in
// the frequency domain (overlap-save); its result is ready exactly when it is
// needed. One partition step per 128 samples keeps the load even at MOD's buffer sizes.
// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Impulse.hpp"
#include "Simd.hpp"

namespace slam {

static const int kPart = 128;        // samples per partition

// Half a spectrum of 256 real samples. Bin 128 is real, and so is bin 0, so
// bin 128 sits in the imaginary part of bin 0.
struct Spectrum { Vec4 re[kPart / 4], im[kPart / 4]; };

// Real FFT of 256 samples through a complex one of 128 (Stockham, radix 2).
class Fft {
public:
    Fft()
    {
        for (int k = 0; k < kPart; ++k) {
            const double a = 3.14159265358979323846 * k / kPart;
            cosine[k] = (float)std::cos(a); sine[k] = (float)std::sin(a);
        }
    }

    void forward(const float* x, Spectrum& out)
    {
        for (int i = 0; i < kPart; ++i) { re[0][i] = x[2 * i]; im[0][i] = x[2 * i + 1]; }
        const int at = transform(re, im);
        const float* const zr = re[at]; const float* const zi = im[at];
        float* const xr = (float*)out.re; float* const xi = (float*)out.im;
        xr[0] = zr[0] + zi[0];
        xi[0] = zr[0] - zi[0];
        for (int k = 1; k < kPart; ++k) {
            const int j = kPart - k;
            const float er = .5f * (zr[k] + zr[j]), ei = .5f * (zi[k] - zi[j]);      // even samples
            const float or_ = .5f * (zi[k] + zi[j]), oi = .5f * (zr[j] - zr[k]);     // odd samples
            xr[k] = er + cosine[k] * or_ + sine[k] * oi;
            xi[k] = ei + cosine[k] * oi - sine[k] * or_;
        }
    }

    // The inverse, 256 times too loud.
    void inverse(const Spectrum& in, float* x)
    {
        const float* const xr = (const float*)in.re; const float* const xi = (const float*)in.im;
        // Real and imaginary parts trade places, which turns the forward transform around.
        im[0][0] = xr[0] + xi[0];
        re[0][0] = xr[0] - xi[0];
        for (int k = 1; k < kPart; ++k) {
            const int j = kPart - k;
            const float er = xr[k] + xr[j], ei = xi[k] - xi[j];
            const float dr = xr[k] - xr[j], di = xi[k] + xi[j];
            im[0][k] = er - (cosine[k] * di + sine[k] * dr);
            re[0][k] = ei + (cosine[k] * dr - sine[k] * di);
        }
        const int at = transform(re, im);
        for (int i = 0; i < kPart; ++i) { x[2 * i] = im[at][i]; x[2 * i + 1] = re[at][i]; }
    }

private:
    // Works back and forth between the two buffers; returns the one holding the result.
    int transform(float (*r)[kPart], float (*i)[kPart]) const
    {
        int from = 0;
        for (int half = kPart / 2, stride = 1; half > 0; half /= 2, stride *= 2, from ^= 1) {
            const float* const ar = r[from]; const float* const ai = i[from];
            float* const yr = r[from ^ 1]; float* const yi = i[from ^ 1];
            for (int p = 0; p < half; ++p) {
                const float c = cosine[2 * p * stride], s = sine[2 * p * stride];
                const int a = stride * p, b = a + stride * half, y = 2 * a, z = y + stride;
                if (stride < 4) {
                    for (int q = 0; q < stride; ++q) {
                        const float dr = ar[a + q] - ar[b + q], di = ai[a + q] - ai[b + q];
                        yr[y + q] = ar[a + q] + ar[b + q];
                        yi[y + q] = ai[a + q] + ai[b + q];
                        yr[z + q] = dr * c + di * s;
                        yi[z + q] = di * c - dr * s;
                    }
                    continue;
                }
                for (int q = 0; q < stride; q += 4) {
                    const Vec4 pr = load(ar + a + q), pi = load(ai + a + q), qr = load(ar + b + q), qi = load(ai + b + q);
                    const Vec4 dr = pr - qr, di = pi - qi;
                    store(yr + y + q, pr + qr);
                    store(yi + y + q, pi + qi);
                    store(yr + z + q, dr * c + di * s);
                    store(yi + z + q, di * c - dr * s);
                }
            }
        }
        return from;
    }

    float cosine[kPart], sine[kPart];
    float re[2][kPart], im[2][kPart];
};

// An impulse response cut up and transformed, ready for the convolver.
class Kernel : public Aligned {
public:
    static const int kParts = 31;
    static const int kMaxTaps = kPart * (kParts + 1);        // 4096: 85 ms at 48 kHz

    explicit Kernel(const Impulse& h) : empty(h.empty())
    {
        float taps[2 * kPart];
        Fft fft;
        std::memset(head, 0, sizeof head);
        for (int i = 0; i < kPart && i < (int)h.size(); ++i) ((float*)head)[kPart - 1 - i] = h[(size_t)i];
        const int length = (int)h.size() < kMaxTaps ? (int)h.size() : kMaxTaps;
        for (parts = 0; (parts + 1) * kPart < length; ++parts) {
            std::memset(taps, 0, sizeof taps);
            const int from = (parts + 1) * kPart, n = length - from < kPart ? length - from : kPart;
            for (int i = 0; i < n; ++i) taps[i] = h[(size_t)(from + i)] / (2 * kPart);
            fft.forward(taps, tail[parts]);
        }
    }

    Vec4 head[kPart / 4];            // the first 128 taps, last one first
    Spectrum tail[kParts];
    int parts;
    bool empty;
};

class Convolver {
public:
    void clear()
    {
        std::memset(input, 0, sizeof input);
        std::memset(late, 0, sizeof late);
        std::memset(spectra, 0, sizeof spectra);
        filled = newest = 0;
    }

    void run(const Kernel& kernel, const float* x, float* y, int n)
    {
        while (n > 0) {
            const int m = n < kPart - filled ? n : kPart - filled;
            std::memcpy(input + kPart + filled, x, m * sizeof(float));
            for (int i = 0; i < m; ++i) y[i] = late[kPart + filled + i] + early(kernel, input + filled + i + 1);
            filled += m;
            if (filled == kPart) { nextPartition(kernel); filled = 0; }
            x += m; y += m; n -= m;
        }
    }

private:
    static float early(const Kernel& kernel, const float* x)
    {
        Vec4 a = splat(0.f), b = a;
        for (int t = 0; t < kPart / 4; t += 2) {
            a += kernel.head[t] * load(x + 4 * t);
            b += kernel.head[t + 1] * load(x + 4 * t + 4);
        }
        return sum(a + b);
    }

    void nextPartition(const Kernel& kernel)
    {
        newest = newest == 0 ? Kernel::kParts - 1 : newest - 1;
        fft.forward(input, spectra[newest]);
        std::memcpy(input, input + kPart, kPart * sizeof(float));

        Spectrum total;
        std::memset(&total, 0, sizeof total);
        float dc = 0.f, top = 0.f;                   // the two real bins are multiplied separately
        for (int p = 0; p < kernel.parts; ++p) {
            const Spectrum& x = spectra[(newest + p) % Kernel::kParts];
            const Spectrum& h = kernel.tail[p];
            dc += x.re[0][0] * h.re[0][0];
            top += x.im[0][0] * h.im[0][0];
            for (int k = 0; k < kPart / 4; ++k) {
                total.re[k] += x.re[k] * h.re[k] - x.im[k] * h.im[k];
                total.im[k] += x.re[k] * h.im[k] + x.im[k] * h.re[k];
            }
        }
        total.re[0][0] = dc; total.im[0][0] = top;
        fft.inverse(total, late);
    }

    float input[2 * kPart], late[2 * kPart];         // previous and current partition
    Spectrum spectra[Kernel::kParts];                // of the input, a ring; newest first
    Fft fft;
    int filled, newest;
};

} // namespace slam
