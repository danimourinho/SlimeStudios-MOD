# Lil Slam2 for MOD

Slime Studios' [Lil Slam2](https://github.com/SlimeStudiosOfficial/SlimeStudios) high-gain amp, with its cabinet and its animated face, as an LV2 plugin for MOD Dwarf, Duo and Duo X. Ported by HLG Audio Labs. For the Windows and macOS plugin, go to the original project.

![Lil Slam2](bundle/lil-slam2.lv2/modgui/screenshot-lil-slam2.png)

**Status:** version 1.0.1 was tried on a MOD Dwarf. Everything since then (cabinet IRs, presets, LITE) passes the automated tests, on the Dwarf and Duo builds under emulation.

## Install

Connect the unit by USB, open [builder.mod.audio](https://builder.mod.audio/buildroot) and upload [`lil-slam2.mk`](recipes/lil-slam2.mk), or [`lil-slam2-lite.mk`](recipes/lil-slam2-lite.mk) for the lighter LITE version. Keep the file name. When the build is done, click Install, then reload the MOD web page and search for "Lil Slam2".

`lil-slam2.mk` holds the whole port. The builder downloads DPF and Slime Studios' original artwork from their public repositories, at fixed commits.

Without the builder, make the file for your device with `tools/build_device.sh` (see below) and send it from a terminal:

    base64 < lil-slam2-dwarf.tgz | tr -d '\n' | curl -F 'package=@-;filename=lil-slam2.tgz' http://192.168.51.1/sdk/install

## Controls

| On the face | What it does |
| --- | --- |
| Input Level | Level into the amp. Double-click turns the studio compressor on or off; the knob lights green when it is on. |
| Gain, Scream | Distortion, and the tight overdrive in front of it |
| Threshold | Noise gate threshold |
| Bass, Mid, Treble, Presence | Tone |
| Volume, Output Level | Power amp level, and the final level |
| Boost, Bite, Gate | Switches |
| Logo | Click to bypass |
| Preset, Save, Delete | MOD's own presets for this plugin, stored on the device. Click Delete twice to delete. |
| Cabinet | The original cabinet, an impulse response (IR) file, or no cabinet |

Double-click any other knob to reset it. Boost Gain, Depth, Contour and Studio Comp are in the plugin's settings panel.

### Cabinet

The amp starts with the original's own cabinet. To use an IR, put WAV files in "Speaker Cabinets IRs" with MOD's file manager, then click the Cabinet display and pick one. Any sample rate works, in 16, 24 or 32 bits or floating point. The first channel is used, up to 85 ms at 48 kHz. The level is matched to the original cabinet, and IR Level in the same list trims it. An IR adds no delay. "No cabinet" is for a separate cab plugin or a real power amp and speaker.

### Presets

"Studio Master Reference" is the original's preset. Tight Chug, Scooped Slam, Doom Wall, Singing Lead, Classic Crunch and Edge of Breakup are new, matched to it in loudness, and leave your cabinet choice alone. Presets that version 1.0 saved in your browser still show at the end of the list; select one and click Save to keep it on the device.

### LITE

Lil Slam2 LITE is a separate plugin with the same controls, presets and cabinet choices, for about half the processor load. It has no tuner, and only the knobs, switches, meters and the light of the valves move on its face. The sound stays within 0.2 dB of the full version (`tests/compare_lite.py` measures it), with slightly more aliasing on very high notes at high gain. Its delay is 48 samples (1 ms). Upload `lil-slam2-lite.mk` to install it. Pedalboards don't switch from one version to the other by themselves.

### Good to know

The full version is mono, with 96 samples of delay (2 ms at 48 kHz) plus the tone filters.

The slime splashes when the input or the amp is close to clipping. The animation runs in your browser, so it uses none of the device's audio processing.

## Build and test

    git submodule update --init --recursive
    make                                 # for this computer
    make test                            # null test against the original engine
    tools/build_device.sh dwarf          # or duo, duox
    tools/check.sh                       # audio tests, also on the ARM builds under qemu
    python3 tools/make_recipe.py         # dist/lil-slam2.mk for the online builder
    python3 tests/test_face.py <mod-ui>  # the face, with mod-ui's own control code
    python3 tests/test_face_device.py <mod-ui>   # its presets and cabinet picker
    tools/make_presets.py                # writes the factory presets

LITE is built from the same sources, with `SLAM_LITE` defined:

    python3 tools/make_lite.py                   # its bundle, after a change to the full one's
    make NAME=lil-slam2-lite
    tools/build_device.sh dwarf lil-slam2-lite
    NAME=lil-slam2-lite tools/check.sh           # NAME works for the face tests too
    python3 tests/compare_lite.py                # its sound against the full version's
    python3 tools/make_recipe.py lil-slam2-lite

## Credits and license

Ported by HLG Audio Labs. Original plugin, sound, artwork and animation: Copyright (C) 2026 Slime Studios. AGPL-3.0-only; see `LICENSE` and `NOTICE` for what this port changed. Built with [DPF](https://github.com/DISTRHO/DPF) and the [MOD plugin playbook](https://github.com/Kiwooky/MOD-plugin-playbook).
