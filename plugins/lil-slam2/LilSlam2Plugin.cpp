// Lil Slam2 for MOD - LV2 wrapper.
// Copyright (C) 2026 Slime Studios (original plug-in and engine).
// SPDX-License-Identifier: AGPL-3.0-only
#include "DistrhoPlugin.hpp"
#include "extra/ScopedDenormalDisable.hpp"

#include "dsp/Engine.hpp"
#include "dsp/Meters.hpp"
#ifndef SLAM_LITE
#include "dsp/Tuner.hpp"
#endif

#include "extra/Mutex.hpp"

#include <cstring>

START_NAMESPACE_DISTRHO

namespace {

struct Port {
    const char* symbol;
    const char* name;
    const char* unit;
    float min, max, def;
    uint32_t hints;
};

const uint32_t kKnob   = kParameterIsAutomatable;
const uint32_t kSwitch = kParameterIsAutomatable | kParameterIsBoolean | kParameterIsInteger;
const uint32_t kMeter  = kParameterIsOutput;

// Ranges and defaults are the original's (Source/Plugin.cpp, Source/StartupPreset.h).
// The bypass port is set up by DPF, so its row is only a placeholder.
const Port kPorts[kParameterCount] = {
    { "input",          "Input Level",    "dB", -24.f,  18.f,   0.f,  kKnob },
    { "gain",           "Gain",           "",     0.f,   1.f,   .9f,  kKnob },
    { "scream",         "Scream",         "",     0.f,   1.f,   .6f,  kKnob },
    { "gate_threshold", "Threshold",      "dB", -90.f, -20.f, -60.f,  kKnob },
    { "bass",           "Bass",           "dB", -16.f,  16.f,   4.f,  kKnob },
    { "mid",            "Mid",            "dB", -16.f,  16.f,  -4.f,  kKnob },
    { "treble",         "Treble",         "dB", -16.f,  16.f,   5.f,  kKnob },
    { "presence",       "Presence",       "",     0.f,   1.f,   .8f,  kKnob },
    { "volume",         "Volume",         "",     0.f,   1.f,   .85f, kKnob },
    { "output",         "Output Level",   "dB", -30.f,   6.f, -18.f,  kKnob },
    { "boost",          "Boost",          "",     0.f,   1.f,   1.f,  kSwitch },
    { "bite",           "Bite",           "",     0.f,   1.f,   1.f,  kSwitch },
    { "gate",           "Gate",           "",     0.f,   1.f,   1.f,  kSwitch },
    { "boost_gain",     "Boost Gain",     "",     0.f,   1.f,   .65f, kKnob },
    { "depth",          "Depth",          "",     0.f,   1.f,   .45f, kKnob },
    { "contour",        "Contour",        "",     0.f,   1.f,   0.f,  kSwitch },
    { "comp",           "Studio Comp",    "",     0.f,   1.f,   0.f,  kSwitch },
    { "cab",            "Cabinet",        "",     0.f,   2.f,   0.f,  kParameterIsAutomatable | kParameterIsInteger },
    { "ir_level",       "IR Level",       "dB", -24.f,  12.f,   0.f,  kKnob },
    { "",               "",               "",     0.f,   1.f,   0.f,  kSwitch },
    { "in_level",       "Input Meter",    "dB", -90.f,  24.f, -90.f,  kMeter },
    { "out_level",      "Output Meter",   "dB", -90.f,  24.f, -90.f,  kMeter },
    { "raw_level",      "Limiter Input",  "dB", -90.f,  24.f, -90.f,  kMeter },
#ifndef SLAM_LITE
    { "low_level",      "Low Band",       "dB", -90.f,  24.f, -90.f,  kMeter },
    { "mid_level",      "Mid Band",       "dB", -90.f,  24.f, -90.f,  kMeter },
    { "high_level",     "High Band",      "dB", -90.f,  24.f, -90.f,  kMeter },
    { "gate_open",      "Gate Open",      "",     0.f,   1.f,   0.f,  kMeter | kParameterIsBoolean | kParameterIsInteger },
    { "comp_reduction", "Gain Reduction", "dB",   0.f,  14.f,   0.f,  kMeter },
    { "tuner",          "Tuner",          "Hz",   0.f, 1500.f,  0.f,  kMeter },
#endif
    { "ir_loaded",      "IR Loaded",      "",     0.f,   1.f,   0.f,  kMeter | kParameterIsBoolean | kParameterIsInteger },
};

} // namespace

