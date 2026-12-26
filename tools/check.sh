#!/usr/bin/env bash
# Every check this plugin has to pass. Build first:
#   make && for d in dwarf duo duox; do tools/build_device.sh $d; done
#   tools/check.sh [native] [duo] [dwarf]       default: all three
# For the LITE version: make NAME=lil-slam2-lite, tools/build_device.sh $d lil-slam2-lite,
#   NAME=lil-slam2-lite tools/check.sh
# The Dwarf and Duo X binaries differ only in compiler tuning, so the Dwarf one stands for both.
# Needs: qemu-user, the two cross compilers, lilv-utils, python3 with numpy scipy rdflib.
set -uo pipefail
cd "$(dirname "$0")/.."
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
export PB_TOOLS="$PWD/tools" NAME="${NAME:-lil-slam2}"
URI=$(sed -n "s/^<\(http[^>#]*\)>.*/\1/p" bundle/$NAME.lv2/manifest.ttl | head -1)
INC="-Idpf/distrho/src -Idpf/distrho/src/lv2"
FAILED=0
report() { if [ "$2" = 0 ]; then echo "PASS  $1"; else echo "FAIL  $1"; sed 's/^/      /' "$3"; FAILED=1; fi; }

# The TTL must match what DPF would generate, and lilv must be able to load the bundle
[ -x dpf/utils/lv2_ttl_generator ] || make -s -C dpf/utils/lv2-ttl-generator >/dev/null
mkdir "$WORK/gen" && cp bin/$NAME.lv2/${NAME}_dsp.so "$WORK/gen/"
(cd "$WORK/gen" && "$OLDPWD/dpf/utils/lv2_ttl_generator" ./${NAME}_dsp.so >/dev/null)
python3 tools/ttlcmp.py "$WORK/gen/${NAME}_dsp.ttl" bin/$NAME.lv2/$NAME.ttl >"$WORK/ttl" 2>&1; report "TTL matches the code" $? "$WORK/ttl"
LV2_PATH="$PWD/bin" lv2info "$URI" >"$WORK/info" 2>&1 && grep -q "Lil Slam2" "$WORK/info"; report "loads in lilv" $? "$WORK/info"

for TARGET in ${@:-native duo dwarf}; do
  case $TARGET in
    native) gcc -O2 $INC tools/lv2host.c -o "$WORK/host-native" -ldl; SO="$PWD/bin/$NAME.lv2/${NAME}_dsp.so"; HOST="$WORK/host-native";;
    duo)    arm-linux-gnueabihf-gcc -O2 $INC tools/lv2host.c -o "$WORK/host-duo" -ldl; HOST="qemu-arm -L /usr/arm-linux-gnueabihf $WORK/host-duo";;
    dwarf)  aarch64-linux-gnu-gcc -O2 $INC tools/lv2host.c -o "$WORK/host-dwarf" -ldl; HOST="qemu-aarch64 -L /usr/aarch64-linux-gnu $WORK/host-dwarf";;
  esac
  if [ $TARGET != native ]; then
    mkdir "$WORK/$TARGET"; tar -xzf dist/$NAME-$TARGET.tgz -C "$WORK/$TARGET"; SO="$WORK/$TARGET/$NAME.lv2/${NAME}_dsp.so"
  fi
  declare -A PID=()
  for PART in sound switching torture meters cabinet; do
    PB_SO="$SO" PB_HOST="$HOST" python3 tests/test_lil_slam2.py $PART >"$WORK/$TARGET-$PART" 2>&1 & PID[$PART]=$!
  done
  for PART in sound switching torture meters cabinet; do wait ${PID[$PART]}; report "$TARGET: $PART" $? "$WORK/$TARGET-$PART"; done
done
[ $FAILED = 0 ] && echo "ALL CHECKS PASSED"
exit $FAILED
