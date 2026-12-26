#!/usr/bin/env python3
"""Writes dist/lil-slam2.mk, or dist/lil-slam2-lite.mk: the whole plugin in one file for builder.mod.audio.

    python3 tools/make_recipe.py [lil-slam2-lite]

The recipe checks out DPF at a pinned commit and carries this port's sources and
prepared artwork. Slime Studios' untouched files (modgui/original/ and LICENSE)
would push it past the builder's limit of about 850 KB, so the builder downloads
them from the original repository, at a pinned commit, and checks their hashes.

Based on assemble_recipe.py from MOD-plugin-playbook (MIT license, tools/LICENSE).
"""
import base64, gzip, hashlib, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = sys.argv[1] if len(sys.argv) > 1 else 'lil-slam2'
P = NAME.upper().replace('-', '_')
LITE = NAME == 'lil-slam2-lite'
DPF = '61d38eb638449647fb8395a35c5b8dab7e981ba7'
ORIGINAL = 'https://raw.githubusercontent.com/matthewcbelcher-cmd/SlimeStudios/55f2008f2581f7fcb7ae1f88e9132c565eea7c60'
LIMIT = 850 * 1024
BINARY = ('.webp', '.png')
PACKED = '.js'                             # 105 KB as text, a third of that packed
PKG = '$($(PKG)_PKGDIR)/%s.lv2' % NAME
SRC = '$(@D)/examples/'

blocks, configure, install, downloads = [], [], [], []


def files(folder):
    for root, dirs, names in os.walk(folder):
        dirs.sort()
        for name in sorted(names):
            path = os.path.join(root, name)
            yield path, os.path.relpath(path, folder)


def embed(path, dest, commands):
    """Puts a file in a define block. make's $(file) writes it, because the
    larger ones don't fit in an environment variable."""
    var = '%s_FILE%d' % (P, len(blocks) + 1)
    if path.endswith(BINARY + (PACKED,)):
        data = open(path, 'rb').read()
        if path.endswith(PACKED):
            data = gzip.compress(data, 9, mtime=0)
        data = base64.b64encode(data).decode()
        text = '\n'.join(data[i:i + 76] for i in range(0, len(data), 76))
    else:
        text = open(path).read().rstrip('\n')
        if path.endswith('Makefile'):       # the plugin sits inside DPF's examples/ here
            text = text.replace('../../dpf/', '../../')
        text = text.replace('$', '$$')
    blocks.append('define %s\n%s\nendef\n' % (var, text))
    temp = '$(@D)/.embedded-%d' % len(blocks)
    commands.append('\t$(file >%s,$(%s))' % (temp, var))
    commands.append('\tmkdir -p %s' % os.path.dirname(dest))
    commands.append('\t%s %s%s > %s' % ('base64 -d' if path.endswith(BINARY + (PACKED,)) else 'cat', temp,
                                      ' | gunzip' if path.endswith(PACKED) else '', dest))


def download(path, url, dest):
    sha = hashlib.sha256(open(path, 'rb').read()).hexdigest()
    downloads.append('\t$(call %s_FETCH,%s,%s,%s)' % (P, ORIGINAL + '/' + url, dest, sha))


for plugin in ('lil-slam2', NAME) if LITE else (NAME,):     # LITE is built from the same sources
    for path, rel in files(ROOT + '/plugins/' + plugin):
        if path.endswith(('.cpp', '.hpp', '.h')) or (plugin == NAME and rel == 'Makefile'):
            embed(path, SRC + plugin + '/' + rel, configure)
install.append('\tmkdir -p %s/modgui%s' % (PKG, '' if LITE else '/original'))
install.append('\tcp $(@D)/bin/%s.lv2/%s_dsp.so %s/' % (NAME, NAME, PKG))
for path, rel in files('%s/bundle/%s.lv2' % (ROOT, NAME)):
    if rel.startswith('modgui/original/'):
        download(path, 'Assets/' + os.path.basename(rel), PKG + '/' + rel)
    else:
        embed(path, PKG + '/' + rel, install)
embed(ROOT + '/NOTICE', PKG + '/NOTICE', install)
download(ROOT + '/LICENSE', 'LICENSE', PKG + '/LICENSE')

recipe = '''######################################
#
# %(NAME)s - Slime Studios' %(TITLE)s for MOD Dwarf, Duo and Duo X
# Copyright (C) 2026 Slime Studios. AGPL-3.0-only. Ported by HLG Audio Labs.
#
# Upload this file at https://builder.mod.audio/buildroot with the MOD unit
# connected over USB. Keep the file name %(NAME)s.mk.
#
# Written by tools/make_recipe.py: change the sources, not this file.
#
######################################

# The commit of DPF, the framework this builds against. Leave it as it is.
%(P)s_VERSION = %(DPF)s
%(P)s_SITE = https://github.com/DISTRHO/DPF.git
%(P)s_SITE_METHOD = git
%(P)s_BUNDLES = %(NAME)s.lv2

# url, destination, sha256: Slime Studios' own files
%(P)s_FETCH = (wget -q -O $(2) $(1) || wget -q -O $(2) $(1)) && echo "$(3)  $(2)" | sha256sum -c - >/dev/null || { echo "could not download $(1)"; exit 1; }

%(blocks)s
define %(P)s_CONFIGURE_CMDS
%(configure)s
endef

define %(P)s_BUILD_CMDS
\t$(TARGET_MAKE_ENV) $(TARGET_CONFIGURE_OPTS) $(MAKE) NOOPT=true -C %(SRC)s%(NAME)s lv2_dsp
endef

define %(P)s_INSTALL_TARGET_CMDS
%(install)s
endef

$(eval $(generic-package))
''' % dict(P=P, DPF=DPF, NAME=NAME, SRC=SRC, TITLE='Lil Slam2 LITE' if LITE else 'Lil Slam2', blocks='\n'.join(blocks), configure='\n'.join(configure),
           install='\n'.join(install + downloads))

os.makedirs(ROOT + '/dist', exist_ok=True)
out = ROOT + '/dist/%s.mk' % NAME
open(out, 'w').write(recipe)
size = os.path.getsize(out)
print('%s: %d KB, %d files inside, %d downloads' % (out, size // 1024, len(blocks), len(downloads)))
if size > LIMIT:
    sys.exit('too big for the online builder')
