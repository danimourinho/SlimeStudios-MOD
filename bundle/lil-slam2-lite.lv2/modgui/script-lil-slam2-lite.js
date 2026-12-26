/*
 * Lil Slam2 for MOD - live face.
 * Copyright (C) 2026 Slime Studios (original UI, artwork and animation)
 * Adapted for mod-ui: a pre-baked artwork set, a canvas the size of the amp,
 * mod-ui's own control widgets, levels taken from the plugin's output ports,
 * mod-ui's own presets behind the preset panel, and a cabinet display (new).
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Made by tools/make_lite.py from the full version: no tuner, no reel of slime, and
 * one picture of the lit valves for the light.
 *
 * mod-ui evaluates this file as one function and calls it for every event.
 * All drawing happens here in the browser: it costs the MOD device nothing.
 */
function (event, funcs) {
  'use strict';

  if (event.type === 'start') {
    if (event.data.face) event.data.face.stop();
    event.data.face = createFace(event.icon[0], event.settings || $(), funcs);
    if (!event.data.face) return;
    event.ports.forEach(p => event.data.face.setPort(p.symbol, p.value));
    (event.parameters || []).forEach(p => event.data.face.setParameter(p.uri, p.value));
    event.data.face.start();
  } else if (event.type === 'change' && event.data.face) {
    if (event.symbol) event.data.face.setPort(event.symbol, event.value);
    else if (event.uri) event.data.face.setParameter(event.uri, event.value);
  }

  function createFace(icon, settings, funcs) {
  const root = icon.matches('.lil-slam2-face') ? icon : icon.querySelector('.lil-slam2-face');
  const canvas = root && root.querySelector('.ls-canvas');
  const mainCtx = canvas && canvas.getContext('2d');
  if (!mainCtx) return null;                  // the still background image stays

  const W = 1344, H = 756;                    // The original's logical coordinates (16:9)
  const FS = 1920 / W;                        // Artwork pixels per logical unit
  const FACE = { x: 24 / FS, y: 34 / FS };    // Top left corner of the amp in that space
  canvas.width = 1872; canvas.height = 1024;
  let scale = FS;                             // Canvas pixels per logical unit
  let glow = 0.5;                             // shadowBlur ignores transforms: the original drew at twice this size

  const KNOBS = [
    { id: 'input',         label: 'INPUT LEVEL', x: 0.1890, y: 0.6944, r: 0.0268, min: -24, max: 18,  step: 0.1,   def: 0.0   },
    { id: 'gain',          label: 'GAIN',        x: 0.2664, y: 0.6944, r: 0.0253, min: 0,   max: 1,   step: 0.001, def: 0.9   },
    { id: 'scream',        label: 'SCREAM',      x: 0.3326, y: 0.6944, r: 0.0238, min: 0,   max: 1,   step: 0.001, def: 0.6   },
    { id: 'gateThreshold', label: 'THRESHOLD',   x: 0.4003, y: 0.6918, r: 0.0238, min: -90, max: -20, step: 0.1,   def: -60.0 },
    { id: 'bass',          label: 'BASS',        x: 0.4665, y: 0.6944, r: 0.0238, min: -16, max: 16,  step: 0.1,   def: 4.0   },
    { id: 'mid',           label: 'MID',         x: 0.5327, y: 0.6918, r: 0.0238, min: -16, max: 16,  step: 0.1,   def: -4.0  },
    { id: 'treble',        label: 'TREBLE',      x: 0.5990, y: 0.6918, r: 0.0238, min: -16, max: 16,  step: 0.1,   def: 5.0   },
    { id: 'presence',      label: 'PRESENCE',    x: 0.6652, y: 0.6944, r: 0.0238, min: 0,   max: 1,   step: 0.001, def: 0.8   },
    { id: 'volume',        label: 'VOLUME',      x: 0.7329, y: 0.6918, r: 0.0238, min: 0,   max: 1,   step: 0.001, def: 0.85  },
    { id: 'output',        label: 'OUTPUT LEVEL',x: 0.8103, y: 0.6944, r: 0.0268, min: -30, max: 6,   step: 0.1,   def: -18.0 }
  ];

  const SWITCHES = [
    { id: 'boost', label: 'BOOST', x: 0.4263, y: 0.8479, r: 0.0156, def: 1 },
    { id: 'bite',  label: 'BITE',  x: 0.4993, y: 0.8479, r: 0.0156, def: 1 },
    { id: 'gate',  label: 'GATE',  x: 0.5729, y: 0.8479, r: 0.0158, def: 1 }
  ];

  const PRESET_RECT = { x: 0.771, y: 0.193, w: 0.138, h: 0.056 };
  const SAVE_RECT   = { x: 0.770, y: 0.260, w: 0.067, h: 0.052 };
  const DELETE_RECT = { x: 0.840, y: 0.260, w: 0.069, h: 0.052 };
  const CREDIT_RECT = { x: 336, y: 612, w: 138, h: 52 };
  const CAB_RECT    = { x: 882, y: 612, w: 164, h: 52 };   // logical units; in the original this window is empty

  const METERS = {
    in: {
      glass: { x: 0.0708, y: 0.4150, w: 0.0745, h: 0.4630, r: 7 },
      bars: [
        { x: 0.0932, w: 0.0096, yTop: 0.548, yBot: 0.835 },
        { x: 0.1150, w: 0.0106, yTop: 0.548, yBot: 0.835 }
      ],
      sigLed:  { x: 0.0858, y: 0.4917 },
      clipLed: { x: 0.0858, y: 0.5141 },
      txtLeft: 0.1014
    },
    out: {
      glass: { x: 0.8558, y: 0.4150, w: 0.0748, h: 0.4630, r: 7 },
      bars: [
        { x: 0.8724, w: 0.0112, yTop: 0.548, yBot: 0.835 },
        { x: 0.8946, w: 0.0112, yTop: 0.548, yBot: 0.835 }
      ],
      sigLed:  { x: 0.8680, y: 0.4917 },
      clipLed: { x: 0.8680, y: 0.5141 },
      txtLeft: 0.8832
    }
  };

  const params = { comp: 0 };
  const swAnimPos = {};
  KNOBS.forEach(k => params[k.id] = k.def);
  SWITCHES.forEach(s => { params[s.id] = s.def; swAnimPos[s.id] = s.def; });

  const FACTORY = 'Studio Master Reference';
  const presetState = { selected: FACTORY, stored: false, dirty: false };
  let irPath = '';                            // The cabinet IR file on the unit

  const audio = {
    inputDb: -90, outputDb: -90,
    inputPeak: 0, outputPeak: 0, rawOutputPeak: 0,
    inputClip: false, outputClip: false,
  };

  const vis = {

    // Knob halo rings & live studio compressor gain-reduction glow
    knobRing: 0,
    valves: 0,
    compGr: 0,

    // Meters
    inMeter: 0, outMeter: 0,
    inClipHold: 0, outClipHold: 0,
    hoverTarget: null, activeTarget: null
  };

  // --- Artwork: cropped layers, in 1920x1080 artwork pixels ---
  const layers = {};
  const suffix = root.dataset.ns || '';

  function defineLayer(name, x, y, w, h, original) {
    layers[name] = { name, original, x: x / FS, y: y / FS, w: w / FS, h: h / FS, img: null, requested: false, loaded: false };
  }
  defineLayer('chassis', 24, 34, 1872, 1024);
  defineLayer('knob', 0, 0, 166, 166);
  defineLayer('valves', 320, 426, 1284, 208);
  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }

  function loadLayer(name) {
    const layer = layers[name];
    if (layer.requested) return;
    layer.requested = true;
    const img = loadImage('/resources/art/' + name + '.webp' + suffix);
    img.then(result => { layer.img = result; layer.loaded = true; wake(); })
      .catch(() => { layer.requested = false; });
  }

  function ready(name) { return layers[name].loaded; }
  function blitFull(ctx, layer) { ctx.drawImage(layer.img, layer.x, layer.y, layer.w, layer.h); }

  function dbToMeterNorm(db) {
    if (!Number.isFinite(db) || db <= -60) return 0;
    if (db >= 0) return 1;
    return Math.pow((db + 60) / 60, 1.18);
  }

  // --- Photorealistic 3D Mechanical Bat Toggle Switch Renderer ---
  function drawMechanicalSwitch(ctx, s, pos, isHover) {
    const sx = s.x * W, sy = s.y * H;
    const rPx = s.r * W;
    const isOn = pos > 0.5;

    ctx.save();

    const outerGrad = ctx.createLinearGradient(sx - rPx, sy - rPx, sx + rPx, sy + rPx);
    outerGrad.addColorStop(0.0, '#4c475c');
    outerGrad.addColorStop(0.42, '#221f2c');
    outerGrad.addColorStop(1.0, '#0a080f');
    ctx.fillStyle = outerGrad;
    ctx.beginPath(); ctx.arc(sx, sy, rPx * 1.18, 0, Math.PI * 2); ctx.fill();

    const cavGrad = ctx.createRadialGradient(sx, sy, rPx * 0.18, sx, sy, rPx * 1.05);
    cavGrad.addColorStop(0.0, '#0d0b12');
    cavGrad.addColorStop(0.76, '#1a1724');
    cavGrad.addColorStop(1.0, '#09070e');
    ctx.fillStyle = cavGrad;
    ctx.beginPath(); ctx.arc(sx, sy, rPx * 1.04, 0, Math.PI * 2); ctx.fill();

    if (pos > 0.05) {
      // Dim subtle purple indicator at idle when ON, blazing bright purple ring when guitar plays!
      const ledPower = pos * (0.42 + vis.knobRing * 0.58);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const bloom = ctx.createRadialGradient(sx, sy, rPx * 0.55, sx, sy, rPx * 1.65);
      bloom.addColorStop(0.0, `rgba(200, 88, 255, ${0.42 * ledPower})`);
      bloom.addColorStop(0.55, `rgba(145, 38, 235, ${0.18 * ledPower})`);
      bloom.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = bloom;
      ctx.beginPath(); ctx.arc(sx, sy, rPx * 1.65, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = `rgba(235, 160, 255, ${Math.min(1, ledPower)})`;
      ctx.lineWidth = 2.8;
      ctx.shadowColor = 'rgba(182, 60, 255, 1.0)';
      ctx.shadowBlur = glow * (10 + vis.knobRing * 8);
      ctx.beginPath(); ctx.arc(sx, sy, rPx * 0.92, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    if (pos < 0.95) {
      ctx.save();
      ctx.globalAlpha = 1.0 - pos;
      ctx.strokeStyle = '#15121d';
      ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.arc(sx, sy, rPx * 0.92, 0, Math.PI * 2); ctx.stroke();

      ctx.strokeStyle = isHover ? 'rgba(130, 122, 152, 0.72)' : 'rgba(84, 78, 100, 0.65)';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(sx, sy, rPx * 0.99, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    const hexR = rPx * 0.64;
    ctx.save();
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI / 3) - Math.PI / 6;
      const hx = sx + Math.cos(a) * hexR;
      const hy = sy + Math.sin(a) * hexR;
      if (k === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    const nutGrad = ctx.createLinearGradient(sx - hexR, sy - hexR, sx + hexR, sy + hexR);
    nutGrad.addColorStop(0.0, isOn ? '#6e5e85' : '#5e596e');
    nutGrad.addColorStop(0.17, '#83798c');
    nutGrad.addColorStop(0.26, '#4a4551');
    nutGrad.addColorStop(0.45, '#2f2b3a');
    nutGrad.addColorStop(1.0, '#121019');
    ctx.fillStyle = nutGrad;
    ctx.fill();
    ctx.strokeStyle = isOn ? 'rgba(200, 155, 245, 0.55)' : 'rgba(128, 122, 146, 0.55)';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    // Fine machined facet highlights follow the existing hex hardware.
    ctx.lineWidth=.65;ctx.strokeStyle='rgba(236,223,247,.37)';
    ctx.beginPath();
    for(let k=3;k<=5;k++){const a=k*Math.PI/3-Math.PI/6;const x=sx+Math.cos(a)*hexR*.89,y=sy+Math.sin(a)*hexR*.89;k===3?ctx.moveTo(x,y):ctx.lineTo(x,y);}
    ctx.stroke();

    ctx.fillStyle = '#100e16';
    ctx.strokeStyle = isOn ? '#7e669e' : '#585368';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(sx, sy, rPx * 0.36, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();

    const dir = (0.5 - pos) * 2.0;
    const batLen = rPx * 0.78;
    const tipX = sx, tipY = sy + dir * batLen;
    const baseHalfW = 3.2, tipHalfW = 5.4;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.beginPath();
    ctx.ellipse(sx + 2.5, sy + dir * (batLen * 0.62) + 3.0, tipHalfW * 1.15, Math.abs(batLen * 0.65) + 4, 0, 0, Math.PI * 2);
    ctx.fill();

    const ballG = ctx.createRadialGradient(sx - 1.5, sy - 1.5, 0.5, sx, sy, 4.6);
    ballG.addColorStop(0, '#78738c'); ballG.addColorStop(1, '#181522');
    ctx.fillStyle = ballG;
    ctx.beginPath(); ctx.arc(sx, sy, 4.4, 0, Math.PI * 2); ctx.fill();

    ctx.beginPath();
    ctx.moveTo(sx - baseHalfW, sy);
    ctx.lineTo(tipX - tipHalfW, tipY);
    ctx.arc(tipX, tipY, tipHalfW, Math.PI, 0, dir > 0);
    ctx.lineTo(sx + baseHalfW, sy);
    ctx.closePath();

    const shaftGrad = ctx.createLinearGradient(sx - tipHalfW, sy, sx + tipHalfW, sy);
    shaftGrad.addColorStop(0.0, '#16141e');
    shaftGrad.addColorStop(0.28, isOn ? '#6c5d85' : '#635e73');
    shaftGrad.addColorStop(0.48, isOn ? '#d9c2f5' : '#b8b3c9');
    shaftGrad.addColorStop(0.72, isOn ? '#4f4068' : '#403c4d');
    shaftGrad.addColorStop(1.0, '#110f17');
    ctx.fillStyle = shaftGrad; ctx.fill();

    ctx.strokeStyle = isOn ? 'rgba(220, 175, 255, 0.55)' : 'rgba(148, 142, 168, 0.45)';
    ctx.lineWidth = 0.9; ctx.stroke();

    const capG = ctx.createRadialGradient(tipX - 1.8, tipY - (dir > 0 ? 1.8 : 2.2), 0.6, tipX, tipY, tipHalfW * 1.15);
    capG.addColorStop(0.0, isOn ? '#ffffff' : '#e4e0f0');
    capG.addColorStop(0.45, isOn ? '#a985d8' : '#7a758c');
    capG.addColorStop(1.0, '#1d1a26');
    ctx.fillStyle = capG;
    ctx.beginPath(); ctx.arc(tipX, tipY, tipHalfW, 0, Math.PI * 2); ctx.fill();

    if (pos > 0.1) {
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = `rgba(210, 115, 255, ${0.48 * pos})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tipX, tipY); ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // --- Unnumbered Glass-Covered Signal Meter + Physical Beveled Glass Overlay ---
  function drawMeter(ctx, m, level, sigOn, clipOn, clipStrength) {
    for (let i = 0; i < m.bars.length; i++) {
      const b = m.bars[i];
      const bx = b.x * W, bw = b.w * W;
      const yTop = b.yTop * H, yBot = b.yBot * H;
      const totalH = yBot - yTop;
      const litH = Math.max(0, Math.min(totalH, totalH * level));

      if (litH > 1) {
        const yStart = yBot - litH;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const grad = ctx.createLinearGradient(0, yBot, 0, yTop);
        grad.addColorStop(0.0, '#6a1cd4');
        grad.addColorStop(0.55, '#b649ff');
        grad.addColorStop(0.84, '#eb9aff');
        grad.addColorStop(0.95, clipOn ? '#ff3a5c' : '#ffe6ff');
        grad.addColorStop(1.0, '#ff264c');

        ctx.shadowColor = clipOn ? 'rgba(255, 45, 85, 0.9)' : 'rgba(182, 72, 255, 0.95)';
        ctx.shadowBlur = glow * 12;
        ctx.fillStyle = grad;
        ctx.fillRect(bx, yStart, bw, litH);

        ctx.fillStyle = 'rgba(255, 240, 255, 0.72)';
        ctx.fillRect(bx + bw * 0.28, yStart, bw * 0.44, litH);
        ctx.restore();
      }
    }

    // Crisp 3D recessed hardware LED sockets + tight bounded optical jewels (ZERO overlap with SIGNAL/CLIP at 100% peak!)
    const drawJewelLed = (lx, ly, isOn, isClip, strength) => {
      const rBez = 3.5;
      const rCav = 2.6;
      const clipRight = m.txtLeft * W - 6.0; // Hard boundary 6 logical px left of SIGNAL/CLIP text

      ctx.save();

      // 1. 3D recessed gunmetal bezel ring
      const bezG = ctx.createLinearGradient(lx - rBez, ly - rBez, lx + rBez, ly + rBez);
      bezG.addColorStop(0.0, '#62606e');
      bezG.addColorStop(0.5, '#34323c');
      bezG.addColorStop(1.0, '#141319');
      ctx.fillStyle = bezG;
      ctx.beginPath(); ctx.arc(lx, ly, rBez, 0, Math.PI * 2); ctx.fill();

      // 2. Dark ruby glass jewel cavity (always visible when OFF as realistic hardware socket)
      ctx.fillStyle = isOn ? '#470a10' : (isClip ? '#1c090d' : '#210b0f');
      ctx.beginPath(); ctx.arc(lx, ly, rCav, 0, Math.PI * 2); ctx.fill();

      if (!isOn) {
        // Subtle unlit glass dome specular pinpoint
        ctx.fillStyle = 'rgba(235, 225, 232, 0.42)';
        ctx.beginPath(); ctx.arc(lx - 0.85, ly - 0.85, 0.72, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        return;
      }

      const power = isClip ? Math.min(1.0, 0.72 + strength * 0.28) : 1.0;

      // 3. Tight bounded optical halo (strictly NO shadowBlur; max r=5.8/6.4px + hard clip well clear of text!)
      ctx.save();
      ctx.beginPath();
      ctx.rect(m.glass.x * W, m.glass.y * H, Math.max(0, clipRight - m.glass.x * W), m.glass.h * H);
      ctx.clip();
      ctx.globalCompositeOperation = 'screen';
      const rHalo = isClip ? 6.4 : 5.8;
      const haloG = ctx.createRadialGradient(lx, ly, 0.8, lx, ly, rHalo);
      if (isClip) {
        haloG.addColorStop(0.00, `rgba(255, 32, 58, ${0.85 * power})`);
        haloG.addColorStop(0.45, `rgba(255, 20, 44, ${0.38 * power})`);
        haloG.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
      } else {
        haloG.addColorStop(0.00, 'rgba(255, 96, 62, 0.68)');
        haloG.addColorStop(0.45, 'rgba(255, 72, 42, 0.28)');
        haloG.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = haloG;
      ctx.beginPath(); ctx.arc(lx, ly, rHalo, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // 4. Luminous jewel dome interior + hot inner core + glass specular catchlight
      const domeG = ctx.createRadialGradient(lx - 0.5, ly - 0.5, 0.3, lx, ly, rCav);
      if (isClip) {
        domeG.addColorStop(0.00, '#ffe8ec');
        domeG.addColorStop(0.45, `rgba(255, 58, 80, ${0.95 * power})`);
        domeG.addColorStop(1.00, '#8a0e22');
      } else {
        domeG.addColorStop(0.00, '#fff2df');
        domeG.addColorStop(0.45, '#ff8e58');
        domeG.addColorStop(1.00, '#962814');
      }
      ctx.fillStyle = domeG;
      ctx.beginPath(); ctx.arc(lx, ly, rCav * 0.96, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath(); ctx.arc(lx - 0.75, ly - 0.75, 0.62, 0, Math.PI * 2); ctx.fill();

      ctx.restore();
    };

    drawJewelLed(m.sigLed.x * W,  m.sigLed.y * H,  sigOn,  false, 1.0);
    drawJewelLed(m.clipLed.x * W, m.clipLed.y * H, clipOn, true,  clipStrength);

    const g = m.glass;
    const gx = g.x * W, gy = g.y * H, gw = g.w * W, gh = g.h * H;
    ctx.save();
    roundRectPath(ctx, gx, gy, gw, gh, g.r);
    ctx.clip();

    const refl1 = ctx.createLinearGradient(gx - gw * 0.2, gy, gx + gw * 1.1, gy + gh * 0.65);
    refl1.addColorStop(0.00, 'rgba(255, 255, 255, 0.00)');
    refl1.addColorStop(0.22, 'rgba(235, 240, 255, 0.04)');
    refl1.addColorStop(0.32, 'rgba(255, 255, 255, 0.16)');
    refl1.addColorStop(0.38, 'rgba(255, 255, 255, 0.03)');
    refl1.addColorStop(0.62, 'rgba(225, 215, 255, 0.00)');
    refl1.addColorStop(0.74, 'rgba(245, 240, 255, 0.11)');
    refl1.addColorStop(0.80, 'rgba(255, 255, 255, 0.02)');
    refl1.addColorStop(1.00, 'rgba(255, 255, 255, 0.00)');
    ctx.fillStyle = refl1;
    ctx.fillRect(gx, gy, gw, gh);

    const edgeRefl = ctx.createLinearGradient(gx, gy, gx + gw, gy);
    edgeRefl.addColorStop(0.00, 'rgba(220, 225, 255, 0.22)');
    edgeRefl.addColorStop(0.07, 'rgba(255, 255, 255, 0.03)');
    edgeRefl.addColorStop(0.50, 'rgba(0, 0, 0, 0.00)');
    edgeRefl.addColorStop(0.93, 'rgba(215, 195, 255, 0.04)');
    edgeRefl.addColorStop(1.00, 'rgba(225, 210, 255, 0.24)');
    ctx.fillStyle = edgeRefl;
    ctx.fillRect(gx, gy, gw, gh);

    const pRefr = Math.min(0.42, level * 0.36 + vis.cracklePower * 0.14);
    if (pRefr > 0.04) {
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = `rgba(212, 132, 255, ${pRefr})`;
      ctx.lineWidth = 3.0;
      roundRectPath(ctx, gx + 2, gy + 2, gw - 4, gh - 4, g.r - 1);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.strokeStyle = 'rgba(235, 238, 255, 0.34)';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, gx + 1, gy + 1, gw - 2, gh - 2, g.r);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(8, 6, 14, 0.45)';
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, gx + 3, gy + 3, gw - 6, gh - 6, Math.max(2, g.r - 2));
    ctx.stroke();

    ctx.restore();
  }

  function drawPresetSection(ctx) {
    const x = PRESET_RECT.x * W, y = PRESET_RECT.y * H;
    const w = PRESET_RECT.w * W, h = PRESET_RECT.h * H;
    const isPresetHover = (vis.hoverTarget === 'preset');

    ctx.save();
    if (isPresetHover) {
      ctx.strokeStyle = 'rgba(205, 130, 255, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }

    const glass=ctx.createLinearGradient(x,y,x+w,y+h);
    glass.addColorStop(0,'rgba(233,224,255,.055)');
    glass.addColorStop(.24,'rgba(233,224,255,.012)');
    glass.addColorStop(.7,'rgba(0,0,0,0)');
    glass.addColorStop(1,'rgba(211,195,241,.045)');
    ctx.fillStyle=glass;roundRectPath(ctx,x+1,y+1,w-2,h-2,3);ctx.fill();
    const rawName = (presetState.selected || 'STUDIO MASTER').replace(/_/g, ' ').toUpperCase();
    const displayName = (presetState.dirty ? '* ' : '') + rawName;
    ctx.fillStyle = '#efe2ff';
    ctx.shadowColor = 'rgba(182, 85, 255, 0.75)';
    ctx.shadowBlur = glow * 7;
    ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitText(ctx, displayName, w - 18), x + w * 0.5, y + h * 0.52);

    if (vis.hoverTarget === 'save' || vis.hoverTarget === 'delete') {
      const r = vis.hoverTarget === 'save' ? SAVE_RECT : DELETE_RECT;
      ctx.shadowBlur = glow * 10;
      ctx.shadowColor = vis.hoverTarget === 'delete' ? 'rgba(255, 58, 92, 0.7)' : 'rgba(195, 110, 255, 0.75)';
      ctx.strokeStyle = vis.hoverTarget === 'delete' ? 'rgba(255, 92, 118, 0.75)' : 'rgba(212, 145, 255, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(r.x * W, r.y * H, r.w * W, r.h * H);
    }
    ctx.restore();
  }

  // New for MOD: small steel plates for what the original face doesn't have
  function drawPlate(ctx, { x, y, w, h }) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = glow * 16;
    const steel = ctx.createLinearGradient(x, y, x + w * 0.25, y + h);
    steel.addColorStop(0, '#2b2a2e');
    steel.addColorStop(0.5, '#1b1a1e');
    steel.addColorStop(1, '#121115');
    ctx.fillStyle = steel;
    roundRectPath(ctx, x, y, w, h, 4); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(214, 205, 230, 0.20)'; ctx.lineWidth = 0.8;
    roundRectPath(ctx, x + 1, y + 1, w - 2, h - 2, 3.4); ctx.stroke();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)'; ctx.lineWidth = 1;
    roundRectPath(ctx, x, y, w, h, 4); ctx.stroke();

    for (const [sx, sy] of [[x + 7, y + 7.5], [x + w - 7, y + 7.5]]) {
      const head = ctx.createRadialGradient(sx - 1, sy - 1, 0.3, sx, sy, 3.2);
      head.addColorStop(0, '#77747f'); head.addColorStop(1, '#232127');
      ctx.fillStyle = head;
      ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(sx - 1.8, sy + 1.2); ctx.lineTo(sx + 1.8, sy - 1.2); ctx.stroke();
    }
  }

  // Who ported it: the HLG logo (four slanted bars, traced from HLG's own file) and the name
  const HLG_BARS = [[68, 226, 160, 182, 160, 408, 68, 452], [231, 86, 323, 42, 323, 268, 231, 312],
    [231, 366, 323, 322, 323, 548, 231, 592], [389, 283, 481, 239, 481, 465, 389, 509]];
  function drawCredit(ctx) {
    const { x, y, w, h } = CREDIT_RECT, size = 40 / 550;      // the logo is 413 x 550 in that file
    ctx.save();
    drawPlate(ctx, CREDIT_RECT);
    ctx.fillStyle = '#efe9f8';
    ctx.beginPath();
    for (const bar of HLG_BARS) {
      for (let i = 0; i < 8; i += 2) {
        ctx[i ? 'lineTo' : 'moveTo'](x + 8 + (bar[i] - 68) * size, y + h / 2 + (bar[i + 1] - 317) * size);
      }
      ctx.closePath();
    }
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const middle = x + 46 + (w - 54) / 2;
    ctx.font = '700 8.5px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
    ctx.fillStyle = '#c9c4d2';
    ctx.fillText('PORTED BY', middle, y + h / 2 - 8);
    ctx.font = '800 10.5px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
    ctx.fillStyle = '#efe9f8';
    ctx.fillText('HLG AUDIO LABS', middle, y + h / 2 + 6, w - 54);
    ctx.restore();
  }

  // New for MOD: a plate with a display for the cabinet in use
  function cabinetName() {
    const cab = Math.round(ports.cab);
    if (cab === 0) return 'ORIGINAL';
    if (cab === 2) return 'NO CABINET';
    if (!irPath) return 'PICK AN IR';
    return irPath.split('/').pop().replace(/\.[^.]*$/, '').replace(/_/g, ' ').toUpperCase();
  }
  function drawCabinet(ctx) {
    const { x, y, w, h } = CAB_RECT, hover = vis.hoverTarget === 'cab';
    const lit = Math.round(ports.cab) !== 1 || levels.ir_loaded > 0.5;
    ctx.save();
    drawPlate(ctx, CAB_RECT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 8.5px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
    ctx.fillStyle = '#c9c4d2';
    ctx.fillText('C A B I N E T', x + w / 2, y + 8.5);

    const dx = x + 6, dy = y + 16, dw = w - 12, dh = h - 22;
    const screen = ctx.createLinearGradient(dx, dy, dx, dy + dh);
    screen.addColorStop(0, '#0a060f');
    screen.addColorStop(1, '#1a0d2a');
    ctx.fillStyle = screen;
    roundRectPath(ctx, dx, dy, dw, dh, 2.5); ctx.fill();
    ctx.strokeStyle = hover ? 'rgba(205, 130, 255, 0.85)' : 'rgba(150, 84, 214, 0.45)';
    ctx.lineWidth = hover ? 1.5 : 1;
    ctx.stroke();

    ctx.fillStyle = lit ? '#efe2ff' : '#ff9aa8';
    ctx.shadowColor = lit ? 'rgba(182, 85, 255, 0.75)' : 'rgba(255, 58, 92, 0.7)';
    ctx.shadowBlur = glow * 7;
    ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
    ctx.fillText(fitText(ctx, cabinetName(), dw - 12), dx + dw / 2, dy + dh * 0.54);
    ctx.restore();
  }

  function fitText(ctx, text, width) {
    while (ctx.measureText(text).width > width && text.length > 4) text = text.slice(0, -2) + '…';
    return text;
  }

  function renderFrame(ctx, dt, time) {

    // 0. Unlit chassis
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1.0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, -scale * FACE.x, -scale * FACE.y);
    blitFull(ctx, layers.chassis);

    // The lit valves: one picture over the dark ones, stronger the harder you play
    if (ready('valves')) {
      ctx.globalAlpha = power * (0.2 + 0.8 * vis.valves);
      blitFull(ctx, layers.valves);
      ctx.globalAlpha = 1;
    }
    drawCredit(ctx);
    drawCabinet(ctx);
    // Bypassed: the picture goes dark
    if (power < 1) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `rgba(4, 2, 8, ${0.5 * (1 - power)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }

    // 3. Unnumbered Glass-Covered INPUT & OUTPUT Meters
    drawMeter(ctx, METERS.in,  vis.inMeter,  vis.inMeter > 0.04,  vis.inClipHold > 0.02,  vis.inClipHold);
    drawMeter(ctx, METERS.out, vis.outMeter, vis.outMeter > 0.04, vis.outClipHold > 0.02, vis.outClipHold);

    // 4. All 10 Interactive Rotary Knobs
    //    INPUT LEVEL knob turns neon lime-green ONLY when Studio Comp is activated (double-click to toggle);
    //    when Studio Comp is OFF, INPUT LEVEL reverts cleanly back to electric purple like all other knobs!
    const compActivated = (params.comp > 0.5);
    for (let i = 0; i < KNOBS.length; i++) {
      const k = KNOBS[i];
      const norm = (params[k.id] - k.min) / (k.max - k.min);
      const angle = (-135 + norm * 270) * Math.PI / 180;
      const kx = k.x * W, ky = k.y * H;
      const rPx = k.r * W;
      const isActive = (vis.activeTarget === k.id || vis.hoverTarget === k.id);
      const isInputGreen = (k.id === 'input') && compActivated;

      // When Studio Comp is ON, INPUT knob stays visibly lit green even at idle (0.46) and surges brighter with input & GR;
      // when Studio Comp is OFF, INPUT knob behaves identically to the other 9 knobs (0.00 in silence, purple when active).
      const ringAlpha = isInputGreen
        ? Math.min(0.96, Math.max(0.46, 0.46 + vis.knobRing * 0.42 + vis.compGr * 0.44 + (isActive ? 0.18 : 0.0)))
        : Math.min(0.84, vis.knobRing * 0.82 + (isActive ? 0.32 : 0.0));

      const ringLit = ringAlpha * power;
      if (ringLit > 0.015) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = isInputGreen
          ? `rgba(116, 246, 54, ${ringLit * 0.74})`
          : `rgba(182, 74, 255, ${ringLit * 0.65})`;
        ctx.lineWidth = isActive ? 4.4 : 3.6;
        ctx.shadowColor = isInputGreen
          ? 'rgba(102, 242, 38, 1.0)'
          : 'rgba(182, 68, 255, 1.0)';
        ctx.shadowBlur = glow * (isInputGreen
          ? (10 + vis.knobRing * 6 + vis.compGr * 8)
          : (10 + vis.knobRing * 8));
        ctx.beginPath();
        ctx.arc(kx, ky, rPx * 1.03, (-135 - 90) * Math.PI / 180, (135 - 90) * Math.PI / 180);
        ctx.stroke();

        // Bright active value arc
        ctx.strokeStyle = isInputGreen
          ? `rgba(216, 255, 158, ${ringLit})`
          : `rgba(232, 165, 255, ${ringLit})`;
        ctx.lineWidth = isActive ? 3.0 : 2.3;
        ctx.beginPath();
        ctx.arc(kx, ky, rPx * 1.03, (-135 - 90) * Math.PI / 180, (-135 + norm * 270 - 90) * Math.PI / 180);
        ctx.stroke();
        ctx.restore();
      }

      if (ready('knob')) {
        ctx.save();
        ctx.translate(kx, ky);
        ctx.rotate(angle);
        const drawR = rPx * 0.87;
        ctx.drawImage(layers.knob.img, -drawR, -drawR, drawR * 2, drawR * 2);
        // Polished bevel: narrow edge reflex, not a flat painted disc.
        ctx.strokeStyle='rgba(229,220,239,.21)'; ctx.lineWidth=.72;
        ctx.beginPath();ctx.arc(0,0,drawR*.92,Math.PI*1.03,Math.PI*1.77);ctx.stroke();
        ctx.strokeStyle='rgba(0,0,0,.55)'; ctx.lineWidth=1;
        ctx.beginPath();ctx.arc(0,0,drawR*.96,0.05,Math.PI*.96);ctx.stroke();
        ctx.strokeStyle = isActive
          ? '#ffffff'
          : (isInputGreen ? '#dcffb0' : '#e8d9ff');
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.shadowColor = isInputGreen
          ? 'rgba(116, 246, 54, 0.92)'
          : 'rgba(190, 95, 255, 0.85)';
        ctx.shadowBlur = glow * (isActive ? 8 : (isInputGreen ? 6 : 3));
        ctx.beginPath();
        ctx.moveTo(0, -drawR * 0.42);
        ctx.lineTo(0, -drawR * 0.86);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. All 3 Solid 3D Mechanical Bat Toggle Switches (BOOST, BITE, GATE)
    for (let i = 0; i < SWITCHES.length; i++) {
      const s = SWITCHES[i];
      const targetPos = params[s.id] > 0.5 ? 1.0 : 0.0;
      swAnimPos[s.id] += (targetPos - swAnimPos[s.id]) * (1.0 - Math.exp(-dt / 0.018));
      if (Math.abs(targetPos - swAnimPos[s.id]) < 0.002) swAnimPos[s.id] = targetPos;
      drawMechanicalSwitch(ctx, s, swAnimPos[s.id], vis.hoverTarget === s.id);
    }

    // 7. Live Shared Preset Display + SAVE / DELETE
    drawPresetSection(ctx);

    // 8. Engraved labels are part of the registered chassis, not a floating white overlay.
  }

  // Meters, clip lights and the knob rings follow the levels
  function stepDynamics(dt) {
    const follow = (now, target, rise, fall) => now + (target - now) * (1 - Math.exp(-dt / (target > now ? rise : fall)));
    vis.inMeter = follow(vis.inMeter, dbToMeterNorm(audio.inputDb), 0.03, 0.18);
    vis.outMeter = follow(vis.outMeter, dbToMeterNorm(audio.outputDb), 0.03, 0.18);
    vis.valves = follow(vis.valves, Math.max(0, Math.min(1, (audio.inputDb + 48) / 36)), 0.04, 0.35);
    vis.knobRing = follow(vis.knobRing, Math.max(0, Math.min(1, (audio.inputDb + 44) / 40)), 0.03, 0.22);
    vis.inClipHold = audio.inputClip ? 1 : Math.max(0, vis.inClipHold - dt * 1.6);
    vis.outClipHold = audio.outputClip ? 1 : Math.max(0, vis.outClipHold - dt * 1.6);
  }

  // ======================================================================================
  // PLUGIN PORTS -> ANIMATION
  // ======================================================================================
  const PORT_TO_PARAM = { gate_threshold: 'gateThreshold' };
  const PRESET_PORTS = ['input', 'gain', 'scream', 'gate_threshold', 'bass', 'mid', 'treble', 'presence', 'volume',
    'output', 'boost', 'bite', 'gate', 'boost_gain', 'depth', 'contour', 'comp', 'cab', 'ir_level'];
  const FACTORY_VALUES = { input: 0, gain: .9, scream: .6, gate_threshold: -60, bass: 4, mid: -4, treble: 5, presence: .8,
    volume: .85, output: -18, boost: 1, bite: 1, gate: 1, boost_gain: .65, depth: .45, contour: 0, comp: 0, cab: 0, ir_level: 0 };
  const ports = Object.assign({ lv2_enabled: 1 }, FACTORY_VALUES);
  const levels = {
    in_level: -90, out_level: -90, raw_level: -90, ir_loaded: 0,
  };
  let power = 1;                              // 0 = bypassed and dark, 1 = lit

  function setPort(symbol, value) {
    if (symbol === ':bypass') { ports.lv2_enabled = value > 0.5 ? 0 : 1; wake(); return; }
    if (symbol in levels) {
      if (levels[symbol] !== value) { levels[symbol] = value; wake(); }
      return;
    }
    if (!(symbol in ports)) return;
    ports[symbol] = value;
    params[PORT_TO_PARAM[symbol] || symbol] = value;
    checkDirty(symbol);
    wake();
  }

  const linear = db => (db <= -90 ? 0 : Math.pow(10, db / 20));

  // The desktop editor's telemetry, rebuilt from the output ports
  function readLevels(dt) {
    const lit = ports.lv2_enabled > 0.5;
    power += ((lit ? 1 : 0) - power) * (1 - Math.exp(-dt / 0.09));
    if (Math.abs(power - (lit ? 1 : 0)) < 0.004) power = lit ? 1 : 0;

    audio.inputDb = levels.in_level;
    audio.outputDb = levels.out_level;
    audio.inputPeak = lit ? linear(levels.in_level) : 0;
    audio.outputPeak = linear(levels.out_level);
    audio.rawOutputPeak = lit ? linear(levels.raw_level) : 0;
    audio.inputClip = levels.in_level >= 0;
    audio.outputClip = audio.rawOutputPeak >= 0.95;
  }

  // ======================================================================================
  // CONTROLS
  // mod-ui's own widgets do the dragging, so addressing and undo keep working. They are
  // invisible, over the canvas; this only adds the hover light and the double clicks.
  // ======================================================================================
  const toast = root.querySelector('.ls-toast');
  let toastTimer = null;
  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2000);
  }

  // Changes a control from here, unless a knob or footswitch on the device owns it
  function sendPort(symbol, value) {
    const widgets = $(root).add(settings).find('[mod-role=input-control-port][mod-port-symbol=' + symbol + ']');
    if (widgets.hasClass('disabled')) { showToast('ASSIGNED TO THE UNIT'); return false; }
    setPort(symbol, value);
    funcs.set_port_value(symbol, value);
    return true;
  }

  function doubleClick(symbol, shift) {
    if (symbol === 'input' && !shift) {
      const on = ports.comp > 0.5 ? 0 : 1;
      if (sendPort('comp', on)) showToast(on ? 'STUDIO COMP: ON' : 'STUDIO COMP: OFF');
    } else {
      sendPort(symbol, FACTORY_VALUES[symbol]);
    }
  }

  function setHover(id) { vis.hoverTarget = id; wake(); }
  function trackHover(element, id) {
    element.addEventListener('mouseenter', () => setHover(id));
    element.addEventListener('mouseleave', () => { if (vis.hoverTarget === id) setHover(null); });
  }

  root.querySelectorAll('.ls-knob').forEach(knob => {
    const symbol = knob.getAttribute('mod-port-symbol');
    const id = PORT_TO_PARAM[symbol] || symbol;
    trackHover(knob, id);
    const release = () => { vis.activeTarget = null; document.removeEventListener('mouseup', release); };
    knob.addEventListener('mousedown', () => {
      vis.activeTarget = id;
      document.addEventListener('mouseup', release);
    });
    knob.addEventListener('dblclick', e => doubleClick(symbol, e.shiftKey));
    // mod-ui steps a knob on every click, which would spoil a double click
    root.addEventListener('click', e => { if (e.target === knob) e.stopPropagation(); }, true);

    let tapped = 0, moved = false;
    knob.addEventListener('touchstart', () => { vis.activeTarget = id; moved = false; }, { passive: true });
    knob.addEventListener('touchmove', () => { moved = true; }, { passive: true });
    knob.addEventListener('touchend', e => {
      vis.activeTarget = null;
      const now = e.timeStamp;
      if (!moved && now - tapped < 350) { doubleClick(symbol, false); tapped = 0; }
      else tapped = moved ? 0 : now;
    });
  });
  root.querySelectorAll('.ls-switch').forEach(s => trackHover(s, s.getAttribute('mod-port-symbol')));

  // ======================================================================================
  // PRESETS. On a unit the panel works mod-ui's own preset list, so the presets live on the
  // device and are the same everywhere. Presets saved in this browser by version 1.0 stay
  // usable; without a unit behind the page (a preview) new ones are kept there too.
  // ======================================================================================
  const STORE = 'lil-slam2-lite.presets';
  const presetList = root.querySelector('.ls-preset-list');
  const cabList = root.querySelector('.ls-cab-list');
  const nameForm = root.querySelector('.ls-preset-name');
  const nameInput = nameForm.querySelector('input');
  const bank = settings.find('.mod-presets');
  const onDevice = bank.length > 0 && bank.data('enabled') !== undefined;
  const bankItems = '.mod-preset-factory [mod-role=enumeration-option], .mod-preset-user [mod-role=enumeration-option]';

  function closePanels() { [presetList, cabList, nameForm].forEach(panel => panel.classList.remove('show')); }
  function toggleList(list, fill) {
    const open = list.classList.contains('show');
    closePanels();
    if (open) return;
    list.textContent = '';
    fill();
    list.classList.add('show');
  }
  function addRow(list, text, current, action) {
    const row = document.createElement('div');
    row.textContent = text;
    if (current) row.className = 'current';
    if (action) row.addEventListener('click', () => { closePanels(); action(); });
    else row.className = 'note';
    list.appendChild(row);
    return row;
  }

  // -- Kept in this browser --
  function readStore() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }
  function writeStore(store) {
    try { localStorage.setItem(STORE, JSON.stringify(store)); return true; } catch (e) { return false; }
  }

  // What the controls are compared with, for the * in front of a changed preset's name.
  // A preset on the device arrives control by control, so the reference follows for a moment.
  let reference = FACTORY_VALUES, settling = 0;
  function checkDirty(symbol) {
    if (symbol && performance.now() < settling) reference[symbol] = ports[symbol];
    presetState.dirty = PRESET_PORTS.some(s => typeof reference[s] === 'number' && Math.abs(ports[s] - reference[s]) > 1e-3);
  }
  function showPreset(name, stored, values) {
    presetState.selected = name;
    presetState.stored = stored;              // in this browser
    reference = values;
    checkDirty();
    wake();
  }
  function currentValues() {
    const values = {};
    PRESET_PORTS.forEach(s => { values[s] = ports[s]; });
    return values;
  }
  function applyPreset(name, stored, values) {
    showPreset(name, stored, values);
    PRESET_PORTS.forEach(s => {
      if (typeof values[s] === 'number' && Math.abs(ports[s] - values[s]) > 1e-6) sendPort(s, values[s]);
    });
  }

  // -- Kept on the device --
  let followed = null;
  function currentItem() { return bank.find(bankItems).filter('.selected').first(); }
  function followDevice() {                   // mod-ui marks the current preset, whoever loaded it
    const item = currentItem(), uri = item.attr('mod-uri') || null;
    if (uri === followed) return;
    followed = uri;
    if (uri) { settling = performance.now() + 1500; showPreset(item.text().trim(), false, currentValues()); }
    else if (!presetState.stored) showPreset(FACTORY, false, FACTORY_VALUES);
  }
  if (onDevice) {
    new MutationObserver(followDevice).observe(bank[0], { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'mod-uri'] });
  }
  function pressBankButton(name) {
    const button = bank.find('.preset-btn-' + name);
    if (!button.length || button.hasClass('disabled')) return false;
    button.click();
    return true;
  }

  function openPresets() {
    toggleList(presetList, () => {
      if (onDevice) {
        const busy = !bank.data('enabled');   // a footswitch or knob steps through the presets
        bank.find(bankItems).each((i, el) => addRow(presetList, el.textContent.trim(), el.classList.contains('selected') && !presetState.stored,
          () => {
            if (busy) { showToast('PRESETS ARE ASSIGNED TO THE UNIT'); return; }
            presetState.stored = false;
            if (el.getAttribute('mod-uri') === followed) followed = null;
            el.click();
            followDevice();
          }));
      } else {
        addRow(presetList, FACTORY, presetState.selected === FACTORY, () => applyPreset(FACTORY, false, FACTORY_VALUES));
      }
      const store = readStore(), names = Object.keys(store).sort();
      if (onDevice && names.length) addRow(presetList, 'In this browser only:');
      names.forEach(name => addRow(presetList, name, presetState.stored && name === presetState.selected,
        () => applyPreset(name, true, store[name])));
    });
  }

  function openSave() {
    if (!onDevice) {
      closePanels();
      nameInput.value = presetState.stored ? presetState.selected : '';
      nameForm.classList.add('show');
      nameInput.focus();
      nameInput.select();
      return;
    }
    const saveAs = () => { closePanels(); presetState.stored = false; pressBankButton('save-as'); };
    if (presetState.stored || !currentItem().attr('mod-path')) { saveAs(); return; }
    toggleList(presetList, () => {
      addRow(presetList, 'Save over "' + presetState.selected + '"', false, () => {
        if (!pressBankButton('save')) return;
        showPreset(presetState.selected, false, currentValues());
        showToast('PRESET SAVED');
      });
      addRow(presetList, 'Save as new...', false, saveAs);
    });
  }

  function saveInBrowser() {
    const name = nameInput.value.trim().slice(0, 40);
    if (!name) return;
    if (name === FACTORY) { showToast('THAT NAME IS TAKEN'); return; }
    const store = readStore(), values = currentValues();
    Object.defineProperty(store, name, { value: values, enumerable: true, configurable: true, writable: true });
    closePanels();
    if (!writeStore(store)) { showToast('THIS BROWSER BLOCKS STORAGE'); return; }
    showPreset(name, true, values);
    showToast('PRESET SAVED');
  }

  let deleteArmed = 0;
  function deletePreset() {
    closePanels();
    if (!presetState.stored && !(onDevice && currentItem().attr('mod-path'))) { showToast('FACTORY PRESET'); return; }
    if (Date.now() > deleteArmed) {
      deleteArmed = Date.now() + 2000;
      showToast('CLICK DELETE AGAIN');
      return;
    }
    deleteArmed = 0;
    if (presetState.stored) {
      const store = readStore();
      delete store[presetState.selected];
      writeStore(store);
      showPreset(FACTORY, false, FACTORY_VALUES);
    } else if (!pressBankButton('delete')) {
      showToast('PRESETS ARE ASSIGNED TO THE UNIT');
      return;
    }
    showToast('PRESET DELETED');
  }

  // ======================================================================================
  // CABINET: the original's, an impulse response from the unit's files, or none
  // ======================================================================================
  const IR_URI = 'https://github.com/danimourinho/lil-slam2-lite#ir';
  const IR_FOLDER = 'Speaker Cabinets IRs';
  const CAB_ORIGINAL = 0, CAB_IR = 1, CAB_OFF = 2;

  function setParameter(uri, value) {
    if (uri !== IR_URI) return;
    irPath = typeof value === 'string' && value !== 'None' ? value : '';
    wake();
  }
  function loadIr(path) {
    setParameter(IR_URI, path);
    funcs.patch_set(IR_URI, 'p', path);
    sendPort('cab', CAB_IR);
  }

  function openCabinet() {
    toggleList(cabList, () => {
      const cab = Math.round(ports.cab);
      addIrLevel();
      addRow(cabList, 'Original cabinet', cab === CAB_ORIGINAL, () => sendPort('cab', CAB_ORIGINAL));
      addRow(cabList, 'No cabinet', cab === CAB_OFF, () => sendPort('cab', CAB_OFF));
      const waiting = addRow(cabList, 'Looking for IR files...');
      fetch('/files/list?types=cabsim').then(r => r.json()).then(reply => {
        const files = reply.files.filter(f => /\.wav$/i.test(f.basename));
        waiting.textContent = files.length ? 'IR files:' : 'No WAV files in "' + IR_FOLDER + '" yet. Add them with the file manager.';
        files.forEach(f => addRow(cabList, (f.dirname ? f.dirname + ' / ' : '') + f.basename.replace(/\.wav$/i, ''),
          cab === CAB_IR && f.fullname === irPath, () => loadIr(f.fullname)).title = f.basename);
      }).catch(() => { waiting.textContent = 'The unit did not send its list of files.'; });
    });
  }
  function addIrLevel() {
    const row = document.createElement('div'), value = document.createElement('span');
    row.className = 'level';
    const show = () => { value.textContent = 'IR level ' + (ports.ir_level > 0 ? '+' : '') + ports.ir_level.toFixed(0) + ' dB'; };
    const step = (text, by) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      button.addEventListener('click', () => { sendPort('ir_level', Math.max(-24, Math.min(12, Math.round(ports.ir_level) + by))); show(); });
      return button;
    };
    show();
    row.append(step('\u2212', -1), value, step('+', 1));
    cabList.appendChild(row);
  }

  // Buttons must not start a drag of the whole pedal, and typing must not reach mod-ui's shortcuts
  ['mousedown', 'touchstart'].forEach(type => root.querySelectorAll('.ls-button, .ls-list, .ls-preset-name')
    .forEach(el => el.addEventListener(type, e => e.stopPropagation(), { passive: true })));
  ['keydown', 'keyup', 'keypress'].forEach(type => nameInput.addEventListener(type, e => {
    e.stopPropagation();
    if (type === 'keydown' && e.key === 'Escape') closePanels();
  }));
  nameForm.addEventListener('submit', e => { e.preventDefault(); saveInBrowser(); });
  [['.ls-preset', 'preset', openPresets], ['.ls-save', 'save', openSave], ['.ls-delete', 'delete', deletePreset], ['.ls-cab', 'cab', openCabinet]]
    .forEach(([selector, id, action]) => {
      const button = root.querySelector(selector);
      trackHover(button, id);
      button.addEventListener('click', action);
    });

  // THE LOOP: 30 frames a second while something moves, and no frames at all otherwise
  let running = false, visible = true, asleep = true;
  let lastFrame = 0, lastMotion = 0;
  let watcher = null;

  function wake() {
    lastMotion = performance.now();
    if (running && asleep) { asleep = false; requestAnimationFrame(loop); }
  }
  function loop(now) {
    asleep = !running || !visible || (now - lastMotion > 1500 && vis.activeTarget === null);
    if (asleep) return;
    requestAnimationFrame(loop);
    if (now - lastFrame < 30 || !ready('chassis') || !root.isConnected) return;
    const dt = Math.min(0.1, Math.max(0.001, (now - lastFrame) * 0.001));
    lastFrame = now;
    readLevels(dt);
    stepDynamics(dt);
    renderFrame(mainCtx, dt, now * 0.001);
    if (ready('knob')) root.classList.add('live');
  }

  function start() {
    if (running) return;
    Object.keys(layers).forEach(loadLayer);
    if (window.IntersectionObserver && !watcher) {
      watcher = new IntersectionObserver(entries => { visible = entries[entries.length - 1].isIntersecting; if (visible) wake(); });
      watcher.observe(root);
    }
    running = true;
    asleep = true;
    wake();
  }
  function stop() {
    running = false;
    if (watcher) { watcher.disconnect(); watcher = null; visible = true; }
  }

  return {
    start, stop, setParameter,
    setPort(symbol, value) { setPort(symbol, value); if (!running && root.isConnected) start(); }
  };
  }
}
