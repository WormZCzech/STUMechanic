/* 3D scenes: engine air filter & cabin (pollen) filter. */
(function (S) {
  'use strict';
  if (!window.THREE || !S.scene3d) return;
  var THREE = window.THREE, R = S.scene3d.register, PI = Math.PI;
  var V = function (cs, en) { return { cs: cs, en: en }; };

  /* ---------------------------------------------------------------- local models */
  var matCache = {};
  function mat(K, key, make) { if (!matCache[key]) { matCache[key] = make(); matCache[key].userData.shared = true; } return matCache[key]; }
  function paperMat(K, dirty, carbon) {
    return mat(K, 'paper' + (dirty ? 'D' : 'N') + (carbon ? 'C' : ''), function () {
      var m = K.M.clone(carbon ? 'fabric' : (dirty ? 'paperDirty' : 'paper'), { side: THREE.DoubleSide });
      if (!carbon && !dirty) m.color = new THREE.Color(0xf3ead0);
      if (carbon) m.color = new THREE.Color(dirty ? 0x4b463d : 0x5b6066);
      else if (dirty) m.color = new THREE.Color(0x6b5a44);
      return m;
    });
  }
  /** Zig-zag pleat pack (one flat-shaded surface). Pleats run along Z, pack size w × h × d, bottom at y = 0. */
  function pleatGeo(w, d, h, n) {
    var pos = [], nrm = [], i, x0, x1, y0, y1;
    for (i = 0; i < n * 2; i++) {
      x0 = -w / 2 + i * w / (n * 2); x1 = -w / 2 + (i + 1) * w / (n * 2);
      y0 = i % 2 ? h : 0; y1 = i % 2 ? 0 : h;
      var nx = -(y1 - y0), ny = (x1 - x0), l = Math.hypot(nx, ny); nx /= l; ny /= l;
      pos.push(x0, y0, -d / 2, x0, y0, d / 2, x1, y1, d / 2, x0, y0, -d / 2, x1, y1, d / 2, x1, y1, -d / 2);
      for (var k = 0; k < 6; k++) nrm.push(nx, ny, 0);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    return g;
  }
  /** Rectangular ring (frame) lying in XZ: outer w × d, wall thickness wall, height h, bottom at y = 0. */
  function frameGeo(K, w, d, wall, h, r) {
    var sh = K.G.rrect(w, d, r);
    sh.holes.push(K.G.rrect(w - wall * 2, d - wall * 2, Math.max(0.001, r - wall)));
    var g = K.G.extrude(sh, h, Math.min(0.0015, h * 0.2), 6);
    g.rotateX(-PI / 2); g.translate(0, h / 2, 0);
    return g;
  }

  /** Panel air filter: pleated paper pack hanging under a moulded PU seal flange. Lies flat (XZ), size w × d, height h.
   *  carbon = cabin filter (grey activated-carbon fleece, white side bands, printed flow arrow). */
  function panelFilter(K, w, d, h, dirty, carbon) {
    var g = new THREE.Group();
    var pw = w - 0.024, pd = d - 0.024, n = Math.round(pw / 0.0085);
    var pleats = K.mesh(pleatGeo(pw, pd, h * 0.92, n), paperMat(K, dirty, carbon)); g.add(pleats);
    if (carbon) {
      // non-woven side bands glued to the pleat ends + printed arrow
      var band = mat(K, 'band', function () { return K.M.clone('plasticWhite', { color: dirty ? 0xb9b3a4 : 0xe9eaec, roughness: 0.95 }); });
      [-1, 1].forEach(function (sd) {
        var b1 = K.mesh(K.G.box(pw + 0.004, h * 0.92, 0.0025), band); b1.position.set(0, h * 0.46, sd * (pd / 2 + 0.001)); g.add(b1);
        var b2 = K.mesh(K.G.box(0.0025, h * 0.92, pd), band); b2.position.set(sd * (pw / 2 + 0.001), h * 0.46, 0); g.add(b2);
      });
      var print = K.FX.canvasPanel(0.12, h * 0.8, function (x, W, H) {
        x.fillStyle = dirty ? '#b9b3a4' : '#e9eaec'; x.fillRect(0, 0, W, H);
        x.fillStyle = '#1c4f9c'; x.font = 'bold ' + Math.round(H * 0.5) + 'px sans-serif'; x.textBaseline = 'middle';
        x.fillText('AIR FLOW  ↓', W * 0.05, H * 0.52);
      }, { px: 256 });
      print.position.set(0.02, h * 0.46, pd / 2 + 0.0028); g.add(print);
    } else {
      var seal = K.mesh(frameGeo(K, w, d, 0.016, h * 0.3, 0.012), mat(K, 'seal', function () { return K.M.clone('rubber', { color: 0xd97a1f, roughness: 0.8 }); }));
      seal.position.y = h * 0.72; g.add(seal);
      // hot-melt glue beads that keep the pleat spacing
      [-0.25, 0.25].forEach(function (k) {
        var bead = K.mesh(K.G.box(pw, 0.0016, 0.003), mat(K, 'glue', function () { return K.M.clone('plasticWhite', { color: 0xf1ead2, roughness: 0.4 }); }));
        bead.position.set(0, h * 0.925, k * pd); g.add(bead);
      });
    }
    if (dirty) {
      // leaves / fluff caught on the dirty side
      var leaf = mat(K, 'leaf', function () { return K.M.clone('paperDirty', { color: 0x5c4a22, side: THREE.DoubleSide }); });
      [[-0.3, 0.2, 0.4], [0.15, -0.25, 1.9], [0.33, 0.3, 2.7], [-0.1, -0.05, 0.9], [0.05, 0.33, 1.3]].forEach(function (q) {
        var lf = K.mesh(new THREE.CircleGeometry(0.011, 7), leaf); lf.scale.set(1.6, 0.8, 1);
        lf.rotation.set(-PI / 2 + 0.2, 0, q[2]); lf.position.set(q[0] * pw, h * 0.93 + 0.002, q[1] * pd); g.add(lf);
      });
    }
    return g;
  }

  /** Over-centre spring clip (pivot at the origin, plate hangs down, hooks over the lid flange). */
  function springClip(K) {
    var c = new THREE.Group();
    var plate = K.mesh(K.G.rbox(0.026, 0.05, 0.0022, 0.001), 'steel'); plate.position.set(0, -0.02, 0); c.add(plate);
    var hook = K.mesh(K.G.torus(0.005, 0.0013, PI, 10), 'steel'); hook.rotation.y = PI / 2; hook.position.set(0, 0.005, -0.005); c.add(hook);
    var hookBar = K.mesh(K.G.cylX(0.0013, 0.026, 8), 'steel'); hookBar.position.set(0, 0.005, -0.01); c.add(hookBar);
    var bail = K.mesh(K.G.torus(0.009, 0.0014, PI, 10), 'zinc'); bail.rotation.set(PI, 0, 0); bail.position.set(0, -0.046, 0.001); c.add(bail);
    var grip = K.mesh(K.G.rbox(0.03, 0.008, 0.006, 0.002), 'steel'); grip.position.set(0, -0.048, 0.004); grip.rotation.x = -0.5; c.add(grip);
    return c;
  }

  /** Air box: ribbed lower tray on rubber mounts, intake snorkel, lid with stiffening ribs, MAF sensor tube with
   *  plug, corrugated outlet hose with clamp and four over-centre clips. Tray flange at y = 0.1 (lid origin). */
  function airbox(K, w, d) {
    var g = new THREE.Group();
    var W = w + 0.05, D = d + 0.05, pb = 'plasticBlack';
    // tray: hollow walls + floor + flange
    var walls = K.mesh(frameGeo(K, W, D, 0.004, 0.096, 0.022), pb); walls.position.y = 0.004; g.add(walls);
    var floor = K.mesh(K.G.rbox(W - 0.004, 0.006, D - 0.004, 0.003), pb); floor.position.y = 0.006; g.add(floor);
    var flange = K.mesh(frameGeo(K, W + 0.022, D + 0.022, 0.013, 0.006, 0.028), pb); flange.position.y = 0.094; g.add(flange);
    var seat = K.mesh(frameGeo(K, W - 0.008, D - 0.008, 0.012, 0.004, 0.018), pb); seat.position.y = 0.06; g.add(seat);
    for (var i = 0; i < 7; i++) {
      [-1, 1].forEach(function (sd) {
        var rib = K.mesh(K.G.box(0.004, 0.075, 0.005), pb); rib.position.set(-W / 2 + 0.04 + i * (W - 0.08) / 6, 0.05, sd * (D / 2 + 0.0015)); g.add(rib);
      });
    }
    [[-1, -1], [1, -1], [0, 1]].forEach(function (q) {
      var mount = K.mesh(K.G.revolve([[0, 0], [0.016, 0], [0.018, 0.004], [0.012, 0.009], [0.012, 0.013], [0.018, 0.018], [0.016, 0.022], [0, 0.022]], 16), 'rubber');
      mount.position.set(q[0] * (W / 2 - 0.05), -0.016, q[1] * (D / 2 - 0.05)); g.add(mount);
    });
    walls.position.y += 0.006; floor.position.y += 0.006; flange.position.y += 0.006; seat.position.y += 0.006;
    g.children.forEach(function (ch) { if (ch !== walls && ch !== floor && ch !== flange && ch !== seat) ch.position.y += 0.006; });
    // intake snorkel with bell mouth
    var sn = [[-(W / 2 - 0.002), 0.055, 0], [-(W / 2 + 0.09), 0.06, 0.015], [-(W / 2 + 0.2), 0.095, 0.09]];
    var snorkel = K.mesh(K.G.tube(sn, 0.029, false, 28, 14), pb); snorkel.scale.y = 0.8; snorkel.position.y = 0.012; g.add(snorkel);
    var bell = K.mesh(K.G.lathe([[0.029, 0], [0.031, 0.012], [0.04, 0.03], [0.043, 0.032], [0.04, 0.034]], 20), K.M.clone(pb, { side: THREE.DoubleSide }));
    bell.position.set(sn[2][0], sn[2][1] * 0.8 + 0.012, sn[2][2]);
    bell.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(sn[2][0] - sn[1][0], (sn[2][1] - sn[1][1]) * 0.8, sn[2][2] - sn[1][2]).normalize());
    g.add(bell);
    var collar = K.mesh(K.G.cylX(0.036, 0.012, 20), pb); collar.scale.y = 0.8; collar.position.set(-(W / 2 + 0.002), 0.056, 0); g.add(collar);

    // ---- lid (origin = its sealing face)
    var lid = new THREE.Group();
    var shell = K.mesh(K.G.rbox(W, 0.062, D, 0.022), pb); shell.position.y = 0.033; lid.add(shell);
    var lidFl = K.mesh(frameGeo(K, W + 0.022, D + 0.022, 0.013, 0.006, 0.028), pb); lidFl.position.y = 0.0005; lid.add(lidFl);
    for (var r = 0; r < 5; r++) {
      var rb = K.mesh(K.G.rbox(0.008, 0.006, D * 0.62, 0.002), pb); rb.position.set(-W / 2 + 0.05 + r * 0.038, 0.066, 0.02); lid.add(rb);
    }
    // outlet neck + MAF tube + sensor + plug + corrugated hose with clamp
    var nx = W / 2 - 0.085;
    var neck = K.mesh(K.G.revolve([[0.048, 0.058], [0.046, 0.072], [0.041, 0.078], [0.041, 0.16], [0.036, 0.16], [0.036, 0.058]], 28), pb); neck.position.x = nx; lid.add(neck);
    var grid = K.mesh(K.G.cyl(0.036, 0.002, 24), mat(K, 'mesh', function () { return K.M.clone('steel', { transparent: true, opacity: 0.55 }); })); grid.position.set(nx, 0.158, 0); lid.add(grid);
    var boss = K.mesh(K.G.rbox(0.036, 0.05, 0.014, 0.004), pb); boss.position.set(nx, 0.115, 0.04); lid.add(boss);
    var sensor = K.mesh(K.G.rbox(0.03, 0.044, 0.012, 0.003), 'plasticGrey'); sensor.position.set(nx, 0.115, 0.05); lid.add(sensor);
    [-1, 1].forEach(function (sd) { var sc = K.mesh(K.G.cylZ(0.003, 0.003, 8), 'zinc'); sc.position.set(nx + sd * 0.011, 0.133, 0.057); lid.add(sc); });
    var conn = new THREE.Group();
    var plug = K.mesh(K.G.rbox(0.024, 0.02, 0.026, 0.004), mat(K, 'plug', function () { return K.M.clone('plasticGrey', { color: 0x4a4f57 }); })); plug.position.z = 0.04; conn.add(plug);
    var lock = K.mesh(K.G.rbox(0.012, 0.004, 0.014, 0.0015), mat(K, 'lock', function () { return K.M.clone('plasticGrey', { color: 0xc9a227 }); })); lock.position.set(0, 0.012, 0.038); conn.add(lock);
    var loom = K.mesh(K.G.tube([[0, 0, 0.052], [0, -0.005, 0.085], [0.02, -0.04, 0.11], [0.05, -0.1, 0.12]], 0.0045, false, 24, 8), 'rubber'); conn.add(loom);
    conn.position.set(nx, 0.115, 0.03); lid.add(conn);
    var hp = [[nx, 0.15, 0], [nx, 0.205, -0.03], [nx + 0.02, 0.235, -0.1], [nx + 0.05, 0.245, -0.2]];
    var hose = K.mesh(K.G.tube(hp, 0.043, false, 30, 16), 'rubber'); lid.add(hose);
    var curve = new THREE.CatmullRomCurve3(hp.map(K.v3));
    for (var q = 3; q < 13; q++) {
      var tq = q / 14, pt = curve.getPoint(tq), tg = curve.getTangent(tq);
      var ring = K.mesh(K.G.torus(0.044, 0.0036, PI * 2, 20), 'rubber'); ring.position.copy(pt);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tg); lid.add(ring);
    }
    var clamp = K.mesh(K.G.revolve([[0.0445, -0.006], [0.0455, -0.006], [0.0455, 0.006], [0.0445, 0.006]], 24), 'steel'); clamp.position.set(nx, 0.166, -0.004); clamp.rotation.x = -0.25; lid.add(clamp);
    var screwBlk = K.mesh(K.G.rbox(0.012, 0.01, 0.014, 0.002), 'steel'); screwBlk.position.set(nx + 0.048, 0.168, -0.004); lid.add(screwBlk);
    var screw = K.mesh(K.G.hex(0.0042, 0.006), 'zinc'); screw.rotation.x = PI / 2; screw.position.set(nx + 0.048, 0.168, 0.006); lid.add(screw);
    lid.children.forEach(function (ch) { ch.position.y += 0.007; });
    lid.position.y = 0.1; g.add(lid);

    var clips = [];
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
      var clip = new THREE.Group();
      var sc = springClip(K); if (c[1] < 0) sc.rotation.y = PI; clip.add(sc);
      clip.position.set(c[0] * w * 0.33, 0.116, c[1] * (D / 2 + 0.012));
      g.add(clip); clips.push({ obj: clip, side: c[1] });
    });
    g.userData = { lid: lid, clips: clips, conn: conn };
    return g;
  }

  /** Workshop vacuum: crevice nozzle on a bent wand with corrugated hose. Nozzle tip at the origin, pointing down. */
  function vacuumNozzle(K) {
    var g = new THREE.Group();
    var tip = K.mesh(K.G.rbox(0.07, 0.05, 0.018, 0.006), 'plasticBlack'); tip.position.y = 0.025; g.add(tip);
    var wand = K.mesh(K.G.tube([[0, 0.045, 0], [0, 0.2, 0], [0.04, 0.3, 0.04]], 0.016, false, 20, 12), 'plasticGrey'); g.add(wand);
    var pts = [[0.04, 0.3, 0.04], [0.07, 0.4, 0.02], [0.06, 0.5, -0.08], [-0.02, 0.52, -0.25], [-0.16, 0.4, -0.5], [-0.3, 0.16, -0.78], [-0.42, 0.022, -1.05], [-0.7, 0.022, -1.5], [-1.3, 0.022, -2.0], [-2.4, 0.022, -2.4]];
    var hose = K.mesh(K.G.tube(pts, 0.019, false, 80, 12), 'plasticBlack'); g.add(hose);
    var cv = new THREE.CatmullRomCurve3(pts.map(K.v3));
    var ringG = K.G.torus(0.0195, 0.0022, PI * 2, 10);
    for (var i = 1; i < 150; i++) {
      var r = K.mesh(ringG, 'plasticBlack'); r.position.copy(cv.getPointAt(i / 150));
      r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), cv.getTangentAt(i / 150)); g.add(r);
    }
    var cuff = K.mesh(K.G.cyl(0.021, 0.04, 14), 'plasticBlack'); cuff.position.set(0.04, 0.3, 0.04); cuff.rotation.z = -0.6; g.add(cuff);
    return g;
  }
  /** Crumpled workshop rag. */
  function rag(K) {
    var g = new THREE.Group(), m = mat(K, 'rag', function () { var mm = K.M.clone('fabric'); mm.color = new THREE.Color(0xc8c2b4); return mm; });
    [[0, 0, 0, 0.09, 0.1], [0.012, 0.006, 0.5, 0.08, 0.07], [-0.01, 0.011, -0.4, 0.06, 0.085], [0.02, 0.015, 1.1, 0.05, 0.05]].forEach(function (q) {
      var f = K.mesh(K.G.rbox(q[3], 0.007, q[4], 0.003), m); f.position.set(q[0], q[1] + 0.004, q[0] * 0.5); f.rotation.set(q[2] * 0.08, q[2], q[2] * 0.06); g.add(f);
    });
    return g;
  }

  /* where are the filters (per car) */
  var WHERE = {
    'generic': { air: [[0.6, 0.3]], cabin: V('za přihrádkou spolujezdce / pod stěrači', 'behind the glovebox / under the cowl'), airTxt: V('vzduchový filtr v motorovém prostoru', 'air filter in the engine bay') },
    'mb-cl500-c216': { air: [[0.65, 0.35], [0.65, -0.35]], cabin: V('kombinovaný filtr – umístění dle WIS (ověřit)', 'combination filter – location per WIS (verify)'), airTxt: V('V8: dvě filtrační skříně (ověřit)', 'V8: two air filter boxes (verify)') },
    'volvo-xc60-b4': { air: [[0.55, 0.38]], cabin: V('za přihrádkou spolujezdce (ověřit)', 'behind the passenger glovebox (verify)'), airTxt: V('vzduchový filtr – umístění dle VIDA (ověřit)', 'air filter – location per VIDA (verify)') },
    'skoda-octavia-rs-tdi': { air: [[0.55, 0.3]], cabin: V('za přihrádkou spolujezdce (ověřit)', 'behind the passenger glovebox (verify)'), airTxt: V('filtrační skříň nad motorem (ověřit)', 'air box above the engine (verify)') },
    'toyota-gr-yaris': { air: [[0.5, 0.35]], cabin: V('za přihrádkou spolujezdce (ověřit)', 'behind the passenger glovebox (verify)'), airTxt: V('filtrační skříň v motorovém prostoru (ověřit)', 'air box in the engine bay (verify)') },
    'citroen-jumper-22hdi': { air: [[0.45, 0.4]], cabin: V('pod palubní deskou spolujezdce / pod krytem (ověřit)', 'under the passenger dash / behind a cover (verify)'), airTxt: V('filtrační skříň v motorovém prostoru (ověřit)', 'air box in the engine bay (verify)') }
  };

  R('filters.where', {
    duration: 7, camera: { pos: [4.2, 3.0, 3.6], target: [0.5, 0.6, 0], fov: 34 }, shadow: 3, thumbT: 4,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var c = K.car(ctx.vehicle); root.add(c.group);
      var fade = K.FX.fader(c.body); fade(0.28);
      var d = c.dims, s = c.spec, w = WHERE[ctx.vehicle] || WHERE.generic;
      var airs = w.air.map(function (a) {
        var b = K.mesh(K.G.rbox(0.32, 0.16, 0.26, 0.02), K.M.clone('hiAccent'));
        b.position.set(d.front - a[0], s.hoodF - 0.15, a[1]); root.add(b); return b;
      });
      var cab = K.mesh(K.G.rbox(0.25, 0.04, 0.22, 0.01), K.M.clone('hiOk'));
      cab.position.set(s.ws0 - s.L / 2 - 0.35, s.belt - 0.28, -0.35); root.add(cab);
      return {
        root: root,
        cameraPath: function () { var k = Math.max(1, s.H / 1.45); return { pos: [d.front + 2.6 * k, s.H + 1.7 * k, 2.6 * k], target: [d.front - 1.2, s.belt * 0.7, 0] }; },
        update: function (t) {
          var p = 0.35 + 0.5 * Math.abs(Math.sin(t * 2.2));
          airs.forEach(function (a) { a.material.emissiveIntensity = t < 3.5 ? p : 0.2; });
          cab.material.emissiveIntensity = t >= 3.5 ? p : 0.15;
        },
        labels: [
          { text: w.airTxt, at: function () { return airs[0].position.clone().add(new THREE.Vector3(0, 0.15, 0)); }, show: [0, 3.5], level: 'accent' },
          { text: { cs: 'kabinový filtr: ' + S.t(w.cabin), en: 'cabin filter: ' + S.t(w.cabin) }, at: function () { return cab.position.clone().add(new THREE.Vector3(0, 0.1, 0)); }, show: [3.5, 7], level: 'ok' }
        ],
        captions: [
          { text: V('Dva různé filtry: vzduchový (motor) a kabinový (pyl, prach, pachy)', 'Two different filters: air (engine) and cabin (pollen, dust, smells)') },
          { text: V('Přesné umístění ověřte v příručce pro váš VIN', 'Verify exact locations in the manual for your VIN'), level: 'info', show: [2, 7] }
        ]
      };
    }
  });

  R('filters.airboxOpen', {
    duration: 6, camera: { pos: [0.55, 0.6, 0.65], target: [0, 0.1, 0], fov: 34 }, shadow: 1, thumbT: 4,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var box = airbox(K, 0.3, 0.22); root.add(box);
      var flt = panelFilter(K, 0.3, 0.22, 0.04, true); flt.position.y = 0.08; root.add(flt);
      var u = box.userData;
      return {
        root: root,
        update: function (t) {
          u.clips.forEach(function (c, i) { c.obj.rotation.x = c.side * T.seg(t, 0.6 + i * 0.3, 1.0 + i * 0.3) * 1.2; });
          var unplug = T.seg(t, 2.2, 2.8);
          u.conn.position.z = 0.03 + unplug * 0.06;
          var open = T.seg(t, 3.0, 4.4);
          u.lid.position.y = 0.1 + open * 0.18; u.lid.rotation.z = open * 0.35;
        },
        labels: [
          { text: V('spony', 'clips'), at: [0.1, 0.12, 0.14], show: [0.4, 2.2], level: 'accent' },
          { text: V('konektor snímače (MAF) odpojit', 'unplug the sensor (MAF) connector'), at: [0, 0.28, 0.06], show: [2.0, 3.2], level: 'accent' }
        ],
        captions: [
          { text: V('Motor vypnutý a studený. Uvolněte spony / šrouby víka', 'Engine off and cold. Release the lid clips / screws') },
          { text: V('Konektory a hadičky odpojte opatrně – plastové západky jsou křehké', 'Disconnect connectors and hoses carefully – plastic latches are brittle'), level: 'info', show: [2, 6] }
        ]
      };
    }
  });

  R('filters.airSwap', {
    duration: 8, camera: { pos: [0.55, 0.6, 0.65], target: [0, 0.1, 0], fov: 34 }, shadow: 1, thumbT: 2.5,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var box = airbox(K, 0.3, 0.22); root.add(box);
      box.userData.lid.position.set(0.32, 0.0, -0.1); box.userData.lid.rotation.z = 0.0;
      var oldF = panelFilter(K, 0.3, 0.22, 0.04, true); root.add(oldF);
      var newF = panelFilter(K, 0.3, 0.22, 0.04, false); root.add(newF);
      var arrow = K.FX.arrow([0.2, 0.25, 0], [0.2, 0.12, 0], 0x30a46c, 0.01); root.add(arrow);
      return {
        root: root,
        update: function (t) {
          var out = T.seg(t, 0.4, 1.8), away = T.seg(t, 1.8, 2.8);
          oldF.position.set(-away * 0.45, 0.08 + out * 0.2, away * 0.1); oldF.visible = t < 3;
          var inK = T.seg(t, 4.0, 5.6);
          newF.position.set(-0.45 * (1 - inK), 0.08 + (1 - inK) * 0.25, 0); newF.visible = t > 3.6;
          arrow.visible = t > 5.6;
        },
        labels: [
          { text: V('starý: šedý, ucpaný', 'old: grey, clogged'), at: function () { return oldF.position.clone().add(new THREE.Vector3(0, 0.08, 0)); }, show: [1, 3], level: 'danger' },
          { text: V('těsnění dosedá po celém obvodu', 'seal sits all the way round'), at: [0.15, 0.12, 0.12], show: [5.6, 8], level: 'ok' }
        ],
        captions: [
          { text: V('Vyjměte starý filtr – nic nesmí spadnout do sacího kanálu', 'Remove the old filter – nothing may drop into the intake duct') },
          { text: V('Nový filtr vložte správnou stranou (šipka průtoku / tvar), těsnění bez mezer', 'Fit the new filter the right way round (flow arrow / shape), seal without gaps'), level: 'info', show: [3.6, 8] }
        ]
      };
    }
  });

  R('filters.clean', {
    duration: 6, camera: { pos: [0.55, 0.6, 0.65], target: [0, 0.1, 0], fov: 34 }, shadow: 1, thumbT: 3,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var box = airbox(K, 0.3, 0.22); root.add(box);
      box.userData.lid.position.set(0.32, 0.0, -0.1);
      var nozzle = vacuumNozzle(K); root.add(nozzle);
      var dust = K.FX.puff(0x9a8a70, 12, 0.05, 0.15); root.add(dust.group);
      var cloth = rag(K); cloth.position.set(box.userData.lid.position.x + 0.065, 0.158, -0.1); root.add(cloth);
      return {
        root: root,
        update: function (t) {
          var x = Math.sin(t * 2.4) * 0.1, z = Math.cos(t * 1.7) * 0.06;
          nozzle.position.set(x, 0.02, z);
          dust.group.position.set(x, 0.03, z); dust.update(t, t < 4.5);
        },
        labels: [{ text: V('výstup (čistá strana) zakrýt hadrem', 'cover the outlet (clean side) with a rag'), at: [0.39, 0.2, -0.1], level: 'accent', show: [2, 6] }],
        captions: [
          { text: V('Skříň vysajte vysavačem nebo vytřete vlhkým hadrem', 'Vacuum the box or wipe it with a damp cloth') },
          { text: V('Nefoukejte stlačeným vzduchem – nečistoty skončí za filtrem a v motoru', 'Do not blow with compressed air – dirt ends up behind the filter and in the engine'), level: 'danger', show: [2, 6] }
        ]
      };
    }
  });

  R('filters.airClose', {
    duration: 6, camera: { pos: [0.55, 0.6, 0.65], target: [0, 0.1, 0], fov: 34 }, shadow: 1, thumbT: 5,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var box = airbox(K, 0.3, 0.22); root.add(box);
      var flt = panelFilter(K, 0.3, 0.22, 0.04, false); flt.position.y = 0.08; root.add(flt);
      var u = box.userData;
      var glow = K.FX.glow(u.conn, 0x30a46c);
      return {
        root: root,
        update: function (t) {
          var close = T.seg(t, 0.4, 1.8);
          u.lid.position.y = 0.28 - close * 0.18; u.lid.rotation.z = 0.35 * (1 - close);
          u.clips.forEach(function (c, i) { c.obj.rotation.x = c.side * 1.2 * (1 - T.seg(t, 2.0 + i * 0.3, 2.4 + i * 0.3)); });
          var plug = T.seg(t, 3.6, 4.2); u.conn.position.z = 0.09 - plug * 0.06;
          glow(t > 4.2 ? 0.6 + 0.4 * Math.sin(t * 6) : 0);
        },
        labels: [{ text: V('konektor zapojen ✔', 'connector plugged ✔'), at: [0, 0.3, 0.05], show: [4.2, 6], level: 'ok' }],
        captions: [
          { text: V('Víko nasaďte bez přiskřípnutí filtru, zacvakněte všechny spony', 'Fit the lid without pinching the filter, close all clips') },
          { text: V('Zapojte konektor a hadice – jinak svítí kontrolka motoru', 'Reconnect the connector and hoses – otherwise the engine light comes on'), level: 'warning', show: [3.4, 6] }
        ]
      };
    }
  });

  /* ------------------------------------------------------------ cabin filter */
  /** Louvred dash vent with bezel, slats and adjuster tab (faces +Z). */
  function vent(K, w, h) {
    var g = new THREE.Group();
    var bezel = K.mesh(frameGeo(K, w, h, 0.006, 0.012, 0.008), 'plasticGrey'); bezel.rotation.x = PI / 2; bezel.position.z = 0.012; g.add(bezel);
    var back = K.mesh(K.G.box(w - 0.008, h - 0.008, 0.002), 'blackOxide'); back.position.z = -0.012; g.add(back);
    for (var i = 0; i < 4; i++) { var sl = K.mesh(K.G.rbox(w - 0.014, 0.003, 0.016, 0.001), 'plasticBlack'); sl.position.set(0, -h / 2 + 0.012 + i * (h - 0.024) / 3, 0.002); sl.rotation.x = 0.25; g.add(sl); }
    var tab = K.mesh(K.G.rbox(0.012, 0.012, 0.008, 0.002), 'plasticGrey'); tab.position.set(0, 0, 0.012); g.add(tab);
    return g;
  }

  /** Passenger side of a dashboard seen from the footwell: dash pad, lower panel with glovebox opening, drop-down
   *  glovebox (bin + damper strap), HVAC box with blower scroll and the cabin-filter slot + cover, carpet. */
  function dashRig(K) {
    var g = new THREE.Group();
    var trim = mat(K, 'trim', function () { return K.M.clone('plasticTex', { color: 0x5a5f67 }); }), hvac = mat(K, 'hvac', function () { return K.M.clone('plasticBlack', { color: 0x444950 }); });
    var carpetM = mat(K, 'carpet', function () { var m = K.M.clone('fabric'); m.color = new THREE.Color(0x4b4d52); return m; });
    var pad = K.mesh(K.G.rbox(1.0, 0.16, 0.55, 0.06), trim); pad.position.set(0, 0.78, -0.1); g.add(pad);
    var fascia = K.mesh(K.G.rbox(1.0, 0.07, 0.05, 0.02), 'plasticGrey'); fascia.position.set(0, 0.68, 0.16); g.add(fascia);
    var v1 = vent(K, 0.13, 0.06); v1.position.set(0.33, 0.745, 0.175); g.add(v1);
    // lower panel = frame around the glovebox opening
    var lower = K.mesh(frameGeo(K, 1.0, 0.24, 0.24, 0.03, 0.02), trim);
    lower.geometry = (function () { var sh = K.G.rrect(1.0, 0.25, 0.02); sh.holes.push(K.G.rrect(0.5, 0.19, 0.015)); return K.G.extrude(sh, 0.03, 0.003, 6); })();
    lower.position.set(0, 0.54, 0.16); g.add(lower);
    var cavity = K.mesh(K.G.box(0.5, 0.19, 0.3), K.M.clone('plasticBlack', { side: THREE.BackSide })); cavity.position.set(0, 0.54, 0.0); g.add(cavity);
    var kick = K.mesh(K.G.rbox(1.0, 0.05, 0.3, 0.015), 'plasticBlack'); kick.position.set(0, 0.4, 0.02); kick.visible = false; g.add(kick);
    var carpet = K.mesh(K.G.box(1.0, 0.02, 0.9), carpetM); carpet.position.set(0, 0.01, 0.15); g.add(carpet);
    var fire = K.mesh(K.G.box(1.0, 0.75, 0.02), carpetM); fire.position.set(0, 0.38, -0.36); g.add(fire);
    var tunnel = K.mesh(K.G.rbox(0.16, 0.42, 0.9, 0.04), trim); tunnel.position.set(-0.56, 0.2, 0.15); g.add(tunnel);
    var sill = K.mesh(K.G.rbox(0.06, 0.12, 0.9, 0.02), 'plasticBlack'); sill.position.set(0.53, 0.06, 0.15); g.add(sill);
    // HVAC box with filter slot (front face z = -0.06) and blower scroll underneath
    var hous = K.mesh(K.G.rbox(0.36, 0.085, 0.28, 0.012), hvac); hous.position.set(0.05, 0.4, -0.2); g.add(hous);
    for (var i = 0; i < 5; i++) { var rib = K.mesh(K.G.box(0.004, 0.006, 0.26), hvac); rib.position.set(-0.09 + i * 0.07, 0.355, -0.2); g.add(rib); }
    var slot = K.mesh(K.G.box(0.27, 0.04, 0.004), 'blackOxide'); slot.position.set(0.05, 0.4, -0.0595); g.add(slot);
    var scroll = K.mesh(K.G.revolve([[0, 0], [0.1, 0], [0.11, 0.012], [0.11, 0.075], [0.1, 0.085], [0, 0.085]], 32), hvac); scroll.position.set(0.1, 0.265, -0.2); g.add(scroll);
    var motor = K.mesh(K.G.revolve([[0, 0], [0.04, 0], [0.045, 0.006], [0.045, 0.03], [0, 0.03]], 24), 'plasticGrey'); motor.position.set(0.1, 0.237, -0.2); g.add(motor);
    var plug = K.mesh(K.G.rbox(0.03, 0.018, 0.022, 0.004), 'plasticGrey'); plug.position.set(0.14, 0.24, -0.17); g.add(plug);
    var loom = K.mesh(K.G.tube([[0.15, 0.24, -0.16], [0.22, 0.27, -0.1], [0.32, 0.36, -0.12], [0.4, 0.5, -0.2]], 0.005, false, 24, 8), 'rubber'); g.add(loom);
    var duct = K.mesh(K.G.rbox(0.2, 0.2, 0.16, 0.03), hvac); duct.position.set(-0.2, 0.42, -0.24); g.add(duct);
    // glovebox: door panel + bin, hinged at its lower edge (origin)
    var door = new THREE.Group();
    var dm = K.mesh(K.G.rbox(0.495, 0.185, 0.022, 0.012), trim); dm.position.y = 0.0975; door.add(dm);
    var bin = K.mesh(frameGeo(K, 0.44, 0.2, 0.004, 0.15, 0.02), 'plasticBlack'); bin.rotation.x = PI / 2; bin.position.set(0, 0.012, -0.012); bin.geometry.translate(0, 0, 0);
    bin.rotation.set(0, 0, 0); bin.geometry.rotateX(PI / 2); bin.geometry.translate(0, 0.09, -0.11); bin.position.set(0, 0.0, 0); door.add(bin);
    var binBack = K.mesh(K.G.box(0.43, 0.15, 0.004), 'plasticBlack'); binBack.position.set(0, 0.09, -0.21); door.add(binBack);
    var handle = K.mesh(K.G.rbox(0.09, 0.022, 0.01, 0.004), 'plasticGrey'); handle.position.set(0, 0.165, 0.014); door.add(handle);
    var recess = K.mesh(K.G.rbox(0.1, 0.03, 0.004, 0.006), 'blackOxide'); recess.position.set(0, 0.165, 0.0105); door.add(recess);
    [-1, 1].forEach(function (sd) { var stop = K.mesh(K.G.cylX(0.006, 0.014, 10), 'plasticGrey'); stop.position.set(sd * 0.226, 0.12, -0.19); door.add(stop); });
    door.position.set(0, 0.445, 0.17); g.add(door);
    var strap = K.mesh(K.G.tube([[0.3, 0.6, 0.1], [0.31, 0.55, 0.14], [0.3, 0.5, 0.16]], 0.0025, false, 12, 6), 'rubber'); g.add(strap);
    // filter slot cover with latch tab
    var cover = new THREE.Group();
    var cv = K.mesh(K.G.rbox(0.3, 0.05, 0.012, 0.004), 'plasticGrey'); cover.add(cv);
    var latch = K.mesh(K.G.rbox(0.03, 0.012, 0.008, 0.002), mat(K, 'latch', function () { return K.M.clone('plasticGrey', { color: 0x9aa0a8 }); })); latch.position.set(0.11, 0, 0.009); cover.add(latch);
    var arrowP = K.FX.canvasPanel(0.09, 0.024, function (x, W, H) { x.fillStyle = '#5d636b'; x.fillRect(0, 0, W, H); x.fillStyle = '#e8eaed'; x.font = 'bold ' + Math.round(H * 0.6) + 'px sans-serif'; x.textBaseline = 'middle'; x.fillText('FILTER', W * 0.08, H * 0.55); }, { px: 256 });
    arrowP.position.set(-0.06, 0, 0.0065); cover.add(arrowP);
    cover.position.set(0.05, 0.4, -0.05); g.add(cover);
    g.userData = { door: door, cover: cover, housing: hous };
    return g;
  }

  R('filters.cabinAccess', {
    duration: 7, camera: { pos: [0.45, 0.18, 0.85], target: [0.05, 0.4, -0.05], fov: 38 }, shadow: 1.2, thumbT: 5, ground: false,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var d = dashRig(K); root.add(d);
      var u = d.userData;
      return {
        root: root,
        update: function (t) {
          var open = T.seg(t, 0.6, 1.8), drop = T.seg(t, 2.2, 3.4);
          u.door.rotation.x = open * 0.5 + drop * 0.9;
          var cov = T.seg(t, 4, 5.2);
          u.cover.position.set(0.05, 0.4 - cov * 0.2, -0.05 + cov * 0.25);
        },
        labels: [
          { text: V('zarážky přihrádky stisknout k sobě', 'squeeze the glovebox stops inwards'), at: [0.25, 0.42, 0.18], show: [1.6, 3.6], level: 'accent' },
          { text: V('kryt filtru', 'filter cover'), at: [0.05, 0.44, -0.02], show: [3.6, 7], level: 'accent' }
        ],
        captions: [
          { text: V('Vyprázdněte přihrádku, otevřete ji a uvolněte zarážky – spustí se níž', 'Empty the glovebox, open it and release the stops – it drops lower') },
          { text: V('Postup se liší podle vozu (někdy šrouby nebo kryt pod stěrači) – ověřte', 'The procedure differs per car (sometimes screws or a cover under the cowl) – verify'), level: 'info', show: [3, 7] }
        ]
      };
    }
  });

  R('filters.cabinSwap', {
    duration: 8, camera: { pos: [0.45, 0.12, 0.8], target: [0.05, 0.36, -0.05], fov: 38 }, shadow: 1.2, thumbT: 3, ground: false,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var d = dashRig(K); root.add(d);
      d.userData.door.rotation.x = 1.4; d.userData.cover.visible = false;
      var oldF = panelFilter(K, 0.25, 0.2, 0.03, true, true); root.add(oldF);
      var newF = panelFilter(K, 0.25, 0.2, 0.03, false, true); root.add(newF);
      var arrow = K.FX.arrow([0.25, 0.42, -0.2], [0.25, 0.3, -0.2], 0x3e8ed0, 0.01); root.add(arrow);
      return {
        root: root,
        update: function (t) {
          var out = T.seg(t, 0.4, 2.0);
          oldF.position.set(0.05, 0.385 - Math.max(0, out - 0.55) * 0.3, -0.2 + out * 0.42); oldF.rotation.x = Math.max(0, out - 0.55) * 0.9; oldF.visible = t < 2.6;
          var inK = T.seg(t, 3.4, 5.2);
          newF.position.set(0.05, 0.385 - Math.max(0, 0.45 - inK) * 0.3, 0.22 - inK * 0.42); newF.rotation.x = Math.max(0, 0.45 - inK) * 0.9; newF.visible = t > 3.0;
          arrow.visible = t > 5.2;
        },
        labels: [
          { text: V('šipka „AIR FLOW“ ve směru proudění', '"AIR FLOW" arrow in the flow direction'), at: [0.25, 0.46, -0.2], show: [5.2, 8], level: 'accent' },
          { text: V('starý: listí, prach, zápach', 'old: leaves, dust, smell'), at: function () { return oldF.position.clone().add(new THREE.Vector3(0, 0.08, 0)); }, show: [1, 2.6], level: 'danger' }
        ],
        captions: [
          { text: V('Starý filtr vytahujte pomalu, nečistoty padají – vysajte šachtu', 'Pull the old filter out slowly, debris falls – vacuum the housing') },
          { text: V('Nový filtr správnou stranou (šipka proudění). Uhlíkový filtr lépe zachytí pachy', 'New filter the right way round (flow arrow). An activated-carbon filter also traps smells'), level: 'info', show: [3, 8] }
        ]
      };
    }
  });

  R('filters.test', {
    duration: 6, camera: { pos: [0.0, 0.7, 1.2], target: [0, 0.6, 0], fov: 34 }, shadow: 1.2, thumbT: 3, ground: false,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var dash = K.mesh(K.G.rbox(1.3, 0.16, 0.45, 0.06), 'plasticTex'); dash.position.set(0, 0.72, -0.22); root.add(dash);
      var fascia = K.mesh(K.G.rbox(1.3, 0.14, 0.06, 0.02), 'plasticGrey'); fascia.position.set(0, 0.64, -0.025); root.add(fascia);
      var lower = K.mesh(K.G.rbox(1.3, 0.2, 0.3, 0.04), 'plasticTex'); lower.position.set(0, 0.47, -0.16); root.add(lower);
      var gb = K.mesh(K.G.rbox(0.42, 0.15, 0.012, 0.01), 'plasticTex'); gb.position.set(0.38, 0.47, -0.006); root.add(gb);
      var gbH = K.mesh(K.G.rbox(0.08, 0.018, 0.008, 0.003), 'plasticGrey'); gbH.position.set(0.38, 0.525, 0.002); root.add(gbH);
      // centre stack: display + three HVAC dials (fan dial turned up)
      var stack = K.mesh(K.G.rbox(0.26, 0.3, 0.03, 0.012), 'blackGloss'); stack.position.set(0, 0.53, 0.0); root.add(stack);
      var scr = K.FX.canvasPanel(0.2, 0.09, function (x, W, H) { x.fillStyle = '#0d1a24'; x.fillRect(0, 0, W, H); x.fillStyle = '#7cc4ff'; x.font = 'bold ' + Math.round(H * 0.42) + 'px sans-serif'; x.textBaseline = 'middle'; x.fillText('FAN  \u25ae\u25ae\u25ae\u25ae', W * 0.08, H * 0.52); }, { px: 256 });
      scr.position.set(0, 0.6, 0.0165); root.add(scr);
      [-0.08, 0, 0.08].forEach(function (x, i) {
        var dial = K.mesh(K.G.revolve([[0, 0], [0.024, 0], [0.022, 0.016], [0.018, 0.018], [0, 0.018]], 24), 'plasticGrey'); dial.rotation.x = PI / 2; dial.position.set(x, 0.47, 0.016); root.add(dial);
        var mark = K.mesh(K.G.box(0.003, 0.014, 0.002), 'plasticWhite'); mark.position.set(x + (i === 1 ? 0.012 : -0.006), 0.478, 0.035); mark.rotation.z = i === 1 ? -0.9 : 0.4; root.add(mark);
      });
      var vents = [-0.5, -0.19, 0.19, 0.5].map(function (x) { var v = vent(K, 0.14, 0.065); v.position.set(x, 0.65, 0.005); root.add(v); return v; });
      var parts = [];
      for (var i = 0; i < 30; i++) {
        var p = K.mesh(K.G.sphere(0.006, 6), K.M.clone('water', { opacity: 0.5 })); p.userData.o = i / 30; p.userData.v = i % 4; root.add(p); parts.push(p);
      }
      return {
        root: root,
        update: function (t) {
          parts.forEach(function (p) {
            var k = (t * 0.9 + p.userData.o * 3) % 1, v = vents[p.userData.v].position;
            p.position.set(v.x + Math.sin(p.userData.o * 50) * 0.03, v.y + Math.cos(p.userData.o * 40) * 0.02, 0.02 + k * 0.6);
            p.visible = t > 0.6;
          });
        },
        captions: [
          { text: V('Zapněte ventilátor na všechny stupně – proud vzduchu silný, bez pachu a pískání', 'Run the fan on all speeds – strong airflow, no smell or whistling') },
          { text: V('Slabý proud i s novým filtrem? Zkontrolujte nasávání pod stěrači (listí)', 'Weak airflow even with a new filter? Check the cowl intake (leaves)'), level: 'info', show: [3, 6] }
        ]
      };
    }
  });
})(window.STU);
