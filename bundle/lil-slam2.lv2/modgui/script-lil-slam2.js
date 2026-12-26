/*
 * Lil Slam2 for MOD - live face.
 * Copyright (C) 2026 Slime Studios (original UI, artwork and animation)
 * Adapted for mod-ui: a pre-baked artwork set, a canvas the size of the amp,
 * mod-ui's own control widgets, levels taken from the plugin's output ports,
 * mod-ui's own presets behind the preset panel, and a cabinet display (new).
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * tools/make_lite.py makes the LITE version's script from this file: it drops what
 * stands between the "full" and "lite" or "end" marks, and takes in the lines after "lite".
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

  //~ full
  const TUBES = [
    { x: 0.2187, y: 0.4943, rx: 0.0205, ry: 0.072, band: 'low',  phase: 0.4 },
    { x: 0.2835, y: 0.4917, rx: 0.0215, ry: 0.072, band: 'mid',  phase: 1.8 },
    { x: 0.3465, y: 0.4904, rx: 0.0218, ry: 0.072, band: 'high', phase: 3.1 },
    { x: 0.6527, y: 0.4948, rx: 0.0218, ry: 0.072, band: 'high', phase: 4.3 },
    { x: 0.7160, y: 0.4919, rx: 0.0215, ry: 0.072, band: 'mid',  phase: 5.5 },
    { x: 0.7803, y: 0.4950, rx: 0.0212, ry: 0.072, band: 'low',  phase: 1.1 }
  ];
  const RESERVOIRS = [
    { x: 0.4570, y: 0.4910, rx: 0.0285, ry: 0.063, gx: 0.4295, gy: 0.427, gw: 0.0550, gh: 0.127, phase: 0.7 },
    { x: 0.5405, y: 0.4905, rx: 0.0290, ry: 0.063, gx: 0.5120, gy: 0.426, gw: 0.0565, gh: 0.128, phase: 2.9 }
  ];

  // Zero-allocation continuous 60fps per-tube thermal & rising ionized mote pool
  const tubePhys = TUBES.map((t, idx) => ({
    thermal: 0.10,
    filament: 0.0,
    motes: Array.from({ length: 4 }, (_, m) => ({
      xOff: Math.sin(idx * 5.7 + m * 2.4) * 0.48,
      yPos: (m * 0.25 + idx * 0.17) % 1.0,
      speed: 0.18 + ((idx * 3 + m * 5) % 7) * 0.035,
      size: 1.0 + ((idx + m) % 3) * 0.40
    }))
  }));

  // Zero-allocation continuous 60fps morphing plasma lightning arc pool (3 smooth arcs + 2 branches per central chamber)
  const plasmaArcs = [];
  for (let c = 0; c < 2; c++) {
    for (let a = 0; a < 3; a++) {
      const seed = c * 17.3 + a * 6.7 + 1.1;
      plasmaArcs.push({
        chamber: c,
        tier: a, // 0 = always-on living core arc, 1 = moderate-input secondary arc, 2 = high-energy surge arc
        life: (a * 0.33 + c * 0.5) % 1.0,
        rate: 0.42 + a * 0.22 + c * 0.07,
        seed,
        topX: (Math.sin(seed * 2.1) * 0.55),
        botX: (Math.cos(seed * 1.7) * 0.55),
        targetTopX: (Math.sin(seed * 3.3) * 0.55),
        targetBotX: (Math.cos(seed * 2.9) * 0.55),
        branchT1: 0.28 + ((a + c) % 3) * 0.08,
        branchDir1: (a % 2 === 0 ? 1 : -1),
        branchT2: 0.62 + ((a * 2 + c) % 3) * 0.06,
        branchDir2: (a % 2 === 0 ? -1 : 1)
      });
    }
  }
  // Smooth inter-cavity high-voltage wisps (feeder-to-chamber arcs when BOOST/BITE is ON at high signal)
  const cavityWisps = Array.from({ length: 2 }, (_, idx) => ({
    side: idx, // 0 = left inner tube <-> left chamber, 1 = right chamber <-> right inner tube
    life: idx * 0.5,
    rate: 0.85 + idx * 0.14,
    seed: idx * 11.4 + 3.2,
    yFrac: 0.35 + idx * 0.30
  }));

  const TUNER_RECT  = { x: 0.086, y: 0.160, w: 0.146, h: 0.125 };
  const TUNER_ARC   = { cx: 0.1585 * W, cy: 0.3634 * H, r: 116.9 };
  //~ end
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
    //~ full
    gateEnv: 0, clipLevel: 0,
    rms: 0, low: 0, mid: 0, high: 0, attack: 0,
    compGr: 0,
    tunerHz: 0
    //~ end
  };

  //~ full
  // The state of the five independent reactions
  //~ end
  const vis = {
    //~ full
    // Core input dynamics
    energy: 0, prevEnergy: 0,
    low: 0, mid: 0, high: 0,
    transient: 0, prevInDrive: 0,

    // Channel 1: 4 Transparent Glass Arterial Pipes + Feeder Elbows Internal Glow Flow
    pipeGlow: 0,
    pipeFlowPhase: 0,

    // Channel 2 & 3: Silky-Smooth Middle Cavity (6 Outer Tubes + 2 Central Plasma Chambers + Velvet Bounce)
    tubeStrobe: 0,
    tubeLow: 0, tubeMid: 0, tubeHigh: 0,
    resGlow: 0,
    cavityLight: 0.14,

    // Channel 4: Internal Lil Slam2 Logo Lighting & Reactions (NO exploding outward lightning bolts!)
    logoCharge: 0,
    logoAnimPos: 0,
    cracklePower: 0,

    // Channel 5: Near-Clipping-Only 49fps Enhanced Real Video Slime Reaction (zero ghosting, zero hard-snapping!)
    slimeNearClip: 0,
    slimeShockDelay: 0,
    slimeShockPos: -1, // -1 = resting/swell; 0..42.99 plays slime_01..slime_43 (full f7..f34 + DIS optical flow)
    slimeSwellPos: 0,  // Continuous 0..2.0 pressurized swell before full splash eruption
    slimeCooldown: 0,
    //~ end

    // Knob halo rings & live studio compressor gain-reduction glow
    knobRing: 0,
    //~ lite
//|     valves: 0,
    //~ end
    compGr: 0,

    // Meters
    inMeter: 0, outMeter: 0,
    inClipHold: 0, outClipHold: 0,
    //~ full
    tunerNeedle: 0, tunerAlpha: 0, tunerNote: 'C', tunerSharp: true, tunerCents: 0,
    dripRate: 1.0, surgeMult: 1.0,
    //~ end
    hoverTarget: null, activeTarget: null
  };

  // --- Artwork: cropped layers, in 1920x1080 artwork pixels ---
  //~ full
  // art/ holds the prepared layers. original/ holds Slime Studios' own files, untouched:
  // they are cropped, clipped and graded here, as the desktop version does when it starts.
  //~ end
  const layers = {};
  const suffix = root.dataset.ns || '';
  //~ full
  const PIPES_COUNT = 8;
  const SLIME_COUNT = 44;
  //~ end

  function defineLayer(name, x, y, w, h, original) {
    layers[name] = { name, original, x: x / FS, y: y / FS, w: w / FS, h: h / FS, img: null, requested: false, loaded: false };
  }
  defineLayer('chassis', 24, 34, 1872, 1024);
  //~ full
  defineLayer('logo', 640, 78, 642, 336);
  defineLayer('pipes_mask', 484, 218, 952, 416);
  //~ end
  defineLayer('knob', 0, 0, 166, 166);
  //~ lite
//|   defineLayer('valves', 320, 426, 1284, 208);
  //~ end
  //~ full
  defineLayer('tubes', 384, 446, 1163, 175, 'cavity_tubes_hi');
  defineLayer('chambers', 818, 458, 282, 146, 'cavity_res_hi');
  defineLayer('velvet', 324, 423, 1274, 207, 'cavity_velvet_bounce');
  defineLayer('cracks', 48, 299, 1820, 633, 'crackles_v4');
  defineLayer('pipes_glow', 484, 218, 952, 416, 'pipes_glow');
  for (let i = 0; i < PIPES_COUNT; i++) defineLayer('pipes_' + i, 484, 218, 952, 416, 'pipes_0' + i);
  for (let i = 0; i < SLIME_COUNT; i++) defineLayer(slimeName(i), 24, 34, 1872, 1024, slimeName(i));
  const MIDDLE_PIPE_REGION = { x: .36, y: .395, w: .28, h: .19 };

  function slimeName(i) { return 'slime_' + String(i).padStart(2, '0'); }
  function originalUrl(file) { return '/resources/original/' + file + '.webp' + suffix; }
  //~ end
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
    //~ full
    let img;
    if (!layer.original) img = loadImage('/resources/art/' + name + '.webp' + suffix);
    else if (name.startsWith('slime_')) img = gradedSlime(name).then(loadImage).catch(() => cropOriginal(layer));
    else if (name.startsWith('pipes_')) img = clipPipeLight(layer);
    else img = cropOriginal(layer);
    //~ lite
//|     const img = loadImage('/resources/art/' + name + '.webp' + suffix);
    //~ end
    img.then(result => { layer.img = result; layer.loaded = true; wake(); })
      .catch(() => { layer.requested = false; });
  }

  //~ full
  // The layer's part of a full-frame original
  function cropOriginal(layer) {
    return loadImage(originalUrl(layer.original)).then(img => {
      const c = document.createElement('canvas'), k = img.naturalWidth / W;
      c.width = Math.round(layer.w * FS); c.height = Math.round(layer.h * FS);
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, layer.x * k, layer.y * k, layer.w * k, layer.h * k, 0, 0, c.width, c.height);
      return c;
    });
  }

  // Pipe light stays inside the glass, except on the lower feeders, which keep the original pixels
  function clipPipeLight(layer) {
    loadLayer('pipes_mask');
    return Promise.all([cropOriginal(layer), loadImage('/resources/art/pipes_mask.webp' + suffix)]).then(([light, mask]) => {
      const c = document.createElement('canvas'), r = MIDDLE_PIPE_REGION;
      c.width = light.width; c.height = light.height;
      const g = c.getContext('2d');
      g.drawImage(light, 0, 0);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(mask, 0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-over';
      g.beginPath();
      g.rect((r.x * W - layer.x) * FS, (r.y * H - layer.y) * FS, r.w * W * FS, r.h * H * FS);
      g.clip();
      g.drawImage(light, 0, 0);
      return c;
    });
  }

  // The slime's lime grading runs in a worker, one frame after another, so it never
  // holds up the page. All copies of the plugin on a pedalboard share the result.
  function gradedSlime(name) {
    const shared = window.lilSlam2Slime || (window.lilSlam2Slime = { frames: {}, waiting: {} });
    if (shared.frames[name]) return shared.frames[name];
    if (!window.Worker || !window.OffscreenCanvas) return Promise.reject();
    if (!shared.worker) {
      const code = sat01 + '\n' + smooth01 + '\n' + gradeSlimeMaterial + '\nonmessage = ' + gradeRequest;
      shared.worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      shared.worker.onmessage = e => {
        const waiting = shared.waiting[e.data.name];
        if (e.data.blob) waiting.resolve(URL.createObjectURL(e.data.blob)); else waiting.reject();
      };
      shared.worker.onerror = () => Object.keys(shared.waiting).forEach(n => shared.waiting[n].reject());
    }
    shared.frames[name] = new Promise((resolve, reject) => {
      shared.waiting[name] = { resolve, reject };
      shared.worker.postMessage({ name, url: new URL(originalUrl(name), location.href).href, width: name === slimeName(0) ? 1872 : 1404 });
    });
    return shared.frames[name];
  }

  // -- These four run inside the worker --
  function gradeRequest(e) {
    const job = e.data;
    self.queue = (self.queue || Promise.resolve()).then(() => fetch(job.url))
      .then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then(createImageBitmap)
      .then(img => {
        const graded = gradeSlimeMaterial(img), k = img.width / 1920;
        const c = new OffscreenCanvas(job.width, Math.round(job.width * 1024 / 1872)), g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(graded, 24 * k, 34 * k, 1872 * k, 1024 * k, 0, 0, c.width, c.height);
        return c.convertToBlob({ type: 'image/webp', quality: 0.88 });
      })
      .then(blob => postMessage({ name: job.name, blob }))
      .catch(() => postMessage({ name: job.name }));
  }
  function sat01(t) { return Math.max(0, Math.min(1, t)); }
  function smooth01(a, b, x) { const t = sat01((x-a)/(b-a)); return t*t*(3-2*t); }
  function gradeSlimeMaterial(img) {
    const c = new OffscreenCanvas(img.width, img.height);
    const g = c.getContext('2d', {willReadFrequently: true});
    g.drawImage(img,0,0);
    const pix = g.getImageData(0,0,c.width,c.height), d=pix.data;
    const source = new Uint8ClampedArray(d);
    const stride=c.width*4;
    for(let i=0;i<d.length;i+=4) {
      if(d[i+3]<2) continue;
      const r=source[i], gr=source[i+1], b=source[i+2];
      const chroma=Math.max(0,gr-b);
      const wet=smooth01(8,45,chroma);
      const lit=smooth01(28,175,gr);
      const spec=smooth01(172,244,Math.min(r,gr));
      // Lime/lemon transmission and clear white surface reflections. Keep the real
      // extracted alpha and every original moving droplet; no added opaque silhouette.
      const x=(i/4)%c.width;
      let detail=0;
      if(x>1 && x<c.width-2 && i>stride && i<d.length-stride &&
         source[i-4+3]>180 && source[i+4+3]>180 && source[i-stride+3]>180 && source[i+stride+3]>180) {
        detail=Math.max(-11,Math.min(15,(gr-(source[i-3]+source[i+5]+source[i-stride+1]+source[i+stride+1])*.25)*1.24));
      }
      const gloss=smooth01(155,229,r)*smooth01(163,238,gr);
      d[i] = r*(1+wet*.09) + 29*lit*wet + 19*gloss + detail;
      d[i+1] = gr + (255-gr)*wet*(.16+.33*lit) + 13*gloss + detail;
      d[i+2] = b*(1-.44*wet*(1-spec)) + 25*gloss + detail*.65;
    }
    g.putImageData(pix,0,0);
    return c;
  }

  //~ end
  function ready(name) { return layers[name].loaded; }
  //~ full
  function slime(i) { const l = layers[slimeName(i)]; return l && l.loaded ? l : null; }
  function predecode(layer) {
    if (layer && layer.img.decode) layer.img.decode().catch(() => {});
  }
  //~ end
  function blitFull(ctx, layer) { ctx.drawImage(layer.img, layer.x, layer.y, layer.w, layer.h); }

  //~ full
  // Offscreen buffers for the light that flows inside the pipes and the logo
  function flowBuffer(mask) {
    const m = layers[mask], img = document.createElement('canvas');
    img.width = Math.round(m.w * FS); img.height = Math.round(m.h * FS);
    return { x: m.x, y: m.y, w: m.w, h: m.h, img };
  }
  const pipeFlow = flowBuffer('pipes_mask'), logoFlow = flowBuffer('logo');
  const pipeFlowCtx = pipeFlow.img.getContext('2d'), logoFlowCtx = logoFlow.img.getContext('2d');

  // --- Pitch-to-Note Conversion (A4 = 440Hz) ---
  const NOTE_NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  function hzToNote(hz) {
    const midi = 69 + 12 * Math.log2(hz / 440);
    const nearest = Math.round(midi);
    const cents = (midi - nearest) * 100;
    const idx = ((nearest % 12) + 12) % 12;
    const full = NOTE_NAMES[idx];
    return { letter: full[0], sharp: full.length > 1, cents: Math.max(-50, Math.min(50, cents)) };
  }
  //~ end

  function dbToMeterNorm(db) {
    if (!Number.isFinite(db) || db <= -60) return 0;
    if (db >= 0) return 1;
    return Math.pow((db + 60) / 60, 1.18);
  }

  //~ full
  function toGuitarLevel(x, floorDb, spanDb) {
    if (!Number.isFinite(x) || x <= 1e-6) return 0;
    const db = 20 * Math.log10(x);
    return Math.max(0, Math.min(1, (db - floorDb) / spanDb));
  }

  // --- Horned Gothic Death-Metal Tuner Glyphs ---
  function traceGothicLetter(ctx, ch) {
    ctx.beginPath();
    switch (ch) {
      case 'C':
        ctx.moveTo(11, -15); ctx.quadraticCurveTo(3, -23, -8, -16);
        ctx.quadraticCurveTo(-17, -6, -15, 7); ctx.quadraticCurveTo(-13, 21, 3, 22);
        ctx.lineTo(13, 15); ctx.lineTo(15, 19); ctx.lineTo(6, 13);
        ctx.quadraticCurveTo(-5, 16, -7, 4); ctx.quadraticCurveTo(-9, -9, 1, -13);
        ctx.lineTo(10, -8); ctx.lineTo(13, -20); ctx.closePath();
        break;
      case 'A':
        ctx.moveTo(0, -23); ctx.lineTo(-15, 20); ctx.lineTo(-18, 22); ctx.lineTo(-7, 19);
        ctx.lineTo(-4, 8); ctx.lineTo(4, 8); ctx.lineTo(7, 19); ctx.lineTo(18, 22);
        ctx.lineTo(15, 20); ctx.lineTo(3, -17); ctx.lineTo(0, -23); ctx.closePath();
        ctx.moveTo(0, -10); ctx.lineTo(3, 3); ctx.lineTo(-3, 3); ctx.closePath();
        break;
      case 'B':
        ctx.moveTo(-14, -21); ctx.lineTo(-10, -17); ctx.lineTo(-10, 17); ctx.lineTo(-14, 21);
        ctx.lineTo(4, 20); ctx.quadraticCurveTo(15, 18, 14, 7); ctx.quadraticCurveTo(13, 0, 5, -1);
        ctx.quadraticCurveTo(13, -3, 12, -11); ctx.quadraticCurveTo(11, -20, 2, -20); ctx.closePath();
        ctx.moveTo(-4, -14); ctx.lineTo(2, -14); ctx.quadraticCurveTo(6, -13, 6, -8);
        ctx.quadraticCurveTo(6, -4, 1, -4); ctx.lineTo(-4, -4); ctx.closePath();
        ctx.moveTo(-4, 2); ctx.lineTo(2, 2); ctx.quadraticCurveTo(8, 3, 7, 9);
        ctx.quadraticCurveTo(7, 14, 1, 14); ctx.lineTo(-4, 14); ctx.closePath();
        break;
      case 'D':
        ctx.moveTo(-14, -21); ctx.lineTo(-10, -16); ctx.lineTo(-10, 16); ctx.lineTo(-14, 21);
        ctx.lineTo(2, 20); ctx.quadraticCurveTo(16, 17, 15, 0); ctx.quadraticCurveTo(16, -17, 2, -20); ctx.closePath();
        ctx.moveTo(-4, -13); ctx.lineTo(1, -13); ctx.quadraticCurveTo(9, -11, 8, 0);
        ctx.quadraticCurveTo(9, 11, 1, 13); ctx.lineTo(-4, 13); ctx.closePath();
        break;
      case 'E':
        ctx.moveTo(-13, -21); ctx.lineTo(14, -20); ctx.lineTo(10, -12); ctx.lineTo(-4, -14);
        ctx.lineTo(-4, -3); ctx.lineTo(9, -2); ctx.lineTo(6, 3); ctx.lineTo(-4, 3);
        ctx.lineTo(-4, 14); ctx.lineTo(11, 12); ctx.lineTo(15, 21); ctx.lineTo(-13, 21);
        ctx.lineTo(-10, 15); ctx.lineTo(-10, -15); ctx.closePath();
        break;
      case 'F':
        ctx.moveTo(-13, -21); ctx.lineTo(14, -20); ctx.lineTo(10, -12); ctx.lineTo(-4, -14);
        ctx.lineTo(-4, -2); ctx.lineTo(9, -1); ctx.lineTo(6, 4); ctx.lineTo(-4, 4);
        ctx.lineTo(-4, 16); ctx.lineTo(-11, 22); ctx.lineTo(-10, -15); ctx.closePath();
        break;
      case 'G':
        ctx.moveTo(11, -15); ctx.quadraticCurveTo(3, -23, -8, -16);
        ctx.quadraticCurveTo(-17, -6, -15, 7); ctx.quadraticCurveTo(-13, 21, 3, 22);
        ctx.lineTo(13, 17); ctx.lineTo(13, 1); ctx.lineTo(2, 1); ctx.lineTo(5, 6);
        ctx.lineTo(7, 6); ctx.lineTo(7, 13); ctx.quadraticCurveTo(-5, 16, -7, 4);
        ctx.quadraticCurveTo(-9, -9, 1, -13); ctx.lineTo(10, -8); ctx.lineTo(13, -20); ctx.closePath();
        break;
      default:
        ctx.moveTo(-13, 0); ctx.lineTo(-8, -3); ctx.lineTo(8, -3);
        ctx.lineTo(13, 0); ctx.lineTo(8, 3); ctx.lineTo(-8, 3); ctx.closePath();
        break;
    }
  }

  function traceGothicSharp(ctx) {
    ctx.beginPath();
    ctx.moveTo(-4, -11); ctx.lineTo(-1, -12); ctx.lineTo(-4, 11); ctx.lineTo(-7, 10); ctx.closePath();
    ctx.moveTo(4, -12); ctx.lineTo(7, -11); ctx.lineTo(4, 10); ctx.lineTo(1, 11); ctx.closePath();
    ctx.moveTo(-10, -4); ctx.lineTo(11, -6); ctx.lineTo(10, -2); ctx.lineTo(-11, 0); ctx.closePath();
    ctx.moveTo(-11, 3); ctx.lineTo(10, 1); ctx.lineTo(9, 5); ctx.lineTo(-10, 7); ctx.closePath();
  }

  function drawGothicNote(ctx, ch, sharp, cx, cy, scale, inTune, activeAlpha) {
    ctx.save();
    ctx.translate(cx - (sharp ? 7 * scale : 0), cy);
    ctx.scale(scale, scale);

    const fillGrad = ctx.createLinearGradient(0, -22, 0, 22);
    if (activeAlpha <= 0.14) {
      fillGrad.addColorStop(0, 'rgba(180, 148, 220, 0.22)');
      fillGrad.addColorStop(1, 'rgba(110, 82, 152, 0.14)');
    } else if (inTune) {
      fillGrad.addColorStop(0, '#f4ffdf');
      fillGrad.addColorStop(0.55, '#c4ff72');
      fillGrad.addColorStop(1, '#79d622');
    } else {
      fillGrad.addColorStop(0, '#ffffff');
      fillGrad.addColorStop(0.45, '#ead4ff');
      fillGrad.addColorStop(1, '#ba7cff');
    }

    ctx.fillStyle = fillGrad;
    ctx.strokeStyle = activeAlpha > 0.14
      ? (inTune ? 'rgba(166, 255, 76, 0.9)' : 'rgba(202, 118, 255, 0.9)')
      : 'rgba(155, 120, 200, 0.20)';
    ctx.lineWidth = 1.1;
    ctx.shadowColor = activeAlpha > 0.14
      ? (inTune ? 'rgba(135, 240, 38, 0.9)' : 'rgba(182, 72, 255, 0.95)')
      : 'transparent';
    ctx.shadowBlur = glow * (activeAlpha > 0.14 ? 11 : 0);

    traceGothicLetter(ctx, activeAlpha > 0.12 ? ch : '-');
    ctx.fill('evenodd');
    ctx.stroke();

    if (sharp && activeAlpha > 0.12) {
      ctx.save();
      ctx.translate(21, -7);
      ctx.scale(0.86, 0.86);
      traceGothicSharp(ctx);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Light passes over the whole pipe run, with their own strength on the lower feeders
  function blitPipePeak(ctx,img,upperAlpha,middleAlpha) {
    const r=MIDDLE_PIPE_REGION;
    // Original additive intensity on the lower feeders, safely clipped to the
    // cavity; retain the corrected upper pipe and title lighting elsewhere.
    ctx.save();
    ctx.beginPath();ctx.rect(0,0,W,H);ctx.rect(r.x*W,r.y*H,r.w*W,r.h*H);
    ctx.clip('evenodd');ctx.globalCompositeOperation='lighter';ctx.globalAlpha=upperAlpha;
    blitFull(ctx,img);ctx.restore();
    ctx.save();ctx.beginPath();ctx.rect(r.x*W,r.y*H,r.w*W,r.h*H);
    ctx.clip();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=middleAlpha;
    blitFull(ctx,img);ctx.restore();
  }

  // --- Animated Internal Liquid Plasma Glow Flow Strictly Inside the 4 Glass Pipes & Feeder Elbows ---
  function renderPipeInternalFlow(ctx, intensity, phase) {
    if (!ready('pipes_mask') || intensity <= 0.02) return;
    const pc = pipeFlowCtx;
    pc.setTransform(1, 0, 0, 1, 0, 0);
    pc.clearRect(0, 0, pipeFlow.img.width, pipeFlow.img.height);
    pc.setTransform(FS, 0, 0, FS, -FS * pipeFlow.x, -FS * pipeFlow.y);
    pc.globalCompositeOperation = 'source-over';

    // Draw travelling luminous violet-white energy waves sweeping symmetrically along the left & right pipes into the reservoirs
    const drawWaveBand = (cx, cy, rx, ry, alpha) => {
      const g = pc.createRadialGradient(cx, cy, 4, cx, cy, Math.max(rx, ry));
      g.addColorStop(0.00, `rgba(255, 232, 255, ${alpha})`);
      g.addColorStop(0.42, `rgba(210, 108, 255, ${alpha * 0.78})`);
      g.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
      pc.fillStyle = g;
      pc.beginPath();
      pc.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      pc.fill();
    };

    // Two staggered flow pulses per side travelling smoothly inward along upper/lower pipes & down feeder elbows
    for (let k = 0; k < 2; k++) {
      const p = (phase + k * 0.5) % 1.0;
      const pulseAlpha = Math.min(0.95, intensity * (0.58 + 0.42 * Math.sin(p * Math.PI)));

      // Left upper & lower pipes flowing right toward logo & central reservoirs
      const lx = (0.245 + p * 0.195) * W;
      drawWaveBand(lx, 0.220 * H, 46, 26, pulseAlpha);
      drawWaveBand(lx, 0.345 * H, 54, 48, pulseAlpha * 0.95);
      // Right upper & lower pipes flowing left toward logo & central reservoirs
      const rx = (0.755 - p * 0.195) * W;
      drawWaveBand(rx, 0.220 * H, 46, 26, pulseAlpha);
      drawWaveBand(rx, 0.345 * H, 54, 48, pulseAlpha * 0.95);

      // Feeder elbows pulsing down into the 2 middle plasma chambers
      const fy = (0.405 + p * 0.165) * H;
      drawWaveBand(0.408 * W, fy, 42, 34, pulseAlpha * 0.92);
      drawWaveBand(0.592 * W, fy, 42, 34, pulseAlpha * 0.92);
    }

    // Clip strictly to the exact transparent glass pipe tubing
    pc.setTransform(1, 0, 0, 1, 0, 0);
    pc.globalCompositeOperation = 'destination-in';
    pc.drawImage(layers.pipes_mask.img, 0, 0, pipeFlow.img.width, pipeFlow.img.height);
    pc.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(0.96, intensity * 0.95);
    blitFull(ctx, pipeFlow);
    // Hot specular core pop strictly inside the glass tubes on strong signal
    if (intensity > 0.30) {
      blitPipePeak(ctx,pipeFlow,Math.min(0.16,(intensity-.28)*.24),
        Math.min(0.42,(intensity-.28)*.58));
    }
    ctx.restore();
  }

  // --- Continuous 60fps Smooth Harmonic Plasma Arc Renderer (ZERO random frame-teleporting!) ---
  function traceSmoothPlasmaPath(ctx, x0, y0, x1, y1, steps, amp, time, seed, flowSpeed) {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      // Pin ends strictly at electrodes using smooth sin(t * PI) envelope
      const env = Math.sin(t * Math.PI);
      const w1 = Math.sin(t * 7.8 + time * flowSpeed + seed);
      const w2 = Math.sin(t * 15.5 - time * (flowSpeed * 1.45) + seed * 1.9) * 0.46;
      const w3 = Math.sin(t * 27.0 + time * (flowSpeed * 2.15) + seed * 3.1) * 0.20;
      const disp = (w1 + w2 + w3) * amp * env;
      ctx.lineTo(x0 + dx * t + nx * disp, y0 + dy * t + ny * disp);
    }
    ctx.lineTo(x1, y1);
  }

  function strokeThreeLayerPlasma(ctx, pathFn, alpha, coreWidth) {
    if (alpha <= 0.015) return;
    // Layer 1: Wide soft neon-violet ionized corona
    ctx.strokeStyle = `rgba(148, 38, 255, ${alpha * 0.42})`;
    ctx.lineWidth = coreWidth * 6.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    pathFn();
    ctx.stroke();

    // Layer 2: Electric magenta-lavender plasma sheath
    ctx.strokeStyle = `rgba(218, 128, 255, ${alpha * 0.78})`;
    ctx.lineWidth = coreWidth * 2.5;
    pathFn();
    ctx.stroke();

    // Layer 3: Crisp white-hot filament core
    ctx.strokeStyle = `rgba(255, 246, 255, ${Math.min(1.0, alpha * 1.05)})`;
    ctx.lineWidth = coreWidth;
    pathFn();
    ctx.stroke();
  }

  function renderMiddleCavityEngine(ctx, dt, time, boostOn, biteOn, boostMult) {
    const gainNorm = Math.max(0, Math.min(1, params.gain));

    // ==================================================================================
    // A. UNIFIED CAVITY VELVET & FLOOR SHELF AMBIENT BOUNCE
    // ==================================================================================
    if (ready('velvet') && vis.cavityLight > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(0.78, vis.cavityLight * 0.80);
      blitFull(ctx, layers.velvet);
      ctx.restore();
    }

    // ==================================================================================
    // B. 6 OUTER VACUUM TUBES: SILKY-SMOOTH CONTINUOUS PER-TUBE THERMAL + FILAMENT ENGINE
    //    (the tubes layer clipped per tube)
    // ==================================================================================
    const idlePilot = 0.09 + gainNorm * 0.05 + (boostOn ? 0.03 : 0.0);
    const bands = [vis.tubeLow, vis.tubeMid, vis.tubeHigh, vis.tubeHigh, vis.tubeMid, vis.tubeLow];

    for (let i = 0; i < TUBES.length; i++) {
      const t = TUBES[i];
      const st = tubePhys[i];
      const tx = t.x * W, ty = t.y * H;
      const rw = t.rx * W, rh = t.ry * H;

      // Smooth continuous analog thermal warmup (110ms) & realistic valve plate cooldown (480ms)
      const bandSig = Math.min(1.0, bands[i] * 0.78 + vis.energy * 0.42);
      const thermTarget = Math.min(1.0, idlePilot + bandSig * 0.90 * boostMult);
      const thTau = thermTarget > st.thermal ? 0.11 : 0.48;
      st.thermal += (thermTarget - st.thermal) * (1.0 - Math.exp(-dt / thTau));

      // Smooth pick-transient filament surge (22ms attack, 130ms release — zero jitter!)
      const filTarget = Math.min(1.0, (vis.transient * (t.band === 'high' ? 0.92 : 0.68) + bandSig * 0.35) * (biteOn && t.band === 'high' ? 1.12 : 1.0));
      const flTau = filTarget > st.filament ? 0.022 : 0.130;
      st.filament += (filTarget - st.filament) * (1.0 - Math.exp(-dt / flTau));

      // Gentle continuous organic electrical shimmer (smooth harmonic waves, never random frame pops)
      const shimmer = 1.0 + 0.032 * Math.sin(time * 3.1 + t.phase) + 0.018 * Math.sin(time * 11.4 + t.phase * 2.1);
      const tubeLevel = Math.min(1.0, (st.thermal * 0.76 + st.filament * 0.42) * shimmer);

      ctx.save();
      // 1. Photorealistic glowing coils/plates clipped cleanly to THIS exact tube
      if (ready('tubes') && tubeLevel > 0.015) {
        ctx.beginPath();
        ctx.rect(tx - rw * 1.45, ty - rh * 1.15, rw * 2.90, rh * 2.30);
        ctx.clip();

        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = Math.min(1.0, tubeLevel * 1.08);
        blitFull(ctx, layers.tubes);

        // Controlled hot-filament inner bloom strictly on bright peaks (never blows out metal cage!)
        if (tubeLevel > 0.38) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(0.36, (tubeLevel - 0.36) * 0.56);
          blitFull(ctx, layers.tubes);
        }
      }

      // 2. Volumetric internal glass heater glow + smoothly rising ionized micro-motes inside glass bulb
      ctx.beginPath();
      ctx.ellipse(tx, ty - rh * 0.02, rw * 0.78, rh * 0.78, 0, 0, Math.PI * 2);
      ctx.clip();

      ctx.globalCompositeOperation = 'screen';
      const coreA = Math.min(0.62, tubeLevel * 0.60);
      if (coreA > 0.02) {
        const gBulb = ctx.createRadialGradient(tx, ty, 1, tx, ty, rh * 0.85);
        gBulb.addColorStop(0.00, `rgba(255, 232, 248, ${coreA * 0.92})`);
        gBulb.addColorStop(0.32, `rgba(232, 108, 224, ${coreA * 0.70})`);
        gBulb.addColorStop(0.70, `rgba(148, 36, 226, ${coreA * 0.30})`);
        gBulb.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = gBulb;
        ctx.fillRect(tx - rw, ty - rh, rw * 2, rh * 2);
      }

      // Smoothly drifting ionized plasma motes rising inside the glass bulb
      const moteSpeed = 0.45 + tubeLevel * 1.6;
      for (let m = 0; m < st.motes.length; m++) {
        const mo = st.motes[m];
        mo.yPos = (mo.yPos + dt * mo.speed * moteSpeed) % 1.0;
        const mx = tx + (mo.xOff + Math.sin(time * 2.8 + m * 1.7 + i) * 0.16) * rw * 0.65;
        const my = ty + rh * 0.45 - mo.yPos * (rh * 0.92);
        const env = Math.sin(mo.yPos * Math.PI);
        const ma = env * (0.14 + tubeLevel * 0.55);
        if (ma > 0.04) {
          ctx.fillStyle = `rgba(255, 228, 255, ${Math.min(0.82, ma)})`;
          ctx.beginPath();
          ctx.arc(mx, my, mo.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Subtle curved vertical glass specular catchlight on left edge of bulb (locks glow behind glass)
      const gSpec = ctx.createLinearGradient(tx - rw * 0.75, ty, tx + rw * 0.75, ty);
      gSpec.addColorStop(0.00, 'rgba(255, 255, 255, 0.00)');
      gSpec.addColorStop(0.18, `rgba(245, 235, 255, ${0.09 + tubeLevel * 0.10})`);
      gSpec.addColorStop(0.30, 'rgba(255, 255, 255, 0.00)');
      gSpec.addColorStop(0.84, `rgba(210, 175, 255, ${0.04 + tubeLevel * 0.06})`);
      gSpec.addColorStop(1.00, 'rgba(255, 255, 255, 0.00)');
      ctx.fillStyle = gSpec;
      ctx.fillRect(tx - rw, ty - rh, rw * 2, rh * 2);

      ctx.restore();
    }

    // ==================================================================================
    // C. 2 MIDDLE PLASMA TUBES (CENTRAL RESERVOIRS):
    //    Volumetric Plasma + Continuous 60fps Fluid Morphing Branched Lightning
    //    + Electrode Contact Flares + Curved Glass Specular Highlights!
    // ==================================================================================
    const resIdleBreath = 0.28 + 0.035 * Math.sin(time * 2.1);
    const resLevel = Math.min(1.0, resIdleBreath + vis.resGlow * 0.80 * vis.surgeMult * boostMult);

    // 1. Smooth volumetric plasma glow inside both central glass chambers
    if (ready('chambers') && resLevel > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(1.0, resLevel * 1.05);
      blitFull(ctx, layers.chambers);
      if (resLevel > 0.45) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.32, (resLevel - 0.42) * 0.54);
        blitFull(ctx, layers.chambers);
      }
      ctx.restore();
    }

    // 2. Step continuous morphing plasma arcs (smooth birth -> hold -> fade lifecycle, ZERO teleporting!)
    const flowSpeed = 4.2 + vis.resGlow * 9.5;
    for (let i = 0; i < plasmaArcs.length; i++) {
      const arc = plasmaArcs[i];
      arc.life += dt * arc.rate * (0.65 + vis.resGlow * 1.25);
      if (arc.life >= 1.0) {
        arc.life -= 1.0;
        // Gently shift electrode anchor targets at alpha === 0 (completely invisible transition!)
        arc.seed += 4.37;
        arc.topX = arc.targetTopX;
        arc.botX = arc.targetBotX;
        arc.targetTopX = Math.sin(arc.seed * 1.9) * 0.58;
        arc.targetBotX = Math.cos(arc.seed * 2.3) * 0.58;
        arc.branchT1 = 0.24 + (Math.abs(Math.sin(arc.seed * 3.1)) * 0.24);
        arc.branchT2 = 0.56 + (Math.abs(Math.cos(arc.seed * 2.7)) * 0.24);
        arc.branchDir1 = Math.sin(arc.seed * 4.1) >= 0 ? 1 : -1;
        arc.branchDir2 = -arc.branchDir1;
      }
    }

    // 3. Render volumetric core + fluid branched lightning strictly clipped inside each central glass cylinder
    for (let c = 0; c < RESERVOIRS.length; c++) {
      const res = RESERVOIRS[c];
      const gx = res.gx * W, gy = res.gy * H, gw = res.gw * W, gh = res.gh * H;
      const rx = res.x * W, ry = res.y * H;

      ctx.save();
      roundRectPath(ctx, gx, gy, gw, gh, 9);
      ctx.clip();

      ctx.globalCompositeOperation = 'screen';

      // Soft pulsing volumetric violet nebula core inside the glass cylinder
      const nebA = Math.min(0.68, 0.22 + vis.resGlow * 0.50);
      const gNeb = ctx.createRadialGradient(rx, ry, 3, rx, ry, gh * 0.65);
      gNeb.addColorStop(0.00, `rgba(244, 206, 255, ${nebA * 0.85})`);
      gNeb.addColorStop(0.40, `rgba(182, 68, 255, ${nebA * 0.65})`);
      gNeb.addColorStop(0.82, `rgba(98, 18, 204, ${nebA * 0.28})`);
      gNeb.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = gNeb;
      ctx.fillRect(gx, gy, gw, gh);

      // Draw the 3 continuous morphing plasma arcs + organic forked branches inside this chamber
      for (let i = 0; i < plasmaArcs.length; i++) {
        const arc = plasmaArcs[i];
        if (arc.chamber !== c) continue;

        // Tier activation:
        //   tier 0: ALWAYS alive even in silence (subtle living plasma filament -> blazing on input!)
        //   tier 1: smoothly fades in as input wakes (> 0.08)
        //   tier 2: smoothly fades in on moderate-to-heavy riffs (> 0.28)
        let tierGain = 0;
        if (arc.tier === 0) {
          tierGain = 0.34 + vis.resGlow * 0.66;
        } else if (arc.tier === 1) {
          tierGain = Math.max(0, Math.min(1.0, (vis.resGlow - 0.06) / 0.52));
        } else {
          tierGain = Math.max(0, Math.min(1.0, (vis.resGlow - 0.24) / 0.56));
        }
        if (tierGain <= 0.015) continue;

        // Silky bell-curve lifetime envelope (0 at birth & death -> ZERO popping!)
        const lifeEnv = Math.pow(Math.sin(arc.life * Math.PI), 0.72);
        const arcAlpha = Math.min(1.0, tierGain * lifeEnv * (0.86 + vis.transient * 0.22));
        if (arcAlpha <= 0.02) continue;

        // Smoothly interpolate electrode anchors across lifetime
        const smoothT = arc.life * arc.life * (3.0 - 2.0 * arc.life);
        const xTop = rx + (arc.topX + (arc.targetTopX - arc.topX) * smoothT) * (gw * 0.36);
        const xBot = rx + (arc.botX + (arc.targetBotX - arc.botX) * smoothT) * (gw * 0.36);
        const yTop = gy + 2;
        const yBot = gy + gh - 2;
        const amp = (5.5 + vis.resGlow * 10.5) * (arc.tier === 0 ? 1.0 : 0.85);
        const coreW = 1.05 + vis.resGlow * 0.65 + (arc.tier === 0 ? 0.20 : 0.0);

        // Primary vertical morphing plasma arc
        strokeThreeLayerPlasma(
          ctx,
          () => traceSmoothPlasmaPath(ctx, xTop, yTop, xBot, yBot, 16, amp, time, arc.seed, flowSpeed),
          arcAlpha,
          coreW
        );

        // Two smooth organic forked branches reaching toward the glass side walls
        const branchAlpha = arcAlpha * Math.min(0.85, 0.28 + vis.resGlow * 0.62);
        if (branchAlpha > 0.05) {
          const b1x0 = xTop + (xBot - xTop) * arc.branchT1 + Math.sin(arc.branchT1 * 7.8 + time * flowSpeed + arc.seed) * amp * Math.sin(arc.branchT1 * Math.PI);
          const b1y0 = yTop + (yBot - yTop) * arc.branchT1;
          const b1x1 = Math.max(gx + 3, Math.min(gx + gw - 3, b1x0 + arc.branchDir1 * (14 + vis.resGlow * 16)));
          const b1y1 = b1y0 + (12 + Math.sin(time * 2.5 + arc.seed) * 6);
          strokeThreeLayerPlasma(
            ctx,
            () => traceSmoothPlasmaPath(ctx, b1x0, b1y0, b1x1, b1y1, 7, 4.5, time, arc.seed + 9.2, flowSpeed * 1.15),
            branchAlpha,
            coreW * 0.62
          );

          const b2x0 = xTop + (xBot - xTop) * arc.branchT2 + Math.sin(arc.branchT2 * 7.8 + time * flowSpeed + arc.seed) * amp * Math.sin(arc.branchT2 * Math.PI);
          const b2y0 = yTop + (yBot - yTop) * arc.branchT2;
          const b2x1 = Math.max(gx + 3, Math.min(gx + gw - 3, b2x0 + arc.branchDir2 * (13 + vis.resGlow * 15)));
          const b2y1 = b2y0 + (10 + Math.cos(time * 2.9 + arc.seed) * 6);
          strokeThreeLayerPlasma(
            ctx,
            () => traceSmoothPlasmaPath(ctx, b2x0, b2y0, b2x1, b2y1, 7, 4.2, time, arc.seed + 14.7, flowSpeed * 1.15),
            branchAlpha * 0.85,
            coreW * 0.56
          );
        }

        // Electrode contact glow flares on top & bottom caps where the plasma arc grounds
        const flareA = Math.min(0.75, arcAlpha * 0.65);
        for (const [fx, fy] of [[xTop, yTop + 2], [xBot, yBot - 2]]) {
          const gf = ctx.createRadialGradient(fx, fy, 1, fx, fy, 15);
          gf.addColorStop(0.0, `rgba(255, 244, 255, ${flareA})`);
          gf.addColorStop(0.45, `rgba(208, 108, 255, ${flareA * 0.55})`);
          gf.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = gf;
          ctx.beginPath();
          ctx.arc(fx, fy, 15, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Crisp Curved Cylindrical Glass Specular Highlight ON TOP of lightning (physically seals plasma inside glass!)
      const glassGrad = ctx.createLinearGradient(gx, gy, gx + gw, gy);
      glassGrad.addColorStop(0.00, 'rgba(220, 215, 255, 0.16)');
      glassGrad.addColorStop(0.11, 'rgba(255, 255, 255, 0.24)');
      glassGrad.addColorStop(0.22, 'rgba(255, 255, 255, 0.04)');
      glassGrad.addColorStop(0.50, 'rgba(0, 0, 0, 0.00)');
      glassGrad.addColorStop(0.84, 'rgba(225, 200, 255, 0.05)');
      glassGrad.addColorStop(0.94, 'rgba(235, 220, 255, 0.18)');
      glassGrad.addColorStop(1.00, 'rgba(180, 140, 255, 0.06)');
      ctx.fillStyle = glassGrad;
      ctx.fillRect(gx, gy, gw, gh);

      ctx.restore();
    }

    // ==================================================================================
    // D. SUBTLE SMOOTH INTER-CHAMBER CAVITY STATIC WISPS (ONLY on strong signal + BOOST/BITE)
    //    Smooth bell-curve fade in/out — NEVER pops randomly for 1 frame!
    // ==================================================================================
    const wispDrive = (boostOn || biteOn) ? Math.max(0, (vis.energy - 0.36) / 0.64) : 0;
    if (wispDrive > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < cavityWisps.length; i++) {
        const w = cavityWisps[i];
        w.life += dt * w.rate * (0.75 + wispDrive * 0.85);
        if (w.life >= 1.0) {
          w.life -= 1.0;
          w.seed += 5.13;
          w.yFrac = 0.25 + Math.abs(Math.sin(w.seed * 2.1)) * 0.50;
        }
        const env = Math.pow(Math.sin(w.life * Math.PI), 1.4);
        const alpha = Math.min(0.62, wispDrive * env * 0.68);
        if (alpha <= 0.02) continue;

        const isLeft = w.side === 0;
        const x0 = (isLeft ? (TUBES[2].x + 0.021) : (RESERVOIRS[1].gx + RESERVOIRS[1].gw)) * W;
        const x1 = (isLeft ? RESERVOIRS[0].gx : (TUBES[3].x - 0.021)) * W;
        const y0 = (0.435 + w.yFrac * 0.105) * H;
        const y1 = (0.435 + (1.0 - w.yFrac * 0.7) * 0.090) * H;
        strokeThreeLayerPlasma(
          ctx,
          () => traceSmoothPlasmaPath(ctx, x0, y0, x1, y1, 10, 8.5, time, w.seed, 9.0),
          alpha,
          0.95
        );
      }
      ctx.restore();
    }
  }

  function renderVideoReactions(ctx, dt, time) {
    const boostOn = params.boost > 0.5;
    const biteOn = params.bite > 0.5;
    const boostMult = boostOn ? 1.08 : 0.93;
    const e = Math.min(1.0, vis.energy * vis.surgeMult * boostMult);

    ctx.save();
    // 'screen' blend preserves jet-black metal, deep royal-plum velvet, and crisp lettering!
    ctx.globalCompositeOperation = 'screen';

    // --- 0. ALWAYS-ON SUBTLE IDLE GLOW: 2 Middle Plasma Tubes (the logo is step 4) ---

    // Subtle soft ambient violet aura inside the 2 middle plasma tubes (always on even in silence)
    const resIdleBreath = 0.26 + 0.035 * Math.sin(time * 2.3);
    for (let i = 0; i < RESERVOIRS.length; i++) {
      const r = RESERVOIRS[i];
      const rx = r.x * W, ry = r.y * H;
      const rw = r.rx * W, rh = r.ry * H;
      const idleA = Math.min(0.48, resIdleBreath * (1.0 - vis.resGlow * 0.25));
      const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, rh * 1.05);
      g.addColorStop(0.0, `rgba(226, 152, 255, ${idleA * 0.90})`);
      g.addColorStop(0.45, `rgba(158, 48, 240, ${idleA * 0.62})`);
      g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(rx, ry, rw * 1.10, rh * 1.04, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // --- 1. BOOSTED GLASS ARTERIAL PIPES & INTERNAL GLOW FLOWS (pipes_glow + pipes_00..07 + animated plasma flow!) ---
    const pipeTotal = Math.min(1.0, 0.14 + vis.pipeGlow * 0.96);
    if (ready('pipes_glow') && pipeTotal > 0.02) {
      ctx.globalAlpha = Math.min(0.96, pipeTotal * 0.95);
      blitFull(ctx, layers.pipes_glow);
      // Extra radiant inner lift inside the glass pipes at moderate-to-high input
      if (vis.pipeGlow > 0.25) {
        blitPipePeak(ctx, layers.pipes_glow,Math.min(.18,(vis.pipeGlow-.22)*.24),
          Math.min(.36,(vis.pipeGlow-.22)*.46));
      }
    }
    if (vis.pipeGlow > 0.03) {
      const pA = Math.floor(vis.logoAnimPos) % PIPES_COUNT;
      const pB = (pA + 1) % PIPES_COUNT;
      const frac = vis.logoAnimPos - Math.floor(vis.logoAnimPos);
      const pAlpha = Math.min(0.96, vis.pipeGlow * 0.98);
      if (ready('pipes_' + pA)) {
        ctx.globalAlpha = pAlpha * (1.0 - frac * 0.45);
        blitFull(ctx, layers['pipes_' + pA]);
      }
      if (ready('pipes_' + pB)) {
        ctx.globalAlpha = pAlpha * frac;
        blitFull(ctx, layers['pipes_' + pB]);
      }
    }
    // Animated luminous plasma surges flowing inside the 4 glass pipes & feeder elbows
    renderPipeInternalFlow(ctx, Math.min(1.0, 0.10 + vis.pipeGlow * 0.95), vis.pipeFlowPhase);

    // --- 2 & 3. STUDIO-GRADE SILKY 60FPS MIDDLE CAVITY ENGINE (Velvet Bounce + 6 Outer Tubes + 2 Central Plasma Chambers + Fluid Morphing Lightning) ---
    renderMiddleCavityEngine(ctx, dt, time, boostOn, biteOn, boostMult);

    // --- 4. COHESIVE Lil Slam2 LOGO ILLUMINATION + 60FPS INTERNAL LIVING SHIMMER ---
    // Entire logo (top thorns, upper-mid, lower-mid, bottom fangs, 'Lil', 'Slam', '2') lights evenly to match
    // the brightest lower-middle level—subtle glow at idle, blazing cohesively with active input!
    const logoIdleBreath = 0.24 + 0.028 * Math.sin(time * 1.9);
    const logoTotal = Math.min(1.0, logoIdleBreath + vis.logoCharge * 0.80);
    if (ready('logo') && logoTotal > 0.02) {
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(0.98, logoTotal * 0.94);
      blitFull(ctx, layers.logo);

      // Controlled full-logo hot plasma sheen across ALL letters on strong input (keeps entire logo cohesive!)
      if (vis.logoCharge > 0.28) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.16, (vis.logoCharge - 0.26) * 0.23);
        blitFull(ctx, layers.logo);
        ctx.restore();
      }
    }
    // Silky 60fps internal lavender-white energy shimmer sweeping evenly across ALL letters (clipped to logo_mask.webp!)
    if (ready('logo') && vis.logoCharge > 0.03) {
      const lc = logoFlowCtx;
      lc.setTransform(1, 0, 0, 1, 0, 0);
      lc.clearRect(0, 0, logoFlow.img.width, logoFlow.img.height);
      lc.setTransform(FS, 0, 0, FS, -FS * logoFlow.x, -FS * logoFlow.y);
      lc.globalCompositeOperation = 'source-over';
      const shimA = Math.min(0.52, vis.logoCharge * 0.48);
      const p1 = (time * (0.28 + vis.logoCharge * 0.45)) % 1.0;
      const p2 = (p1 + 0.50) % 1.0;
      for (const p of [p1, p2]) {
        const cx = (0.31 + p * 0.38) * W;
        const cy = 0.222 * H;
        const g = lc.createRadialGradient(cx, cy, 8, cx, cy, 138);
        g.addColorStop(0.00, `rgba(255, 238, 255, ${shimA})`);
        g.addColorStop(0.45, `rgba(208, 112, 255, ${shimA * 0.58})`);
        g.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
        lc.fillStyle = g;
        lc.fillRect(cx - 139, cy - 139, 278, 278);
      }
      lc.setTransform(1, 0, 0, 1, 0, 0);
      lc.globalCompositeOperation = 'destination-in';
      lc.drawImage(layers.logo.img, 0, 0, logoFlow.img.width, logoFlow.img.height);
      lc.globalCompositeOperation = 'source-over';

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.88;
      blitFull(ctx, logoFlow);
      ctx.restore();
    }

    // --- 5. LOWER / OUTER CHASSIS CARVED FRACTURES (top logo-flanking bolts removed!) ---
    if (ready('cracks') && vis.cracklePower > 0.015) {
      const jitter = 0.86 + 0.14 * Math.sin(time * 41.0) * Math.cos(time * 19.0);
      ctx.globalAlpha = Math.min(0.80, vis.cracklePower * 0.82 * jitter);
      blitFull(ctx, layers.cracks);
    }

    ctx.restore();
  }

  // ======================================================================================
  // CHANNEL 5 RENDERER: ENHANCED 49FPS HD REAL-VIDEO SLIME REACTION (NEAR-CLIPPING ONLY)
  //   - Uses ALL 28 consecutive real video frames + 15 DIS optical-flow mid-frames
  //     color-matched (slime_01..43) and anchored to slime_00
  //   - ZERO triple-layer ghosting, ZERO hard frame snapping, full seamless recoil back to rest!
  // ======================================================================================
  function renderVideoSlime(ctx, dt, time) {
    if (!ready('slime_00')) return;

    const ACTIVE_LAST = SLIME_COUNT - 2; // 42 (indices 0..42 -> slime_01..slime_43)

    if (vis.slimeShockDelay > 0) {
      vis.slimeShockDelay -= dt;
      if (vis.slimeShockDelay <= 0) {
        vis.slimeShockDelay = 0;
        // Launch seamlessly from current pressurized swell position (zero visual jump!)
        vis.slimeShockPos = Math.min(2.0, vis.slimeSwellPos);
      }
    }

    if (vis.slimeShockPos >= 0) {
      // Variable natural framerate: 49 fps inside optical-flow doubled splash (2..32), 24.5 fps on real-frame ends
      const inFlowZone = (vis.slimeShockPos >= 2.0 && vis.slimeShockPos <= 32.0);
      const stepFps = (inFlowZone ? 49.0 : 24.5) * vis.dripRate;
      vis.slimeShockPos += dt * stepFps;
      if (vis.slimeShockPos >= ACTIVE_LAST + 0.99) {
        vis.slimeShockPos = -1;
        vis.slimeSwellPos = 0;
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    if (vis.slimeShockPos >= 0) {
      const p = vis.slimeShockPos;

      if (p < 2.0) {
        // Seamless 2-frame dissolve out of the resting slime_00
        const t = Math.max(0, Math.min(1, p / 2.0));
        const idx = 1 + Math.min(2, Math.floor(p));
        if (slime(0)) {
          ctx.globalAlpha = 1.0 - t;
          blitFull(ctx, slime(0));
        }
        if (slime(idx)) {
          ctx.globalAlpha = t;
          blitFull(ctx, slime(idx));
        }
      } else if (p <= ACTIVE_LAST - 2.5) {
        // Pure crisp single-frame 49fps DIS optical-flow splash & drip (ZERO double-exposure ghosting!)
        const idx = 1 + Math.min(ACTIVE_LAST, Math.round(p));
        const img = slime(idx) || slime(0);
        for (let ahead = 1; ahead <= 4; ahead++) predecode(slime(idx + ahead));
        if (img) {
          ctx.globalAlpha = 1.0;
          blitFull(ctx, img);
        }
      } else {
        // Complete recoil (f32 -> f33 -> f34) settling cleanly back onto slime_00!
        const t = Math.max(0, Math.min(1, (p - (ACTIVE_LAST - 2.5)) / 3.5));
        const idx = 1 + Math.min(ACTIVE_LAST, Math.round(p));
        if (slime(idx)) {
          ctx.globalAlpha = 1.0 - t;
          blitFull(ctx, slime(idx));
        }
        if (slime(0)) {
          ctx.globalAlpha = t;
          blitFull(ctx, slime(0));
        }
      }
    } else {
      // Resting slime_00 (100% crisp during normal playing) + silky continuous swell ONLY near clipping!
      const sw = Math.max(0, Math.min(2.0, vis.slimeSwellPos));
      if (sw < 0.02) {
        if (slime(0)) {
          ctx.globalAlpha = 1.0;
          blitFull(ctx, slime(0));
        }
      } else if (sw < 1.0) {
        // Smooth dissolve between slime_00 and pressurized f7 (slime_01)
        if (slime(0)) {
          ctx.globalAlpha = 1.0 - sw;
          blitFull(ctx, slime(0));
        }
        if (slime(1)) {
          ctx.globalAlpha = sw;
          blitFull(ctx, slime(1));
        }
      } else {
        // Smooth dissolve between pressurized f7 (slime_01) and f8 (slime_02)
        const t = sw - 1.0;
        if (slime(1)) {
          ctx.globalAlpha = 1.0 - t;
          blitFull(ctx, slime(1));
        }
        if (slime(2)) {
          ctx.globalAlpha = t;
          blitFull(ctx, slime(2));
        }
      }
    }

    ctx.restore();
  }

  //~ end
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

  //~ full
  function drawTuner(ctx) {
    const x = TUNER_RECT.x * W, y = TUNER_RECT.y * H;
    const w = TUNER_RECT.w * W, h = TUNER_RECT.h * H;

    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();

    const alpha = Math.max(0.14, vis.tunerAlpha);
    const inTune = vis.tunerAlpha > 0.2 && Math.abs(vis.tunerCents) < 4.5;

    const needleA = -Math.PI * 0.5 + (vis.tunerNeedle / 50) * (Math.PI * 0.295);
    const nx0 = TUNER_ARC.cx + Math.cos(needleA) * (TUNER_ARC.r * 0.46);
    const ny0 = TUNER_ARC.cy + Math.sin(needleA) * (TUNER_ARC.r * 0.46);
    const nx1 = TUNER_ARC.cx + Math.cos(needleA) * (TUNER_ARC.r - 4);
    const ny1 = TUNER_ARC.cy + Math.sin(needleA) * (TUNER_ARC.r - 4);

    ctx.save();
    ctx.strokeStyle = inTune
      ? `rgba(175, 255, 92, ${alpha})`
      : `rgba(235, 195, 255, ${alpha})`;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.shadowColor = inTune ? 'rgba(142, 235, 40, 0.95)' : 'rgba(186, 82, 255, 0.95)';
    ctx.shadowBlur = glow * (vis.tunerAlpha > 0.15 ? 10 : 0);
    ctx.beginPath(); ctx.moveTo(nx0, ny0); ctx.lineTo(nx1, ny1); ctx.stroke();
    ctx.restore();

    drawGothicNote(ctx, vis.tunerNote, vis.tunerSharp, x + w * 0.51, y + h * 0.72, 0.84, inTune, vis.tunerAlpha);

    const tGlass = ctx.createLinearGradient(x, y, x + w * 0.8, y + h);
    tGlass.addColorStop(0.0, 'rgba(255, 255, 255, 0.08)');
    tGlass.addColorStop(0.35, 'rgba(255, 255, 255, 0.01)');
    tGlass.addColorStop(1.0, 'rgba(0, 0, 0, 0.00)');
    ctx.fillStyle = tGlass;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle='rgba(229,220,245,.18)';ctx.lineWidth=.65;
    roundRectPath(ctx,x+1.6,y+1.6,w-3.2,h-3.2,3.0);ctx.stroke();

    ctx.restore();
  }
  //~ end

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

    //~ full
    // 1. Boosted Pipes Flow, Outer Tubes, Middle Plasma Tubes & Internal-Only Logo Reactions (zero outward logo bolts)
    renderVideoReactions(ctx, dt, time);

    // Bypassed: every light fades back to the unlit chassis (new for MOD)
    if (power < 1) {
      ctx.globalAlpha = 1 - power;
      blitFull(ctx, layers.chassis);
      ctx.globalAlpha = 1;
    }

    //~ lite
//|     // The lit valves: one picture over the dark ones, stronger the harder you play
//|     if (ready('valves')) {
//|       ctx.globalAlpha = power * (0.2 + 0.8 * vis.valves);
//|       blitFull(ctx, layers.valves);
//|       ctx.globalAlpha = 1;
//|     }
//|     drawCredit(ctx);
//|     drawCabinet(ctx);
//|     // Bypassed: the picture goes dark
//|     if (power < 1) {
//|       ctx.globalCompositeOperation = 'source-atop';
//|       ctx.fillStyle = `rgba(4, 2, 8, ${0.5 * (1 - power)})`;
//|       ctx.fillRect(0, 0, W, H);
//|       ctx.globalCompositeOperation = 'source-over';
//|     }
//|
    //~ end
    //~ full
    // The cabinet display sits behind the slime (new for MOD)
    drawCredit(ctx);
    drawCabinet(ctx);

    // 2. Physical Shockwave Slime Splash
    renderVideoSlime(ctx, dt, time);

    //~ end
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

    //~ full
    // 6. Live Gothic Chromatic Tuner
    drawTuner(ctx);

    //~ end
    // 7. Live Shared Preset Display + SAVE / DELETE
    drawPresetSection(ctx);

    // 8. Engraved labels are part of the registered chassis, not a floating white overlay.
  }

  //~ full
  // ======================================================================================
  // THE ORIGINAL 5-CHANNEL REACTIVE STATE MACHINE
  // ======================================================================================
  function stepDynamics(dt) {
    const smooth = (cur, target, atk, rel) => {
      const tau = target > cur ? atk : rel;
      return cur + (target - cur) * (1.0 - Math.exp(-dt / tau));
    };

    const inM = dbToMeterNorm(audio.inputDb);
    const outM = dbToMeterNorm(audio.outputDb);
    vis.inMeter  = smooth(vis.inMeter,  inM,  0.020, 0.18);
    vis.outMeter = smooth(vis.outMeter, outM, 0.020, 0.18);

    // Clean silence guard when gated (so subtle idle glow rests undisturbed in silence)
    const gateClosed = (params.gate > 0.5) && (audio.gateEnv < 0.08) && (audio.inputDb < -46);
    const gateScale = gateClosed ? 0.0 : (params.gate > 0.5 ? Math.max(0.22, audio.gateEnv) : 1.0);

    // Wide-range, continuously proportional Pre-Amp Guitar Input curve (-48 dBFS floor, 40 dB span)
    const shapeLevel = (lin, floorDb, spanDb, exp) => {
      const n = toGuitarLevel(lin, floorDb, spanDb);
      if (n <= 0.03) return 0;
      return Math.pow((n - 0.03) / 0.97, exp);
    };

    const diRms  = shapeLevel(audio.rms,  -48, 40, 1.05);
    const diLow  = shapeLevel(audio.low,  -50, 40, 1.05);
    const diMid  = shapeLevel(audio.mid,  -50, 40, 1.05);
    const diHigh = shapeLevel(audio.high, -52, 40, 1.05);

    const inDriveRaw = Math.max(0, Math.min(1, (audio.inputDb + 44) / 40));
    const inDrive = Math.pow(inDriveRaw, 1.08);

    const rawEnergy = Math.min(1.0, Math.max(diRms, inDrive * 0.92)) * gateScale;
    const rawLow    = Math.min(1.0, Math.max(diLow, rawEnergy * 0.52)) * gateScale;
    const rawMid    = Math.min(1.0, Math.max(diMid, rawEnergy * 0.52)) * gateScale;
    const rawHigh   = Math.min(1.0, Math.max(diHigh, rawEnergy * 0.45)) * gateScale;

    const meterRise = Math.max(0, (inDriveRaw - vis.prevInDrive) * 5.4);
    vis.prevInDrive = inDriveRaw;
    const diAttack = Math.min(1.0, Math.pow(Math.max(0, audio.attack - 0.005) * 11.5, 0.85));
    const rawTrans = Math.min(1.0, Math.max(diAttack, meterRise)) * gateScale;

    vis.prevEnergy = vis.energy;
    vis.energy    = smooth(vis.energy,    rawEnergy, 0.026, 0.19);
    vis.low       = smooth(vis.low,       rawLow,    0.022, 0.17);
    vis.mid       = smooth(vis.mid,       rawMid,    0.024, 0.17);
    vis.high      = smooth(vis.high,      rawHigh,   0.018, 0.14);
    vis.transient = smooth(vis.transient, rawTrans,  0.010, 0.11);

    // --- CHANNEL 1: GLASS ARTERIAL PIPES & INTERNAL GLOW FLOWS (bright, luminous, continuously flowing!) ---
    const pipeTarget = Math.min(1.0, rawEnergy * 1.08 + rawTrans * 0.28);
    vis.pipeGlow = smooth(vis.pipeGlow, pipeTarget, 0.032, 0.22);
    // Gentle flow drift in silence, accelerating smoothly into rapid plasma flow on active riffs!
    vis.pipeFlowPhase = (vis.pipeFlowPhase + dt * (0.28 + vis.pipeGlow * 1.45)) % 1.0;

    // --- CHANNEL 2 & 3: SILKY-SMOOTH MIDDLE CAVITY DYNAMICS (6 Outer Tubes + 2 Central Plasma Chambers + Velvet Bounce) ---
    const tubeTarget = Math.min(1.0, rawEnergy * 0.84 + rawTrans * 0.44);
    vis.tubeStrobe = smooth(vis.tubeStrobe, tubeTarget, 0.028, 0.180);
    vis.tubeLow    = smooth(vis.tubeLow,    rawLow,     0.032, 0.210);
    vis.tubeMid    = smooth(vis.tubeMid,    rawMid,     0.032, 0.210);
    vis.tubeHigh   = smooth(vis.tubeHigh,   Math.min(1.0, rawHigh * 0.80 + rawTrans * 0.48), 0.024, 0.165);

    const resTarget = Math.min(1.0, rawEnergy * 0.96 + rawTrans * 0.34);
    vis.resGlow = smooth(vis.resGlow, resTarget, 0.032, 0.260);

    // Unified cavity ambient velvet bounce light (subtle 0.16 glow in silence -> rich 0.96 violet bay glow on loud riffs!)
    const cavTarget = Math.min(1.0, 0.16 + vis.resGlow * 0.52 + vis.tubeStrobe * 0.36);
    vis.cavityLight = smooth(vis.cavityLight, cavTarget, 0.055, 0.320);

    // --- CHANNEL 4: INTERNAL-ONLY Lil Slam2 LOGO REACTIONS (NO outward exploding bolts!) ---
    const chargeTarget = Math.min(1.0, rawEnergy * 0.96 + rawTrans * 0.18);
    vis.logoCharge = smooth(vis.logoCharge, chargeTarget, 0.090, 0.24);
    vis.logoAnimPos = (vis.logoAnimPos + dt * (2.2 + vis.logoCharge * 14.5)) % PIPES_COUNT;

    // Lower/outer chassis fractures track input cleanly (upper logo-flanking bolts removed)
    const crTarget = Math.min(1.0, rawEnergy * 0.72 + vis.transient * 0.45 + audio.clipLevel * 0.30);
    vis.cracklePower = smooth(vis.cracklePower, crTarget, 0.028, 0.20);

    // --- CHANNEL 5: NEAR-CLIPPING-ONLY SLIME REACTION (exact ClipVisual.h overload metric!) ---
    // overload = max(inputPeak, rawOutputPeak / 0.95): 1.00 = clipping, 0.60 = -4.4 dB below clip.
    // Below 0.60 (normal playing): slime stays 100% calm at rest (slime_00.webp)!
    // Near/at clipping (>= 0.60): slime swells/bubbles, and >= 0.72 (within ~2.8 dB of clip) launches splash wave!
    const overload = Math.max(audio.inputPeak || 0, (audio.rawOutputPeak || 0) / 0.95);
    const isClipping = !!(audio.inputClip || audio.outputClip);
    const nearClipRaw = Math.max(
      audio.clipLevel || 0,
      isClipping ? 1.0 : 0.0,
      overload > 0.60 ? Math.min(1.0, (overload - 0.60) / 0.40) : 0.0
    ) * gateScale;

    vis.slimeNearClip = smooth(vis.slimeNearClip, nearClipRaw, 0.045, 0.36);
    if (vis.slimeShockPos < 0) {
      const targetSwell = vis.slimeNearClip > 0.02 ? Math.min(2.0, vis.slimeNearClip * 2.2) : 0.0;
      vis.slimeSwellPos = smooth(vis.slimeSwellPos, targetSwell, 0.09, 0.34);
    }

    vis.slimeCooldown = Math.max(0, vis.slimeCooldown - dt);
    const triggerNearClipSplash = (overload >= 0.72) || (audio.clipLevel >= 0.08) || isClipping;
    if (triggerNearClipSplash && gateScale > 0.1 && vis.slimeCooldown <= 0 && vis.slimeShockPos < 0 && vis.slimeShockDelay <= 0) {
      vis.slimeShockDelay = 0.065;
      vis.slimeCooldown = 1.05;
    }

    // --- 10 KNOB HALO RINGS: Smoothly proportional from 0.0 in silence up to peak with input level ---
    const ringTarget = rawEnergy > 0.04 ? Math.min(1.0, Math.pow(rawEnergy, 0.85)) : 0.0;
    vis.knobRing = smooth(vis.knobRing, ringTarget, 0.028, 0.22);
    const grTarget = (params.comp > 0.5) ? Math.min(1.0, Math.max(audio.compGr || 0)) : 0.0;
    vis.compGr = smooth(vis.compGr, grTarget, 0.020, 0.14);

    // Clip LED holds & Tuner
    if (audio.inputClip) vis.inClipHold = 1.0;
    else vis.inClipHold = Math.max(0, vis.inClipHold - dt * 1.6);

    if (audio.outputClip || audio.clipLevel > 0.25) vis.outClipHold = Math.max(vis.outClipHold, audio.outputClip ? 1.0 : audio.clipLevel);
    else vis.outClipHold = Math.max(0, vis.outClipHold - dt * 1.6);

    if (audio.tunerHz > 30 && audio.tunerHz < 1500) {
      const info = hzToNote(audio.tunerHz);
      vis.tunerNote = info.letter;
      vis.tunerSharp = info.sharp;
      vis.tunerCents = info.cents;
      vis.tunerNeedle = smooth(vis.tunerNeedle, info.cents, 0.055, 0.055);
      vis.tunerAlpha = smooth(vis.tunerAlpha, 1.0, 0.04, 0.25);
    } else {
      vis.tunerAlpha = smooth(vis.tunerAlpha, 0.0, 0.05, 0.30);
      vis.tunerNeedle = smooth(vis.tunerNeedle, 0.0, 0.15, 0.15);
    }
  }
  //~ lite
//|   // Meters, clip lights and the knob rings follow the levels
//|   function stepDynamics(dt) {
//|     const follow = (now, target, rise, fall) => now + (target - now) * (1 - Math.exp(-dt / (target > now ? rise : fall)));
//|     vis.inMeter = follow(vis.inMeter, dbToMeterNorm(audio.inputDb), 0.03, 0.18);
//|     vis.outMeter = follow(vis.outMeter, dbToMeterNorm(audio.outputDb), 0.03, 0.18);
//|     vis.valves = follow(vis.valves, Math.max(0, Math.min(1, (audio.inputDb + 48) / 36)), 0.04, 0.35);
//|     vis.knobRing = follow(vis.knobRing, Math.max(0, Math.min(1, (audio.inputDb + 44) / 40)), 0.03, 0.22);
//|     vis.inClipHold = audio.inputClip ? 1 : Math.max(0, vis.inClipHold - dt * 1.6);
//|     vis.outClipHold = audio.outputClip ? 1 : Math.max(0, vis.outClipHold - dt * 1.6);
//|   }
  //~ end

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
    //~ full
    low_level: -90, mid_level: -90, high_level: -90, gate_open: 0, comp_reduction: 0, tuner: 0
    //~ end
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
    //~ full
    audio.gateEnv = levels.gate_open;
    audio.compGr = Math.min(1, levels.comp_reduction / 9);
    audio.tunerHz = levels.tuner;
    audio.low = lit ? linear(levels.low_level) : 0;
    audio.mid = lit ? linear(levels.mid_level) : 0;
    audio.high = lit ? linear(levels.high_level) : 0;
    audio.rms = Math.sqrt(audio.low * audio.low + audio.mid * audio.mid + audio.high * audio.high);

    const overload = Math.max(audio.inputPeak, audio.rawOutputPeak / 0.95);
    audio.clipLevel *= Math.exp(-dt / 0.24);
    if (overload >= 1) audio.clipLevel = Math.max(audio.clipLevel, Math.min(1, 0.30 + 0.45 * (overload - 1)));
    //~ end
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
  const STORE = 'lil-slam2.presets';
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
  const IR_URI = 'https://github.com/danimourinho/lil-slam2-mod#ir';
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

  //~ full
  // ======================================================================================
  // THE LOOP: display rate while something moves, 20 fps for the idle breathing, and
  // nothing at all while the face can't be seen.
  // ======================================================================================
  const IDLE_FRAME = 1 / 20;
  let running = false, visible = true, detachedAt = 0;
  let lastFrame = 0, lastMotion = 0, slowTime = 0;
  let watcher = null;

  function wake() { lastMotion = performance.now(); }
  function isMoving(now) {
    return now - lastMotion < 1500 || vis.energy > 0.01 || vis.slimeShockPos >= 0 || vis.slimeShockDelay > 0 ||
      vis.activeTarget !== null || (power > 0 && power < 1);
  }

  // A browser that can't keep up gets a smaller canvas, in two steps
  const CANVAS_SIZES = [[1123, 614], [749, 410]];
  function watchSpeed(seconds) {
    slowTime = seconds > 0.030 ? slowTime + seconds : Math.max(0, slowTime - 2 * seconds);
    if (slowTime < 2 || !CANVAS_SIZES.length) return;
    slowTime = 0;
    [canvas.width, canvas.height] = CANVAS_SIZES.shift();
    scale = FS * canvas.width / 1872;
    glow = 0.5 * canvas.width / 1872;
  }

  function loop(now) {
    if (!running) return;
    requestAnimationFrame(loop);
    if (!root.isConnected) {                  // not on the pedalboard yet, or removed from it
      if (!detachedAt) detachedAt = now;
      else if (now - detachedAt > 5000) stop();
      return;
    }
    detachedAt = 0;
    const elapsed = (now - lastFrame) * 0.001;
    const moving = isMoving(now);
    if (!visible || !ready('chassis') || (!moving && elapsed < IDLE_FRAME)) return;
    if (moving && elapsed < 1 && ready(slimeName(SLIME_COUNT - 1))) watchSpeed(elapsed);
    lastFrame = now;
    const dt = Math.min(0.05, Math.max(0.001, elapsed));
    readLevels(dt);
    stepDynamics(dt);
    renderFrame(mainCtx, dt, now * 0.001);
    if (!root.classList.contains('live') && ready('slime_00')) goLive();
  }

  // The first complete frame replaces the still image; the slime reel loads after it
  function goLive() {
    root.classList.add('live');
    for (let i = 1; i < SLIME_COUNT; i++) loadLayer(slimeName(i));
    if (window.lilSlam2IntroShown) return;
    window.lilSlam2IntroShown = true;         // once for each page load, like the desktop's once per launch
    loadImage(originalUrl('slime_studios_intro')).then(img => {
      const intro = document.createElement('canvas');
      intro.className = 'ls-intro';
      intro.width = 1404; intro.height = 768;
      drawIntro(intro, img);
      root.appendChild(intro);
      setTimeout(() => intro.classList.add('fade'), 2500);
      setTimeout(() => intro.remove(), 3100);
    }).catch(() => {});
  }

  // The desktop's transparent splash: black becomes alpha, and one long strand is shortened
  function drawIntro(canvas, img) {
    const src=document.createElement('canvas');src.width=img.naturalWidth||img.width;src.height=img.naturalHeight||img.height;
    const sc=src.getContext('2d');sc.drawImage(img,0,0);
    const data=sc.getImageData(0,0,src.width,src.height),d=data.data;
    for(let i=0;i<d.length;i+=4){
      const peak=Math.max(d[i],d[i+1],d[i+2])/255,a=smooth01(.009,.28,peak);
      if(a<=.001){d[i]=d[i+1]=d[i+2]=d[i+3]=0;continue;}
      d[i]/=a;d[i+1]/=a;d[i+2]/=a;d[i+3]=255*a;
    }
    sc.putImageData(data,0,0);
    const ctx=canvas.getContext('2d');
    // The canvas is the amp: a crop of the full 16:9 picture
    ctx.setTransform(canvas.width/1872,0,0,canvas.height/1024,-24*canvas.width/1872,-34*canvas.height/1024);
    const N=104,M=23;
      const ww=1920,hh=1080;
      function shape(u,v){
        const m=smooth01(.555,.615,u)*(1-smooth01(.735,.775,u))*(1-smooth01(.202,.234,v));
        return [u+(.595+(u-.595)*.40-u)*m,v+(.235+(v-.235)*.19-v)*m];
      }
      function pos(u,v){
        return (-.31+1.66*shape(u,v)[1])*hh;
      }
      for(let col=0;col<N;col++){
        const u=(col+.5)/N;
        for(let row=0;row<M;row++){
          const v0=row/M,v1=(row+1)/M,ay=pos(u,v0),by=pos(u,v1);
          if(by<0||ay>hh)continue;
          const v=(v0+v1)/2;
          const x=(.01+.98*shape(col/N,v)[0])*ww;
          const w=.98*(shape((col+1)/N,v)[0]-shape(col/N,v)[0])*ww+.35;
          ctx.drawImage(src,col*src.width/N,row*src.height/M,src.width/N,src.height/M,x,ay,w,by-ay+.28);
        }
      }
  }
  //~ lite
//|   // THE LOOP: 30 frames a second while something moves, and no frames at all otherwise
//|   let running = false, visible = true, asleep = true;
//|   let lastFrame = 0, lastMotion = 0;
//|   let watcher = null;
//|
//|   function wake() {
//|     lastMotion = performance.now();
//|     if (running && asleep) { asleep = false; requestAnimationFrame(loop); }
//|   }
//|   function loop(now) {
//|     asleep = !running || !visible || (now - lastMotion > 1500 && vis.activeTarget === null);
//|     if (asleep) return;
//|     requestAnimationFrame(loop);
//|     if (now - lastFrame < 30 || !ready('chassis') || !root.isConnected) return;
//|     const dt = Math.min(0.1, Math.max(0.001, (now - lastFrame) * 0.001));
//|     lastFrame = now;
//|     readLevels(dt);
//|     stepDynamics(dt);
//|     renderFrame(mainCtx, dt, now * 0.001);
//|     if (ready('knob')) root.classList.add('live');
//|   }
  //~ end

  function start() {
    if (running) return;
    //~ full
    Object.keys(layers).forEach(name => { if (!name.startsWith('slime_')) loadLayer(name); });
    loadLayer('slime_00');
    //~ lite
//|     Object.keys(layers).forEach(loadLayer);
    //~ end
    if (window.IntersectionObserver && !watcher) {
      //~ full
      watcher = new IntersectionObserver(entries => { visible = entries[entries.length - 1].isIntersecting; });
      //~ lite
//|       watcher = new IntersectionObserver(entries => { visible = entries[entries.length - 1].isIntersecting; if (visible) wake(); });
      //~ end
      watcher.observe(root);
    }
    running = true;
    //~ full
    detachedAt = 0;
    wake();
    requestAnimationFrame(loop);
    //~ lite
//|     asleep = true;
//|     wake();
    //~ end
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
