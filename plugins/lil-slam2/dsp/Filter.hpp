// Lil Slam2 for MOD - second-order filters, four samples at a time.
// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Simd.hpp"

namespace slam {

// The original engine uses direct-form biquads in double precision. In single
// precision those lose their low end at the 384 kHz oversampled rate (a 62 Hz
// pole sits about 1e-3 from z = 1). This is the state-variable form of the same
// bilinear designs: identical responses, but the state update only ever adds
// small, accurately stored increments, so float is enough.
//
// Four samples are advanced per step by unrolling the state recursion:
//   y[j] = C A^j s + D x[j] + sum(i<j) C A^(j-1-i) B x[i],   s += (A^4 - I) s + ...
class Filter {
public:
    enum Type { LowPass, HighPass, Peak, LowShelf, HighShelf };

    void clear() { state[0] = state[1] = 0.f; }

    void set(Type type, double rate, double hz, double q = .707, double gainDb = 0.)
    {
        hz = hz < 10. ? 10. : (hz > rate * .45 ? rate * .45 : hz);
        const double A = gainDb == 0. ? 1. : std::exp(gainDb * .0575646273248511421);   // 10^(dB/40)
        double g = std::tan(3.14159265358979323846 * hz / rate), k = 1. / q;
        double m0 = 1., m1 = 0., m2 = 0.;
        switch (type) {
        case LowPass:   m0 = 0.; m2 = 1.; break;
        case HighPass:  m1 = -k; m2 = -1.; break;
        case Peak:      k /= A; m1 = k * (A * A - 1.); break;
        case LowShelf:  g /= std::sqrt(A); m1 = k * (A - 1.); m2 = A * A - 1.; break;
        case HighShelf: g *= std::sqrt(A); m0 = A * A; m1 = k * (1. - A) * A; m2 = 1. - A * A; break;
        }
        const double a1 = 1. / (1. + g * (g + k)), a2 = g * a1, a3 = g * a2;
        // State step s' = s + E s + B x, and output y = C s + D x.
        const double E[4] = { -2. * g * (g + k) * a1, -2. * a2, 2. * a2, -2. * a3 };
        const double B[2] = { 2. * a2, 2. * a3 };
        const double C[2] = { m1 * a1 + m2 * a2, m2 * (1. - a3) - m1 * a2 };
        const double D = m0 + m1 * a2 + m2 * a3;

        // F = A^n - I, built up without ever forming 1 + tiny.
        double F[4] = { 0., 0., 0., 0. };
        double Bn[2] = { B[0], B[1] };          // A^n B
        double h[4] = { D, 0., 0., 0. };        // impulse response
        for (int n = 0; n < 4; ++n) {
            outS1[n] = (float)(C[0] + C[0] * F[0] + C[1] * F[2]);
            outS2[n] = (float)(C[1] + C[0] * F[1] + C[1] * F[3]);
            if (n < 3) h[n + 1] = C[0] * Bn[0] + C[1] * Bn[1];
            in[3 - n][0] = (float)Bn[0];
            in[3 - n][1] = (float)Bn[1];
            const double F0 = F[0] + E[0] + E[0] * F[0] + E[1] * F[2];
            const double F1 = F[1] + E[1] + E[0] * F[1] + E[1] * F[3];
            const double F2 = F[2] + E[2] + E[2] * F[0] + E[3] * F[2];
            const double F3 = F[3] + E[3] + E[2] * F[1] + E[3] * F[3];
            F[0] = F0; F[1] = F1; F[2] = F2; F[3] = F3;
            const double b0 = Bn[0] + E[0] * Bn[0] + E[1] * Bn[1];
            const double b1 = Bn[1] + E[2] * Bn[0] + E[3] * Bn[1];
            Bn[0] = b0; Bn[1] = b1;
        }
        for (int j = 0; j < 4; ++j)
            for (int i = 0; i < 4; ++i)
                fir[i][j] = j >= i ? (float)h[j - i] : 0.f;
        step1[0] = (float)F[0]; step2[0] = (float)F[1]; step1[1] = (float)F[2]; step2[1] = (float)F[3];
        e11 = (float)E[0]; e12 = (float)E[1]; e21 = (float)E[2]; e22 = (float)E[3];
        b1 = (float)B[0]; b2 = (float)B[1]; c1 = (float)C[0]; c2 = (float)C[1]; d = (float)D;
    }

    void run(float* x, int n)
    {
        int i = 0;
        Block a(*this);
        for (; i + 4 <= n; i += 4) store(x + i, a.step(load(x + i)));
        a.keep(*this);
        for (; i < n; ++i) x[i] = one(x[i]);
    }

    // Two filters in series, in one pass over the samples.
    static void run(Filter& first, Filter& second, float* x, int n)
    {
        int i = 0;
        Block a(first), b(second);
        for (; i + 4 <= n; i += 4) store(x + i, b.step(a.step(load(x + i))));
        a.keep(first); b.keep(second);
        for (; i < n; ++i) x[i] = second.one(first.one(x[i]));
    }

    // Filters `from` up to and including `to`, in series.
    static void chain(Filter* f, int from, int to, float* x, int n)
    {
        for (; from < to; from += 2) run(f[from], f[from + 1], x, n);
        if (from == to) f[from].run(x, n);
    }

private:
    // Working copy for one pass. The compiler can keep it in registers, which
    // it can't do with members while samples are being stored.
    struct Block {
        explicit Block(const Filter& f)
            : outS1(f.outS1), outS2(f.outS2), x0(f.fir[0]), x1(f.fir[1]), x2(f.fir[2]), x3(f.fir[3]),
              in0(f.in[0]), in1(f.in[1]), in2(f.in[2]), in3(f.in[3]), s1(f.step1), s2(f.step2), z(f.state) {}
        Vec4 step(Vec4 v)
        {
            // Four sums side by side, so no instruction waits for the one before it.
            Vec4 ya = madd<0>(zero4(), outS1, z);
            Vec2 da = madd<1>(zero2(), in1, v);
            Vec4 yb = madd<1>(zero4(), x1, v);
            Vec2 db = madd<3>(zero2(), in3, v);
            ya = madd<1>(ya, outS2, z);
            da = madd<0>(da, in0, v);
            yb = madd<2>(yb, x2, v);
            db = madd<2>(db, in2, v);
            ya = madd<0>(ya, x0, v);
            yb = madd<3>(yb, x3, v);
            da = madd<0>(da, s1, z);
            db = madd<1>(db, s2, z);
            z += da + db;
            return ya + yb;
        }
        void keep(Filter& f) const { f.state = z; }
    private:
        static Vec4 zero4() { const Vec4 v = {0.f, 0.f, 0.f, 0.f}; return v; }
        static Vec2 zero2() { const Vec2 v = {0.f, 0.f}; return v; }
        const Vec4 outS1, outS2, x0, x1, x2, x3;
        const Vec2 in0, in1, in2, in3, s1, s2;
        Vec2 z;
    };

    float one(float v)
    {
        const float z1 = state[0], z2 = state[1];
        state[0] = z1 + (e11 * z1 + e12 * z2 + b1 * v);
        state[1] = z2 + (e21 * z1 + e22 * z2 + b2 * v);
        return c1 * z1 + c2 * z2 + d * v;
    }

    Vec4 outS1, outS2, fir[4];
    Vec2 in[4], step1, step2, state;
    float e11, e12, e21, e22, b1, b2, c1, c2, d;
};

} // namespace slam
