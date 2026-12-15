/* 3D scenes: wipers & washers – service position, lifting arms, blade change, fluid, nozzles, test. */
(function (S) {
  'use strict';
  if (!window.THREE || !S.scene3d) return;
  var THREE = window.THREE, R = S.scene3d.register, PI = Math.PI;
  var V = function (cs, en) { return { cs: cs, en: en }; };

  /* ---------------------------------------------------------------- local models */
  var mc = {};
  function mat(key, make) { if (!mc[key]) { mc[key] = make(); mc[key].userData.shared = true; } return mc[key]; }
  function armPaint(K) { return mat('arm', function () { return K.M.clone('blackGloss', { roughness: 0.38, metalness: 0.4 }); }); }

  /** Aero "beam" wiper blade. Local frame: Z = along the blade (centred), X = away from the glass (rubber lip at x = 0),
   *  Y = across. Spoiler body, spring-steel spine, rubber element with thin lip, end caps. old = worn rubber. */
  function beamBlade(K, len, old) {
    var g = new THREE.Group();
    var body = K.mesh(K.G.extrude([[0.0095, -0.0075], [0.013, -0.009], [0.0165, -0.0065], [0.0255, 0.003], [0.0245, 0.0065], [0.013, 0.009], [0.0095, 0.0075]], len, 0.0012, 4), 'plasticTex'); g.add(body);
    var rub = old ? mat('rubOld', function () { return K.M.clone('rubber', { color: 0x4d4943, roughness: 1 }); }) : K.M.rubber;
    var holder = K.mesh(K.G.box(0.0035, 0.0055, len * 0.985), rub); holder.position.x = 0.0082; g.add(holder);
    var lipP = [[0, -0.0004], [0.0066, -0.0013], [0.0066, 0.0013], [0, 0.0004]], L = len * 0.985;
    if (!old) { g.add(K.mesh(K.G.extrude(lipP, L, 0, 2), rub)); }
    else {
      // worn lip: nicks (gaps), sections folded over and hardened, one strip peeled off and hanging loose
      var cuts = [-0.5, -0.33, -0.31, -0.12, 0.04, 0.07, 0.24, 0.4, 0.5], fold = [0.25, 0, -0.5, 0.12, 0, 0.55, -0.2, 0.3];
      for (var i = 0; i < cuts.length - 1; i++) {
        if (i === 1 || i === 4) continue;                                  // missing chunks
        var l = (cuts[i + 1] - cuts[i]) * L;
        var sg = K.mesh(K.G.extrude(lipP, l, 0, 2), rub); sg.position.set(0.0066, 0, (cuts[i] + cuts[i + 1]) / 2 * L);
        sg.geometry.translate(-0.0066, 0, 0); sg.rotation.z = fold[i]; g.add(sg);
      }
      var strip = K.mesh(K.G.tube([[0.006, 0, 0.07 * L], [0.001, 0.003, 0.1 * L], [-0.006, 0.008, 0.15 * L], [-0.004, 0.016, 0.2 * L], [0.002, 0.02, 0.235 * L]], 0.0011, false, 24, 6), rub); g.add(strip);
      [-0.42, -0.2, 0.15, 0.33].forEach(function (k) {                    // dried-out cracks across the holder
        var cr = K.mesh(K.G.box(0.0038, 0.0058, 0.0012), 'plasticBlack'); cr.position.set(0.0082, 0, k * L); g.add(cr);
      });
    }
    [-1, 1].forEach(function (sd) {
      var cap = K.mesh(K.G.rbox(0.019, 0.019, 0.016, 0.005), 'plasticBlack'); cap.position.set(0.016, 0, sd * (len / 2 - 0.004)); g.add(cap);
    });
    var spine = K.mesh(K.G.box(0.0012, 0.012, len * 0.97), 'steel'); spine.position.x = 0.0105; g.add(spine);
    return g;
  }
  /** Blade connector block with the release tab (origin = hook seat). Y = up (away from the glass in bench scenes). */
  function adapterBlock(K, accentTab) {
    var a = new THREE.Group();
    var cradle = K.mesh(K.G.rbox(0.05, 0.016, 0.024, 0.004), 'plasticGrey'); cradle.position.y = -0.002; a.add(cradle);
    [-1, 1].forEach(function (sd) { var cheek = K.mesh(K.G.rbox(0.044, 0.02, 0.003, 0.001), 'plasticGrey'); cheek.position.set(0, 0.008, sd * 0.0105); a.add(cheek); });
    var pin = K.mesh(K.G.cylZ(0.003, 0.022, 10), 'steel'); pin.position.set(-0.006, 0.006, 0); a.add(pin);
    var tab = K.mesh(K.G.rbox(0.014, 0.006, 0.016, 0.002), accentTab ? K.M.clone('hiAccent') : 'plasticGrey'); tab.position.set(0.012, 0.012, 0); a.add(tab);
    a.userData.tab = tab;
    return a;
  }

  /** Centre line of the windscreen of car c: base point (x0, y0) and unit direction u up the glass (XY plane). */
  function glassLine(K, c) {
    var s = c.spec, cx = s.L / 2;
    var x0 = s.ws0 - cx - 0.02, y0 = s.belt + 0.01, x1 = s.rf - cx, y1 = s.H;
    var glass = c.body.getObjectByName('shell-glass');
    if (glass) {
      c.group.updateMatrixWorld(true);
      var rc = new THREE.Raycaster(), hits = [], z = -s.W * 0.2;
      for (var y = s.belt - 0.12; y < s.H - 0.03; y += 0.03) {
        rc.set(new THREE.Vector3(s.L, y, z), new THREE.Vector3(-1, 0, 0));
        var h = rc.intersectObject(glass, false)[0];
        if (h && h.point.x > 0.05 * s.L && (!hits.length || h.point.x < hits[hits.length - 1].x + 0.01)) hits.push(h.point.clone());
      }
      if (hits.length >= 4) {
        var a = hits[0], b = hits[Math.floor(hits.length * 0.75)];
        x0 = a.x; y0 = a.y; x1 = b.x; y1 = b.y;
      }
    }
    return { x0: x0, y0: y0, u: new THREE.Vector2(x1 - x0, y1 - y0).normalize() };
  }

  /** Wiper arms fitted to the windscreen of K.car c. Pivots at the cowl, arms rest towards +Z (left).
   *  set(i, sweep 0..1, lift 0..1). Local frame of each pivot: Y = up the glass, X = glass normal, Z = lateral. */
  function wiperRig(K, c) {
    var s = c.spec, W = s.W;
    var gl = glassLine(K, c), u = gl.u, x0 = gl.x0, y0 = gl.y0;
    var theta = Math.atan2(-u.x, u.y);
    var van = s.style === 'van', paint = armPaint(K);
    var cfg = [{ z: -W * 0.05, len: W * (van ? 0.36 : 0.33), blade: van ? 0.65 : 0.6 }, { z: -W * 0.43, len: W * (van ? 0.33 : 0.3), blade: van ? 0.6 : 0.48 }];
    var arms = cfg.map(function (cf) {
      var p = new THREE.Group();
      p.position.set(x0 + u.x * 0.05, y0 + u.y * 0.05, cf.z);
      p.rotation.z = theta;
      // spindle with nut cover
      var spindle = K.mesh(K.G.cylX(0.008, 0.03, 12), 'steelDark'); spindle.position.x = 0.012; p.add(spindle);
      var sweep = new THREE.Group(); p.add(sweep);
      var head = K.mesh(K.G.rbox(0.018, 0.034, 0.05, 0.007), paint); head.position.set(0.03, 0, 0.012); sweep.add(head);
      var cap = K.mesh(K.G.revolve([[0, 0], [0.013, 0], [0.012, 0.008], [0.008, 0.011], [0, 0.011]], 16), 'plasticBlack'); cap.rotation.z = -PI / 2; cap.position.set(0.039, 0, 0); sweep.add(cap);
      var lift = new THREE.Group(); lift.position.set(0.03, 0, 0.036); sweep.add(lift);
      var hinge = K.mesh(K.G.cyl(0.0045, 0.034, 10), 'steelDark'); lift.add(hinge);
      // spring channel (wide at the hinge, tapering) + flat rod + J-hook
      var chL = Math.min(0.16, cf.len * 0.3);
      var channel = K.mesh(K.G.extrude([[-0.007, -0.015], [0.006, -0.015], [0.006, 0.015], [-0.007, 0.015], [-0.007, 0.012], [0.003, 0.012], [0.003, -0.012], [-0.007, -0.012]], chL, 0.0008, 2), paint);
      channel.position.set(0, 0, chL / 2); lift.add(channel);
      var coil = K.mesh(K.G.cylZ(0.004, chL * 0.7, 8), 'steel'); coil.position.set(-0.002, 0, chL * 0.5); lift.add(coil);
      var rodL = cf.len - 0.036 - chL;
      var rod = K.mesh(K.G.box(0.0035, 0.009, rodL + 0.01), paint); rod.position.set(0.0035, 0, chL + rodL / 2 - 0.005); lift.add(rod);
      var blade = new THREE.Group();
      blade.add(beamBlade(K, cf.blade, false));
      var ad = adapterBlock(K, false); ad.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0))); ad.position.set(0.019, 0, 0); blade.add(ad);
      blade.position.set(-0.03, 0, cf.len - 0.036);
      lift.add(blade);
      c.group.add(p);
      return { pivot: p, sweep: sweep, lift: lift, blade: blade, len: cf.len };
    });
    return {
      arms: arms, u: u, x0: x0, y0: y0,
      set: function (i, sw, lf) {
        var a = arms[i];
        a.sweep.rotation.x = -sw * 1.55;
        a.lift.rotation.y = (lf || 0) * 1.15;
      },
      tipWorld: function (i) { return arms[i].blade.getWorldPosition(new THREE.Vector3()); }
    };
  }
  S.wiperRig = wiperRig;

  function frontCam(c, back) {
    var d = c.dims, s = c.spec;
    back = (back || 1) * Math.max(1, s.H / 1.4);
    return { pos: [d.front + 2.2 * back, s.H + 1.0 * back, 1.8 * back], target: [s.ws0 - s.L / 2 + 0.1, s.belt + 0.2 * back, -0.2] };
  }

  var SERVICE = {
    'generic': V('Servisní poloha: dle příručky (u mnoha vozů vypnout zapalování a do 10 s stisknout páčku stěračů dolů)', 'Service position: per manual (on many cars switch the ignition off and within 10 s push the wiper stalk down)'),
    'mb-cl500-c216': V('Servisní poloha dle příručky Mercedes – ověřit', 'Service position per Mercedes manual – verify'),
    'volvo-xc60-b4': V('Servisní poloha: centrální displej → nastavení stěračů (ověřit)', 'Service position: centre display → wiper settings (verify)'),
    'skoda-octavia-rs-tdi': V('Servisní poloha: vypnout zapalování, do 10 s páčku stěračů dolů (ověřit)', 'Service position: ignition off, within 10 s push the wiper stalk down (verify)'),
    'toyota-gr-yaris': V('Ramena lze zvednout přímo (ověřit v příručce)', 'Arms can be lifted directly (verify in the manual)'),
    'citroen-jumper-22hdi': V('Ramena lze zvednout přímo (ověřit v příručce)', 'Arms can be lifted directly (verify in the manual)')
  };

  R('wipers.service', {
    duration: 6, camera: { pos: [4.4, 2.4, 1.8], target: [1, 1, -0.2], fov: 34 }, shadow: 3, thumbT: 4,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var c = K.car(ctx.vehicle); root.add(c.group);
      var w = wiperRig(K, c);
      return {
        root: root,
        cameraPath: function () { return frontCam(c); },
        update: function (t) { var k = T.seg(t, 1, 2.6) * (1 - T.seg(t, 5.4, 6)); w.set(0, k * 0.22); w.set(1, k * 0.22); },
        labels: [{ text: V('servisní poloha', 'service position'), at: function () { return w.tipWorld(0).add(new THREE.Vector3(0.05, 0.12, 0)); }, show: [2.6, 5.4], level: 'accent' }],
        captions: [
          { text: SERVICE[ctx.vehicle] || SERVICE.generic },
          { text: V('Ramena v klidové poloze zvedat nejdou – narazí do kapoty!', 'Arms in the park position cannot be lifted – they hit the bonnet!'), level: 'danger', show: [2.6, 6] }
        ]
      };
    }
  });

  R('wipers.lift', {
    duration: 7, camera: { pos: [4.4, 2.4, 1.8], target: [1, 1, -0.2], fov: 34 }, shadow: 3, thumbT: 4,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var c = K.car(ctx.vehicle); root.add(c.group);
      var w = wiperRig(K, c);
      var towel = K.mesh(K.G.rbox(0.012, 0.3, 0.42, 0.005), mat('towel', function () { var m = K.M.clone('fabric'); m.color = new THREE.Color(0xd9dde2); return m; }));
      towel.position.set(w.x0 + w.u.x * 0.25 + 0.01, w.y0 + w.u.y * 0.25 + 0.02, 0.1);
      towel.rotation.z = Math.atan2(-w.u.x, w.u.y);
      root.add(towel);
      return {
        root: root,
        cameraPath: function () { return frontCam(c); },
        update: function (t) {
          w.set(0, 0.22, T.seg(t, 0.8, 2.0) * (1 - T.seg(t, 5.8, 6.8) * 0.0));
          w.set(1, 0.22, T.seg(t, 2.2, 3.4));
          towel.visible = t > 3.6;
          if (t > 5.8) { var k = T.seg(t, 5.8, 6.8); w.set(0, 0.22, 1 - k); w.set(1, 0.22, 1 - k); }
        },
        labels: [{ text: V('ručník na sklo', 'towel on the glass'), at: function () { return towel.position.clone().add(new THREE.Vector3(0, 0.15, 0)); }, show: [3.6, 6.8], level: 'ok' }],
        captions: [
          { text: V('Rameno zvedejte za konec, kolmo od skla, dokud nezaskočí', 'Lift the arm by its end, straight away from the glass, until it latches') },
          { text: V('Rameno bez lišty může prudce udeřit do skla a prasknout ho – dejte na sklo ručník', 'An arm without a blade can snap onto the glass and crack it – put a towel on the glass'), level: 'danger', show: [3, 7] }
        ]
      };
    }
  });

  /* Close-up: J-hook adapter. Arm along +X, hook at x=0. */
  function hookRig(K) {
    var g = new THREE.Group(), paint = armPaint(K);
    var pts = [[-0.62, 0.0, 0], [-0.3, 0, 0], [-0.02, 0, 0]];
    for (var i = 0; i <= 10; i++) { var a = PI / 2 - i / 10 * PI; pts.push([Math.cos(a) * 0.012 - 0.003, -0.012 + Math.sin(a) * 0.012, 0]); }
    pts.push([-0.02, -0.024, 0], [-0.038, -0.024, 0]);
    var bar = K.mesh(K.G.tube(pts, 0.0034, false, 120, 8), paint); bar.scale.z = 2.7; g.add(bar);
    var channel = K.mesh(K.G.extrude([[-0.015, -0.007], [0.015, -0.007], [0.015, 0.006], [-0.015, 0.006]], 0.2, 0.001, 2), paint);
    channel.rotation.y = PI / 2; channel.rotation.x = PI / 2; channel.position.set(-0.62, 0.002, 0); g.add(channel);
    return g;
  }
  /** Bench blade: length along X, rubber lip pointing down (-Y), adapter with release tab on top. */
  function bladeObj(K, old) {
    var b = new THREE.Group();
    var inner = beamBlade(K, 0.55, old);
    inner.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
    inner.position.y = -0.016; b.add(inner);
    var adapter = adapterBlock(K, true); adapter.position.y = 0.012; b.add(adapter);
    b.userData.tab = adapter.userData.tab;
    return b;
  }
  /** Workbench top with a steel edge. */
  function benchTop(K, y, d) {
    var g = new THREE.Group();
    var top = K.mesh(K.G.rbox(1.4, 0.03, d, 0.004), 'wood'); top.position.y = y - 0.005; g.add(top);
    var edge = K.mesh(K.G.box(1.4, 0.034, 0.004), 'steelDark'); edge.position.set(0, y - 0.005, d / 2 + 0.002); g.add(edge);
    return g;
  }

  R('wipers.hook', {
    duration: 10, camera: { pos: [0.18, 0.22, 0.42], target: [-0.02, -0.02, 0], fov: 34 }, ground: false, shadow: 0.6, thumbT: 3,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      root.add(benchTop(K, -0.09, 0.5));
      root.add(hookRig(K));
      var oldB = bladeObj(K, true), newB = bladeObj(K, false);
      root.add(oldB); root.add(newB);
      return {
        root: root,
        update: function (t) {
          // 0-1 press tab, 1-2.5 slide old blade down the arm, 2.5-4 take away, 5-7 new blade in, 7-8 click
          var press = T.pulse(t, 0.6, 1.6);
          oldB.userData.tab.position.y = 0.012 - press * 0.004;
          var slide = T.seg(t, 1.2, 2.5), away = T.seg(t, 2.6, 4);
          oldB.position.set(-slide * 0.06, -0.035 - away * 0.12, away * 0.15);
          oldB.visible = t < 4.2;
          var inK = T.seg(t, 5, 6.6), seat = T.seg(t, 6.6, 7.4);
          newB.visible = t > 4.8;
          newB.position.set(-0.06 * (1 - seat), -0.035 - (1 - inK) * 0.12, (1 - inK) * 0.15);
        },
        labels: [
          { text: V('stiskněte pojistku', 'press the release tab'), at: [0.012, 0.0, 0.02], show: [0.3, 1.8], level: 'accent' },
          { text: V('cvak – zajištěno', 'click – locked'), at: [0, 0.02, 0.02], show: [7.4, 10], level: 'ok' },
          { text: V('stará lišta: roztřepená guma', 'old blade: frayed rubber'), at: [-0.1, -0.08, 0.1], show: [2.5, 4], level: 'danger' }
        ],
        captions: [
          { text: V('Háčkový (J) adaptér: pojistka → lištu posunout k ose ramena → vyvléknout', 'J-hook adapter: release tab → slide the blade towards the arm pivot → unhook'), show: [0, 4.5] },
          { text: V('Novou lištu nasunout opačně, dokud nezacvakne. Zkontrolujte, že drží.', 'Fit the new blade the opposite way until it clicks. Check it is secure.'), show: [4.5, 10] },
          { text: V('Jiný typ uchycení (pin, boční) – adaptér je v balení nové lišty', 'Other mounting types (pin, side) – the adapter comes with the new blade'), level: 'info', show: [7.4, 10] }
        ]
      };
    }
  });

  R('wipers.lower', {
    duration: 5, camera: { pos: [4.4, 2.4, 1.8], target: [1, 1, -0.2], fov: 34 }, shadow: 3, thumbT: 2,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var c = K.car(ctx.vehicle); root.add(c.group);
      var w = wiperRig(K, c);
      var hand = K.P.glove(null, { curl: 0.7 }); root.add(hand);
      return {
        root: root,
        cameraPath: function () { return frontCam(c); },
        update: function (t) {
          var k = T.seg(t, 0.8, 3.2);
          w.set(0, 0.22, 1 - k); w.set(1, 0.22, 1);
          hand.position.copy(w.tipWorld(0)).add(new THREE.Vector3(0.12, 0.06, 0));
          hand.rotation.z = -PI / 2;
        },
        captions: [
          { text: V('Rameno spouštějte pomalu a držte ho rukou až ke sklu', 'Lower the arm slowly and hold it until it touches the glass') },
          { text: V('Pak zapněte zapalování a stěrače vraťte do klidové polohy (1× setřít)', 'Then switch on the ignition and return the wipers to park (one wipe)'), level: 'info', show: [3, 5] }
        ]
      };
    }
  });

  R('wipers.inspect', {
    duration: 6, camera: { pos: [0.0, 0.35, 0.55], target: [0, 0, 0], fov: 34 }, ground: false, shadow: 0.6, thumbT: 3,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      root.add(benchTop(K, -0.03, 0.6));
      // blades lie rubber-side up, tipped towards the viewer so the wiping edge can be inspected
      var oldB = bladeObj(K, true); oldB.rotation.set(0.75, 0, PI); oldB.position.set(0, 0.004, -0.08); root.add(oldB);
      var newB = bladeObj(K, false); newB.rotation.set(0.75, 0, PI); newB.position.set(0, 0.004, 0.08); root.add(newB);

      return {
        root: root,
        update: function (t) { oldB.rotation.x = 0.75 + Math.sin(t) * 0.05; },
        labels: [
          { text: V('stará: tvrdá, popraskaná, natržená', 'old: hard, cracked, torn'), at: [0, 0.05, -0.08], level: 'danger' },
          { text: V('nová: ostrá rovná hrana', 'new: sharp straight edge'), at: [0, 0.05, 0.08], level: 'ok' }
        ],
        captions: [
          { text: V('Šmouhy, drnčení, nestírané pruhy = vyměnit (obvykle 1× ročně)', 'Smears, chattering, unwiped streaks = replace (usually once a year)') },
          { text: V('Délka lišt se vpředu často liší – ověřte podle vozu', 'Front blade lengths often differ – check for your car'), level: 'info', show: [2.5, 6] }
        ]
      };
    }
  });

  R('wipers.fluid', {
    duration: 8, camera: { pos: [0.55, 0.55, 0.65], target: [0, 0.2, 0], fov: 34 }, shadow: 1, thumbT: 4,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      // blow-moulded washer reservoir: irregular translucent tank with mould seam, mounting lugs, filler neck, pump
      var hdpe = K.M.clone('plasticWhite', { transparent: true, opacity: 0.5, roughness: 0.55, side: THREE.DoubleSide, depthWrite: false });
      var tank = K.mesh(K.G.extrude([[-0.125, 0.0], [0.09, 0.0], [0.125, 0.035], [0.125, 0.2], [0.1, 0.245], [0.02, 0.245], [-0.02, 0.2], [-0.105, 0.2], [-0.125, 0.17]], 0.15, 0.018, 8), hdpe); tank.renderOrder = 3; root.add(tank);
      var seam = K.mesh(K.G.extrude([[-0.127, 0.0], [0.09, -0.002], [0.128, 0.034], [0.128, 0.2], [0.101, 0.248], [0.02, 0.248], [-0.02, 0.203], [-0.106, 0.203], [-0.128, 0.171]], 0.004, 0, 4), K.M.clone('plasticWhite', { roughness: 0.6 })); root.add(seam);
      [[-0.14, 0.15], [0.14, 0.1]].forEach(function (q) {
        var lug = K.mesh(K.G.rbox(0.04, 0.04, 0.006, 0.004), 'plasticWhite'); lug.position.set(q[0], q[1], -0.03); root.add(lug);
        var bolt = K.mesh(K.G.hex(0.006, 0.005), 'zinc'); bolt.rotation.x = PI / 2; bolt.position.set(q[0] + (q[0] < 0 ? -0.006 : 0.006), q[1], -0.025); root.add(bolt);
      });
      var liquid = K.mesh(K.G.box(0.2, 1, 0.12), K.M.clone('coolantBlue')); root.add(liquid);
      var neck = K.mesh(K.G.revolve([[0.022, 0], [0.026, 0], [0.026, 0.045], [0.029, 0.048], [0.029, 0.056], [0.022, 0.056]], 20), 'plasticWhite'); neck.position.set(0.06, 0.245, 0); root.add(neck);
      var cap = new THREE.Group();
      var capB = K.mesh(K.G.revolve([[0, 0.016], [0.026, 0.016], [0.032, 0.012], [0.032, -0.004], [0.0, -0.004]], 24), 'toolBlue'); cap.add(capB);
      var capTab = K.mesh(K.G.rbox(0.03, 0.006, 0.02, 0.003), 'toolBlue'); capTab.position.set(-0.04, 0.01, 0); cap.add(capTab);
      var sym = K.FX.canvasPanel(0.044, 0.044, function (x, W, H) {
        x.clearRect(0, 0, W, H); x.strokeStyle = '#ffffff'; x.lineWidth = W * 0.05; x.lineCap = 'round';
        x.beginPath(); x.moveTo(W * 0.14, H * 0.66); x.quadraticCurveTo(W * 0.5, H * 0.3, W * 0.86, H * 0.66); x.lineTo(W * 0.72, H * 0.86); x.lineTo(W * 0.28, H * 0.86); x.closePath(); x.stroke();
        x.setLineDash([W * 0.05, W * 0.07]);
        [[0.5, 0.18, 0.5], [0.34, 0.2, 0.42], [0.66, 0.2, 0.58]].forEach(function (q) { x.beginPath(); x.moveTo(W * q[2], H * 0.74); x.quadraticCurveTo(W * q[0], H * 0.4, W * q[0], H * q[1]); x.stroke(); });
      }, { px: 128, transparent: true });
      sym.rotation.x = -PI / 2; sym.position.y = 0.0175; cap.add(sym);
      root.add(cap);
      // washer pump pushed into a grommet at the tank bottom, with plug and hose
      var pump = K.mesh(K.G.revolve([[0, 0], [0.016, 0], [0.018, 0.004], [0.018, 0.05], [0.014, 0.056], [0, 0.056]], 18), 'plasticBlack'); pump.rotation.x = PI / 2; pump.position.set(-0.06, 0.04, 0.075); root.add(pump);
      var grom = K.mesh(K.G.torus(0.019, 0.005, PI * 2, 18), 'rubber'); grom.position.set(-0.06, 0.04, 0.078); root.add(grom);
      var pplug = K.mesh(K.G.rbox(0.022, 0.016, 0.02, 0.004), 'plasticGrey'); pplug.position.set(-0.06, 0.065, 0.118); root.add(pplug);
      var spout = K.mesh(K.G.cylX(0.004, 0.02, 8), 'plasticBlack'); spout.position.set(-0.085, 0.04, 0.12); root.add(spout);
      var hose = K.mesh(K.G.tube([[-0.095, 0.04, 0.12], [-0.14, 0.06, 0.12], [-0.17, 0.16, 0.09], [-0.19, 0.3, 0.0], [-0.26, 0.36, -0.1]], 0.0045, false, 40, 8), 'rubber'); root.add(hose);
      var wire = K.mesh(K.G.tube([[-0.06, 0.073, 0.12], [-0.05, 0.11, 0.13], [0.0, 0.14, 0.14], [0.12, 0.12, 0.16]], 0.003, false, 30, 6), 'rubber'); root.add(wire);
      var can = K.P.oilCan(0x2f7ed8); can.scale.setScalar(0.8); root.add(can);
      var stream = K.FX.stream([0.06, 0.4, 0], [0.06, 0.38, 0], [0.06, 0.29, 0], K.M.coolantBlue, 0.006);
      root.add(stream.mesh);
      var temp = S.textPanel3d(K, 0.14, 0.06, '#1e5bb8', [[V('ZIMNÍ −20 °C', 'WINTER −20 °C'), 0.42, '#fff']], { top: 0.18 });
      temp.position.set(-0.17, 0.28, 0.07); root.add(temp);
      return {
        root: root,
        update: function (t) {
          var open = T.seg(t, 0.4, 1.2);
          cap.position.set(0.06 - open * 0.1, 0.305 + Math.sin(open * PI) * 0.05 - open * 0.06, open * 0.09); cap.rotation.z = open * 1.2;
          var pour = T.seg(t, 1.6, 2.4) * (1 - T.seg(t, 6.4, 7));
          can.position.set(0.06 + 0.18, 0.4, 0); can.rotation.z = pour * 1.9;
          can.visible = t > 1.2 && t < 7.2;
          stream.set(pour > 0.9 ? 1 : 0);
          var lvl = 0.03 + 0.16 * T.seg(t, 2.4, 6.4);
          liquid.scale.y = lvl; liquid.position.y = 0.012 + lvl / 2;
          if (t > 7.2) { cap.position.set(0.06, 0.305, 0); cap.rotation.z = 0; }
        },
        captions: [
          { text: V('Celoročně používejte kapalinu s nemrznoucí přísadou, v zimě −20 °C a méně', 'Use washer fluid with antifreeze; in winter rated −20 °C or lower') },
          { text: V('Nikdy jen čistou vodu v zimě – zamrzne a roztrhne nádržku i čerpadlo', 'Never plain water in winter – it freezes and splits the tank and pump'), level: 'danger', show: [3, 8] },
          { text: V('Nezaměňte s chladicí nebo brzdovou kapalinou – víčko se symbolem ostřikovače!', 'Do not confuse with coolant or brake fluid – the cap has the washer symbol!'), level: 'info', show: [5, 8] }
        ]
      };
    }
  });

  R('wipers.nozzle', {
    duration: 7, camera: { pos: [0.45, 0.32, 0.55], target: [-0.12, 0.12, 0], fov: 36 }, shadow: 1, thumbT: 4,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var paint = K.M.carPaint(K.carSpec(ctx.vehicle).paint);
      // rear edge of the bonnet (crowned panel with rolled edge), cowl grille, windscreen with black frit band
      var hood = K.mesh(K.G.rbox(0.62, 0.024, 0.9, 0.011), paint); hood.position.set(0.06, 0.0, 0); hood.rotation.z = -0.03; root.add(hood);
      var under = K.mesh(K.G.box(0.5, 0.02, 0.86), 'plasticBlack'); under.position.set(0.1, -0.022, 0); root.add(under);
      var cowl = K.mesh(K.G.rbox(0.1, 0.02, 0.9, 0.006), 'plasticTex'); cowl.position.set(-0.3, -0.012, 0); cowl.rotation.z = 0.2; root.add(cowl);
      for (var gi = 0; gi < 22; gi++) { var sl = K.mesh(K.G.box(0.06, 0.004, 0.012), 'blackOxide'); sl.position.set(-0.3, -0.001, -0.42 + gi * 0.04); sl.rotation.z = 0.2; root.add(sl); }
      var glass = K.mesh(K.G.rbox(0.008, 0.6, 0.9, 0.003), 'glass'); glass.position.set(-0.52, 0.22, 0); glass.rotation.z = 0.95; root.add(glass);
      var frit = K.mesh(K.G.box(0.004, 0.07, 0.9), 'blackGloss'); frit.position.set(-0.3 + 0.004, 0.035 + 0.012, 0); frit.rotation.z = 0.95; frit.position.set(-0.305, 0.045, 0); root.add(frit);
      var seal = K.mesh(K.G.cylZ(0.007, 0.9, 10), 'rubber'); seal.position.set(-0.265, 0.012, 0); root.add(seal);
      // twin-jet washer nozzle: moulded teardrop body with two ball jets, clipped into the bonnet
      var noz = new THREE.Group();
      var nb = K.mesh(K.G.extrude([[-0.02, 0], [0.02, 0], [0.017, 0.007], [-0.004, 0.013], [-0.019, 0.011]], 0.026, 0.003, 6), 'plasticBlack'); noz.add(nb);
      [-1, 1].forEach(function (sd) {
        var socket = K.mesh(K.G.cylX(0.0038, 0.004, 10), 'plasticGrey'); socket.position.set(-0.0195, 0.0075, sd * 0.0065); noz.add(socket);
        var ball = K.mesh(K.G.sphere(0.0028, 10), 'brass'); ball.position.set(-0.021, 0.0075, sd * 0.0065); noz.add(ball);
      });
      noz.position.set(0.0, 0.011, 0); root.add(noz);
      var needle = new THREE.Group();
      var pin = K.mesh(K.G.cylX(0.0007, 0.09, 6), 'chrome'); needle.add(pin);
      var grip = K.mesh(K.G.sphere(0.007, 12), 'toolRed'); grip.position.x = 0.05; needle.add(grip);
      root.add(needle);
      var drops = [];
      for (var i = 0; i < 18; i++) { var d = K.mesh(K.G.sphere(0.004, 8), K.M.water); d.userData.o = i / 18; root.add(d); drops.push(d); }
      var target = K.mesh(K.G.torus(0.05, 0.004, PI * 2, 32), K.M.clone('hiOk')); target.position.set(-0.35, 0.33, 0); target.rotation.y = PI / 2; target.rotation.x = 0.9; root.add(target);
      return {
        root: root,
        update: function (t) {
          var adj = T.seg(t, 0.6, 2.6);
          needle.position.set(0.022, 0.0185, 0.0065); needle.rotation.z = -0.15 + adj * 0.3; needle.visible = t < 3;
          var aim = -0.25 + 0.25 * adj; // jet climbs onto the target
          drops.forEach(function (d) {
            var k = (t * 1.3 + d.userData.o) % 1;
            d.visible = t > 3.2;
            d.position.set(-0.022 - k * 0.33, 0.02 + k * (0.42 + aim) - k * k * 0.12, (d.userData.o * 18 % 2 < 1 ? 1 : -1) * (0.0065 + k * 0.05));
          });
        },
        captions: [
          { text: V('Tryska se seřizuje jehlou (kulová) nebo je pevná – ověřte typ', 'The nozzle is adjusted with a needle (ball type) or is fixed – check the type') },
          { text: V('Paprsek má mířit do horní třetiny stíraného pole', 'The jet should hit the upper third of the wiped area'), level: 'info', show: [3, 7] }
        ]
      };
    }
  });

  R('wipers.test', {
    duration: 6, camera: { pos: [4.4, 2.4, 1.8], target: [1, 1, -0.2], fov: 34 }, shadow: 3, thumbT: 2,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var c = K.car(ctx.vehicle); root.add(c.group);
      var w = wiperRig(K, c);
      return {
        root: root,
        cameraPath: function () { return frontCam(c); },
        update: function (t) {
          var ph = (t % 1.6) / 1.6, k = Math.sin(ph * PI);
          w.set(0, k * 0.95); w.set(1, k * 0.95);
        },
        captions: [
          { text: V('Test: ostřikovače + všechny rychlosti stěračů, bez drnčení a šmouh', 'Test: washers + all wiper speeds, no chattering or smearing') },
          { text: V('Nikdy nestírejte suché nebo zamrzlé sklo – zničíte lišty i motorek', 'Never wipe a dry or frozen windscreen – it ruins the blades and the motor'), level: 'danger', show: [2, 6] }
        ]
      };
    }
  });
})(window.STU);