class LilSlam2Plugin : public Plugin, public slam::Aligned
{
public:
    LilSlam2Plugin()
        : Plugin(kParameterCount, 0, 1)      // one state: the IR file
    {
        for (int i = 0; i < kParameterCount; ++i) values[i] = kPorts[i].def;
        restart();
    }

protected:
    const char* getLabel()       const override { return DISTRHO_PLUGIN_NAME; }
    const char* getDescription() const override { return "High-gain amp and cabinet by Slime Studios. Ported by HLG Audio Labs."; }
    const char* getMaker()       const override { return DISTRHO_PLUGIN_BRAND; }
    const char* getHomePage()    const override { return "https://github.com/matthewcbelcher-cmd/SlimeStudios"; }
    const char* getLicense()     const override { return "AGPL-3.0-only"; }
    uint32_t    getVersion()     const override { return SLAM_VERSION; }
    int64_t     getUniqueId()    const override { return DISTRHO_PLUGIN_UNIQUE_ID; }

    void initParameter(uint32_t index, Parameter& p) override
    {
        if (index >= kParameterCount) return;
        if (index == kBypass) { p.initDesignation(kParameterDesignationBypass); return; }
        const Port& port = kPorts[index];
        p.hints = port.hints;
        p.name = port.name; p.symbol = port.symbol; p.unit = port.unit;
        p.ranges.min = port.min; p.ranges.max = port.max; p.ranges.def = port.def;
        if (index == kCab) {
            p.enumValues.count = 3;
            p.enumValues.restrictedMode = true;
            p.enumValues.values = new ParameterEnumerationValue[3];
            p.enumValues.values[0] = ParameterEnumerationValue(slam::kCabOriginal, "Original");
            p.enumValues.values[1] = ParameterEnumerationValue(slam::kCabIr, "IR File");
            p.enumValues.values[2] = ParameterEnumerationValue(slam::kCabOff, "Off");
        }
    }

    void initState(uint32_t, State& state) override
    {
        state.hints = kStateIsFilenamePath;
        state.key = "ir";
        state.label = "Cabinet IR";
       #ifdef __MOD_DEVICES__
        state.fileTypes = "cabsim";
       #endif
    }

    // Called from the host's worker thread, or while it restores a pedalboard.
    void setState(const char* key, const char* value) override
    {
        if (std::strcmp(key, "ir") != 0) return;
        const MutexLocker lock(loading);
        irPath = value;
        engine.loadIr(value, getSampleRate());
    }

    float getParameterValue(uint32_t i) const override { return i < kParameterCount ? values[i] : 0.f; }
    void  setParameterValue(uint32_t i, float v) override { if (i < kParameterCount) values[i] = v; }

    void activate() override { restart(); }
    void sampleRateChanged(double) override { setState("ir", String(irPath)); restart(); }

    void run(const float** inputs, float** outputs, uint32_t frames) override
    {
        const ScopedDenormalDisable noDenormals;
        if (firstRun) {      // the controls only arrive with the first run()
            firstRun = false;
            engine.prepare(getSampleRate(), settings());
            active = values[kBypass] > .5f ? 0.f : 1.f;
        }
        engine.set(settings());

        const float* in = inputs[0];
        float* out = outputs[0];
        for (uint32_t n; frames > 0; frames -= n, in += n, out += n) {
            n = frames < kBlock ? frames : kBlock;
            process(in, out, (int)n);
        }
    }

private:
    static const uint32_t kBlock = 128;
#ifdef SLAM_LITE
    static const int kReports = 12;          // meter updates per second
#else
    static const int kReports = 25;
#endif

