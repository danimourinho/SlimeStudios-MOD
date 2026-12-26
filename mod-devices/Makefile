#!/usr/bin/make -f
#   make                      build bin/lil-slam2.lv2 (DSP + TTL + face)
#   make NAME=lil-slam2-lite  the same for the LITE version
#   make install DESTDIR=...  install into $(DESTDIR)$(PREFIX)/lib/lv2
#   make test                 compare the engine with the original, on this machine
#   make clean
#
# Cross builds take CC/CXX/CXXFLAGS from the environment, which is what
# mod-plugin-builder and builder.mod.audio pass in.

PREFIX  ?= /usr/local
NAME    ?= lil-slam2
BUNDLE  := $(NAME).lv2

all: plugin bundle

plugin:
	$(MAKE) -C plugins/$(NAME)

bundle: plugin
	cp -r bundle/$(BUNDLE)/. bin/$(BUNDLE)/
	cp LICENSE NOTICE bin/$(BUNDLE)/

install: all
	install -d $(DESTDIR)$(PREFIX)/lib/lv2/$(BUNDLE)
	cp -r bin/$(BUNDLE)/. $(DESTDIR)$(PREFIX)/lib/lv2/$(BUNDLE)/

test:
	mkdir -p build
	$(CXX) -std=c++17 -O2 -ffast-math -w -Iplugins/lil-slam2/dsp tests/compare_engine.cpp -o build/compare_engine
	build/compare_engine

clean:
	$(MAKE) -C plugins/$(NAME) clean
	rm -rf bin build

.PHONY: all plugin bundle install test clean
