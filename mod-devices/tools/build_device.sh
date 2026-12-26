#!/usr/bin/env bash
# Builds the plugin for one MOD device, with mod-plugin-builder's compiler flags.
#   tools/build_device.sh dwarf|duo|duox [lil-slam2|lil-slam2-lite]   -> dist/<name>-<device>.tgz
# Needs a cross compiler no newer than the device's system: Ubuntu 18.04's
# g++-aarch64-linux-gnu and g++-arm-linux-gnueabihf (gcc 7, glibc 2.27) match.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEVICE="${1:?dwarf, duo or duox}"
NAME="${2:-lil-slam2}"
COMMON="-ffast-math -fno-finite-math-only -fomit-frame-pointer -fprefetch-loop-arrays -ftree-vectorize -funroll-loops -funsafe-loop-optimizations -D__MOD_DEVICES__"
case "$DEVICE" in
  dwarf) TRIPLE=aarch64-linux-gnu;   CPU="-mcpu=cortex-a35 -mtune=cortex-a35 -D_MOD_DEVICE_DWARF";;
  duox)  TRIPLE=aarch64-linux-gnu;   CPU="-mcpu=cortex-a53 -mtune=cortex-a53 -D_MOD_DEVICE_DUOX";;
  duo)   TRIPLE=arm-linux-gnueabihf; CPU="-mcpu=cortex-a7 -mtune=cortex-a7 -mfpu=neon-vfpv4 -mfloat-abi=hard -mvectorize-with-neon-quad -D_MOD_DEVICE_DUO";;
  *) echo "unknown device $DEVICE"; exit 2;;
esac
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
cp -r "$ROOT/Makefile" "$ROOT/LICENSE" "$ROOT/NOTICE" "$ROOT/plugins" "$ROOT/bundle" "$ROOT/dpf" "$WORK/"
rm -rf "$WORK/bin" "$WORK/build"
make -s -C "$WORK" NAME=$NAME CC=$TRIPLE-gcc CXX=$TRIPLE-g++ AR=$TRIPLE-ar STRIP=$TRIPLE-strip \
  CFLAGS="$CPU $COMMON" CXXFLAGS="$CPU $COMMON" LDFLAGS="-Wl,-O1 -Wl,--as-needed -Wl,--strip-all"
SO="$WORK/bin/$NAME.lv2/${NAME}_dsp.so"
echo "$DEVICE: $($TRIPLE-readelf -h "$SO" | grep Machine | tr -s ' '), $(stat -c %s "$SO") bytes"
echo "$DEVICE: newest symbols $($TRIPLE-objdump -T "$SO" | grep -oE '(GLIBC|GLIBCXX|CXXABI)_[0-9.]+' | sort -uV | tr '\n' ' ')"
mkdir -p "$ROOT/dist"
tar -C "$WORK/bin" --owner=0 --group=0 -czf "$ROOT/dist/$NAME-$DEVICE.tgz" $NAME.lv2
