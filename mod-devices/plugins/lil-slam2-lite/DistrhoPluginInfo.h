// Lil Slam2 LITE: the same amp with less oversampling, no tuner and fewer meters.
// Everything else comes from ../lil-slam2; SLAM_LITE marks the differences there.
#define SLAM_LITE 1
#define DISTRHO_PLUGIN_NAME        "Lil Slam2 LITE"
#define DISTRHO_PLUGIN_URI         "https://github.com/danimourinho/lil-slam2-lite"
#define DISTRHO_PLUGIN_UNIQUE_ID   d_cconst('L', 's', 'l', 'L')
#define SLAM_VERSION               d_version(1, 1, 2)    // as in tools/make_lite.py
#include "../lil-slam2/DistrhoPluginInfo.h"
