/* 3D scenes: 12 V battery – test, charge, replace, register.
 * Also defines S.n1 – shared electrical helpers (battery, clamps, multimeter, charger, car "x-ray" locator)
 * used by jumpstart-tow.js, fuses.js, alternator-starter.js and mhev-48v.js (only at build time). */
(function (S) {
  'use strict';
  if (!window.THREE || !S.scene3d) return;
  var THREE = window.THREE, R = S.scene3d.register, PI = Math.PI;
  var V = function (cs, en) { return { cs: cs, en: en }; };
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  var N = S.n1 = {};

  /* --------------------------------------------------------------- helpers */
  /** Battery location per vehicle (car coords). All non-generic positions are VERIFY in the tutorial. */
  N.batLoc = function (vid, d) {
    switch (vid) {
      case 'mb-cl500-c216': return { p: [d.rear + 0.5, d.clr + 0.32, -0.45], where: V('kufr vpravo (ověřit)', 'boot, right (verify)'), trunk: true };
      case 'toyota-gr-yaris': return { p: [d.rear + 0.4, d.clr + 0.32, -0.4], where: V('kufr (ověřit)', 'boot (verify)'), trunk: true };
      case 'citroen-jumper-22hdi': return { p: [d.front - 1.7, 0.42, 0.55], where: V('pod podlahou u řidiče (ověřit)', 'under the floor, driver side (verify)'), floor: true };
      case 'volvo-xc60-b4': return { p: [d.front - 0.55, d.hoodF - 0.3, 0.45], where: V('dle příručky / VIDA (ověřit)', 'per manual / VIDA (verify)') };
      case 'skoda-octavia-rs-tdi': return { p: [d.front - 0.5, d.hoodF - 0.28, 0.45], where: V('motorový prostor vlevo pod krytem', 'engine bay left, under a cover') };
      default: return { p: [d.front - 0.5, d.hoodF - 0.28, 0.45], where: V('motorový prostor (typicky)', 'engine bay (typically)') };
    }
  };

  var LEAD = null;
  function leadMat(K) { if (!LEAD) { LEAD = K.M.clone('steelDark', { color: 0x8d9094, metalness: 0.35, roughness: 0.55 }); LEAD.userData.shared = true; } return LEAD; }

  /** 12 V battery. Base at y=0, length along X, width Z. Posts on the +Z (label) edge: + at +X, − at −X.
   *  Ribbed case with hold-down ledges, stepped lid with vent caps / gas channel, tapered lead posts, strap handle,
   *  state-of-charge eye, front label and top warning label.
   *  opts {L,H,W, type:'AGM'|'EFB'|'STD', cut:true (transparent case with plates)} -> group with userData {pos, neg, topY} */
  N.battery = function (K, o) {
    o = o || {};
    var L = o.L || 0.278, H = o.H || 0.175, W = o.W || 0.175;
    var g = new THREE.Group();
    var caseMat = o.cut ? K.M.clone('plasticBlack', { transparent: true, opacity: 0.28, depthWrite: false }) : K.M.clone('plasticBlack', { color: 0x1d2023, roughness: 0.5 });
    var lidMat = K.M.clone('plasticBlack', { color: 0x26292d, roughness: 0.6 });
    var hb = H - 0.016;
    var box = K.mesh(K.G.rbox(L, hb, W, 0.007), caseMat); box.position.y = hb / 2; g.add(box);
    if (!o.cut) {
      // hold-down ledges along the base + vertical stiffening ribs on the ends and the back
      [-1, 1].forEach(function (sd) {
        var ledge = K.mesh(K.G.rbox(L - 0.01, 0.011, 0.008, 0.003), caseMat); ledge.position.set(0, 0.0105, sd * (W / 2 + 0.002)); g.add(ledge);
        var ledge2 = K.mesh(K.G.rbox(0.008, 0.011, W - 0.01, 0.003), caseMat); ledge2.position.set(sd * (L / 2 + 0.002), 0.0105, 0); g.add(ledge2);
        for (var i = 0; i < 4; i++) { var r = K.mesh(K.G.rbox(0.004, hb * 0.74, 0.01, 0.0015), caseMat); r.position.set(sd * (L / 2 + 0.0012), hb * 0.52, -W / 2 + 0.03 + i * (W - 0.06) / 3); g.add(r); }
      });
      for (var j = 0; j < 7; j++) { var rb = K.mesh(K.G.rbox(0.01, hb * 0.74, 0.004, 0.0015), caseMat); rb.position.set(-L / 2 + 0.03 + j * (L - 0.06) / 6, hb * 0.52, -W / 2 - 0.0012); g.add(rb); }
    }
    var lid = K.mesh(K.G.rbox(L + 0.005, 0.02, W + 0.005, 0.005), lidMat); lid.position.y = H - 0.006; g.add(lid);
    var seam = K.mesh(K.G.rbox(L + 0.007, 0.003, W + 0.007, 0.001), K.M.clone('plasticBlack', { color: 0x0f1113 })); seam.position.y = hb - 0.001; g.add(seam);
    var sealed = /AGM/.test(o.type || 'AGM');
    var chan = K.mesh(K.G.rbox(L * 0.72, 0.007, W * 0.36, 0.003), lidMat); chan.position.set(0, H + 0.0065, -W * 0.16); g.add(chan);
    if (!sealed) {
      for (var c = 0; c < 6; c++) {
        var cap = K.mesh(K.G.revolve([[0, 0], [0.0115, 0], [0.0115, 0.004], [0.0095, 0.0055], [0, 0.0055]], 18), K.M.clone('plasticBlack', { color: 0x30343a }));
        cap.position.set(-L * 0.3 + c * L * 0.12, H + 0.0098, -W * 0.16); g.add(cap);
        var slot = K.mesh(K.G.box(0.014, 0.0012, 0.0022, 0), 'blackOxide'); slot.position.set(cap.position.x, H + 0.0153, -W * 0.16); slot.userData.noShadow = true; g.add(slot);
      }
    } else {
      var strip = K.FX.canvasPanel(L * 0.62, W * 0.26, function (x, Wc, Hc) { x.fillStyle = '#c9ccd1'; x.fillRect(0, 0, Wc, Hc); x.fillStyle = '#1b1d20'; x.font = 'bold ' + Hc * 0.5 + 'px ' + FONT; x.textBaseline = 'middle'; x.fillText('AGM  ·  START-STOP', Wc * 0.05, Hc * 0.52); }, { px: 300 });
      strip.rotation.x = -PI / 2; strip.position.set(0, H + 0.0102, -W * 0.16); g.add(strip);
    }
    // state-of-charge eye + warning pictograms
    var eye = K.mesh(K.G.cyl(0.006, 0.003, 14), K.M.clone('hiOk', { emissiveIntensity: 0.35 })); eye.position.set(L * 0.02, H + 0.0045, W * 0.2); g.add(eye);
    var eyeRing = K.mesh(K.G.torus(0.0065, 0.0012, PI * 2, 16), 'plasticGrey'); eyeRing.rotation.x = PI / 2; eyeRing.position.copy(eye.position).setY(H + 0.006); g.add(eyeRing);
    var warn = K.FX.canvasPanel(L * 0.3, 0.02, function (x, Wc, Hc) {
      x.fillStyle = '#f2c400'; x.fillRect(0, 0, Wc, Hc);
      for (var i = 0; i < 6; i++) { x.strokeStyle = i % 2 ? '#c62828' : '#16314f'; x.lineWidth = Hc * 0.1; x.beginPath(); x.arc(Wc * (0.085 + i * 0.166), Hc / 2, Hc * 0.36, 0, PI * 2); x.stroke(); x.fillStyle = '#111'; x.fillRect(Wc * (0.085 + i * 0.166) - Hc * 0.06, Hc * 0.3, Hc * 0.12, Hc * 0.4); }
    }, { px: 256 });
    warn.rotation.x = -PI / 2; warn.position.set(-L * 0.02, H + 0.0043, W * 0.33); if (!o.cut) g.add(warn);
    if (o.cut) {
      for (var i = 0; i < 6; i++) {
        var cell = new THREE.Group();
        for (var jj = 0; jj < 7; jj++) {
          var pl = K.mesh(K.G.box(0.002, H * 0.72, W * 0.82, 0), jj % 2 ? 'steelDark' : K.M.clone('rust', { color: 0x5a3a22 }));
          pl.position.set(-L / 2 + 0.03 + i * (L - 0.04) / 6 + jj * 0.005, H * 0.42, 0); cell.add(pl);
        }
        var strap = K.mesh(K.G.rbox(0.034, 0.006, 0.014, 0.002), leadMat(K)); strap.position.set(-L / 2 + 0.045 + i * (L - 0.04) / 6, H * 0.8, (i % 2 ? 1 : -1) * W * 0.3); cell.add(strap);
        g.add(cell);
        if (i) { var wall = K.mesh(K.G.box(0.002, H * 0.8, W * 0.92, 0), K.M.clone('plasticBlack', { transparent: true, opacity: 0.35, depthWrite: false })); wall.position.set(-L / 2 + 0.024 + i * (L - 0.04) / 6, H * 0.42, 0); g.add(wall); }
      }
      var acid = K.mesh(K.G.box(L * 0.95, H * 0.75, W * 0.9, 0), K.M.clone('water', { color: 0xbfd9ef, opacity: 0.25 })); acid.position.y = H * 0.4; g.add(acid);
    }
    // label panel
    var label = K.FX.canvasPanel(L * 0.8, H * 0.52, function (x, Wc, Hc) {
      x.fillStyle = '#16314f'; x.fillRect(0, 0, Wc, Hc);
      x.fillStyle = '#f5a524'; x.fillRect(0, Hc * 0.72, Wc, Hc * 0.28);
      x.fillStyle = '#fff'; x.font = 'bold ' + (Hc * 0.26) + 'px ' + FONT; x.fillText('12V ' + (o.ah || 70) + 'Ah', Wc * 0.06, Hc * 0.36);
      x.font = 'bold ' + (Hc * 0.2) + 'px ' + FONT; x.fillText(o.type || 'AGM', Wc * 0.06, Hc * 0.62);
      x.fillStyle = '#111'; x.font = 'bold ' + (Hc * 0.16) + 'px ' + FONT; x.fillText((o.cca || 760) + ' A (EN)', Wc * 0.06, Hc * 0.9);
      x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = Hc * 0.012; x.strokeRect(Wc * 0.015, Hc * 0.03, Wc * 0.97, Hc * 0.94);
    }, { px: 360 });
    label.position.set(0, hb * 0.5, W / 2 + 0.0008); if (!o.cut) g.add(label);
    // strap handle with pivots
    var handle = K.mesh(K.G.tube([[-0.07, H + 0.004, -0.045], [-0.066, H + 0.03, -0.05], [-0.03, H + 0.05, -0.052], [0.03, H + 0.05, -0.052], [0.066, H + 0.03, -0.05], [0.07, H + 0.004, -0.045]], 0.0042, false, 40, 8), 'plasticTex'); g.add(handle);
    [-0.07, 0.07].forEach(function (hx) { var pv = K.mesh(K.G.rbox(0.014, 0.008, 0.012, 0.003), lidMat); pv.position.set(hx, H + 0.005, -0.045); g.add(pv); });
    var vent = K.mesh(K.G.cylX(0.004, 0.02, 10), 'plasticGrey'); vent.position.set(-L / 2 - 0.008, H - 0.012, -W / 2 + 0.03); g.add(vent);
    function post(x, plus) {
      var r0 = plus ? 0.0098 : 0.009;
      var bush = K.mesh(K.G.revolve([[0, 0], [0.016, 0], [0.016, 0.003], [0.013, 0.005], [0, 0.005]], 20), leadMat(K)); bush.position.set(x, H + 0.004, W / 2 - 0.035); g.add(bush);
      var pp = K.mesh(K.G.revolve([[0, 0], [r0, 0], [r0 * 0.9, 0.017], [r0 * 0.9 - 0.001, 0.018], [0, 0.018]], 22), leadMat(K));
      pp.position.set(x, H + 0.009, W / 2 - 0.035); g.add(pp);
      var mark = K.FX.canvasPanel(0.02, 0.02, function (c2, w, h) { c2.fillStyle = plus ? '#c62828' : '#222'; c2.beginPath(); c2.arc(w / 2, h / 2, w / 2, 0, PI * 2); c2.fill(); c2.fillStyle = '#fff'; c2.font = 'bold ' + (h * 0.8) + 'px ' + FONT; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText(plus ? '+' : '−', w / 2, h * 0.53); }, { px: 64, transparent: true });
      mark.rotation.x = -PI / 2; mark.position.set(x + (plus ? -0.032 : 0.032), H + 0.0044, W / 2 - 0.035); g.add(mark);
      return new THREE.Vector3(x, H + 0.036, W / 2 - 0.035);
    }
    g.userData = { pos: post(L / 2 - 0.035, true), neg: post(-L / 2 + 0.035, false), topY: H + 0.014, L: L, W: W, H: H };
    return g;
  };

  /** Terminal clamp + cable: split lead ring with pinch bolt, crimped lug, insulated cable; hinged red cover on +.
   *  Clamp sits on a post at origin; cable leaves towards dir (+X default). */
  N.clamp = function (K, plus, dir) {
    var g = new THREE.Group(), dx = dir || 1;
    var ringM = K.M.clone('zinc', { color: 0xb9b59c, roughness: 0.5 });
    var ring = K.mesh(K.G.sector(0.0098, 0.0165, 0.22, PI * 2 - 0.22, 0.014, 0.0015), ringM);
    ring.rotation.x = -PI / 2; ring.rotation.z = dx > 0 ? PI : 0; ring.position.y = 0.002; g.add(ring);
    // pinch ears + bolt (on the side opposite to the cable)
    [-1, 1].forEach(function (sd) { var ear = K.mesh(K.G.rbox(0.012, 0.014, 0.004, 0.001), ringM); ear.position.set(-dx * 0.021, 0.002, sd * 0.0045); g.add(ear); });
    var bolt = K.mesh(K.G.hex(0.0052, 0.004), 'steel'); bolt.rotation.x = PI / 2; bolt.position.set(-dx * 0.022, 0.002, 0.0085); g.add(bolt);
    var nut = K.mesh(K.G.hex(0.0052, 0.004), 'steel'); nut.rotation.x = PI / 2; nut.position.set(-dx * 0.022, 0.002, -0.0085); g.add(nut);
    var shank = K.mesh(K.G.cylZ(0.0028, 0.024, 10), 'steelDark'); shank.position.set(-dx * 0.022, 0.002, 0); g.add(shank);
    // lug + crimp barrel
    var lug = K.mesh(K.G.rbox(0.03, 0.005, 0.016, 0.0015), ringM); lug.position.set(dx * 0.028, 0.004, 0); g.add(lug);
    var barrel = K.mesh(K.G.cylX(0.0075, 0.022, 14), 'copper'); barrel.position.set(dx * 0.05, 0.009, 0); g.add(barrel);
    var cable = K.mesh(K.G.tube([[dx * 0.058, 0.009, 0], [dx * 0.1, 0.012, 0], [dx * 0.16, 0.0, -0.03], [dx * 0.3, -0.08, -0.08]], 0.008), plus ? K.M.clone('toolRed', { roughness: 0.6 }) : 'rubber');
    g.add(cable);
    if (plus) {
      var cover = K.mesh(K.G.extrude(K.G.shape([[-0.03, -0.008], [0.034, -0.008], [0.04, 0.004], [0.034, 0.02], [-0.02, 0.024], [-0.032, 0.014]]), 0.046, 0.006, 4), K.M.clone('toolRed', { roughness: 0.5 }));
      if (dx < 0) cover.rotation.y = PI;
      cover.position.y = 0.004; g.add(cover);
    }
    return g;
  };

  /** Crocodile clamp (charger / jump lead). The jaws grip a post / lug standing at the origin (jaws open sideways, ±Z),
   *  handles point towards +X. userData.setOpen(k): 0 = biting a battery post, 1 = squeezed wide open.
   *  scale ~1 = big jump-lead clamp, 0.7 = charger clamp. userData.tail = cable exit (local). */
  N.croc = function (K, plus, scale) {
    var g = new THREE.Group(), sc = scale || 1, inner = new THREE.Group();
    var ins = plus ? K.M.clone('toolRed', { roughness: 0.55 }) : K.M.clone('plasticBlack', { roughness: 0.55 });
    var arms = [];
    [1, -1].forEach(function (sd) {
      var arm = new THREE.Group(); arm.position.set(0.05, 0, 0);
      var jaw = K.mesh(K.G.extrude(K.G.shape([[-0.052, sd * 0.001], [-0.05, sd * 0.012], [-0.005, sd * 0.02], [0.004, sd * 0.012], [0.004, sd * 0.004]]), 0.022, 0.001, 2), 'copper'); arm.add(jaw);
      for (var i = 0; i < 5; i++) { var tooth = K.mesh(K.G.box(0.004, 0.003, 0.02, 0.0004), 'copper'); tooth.position.set(-0.048 + i * 0.006, sd * 0.0015, 0); tooth.rotation.z = sd * 0.6; arm.add(tooth); }
      var grip = K.mesh(K.G.extrude(K.G.shape([[0.0, sd * 0.004], [0.002, sd * 0.02], [0.075, sd * 0.03], [0.082, sd * 0.024], [0.08, sd * 0.016]]), 0.026, 0.003, 3), ins); arm.add(grip);
      for (var r = 0; r < 4; r++) { var rib = K.mesh(K.G.rbox(0.003, 0.004, 0.027, 0.001), ins); rib.position.set(0.03 + r * 0.012, sd * (0.027 + r * 0.0012), 0); arm.add(rib); }
      inner.add(arm); arms.push({ arm: arm, sd: sd });
    });
    var pivot = K.mesh(K.G.cylZ(0.004, 0.03, 12), 'steel'); pivot.position.set(0.05, 0, 0); inner.add(pivot);
    var spring = K.mesh(K.G.torus(0.007, 0.0015, PI * 2, 14), 'steelDark'); spring.position.set(0.056, 0, 0); spring.rotation.y = PI / 2; inner.add(spring);
    inner.rotation.x = PI / 2; inner.position.x = -0.02; g.add(inner);
    g.userData.setOpen = function (k) { arms.forEach(function (a) { a.arm.rotation.z = -a.sd * (0.2 + k * 0.3); }); };
    g.userData.setOpen(0);
    g.userData.tail = new THREE.Vector3(0.108 * sc, 0, 0);
    g.scale.setScalar(sc);
    return g;
  };

  /** Digital multimeter in a rubber holster: LCD, rotary selector with range ring, soft keys, three input jacks, tilt stand.
   *  Display faces +Z. draw state = { v: '12.6', unit: 'V', c } */
  N.meter = function (K, state) {
    var g = new THREE.Group();
    var holster = K.mesh(K.G.extrude(K.G.shape([[-0.046, 0.084], [0.046, 0.084], [0.048, 0.02], [0.044, -0.02], [0.046, -0.084], [-0.046, -0.084], [-0.044, -0.02], [-0.048, 0.02]]), 0.036, 0.008, 6), K.M.clone('toolYellow', { color: 0xf0a000, roughness: 0.65 })); g.add(holster);
    var body = K.mesh(K.G.rbox(0.078, 0.152, 0.008, 0.004), K.M.clone('plasticGrey', { color: 0x33373d, roughness: 0.5 })); body.position.z = 0.016; g.add(body);
    var win = K.mesh(K.G.rbox(0.068, 0.042, 0.003, 0.002), 'blackGloss'); win.position.set(0, 0.04, 0.0195); g.add(win);
    var disp = K.FX.canvasPanel(0.062, 0.036, function (x, W, H, st) {
      x.fillStyle = '#b7c9a3'; x.fillRect(0, 0, W, H);
      x.fillStyle = 'rgba(20,33,15,.12)'; x.font = 'bold ' + (H * 0.42) + 'px ui-monospace, Menlo, monospace'; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText('88.88', W * 0.8, H * 0.56);
      x.fillStyle = st && st.c ? st.c : '#14210f';
      x.fillText((st && st.v) || '0.00', W * 0.8, H * 0.56);
      x.font = 'bold ' + (H * 0.3) + 'px ' + FONT; x.textAlign = 'left'; x.fillText((st && st.unit) || 'V', W * 0.82, H * 0.55);
      x.font = (H * 0.16) + 'px ' + FONT; x.fillText('AUTO  DC', W * 0.05, H * 0.16);
    }, { px: 300, state: state });
    disp.position.set(0, 0.04, 0.0213); g.add(disp);
    [-0.024, -0.008, 0.008, 0.024].forEach(function (x, i) { var k = K.mesh(K.G.rbox(0.012, 0.006, 0.003, 0.0012), K.M.clone('plasticGrey', { color: i === 3 ? 0xf0a000 : 0x5b6068 })); k.position.set(x, 0.011, 0.0205); g.add(k); });
    var ringP = K.FX.canvasPanel(0.062, 0.062, function (x, W, H) {
      x.clearRect(0, 0, W, H); x.translate(W / 2, H / 2);
      var lab = ['OFF', 'V~', 'V⎓', 'mV', 'Ω', '→|', 'A⎓', 'A~'];
      lab.forEach(function (l, i) { var a = -PI / 2 + (i - 2) * 0.62; x.save(); x.rotate(a + PI / 2); x.fillStyle = i === 2 ? '#ffd24a' : '#e7e8ea'; x.font = 'bold ' + W * 0.085 + 'px ' + FONT; x.textAlign = 'center'; x.fillText(l, 0, -W * 0.38); x.fillRect(-W * 0.006, -W * 0.345, W * 0.012, W * 0.03); x.restore(); });
    }, { px: 256, transparent: true });
    ringP.position.set(0, -0.022, 0.0203); g.add(ringP);
    var dial = K.mesh(K.G.revolve([[0, 0], [0.019, 0], [0.019, 0.006], [0.017, 0.008], [0, 0.008]], 28), 'plasticTex'); dial.rotation.x = PI / 2; dial.position.set(0, -0.022, 0.02); g.add(dial);
    var grip = K.mesh(K.G.rbox(0.008, 0.034, 0.005, 0.002), 'plasticBlack'); grip.position.set(0, -0.022, 0.03); g.add(grip);
    var ptr = K.mesh(K.G.box(0.002, 0.012, 0.0012, 0), 'plasticWhite'); ptr.position.set(0, -0.012, 0.0328); ptr.userData.noShadow = true; g.add(ptr);
    [[-0.022, 'plasticBlack', 0x222222], [0, 'toolRed', 0xc8262b], [0.022, 'toolRed', 0xc8262b]].forEach(function (j, i) {
      var socket = K.mesh(K.G.revolve([[0.0035, 0], [0.0075, 0], [0.0075, 0.005], [0.0035, 0.005]], 16), i === 0 ? 'plasticBlack' : K.M.clone('toolRed'));
      socket.rotation.x = PI / 2; socket.position.set(j[0], -0.062, 0.0195); g.add(socket);
      var hole = K.mesh(K.G.cylZ(0.0033, 0.002, 12), 'blackOxide'); hole.position.set(j[0], -0.062, 0.021); g.add(hole);
    });
    var stand = K.mesh(K.G.rbox(0.05, 0.09, 0.004, 0.002), 'plasticBlack'); stand.position.set(0, -0.03, -0.019); g.add(stand);
    g.userData.disp = disp;
    return g;
  };
  /** Probe lead from a meter jack (world) to a tip point (world): banana plug, silicone wire, probe with finger guard. */
  N.lead = function (K, from, to, red) {
    var a = K.v3(from), b = K.v3(to);
    var mid = a.clone().lerp(b, 0.5); mid.y = Math.min(a.y, b.y) - 0.08;
    var g = new THREE.Group(), col = red ? K.M.clone('toolRed', { roughness: 0.6 }) : K.M.clone('plasticBlack', { roughness: 0.6 });
    g.add(K.mesh(K.G.tube([a, a.clone().lerp(mid, 0.5).add(new THREE.Vector3(0, -0.02, 0)), mid, b.clone().add(new THREE.Vector3(0, 0.1, 0))], 0.0024, false, 40, 8), col));
    var plug = K.mesh(K.G.cylZ(0.0045, 0.022, 12), col); plug.position.copy(a).add(new THREE.Vector3(0, 0, 0.008)); g.add(plug);
    var probe = K.mesh(K.G.revolve([[0, 0], [0.002, 0], [0.0032, 0.008], [0.0045, 0.012], [0.0085, 0.014], [0.0085, 0.017], [0.0048, 0.019], [0.0056, 0.05], [0.0048, 0.085], [0.003, 0.092], [0, 0.092]], 14), col);
    probe.position.copy(b).add(new THREE.Vector3(0, 0.012, 0)); g.add(probe);
    var tip = K.mesh(K.G.revolve([[0, 0], [0.0004, 0], [0.0011, 0.004], [0.0011, 0.014], [0, 0.014]], 8), 'chrome'); tip.position.copy(b); g.add(tip);
    return g;
  };

  /** Smart charger body (finned housing, display window, mode button, LEDs). Base at y=0, front towards +Z. */
  N.chargerBody = function (K) {
    var g = new THREE.Group();
    var m = K.M.clone('toolBlue', { color: 0x1d3f6e, roughness: 0.5 });
    g.add(K.at(K.mesh(K.G.rbox(0.19, 0.056, 0.105, 0.012), m), 0, 0.03, 0));
    for (var i = 0; i < 9; i++) { var fin = K.mesh(K.G.rbox(0.006, 0.05, 0.11, 0.002), m); fin.position.set(0.03 + i * 0.0085, 0.03, 0); g.add(fin); }
    var deck = K.mesh(K.G.rbox(0.105, 0.004, 0.07, 0.002), 'blackGloss'); deck.position.set(-0.035, 0.0585, 0.008); deck.rotation.x = 0.0; g.add(deck);
    var btn = K.mesh(K.G.cyl(0.008, 0.004, 18), K.M.clone('plasticGrey', { color: 0xd0d3d8 })); btn.position.set(-0.07, 0.062, -0.012); g.add(btn);
    [0xff5a5f, 0xf5a524, 0x30a46c, 0x30a46c].forEach(function (cc, k) { var led = K.mesh(K.G.cyl(0.0022, 0.002, 8), K.M.clone('hiOk', { color: cc, emissive: cc })); led.position.set(-0.05 + k * 0.012, 0.0612, -0.012); g.add(led); });
    [-0.012, 0.012].forEach(function (z) { var gl = K.mesh(K.G.cylX(0.006, 0.016, 12), 'rubber'); gl.position.set(-0.1, 0.028, z); g.add(gl); });
    var mains = K.mesh(K.G.tube([[0.095, 0.028, 0], [0.14, 0.02, -0.02], [0.2, 0.006, -0.1], [0.24, 0.006, -0.25]], 0.004), 'rubber'); g.add(mains);
    for (var f = 0; f < 2; f++) { var foot = K.mesh(K.G.rbox(0.03, 0.006, 0.1, 0.002), 'rubber'); foot.position.set(f ? 0.07 : -0.07, 0.003, 0); g.add(foot); }
    return g;
  };
  /** Smart charger with display; clamps go to given points (world). */
  N.charger = function (K, posPt, negPt, at) {
    var g = new THREE.Group();
    var body = N.chargerBody(K); body.position.copy(K.v3(at)); body.rotation.y = PI; g.add(body);
    var disp = K.FX.canvasPanel(0.07, 0.03, function (x, W, H, st) {
      x.fillStyle = '#0b1620'; x.fillRect(0, 0, W, H); x.fillStyle = '#30a46c'; x.font = 'bold ' + (H * 0.45) + 'px ' + FONT; x.textBaseline = 'middle';
      x.fillText((st && st.t) || 'AGM 12V', W * 0.06, H * 0.35);
      x.fillStyle = '#26384a'; x.fillRect(W * 0.06, H * 0.68, W * 0.88, H * 0.16); x.fillStyle = '#30a46c'; x.fillRect(W * 0.06, H * 0.68, W * 0.88 * ((st && st.k) || 0), H * 0.16);
    }, { px: 300, state: { k: 0 } });
    disp.rotation.x = -PI / 2; disp.position.copy(body.position).add(new THREE.Vector3(0.02, 0.0612, -0.018)); g.add(disp);
    [[posPt, true], [negPt, false]].forEach(function (pp) {
      var a = body.position.clone().add(new THREE.Vector3(0.105, 0.028, pp[1] ? 0.012 : -0.012)), b = K.v3(pp[0]);
      var side = pp[1] ? 1 : -1;
      var tail = b.clone().add(new THREE.Vector3(side * 0.068, 0.017, 0));
      var mid = a.clone().lerp(tail, 0.5); mid.y = Math.max(a.y, tail.y) + 0.04; mid.x += 0.08;
      g.add(K.mesh(K.G.tube([a, a.clone().add(new THREE.Vector3(0.05, 0, 0)), mid, tail.clone().add(new THREE.Vector3(side * 0.05, 0.022, 0)), tail], 0.004, false, 40, 8), pp[1] ? K.M.clone('toolRed', { roughness: 0.6 }) : 'rubber'));
      var cl = N.croc(K, pp[1], 0.7); cl.position.copy(b).add(new THREE.Vector3(0, -0.016, 0)); cl.rotation.set(0, pp[1] ? 0 : PI, 0.45); g.add(cl);
    });
    g.userData.disp = disp;
    return g;
  };

  /** "X-ray" car: semi-transparent body so parts inside are visible. returns {root, car, d, fade} */
  N.xray = function (K, vid, opacity) {
    var root = new THREE.Group();
    var c = K.car(vid);
    root.add(c.group);
    var fade = K.FX.fader(c.body); fade(opacity == null ? 0.28 : opacity);
    return { root: root, car: c, d: c.dims };
  };
  /** Glowing marker box (pulsing) */
  N.marker = function (K, size, color) {
    var m = K.mesh(K.G.rbox(size[0], size[1], size[2], 0.01), K.M.clone('hiAccent', { color: color || 0xf5a524, emissive: color || 0xf5a524, transparent: true, opacity: 0.85 }));
    m.userData.noShadow = true;
    return m;
  };

  N.vtype = function (vid) {
    return { 'mb-cl500-c216': 'AGM', 'volvo-xc60-b4': 'AGM', 'skoda-octavia-rs-tdi': 'STD/EFB', 'toyota-gr-yaris': 'STD', 'citroen-jumper-22hdi': 'STD/EFB' }[vid] || 'AGM/EFB';
  };

  /** Bench with a battery in a tray, clamps on posts. returns rig {root, bat, clampP, clampN, set({negOff,posOff,lift})} */
  N.bay = function (K, ctx, o) {
    o = o || {};
    var root = new THREE.Group();
    root.add(S.d3.bench(K, 1.0, 0.7, 0));
    var tray = new THREE.Group();
    tray.add(K.at(K.mesh(K.G.rbox(0.33, 0.012, 0.23, 0.004), 'plasticTex'), 0, 0.006, 0));
    [[0, -0.111, 0.33, 0.008], [-0.161, 0, 0.008, 0.23], [0.161, 0, 0.008, 0.23]].forEach(function (b) { tray.add(K.at(K.mesh(K.G.rbox(b[2], 0.024, b[3], 0.003), 'plasticTex'), b[0], 0.012, b[1])); });
    [[-0.19, -0.08], [0.19, -0.08], [-0.19, 0.08], [0.19, 0.08]].forEach(function (b) { tray.add(K.at(K.mesh(K.G.rbox(0.05, 0.004, 0.04, 0.002), 'steelDark'), b[0] * 0.92, 0.002, b[1])); tray.add(K.at(K.mesh(K.G.hex(0.006, 0.005), 'zinc'), b[0] * 0.98, 0.0065, b[1])); });
    root.add(tray);
    var bat = N.battery(K, { type: N.vtype(ctx.vehicle), cut: o.cut, ah: ctx.vehicle === 'citroen-jumper-22hdi' ? 95 : (ctx.vehicle === 'toyota-gr-yaris' ? 45 : 70) });
    bat.position.y = 0.02; root.add(bat);
    var hold = K.mesh(K.G.extrude(K.G.shape([[-0.014, -0.012], [0.02, -0.012], [0.02, -0.004], [0.002, -0.004], [-0.006, 0.01], [-0.014, 0.01]]), 0.12, 0.0015, 2), 'steelDark'); hold.rotation.y = -PI / 2; root.add(hold);
    var holdBolt = new THREE.Group();
    holdBolt.add(K.mesh(K.G.hex(0.0075, 0.007), 'zinc')); holdBolt.add(K.at(K.mesh(K.G.cyl(0.0095, 0.0015, 16), 'zinc'), 0, -0.004, 0)); holdBolt.add(K.at(K.mesh(K.G.cyl(0.004, 0.03, 10), 'steelDark'), 0, -0.018, 0));
    holdBolt.position.set(0, 0.033, 0.115); root.add(holdBolt);
    var cp = N.clamp(K, true, 1), cn = N.clamp(K, false, -1);
    root.add(cp); root.add(cn);
    var bp = bat.userData.pos.clone().add(bat.position), bn = bat.userData.neg.clone().add(bat.position);
    var rig = {
      root: root, bat: bat, clampP: cp, clampN: cn, hold: hold, holdBolt: holdBolt,
      posW: function () { return bat.userData.pos.clone().add(bat.position); },
      negW: function () { return bat.userData.neg.clone().add(bat.position); },
      set: function (s) {
        s = s || {};
        var lift = s.lift || 0;
        bat.position.y = 0.02 + lift * 0.25; bat.position.z = lift * 0.05;
        cn.position.copy(bn).add(new THREE.Vector3(-(s.negOff || 0) * 0.12, -0.016 + (s.negOff || 0) * 0.06, 0)); cn.rotation.z = (s.negOff || 0) * 0.5;
        cp.position.copy(bp).add(new THREE.Vector3((s.posOff || 0) * 0.12, -0.016 + (s.posOff || 0) * 0.06, 0)); cp.rotation.z = -(s.posOff || 0) * 0.5;
        hold.position.set(0, 0.032, 0.107 + (s.holdOff || 0) * 0.12); holdBolt.position.set(0, 0.034 + (s.holdOff || 0) * 0.03, 0.118 + (s.holdOff || 0) * 0.12);
        hold.visible = holdBolt.visible = !(s.holdOff > 0.9);
      }
    };
    rig.set({});
    return rig;
  };

  /* ================================================================ scenes */
  var CAM = { pos: [0.45, 0.42, 0.62], target: [0, 0.12, 0], fov: 34 };

  R('battery.overview', {
    duration: 8, camera: { pos: [0.42, 0.34, 0.5], target: [0, 0.1, 0], fov: 34 }, shadow: 0.6, thumbT: 3,
    build: function (ctx, K) {
      var root = new THREE.Group();
      root.add(S.d3.bench(K, 0.9, 0.6, 0));
      var b = N.battery(K, { cut: true, type: N.vtype(ctx.vehicle) }); root.add(b);
      return {
        root: root,
        update: function (t) { b.rotation.y = Math.sin(t / 8 * PI * 2) * 0.35; },
        labels: [
          { text: V('+ pól', '+ terminal'), at: function () { return b.localToWorld(b.userData.pos.clone()).add(new THREE.Vector3(0, 0.03, 0)); }, level: 'danger' },
          { text: V('− pól', '− terminal'), at: function () { return b.localToWorld(b.userData.neg.clone()).add(new THREE.Vector3(0, 0.03, 0)); } },
          { text: V('olověné desky + elektrolyt', 'lead plates + electrolyte'), at: function () { return b.localToWorld(new THREE.Vector3(0.06, 0.09, 0.09)); }, show: [2, 8] },
          { text: V('odvětrání (vodík!)', 'vent (hydrogen!)'), at: function () { return b.localToWorld(new THREE.Vector3(-0.15, 0.16, 0.06)); }, show: [4, 8], level: 'accent' }
        ],
        captions: [
          { text: V('12V baterie: 6 článků × 2,1 V = 12,6 V', '12 V battery: 6 cells × 2.1 V = 12.6 V') },
          { text: V('Typ (AGM / EFB / standard) musí odpovídat původní – hlavně u start-stop', 'Type (AGM / EFB / standard) must match the original – especially with start-stop'), show: [3, 8], level: 'info' }
        ]
      };
    }
  });

  R('battery.locate', {
    duration: 6, camera: { pos: [5.2, 2.6, 4.4], target: [0, 0.6, 0], fov: 32 }, shadow: 3.5, thumbT: 2,
    build: function (ctx, K) {
      var x = N.xray(K, ctx.vehicle), loc = N.batLoc(ctx.vehicle, x.d);
      var m = N.marker(K, [0.28, 0.18, 0.18]); m.position.fromArray(loc.p); x.root.add(m);
      var big = x.d.H > 2;
      return {
        root: x.root,
        update: function (t) { var s = 1 + 0.12 * Math.sin(t * 5); m.scale.set(s, s, s); },
        cameraPath: big ? function () { return { pos: [8, 3.6, 6.4], target: [0, 1, 0] }; } : null,
        labels: [{ text: { cs: '12V baterie: ' + loc.where.cs, en: '12 V battery: ' + loc.where.en }, at: m, level: 'accent' }],
        captions: [
          { text: V('Kde je baterie? Řiďte se uživatelskou příručkou', 'Where is the battery? Follow the owner\'s manual') },
          { text: loc.trunk ? V('Baterie v kufru – startovací body jsou v motorovém prostoru', 'Battery in the boot – jump-start points are in the engine bay') : V('Pod krytem bývá i pojistková skříň / snímač baterie', 'Under the cover there is often a fuse holder / battery sensor'), level: 'info', show: [1.5, 6] }
        ]
      };
    }
  });

  function meterScene(o) {
    return {
      duration: o.duration || 8, camera: { pos: [0.5, 0.42, 0.72], target: [0.1, 0.14, 0.05], fov: 34 }, shadow: 0.6, thumbT: o.thumbT || 4,
      build: function (ctx, K) {
        var rig = N.bay(K, ctx);
        var meter = N.meter(K, { v: '0.00' }); meter.position.set(0.3, 0.1, 0.2); meter.rotation.y = -0.35; rig.root.add(meter);
        rig.root.updateMatrixWorld(true);
        var jR = meter.localToWorld(new THREE.Vector3(0.022, -0.058, 0.02)), jB = meter.localToWorld(new THREE.Vector3(-0.022, -0.058, 0.02));
        rig.root.add(N.lead(K, jR, rig.posW(), true));
        rig.root.add(N.lead(K, jB, rig.negW(), false));
        var extra = o.extra ? o.extra(ctx, K, rig) : null;
        return {
          root: rig.root,
          update: function (t) {
            var st = o.reading(t, ctx);
            meter.userData.disp.userData.redraw(st);
            if (extra && extra.update) extra.update(t);
          },
          labels: (o.labels || []).concat([{ text: V('červený hrot na +', 'red probe on +'), at: function () { return rig.posW().add(new THREE.Vector3(0, 0.1, 0)); }, show: [0, 2.5], level: 'danger' }]),
          captions: o.captions
        };
      }
    };
  }

  N.meterScene = meterScene;

  R('battery.test', meterScene({
    duration: 10,
    reading: function (t) {
      var vals = [['12.68', '#14210f'], ['12.45', '#14210f'], ['12.20', '#6a4a00'], ['11.85', '#8a0f0f']];
      var i = Math.min(3, Math.floor(t / 2.5));
      return { v: vals[i][0], c: vals[i][1] };
    },
    captions: [
      { text: V('Motor vypnutý, vůz stál 2+ hodiny (bez povrchového náboje)', 'Engine off, car rested 2+ hours (no surface charge)') },
      { text: V('12,6–12,7 V = nabitá (100 %)', '12.6–12.7 V = charged (100 %)'), show: [0, 2.5], level: 'ok' },
      { text: V('≈ 12,4 V = cca 75 % – dobít', '≈ 12.4 V = approx. 75 % – charge it'), show: [2.5, 5], level: 'info' },
      { text: V('≈ 12,2 V = cca 50 % – nutně nabít', '≈ 12.2 V = approx. 50 % – charge now'), show: [5, 7.5], level: 'accent' },
      { text: V('pod 12,0 V = vybitá / poškozená', 'below 12.0 V = flat / damaged'), show: [7.5, 10], level: 'danger' }
    ]
  }));

  R('battery.crank', meterScene({
    duration: 8,
    reading: function (t) {
      var k = t < 2 ? 0 : (t < 5 ? 1 : 2);
      return [{ v: '12.62' }, { v: (10.2 + 0.3 * Math.sin(t * 20)).toFixed(2), c: '#14210f' }, { v: '14.15' }][k];
    },
    captions: [
      { text: V('Pomocník startuje, vy čtete napětí', 'A helper cranks, you read the voltage') },
      { text: V('Při startování nesmí klesnout pod cca 9,6–10 V', 'While cranking it must not drop below approx. 9.6–10 V'), show: [2, 5], level: 'accent' },
      { text: V('Po nastartování 13,8–14,7 V = alternátor dobíjí', 'After starting 13.8–14.7 V = alternator charging'), show: [5, 8], level: 'ok' }
    ]
  }));

  R('battery.charge', {
    duration: 10, camera: { pos: [0.55, 0.5, 0.85], target: [0.1, 0.1, 0.08], fov: 34 }, shadow: 0.7, thumbT: 6,
    build: function (ctx, K) {
      var rig = N.bay(K, ctx);
      rig.set({ negOff: 1, posOff: 0 });
      rig.root.updateMatrixWorld(true);
      var ch = N.charger(K, rig.posW(), rig.negW(), [0.3, 0, 0.26]); rig.root.add(ch);
      var puff = K.FX.puff(0xdfe6ee, 10, 0.03, 0.12); puff.group.position.set(-0.15, 0.2, 0.06); rig.root.add(puff.group);
      return {
        root: rig.root,
        update: function (t) {
          var k = K.T.seg(t, 2, 9);
          ch.userData.disp.userData.redraw({ t: S.t(V('AGM 12V · nabíjení', 'AGM 12V · charging')), k: Math.round(k * 20) / 20 });
          puff.update(t, t > 3 && t < 9);
        },
        labels: [
          { text: V('1. svorka + (červená)', '1. clamp + (red)'), at: function () { return rig.posW().add(new THREE.Vector3(0, 0.06, 0)); }, level: 'danger' },
          { text: V('2. svorka −', '2. clamp −'), at: function () { return rig.negW().add(new THREE.Vector3(0, 0.06, 0)); } },
          { text: V('3. až pak zapnout do zásuvky', '3. only then plug into the mains'), at: function () { return ch.position.clone().add(new THREE.Vector3(0.32, 0.12, 0.18)); }, level: 'accent' }
        ],
        captions: [
          { text: V('Chytrá nabíječka s režimem pro váš typ baterie (AGM / EFB / standard)', 'Smart charger with a mode for your battery type (AGM / EFB / standard)') },
          { text: V('Větrat! Při nabíjení vzniká výbušný vodík – žádné jiskry, cigarety', 'Ventilate! Charging releases explosive hydrogen – no sparks, no smoking'), level: 'danger', show: [3, 10] }
        ]
      };
    }
  });

  R('battery.memory', {
    duration: 7, camera: { pos: [0.25, 0.12, 0.55], target: [0, 0.02, 0], fov: 34 }, ground: false, shadow: 0.5, thumbT: 4,
    build: function (ctx, K) {
      var root = new THREE.Group();
      // lower dash edge (swept section) with knee trim, access lid and the OBD socket in its bracket
      var dash = K.mesh(K.G.extrude(K.G.shape([[-0.3, 0.06], [-0.3, 0.2], [0.0, 0.22], [0.05, 0.17], [0.05, 0.1], [0.02, 0.055], [-0.05, 0.04]]), 0.8, 0.012, 5), K.M.clone('plasticTex', { color: 0x3a3e44 }));
      dash.rotation.y = -PI / 2; root.add(dash);
      var trim = K.mesh(K.G.rbox(0.5, 0.004, 0.09, 0.002), K.M.clone('plasticTex', { color: 0x2a2d32 })); trim.position.set(0.12, 0.034, -0.04); trim.rotation.x = 0.12; root.add(trim);
      var lid = K.mesh(K.G.rbox(0.16, 0.05, 0.004, 0.002), K.M.clone('plasticTex', { color: 0x30343a })); lid.position.set(-0.24, 0.085, 0.052); lid.rotation.x = -0.35; root.add(lid);
      [-0.32, 0.3].forEach(function (x) { var s0 = K.mesh(K.G.cylZ(0.005, 0.003, 10), 'blackOxide'); s0.position.set(x, 0.12, 0.062); root.add(s0); });
      var port = S.d3.obdPort(K); port.rotation.x = PI / 2; port.position.set(0, 0.04, 0.0); root.add(port);
      var plug = S.d3.obdPlug(K); plug.rotation.x = PI / 2; root.add(plug);
      // memory saver: small 12 V pack with fused lead, LED and label
      var bank = new THREE.Group(); bank.position.set(0.19, -0.1, 0.08); bank.rotation.z = -0.12; root.add(bank);
      bank.add(K.mesh(K.G.rbox(0.074, 0.13, 0.028, 0.008), K.M.clone('plasticBlack', { color: 0x1d2024, roughness: 0.5 })));
      [-1, 1].forEach(function (sd) { bank.add(K.at(K.mesh(K.G.rbox(0.008, 0.11, 0.03, 0.003), K.M.clone('toolYellow', { color: 0xf0a000 })), sd * 0.036, 0, 0)); });
      var bl = K.FX.canvasPanel(0.056, 0.07, function (x, w, h) { x.fillStyle = '#e9ebee'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.font = 'bold ' + h * 0.16 + 'px ' + FONT; x.textAlign = 'center'; x.fillText('MEMORY', w / 2, h * 0.26); x.fillText('SAVER', w / 2, h * 0.46); x.fillStyle = '#c62828'; x.fillRect(w * 0.1, h * 0.58, w * 0.8, h * 0.2); x.fillStyle = '#fff'; x.font = 'bold ' + h * 0.13 + 'px ' + FONT; x.fillText('12 V  OBD', w / 2, h * 0.73); }, { px: 200 });
      bl.position.set(0, -0.018, 0.0145); bank.add(bl);
      var ledM = K.M.clone('hiOk'); var led = K.mesh(K.G.cylZ(0.004, 0.003, 10), ledM); led.position.set(0, 0.05, 0.0145); bank.add(led);
      bank.add(K.at(K.mesh(K.G.cyl(0.006, 0.014, 12), 'rubber'), -0.01, 0.07, 0));
      var fuseH = K.mesh(K.G.rbox(0.014, 0.034, 0.012, 0.004), 'plasticBlack'); fuseH.position.set(0.105, -0.012, 0.065); fuseH.rotation.z = -0.9; root.add(fuseH);
      root.add(K.mesh(K.G.tube([[0.17, -0.03, 0.08], [0.15, 0.0, 0.075], [0.105, -0.012, 0.065], [0.05, -0.05, 0.03], [0.01, -0.07, 0.0], [0, -0.045, 0.0]], 0.003, false, 40), 'rubber'));
      return {
        root: root,
        update: function (t) { var k = K.T.seg(t, 0.5, 2.5); plug.position.set(0, 0.04 - (1 - k) * 0.08 - 0.02, 0); ledM.emissiveIntensity = t > 2.5 ? 0.9 : 0.05; },
        labels: [{ text: V('udržovač paměti (OBD)', 'memory saver (OBD)'), at: bank }],
        captions: [
          { text: V('Před odpojením: kód rádia / navigace, zavřená okna, klíč mimo vůz', 'Before disconnecting: radio / nav code, windows closed, key out of the car') },
          { text: V('Udržovač paměti je volitelný – po odpojení počítejte s inicializací oken a nastavením hodin', 'A memory saver is optional – after disconnecting expect window initialisation and clock reset'), show: [2.5, 7], level: 'info' }
        ]
      };
    }
  });

  function bayScene(o) {
    return {
      duration: o.duration || 8, camera: o.camera || CAM, shadow: 0.7, thumbT: o.thumbT || 4,
      build: function (ctx, K) {
        var rig = N.bay(K, ctx);
        var tools = o.tools ? o.tools(ctx, K, rig) : {};
        return {
          root: rig.root,
          update: function (t) { rig.set(o.state(t, K.T)); if (tools.update) tools.update(t, K.T); },
          labels: o.labels ? o.labels(rig) : [],
          captions: o.captions
        };
      }
    };
  }

  function spannerOn(K, rig, which) {
    var holder = new THREE.Group();
    var sp = K.P.spanner(0.16, 0.0062); holder.add(sp);
    rig.root.add(holder);
    return {
      update: function (t, T, k, off) {
        var p = which === 'neg' ? rig.negW() : rig.posW();
        holder.position.set(p.x + 0.0, p.y - 0.01, p.z + 0.022);
        holder.visible = off < 0.05;
        holder.rotation.y = (which === 'neg' ? PI * 0.6 : PI * 0.4) + k * 0.6;
      }
    };
  }

  R('battery.disconnect', bayScene({
    duration: 9,
    state: function (t, T) { return { negOff: T.seg(t, 2.6, 3.6), posOff: T.seg(t, 6, 7) }; },
    tools: function (ctx, K, rig) {
      var a = spannerOn(K, rig, 'neg'), b = spannerOn(K, rig, 'pos');
      return { update: function (t, T) { a.update(t, T, T.seg(t, 0.8, 2.4), T.seg(t, 2.5, 2.6)); b.update(t, T, T.seg(t, 4.4, 5.8), t < 4 ? 1 : T.seg(t, 5.9, 6)); } };
    },
    labels: function (rig) {
      return [
        { text: V('1. MÍNUS (−) první', '1. MINUS (−) first'), at: function () { return rig.negW().add(new THREE.Vector3(0, 0.08, 0)); }, show: [0, 4], level: 'accent' },
        { text: V('2. pak plus (+)', '2. then plus (+)'), at: function () { return rig.posW().add(new THREE.Vector3(0, 0.08, 0)); }, show: [4, 9], level: 'danger' }
      ];
    },
    captions: [
      { text: V('Zapalování vypnuté, klíč mimo dosah, počkat až systémy „usnou“', 'Ignition off, key out of range, wait until systems go to sleep') },
      { text: V('Proč mínus první: klíč na + se dotkne karoserie = zkrat a jiskry', 'Why minus first: a spanner on + touching the body = short circuit and sparks'), show: [2.5, 9], level: 'danger' }
    ]
  }));

  R('battery.remove', bayScene({
    duration: 8, camera: { pos: [0.55, 0.55, 0.78], target: [0, 0.18, 0], fov: 34 },
    state: function (t, T) { return { negOff: 1, posOff: 1, holdOff: T.seg(t, 0.6, 2.2), lift: T.seg(t, 3, 5.5) }; },
    labels: function (rig) { return [{ text: V('držák baterie', 'hold-down clamp'), at: rig.hold, show: [0, 2.4] }, { text: V('15–25 kg!', '15–25 kg!'), at: function () { return rig.bat.position.clone().add(new THREE.Vector3(0, 0.25, 0)); }, show: [3.5, 8], level: 'accent' }]; },
    captions: [
      { text: V('Povolit držák, odpojit odvětrávací hadičku (je-li)', 'Undo the hold-down, disconnect the vent hose (if fitted)') },
      { text: V('Zvedat rovně, z nohou – baterii nenaklánět (kyselina)', 'Lift straight, with your legs – do not tilt the battery (acid)'), show: [3, 8], level: 'warning' }
    ]
  }));

  R('battery.clean', {
    duration: 6, camera: { pos: [0.3, 0.38, 0.5], target: [0.05, 0.18, 0.05], fov: 32 }, shadow: 0.5, thumbT: 3,
    build: function (ctx, K) {
      var rig = N.bay(K, ctx); rig.set({ negOff: 1, posOff: 1 });
      var brush = new THREE.Group();
      // battery post cleaner: knurled steel cup with an internal wire brush, plastic grip cap
      var hd = K.mesh(K.G.revolve([[0.0125, -0.015], [0.015, -0.015], [0.015, 0.012], [0.0135, 0.015], [0, 0.015], [0, 0.012], [0.0125, 0.012]], 20), 'steel'); brush.add(hd);
      for (var kn = 0; kn < 3; kn++) { var band = K.mesh(K.G.torus(0.0152, 0.0008, PI * 2, 20), 'steelDark'); band.rotation.x = PI / 2; band.position.y = -0.008 + kn * 0.006; brush.add(band); }
      var bg = K.G.box(0.0012, 0.014, 0.0012, 0);
      for (var i = 0; i < 28; i++) { var b = K.mesh(bg, 'brass'); var a = i / 28 * PI * 2; b.position.set(Math.cos(a) * 0.0108, -0.014, Math.sin(a) * 0.0108); b.rotation.z = Math.cos(a) * 0.12; b.rotation.x = -Math.sin(a) * 0.12; brush.add(b); }
      var h = K.mesh(K.G.revolve([[0, 0], [0.0135, 0], [0.015, 0.004], [0.015, 0.05], [0.012, 0.062], [0.0125, 0.075], [0.006, 0.08], [0, 0.08]], 18), K.M.clone('toolRed', { roughness: 0.5 })); h.position.y = 0.015; brush.add(h);
      for (var gr = 0; gr < 8; gr++) { var rib = K.mesh(K.G.rbox(0.003, 0.04, 0.003, 0.001), 'plasticBlack'); var ga = gr / 8 * PI * 2; rib.position.set(Math.cos(ga) * 0.015, 0.045, Math.sin(ga) * 0.015); brush.add(rib); }
      rig.root.add(brush);
      var crust = K.mesh(K.G.torus(0.011, 0.004, PI * 2, 16), K.M.clone('plasticWhite', { color: 0xd8f0d0, roughness: 1 })); crust.rotation.x = PI / 2; rig.root.add(crust);
      return {
        root: rig.root,
        update: function (t) {
          var p = rig.posW(); brush.position.set(p.x, p.y + 0.02 + Math.abs(Math.sin(t * 6)) * 0.004, p.z); brush.rotation.y = t * 6;
          crust.position.set(p.x, p.y - 0.018, p.z); crust.scale.setScalar(Math.max(0.01, 1 - K.T.seg(t, 0.5, 4)));
        },
        labels: [{ text: V('bílý povlak = oxidace', 'white crust = corrosion'), at: crust, show: [0, 3], level: 'accent' }],
        captions: [
          { text: V('Póly a svorky očistit kartáčem do kovového lesku', 'Clean posts and clamps with a brush until shiny') },
          { text: V('Pak tenká vrstva vazelíny na póly – ne do kontaktu', 'Then a thin layer of petroleum jelly on the posts – not between contacts'), show: [4, 6], level: 'info' }
        ]
      };
    }
  });

  R('battery.install', bayScene({
    duration: 9,
    state: function (t, T) { return { lift: 1 - T.seg(t, 0.3, 2.3), holdOff: 1 - T.seg(t, 2.6, 3.4), posOff: 1 - T.seg(t, 4, 5), negOff: 1 - T.seg(t, 6.2, 7.2) }; },
    labels: function (rig) {
      return [
        { text: V('1. PLUS (+) první', '1. PLUS (+) first'), at: function () { return rig.posW().add(new THREE.Vector3(0, 0.08, 0)); }, show: [3.6, 6.2], level: 'danger' },
        { text: V('2. mínus (−) naposledy', '2. minus (−) last'), at: function () { return rig.negW().add(new THREE.Vector3(0, 0.08, 0)); }, show: [6, 9], level: 'accent' }
      ];
    },
    captions: [
      { text: V('Baterie musí být pevně uchycena držákem', 'The battery must be held firmly by the hold-down') },
      { text: V('Svorky dotáhnout s citem – měkké olovo se snadno poškodí', 'Tighten the clamps gently – soft lead is easily damaged'), show: [4, 9], level: 'warning' }
    ]
  }));

  R('battery.register', {
    duration: 8, camera: { pos: [0.12, 0.1, 0.48], target: [0, 0.02, 0], fov: 32 }, shadow: 0.5, ground: false, thumbT: 6,
    build: function (ctx, K) {
      var root = new THREE.Group();
      var tool = S.d3.toolName(ctx.vehicle);
      var sc = S.d3.scanner(K, function (x, W, H, st) {
        var k = st ? st.k : 0;
        S.d3.ui(x, W, H, {
          title: tool, rows: [
            { t: S.t(V('Výměna baterie / BMS', 'Battery replacement / BMS')), bold: true },
            { t: S.t(V('Typ', 'Type')), r: N.vtype(ctx.vehicle) }, { t: S.t(V('Kapacita', 'Capacity')), r: '70 Ah' }
          ], progress: k, big: k >= 1 ? S.t(V('Uloženo ✔', 'Saved ✔')) : null, bigSize: 8
        });
      }, { state: { k: 0 } });
      root.add(sc.group);
      return {
        root: root,
        update: function (t) { sc.screen.userData.redraw({ k: Math.round(K.T.seg(t, 1, 5.5) * 10) / 10 }); },
        captions: [
          { text: V('Vozy se správou energie (BMS) potřebují novou baterii „přihlásit“', 'Cars with energy management (BMS) need the new battery to be registered') },
          { text: V('Bez registrace může alternátor baterii přebíjet a zkrátit jí život', 'Without registration the alternator may overcharge and shorten its life'), show: [3, 8], level: 'warning' }
        ]
      };
    }
  });

  R('battery.check', meterScene({
    duration: 7,
    reading: function (t) { return t < 2 ? { v: '12.71' } : { v: (14.1 + 0.05 * Math.sin(t * 3)).toFixed(2) }; },
    captions: [
      { text: V('Nastartovat a změřit napětí na pólech', 'Start the engine and measure at the posts') },
      { text: V('13,8–14,7 V = dobíjení v pořádku', '13.8–14.7 V = charging OK'), show: [2, 7], level: 'ok' },
      { text: V('Zkontrolujte okna, hodiny, rádio a kontrolky', 'Check windows, clock, radio and warning lights'), show: [4, 7], level: 'info' }
    ]
  }));
})(window.STU);
