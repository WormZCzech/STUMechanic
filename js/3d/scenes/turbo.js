/* 3D scenes: turbocharger diagnosis and replacement. Uses S.n5 helpers. */
(function (S) {
  'use strict';
  if (!window.THREE || !S.scene3d) return;
  var THREE = window.THREE, R = S.scene3d.register, PI = Math.PI;
  var V = function (cs, en) { return { cs: cs, en: en }; };
  var TOOL = { 'generic': 'OBD', 'mb-cl500-c216': 'XENTRY', 'volvo-xc60-b4': 'VIDA', 'skoda-octavia-rs-tdi': 'VCDS', 'toyota-gr-yaris': 'Techstream', 'citroen-jumper-22hdi': 'Diagbox' };

  /** Radial turbo wheel (compressor or turbine), axis X, inducer facing +X (dir = 1) or -X (dir = -1).
   *  Real geometry: curved hub + thin back-swept blades between the hub line and the shroud line.
   *  o { rHub, rTip (blade tip radius at the nose), rOut (max radius), len, n, splitter, mat, sweep, damaged } */
  function wheel(K, o) {
    var g = new THREE.Group(), dir = o.dir || 1, len = o.len, n = o.n, M = 14;
    function hub(sv) { return [o.rHub + (o.rOut * 0.94 - o.rHub) * Math.pow(sv, 2.3), (len / 2 - sv * len * 0.86)]; }   // [r, x]
    function tip(sv) { return [o.rTip + (o.rOut - o.rTip) * Math.pow(sv, 1.7), (len / 2 - sv * len * 0.6)]; }
    var prof = [[0.0035, len / 2 + 0.004], [o.rHub * 0.9, len / 2 + 0.002]];
    for (var i = 0; i <= 12; i++) { var h = hub(i / 12); prof.push([h[0], h[1]]); }
    prof.push([o.rOut * 0.97, hub(1)[1] - 0.0015], [o.rOut * 0.6, hub(1)[1] - 0.004], [0.006, hub(1)[1] - 0.004]);
    var hubM = K.mesh(K.G.lathe(prof.map(function (q) { return [q[0], q[1] * dir]; }), 40), o.mat); hubM.rotation.z = -PI / 2; g.add(hubM);
    var pos = [], idx = [];
    for (var bI = 0; bI < n * (o.splitter ? 2 : 1); bI++) {
      var split = o.splitter && (bI % 2 === 1), s0 = split ? 0.38 : 0, th0 = bI / (n * (o.splitter ? 2 : 1)) * PI * 2, base = pos.length / 3;
      for (var k = 0; k <= M; k++) {
        var sv = s0 + (1 - s0) * k / M, hh = hub(sv), tt = tip(sv);
        if (o.damaged && bI === 2 && sv < 0.55) tt = [hh[0] + (tt[0] - hh[0]) * (0.35 + 0.5 * sv), tt[1]];
        var th = th0 + (o.sweep || 0.9) * sv, thT = th + 0.16 * (1 - sv);
        pos.push(hh[1] * dir, hh[0] * 0.98 * Math.cos(th), hh[0] * 0.98 * Math.sin(th));
        pos.push(tt[1] * dir, tt[0] * Math.cos(thT), tt[0] * Math.sin(thT));
        if (k < M) idx.push(base + k * 2, base + k * 2 + 1, base + k * 2 + 2, base + k * 2 + 1, base + k * 2 + 3, base + k * 2 + 2);
      }
    }
    var bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setIndex(idx); bg.computeVertexNormals();
    var bm = (typeof o.mat === 'string' ? K.M[o.mat] : o.mat).clone(); bm.side = THREE.DoubleSide;
    g.add(new THREE.Mesh(bg, bm));
    return g;
  }

  /** Scroll (volute) of a turbo housing around the X axis: a tube whose radius grows around the wheel and leaves
   *  tangentially. o { R0, R1 (centre-line radius start/end), r0, r1 (tube radius), a0, a1 (rad), out (tangent length), seg } */
  function volute(K, o, mat) {
    var N = o.seg || 56, Mr = 18, pos = [], nrm = [], idx = [], extra = 8;
    function ring(c, er, r) {
      for (var j = 0; j <= Mr; j++) {
        var ph = j / Mr * PI * 2, cy = Math.cos(ph), sx = Math.sin(ph);
        var nx = sx, ny = er[1] * cy, nz = er[2] * cy;
        pos.push(c[0] + nx * r, c[1] + ny * r, c[2] + nz * r); nrm.push(nx, ny, nz);
      }
    }
    for (var i = 0; i <= N + extra; i++) {
      var k = Math.min(1, i / N), th = o.a0 + (o.a1 - o.a0) * k, R = o.R0 + (o.R1 - o.R0) * k, r = o.r0 + (o.r1 - o.r0) * Math.pow(k, 0.8);
      var er = [0, Math.cos(th), Math.sin(th)], c = [0, er[1] * R, er[2] * R];
      if (i === 0) r *= 0.05;
      if (i > N) { var d = (i - N) / extra * o.out; c = [0, c[1] - Math.sin(th) * d, c[2] + Math.cos(th) * d]; }
      ring(c, er, r);
    }
    for (var a = 0; a < N + extra; a++) for (var j2 = 0; j2 < Mr; j2++) {
      var p0 = a * (Mr + 1) + j2, p1 = p0 + 1, p2 = p0 + Mr + 1, p3 = p2 + 1;
      idx.push(p0, p2, p1, p1, p2, p3);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
    var th1 = o.a1, R1 = o.R1;
    var end = new THREE.Vector3(0, Math.cos(th1) * R1 - Math.sin(th1) * o.out, Math.sin(th1) * R1 + Math.cos(th1) * o.out);
    var dirV = new THREE.Vector3(0, -Math.sin(th1), Math.cos(th1));
    return { mesh: new THREE.Mesh(g, mat), end: end, dir: dirV };
  }
  function ringX(K, pts, mat, seg) { var m = K.mesh(K.G.revolve(pts, seg || 40), mat); m.rotation.z = -PI / 2; return m; }  // profile [r, x] around X

  /** Turbocharger, shaft axis = X (compressor at +X, turbine at -X). Housings are see-through unless opts.solid. */
  function turbo(K, opts) {
    opts = opts || {};
    var H = S.n5, g = new THREE.Group(), solid = !!opts.solid;
    function shell(name, over, op) {
      var m = K.M.clone(name, Object.assign({ side: THREE.DoubleSide }, over || {}));
      if (!solid) { m.transparent = true; m.opacity = op; m.depthWrite = false; }
      return m;
    }
    var alu = shell('aluCast', { color: 0xbfc4ca }, 0.3), iron = shell('castIron', { color: 0x6e5a4e }, 0.36);
    // --- centre housing (CHRA): bearing housing with flanges, oil feed boss on top, drain flange below
    g.add(ringX(K, [[0, -0.034], [0.047, -0.034], [0.047, -0.027], [0.033, -0.021], [0.029, -0.012], [0.029, 0.012], [0.036, 0.02], [0.052, 0.022], [0.052, 0.03], [0, 0.03]], 'castIron'));
    var boss = K.mesh(K.G.cyl(0.011, 0.014, 20), 'castIron'); boss.position.set(0, 0.033, 0); g.add(boss);
    var dfl = K.mesh(K.G.rbox(0.05, 0.008, 0.026, 0.003), 'castIron'); dfl.position.set(0, -0.034, 0); g.add(dfl);
    [-1, 1].forEach(function (sd) { var b = K.mesh(K.G.hex(0.0045, 0.004), 'zinc'); b.position.set(sd * 0.018, -0.04, 0); g.add(b); });
    for (var cb = 0; cb < 6; cb++) { var ca = cb / 6 * PI * 2 + 0.4; var bolt = K.mesh(K.G.hex(0.0042, 0.004), 'zinc'); bolt.rotation.z = PI / 2; bolt.position.set(0.032, Math.cos(ca) * 0.044, Math.sin(ca) * 0.044); g.add(bolt); }
    // --- compressor housing (cast aluminium): back plate, scroll, inlet with hose bead, discharge with bead
    var cx = 0.072;
    var back = ringX(K, [[0, 0.03], [0.074, 0.03], [0.076, 0.036], [0.05, 0.04], [0, 0.04]], alu); g.add(back);
    var cv = volute(K, { R0: 0.058, R1: 0.068, r0: 0.01, r1: 0.024, a0: PI * 0.45, a1: PI * 0.45 + PI * 1.92, out: 0.075 }, alu); cv.mesh.position.x = cx - 0.006; g.add(cv.mesh);
    var face = ringX(K, [[0.05, cx - 0.03], [0.058, cx - 0.004], [0.05, cx + 0.012], [0.04, cx + 0.02], [0.036, cx + 0.03], [0.036, cx + 0.058], [0.0385, cx + 0.06], [0.0385, cx + 0.064], [0.036, cx + 0.066], [0.032, cx + 0.066], [0.031, cx + 0.03]], alu, 44); g.add(face);
    var bead = K.mesh(K.G.torus(0.0245, 0.0022, PI * 2, 24), alu); bead.position.copy(cv.end).add(new THREE.Vector3(cx - 0.006, 0, 0)).addScaledVector(cv.dir, -0.008);
    bead.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), cv.dir); g.add(bead);
    // --- turbine housing (heat-tinted cast iron): scroll, inlet flange with studs, outlet with V-band flange
    var tx = -0.07;
    var tv = volute(K, { R0: 0.054, R1: 0.066, r0: 0.012, r1: 0.027, a0: -PI * 0.35, a1: -PI * 0.35 + PI * 1.9, out: 0.05 }, iron); tv.mesh.position.x = tx; g.add(tv.mesh);
    g.add(ringX(K, [[0.047, -0.034], [0.056, tx + 0.012], [0.05, tx - 0.02], [0.04, tx - 0.03], [0.036, tx - 0.05], [0.046, tx - 0.05], [0.046, tx - 0.056], [0.031, tx - 0.056], [0.031, tx - 0.03], [0.04, tx - 0.012]], iron, 44));
    var fl = new THREE.Group();
    fl.add(K.mesh(K.G.rbox(0.078, 0.09, 0.012, 0.004), solid ? 'castIron' : iron));
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
      var st = K.mesh(K.G.cylZ(0.004, 0.022, 10), 'steelDark'); st.position.set(c[0] * 0.03, c[1] * 0.036, 0.012); fl.add(st);
      var nt = K.mesh(K.G.hex(0.0062, 0.006), 'copper'); nt.rotation.x = PI / 2; nt.position.set(c[0] * 0.03, c[1] * 0.036, 0.011); fl.add(nt);
    });
    fl.position.copy(tv.end).add(new THREE.Vector3(tx, 0, 0)); fl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tv.dir); g.add(fl);
    // --- rotating group
    var cw = wheel(K, { rHub: 0.009, rTip: 0.031, rOut: 0.046, len: 0.044, n: 6, splitter: true, mat: 'alu', sweep: 0.85, damaged: opts.damaged, dir: 1 }); cw.position.x = 0.075; g.add(cw);
    var tw = wheel(K, { rHub: 0.01, rTip: 0.029, rOut: 0.043, len: 0.04, n: 10, mat: K.M.clone('steelDark', { color: 0x5d4c40, roughness: 0.5 }), sweep: -0.5, dir: -1 }); tw.position.x = -0.07; g.add(tw);
    var shaft = K.mesh(K.G.cylX(0.005, 0.17, 14), 'steel'); g.add(shaft);
    var nut = K.mesh(K.G.hex(0.0062, 0.007), 'steel'); nut.rotation.z = PI / 2; nut.position.x = 0.105; g.add(nut);
    // --- oil feed (steel pipe + banjo) and gravity drain (large pipe with flange)
    var feed = H.pipe(K, [[0, 0.04, 0], [0, 0.1, 0], [0.05, 0.18, -0.05], [0.15, 0.22, -0.1]], 0.004, 'steel'); g.add(feed);
    var banjo = new THREE.Group();
    banjo.add(K.mesh(K.G.cyl(0.0095, 0.009, 18), 'zinc'));
    var bh = K.mesh(K.G.hex(0.0075, 0.006), 'zinc'); bh.position.y = 0.0075; banjo.add(bh);
    banjo.position.set(0, 0.046, 0); g.add(banjo);
    var drain = new THREE.Group();
    drain.add(H.pipe(K, [[0, -0.04, 0], [0, -0.1, 0], [0.02, -0.2, 0.02]], 0.0095, 'steelDark'));
    var dh = H.pipe(K, [[0.008, -0.14, 0.008], [0.02, -0.2, 0.02]], 0.0125, 'rubber'); drain.add(dh);
    var dc = K.mesh(K.G.torus(0.013, 0.0018, PI * 2, 16), 'steel'); dc.position.set(0.01, -0.15, 0.01); dc.rotation.x = PI / 2; drain.add(dc);
    g.add(drain);
    // --- actuator (vacuum can on a bracket, rod to the lever on the turbine housing)
    var act = new THREE.Group();
    var can = K.mesh(K.G.revolve([[0, -0.016], [0.02, -0.016], [0.027, -0.006], [0.029, -0.002], [0.029, 0.002], [0.027, 0.006], [0.02, 0.018], [0.008, 0.02], [0, 0.02]], 28), K.M.clone('zinc', { color: 0xb9b08a })); can.rotation.z = PI / 2; act.add(can);
    var nip = K.mesh(K.G.cylX(0.0028, 0.014, 10), 'brass'); nip.position.set(0.026, 0.006, 0); act.add(nip);
    var rod = K.mesh(K.G.cylX(0.0022, 0.075, 8), 'steel'); rod.position.set(-0.052, 0, 0); act.add(rod);
    var lever = K.mesh(K.G.rbox(0.008, 0.03, 0.005, 0.002), 'steelDark'); lever.position.set(-0.09, -0.012, 0); act.add(lever);
    var brk = K.mesh(K.G.rbox(0.05, 0.004, 0.03, 0.0015), 'steelDark'); brk.position.set(0.0, -0.03, -0.012); act.add(brk);
    act.position.set(0.015, 0.075, 0.078); g.add(act);
    g.userData = { cw: cw, tw: tw, feed: feed, drain: drain, banjo: banjo, nut: nut, vgt: opts.vgt ? act : null };
    return g;
  }
  var VGT = function (v) { return v === 'skoda-octavia-rs-tdi' || v === 'citroen-jumper-22hdi' || v === 'generic'; };
  var CAM = { pos: [0.28, 0.22, 0.38], target: [0, 0.02, 0], fov: 34 };

  function onStand(ctx, K, opts) {
    var root = new THREE.Group();
    root.add(S.n5.bench(K, 0.8, 0.5));
    var t = turbo(K, Object.assign({ vgt: VGT(ctx.vehicle) }, opts || {})); t.position.y = 0.22; root.add(t);
    // bench fixture: base plate, post and a cradle under the centre housing
    var base = K.mesh(K.G.rbox(0.16, 0.012, 0.12, 0.004), 'steelDark'); base.position.set(0, 0.006, -0.03); root.add(base);
    var post = K.mesh(K.G.rbox(0.022, 0.17, 0.022, 0.004), 'blackOxide'); post.position.set(0, 0.095, -0.07); root.add(post);
    var arm = K.mesh(K.G.rbox(0.022, 0.014, 0.06, 0.004), 'blackOxide'); arm.position.set(0, 0.176, -0.045); root.add(arm);
    var cradle = K.mesh(K.G.sector(0.03, 0.038, PI * 1.05, PI * 1.95, 0.02, 0.002), 'blackOxide'); cradle.rotation.y = PI / 2; cradle.position.set(0, 0.22, 0); root.add(cradle);
    [-1, 1].forEach(function (sd) { var bb = K.mesh(K.G.hex(0.006, 0.005), 'zinc'); bb.position.set(sd * 0.06, 0.0145, 0.01); root.add(bb); });
    return { root: root, t: t, u: t.userData };
  }
  var CAM2 = { pos: [0.32, 0.36, 0.45], target: [0, 0.22, 0], fov: 34 };

  R('turbo.overview', {
    duration: 8, camera: CAM2, shadow: 0.6, thumbT: 2,
    build: function (ctx, K) {
      var H = S.n5, s = onStand(ctx, K);
      var oil = H.flow(K, [[0.15, 0.44, -0.1], [0.05, 0.4, -0.05], [0, 0.32, 0], [0, 0.26, 0]], 'oil', 10, 0.005); s.root.add(oil.group);
      var air = H.flow(K, [[0.25, 0.22, 0], [0.12, 0.22, 0], [0.07, 0.27, 0.03], [0.07, 0.32, 0.13]], K.M.clone('hiInfo', { transparent: true, opacity: 0.6 }), 10, 0.006); s.root.add(air.group);
      return {
        root: s.root,
        update: function (t) { s.u.cw.rotation.x = t * 40; s.u.tw.rotation.x = t * 40; oil.update(t, true, 0.35); air.update(t, true, 0.6); },
        labels: [
          { text: V('kompresor (studená strana)', 'compressor (cold side)'), at: [0.1, 0.3, 0], level: 'accent' },
          { text: V('turbína (horká strana)', 'turbine (hot side)'), at: [-0.08, 0.3, 0] },
          { text: V('přívod oleje', 'oil feed'), at: [0.05, 0.42, -0.05] },
          { text: V('zpětný odvod oleje', 'oil drain'), at: [0.02, 0.06, 0.02] }
        ],
        captions: [
          { text: V('Spaliny roztočí turbínu, ta na hřídeli pohání kompresor (až ~200 000 ot/min)', 'Exhaust spins the turbine, which drives the compressor on one shaft (up to ~200,000 rpm)') },
          { text: V('Ložiska mazána jen tlakovým olejem – bez oleje zničená za sekundy', 'Bearings live on pressurised oil only – without oil they die in seconds'), show: [3, 8], level: 'warning' }
        ]
      };
    }
  });

  R('turbo.causes', {
    duration: 9, camera: CAM2, shadow: 0.6, thumbT: 2,
    build: function (ctx, K) {
      var s = onStand(ctx, K, { damaged: true });
      var gFeed = K.FX.glow(s.u.feed, 0xe5484d), gDrain = K.FX.glow(s.u.drain, 0xe5484d), gW = K.FX.glow(s.u.cw, 0xe5484d);
      return {
        root: s.root,
        update: function (t) {
          s.u.cw.rotation.x = t * 3; s.u.tw.rotation.x = t * 3;
          var ph = Math.floor(t / 3);
          gFeed(ph === 0 ? 0.8 : 0); gDrain(ph === 1 ? 0.8 : 0); gW(ph === 2 ? 0.8 : 0);
        },
        captions: [
          { text: V('1) Nedostatek / špína v oleji: ucpaný přívod, starý olej, olejový kal', '1) Oil starvation / dirty oil: blocked feed, old oil, sludge'), show: [0, 3], level: 'danger' },
          { text: V('2) Ucpaný odvod nebo odvětrání klikové skříně → olej tlačen do sání/výfuku', '2) Blocked drain or crankcase breather → oil pushed into intake/exhaust'), show: [3, 6], level: 'danger' },
          { text: V('3) Cizí těleso (úlomek, matka, kousek filtru) → poškozené lopatky', '3) Foreign object (debris, nut, filter piece) → damaged blades'), show: [6, 9], level: 'danger' }
        ]
      };
    }
  });

  R('turbo.play', {
    duration: 7, camera: { pos: [0.34, 0.34, 0.42], target: [0.07, 0.22, 0], fov: 34 }, shadow: 0.5, thumbT: 3,
    build: function (ctx, K) {
      var T = K.T, s = onStand(ctx, K, { solid: true });
      var hand = K.P.glove(); hand.scale.setScalar(0.55); hand.rotation.set(0, -PI / 2, -PI / 2); s.root.add(hand);
      var ax = K.FX.arrow([0.15, 0.27, 0.05], [0.12, 0.27, 0.05], 0xf5a524, 0.004); s.root.add(ax);
      var rad = K.FX.arrow([0.13, 0.25, 0.06], [0.13, 0.28, 0.06], 0x3e8ed0, 0.004); s.root.add(rad);
      return {
        root: s.root,
        update: function (t) {
          var w = Math.sin(t * 6) * (t < 3.5 ? 1 : 0), r = Math.sin(t * 6) * (t >= 3.5 ? 1 : 0);
          s.u.cw.position.set(0.075 + w * 0.0015, 0.0 + r * 0.0012, 0);
          hand.position.set(0.17 + w * 0.004, 0.24 + r * 0.003, 0.03);
          ax.visible = t < 3.5; rad.visible = t >= 3.5;
        },
        labels: [{ text: V('lopatky nesmí drhnout o skříň', 'blades must not touch the housing'), at: [0.08, 0.3, 0.04], level: 'danger', show: [3.5, 7] }],
        captions: [
          { text: V('Studený motor, sací hadice dolů: axiální vůle (tam-zpět) téměř nulová', 'Cold engine, intake hose off: axial play (in-out) almost zero'), show: [0, 3.5] },
          { text: V('Malá radiální vůle je normální – kontakt lopatek se skříní NE', 'A little radial play is normal – blades touching the housing is NOT'), show: [3.5, 7] }
        ]
      };
    }
  });

  R('turbo.oil', {
    duration: 7, camera: { pos: [0.35, 0.32, 0.4], target: [0.12, 0.2, 0], fov: 34 }, shadow: 0.6, thumbT: 3,
    build: function (ctx, K) {
      var H = S.n5, s = onStand(ctx, K, { solid: true });
      var hose = H.pipe(K, [[0.2, 0.22, 0], [0.28, 0.22, 0], [0.33, 0.25, 0]], 0.035, K.M.clone('rubber', { side: THREE.DoubleSide })); s.root.add(hose);
      var film = K.mesh(K.G.cylX(0.032, 0.09, 24), K.M.clone('oil', { color: 0x6b4a10, opacity: 0.85 })); film.position.set(0.24, 0.205, 0); film.scale.set(1, 0.3, 1); s.root.add(film);
      var smoke = K.FX.puff(0x9fb6d8, 14, 0.06, 0.25); smoke.group.position.set(-0.12, 0.2, 0.06); s.root.add(smoke.group);
      return {
        root: s.root,
        update: function (t) { smoke.update(t, t > 3); },
        labels: [{ text: V('olej v sání / intercooleru', 'oil in the intake / intercooler'), at: [0.24, 0.27, 0.02], level: 'accent' }],
        captions: [
          { text: V('Trocha olejové mlhy v sání je normální (odvětrání), louže oleje NE', 'A light oil mist in the intake is normal (breather), puddles of oil are NOT') },
          { text: V('Modrý kouř, rostoucí spotřeba oleje = podezření na turbo nebo odvětrání', 'Blue smoke, rising oil use = suspect the turbo or the breather'), show: [3, 7], level: 'warning' }
        ]
      };
    }
  });

  R('turbo.boostLeak', {
    duration: 8, camera: { pos: [0.42, 0.52, 0.95], target: [-0.03, 0.15, 0], fov: 34 }, shadow: 0.9, thumbT: 5,
    build: function (ctx, K) {
      var H = S.n5, T = K.T, root = new THREE.Group();
      root.add(H.bench(K, 1.1, 0.6));
      // intercooler: finned aluminium core between two cast end tanks, on rubber feet
      var ic = new THREE.Group();
      ic.add(K.mesh(K.G.rbox(0.3, 0.15, 0.04, 0.004), K.M.clone('alu', { color: 0x9aa0a8, roughness: 0.6 })));
      var finG = K.G.box(0.0012, 0.146, 0.042, 0), finM = K.M.clone('alu', { color: 0xd4d8dd });
      for (var fi = 0; fi < 46; fi++) { var fin = new THREE.Mesh(finG, finM); fin.position.x = -0.146 + fi * 0.0065; ic.add(fin); }
      for (var ti = 0; ti < 7; ti++) { var tube = K.mesh(K.G.box(0.3, 0.004, 0.044, 0.001), 'alu'); tube.position.y = -0.066 + ti * 0.022; ic.add(tube); }
      [-1, 1].forEach(function (sd) {
        var tank = K.mesh(K.G.rbox(0.045, 0.16, 0.055, 0.014), 'aluCast'); tank.position.x = sd * 0.172; ic.add(tank);
        var stub = K.mesh(K.G.cylZ(0.028, 0.05, 24), 'aluCast'); stub.position.set(sd * 0.172, 0.04, 0.045); ic.add(stub);
        var bd = K.mesh(K.G.torus(0.0285, 0.0025, PI * 2, 24), 'aluCast'); bd.position.set(sd * 0.172, 0.04, 0.066); ic.add(bd);
        var foot = K.mesh(K.G.rbox(0.04, 0.02, 0.05, 0.006), 'rubber'); foot.position.set(sd * 0.15, -0.085, 0); ic.add(foot);
      });
      ic.position.set(-0.05, 0.095, -0.14); root.add(ic);
      // boost hose (reinforced silicone) with worm-drive clamps
      var pipe = H.pipe(K, [[-0.4, 0.15, 0], [-0.1, 0.15, 0.05], [0.1, 0.22, 0.05], [0.4, 0.22, 0]], 0.03, K.M.clone('rubber', { color: 0x1c1d21, roughness: 0.6 })); root.add(pipe);
      function wormClamp(x, y, z, ry) {
        var c = new THREE.Group();
        c.add(K.mesh(K.G.torus(0.0315, 0.0016, PI * 2, 28), 'steel'));
        var band = K.mesh(K.G.revolve([[0.031, -0.005], [0.0318, -0.005], [0.0318, 0.005], [0.031, 0.005]], 28), 'steel'); band.rotation.x = PI / 2; c.add(band);
        var hs = K.mesh(K.G.rbox(0.014, 0.01, 0.011, 0.002), 'steel'); hs.position.set(0, 0.036, 0); c.add(hs);
        var sc = K.mesh(K.G.hex(0.004, 0.006), 'zinc'); sc.rotation.z = PI / 2; sc.position.set(0.01, 0.036, 0); c.add(sc);
        c.position.set(x, y, z); c.rotation.y = ry; root.add(c); return c;
      }
      var clamp = wormClamp(0.1, 0.22, 0.05, PI / 2);
      wormClamp(-0.33, 0.15, 0.01, PI / 2 - 0.15); wormClamp(0.34, 0.22, 0.01, PI / 2 + 0.1);
      // smoke / pressure tester: cabinet with handle, gauge, regulator knob and delivery hose with cone adapter
      var machine = new THREE.Group();
      machine.add(K.mesh(K.G.rbox(0.2, 0.13, 0.15, 0.015), 'toolYellow'));
      var fp = K.mesh(K.G.rbox(0.17, 0.1, 0.004, 0.006), 'plasticBlack'); fp.position.set(0, 0, 0.076); machine.add(fp);
      var bez = K.mesh(K.G.revolve([[0, 0], [0.03, 0], [0.032, 0.004], [0.028, 0.008], [0, 0.008]], 28), 'chrome'); bez.rotation.x = PI / 2; bez.position.set(-0.04, 0.012, 0.078); machine.add(bez);
      var knob = K.mesh(K.G.revolve([[0, 0], [0.014, 0], [0.014, 0.012], [0.011, 0.016], [0, 0.016]], 16), 'plasticBlack'); knob.rotation.x = PI / 2; knob.position.set(0.045, 0.012, 0.078); machine.add(knob);
      var hdl = K.mesh(K.G.tube([[-0.06, 0.065, 0], [-0.06, 0.1, 0], [0.06, 0.1, 0], [0.06, 0.065, 0]], 0.007, false, 24, 10), 'plasticBlack'); machine.add(hdl);
      [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) { var ft = K.mesh(K.G.cyl(0.012, 0.008, 12), 'rubber'); ft.position.set(sx * 0.075, -0.069, sz * 0.05); machine.add(ft); }); });
      machine.position.set(-0.42, 0.073, 0.15); root.add(machine);
      root.add(H.pipe(K, [[-0.34, 0.06, 0.2], [-0.3, 0.03, 0.26], [-0.38, 0.02, 0.1], [-0.42, 0.1, 0.03], [-0.415, 0.15, 0.0]], 0.006, 'rubber'));
      var cone = K.mesh(K.G.revolve([[0, 0], [0.034, 0], [0.018, 0.05], [0, 0.05]], 24), 'rubber'); cone.rotation.z = PI / 2; cone.position.set(-0.4, 0.15, 0); root.add(cone);
      var gauge = K.FX.canvasPanel(0.052, 0.052, function (x, W, Hh) {
        x.fillStyle = '#f6f6f2'; x.beginPath(); x.arc(W / 2, Hh / 2, W * 0.49, 0, 7); x.fill();
        x.strokeStyle = '#222'; x.lineWidth = W * 0.012;
        for (var q = 0; q <= 10; q++) { var a2 = PI * 0.75 + q / 10 * PI * 1.5; x.beginPath(); x.moveTo(W / 2 + Math.cos(a2) * W * 0.4, Hh / 2 + Math.sin(a2) * W * 0.4); x.lineTo(W / 2 + Math.cos(a2) * W * 0.46, Hh / 2 + Math.sin(a2) * W * 0.46); x.stroke(); }
        x.fillStyle = '#222'; x.font = 'bold ' + (W * 0.13) + 'px system-ui, Arial'; x.textAlign = 'center'; x.fillText('1.0 bar', W / 2, Hh * 0.8);
        x.strokeStyle = '#c9282d'; x.lineWidth = W * 0.03; var an = PI * 0.75 + 0.5 * PI * 1.5; x.beginPath(); x.moveTo(W / 2, Hh / 2); x.lineTo(W / 2 + Math.cos(an) * W * 0.36, Hh / 2 + Math.sin(an) * W * 0.36); x.stroke();
      }, { px: 256, transparent: true });
      gauge.position.set(-0.46, 0.085, 0.2295); root.add(gauge);
      var smoke = K.FX.puff(0xcccccc, 16, 0.05, 0.18); smoke.group.position.copy(clamp.position); root.add(smoke.group);
      return {
        root: root,
        update: function (t) { smoke.update(t, t > 2.5); },
        labels: [{ text: V('únik u spony!', 'leak at the clamp!'), at: [0.1, 0.32, 0.05], level: 'danger', show: [2.5, 8] }],
        captions: [
          { text: V('Test těsnosti plnicího potrubí: kouřový generátor nebo tlak ~1 bar (dle návodu přístroje)', 'Boost leak test: smoke machine or ~1 bar of pressure (per tester instructions)') },
          { text: V('Prasklá hadice nebo povolená spona = slabý výkon, „pískání“, chyby přeplňování', 'A cracked hose or loose clamp = low power, whistling, boost faults'), show: [3, 8], level: 'info' }
        ]
      };
    }
  });

  R('turbo.rootCause', {
    duration: 8, camera: { pos: [0, 0.3, 0.75], target: [0, 0.25, 0], fov: 32 }, shadow: 0.6, thumbT: 7,
    build: function (ctx, K) {
      var H = S.n5, root = new THREE.Group();
      root.add(H.bench(K, 0.9, 0.5));
      var items = [V('☐ Přívod oleje – průchodný?', '☐ Oil feed – clear?'), V('☐ Odvod oleje – neucpaný, bez ohybu?', '☐ Oil drain – not blocked or kinked?'),
        V('☐ Odvětrání klikové skříně funkční?', '☐ Crankcase breather working?'), V('☐ Vzduchový filtr / sání bez cizích těles?', '☐ Air filter / intake free of debris?'),
        V('☐ DPF / katalyzátor neucpaný?', '☐ DPF / catalyst not blocked?'), V('☐ Olej správný a čerstvý?', '☐ Oil correct and fresh?')];
      var board = K.FX.canvasPanel(0.5, 0.38, function (x, W, Hh, st) {
        x.fillStyle = '#f4f5f7'; x.fillRect(0, 0, W, Hh);
        x.fillStyle = '#1d4f73'; x.fillRect(0, 0, W, Hh * 0.14);
        x.fillStyle = '#fff'; x.font = 'bold ' + Math.round(Hh * 0.075) + 'px system-ui, Arial'; x.textBaseline = 'middle';
        x.fillText(ctx.t(V('Před novým turbem zkontrolujte:', 'Before fitting a new turbo check:')), W * 0.03, Hh * 0.07);
        items.forEach(function (it, i) {
          var txt = ctx.t(it); if (i < st) txt = txt.replace('☐', '☑');
          x.fillStyle = i < st ? '#1f8a56' : '#151a22'; x.font = Math.round(Hh * 0.062) + 'px system-ui, Arial';
          x.fillText(txt, W * 0.04, Hh * (0.24 + i * 0.125));
        });
      }, { px: 768, state: 0 });
      board.position.set(0, 0.26, 0); root.add(board);
      return {
        root: root,
        update: function (t) { board.userData.redraw(Math.min(6, Math.floor(t / 1.1))); },
        captions: [{ text: V('Nové turbo na nevyřešenou příčinu odejde znovu – často do pár set km', 'A new turbo on an unfixed cause fails again – often within a few hundred km'), level: 'danger' }]
      };
    }
  });

  R('turbo.remove', {
    duration: 8, camera: CAM2, shadow: 0.6, thumbT: 5,
    build: function (ctx, K) {
      var T = K.T, s = onStand(ctx, K, { solid: true });
      var rat = K.P.ratchet(0.2, 0.007); rat.position.set(0, 0.29, 0); s.root.add(rat);
      return {
        root: s.root,
        update: function (t) {
          var b = T.seg(t, 0.5, 2.5);
          rat.visible = t < 2.6; rat.rotation.y = -b * PI;
          s.u.banjo.position.y = 0.046 + b * 0.05;
          s.u.feed.position.y = b * 0.05; s.u.feed.position.x = b * 0.03;
          var lift = T.seg(t, 3.5, 6.5);
          s.t.position.set(lift * 0.15, 0.22 + lift * 0.12, 0); s.t.rotation.z = lift * 0.3;
        },
        captions: [
          { text: V('Studený motor! Odpojit přívod/odvod oleje, potrubí, snímače, VGT aktuátor', 'Cold engine! Disconnect oil feed/drain, ducts, sensors, VGT actuator') },
          { text: V('Otevřené otvory hned zaslepit – nic nesmí spadnout do motoru', 'Cap open ports at once – nothing may fall into the engine'), show: [3, 8], level: 'danger' }
        ]
      };
    }
  });

  R('turbo.oilLines', {
    duration: 7, camera: { pos: [0.22, 0.42, 0.32], target: [0.02, 0.28, 0], fov: 34 }, shadow: 0.5, thumbT: 3,
    build: function (ctx, K) {
      var T = K.T, s = onStand(ctx, K, { solid: true });
      var w1 = K.mesh(K.G.torus(0.008, 0.002, PI * 2, 20), 'copper'); w1.rotation.x = PI / 2; s.root.add(w1);
      var w2 = w1.clone(); s.root.add(w2);
      var g1 = K.FX.glow(w1, 0x30a46c), g2 = K.FX.glow(w2, 0x30a46c), gf = K.FX.glow(s.u.feed, 0x30a46c);
      return {
        root: s.root,
        update: function (t) {
          var k = T.seg(t, 0.5, 2.5);
          w1.position.set(0, 0.22 + 0.04 + (1 - k) * 0.06, 0); w2.position.set(0, 0.22 + 0.054 + (1 - k) * 0.08, 0);
          g1(T.pulse(t, 0.3, 4)); g2(T.pulse(t, 0.3, 4)); gf(T.pulse(t, 3.5, 7));
        },
        labels: [{ text: V('nové měděné podložky', 'new copper washers'), at: [0.0, 0.33, 0.02], show: [0.5, 4], level: 'ok' },
          { text: V('nové / vyčištěné olejové vedení', 'new / cleaned oil line'), at: [0.08, 0.42, -0.06], show: [3.5, 7], level: 'ok' }],
        captions: [
          { text: V('Vždy nové podložky, těsnění a ideálně nové olejové vedení (sítka v banjo šroubech!)', 'Always new washers, gaskets and ideally a new oil line (strainers in banjo bolts!)') },
          { text: V('Nepoužívat silikon na olejové spoje – kousky ucpou přívod', 'No silicone sealant on oil joints – bits block the feed'), show: [3.5, 7], level: 'warning' }
        ]
      };
    }
  });

  R('turbo.prime', {
    duration: 8, camera: { pos: [0.25, 0.42, 0.38], target: [0.02, 0.26, 0], fov: 34 }, shadow: 0.5, thumbT: 3,
    build: function (ctx, K) {
      var T = K.T, s = onStand(ctx, K, { solid: true });
      s.u.feed.visible = false;
      var can = K.P.oilCan(0x1f3d6b); can.scale.setScalar(0.5); s.root.add(can);
      var stream = K.FX.stream([0.06, 0.38, 0], [0.02, 0.36, 0], [0, 0.27, 0], 'oil', 0.003); s.root.add(stream.mesh);
      return {
        root: s.root,
        update: function (t) {
          can.position.set(0.04, 0.33, -0.02); can.rotation.z = 1.9;
          stream.set(T.seg(t, 0.5, 1.2) * (1 - T.seg(t, 5, 5.5)));
          s.u.cw.rotation.x = t * 2.5;
        },
        captions: [
          { text: V('Před montáží přívodu nalít čistý olej do otvoru přívodu a rukou protočit hřídel', 'Before fitting the feed pour clean oil into the feed port and turn the shaft by hand') },
          { text: V('První sekundy bez oleje = zadřená ložiska nového turba', 'The first seconds without oil = seized bearings in the new turbo'), show: [3, 8], level: 'danger' }
        ]
      };
    }
  });

  R('turbo.firstStart', {
    duration: 8, camera: { pos: [0.08, 0.32, 0.55], target: [0, 0.18, 0], fov: 32 }, shadow: 0.6, thumbT: 5,
    build: function (ctx, K) {
      var H = S.n5, root = new THREE.Group();
      root.add(H.bench(K, 0.9, 0.6));
      var sc = H.scanner(K, null); sc.group.position.set(0, 0.18, 0); sc.group.rotation.x = -0.35; root.add(sc.group);
      return {
        root: root,
        update: function (t) {
          var ph = t < 4 ? 0 : 1;
          sc.set({ title: ctx.t(V('První start', 'First start')), rows: [
            { t: ctx.t(V('1. Protáčet bez startu (dle příručky)', '1. Crank without starting (per manual)')), r: ph ? '✔' : '…', rc: ph ? '#30a46c' : '#f5a524' },
            { t: ctx.t(V('2. Kontrolka tlaku oleje zhasne', '2. Oil pressure light goes out')), r: ph ? '✔' : '', rc: '#30a46c' },
            { t: ctx.t(V('3. Volnoběh 1–2 min, bez plynu', '3. Idle 1–2 min, no throttle')), r: ph ? '…' : '', rc: '#f5a524' },
            { t: ctx.t(V('4. Kontrola úniků oleje', '4. Check for oil leaks')), r: '' }
          ] });
        },
        captions: [
          { text: V('Natlakovat olej: protáčet startérem bez nastartování (např. bez pojistky čerpadla / vstřiku) – postup dle výrobce', 'Build oil pressure: crank without starting (e.g. fuel pump / injection fuse out) – per manufacturer'), level: 'info' },
          { text: V('Nikdy hned nevytáčet – nejdřív klidný volnoběh', 'Never rev it straight away – idle gently first'), show: [4, 8], level: 'warning' }
        ]
      };
    }
  });

  R('turbo.test', {
    duration: 8, camera: { pos: [0.08, 0.32, 0.55], target: [0, 0.18, 0], fov: 32 }, shadow: 0.6, thumbT: 5,
    build: function (ctx, K) {
      var H = S.n5, root = new THREE.Group();
      root.add(H.bench(K, 0.9, 0.6));
      var sc = H.scanner(K, null); sc.group.position.set(0, 0.18, 0); sc.group.rotation.x = -0.35; root.add(sc.group);
      return {
        root: root,
        update: function (t) {
          var k = Math.min(1, Math.floor(t * 2) / 10);
          sc.set({ title: (TOOL[ctx.vehicle] || 'OBD') + ' · ' + ctx.t(V('plnicí tlak', 'boost')), rows: [
            { t: ctx.t(V('Požadovaný', 'Requested')), r: (1.0 + k).toFixed(2) + ' bar' },
            { t: ctx.t(V('Skutečný', 'Actual')), r: (0.98 + k * 0.99).toFixed(2) + ' bar', rc: '#30a46c' },
            { t: ctx.t(V('Chyby přeplňování', 'Boost faults')), r: '0', rc: '#30a46c' }
          ], big: t > 6 ? 'OK ✔' : null });
        },
        captions: [
          { text: V('Zkušební jízda: požadovaný vs. skutečný plnicí tlak se musí shodovat', 'Test drive: requested vs actual boost must match') },
          { text: V('Prvních ~500 km šetrně, olej zkontrolovat', 'Drive gently for the first ~500 km, check the oil'), show: [4, 8], level: 'info' }
        ]
      };
    }
  });

  R('turbo.na', {
    duration: 7, camera: { pos: [1.1, 1.0, 1.1], target: [0, 0.4, 0], fov: 34 }, shadow: 1.2, thumbT: 3,
    build: function (ctx, K) {
      var H = S.n5, root = new THREE.Group();
      var eng = K.P.engine({ cyl: 4 }); root.add(eng);
      var box = new THREE.Group();
      box.add(K.mesh(K.G.rbox(0.3, 0.07, 0.25, 0.025), 'plasticTex'));
      var lid = K.mesh(K.G.rbox(0.305, 0.055, 0.255, 0.025), 'plasticBlack'); lid.position.y = 0.06; box.add(lid);
      for (var rb = 0; rb < 5; rb++) { var rib = K.mesh(K.G.rbox(0.24, 0.008, 0.012, 0.003), 'plasticBlack'); rib.position.set(0, 0.09, -0.09 + rb * 0.045); box.add(rib); }
      [[-0.15, 0.08], [0.15, 0.08], [-0.15, -0.08], [0.15, -0.08]].forEach(function (c) { var clip = K.mesh(K.G.rbox(0.008, 0.05, 0.022, 0.002), 'steel'); clip.position.set(c[0] * 1.02, 0.03, c[1]); box.add(clip); });
      var snorkel = K.mesh(K.G.rbox(0.12, 0.05, 0.08, 0.015), 'plasticTex'); snorkel.position.set(0.2, 0.0, 0.02); box.add(snorkel);
      box.position.set(0.1, 0.8, 0.35); root.add(box);
      root.add(H.pipe(K, [[0.1, 0.8, 0.22], [0.0, 0.72, 0.3], [-0.1, 0.66, 0.3]], 0.04, 'plasticBlack'));
      var air = H.flow(K, [[0.3, 0.8, 0.35], [0.1, 0.8, 0.3], [0.0, 0.72, 0.3], [-0.2, 0.64, 0.3]], K.M.clone('hiInfo', { transparent: true, opacity: 0.6 }), 10, 0.01); root.add(air.group);
      return {
        root: root,
        update: function (t) { air.update(t, true, 0.4); },
        labels: [{ text: V('vzduch nasáván přímo – bez turba', 'air drawn in directly – no turbo'), at: [0.1, 0.92, 0.35], level: 'accent' }],
        captions: [
          { text: V('Atmosférický motor: žádné turbo – diagnostika výkonu = sání, snímač hmotnosti vzduchu, netěsnosti', 'Naturally aspirated: no turbo – power diagnosis = intake, mass air flow sensor, vacuum leaks') }
        ]
      };
    }
  });

  // naturally aspirated engines: vacuum (intake) leak test re-uses the smoke-test scene with its own captions
  (function () {
    var base = S.scenes['turbo.boostLeak'];
    R('turbo.naCheck', {
      duration: base.duration, camera: base.camera, shadow: base.shadow, thumbT: base.thumbT,
      build: function (ctx, K) {
        var o = base.build(ctx, K);
        o.labels = [{ text: V('falešný vzduch!', 'false air!'), at: [0.1, 0.32, 0.05], level: 'danger', show: [2.5, 8] }];
        o.captions = [
          { text: V('Kouřový test sání: netěsnost za snímačem hmotnosti vzduchu = „falešný vzduch“', 'Intake smoke test: a leak after the mass air flow sensor = "false air"') },
          { text: V('Projeví se kladnými palivovými korekcemi, nerovným volnoběhem a ztrátou výkonu', 'Shows up as positive fuel trims, rough idle and loss of power'), show: [3, 8], level: 'info' }
        ];
        return o;
      }
    });
  })();
})(window.STU);
