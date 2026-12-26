// Lil Slam2 for MOD - four-lane float vectors and the maths built on them.
// Copyright (C) 2026 Slime Studios (original engine); MOD port 2026.
// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <new>
#if defined(__ARM_NEON) || defined(__ARM_NEON__)
# include <arm_neon.h>
#endif

namespace slam {

// GCC/Clang vector extension: the same source gives NEON on the MOD units and
// SSE on a desktop, so the desktop tests exercise the code the units run.
typedef float Vec4 __attribute__((vector_size(16)));
typedef float Vec2 __attribute__((vector_size(8)));

#if defined(__ARM_NEON) || defined(__ARM_NEON__)
# define SLAM_NEON 1
// Spelled out for NEON: older ARM compilers move plain vector copies and lane
// reads through the integer registers, which made the Duo build half as slow again.
inline Vec4 load(const float* p)          { return (Vec4)vld1q_f32(p); }
inline void store(float* p, Vec4 v)       { vst1q_f32(p, (float32x4_t)v); }
inline Vec4 splat(float x)                { return (Vec4)vdupq_n_f32(x); }
inline float sum(Vec4 v)
{
    const float32x4_t q = (float32x4_t)v;
    const float32x2_t half = vadd_f32(vget_low_f32(q), vget_high_f32(q));
    return vget_lane_f32(vpadd_f32(half, half), 0);
}
// acc + m * v[lane]. One instruction on ARM, where v can stay in its register.
#if defined(__aarch64__)
template <int lane> inline Vec4 madd(Vec4 acc, Vec4 m, Vec4 v) { return (Vec4)vfmaq_laneq_f32((float32x4_t)acc, (float32x4_t)m, (float32x4_t)v, lane); }
template <int lane> inline Vec2 madd(Vec2 acc, Vec2 m, Vec4 v) { return (Vec2)vfma_laneq_f32((float32x2_t)acc, (float32x2_t)m, (float32x4_t)v, lane); }
template <int lane> inline Vec4 madd(Vec4 acc, Vec4 m, Vec2 v) { return (Vec4)vfmaq_lane_f32((float32x4_t)acc, (float32x4_t)m, (float32x2_t)v, lane); }
template <int lane> inline Vec2 madd(Vec2 acc, Vec2 m, Vec2 v) { return (Vec2)vfma_lane_f32((float32x2_t)acc, (float32x2_t)m, (float32x2_t)v, lane); }
#else
template <int lane> inline float32x2_t half(Vec4 v) { return lane < 2 ? vget_low_f32((float32x4_t)v) : vget_high_f32((float32x4_t)v); }
template <int lane> inline Vec4 madd(Vec4 acc, Vec4 m, Vec4 v) { return (Vec4)vmlaq_lane_f32((float32x4_t)acc, (float32x4_t)m, half<lane>(v), lane & 1); }
template <int lane> inline Vec2 madd(Vec2 acc, Vec2 m, Vec4 v) { return (Vec2)vmla_lane_f32((float32x2_t)acc, (float32x2_t)m, half<lane>(v), lane & 1); }
template <int lane> inline Vec4 madd(Vec4 acc, Vec4 m, Vec2 v) { return (Vec4)vmlaq_lane_f32((float32x4_t)acc, (float32x4_t)m, (float32x2_t)v, lane); }
template <int lane> inline Vec2 madd(Vec2 acc, Vec2 m, Vec2 v) { return (Vec2)vmla_lane_f32((float32x2_t)acc, (float32x2_t)m, (float32x2_t)v, lane); }
#endif
#else
inline Vec4 load(const float* p)          { Vec4 v; std::memcpy(&v, p, sizeof v); return v; }
inline void store(float* p, Vec4 v)       { std::memcpy(p, &v, sizeof v); }
inline Vec4 splat(float x)                { Vec4 v = {x, x, x, x}; return v; }
inline float sum(Vec4 v)                  { return (v[0] + v[1]) + (v[2] + v[3]); }
template <int lane> inline Vec4 madd(Vec4 acc, Vec4 m, Vec4 v) { return acc + m * v[lane]; }
template <int lane> inline Vec2 madd(Vec2 acc, Vec2 m, Vec4 v) { return acc + m * v[lane]; }
template <int lane> inline Vec4 madd(Vec4 acc, Vec4 m, Vec2 v) { return acc + m * v[lane]; }
template <int lane> inline Vec2 madd(Vec2 acc, Vec2 m, Vec2 v) { return acc + m * v[lane]; }
#endif

inline Vec4 divide(Vec4 a, Vec4 b)
{
#ifdef SLAM_NEON
    // ARMv7 has no vector divide and the small ARMv8 cores take 20 cycles or
    // more for one: refine the reciprocal estimate twice instead. LITE does it
    // once, which leaves an error of 1 in 65000 (-96 dB).
    const float32x4_t d = (float32x4_t)b;
    float32x4_t r = vrecpeq_f32(d);
    r = vmulq_f32(r, vrecpsq_f32(d, r));
#ifndef SLAM_LITE
    r = vmulq_f32(r, vrecpsq_f32(d, r));
#endif
    return a * (Vec4)r;
#else
    return a / b;
#endif
}

inline Vec4 clampTo(Vec4 x, float limit)
{
#ifdef SLAM_NEON
    return (Vec4)vminq_f32(vmaxq_f32((float32x4_t)x, vdupq_n_f32(-limit)), vdupq_n_f32(limit));
#else
    const Vec4 hi = splat(limit), lo = splat(-limit);
    typedef int32_t Mask __attribute__((vector_size(16)));
    Mask over = x > hi;
    x = (Vec4)((over & (Mask)hi) | (~over & (Mask)x));
    Mask under = x < lo;
    return (Vec4)((under & (Mask)lo) | (~under & (Mask)x));
#endif
}

// tanh as its continued fraction (7th over 6th order). Inside the clamp it is
// within 1e-4 of the real curve, and at guitar level within float rounding.
inline Vec4 tanh4(Vec4 x)
{
    x = clampTo(x, 4.97f);
    const Vec4 s = x * x;
    const Vec4 num = x * (135135.f + s * (17325.f + s * (378.f + s)));
    const Vec4 den = 135135.f + s * (62370.f + s * (3150.f + s * 28.f));
    return divide(num, den);
}

inline Vec4 absolute(Vec4 x)
{
#ifdef SLAM_NEON
    return (Vec4)vabsq_f32((float32x4_t)x);
#else
    const Vec4 r = {std::fabs(x[0]), std::fabs(x[1]), std::fabs(x[2]), std::fabs(x[3])}; return r;
#endif
}
inline Vec4 larger(Vec4 a, Vec4 b)
{
#ifdef SLAM_NEON
    return (Vec4)vmaxq_f32((float32x4_t)a, (float32x4_t)b);
#else
    const Vec4 r = {a[0] > b[0] ? a[0] : b[0], a[1] > b[1] ? a[1] : b[1], a[2] > b[2] ? a[2] : b[2], a[3] > b[3] ? a[3] : b[3]}; return r;
#endif
}

// ---- scalar helpers -------------------------------------------------------

inline float peakOf(const float* x, int n)
{
    int i = 0;
    Vec4 p = splat(0.f);
    for (; i + 4 <= n; i += 4) p = larger(p, absolute(load(x + i)));
    const float a = p[0] > p[1] ? p[0] : p[1], b = p[2] > p[3] ? p[2] : p[3];
    float peak = a > b ? a : b;
    for (; i < n; ++i) peak = std::fabs(x[i]) > peak ? std::fabs(x[i]) : peak;
    return peak;
}

// Bit test, because -ffast-math lets the compiler drop std::isfinite.
inline float finiteOrZero(float x)
{
    uint32_t u; std::memcpy(&u, &x, sizeof u);
    return (u & 0x7f800000u) == 0x7f800000u ? 0.f : x;
}

// log2 and 2^x accurate to about 1e-5: under 0.0001 dB in the level detectors.
inline float fastLog2(float x)
{
    uint32_t u; std::memcpy(&u, &x, sizeof u);
    int e = (int)(u >> 23) - 127;
    u = (u & 0x007fffffu) | 0x3f800000u;
    float m; std::memcpy(&m, &u, sizeof m);
    if (m > 1.41421356f) { m *= .5f; ++e; }
    const float t = (m - 1.f) / (m + 1.f), t2 = t * t;
    return (float)e + t * (2.88539008f + t2 * (.961796694f + t2 * (.577078016f + t2 * .412198583f)));
}
inline float fastExp2(float x)
{
    x = x < -126.f ? -126.f : (x > 126.f ? 126.f : x);
    const int i = (int)(x + (x < 0.f ? -.5f : .5f));
    const float f = (x - (float)i) * .693147181f;
    const float p = 1.f + f * (1.f + f * (.5f + f * (.166666667f + f * (.0416666667f + f * (.00833333333f + f * .00138888889f)))));
    const uint32_t u = (uint32_t)(i + 127) << 23;
    float s; std::memcpy(&s, &u, sizeof s);
    return p * s;
}
inline float toDb(float amplitude) { return 6.02059991f * fastLog2(amplitude + 1e-9f); }
inline float fromDb(float dB)      { return fastExp2(dB * .166096405f); }

inline float clampf(float x, float lo, float hi) { return x < lo ? lo : (x > hi ? hi : x); }
inline float maxf(float a, float b)              { return a > b ? a : b; }

// One-pole coefficient for a time constant in seconds.
inline float onePole(double rate, double seconds) { return (float)(1. - std::exp(-1. / (rate * seconds))); }

// Base for objects that hold vectors and live on the heap: 32-bit ARM's
// allocator only promises 8-byte alignment.
struct Aligned {
    static void* operator new(std::size_t size)
    {
        void* p = nullptr;
        if (posix_memalign(&p, 16, size) != 0) throw std::bad_alloc();
        return p;
    }
    static void operator delete(void* p) { std::free(p); }
};

} // namespace slam