    void restart()
    {
        const double rate = getSampleRate();
        engine.prepare(rate, settings());
#ifndef SLAM_LITE
        tuner.prepare(rate);
        bands.prepare(rate);
        reduction = 0.f;
#endif
        inMeter.level = outMeter.level = rawMeter.level = 0.f;
        fadeStep = (float)(1. / (.010 * rate));
        untilReport = 0;
        active = 1.f;
        firstRun = true;
    }

    slam::Settings settings() const
    {
        slam::Settings s;
        s.inputDb = values[kInput];       s.gain = values[kGain];           s.scream = values[kScream];
        s.thresholdDb = values[kGateThreshold];
        s.bassDb = values[kBass];         s.midDb = values[kMid];           s.trebleDb = values[kTreble];
        s.presence = values[kPresence];   s.volume = values[kVolume];       s.outputDb = values[kOutput];
        s.boostGain = values[kBoostGain]; s.depth = values[kDepth];
        s.irDb = values[kIrLevel];        s.cabinet = (int)(values[kCab] + .5f);
        s.boost = values[kBoost] > .5f;   s.bite = values[kBite] > .5f;     s.gate = values[kGate] > .5f;
        s.contour = values[kContour] > .5f; s.comp = values[kComp] > .5f;
        return s;
    }

    void process(const float* in, float* out, int n)
    {
        float dry[kBlock];       // a copy, because the host may pass one buffer for both
        for (int i = 0; i < n; ++i) dry[i] = slam::finiteOrZero(in[i]);

        engine.run(dry, out, n);

        // Bypass is a 10 ms fade. The amp keeps running underneath, so switching back never clicks.
        const float target = values[kBypass] > .5f ? 0.f : 1.f;
        const float peak = slam::peakOf(out, n);
        for (int i = 0; i < n && !(active == 1.f && target == 1.f); ++i) {
            if (active < target)      { active += fadeStep; if (active > target) active = target; }
            else if (active > target) { active -= fadeStep; if (active < target) active = target; }
            out[i] = dry[i] + active * (out[i] - dry[i]);
        }
        meter(dry, peak, n);
    }

    void meter(const float* dry, float outPeak, int n)
    {
        (void)dry;                              // LITE has no use for it
        const float fall = slam::fastExp2(-(float)n / (.24f * .693147f * (float)getSampleRate()));   // 240 ms
        inMeter.update(engine.takeInputPeak(), fall);
        outMeter.update(outPeak, fall);
        rawMeter.update(engine.takeRawOutputPeak(), fall);
#ifndef SLAM_LITE
        bands.run(dry, n, fall);
        reduction = slam::maxf(engine.gainReductionDb(), reduction * fall);
        const float hz = tuner.run(dry, n);
#endif

        // A few reports a second are enough for the face, and keep the unit's web server idle.
        untilReport -= n;
        if (untilReport > 0) return;
        untilReport += (int)(getSampleRate() / kReports);
        values[kInLevel]   = inMeter.dB();
        values[kOutLevel]  = outMeter.dB();
        values[kRawLevel]  = rawMeter.dB();
#ifndef SLAM_LITE
        values[kLow]       = bands.low.dB();
        values[kMidBand]   = bands.mid.dB();
        values[kHigh]      = bands.high.dB();
        values[kGateOpen]  = engine.gateOpening() > .08f ? 1.f : 0.f;
        values[kReduction] = std::floor(reduction * 2.f + .5f) * .5f;
        values[kTuner]     = std::floor(hz * 20.f + .5f) * .05f;
#endif
        values[kIrLoaded]  = engine.irLoaded() ? 1.f : 0.f;
    }

    float values[kParameterCount];
    slam::Engine engine;
#ifndef SLAM_LITE
    slam::Tuner tuner;
    slam::Bands bands;
    float reduction;
#endif
    slam::PeakHold inMeter, outMeter, rawMeter;
    float active, fadeStep;
    int untilReport;
    bool firstRun;
    Mutex loading;
    String irPath;

    DISTRHO_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(LilSlam2Plugin)
};

Plugin* createPlugin() { return new LilSlam2Plugin(); }

END_NAMESPACE_DISTRHO
