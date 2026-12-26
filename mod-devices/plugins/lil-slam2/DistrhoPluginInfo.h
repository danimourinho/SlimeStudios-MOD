#ifndef DISTRHO_PLUGIN_INFO_H_INCLUDED
#define DISTRHO_PLUGIN_INFO_H_INCLUDED

#define DISTRHO_PLUGIN_BRAND       "Slime Studios"
#ifndef SLAM_LITE    // plugins/lil-slam2-lite defines its own, then includes this file
#define DISTRHO_PLUGIN_NAME        "Lil Slam2"
#define DISTRHO_PLUGIN_URI         "https://github.com/danimourinho/lil-slam2-mod"
#define DISTRHO_PLUGIN_UNIQUE_ID   d_cconst('L', 's', 'l', '2')
#define SLAM_VERSION               d_version(1, 1, 1)    // = lv2:minorVersion 3, microVersion 1
#endif

#define DISTRHO_PLUGIN_HAS_UI       0
#define DISTRHO_PLUGIN_IS_RT_SAFE   1
#define DISTRHO_PLUGIN_NUM_INPUTS   1
#define DISTRHO_PLUGIN_NUM_OUTPUTS  1
#define DISTRHO_PLUGIN_WANT_STATE   1    // the cabinet IR file

// Control ports in TTL order (they follow the two audio and two event ports). Bypass comes
// last among the inputs; the outputs after it feed the face.
enum Parameters {
    kInput = 0, kGain, kScream, kGateThreshold, kBass, kMid, kTreble, kPresence, kVolume, kOutput,
    kBoost, kBite, kGate,
    kBoostGain, kDepth, kContour, kComp,
    kCab, kIrLevel,
    kBypass,
    kInLevel, kOutLevel, kRawLevel,
#ifndef SLAM_LITE
    kLow, kMidBand, kHigh, kGateOpen, kReduction, kTuner,
#endif
    kIrLoaded,
    kParameterCount
};

#endif
