/* 3D scenes: OBD diagnostics. Also defines S.d3 – shared device/screen helpers used by lights.js and plugs.js. */
(function (S) {
  'use strict';
  if (!window.THREE || !S.scene3d) return;
  var THREE = window.THREE, R = S.scene3d.register, PI = Math.PI;
  var V = function (cs, en) { return { cs: cs, en: en }; };

  /* ================================================================ helpers */
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  var D = S.d3 = {};

  /** Generic dark device UI. spec = { title, rows:[{t, c, r, rc, bg}], progress, big, bigC, foot, footC, check } */
  D.ui = function (x, W, H, spec) {
    spec = spec || {};
    var u = W / 100;
    x.fillStyle = '#0b1620'; x.fillRect(0, 0, W, H);
    var top = 0;
    if (spec.title) {
      x.fillStyle = spec.titleBg || '#1d4f73'; x.fillRect(0, 0, W, u * 11);
      x.fillStyle = '#eaf3fb'; x.font = 'bold ' + (u * 6.2) + 'px ' + FONT; x.textBaseline = 'middle';
      x.fillText(spec.title, u * 3, u * 5.6);
      top = u * 11;
    }
    var y = top + u * 4;
    (spec.rows || []).forEach(function (r) {
      var rh = u * (r.h || 9);
      if (r.bg) { x.fillStyle = r.bg; x.fillRect(u * 2, y, W - u * 4, rh - u * 1.2); }
      x.fillStyle = r.c || '#d7e3ee'; x.font = (r.bold ? 'bold ' : '') + (u * (r.size || 5.4)) + 'px ' + FONT; x.textBaseline = 'middle';
      x.fillText(r.t, u * 4, y + rh / 2 - u * 0.6);
      if (r.r != null) { x.textAlign = 'right'; x.fillStyle = r.rc || '#9fd3f2'; x.fillText(r.r, W - u * 4, y + rh / 2 - u * 0.6); x.textAlign = 'left'; }
      y += rh;
    });
    if (spec.progress != null) {
      x.fillStyle = '#26384a'; x.fillRect(u * 6, y + u * 2, W - u * 12, u * 5);
      x.fillStyle = spec.progressC || '#30a46c'; x.fillRect(u * 6, y + u * 2, (W - u * 12) * spec.progress, u * 5);
      y += u * 10;
    }
    if (spec.big) {
      x.fillStyle = spec.bigC || '#30a46c'; x.font = 'bold ' + (u * (spec.bigSize || 12)) + 'px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(spec.big, W / 2, spec.bigY != null ? spec.bigY * H : (y + H) / 2);
      x.textAlign = 'left';
    }
    if (spec.foot) {
      x.fillStyle = spec.footC || '#9aa5b8'; x.font = (u * 4.6) + 'px ' + FONT; x.textBaseline = 'bottom';
      x.fillText(spec.foot, u * 3, H - u * 2.5);
    }
  };

  /** Handheld scan tool (rubber-armoured body, bezel, keypad, status LEDs, cable gland). Screen faces +Z, body upright.
   *  Returns { group, screen } */
  D.scanner = function (K, draw, opts) {
    opts = opts || {};
    var g = new THREE.Group();
    var armour = K.M.clone('toolYellow', { color: opts.color || 0xf2b705, roughness: 0.62 });
    // armoured shell: waisted outline (wider head for the screen, narrower grip)
    var outline = K.G.shape([[-0.058, 0.104], [0.058, 0.104], [0.06, 0.03], [0.052, -0.01], [0.052, -0.098], [0.046, -0.106], [-0.046, -0.106], [-0.052, -0.098], [-0.052, -0.01], [-0.06, 0.03]]);
    var shell = K.mesh(K.G.extrude(outline, 0.034, 0.007, 6), armour); g.add(shell);
    var body = K.mesh(K.G.extrude(K.G.shape([[-0.05, 0.096], [0.05, 0.096], [0.052, 0.03], [0.045, -0.008], [0.045, -0.094], [-0.045, -0.094], [-0.045, -0.008], [-0.052, 0.03]]), 0.006, 0.0015, 4), 'plasticBlack');
    body.position.z = 0.0165; g.add(body);
    // side grip ribs
    [-1, 1].forEach(function (sd) {
      for (var i = 0; i < 6; i++) { var rib = K.mesh(K.G.rbox(0.004, 0.009, 0.026, 0.0015), 'rubber'); rib.position.set(sd * 0.0535, -0.03 - i * 0.012, 0); g.add(rib); }
    });
    // screen + bezel
    var screen = K.FX.canvasPanel(0.086, 0.088, draw, { px: 440, state: opts.state });
    screen.position.set(0, 0.033, 0.0201); g.add(screen);
    [[0, 0.079, 0.094, 0.004], [0, -0.013, 0.094, 0.004], [-0.045, 0.033, 0.004, 0.096], [0.045, 0.033, 0.004, 0.096]].forEach(function (f) {
      var bar = K.mesh(K.G.rbox(f[2], f[3], 0.003, 0.001), 'blackGloss'); bar.position.set(f[0], f[1], 0.0205); g.add(bar);
    });
    var glass = K.mesh(K.G.box(0.086, 0.088, 0.0006, 0), 'glassClear'); glass.position.set(0, 0.033, 0.0212); glass.userData.noShadow = true; g.add(glass);
    // status LEDs
    [['hiOk', -0.012], ['hiAccent', 0], ['hiDanger', 0.012]].forEach(function (l) { var led = K.mesh(K.G.cylZ(0.0022, 0.002, 10), l[0]); led.position.set(l[1], 0.089, 0.0202); g.add(led); });
    // keypad: function keys, D-pad, OK, ESC
    var keyMat = K.M.clone('plasticGrey', { color: 0x3a3f46, roughness: 0.5 });
    [-0.028, -0.0095, 0.0095, 0.028].forEach(function (x) { var k = K.mesh(K.G.rbox(0.015, 0.008, 0.004, 0.0015), keyMat); k.position.set(x, -0.026, 0.0205); g.add(k); });
    var ring = K.mesh(K.G.cylZ(0.021, 0.003, 32), keyMat); ring.position.set(0, -0.06, 0.0205); g.add(ring);
    [[0, 0.014, 0], [0, -0.014, PI], [-0.014, 0, PI / 2], [0.014, 0, -PI / 2]].forEach(function (a) {
      var tri = K.mesh(K.G.extrude(K.G.shape([[-0.0035, -0.002], [0.0035, -0.002], [0, 0.003]]), 0.001, 0), 'plasticWhite'); tri.position.set(a[0], -0.06 + a[1], 0.0224); tri.rotation.z = a[2]; g.add(tri);
    });
    var ok = K.mesh(K.G.cylZ(0.0085, 0.005, 24), 'hiOk'); ok.position.set(0, -0.06, 0.0212); g.add(ok);
    var esc = K.mesh(K.G.rbox(0.014, 0.009, 0.004, 0.002), K.M.clone('toolRed')); esc.position.set(-0.03, -0.088, 0.0205); g.add(esc);
    var ent = K.mesh(K.G.rbox(0.014, 0.009, 0.004, 0.002), keyMat); ent.position.set(0.03, -0.088, 0.0205); g.add(ent);
    // back: battery door + hanger hook stub
    var door = K.mesh(K.G.rbox(0.06, 0.07, 0.003, 0.002), 'plasticTex'); door.position.set(0, -0.045, -0.018); g.add(door);
    if (opts.cable !== false) {
      var pts = opts.cable || [[0, -0.1, 0], [0, -0.16, -0.02], [0.05, -0.24, -0.05]];
      g.add(K.mesh(K.G.tube(pts, 0.0045), 'rubber'));
      var gland = K.mesh(K.G.revolve([[0, 0], [0.0095, 0], [0.0095, 0.006], [0.0075, 0.008], [0.0075, 0.012], [0.0065, 0.014], [0.0065, 0.018], [0.0055, 0.02], [0.005, 0.03], [0, 0.03]], 16), 'rubber');
      var d0 = K.v3(pts[1]).sub(K.v3(pts[0])).normalize();
      gland.position.copy(K.v3(pts[0])).add(d0.clone().multiplyScalar(-0.006));
      gland.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d0);
      g.add(gland);
    }
    return { group: g, screen: screen };
  };

  /** OBD-II (J1962) male plug: trapezoid shroud with 16 pins, ribbed grip body, strain relief. Mating face towards -Z. */
  D.obdPlug = function (K) {
    var g = new THREE.Group();
    var outer = [[-0.021, 0.008], [0.021, 0.008], [0.017, -0.008], [-0.017, -0.008]], inner = [[-0.0192, 0.0066], [-0.0156, -0.0066], [0.0156, -0.0066], [0.0192, 0.0066]];
    var shroud = K.mesh(K.G.extrude(K.G.shape(outer, [inner]), 0.014, 0.0006, 2), 'plasticBlack'); shroud.position.z = -0.007; g.add(shroud);
    var floorP = K.mesh(K.G.extrude(K.G.shape(outer), 0.003, 0), 'plasticBlack'); floorP.position.z = 0.0005; g.add(floorP);
    var tongue = K.mesh(K.G.box(0.034, 0.0022, 0.011), 'plasticTex'); tongue.position.set(0, 0, -0.0065); g.add(tongue);
    for (var row = 0; row < 2; row++) for (var i = 0; i < 8; i++) {
      var pin = K.mesh(K.G.box(0.0017, 0.0007, 0.009, 0), 'brass');
      pin.position.set(-0.0147 + i * 0.0042, row ? -0.0015 : 0.0015, -0.007); pin.userData.noShadow = true; g.add(pin);
    }
    var body = K.mesh(K.G.extrude(K.G.shape([[-0.024, -0.012], [0.024, -0.012], [0.026, 0], [0.024, 0.012], [-0.024, 0.012], [-0.026, 0]]), 0.03, 0.003, 4), 'plasticTex'); body.position.z = 0.018; g.add(body);
    [-1, 1].forEach(function (sd) { for (var k = 0; k < 4; k++) { var rib = K.mesh(K.G.rbox(0.003, 0.018, 0.0035, 0.001), 'plasticBlack'); rib.position.set(sd * 0.0262, 0, 0.009 + k * 0.006); g.add(rib); } });
    var relief = K.mesh(K.G.revolve([[0, 0], [0.011, 0], [0.011, 0.004], [0.009, 0.006], [0.009, 0.009], [0.008, 0.011], [0.008, 0.014], [0.007, 0.016], [0.007, 0.019], [0.006, 0.021], [0.0055, 0.03], [0, 0.03]], 16), 'rubber');
    relief.rotation.x = PI / 2; relief.position.z = 0.033; g.add(relief);
    return g;
  };
  /** OBD-II female port (in dash): flange with mounting ears, trapezoid cavity, 16 contacts. Opening towards +Z. */
  D.obdPort = function (K) {
    var g = new THREE.Group();
    var trap = K.G.shape([[-0.025, 0.011], [0.025, 0.011], [0.02, -0.011], [-0.02, -0.011]], [[[-0.021, 0.008], [-0.017, -0.008], [0.017, -0.008], [0.021, 0.008]]]);
    var frame = K.mesh(K.G.extrude(trap, 0.02, 0.001), 'plasticBlack'); g.add(frame);
    var back = K.mesh(K.G.extrude(K.G.shape([[-0.021, 0.008], [0.021, 0.008], [0.017, -0.008], [-0.017, -0.008]]), 0.004, 0), 'plasticTex'); back.position.z = -0.008; g.add(back);
    var bar = K.mesh(K.G.box(0.036, 0.0052, 0.012), K.M.clone('plasticWhite', { color: 0x8a56c9, roughness: 0.6 })); bar.position.set(0, 0, -0.002); g.add(bar);
    for (var row = 0; row < 2; row++) for (var i = 0; i < 8; i++) {
      var pin = K.mesh(K.G.box(0.0018, 0.0008, 0.009, 0), 'brass');
      pin.position.set(-0.0147 + i * 0.0042, row ? -0.003 : 0.003, -0.001); pin.userData.noShadow = true; g.add(pin);
    }
    [-1, 1].forEach(function (sd) {
      var ear = K.mesh(K.G.rbox(0.014, 0.016, 0.004, 0.002), 'plasticBlack'); ear.position.set(sd * 0.031, 0, -0.008); g.add(ear);
      var scr = K.mesh(K.G.cylZ(0.0035, 0.002, 12), 'zinc'); scr.position.set(sd * 0.032, 0, -0.0055); g.add(scr);
    });
    return g;
  };

  /** Instrument cluster: binnacle with visor, canvas face, chrome dial bezels and 3D needles. Returns { group, face, needles } */
  D.cluster = function (K, draw, state) {
    var g = new THREE.Group();
    var side = K.G.shape([[-0.075, -0.1], [0.0, -0.1], [0.0, 0.088], [0.05, 0.1], [0.05, 0.112], [-0.02, 0.112], [-0.075, 0.06]]);
    var hood = K.mesh(K.G.extrude(side, 0.46, 0.012, 6), 'plasticTex'); hood.rotation.y = -PI / 2; hood.position.z = -0.02; g.add(hood);
    var recess = K.mesh(K.G.rbox(0.4, 0.17, 0.01, 0.004), 'plasticBlack'); recess.position.z = -0.004; g.add(recess);
    var face = K.FX.canvasPanel(0.38, 0.15, draw, { px: 760, state: state }); face.position.z = 0.002; g.add(face);
    var needles = [];
    [-0.1368, 0.1368].forEach(function (x, i) {
      var bez = K.mesh(K.G.torus(0.056, 0.0035, PI * 2, 48), 'chrome'); bez.position.set(x, -0.0075, 0.006); g.add(bez);
      var hubN = K.mesh(K.G.cylZ(0.007, 0.006, 20), 'blackGloss'); hubN.position.set(x, -0.0075, 0.008); g.add(hubN);
      var piv = new THREE.Group(); piv.position.set(x, -0.0075, 0.0075);
      var nd = K.mesh(K.G.box(0.0022, 0.046, 0.0012, 0), K.M.clone('hiDanger', { emissiveIntensity: 0.9 })); nd.position.y = 0.02; nd.userData.noShadow = true; piv.add(nd);
      piv.rotation.z = i ? 1.9 : 1.2; g.add(piv); needles.push(piv);
    });
    var glass = K.mesh(K.G.box(0.4, 0.17, 0.0015, 0), K.M.clone('glassClear', { opacity: 0.06, envMapIntensity: 0.25, roughness: 0.05 })); glass.position.z = 0.014; glass.userData.noShadow = true; g.add(glass);
    return { group: g, face: face, needles: needles };
  };

  /** Smartphone with a canvas screen (upright, screen faces +Z). Returns { group, screen } */
  D.phone = function (K, draw, state) {
    var g = new THREE.Group();
    g.add(K.mesh(K.G.rbox(0.074, 0.152, 0.0085, 0.0042), K.M.clone('alu', { color: 0x2b2e33, roughness: 0.35 })));
    var front = K.mesh(K.G.rbox(0.071, 0.149, 0.001, 0.0004), 'blackGloss'); front.position.z = 0.0043; g.add(front);
    var scr = K.FX.canvasPanel(0.066, 0.14, draw, { px: 240, state: state }); scr.position.z = 0.0051; g.add(scr);
    var cam = K.mesh(K.G.cylZ(0.0025, 0.0006, 12), 'blackGloss'); cam.position.set(0, 0.066, 0.0054); g.add(cam);
    [[0.0375, 0.03, 0.018], [0.0375, 0.005, 0.009], [-0.0375, 0.02, 0.012]].forEach(function (b) { var bt = K.mesh(K.G.rbox(0.0014, b[2], 0.003, 0.0006), 'steelDark'); bt.position.set(b[0], b[1], 0); g.add(bt); });
    var lens = K.mesh(K.G.cylZ(0.0065, 0.0016, 20), 'blackGloss'); lens.position.set(-0.02, 0.055, -0.005); g.add(lens);
    return { group: g, screen: scr };
  };

  /** Laptop (open). Base at y = 0, hinge along X at the back. Returns { group, screen, lid } */
  D.laptop = function (K, draw, opts) {
    opts = opts || {};
    var W = opts.w || 0.33, Dp = opts.d || 0.225, open = opts.open == null ? 0.22 : opts.open;
    var shellM = K.M.clone('alu', { color: 0x8f959c, roughness: 0.42 });
    var g = new THREE.Group();
    g.add(K.at(K.mesh(K.G.rbox(W, 0.014, Dp, 0.005), shellM), 0, 0.007, 0));
    var keys = K.FX.canvasPanel(W * 0.9, Dp * 0.5, function (x, w, h) {
      x.fillStyle = '#15171a'; x.fillRect(0, 0, w, h);
      var rows = 5, cols = 14, kw = w / cols, kh = h / rows;
      for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
        if (r === 4 && c > 3 && c < 9) { if (c === 4) { x.fillStyle = '#2a2d33'; x.fillRect(c * kw + kw * 0.08, r * kh + kh * 0.1, kw * 5 - kw * 0.16, kh * 0.8); } continue; }
        x.fillStyle = '#2a2d33'; x.fillRect(c * kw + kw * 0.08, r * kh + kh * 0.1, kw * 0.84, kh * 0.8);
        x.fillStyle = '#8b929b'; x.fillRect(c * kw + kw * 0.3, r * kh + kh * 0.38, kw * 0.18, kh * 0.14);
      }
    }, { px: 512 });
    keys.rotation.x = -PI / 2; keys.position.set(0, 0.0143, -Dp * 0.14); g.add(keys);
    var pad = K.mesh(K.G.rbox(W * 0.3, 0.0008, Dp * 0.26, 0.0003), K.M.clone('alu', { color: 0x7b8087, roughness: 0.25 })); pad.position.set(0, 0.0143, Dp * 0.3); g.add(pad);
    var hinge = K.mesh(K.G.cylX(0.006, W * 0.7, 14), 'plasticBlack'); hinge.position.set(0, 0.014, -Dp / 2 + 0.004); g.add(hinge);
    var lid = new THREE.Group(); lid.position.set(0, 0.016, -Dp / 2 + 0.004);
    var lidH = Dp - 0.01;
    lid.add(K.at(K.mesh(K.G.rbox(W, lidH, 0.007, 0.003), shellM), 0, lidH / 2, 0));
    var bezel = K.mesh(K.G.rbox(W - 0.008, lidH - 0.008, 0.001, 0.0004), 'blackGloss'); bezel.position.set(0, lidH / 2, 0.0037); lid.add(bezel);
    var scr = K.FX.canvasPanel(W - 0.024, lidH - 0.03, draw, { px: opts.px || 640, state: opts.state });
    scr.position.set(0, lidH / 2 + 0.002, 0.0045); lid.add(scr);
    var cam = K.mesh(K.G.cylZ(0.0015, 0.0005, 10), 'glass'); cam.position.set(0, lidH - 0.007, 0.0043); lid.add(cam);
    lid.rotation.x = -open; g.add(lid);
    // USB diagnostic interface cable stub
    var usb = K.mesh(K.G.rbox(0.012, 0.005, 0.03, 0.001), 'plasticBlack'); usb.position.set(-W / 2 - 0.006, 0.007, -0.02); usb.rotation.y = PI / 2; g.add(usb);
    return { group: g, screen: scr, lid: lid };
  };

  /** Engine control unit: finned cast-aluminium box, two multi-pin connectors with locking levers, mounting lugs, label. */
  D.ecu = function (K) {
    var g = new THREE.Group();
    g.add(K.at(K.mesh(K.G.rbox(0.2, 0.034, 0.15, 0.006), 'aluCast'), 0, 0.02, 0));
    g.add(K.at(K.mesh(K.G.rbox(0.206, 0.006, 0.156, 0.002), 'alu'), 0, 0.004, 0));
    for (var i = 0; i < 9; i++) { var f = K.mesh(K.G.rbox(0.13, 0.012, 0.0045, 0.0015), 'aluCast'); f.position.set(0.03, 0.042, -0.064 + i * 0.016); g.add(f); }
    [[-0.095, -0.07], [-0.095, 0.07], [0.105, -0.07], [0.105, 0.07]].forEach(function (p) {
      var lug = K.mesh(K.G.rbox(0.022, 0.006, 0.022, 0.002), 'alu'); lug.position.set(p[0] + (p[0] > 0 ? 0.004 : -0.012), 0.004, p[1] * 1.12); g.add(lug);
      var b = K.mesh(K.G.hex(0.005, 0.004), 'zinc'); b.position.set(lug.position.x, 0.009, lug.position.z); g.add(b);
    });
    [-0.036, 0.036].forEach(function (z, k) {
      var sock = K.mesh(K.G.rbox(0.03, 0.03, 0.062, 0.004), 'plasticBlack'); sock.position.set(-0.11, 0.022, z); g.add(sock);
      var plug = K.mesh(K.G.rbox(0.045, 0.034, 0.058, 0.006), K.M.clone('plasticGrey', { color: k ? 0x4b4f55 : 0x2b2d31 })); plug.position.set(-0.142, 0.022, z); g.add(plug);
      var lever = K.mesh(K.G.rbox(0.05, 0.005, 0.064, 0.002), K.M.clone('plasticWhite', { color: 0x8a56c9 })); lever.position.set(-0.142, 0.042, z); g.add(lever);
      var loom = K.mesh(K.G.tube([[-0.165, 0.022, z], [-0.2, 0.022, z * 0.6], [-0.24, 0.018, 0]], 0.009), 'fabric'); g.add(loom);
    });
    var label = K.FX.canvasPanel(0.07, 0.035, function (x, w, h) { x.fillStyle = '#e9ebee'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.font = 'bold ' + h * 0.3 + 'px ' + FONT; x.fillText('ECU 0 281 0xx', w * 0.06, h * 0.4); for (var i = 0; i < 26; i++) { x.fillRect(w * 0.06 + i * w * 0.033, h * 0.55, w * (i % 3 ? 0.012 : 0.02), h * 0.32); } }, { px: 256 });
    label.rotation.x = -PI / 2; label.position.set(-0.06, 0.0375, 0); g.add(label);
    g.userData.label = label;
    return g;
  };

  /** Warning-light icon on a canvas. kind: oil, temp, batt, brake, mil, abs, tpms, airbag, glow, epc */
  D.icon = function (x, kind, cx, cy, s, color) {
    x.save(); x.translate(cx, cy); x.strokeStyle = color; x.fillStyle = color; x.lineWidth = s * 0.08; x.lineJoin = 'round'; x.lineCap = 'round';
    var t = function (txt, sz) { x.font = 'bold ' + (s * (sz || 0.32)) + 'px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 0, 0); };
    switch (kind) {
      case 'oil':
        x.beginPath(); x.moveTo(-s * 0.45, s * 0.1); x.lineTo(-s * 0.05, s * 0.1); x.lineTo(s * 0.12, -s * 0.08); x.lineTo(s * 0.42, -s * 0.02); x.lineTo(s * 0.12, s * 0.25); x.lineTo(-s * 0.45, s * 0.25); x.closePath(); x.fill();
        x.fillRect(-s * 0.36, -s * 0.06, s * 0.2, s * 0.1); x.beginPath(); x.arc(s * 0.46, s * 0.2, s * 0.05, 0, PI * 2); x.fill(); break;
      case 'temp':
        x.fillRect(-s * 0.04, -s * 0.38, s * 0.08, s * 0.5); x.beginPath(); x.arc(0, s * 0.2, s * 0.1, 0, PI * 2); x.fill();
        for (var i = 0; i < 3; i++) x.fillRect(s * 0.06, -s * 0.3 + i * s * 0.12, s * 0.14, s * 0.04);
        x.beginPath(); x.moveTo(-s * 0.4, s * 0.38); x.quadraticCurveTo(-s * 0.2, s * 0.3, 0, s * 0.38); x.quadraticCurveTo(s * 0.2, s * 0.46, s * 0.4, s * 0.38); x.stroke(); break;
      case 'batt':
        x.strokeRect(-s * 0.4, -s * 0.22, s * 0.8, s * 0.48); x.fillRect(-s * 0.3, -s * 0.32, s * 0.12, s * 0.1); x.fillRect(s * 0.18, -s * 0.32, s * 0.12, s * 0.1);
        x.font = 'bold ' + (s * 0.3) + 'px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('− +', 0, s * 0.03); break;
      case 'brake':
        x.beginPath(); x.arc(0, 0, s * 0.27, 0, PI * 2); x.stroke(); x.beginPath(); x.arc(0, 0, s * 0.42, PI * 0.7, PI * 1.3); x.stroke(); x.beginPath(); x.arc(0, 0, s * 0.42, -PI * 0.3, PI * 0.3); x.stroke(); t('!', 0.4); break;
      case 'abs':
        x.beginPath(); x.arc(0, 0, s * 0.3, 0, PI * 2); x.stroke(); x.beginPath(); x.arc(0, 0, s * 0.43, PI * 0.7, PI * 1.3); x.stroke(); x.beginPath(); x.arc(0, 0, s * 0.43, -PI * 0.3, PI * 0.3); x.stroke(); t('ABS', 0.2); break;
      case 'mil':
        x.beginPath(); x.moveTo(-s * 0.42, -s * 0.05); x.lineTo(-s * 0.3, -s * 0.05); x.lineTo(-s * 0.3, -s * 0.2); x.lineTo(s * 0.05, -s * 0.2); x.lineTo(s * 0.15, -s * 0.1); x.lineTo(s * 0.3, -s * 0.1); x.lineTo(s * 0.3, -s * 0.2); x.lineTo(s * 0.42, -s * 0.2); x.lineTo(s * 0.42, s * 0.22); x.lineTo(s * 0.3, s * 0.22); x.lineTo(s * 0.3, s * 0.12); x.lineTo(s * 0.12, s * 0.12); x.lineTo(s * 0.02, s * 0.25); x.lineTo(-s * 0.3, s * 0.25); x.lineTo(-s * 0.3, s * 0.1); x.lineTo(-s * 0.42, s * 0.1); x.closePath(); x.stroke();
        x.fillRect(-s * 0.18, -s * 0.32, s * 0.2, s * 0.08); break;
      case 'tpms':
        x.beginPath(); x.moveTo(-s * 0.3, -s * 0.3); x.quadraticCurveTo(-s * 0.45, s * 0.05, -s * 0.28, s * 0.3); x.lineTo(s * 0.28, s * 0.3); x.quadraticCurveTo(s * 0.45, s * 0.05, s * 0.3, -s * 0.3); x.stroke(); t('!', 0.38); break;
      case 'airbag':
        x.beginPath(); x.arc(-s * 0.15, -s * 0.28, s * 0.09, 0, PI * 2); x.fill();
        x.beginPath(); x.moveTo(-s * 0.2, -s * 0.15); x.lineTo(-s * 0.25, s * 0.15); x.lineTo(s * 0.05, s * 0.15); x.lineTo(s * 0.1, s * 0.38); x.stroke();
        x.beginPath(); x.arc(s * 0.22, -s * 0.08, s * 0.17, 0, PI * 2); x.fill(); break;
      case 'glow':
        for (var k = 0; k < 4; k++) { x.beginPath(); x.arc(-s * 0.24 + k * s * 0.16, 0, s * 0.1, PI, 0, k % 2 === 1); x.stroke(); }
        x.beginPath(); x.moveTo(-s * 0.42, s * 0.25); x.lineTo(s * 0.42, s * 0.25); x.stroke(); break;
      default: t(kind, 0.3);
    }
    x.restore();
  };

  /** Workbench top for close-up scenes: laminate slab with a steel edge band and a ribbed rubber mat. Top surface at y. */
  D.bench = function (K, w, d, y) {
    w = w || 1.2; d = d || 0.7;
    var g = new THREE.Group();
    var slab = K.mesh(K.G.rbox(w, 0.04, d, 0.004), K.M.clone('wood', { color: 0x74787e, roughness: 0.7 })); slab.position.y = -0.0225; g.add(slab);
    var band = K.mesh(K.G.rbox(w + 0.006, 0.03, 0.006, 0.002), 'alu'); band.position.set(0, -0.022, d / 2 + 0.001); g.add(band);
    var mat = K.mesh(K.G.rbox(w - 0.06, 0.0025, d - 0.06, 0.001), K.M.clone('rubber', { color: 0x2c3035, roughness: 0.9 })); mat.position.y = -0.00125; g.add(mat);
    g.position.y = (y || 0) + 0.002;   // a hair above y so the top never z-fights with the studio floor
    return g;
  };

  var TOOL = {
    'generic': 'VCDS · XENTRY · VIDA…', 'mb-cl500-c216': 'XENTRY / DAS', 'volvo-xc60-b4': 'VIDA',
    'skoda-octavia-rs-tdi': 'VCDS / OBDeleven', 'toyota-gr-yaris': 'Techstream / GTS',
    'citroen-jumper-22hdi': 'Diagbox / Lexia (PP2000)'
  };
  D.toolName = function (vid) { return TOOL[vid] || TOOL.generic; };
  var PORT = {
    'generic': V('pod palubní deskou u řidiče', 'under the dash, driver side'),
    'mb-cl500-c216': V('pod palubní deskou vlevo (za krytkou)', 'under the dash, left (behind a cover)'),
    'volvo-xc60-b4': V('pod palubní deskou u řidiče', 'under the dash, driver side'),
    'skoda-octavia-rs-tdi': V('pod palubní deskou vlevo od volantu', 'under the dash, left of the steering column'),
    'toyota-gr-yaris': V('pod palubní deskou u řidiče', 'under the dash, driver side'),
    'citroen-jumper-22hdi': V('pod palubní deskou u řidiče, za krytkou (ověřit)', 'under the dash, driver side, behind a cover (verify)')
  };

  /* ================================================================ scenes */

  /* ---- warning lights */
  var LIGHTS = [['oil', '#ff3b30', V('Tlak oleje', 'Oil pressure')], ['temp', '#ff3b30', V('Teplota', 'Coolant temp')], ['batt', '#ff3b30', V('Dobíjení', 'Charging')], ['brake', '#ff3b30', V('Brzdy', 'Brakes')],
    ['mil', '#ffb000', V('Motor (MIL)', 'Engine (MIL)')], ['abs', '#ffb000', V('ABS', 'ABS')], ['tpms', '#ffb000', V('Tlak pneu', 'Tyre pressure')], ['airbag', '#ff3b30', V('Airbag', 'Airbag')]];
  R('diag.lights', {
    duration: 8, camera: { pos: [0.05, 0.06, 0.62], target: [0, 0, 0], fov: 34 }, ground: false, shadow: 0.6, thumbT: 3,
    build: function (ctx, K) {
      var root = new THREE.Group();
      var cl = D.cluster(K, function (x, W, H, st) {
        x.fillStyle = '#07090c'; x.fillRect(0, 0, W, H);
        // two dials
        [[W * 0.14, '#7aa7c7', 'km/h'], [W * 0.86, '#7aa7c7', 'rpm']].forEach(function (d) {
          x.strokeStyle = '#2b3846'; x.lineWidth = W * 0.006; x.beginPath(); x.arc(d[0], H * 0.55, H * 0.36, PI * 0.8, PI * 2.2); x.stroke();
          x.fillStyle = '#5c6b7a'; x.font = (W * 0.02) + 'px ' + FONT; x.textAlign = 'center'; x.fillText(d[2], d[0], H * 0.75);
        });
        LIGHTS.forEach(function (l, i) {
          var cx = W * (0.3 + (i % 4) * 0.135), cy = H * (i < 4 ? 0.3 : 0.7);
          var on = st && (st.all || (l[0] === 'mil' && st.mil) || (l[1] === '#ff3b30' && st.red) || (l[1] === '#ffb000' && st.yellow));
          D.icon(x, l[0], cx, cy, H * 0.28, on ? l[1] : '#1b2229');
        });
      }, { all: 1 });
      root.add(cl.group);
      return {
        root: root,
        update: function (t) {
          var st = t < 1.2 ? { all: 1 } : t < 4 ? { red: 1 } : t < 6.5 ? { yellow: 1, mil: Math.floor(t * 3) % 2 } : { mil: Math.floor(t * 3) % 2 };
          cl.face.userData.redraw(st);
          var sw = t < 1.2 ? Math.sin(Math.min(1, t / 1.2) * PI) : 0;
          cl.needles[0].rotation.z = 1.2 - sw * 2.6; cl.needles[1].rotation.z = 1.9 - sw * 2.6 + (t > 1.2 ? Math.sin(t * 9) * 0.015 - 0.35 : 0);
        },
        captions: [
          { text: V('Po zapnutí zapalování se rozsvítí všechny (test žárovek)', 'At ignition ON all light up (bulb check)'), show: [0, 1.2] },
          { text: V('ČERVENÁ = zastavit hned, motor vypnout', 'RED = stop now, switch the engine off'), show: [1.2, 4], level: 'danger' },
          { text: V('ŽLUTÁ = brzy do servisu', 'YELLOW = service soon'), show: [4, 8], level: 'accent' },
          { text: V('BLIKÁ kontrolka motoru = vynechávání → zpomalit!', 'FLASHING engine light = misfire → slow down!'), show: [6.5, 8], level: 'danger' }
        ]
      };
    }
  });

  /* ---- battery voltage */
  R('diag.battery', {
    duration: 7, camera: { pos: [0.55, 0.5, 0.75], target: [0.05, 0.12, 0], fov: 36 }, shadow: 0.8, thumbT: 4,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var N = S.n1;
      root.add(D.bench(K, 1.1, 0.7, 0));
      var bat = N.battery(K, { type: N.vtype(ctx.vehicle) }); root.add(bat);
      var posT = new THREE.Object3D(); posT.position.copy(bat.userData.pos); bat.add(posT);
      var negT = new THREE.Object3D(); negT.position.copy(bat.userData.neg); bat.add(negT);
      // charger / maintainer
      var ch = new THREE.Group();
      ch.add(N.chargerBody(K));
      var chScreen = K.FX.canvasPanel(0.07, 0.03, function (x, W, H, st) {
        x.fillStyle = '#062d18'; x.fillRect(0, 0, W, H); x.fillStyle = st ? '#45f08b' : '#225e3a'; x.font = 'bold ' + H * 0.7 + 'px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(st ? '13.6V' : '--.-', W / 2, H / 2);
      }, { state: 0 });
      chScreen.rotation.x = -PI / 2 + 0.35; chScreen.position.set(-0.02, 0.0635, 0.024); ch.add(chScreen);
      ch.position.set(-0.34, 0, 0.14); ch.rotation.y = 0.5; root.add(ch);
      var redC = N.croc(K, true, 0.75), blkC = N.croc(K, false, 0.75);
      root.add(redC); root.add(blkC);
      var chW = new THREE.Vector3(-0.27, 0.03, 0.08);
      var bp = bat.userData.pos, bn = bat.userData.neg;
      var rT = new THREE.Vector3(bp.x + 0.077, bp.y + 0.002, bp.z), nT = new THREE.Vector3(bn.x - 0.077, bn.y + 0.002, bn.z);
      root.add(K.mesh(K.G.tube([chW, [-0.1, 0.02, 0.22], [0.2, 0.012, 0.26], [0.33, 0.04, 0.2], [rT.x + 0.1, rT.y - 0.02, rT.z + 0.05], [rT.x + 0.04, rT.y + 0.012, rT.z], rT], 0.0035, false, 60), K.M.clone('toolRed', { roughness: 0.6 })));
      root.add(K.mesh(K.G.tube([chW.clone().add(new THREE.Vector3(-0.02, 0, 0)), [-0.3, 0.012, -0.03], [nT.x - 0.1, 0.05, nT.z - 0.02], [nT.x - 0.07, nT.y + 0.02, nT.z], nT], 0.0035, false, 50), 'rubber'));
      var meter = { group: N.meter(K, { v: '11.8', c: '#8a1c1c' }) }; meter.screen = meter.group.userData.disp;
      meter.group.position.set(0.32, 0.085, 0.2); meter.group.rotation.set(-0.5, 0.35, 0); root.add(meter.group);
      var cableR = null;
      return {
        root: root,
        update: function (t) {
          var k = T.seg(t, 1.2, 2.6);
          redC.position.set(bp.x, bp.y - 0.022 + (1 - k) * 0.07, bp.z); redC.rotation.set(0, 0, 0.3);
          blkC.position.set(bn.x, bn.y - 0.022 + (1 - k) * 0.07, bn.z); blkC.rotation.set(0, PI, 0.3);
          redC.userData.setOpen(1 - T.seg(t, 2.3, 2.7)); blkC.userData.setOpen(1 - T.seg(t, 2.3, 2.7));
          var on = t > 2.8;
          chScreen.userData.redraw(on ? 1 : 0);
          meter.screen.userData.redraw(on ? { v: '13.6' } : { v: '11.8', c: '#8a1c1c' });
        },
        labels: [
          { text: V('nabíječka / udržovák připojen', 'charger / maintainer connected'), at: ch, show: [2.8, 7], level: 'ok' },
          { text: '+', at: posT, level: 'danger' }, { text: '−', at: negT }
        ],
        captions: [
          { text: V('Nízké napětí = falešné chybové kódy', 'Low voltage = false fault codes'), show: [0, 2.8], level: 'danger' },
          { text: V('Delší diagnostika: připojit udržovací nabíječku', 'Longer sessions: connect a battery maintainer'), show: [2.8, 7] }
        ]
      };
    }
  });

  /* ---- tool types */
  R('diag.tools', {
    duration: 6, camera: { pos: [0, 0.34, 0.72], target: [0, 0.1, 0], fov: 40 }, shadow: 0.9, thumbT: 2,
    build: function (ctx, K) {
      var root = new THREE.Group();
      root.add(D.bench(K, 1.3, 0.6, 0));
      // dongle + phone
      var dongle = D.obdPlug(K); dongle.rotation.x = -PI / 2; dongle.position.set(-0.44, 0.012, 0.1); root.add(dongle);
      var ph = D.phone(K, function (x, W, H) { D.ui(x, W, H, { title: 'OBD', rows: [{ t: 'RPM', r: '780' }, { t: 'ECT', r: '88°C' }, { t: 'P0301', c: '#ffb000' }] }); });
      var phone = ph.group;
      var stand = K.mesh(K.G.rbox(0.05, 0.004, 0.07, 0.002), 'plasticBlack'); stand.position.set(0, -0.06, -0.03); stand.rotation.x = 1.0; phone.add(stand);
      phone.position.set(-0.32, 0.076, 0); phone.rotation.x = -0.35; root.add(phone);
      // handheld
      var sc = D.scanner(K, function (x, W, H) { D.ui(x, W, H, { title: 'SCAN', rows: [{ t: 'Engine', r: '2' }, { t: 'ABS', r: '0' }, { t: 'Airbag', r: '0' }] }); }, { cable: [[0, -0.106, 0], [0, -0.135, 0.03], [0.04, -0.118, 0.09]] });
      sc.group.position.set(0, 0.125, 0); sc.group.rotation.x = -0.3; root.add(sc.group);
      var prop = K.mesh(K.G.rbox(0.06, 0.004, 0.09, 0.002), 'plasticTex'); prop.position.set(0, -0.04, -0.045); prop.rotation.x = 1.05; sc.group.add(prop);
      // laptop with the brand tool + VCI interface box
      var tool = D.toolName(ctx.vehicle);
      var lp = D.laptop(K, function (x, W, H) { D.ui(x, W, H, { title: tool, titleBg: '#2b5d8a', rows: [{ t: 'ECU / ABS / SRS / BCM…' }, { t: 'Service functions', c: '#ffb000' }] }); }, { w: 0.3, d: 0.21, open: 0.25, px: 512 });
      var lap = lp.group;
      var vci = K.mesh(K.G.rbox(0.07, 0.022, 0.1, 0.006), K.M.clone('toolBlue', { color: 0x23466f })); vci.position.set(-0.2, 0.011, 0.06); lap.add(vci);
      lap.add(K.mesh(K.G.tube([[-0.156, 0.007, -0.02], [-0.19, 0.006, -0.02], [-0.2, 0.012, 0.012]], 0.0025), 'rubber'));
      lap.position.set(0.38, 0, 0); lap.rotation.y = -0.3; root.add(lap);
      return {
        root: root,
        labels: [
          { text: V('OBD adaptér + aplikace (jen motor)', 'OBD dongle + app (engine only)'), at: [-0.38, 0.2, 0] },
          { text: V('Ruční tester (motor + ABS + airbag…)', 'Handheld (engine + ABS + airbag…)'), at: [0, 0.25, 0] },
          { text: { cs: 'Značková: ' + tool, en: 'Brand tool: ' + tool }, at: [0.38, 0.27, -0.08], level: 'accent' }
        ],
        captions: [
          { text: V('Vyberte nástroj podle toho, co potřebujete vidět', 'Choose a tool by what you need to see') },
          { text: V('Servisní funkce (EPB, ABC, adaptace) = značkový nástroj', 'Service functions (EPB, ABC, adaptations) = brand tool'), show: [2, 6], level: 'info' }
        ]
      };
    }
  });

  /* ---- plugging into the port */
  R('diag.port', {
    duration: 7, camera: { pos: [0.22, 0.3, 0.42], target: [-0.04, 0.41, 0], fov: 44 }, shadow: 1.2, thumbT: 4,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var manual = /octavia|yaris|jumper/.test(ctx.vehicle);
      var carpet = K.M.clone('fabric', { color: 0x565a61 }), dashM = K.M.clone('plasticTex', { color: 0x3a3e44 }), trimM = K.M.clone('plasticTex', { color: 0x2a2d32 });
      // footwell: carpet, toe board, ribbed rubber mat, dead pedal
      var floor = K.mesh(K.G.rbox(1.4, 0.03, 1, 0.01), carpet); floor.position.set(0, -0.005, 0.1); root.add(floor);
      var toe = K.mesh(K.G.rbox(1.4, 0.5, 0.03, 0.01), carpet); toe.position.set(0, 0.2, -0.36); toe.rotation.x = -0.35; root.add(toe);
      var mat = K.mesh(K.G.rbox(0.52, 0.008, 0.5, 0.004), 'rubber'); mat.position.set(0.2, 0.014, 0.12); root.add(mat);
      var ribG = K.G.rbox(0.46, 0.004, 0.012, 0.002);
      for (var mr = 0; mr < 12; mr++) { var rb = K.mesh(ribG, 'rubber'); rb.position.set(0.2, 0.02, -0.08 + mr * 0.036); root.add(rb); }
      var dead = K.mesh(K.G.rbox(0.09, 0.2, 0.02, 0.006), 'plasticTex'); dead.position.set(-0.3, 0.12, -0.2); dead.rotation.x = -0.6; root.add(dead);
      // dashboard cross-section swept across the cabin, lower trim panel with access lid, hood release
      var dash = K.mesh(K.G.extrude(K.G.shape([[-0.4, 0.52], [-0.4, 0.76], [-0.06, 0.785], [0.0, 0.73], [0.008, 0.6], [-0.015, 0.52], [-0.07, 0.48], [-0.2, 0.49]]), 1.4, 0.014, 6), dashM);
      dash.rotation.y = -PI / 2; root.add(dash);
      var knee = K.mesh(K.G.extrude(K.G.shape([[-0.2, 0.47], [-0.2, 0.5], [-0.06, 0.5], [-0.012, 0.535], [0.0, 0.52], [-0.035, 0.455], [-0.1, 0.44]]), 0.92, 0.006, 4), trimM);
      knee.rotation.y = -PI / 2; knee.position.x = -0.1; root.add(knee);
      var lid = K.mesh(K.G.rbox(0.2, 0.05, 0.004, 0.002), dashM); lid.position.set(-0.36, 0.5, -0.006); lid.rotation.x = 0.55; root.add(lid);
      var lidPull = K.mesh(K.G.rbox(0.04, 0.008, 0.004, 0.002), 'plasticBlack'); lidPull.position.set(-0.36, 0.482, -0.016); lidPull.rotation.x = 0.55; root.add(lidPull);
      [-0.5, 0.3].forEach(function (x) { var sc = K.mesh(K.G.cyl(0.005, 0.003, 10), 'blackOxide'); sc.position.set(x, 0.455, -0.045); sc.rotation.x = 0.5; root.add(sc); });
      var hoodRel = K.mesh(K.G.rbox(0.05, 0.016, 0.05, 0.005), K.M.clone('plasticBlack', { color: 0x2a2d31 })); hoodRel.position.set(-0.5, 0.43, -0.07); hoodRel.rotation.x = 0.3; root.add(hoodRel);
      var vent = K.mesh(K.G.rbox(0.1, 0.02, 0.05, 0.006), 'plasticBlack'); vent.position.set(0.15, 0.46, -0.16); root.add(vent);
      // steering column shroud with stalks, wheel with spokes and airbag pad
      var colG = new THREE.Group(); colG.position.set(0.38, 0.62, 0.05); colG.rotation.x = 1.0; root.add(colG);
      colG.add(K.mesh(K.G.rbox(0.11, 0.42, 0.1, 0.03), 'plasticTex'));
      var seam = K.mesh(K.G.box(0.113, 0.4, 0.002, 0), 'blackOxide'); colG.add(seam);
      [-1, 1].forEach(function (sd) {
        var stalk = K.mesh(K.G.cylX(0.008, 0.12, 12), 'plasticBlack'); stalk.position.set(sd * 0.1, 0.15, 0.01); stalk.rotation.z = sd * 0.25; colG.add(stalk);
        var knob = K.mesh(K.G.cylX(0.011, 0.03, 14), 'plasticTex'); knob.position.set(sd * 0.155, 0.164, 0.01); knob.rotation.z = sd * 0.25; colG.add(knob);
      });
      var shaft = K.mesh(K.G.cyl(0.014, 0.2, 14), 'steelDark'); shaft.position.y = -0.3; colG.add(shaft);
      var wheel = new THREE.Group(); wheel.position.set(0.38, 0.78, 0.25); wheel.rotation.x = -0.55; root.add(wheel);
      wheel.add(K.mesh(K.G.torus(0.18, 0.016, PI * 2, 56), 'leather'));
      var hub = K.mesh(K.G.rbox(0.13, 0.1, 0.05, 0.03), 'plasticTex'); hub.position.z = -0.03; wheel.add(hub);
      var badge = K.mesh(K.G.cylZ(0.016, 0.003, 20), 'chrome'); badge.position.z = -0.004; wheel.add(badge);
      [[0.115, 0.012, 0], [-0.115, 0.012, PI], [0, -0.11, -PI / 2]].forEach(function (sp) {
        var spoke = K.mesh(K.G.rbox(0.1, 0.034, 0.02, 0.008), 'plasticTex'); spoke.position.set(sp[0], sp[1], -0.03); spoke.rotation.z = sp[2]; wheel.add(spoke);
        var trim = K.mesh(K.G.rbox(0.07, 0.006, 0.004, 0.002), 'alu'); trim.position.set(sp[0], sp[1], -0.019); trim.rotation.z = sp[2]; wheel.add(trim);
      });
      // pedal box: pivot bracket, pressed-steel arms, rubber pads with ribs
      var pbox = K.mesh(K.G.rbox(manual ? 0.36 : 0.22, 0.05, 0.08, 0.008), 'steelDark'); pbox.position.set(manual ? 0.1 : 0.17, 0.5, -0.24); root.add(pbox);
      var padRib = K.G.rbox(0.07, 0.006, 0.004, 0.0015);
      (manual ? [[0.02, 0], [0.16, 0], [0.31, 1]] : [[0.13, 2], [0.31, 1]]).forEach(function (pd) {
        var x = pd[0], acc = pd[1] === 1, wide = pd[1] === 2;
        var arm = K.mesh(K.G.tube([[x, 0.5, -0.24], [x, 0.38, -0.2], [x, 0.26, -0.11], [x, acc ? 0.2 : 0.21, -0.075]], 0.009, false, 16, 6), 'steelDark'); arm.scale.x = 0.6; arm.position.x = x * 0.4; root.add(arm);
        var pad = new THREE.Group(); pad.position.set(x, acc ? 0.15 : 0.19, acc ? -0.05 : -0.068); pad.rotation.x = acc ? 0.5 : 0.3; root.add(pad);
        var pw = acc ? 0.05 : wide ? 0.12 : 0.075, ph = acc ? 0.14 : 0.065;
        pad.add(K.mesh(K.G.rbox(pw, ph, 0.006, 0.003), 'steel'));
        pad.add(K.at(K.mesh(K.G.rbox(pw + 0.006, ph + 0.006, 0.008, 0.004), 'rubber'), 0, 0, 0.005));
        for (var q = 0; q < (acc ? 7 : 4); q++) { var pr = K.mesh(padRib, 'rubber'); pr.scale.x = (pw - 0.012) / 0.07; pr.position.set(0, -ph / 2 + 0.012 + q * (acc ? 0.019 : 0.014), 0.0095); pad.add(pr); }
      });
      // OBD socket in its bracket under the dash edge, loom to the body harness
      var bracket = K.mesh(K.G.rbox(0.085, 0.012, 0.05, 0.004), 'plasticTex'); bracket.position.set(-0.05, 0.447, -0.045); bracket.rotation.x = 0.1; root.add(bracket);
      root.add(K.mesh(K.G.tube([[-0.05, 0.435, -0.03], [-0.06, 0.45, -0.1], [-0.12, 0.46, -0.18], [-0.3, 0.47, -0.22]], 0.006), 'fabric'));
      var port = D.obdPort(K); port.position.set(-0.05, 0.425, -0.01); port.rotation.x = 0.5; root.add(port);
      var plug = D.obdPlug(K); root.add(plug);
      var cable = K.mesh(K.G.tube([[0, 0, 0.05], [0, -0.05, 0.25], [0.2, -0.38, 0.45]], 0.004), 'rubber'); plug.add(cable);
      var p0 = new THREE.Vector3(-0.05, 0.425, -0.01);
      var dir = new THREE.Vector3(0, -Math.sin(0.5), Math.cos(0.5));
      return {
        root: root,
        update: function (t) {
          var k = T.seg(t, 1, 3.2);
          plug.position.copy(p0).add(dir.clone().multiplyScalar(0.012 + (1 - k) * 0.15));
          plug.rotation.x = 0.5;
        },
        labels: [
          { text: { cs: 'Zásuvka OBD: ' + (PORT[ctx.vehicle] || PORT.generic).cs, en: 'OBD port: ' + (PORT[ctx.vehicle] || PORT.generic).en }, at: [-0.05, 0.395, 0.03], level: 'accent' },
          { text: V('Kabel pryč od pedálů!', 'Cable away from the pedals!'), at: [0.23, 0.22, -0.05], level: 'danger', show: [3.2, 7] }
        ],
        captions: [
          { text: V('Zapalování ZAP, motor VYP', 'Ignition ON, engine OFF') },
          { text: V('Konektor jde jen jedním směrem – nepoužívat sílu', 'The plug fits only one way – no force'), show: [1, 7], level: 'info' }
        ]
      };
    }
  });

  /* ---- scanner screens */
  function scannerScene(id, dur, stateFn, extra) {
    R(id, {
      duration: dur, camera: { pos: [0.05, 0.22, 0.27], target: [0, 0.15, 0], fov: 34 }, shadow: 0.6, thumbT: dur * 0.7,
      build: function (ctx, K) {
        var root = new THREE.Group();
        root.add(D.bench(K, 0.9, 0.6, 0));
        var sc = D.scanner(K, function (x, W, H, st) { D.ui(x, W, H, st); }, { cable: [[0, -0.1, 0], [0, -0.115, 0.03], [0.12, -0.115, 0.1]] });
        sc.group.position.set(0, 0.12, 0); sc.group.rotation.x = -0.32; root.add(sc.group);
        var e = extra ? extra(ctx, K, root, sc) : {};
        return {
          root: root,
          update: function (t) { sc.screen.userData.redraw(stateFn(t, ctx)); if (e.update) e.update(t); },
          labels: e.labels || [], captions: e.captions || []
        };
      }
    });
  }

  scannerScene('diag.read', 8, function (t, ctx) {
    var tr = function (v) { return S.t(v); };
    if (t < 2.5) return { title: tr(V('Čtení závad…', 'Reading faults…')), progress: Math.min(1, Math.floor(t * 4) / 9), rows: [{ t: tr(V('Motor', 'Engine')) }, { t: 'ABS', c: '#6b7c8c' }] };
    var rows = [{ t: 'P0301', r: tr(V('Vynechávání v1', 'Misfire cyl 1')), bg: '#3a3010', c: '#ffcf4a', rc: '#ffcf4a' }];
    if (t > 3.2) rows.push({ t: 'P0171', r: tr(V('Směs chudá', 'System lean')), bg: '#3a3010', c: '#ffcf4a', rc: '#ffcf4a' });
    if (t > 3.9) rows.push({ t: 'U0121', r: tr(V('Kom. s ABS', 'Lost comm. ABS')), bg: '#3a1517', c: '#ff7a7f', rc: '#ff7a7f' });
    return { title: tr(V('Závady (3)', 'Faults (3)')), rows: rows, foot: tr(V('Všechny moduly ✔', 'All modules ✔')) };
  }, function () {
    return {
      captions: [
        { text: V('Kódy si vyfoťte / zapište – i ostatní moduly', 'Photo / write down the codes – all modules too') },
        { text: V('Kód ≠ vadný díl. Nejdřív zjistit příčinu.', 'Code ≠ faulty part. Find the cause first.'), show: [4.5, 8], level: 'info' }
      ]
    };
  });

  scannerScene('diag.freeze', 7, function (t) {
    var tr = function (v) { return S.t(v); };
    return { title: 'Freeze frame: P0301', rows: [
      { t: tr(V('Otáčky', 'RPM')), r: '2 340 /min' }, { t: tr(V('Rychlost', 'Speed')), r: '62 km/h' }, { t: tr(V('Teplota', 'Coolant')), r: '86 °C' },
      { t: tr(V('Zatížení', 'Load')), r: '71 %' }, { t: tr(V('Krátk. korekce', 'Short trim')), r: '+4 %' }
    ].slice(0, 1 + Math.min(4, Math.floor(t / 0.6))) };
  }, function () {
    return { captions: [
      { text: V('Freeze frame = snímek hodnot v okamžiku vzniku závady', 'Freeze frame = snapshot of values when the fault set') },
      { text: V('Za jakých podmínek chyba vznikla?', 'Under which conditions did the fault occur?'), show: [3.5, 7], level: 'info' }
    ] };
  });

  scannerScene('diag.clear', 8, function (t) {
    var tr = function (v) { return S.t(v); };
    var blink = Math.floor(t * 2) % 2;
    return { title: tr(V('Vymazat závady?', 'Clear codes?')), titleBg: '#5a1a1d', rows: [
      { t: '1. ' + tr(V('Najít příčinu', 'Find the cause')), c: t > 1.5 ? '#45f08b' : '#d7e3ee' },
      { t: '2. ' + tr(V('Opravit', 'Repair')), c: t > 3 ? '#45f08b' : '#d7e3ee' },
      { t: '3. ' + tr(V('Pak vymazat + ověřit', 'Then clear + verify')), c: t > 4.5 ? '#45f08b' : '#d7e3ee' },
      { t: 'SRS / ABS: ' + tr(V('NEMAZAT bez opravy', 'DO NOT clear unrepaired')), c: blink ? '#ff5a5f' : '#ff9a9e', bold: 1 }
    ] };
  }, function () {
    return { captions: [
      { text: V('Vymazání kódu závadu neopraví', 'Clearing a code does not fix the fault') },
      { text: V('Airbag / ABS nikdy jen nemazat!', 'Never just clear airbag / ABS!'), show: [2, 8], level: 'danger' }
    ] };
  });

  /* ---- code anatomy: 5 tiles */
  R('diag.codeAnatomy', {
    duration: 11, camera: { pos: [0, 0.12, 0.62], target: [0, 0.03, 0], fov: 36 }, ground: false, shadow: 0.6, thumbT: 3,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var chars = ['P', '0', '3', '0', '1'], tiles = [];
      chars.forEach(function (c, i) {
        var g = new THREE.Group();
        g.add(K.mesh(K.G.rbox(0.07, 0.09, 0.025, 0.008), 'plasticGrey'));
        var face = K.FX.canvasPanel(0.06, 0.08, function (x, W, H, on) {
          x.fillStyle = on ? '#f5a524' : '#e7e8ea'; x.fillRect(0, 0, W, H);
          x.fillStyle = '#111'; x.font = 'bold ' + H * 0.75 + 'px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(c, W / 2, H * 0.55);
        }, { px: 160, state: 0 });
        face.position.z = 0.0131; g.add(face);
        g.position.x = (i - 2) * 0.085;
        root.add(g); tiles.push({ g: g, face: face });
      });
      var groups = [[0], [1], [2], [3], [3, 4]];
      return {
        root: root,
        update: function (t) {
          var step = Math.min(4, Math.floor(t / 2));
          tiles.forEach(function (tl, i) {
            var on = groups[step].indexOf(i) >= 0;
            tl.face.userData.redraw(on ? 1 : 0);
            tl.g.position.y = on ? 0.012 + Math.sin(t * 4) * 0.003 : 0;
            tl.g.rotation.y = on ? Math.sin(t * 2) * 0.12 : 0;
          });
        },
        captions: [
          { text: V('P = pohon · C = podvozek · B = karoserie · U = komunikace', 'P = powertrain · C = chassis · B = body · U = network'), show: [0, 2] },
          { text: V('0 = obecný kód (všechny značky) · 1 = výrobcový', '0 = generic (all brands) · 1 = manufacturer-specific'), show: [2, 4] },
          { text: V('3 = skupina: zapalování / vynechávání', '3 = group: ignition / misfire'), show: [4, 6] },
          { text: V('0 = vynechávání (spolu s další číslicí)', '0 = misfire (with the next digit)'), show: [6, 8] },
          { text: V('01 = válec 1 (P0300 = náhodné, více válců)', '01 = cylinder 1 (P0300 = random, multiple)'), show: [8, 11] },
          { text: V('Kód = kde systém vidí problém, ne který díl koupit', 'Code = where the system sees a problem, not which part to buy'), level: 'info' }
        ]
      };
    }
  });

  /* ---- live data graph */
  R('diag.live', {
    duration: 10, camera: { pos: [0.1, 0.32, 0.62], target: [0, 0.15, -0.05], fov: 36 }, shadow: 0.9, thumbT: 7,
    build: function (ctx, K) {
      var root = new THREE.Group();
      root.add(D.bench(K, 1.0, 0.7, 0));
      var tr = function (v) { return S.t(v); };
      var lp = D.laptop(K, function (x, W, H, k) {
        x.fillStyle = '#0b1620'; x.fillRect(0, 0, W, H);
        x.strokeStyle = '#1e2c3a'; x.lineWidth = 1;
        for (var i = 1; i < 5; i++) { x.beginPath(); x.moveTo(0, H * i / 5); x.lineTo(W, H * i / 5); x.stroke(); }
        var n = 120, p0 = k;
        function plot(col, f) { x.strokeStyle = col; x.lineWidth = W * 0.006; x.beginPath(); for (var j = 0; j < n; j++) { var tt = (p0 + j) / 10; var y = f(tt, j); if (j) x.lineTo(W * j / n, y); else x.moveTo(0, y); } x.stroke(); }
        plot('#ff5a5f', function (tt) { return H * (0.85 - 0.6 * (1 - Math.exp(-tt / 6))); });
        plot('#45f08b', function (tt) { return H * (0.5 + 0.04 * Math.sin(tt * 3.1) + 0.02 * Math.sin(tt * 7.3)); });
        plot('#ffb000', function (tt) { return H * (Math.sin(tt * 6) > 0 ? 0.62 : 0.78); });
        x.font = 'bold ' + H * 0.06 + 'px ' + FONT;
        x.fillStyle = '#ff5a5f'; x.fillText(tr(V('teplota chladiva → ~90 °C', 'coolant temp → ~90 °C')), W * 0.02, H * 0.08);
        x.fillStyle = '#45f08b'; x.fillText(tr(V('korekce paliva ~0 %', 'fuel trim ~0 %')), W * 0.02, H * 0.16);
        x.fillStyle = '#ffb000'; x.fillText(tr(V('lambda sonda kmitá', 'O2 sensor switching')), W * 0.02, H * 0.24);
      }, { w: 0.34, d: 0.23, open: 0.2, px: 640, state: 0 });
      var scr = lp.screen; root.add(lp.group);
      return {
        root: root,
        update: function (t) { scr.userData.redraw(Math.floor(t * 8)); },
        captions: [{ text: V('Živá data: co motor vidí právě teď', 'Live data: what the engine sees right now') },
          { text: V('Porovnejte s hodnotami ze specifikace', 'Compare with the specified values'), show: [4, 10], level: 'info' }]
      };
    }
  });

  /* ---- circuit: sensor – connector – wiring – ECU */
  R('diag.circuit', {
    duration: 8, camera: { pos: [0.1, 0.55, 0.9], target: [0.05, 0.1, 0], fov: 38 }, shadow: 1, thumbT: 5,
    build: function (ctx, K) {
      var root = new THREE.Group();
      root.add(D.bench(K, 1.4, 0.7, 0));
      // thermostat housing (cast alu, flanged, two bolts) with hose + clamp, and the coolant temperature sensor screwed in
      var lg = new THREE.Group(); lg.position.x = 0.09; root.add(lg);
      var hous = new THREE.Group(); hous.position.set(-0.45, 0.01, 0); lg.add(hous);
      hous.add(K.mesh(K.G.extrude(K.G.shape([[-0.075, -0.045], [0.075, -0.045], [0.09, -0.02], [0.09, 0.02], [0.075, 0.045], [-0.075, 0.045], [-0.09, 0.02], [-0.09, -0.02]]), 0.012, 0.002, 3), 'aluCast').rotateX(PI / 2).translateZ(-0.006));
      hous.add(K.at(K.mesh(K.G.lathe([[0, 0], [0.052, 0], [0.052, 0.03], [0.046, 0.052], [0.03, 0.068], [0.012, 0.074], [0, 0.074]], 28), 'aluCast'), 0, 0.012, 0));
      [-0.074, 0.074].forEach(function (x) { hous.add(K.at(K.mesh(K.G.cyl(0.011, 0.004, 14), 'zinc'), x, 0.014, 0)); hous.add(K.at(K.mesh(K.G.hex(0.0075, 0.007), 'zinc'), x, 0.02, 0)); });
      var neck = K.mesh(K.G.revolve([[0.012, 0], [0.02, 0], [0.02, 0.05], [0.0225, 0.054], [0.0225, 0.06], [0.02, 0.064], [0.012, 0.064]], 20), 'aluCast'); neck.rotation.z = PI / 2; neck.position.set(-0.035, 0.045, 0); hous.add(neck);
      var boss = K.mesh(K.G.cyl(0.014, 0.016, 16), 'aluCast'); boss.position.set(0, 0.09, 0); hous.add(boss);
      var hose = K.mesh(K.G.tube([[-0.51, 0.055, 0], [-0.6, 0.055, 0.005], [-0.66, 0.05, 0.05], [-0.68, 0.04, 0.16]], 0.024, false, 30, 14), 'rubber'); lg.add(hose);
      var clampB = K.mesh(K.G.revolve([[0.0245, 0], [0.0262, 0], [0.0262, 0.011], [0.0245, 0.011]], 22), 'steel'); clampB.rotation.z = PI / 2; clampB.position.set(-0.515, 0.055, 0); lg.add(clampB);
      var clampS = K.mesh(K.G.rbox(0.012, 0.01, 0.016, 0.002), 'zinc'); clampS.position.set(-0.52, 0.084, 0); lg.add(clampS);
      var sensor = new THREE.Group();
      sensor.add(K.at(K.mesh(K.G.revolve([[0, 0], [0.004, 0], [0.005, 0.004], [0.005, 0.014], [0.0065, 0.014], [0.0065, 0.022], [0, 0.022]], 14), 'brass'), 0, -0.03, 0));
      sensor.add(K.at(K.mesh(K.G.hex(0.011, 0.008), 'brass'), 0, -0.004, 0));
      sensor.add(K.at(K.mesh(K.G.revolve([[0, 0], [0.009, 0], [0.009, 0.004], [0.0075, 0.006], [0.0075, 0.02], [0, 0.02]], 16), K.M.clone('plasticGrey', { color: 0x3b6ea8 })), 0, 0.004, 0));
      sensor.position.set(-0.45, 0.118, 0); lg.add(sensor);
      // 2-pin plug with locking tab and seal, two wires into a taped loom
      var conn = new THREE.Group();
      conn.add(K.mesh(K.G.rbox(0.024, 0.03, 0.02, 0.004), 'plasticBlack'));
      conn.add(K.at(K.mesh(K.G.rbox(0.012, 0.016, 0.004, 0.0015), K.M.clone('plasticGrey', { color: 0x55595f })), 0, 0.0, 0.012));
      conn.add(K.at(K.mesh(K.G.rbox(0.026, 0.004, 0.022, 0.0015), K.M.clone('rubber', { color: 0x2f7d46 })), 0, -0.014, 0));
      [-0.005, 0.005].forEach(function (x, i) { conn.add(K.mesh(K.G.tube([[x, 0.014, 0], [x, 0.03, 0.002], [x * 0.4 + 0.012, 0.045, 0.012]], 0.0017, false, 10, 6), K.M.clone('plasticGrey', { color: i ? 0x6a4a2a : 0x2e7fd6 }))); });
      conn.position.set(-0.45, 0.158, 0); lg.add(conn);
      var wirePts = [[-0.348, 0.203, 0.012], [-0.31, 0.22, 0.05], [-0.08, 0.03, 0.14], [0.1, 0.022, 0.06], [0.18, 0.023, 0]];
      var harness = K.mesh(K.G.tube(wirePts, 0.0065, false, 60, 10), 'fabric'); root.add(harness);
      [0.18, 0.42, 0.66, 0.9].forEach(function (u) { var c0 = new THREE.CatmullRomCurve3(wirePts.map(K.v3)); var tp = K.mesh(K.G.cyl(0.0075, 0.014, 10), K.M.clone('plasticBlack', { roughness: 0.35 })); tp.position.copy(c0.getPoint(u)); tp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), c0.getTangent(u)); root.add(tp); });
      var ecu = D.ecu(K); ecu.position.set(0.42, 0.005, 0); root.add(ecu);
      var curve = new THREE.CatmullRomCurve3(wirePts.map(K.v3));
      var pulse = K.mesh(K.G.sphere(0.012, 16), K.M.clone('hiDanger')); pulse.userData.noShadow = true; root.add(pulse);
      var parts = [sensor, conn, harness, ecu];
      ecu.remove(ecu.userData.label);   // canvas label has no emissive channel
      var glows = parts.map(function (p) { return K.FX.glow(p, 0xe5484d); });
      ecu.add(ecu.userData.label);
      return {
        root: root,
        update: function (t) {
          pulse.position.copy(curve.getPoint((t * 0.25) % 1));
          var idx = Math.floor(t / 2) % 4;
          glows.forEach(function (g, i) { g(i === idx ? 0.6 + 0.4 * Math.sin(t * 6) : 0); });
        },
        labels: [
          { text: V('Snímač', 'Sensor'), at: sensor }, { text: V('Konektor', 'Connector'), at: conn },
          { text: V('Kabeláž', 'Wiring'), at: [-0.08, 0.07, 0.14] }, { text: V('Řídicí jednotka', 'Control unit'), at: ecu }
        ],
        captions: [
          { text: V('P0117: teplota chladiva – signál nízký', 'P0117: coolant temp – signal low') },
          { text: V('Závada může být KDEKOLI v obvodu', 'The fault can be ANYWHERE in the circuit'), level: 'danger', show: [2, 8] },
          { text: V('Měřit a ověřit, teprve pak kupovat díly', 'Measure and verify first, then buy parts'), level: 'info', show: [4, 8] }
        ]
      };
    }
  });

  /* ---- readiness monitors after a test drive */
  R('diag.monitors', {
    duration: 10, camera: { pos: [2.8, 1.7, 5.0], target: [0.1, 0.75, 0], fov: 38 }, shadow: 3.2, thumbT: 8,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var road = K.mesh(K.G.box(30, 0.004, 4), K.M.clone('plasticTex', { color: 0x30333a, roughness: 0.9 })); road.position.y = 0.002; root.add(road);
      var stripes = new THREE.Group();
      for (var i = 0; i < 16; i++) { var st = K.mesh(K.G.box(1.2, 0.002, 0.1), 'plasticWhite'); st.position.set(-15 + i * 2.5, 0.005, -1.4); stripes.add(st); }
      root.add(stripes);
      var c = K.car(ctx.vehicle); root.add(c.group);
      var tr = function (v) { return S.t(v); };
      var mons = [V('Katalyzátor', 'Catalyst'), V('Lambda sondy', 'O2 sensors'), V('Vynechávání', 'Misfire'), V('Palivová soustava', 'Fuel system')];
      var tab = new THREE.Group();
      var panel = K.FX.canvasPanel(0.9, 0.62, function (x, W, H, n) {
        D.ui(x, W, H, { title: tr(V('Připravenost (readiness)', 'Readiness monitors')), rows: mons.map(function (m, i) {
          return { t: tr(m), r: i < n ? '✔' : '…', rc: i < n ? '#45f08b' : '#ffb000', size: 6.4, h: 12 };
        }), foot: n >= 4 ? tr(V('Vše ✔ a žádný nový kód = hotovo', 'All ✔ and no new code = done')) : tr(V('zkušební jízda…', 'test drive…')), footC: n >= 4 ? '#45f08b' : '#9aa5b8' });
      }, { px: 600, state: 0 });
      tab.add(panel);
      tab.position.set(0.9, 1.75, 1.3); tab.rotation.y = 0.5; tab.scale.setScalar(1.35); root.add(tab);
      var isVan = ctx.vehicle === 'citroen-jumper-22hdi';
      if (isVan) tab.position.set(0.9, 2.95, 1.5);
      return {
        root: root,
        cameraPath: isVan ? function () { return { pos: [4.4, 2.7, 7.6], target: [0.1, 1.35, 0] }; } : null,
        update: function (t) {
          var drive = t < 8.5;
          stripes.position.x = -((t * 6) % 2.5);
          c.wheels.forEach(function (w) { w.wheel.rotation.z = -t * 18 * w.side * (drive ? 1 : 0); });
          panel.userData.redraw(Math.min(4, Math.floor(t / 1.8)));
          c.group.position.y = drive ? Math.sin(t * 13) * 0.002 : 0;
        },
        captions: [
          { text: V('Po opravě: zkušební jízda podle jízdního cyklu', 'After the repair: test drive per the drive cycle') },
          { text: V('Vše ✔ a žádný nový kód = hotovo', 'All ✔ and no new code = done'), show: [7.2, 10], level: 'ok' }
        ]
      };
    }
  });
})(window.STU);
