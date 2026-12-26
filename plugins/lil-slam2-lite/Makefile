#!/usr/bin/make -f
# DSP-only LV2 build. NAME = the bundle name; the binary is <NAME>_dsp.so.
NAME = lil-slam2-lite
FILES_DSP = LilSlam2LitePlugin.cpp
include ../../dpf/Makefile.plugins.mk
# The mutex around loading an IR lives in libpthread on MOD OS
LINK_FLAGS += -pthread
TARGETS = lv2_dsp
all: $(TARGETS)
