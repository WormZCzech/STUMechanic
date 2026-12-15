/* 3D scenes: safe lifting & wheel removal. Reference implementation for scene authors. */
(function (S) {
  'use strict';
  if (!window.THREE || !S.scene3d) return;
  var THREE = window.THREE, R = S.scene3d.register, PI = Math.PI;
  var V = function (cs, en) { return { cs: cs, en: en }; };
  var TORQUE = {
    'generic': V('dle příručky', 'per manual'), 'mb-cl500-c216': '150 Nm', 'volvo-xc60-b4': '140 Nm',
    'skoda-octavia-rs-tdi': '120 Nm', 'toyota-gr-yaris': '103 Nm',
    'citroen-jumper-22hdi': V('160–180 Nm (ověřit)', '160–180 Nm (verify)')
  };

  /** Lifting rig: car that rolls about its far-side wheels, trolley jack under the front-left
   *  jacking point, axle stand next to it. All motion via rig.set({lift, standIn, jackDown}). */
  function liftRig(ctx, K) {
    var root = new THREE.Group();
    var c = K.car(ctx.vehicle, { contactShadow: false });
    var d = c.dims, tz = d.track / 2;
    root.add(K.FX.contactShadow(d.L * 1.15, d.W * 1.25, 0.55));
    var pivot = new THREE.Group(); pivot.position.set(0, 0, -tz); root.add(pivot);
    c.group.position.set(0, 0, tz); pivot.add(c.group);

    var jp = c.jackPoints[0].clone();                           // front-left jacking point (car coords)
    var jpM = new THREE.Object3D(); jpM.position.copy(jp); c.group.add(jpM);
    var sp = jp.clone(); sp.x -= 0.55;                          // stand point on the sill, behind the jack
    var spM = new THREE.Object3D(); spM.position.copy(sp); c.group.add(spM);
    var maxA = Math.asin(0.105 / (2 * tz)), restA = maxA * 0.86;

    var jack = K.P.trolleyJack(); jack.rotation.y = PI / 2; root.add(jack);
    var stand = K.P.axleStand({ h: 0.05 }); root.add(stand);
    // stand height so that its cradle meets the sill at restA
    pivot.rotation.x = -restA; root.updateMatrixWorld(true);
    var spW = spM.getWorldPosition(new THREE.Vector3());
    stand.userData.setH(Math.max(0, spW.y - 0.3 - 0.062));
    var standXZ = spW.clone();
    pivot.rotation.x = 0;
    var tmp = new THREE.Vector3();

    function setJack(yTarget) {
      var lo = 0, hi = 1;
      for (var i = 0; i < 24; i++) { var m = (lo + hi) / 2; if (jack.userData.saddleLocal(m).y < yTarget) lo = m; else hi = m; }
      jack.userData.setLift(lo);
      var sl = jack.userData.saddleLocal(lo);
      jpM.getWorldPosition(tmp);
      jack.position.set(tmp.x, 0, tmp.z + sl.x + 0.02);
    }

    var rig = {
      root: root, car: c, jpM: jpM, spM: spM, jack: jack, stand: stand, maxA: maxA, restA: restA,
      /** lift: 0..1 of maxA; standIn: 0 (outside) .. 1 (in place); jackDrop: metres the saddle sits below the jacking point */
      set: function (o) {
        var a = (o.lift || 0) * maxA;
        pivot.rotation.x = -a;
        // near-side suspension droops as the body rises
        var droop = Math.min(1, a / restA) * 0.05;
        c.wheels.forEach(function (w) { if (w.side > 0) w.pivot.position.y = w.base.y - droop; });
        root.updateMatrixWorld(true);
        jpM.getWorldPosition(tmp);
        setJack(tmp.y + 0.002 - (o.jackDrop || 0));
        var si = o.standIn == null ? 0 : o.standIn;
        stand.position.set(standXZ.x, 0, standXZ.z + (1 - si) * 0.9);
        stand.visible = si > 0.001;
      }
    };
    rig.set({ lift: 0 });
    return rig;
  }
  S.liftRig = liftRig;

  /* ------------------------------------------------------------ local models */
  /** Outer body surface (car-local z, +Z side) at car-local (x, y); falls back to W/2 when nothing is hit. */
  function sideZ(c, x, y) {
    c.group.updateMatrixWorld(true);
    var o = c.group.localToWorld(new THREE.Vector3(x, y, c.dims.W)), dir = new THREE.Vector3(0, 0, -1).transformDirection(c.group.matrixWorld);
    var h = new THREE.Raycaster(o, dir, 0, c.dims.W).intersectObject(c.body, true)[0];
    return h ? c.group.worldToLocal(h.point.clone()).z : c.dims.W / 2;
  }
  /** Instrument-cluster parking-brake telltale: round black bezel with a red (P) lens. Faces +Z, Ø 0.25 m (a sign, not to scale). */
  function brakeTelltale(K) {
    var g = new THREE.Group();
    var bezel = K.mesh(K.G.revolve([[0, -0.016], [0.118, -0.016], [0.127, -0.008], [0.127, 0.008], [0.118, 0.016], [0.108, 0.016], [0.104, 0.007], [0, 0.007]], 56), 'plasticBlack');
    bezel.rotation.x = PI / 2; g.add(bezel);
    var lip = K.mesh(K.G.torus(0.1215, 0.0035, PI * 2, 56), 'chrome'); lip.position.z = 0.0145; g.add(lip);
    function draw(x, W, H) {
      var cx = W / 2, cy = H / 2, r = W * 0.5;
      var gr = x.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      gr.addColorStop(0, '#5a0d10'); gr.addColorStop(1, '#22060a');
      x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, r * 0.99, 0, PI * 2); x.fill();
      x.strokeStyle = '#ff4338'; x.fillStyle = '#ff4338'; x.lineCap = 'round'; x.shadowColor = '#ff2a1f'; x.shadowBlur = W * 0.05;
      x.lineWidth = W * 0.055; x.beginPath(); x.arc(cx, cy, r * 0.5, 0, PI * 2); x.stroke();
      x.beginPath(); x.arc(cx, cy, r * 0.74, PI * 0.78, PI * 1.22); x.stroke();
      x.beginPath(); x.arc(cx, cy, r * 0.74, -PI * 0.22, PI * 0.22); x.stroke();
      x.font = '800 ' + Math.round(W * 0.36) + 'px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('P', cx + W * 0.005, cy + W * 0.02);
    }
    [1, -1].forEach(function (sd) {
      var lens = K.FX.canvasPanel(0.21, 0.21, draw, { px: 256, transparent: true });
      lens.position.z = sd * (sd > 0 ? 0.0075 : 0.0165); if (sd < 0) lens.rotation.y = PI; g.add(lens);
    });
    return g;
  }
  /** Jacking-point marker: reinforced pinch-weld section with two locating notches, the small ▼ sill mark that
   *  real cars carry above it, a pulsing target ring (userData.ring) and an arrow rising from the floor. dz = sill face offset. */
  function jackMark(K, y, dz) {
    var m = new THREE.Group();
    var acc = K.M.clone('hiAccent');
    var ring = K.mesh(K.G.torus(0.052, 0.006, PI * 2, 40), acc); ring.position.set(0, -0.004, dz + 0.014); ring.userData.noShadow = true; m.add(ring);
    var sh = new THREE.Shape();
    sh.moveTo(-0.085, 0.012); sh.lineTo(0.085, 0.012); sh.lineTo(0.085, -0.02); sh.lineTo(0.05, -0.02); sh.lineTo(0.05, -0.008); sh.lineTo(0.036, -0.008); sh.lineTo(0.036, -0.02);
    sh.lineTo(-0.036, -0.02); sh.lineTo(-0.036, -0.008); sh.lineTo(-0.05, -0.008); sh.lineTo(-0.05, -0.02); sh.lineTo(-0.085, -0.02); sh.closePath();
    var weld = K.mesh(K.G.extrude(sh, 0.005, 0.0008, 2), 'steelDark'); weld.position.set(0, 0, dz - 0.012); m.add(weld);
    for (var i = -3; i <= 3; i++) { if (Math.abs(i) === 2) continue; var spot = K.mesh(K.G.cylZ(0.0035, 0.0062, 10), 'steel'); spot.position.set(i * 0.0215, 0.004, dz - 0.012); m.add(spot); }
    var tri = K.mesh(K.G.extrude([[-0.02, 0.03], [0.02, 0.03], [0, 0]], 0.004, 0.001, 2), acc); tri.position.set(0, 0.045, dz + 0.002); tri.userData.noShadow = true; m.add(tri);
    var arrow = K.FX.arrow([0, 0.012 - y, dz + 0.03], [0, -0.03, dz + 0.03], 0xf5a524, 0.011); m.add(arrow);
    m.userData.ring = ring;
    return m;
  }
  /** "Do not jack here" sign: red ring with a bevelled cross, faces +Z. */
  function noJack(K) {
    var no = new THREE.Group();
    var ring = K.mesh(K.G.torus(0.085, 0.011, PI * 2, 40), 'hiDanger'); no.add(ring);
    [1, -1].forEach(function (sd) { var b = K.mesh(K.G.rbox(0.2, 0.026, 0.02, 0.006), 'hiDanger'); b.rotation.z = sd * PI / 4; no.add(b); });
    no.traverse(function (o) { o.userData.noShadow = true; });
    return no;
  }

  var CAM_SIDE = { pos: [2.1, 1.15, 4.9], target: [0.25, 0.32, 0.6], fov: 34 };

  function standsScene(withText) {
    return {
      duration: 9, camera: CAM_SIDE, shadow: 3, thumbT: 6.5,
      build: function (ctx, K) {
        var T = K.T, rig = liftRig(ctx, K);
        return {
          root: rig.root,
          update: function (t) {
            var lift = T.seg(t, 0.6, 3.0) - T.seg(t, 4.6, 5.6) * (1 - rig.restA / rig.maxA);
            var standIn = T.seg(t, 3.1, 4.4);
            var drop = T.seg(t, 5.6, 6.4) * 0.012;
            if (t > 8.4) { var k = T.seg(t, 8.4, 9); lift *= 1 - k; standIn *= 1 - k; }
            rig.set({ lift: lift, standIn: standIn, jackDrop: drop });
          },
          labels: withText ? [
            { text: V('Zvedací bod', 'Jacking point'), at: rig.jpM, show: [0.2, 3.1] },
            { text: V('Hever', 'Jack'), at: function () { return rig.jack.userData.saddle.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0.05, -0.1, 0.25)); }, show: [3.0, 4.4] },
            { text: V('Podpěrný stojan', 'Axle stand'), at: function () { return rig.stand.position.clone().add(new THREE.Vector3(0, 0.2, 0.05)); }, show: [3.2, 8.4] },
            { text: V('✔ Vůz stojí na stojanu', '✔ Car rests on the stand'), at: rig.spM, show: [6.2, 8.4], level: 'ok' }
          ] : [],
          captions: withText ? [
            { text: V('1. Hever přesně pod zvedací bod, pomalu zvedat', '1. Jack exactly under the jacking point, lift slowly'), show: [0, 3.1] },
            { text: V('2. Stojan pod pevný bod prahu, zajistit čep', '2. Stand under a solid sill point, lock the pin'), show: [3.1, 4.6] },
            { text: V('3. Pomalu povolit hever – vůz dosedne na stojan', '3. Slowly release the jack – car settles on the stand'), show: [4.6, 6.2] },
            { text: V('Hever nechte lehce pod vozem jako 2. pojistku', 'Leave the jack lightly in place as a 2nd safeguard'), show: [6.2, 9], level: 'info' }
          ] : []
        };
      }
    };
  }
  R('lift.hero', standsScene(false));
  R('lift.stands', standsScene(true));

  /* ------------------------------------------------------------- park & chock */
  R('lift.park', {
    duration: 7, camera: { pos: [-3.6, 1.25, 3.4], target: [-1.1, 0.3, 0.5], fov: 34 }, shadow: 3, thumbT: 5,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var c = K.car(ctx.vehicle); root.add(c.group);
      var d = c.dims, tz = d.track / 2, wr = d.wr;
      var off = Math.sqrt(wr * wr - (wr - 0.12) * (wr - 0.12)) + 0.12;
      var chocks = [];
      [[-1, -1], [1, -1]].forEach(function (cfg, i) {
        var ch = K.P.chock();
        if (cfg[0] < 0) ch.rotation.y = PI;
        root.add(ch); chocks.push({ obj: ch, x: d.xr + cfg[0] * off, from: cfg[0] * 0.9, delay: i * 0.6 });
      });
      var brake = brakeTelltale(K);
      brake.position.set(d.xr + 1.05, d.belt + 0.34, d.W / 2 + 0.3); brake.rotation.y = -0.5; root.add(brake);
      return {
        root: root,
        update: function (t) {
          chocks.forEach(function (ch) {
            var k = T.seg(t, 1.0 + ch.delay, 2.2 + ch.delay);
            ch.obj.position.set(ch.x + ch.from * (1 - k), 0, tz);
          });
          brake.scale.setScalar(0.85 + 0.15 * Math.abs(Math.sin(t * 3)) * (t < 1 ? 1 : 0.4));
          brake.visible = t > 0.2;
        },
        labels: [
          { text: V('Klín za kolo', 'Chock behind wheel'), at: function () { return chocks[0].obj.position.clone().add(new THREE.Vector3(0, 0.2, 0.1)); }, show: [2.2, 7] },
          { text: V('Klín před kolo', 'Chock in front of wheel'), at: function () { return chocks[1].obj.position.clone().add(new THREE.Vector3(0, 0.2, 0.1)); }, show: [2.8, 7] }
        ],
        captions: [
          { text: V('Parkovací brzda + P / 1. rychlost, motor vypnutý', 'Parking brake + P / 1st gear, engine off') },
          { text: V('Klíny k nápravě, kterou NEzvedáte', 'Chocks on the axle you are NOT lifting'), show: [1, 7], level: 'info' },
          { text: V('Rovný, pevný povrch (beton, dlažba)', 'Level, solid ground (concrete, paving)'), show: [3.5, 7] }
        ]
      };
    }
  });

  /* ------------------------------------------------------------ jacking points */
  R('lift.points', {
    duration: 6, camera: { pos: [0.75, 0.24, 3.9], target: [0.6, 0.2, 0.6], fov: 42 }, shadow: 3, thumbT: 2,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var c = K.car(ctx.vehicle); root.add(c.group);
      var marks = [];
      c.jackPoints.slice(0, 2).forEach(function (p) {
        var m = jackMark(K, p.y, Math.min(0.12, Math.max(0.02, sideZ(c, p.x, p.y + 0.05) - p.z)));
        m.position.copy(p); root.add(m); marks.push(m);
      });
      var no = noJack(K);
      no.position.set(c.dims.front - 0.3, 0.16, c.dims.W / 2 - 0.02); root.add(no);
      var hint = ctx.vehicle === 'toyota-gr-yaris' ? V('Nízký vůz: hever zasouvat z boku', 'Low car: slide the jack in from the side')
        : ctx.vehicle === 'mb-cl500-c216' ? V('Zvedací body pod krytkami v prahu', 'Jacking points under covers in the sill')
          : ctx.vehicle === 'volvo-xc60-b4' ? V('Nejdřív vypnout regulaci vzduchového podvozku!', 'First switch off air suspension level control!')
          : ctx.vehicle === 'citroen-jumper-22hdi' ? V('Těžká dodávka: hever i stojany min. 3 t, vyložit náklad', 'Heavy van: jack and stands min. 3 t, unload cargo')
            : V('Zesílený lem prahu (zářezy / značky)', 'Reinforced sill seam (notches / marks)');
      return {
        root: root,
        update: function (t) {
          var s = 1 + 0.25 * Math.sin(t * 4);
          marks.forEach(function (m) { m.userData.ring.scale.set(s, s, 1); });
          no.visible = Math.sin(t * 5) > -0.6;
        },
        labels: [
          { text: V('Zvedací bod', 'Jacking point'), at: function () { return marks[0].position.clone().add(new THREE.Vector3(0, -0.05, 0.1)); }, level: 'accent' },
          { text: V('Zvedací bod', 'Jacking point'), at: function () { return marks[1].position.clone().add(new THREE.Vector3(0, -0.05, 0.1)); }, level: 'accent' },
          { text: V('✖ Ne pod nárazník / olejovou vanu', '✖ Not under bumper / oil pan'), at: no, level: 'danger', show: [1.5, 6] }
        ],
        cameraPath: c.dims.H > 2 ? function () { return { pos: [0.4, 0.6, 5.6], target: [0.0, 0.42, 0.6] }; } : null,
        captions: [{ text: hint, level: ctx.vehicle === 'volvo-xc60-b4' || ctx.vehicle === 'citroen-jumper-22hdi' ? 'danger' : null }]
      };
    }
  });

  /* ---------------------------------------------------------------- jack only */
  R('lift.jack', {
    duration: 7, camera: CAM_SIDE, shadow: 3, thumbT: 4.5,
    build: function (ctx, K) {
      var T = K.T, rig = liftRig(ctx, K);
      var fw = rig.car.wheels.filter(function (w) { return w.side > 0 && w.axle === 'f'; })[0];
      return {
        root: rig.root,
        update: function (t) { rig.set({ lift: T.seg(t, 0.8, 4.0) * (1 - T.seg(t, 6.4, 7)) }); },
        labels: [
          { text: V('kolo ~3 cm nad zemí', 'wheel ~3 cm off the ground'), at: function () { return fw.pivot.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, -0.28, 0.2)); }, show: [4.0, 6.4], level: 'ok' }
        ],
        captions: [
          { text: V('Pomalu zvedat, sledovat dosednutí misky', 'Lift slowly, watch the saddle seat properly') },
          { text: V('NIKDY nepracovat jen na heveru!', 'NEVER work on a jack alone!'), show: [2, 7], level: 'danger' }
        ]
      };
    }
  });

  /* ------------------------------------------------------------- shake test */
  R('lift.shake', {
    duration: 4, camera: { pos: [-1.6, 1.3, 4.2], target: [0.1, 0.45, 0.4], fov: 36 }, shadow: 3, thumbT: 1,
    build: function (ctx, K) {
      var T = K.T, rig = liftRig(ctx, K);
      rig.set({ lift: rig.restA / rig.maxA, standIn: 1, jackDrop: 0.012 });
      var d = rig.car.dims, c = rig.car;
      // mechanic standing beside the car, both palms on the body just below the window line, rocking his weight into it
      var px = d.xr + 0.62, hy = Math.min(1.2, Math.max(0.94, d.belt - 0.07)), LEAN = 0.2;
      var a = Math.acos(Math.max(-0.2, Math.min(0.95, (1.45 * Math.cos(LEAN) - hy) / 0.61)));
      var arm = { raise: a + LEAN - 0.22, out: -0.03, bend: 0.22, grip: 0.04 };
      var who = K.P.person({ armL: arm, armR: arm });
      var ud = who.userData;
      ud.handL.rotation.set(a, PI, 0); ud.handR.rotation.set(a, PI, 0);
      ud.head.rotation.x = 0.1;
      var stand = new THREE.Group(); stand.rotation.y = PI; stand.add(who); rig.root.add(stand);
      // place him so that the palms meet the body side at full push
      who.rotation.x = LEAN; stand.position.set(px, 0, 0); rig.root.updateMatrixWorld(true);
      var hw = ud.handL.getWorldPosition(new THREE.Vector3());
      var cl = c.group.worldToLocal(hw.clone());
      var zs = c.group.localToWorld(new THREE.Vector3(cl.x, cl.y, sideZ(c, cl.x, cl.y))).z;
      stand.position.z = zs - hw.z + 0.016;
      return {
        root: rig.root,
        update: function (t) {
          var push = Math.max(0, Math.sin(t * PI * 1.5));
          who.rotation.x = LEAN - (1 - push) * 0.07;
          rig.car.group.rotation.x = -push * 0.002;
        },
        labels: [{ text: V('✔ nehýbe se', '✔ does not move'), at: rig.spM, level: 'ok', show: [1.2, 4] }],
        captions: [
          { text: V('Pořádně zatlačte – vůz se nesmí pohnout ani vrzat', 'Push firmly – the car must not move or creak') },
          { text: V('Hýbe se? Znovu zvednout a stojan přestavit', 'Moves? Raise again and reposition the stand'), level: 'danger', show: [2, 4] }
        ]
      };
    }
  });

  /* ------------------------------------------------------------ wheel close-ups */
  function wheelCloseup(ctx, K, lifted) {
    var root = new THREE.Group();
    var rig = null, c, fw;
    if (lifted) {
      rig = liftRig(ctx, K); root.add(rig.root);
      rig.set({ lift: rig.restA / rig.maxA, standIn: 1, jackDrop: 0.012 });
      c = rig.car;
    } else {
      c = K.car(ctx.vehicle); root.add(c.group);
    }
    fw = c.wheels.filter(function (w) { return w.side > 0 && w.axle === 'f'; })[0];
    root.updateMatrixWorld(true);
    return { root: root, rig: rig, car: c, fw: fw, center: fw.pivot.getWorldPosition(new THREE.Vector3()) };
  }
  function boltWorld(fw, i) { return fw.wheel.userData.bolts[i].getWorldPosition(new THREE.Vector3()); }

  R('lift.loosen', {
    duration: 4, camera: { pos: [1.55, 0.62, 2.25], target: [1.3, 0.34, 0.6], fov: 30 }, ground: true, shadow: 2.5, thumbT: 1.6,
    build: function (ctx, K) {
      var T = K.T, w = wheelCloseup(ctx, K, false);
      var bolt = w.fw.wheel.userData.bolts[0];
      var holder = new THREE.Group(); bolt.add(holder);
      var bar = K.P.breakerBar(0.42); bar.rotation.x = PI / 2; bar.position.z = 0.06;
      holder.add(bar);
      var arrow = K.FX.rotArrow(0.07, 'ccw', 0xf5a524, 220, 0.006); arrow.position.z = 0.03; bolt.add(arrow);
      var start = -0.5;
      return {
        root: w.root,
        update: function (t) {
          var k = T.seg(t, 0.4, 1.8) - T.seg(t, 2.4, 3.6);
          holder.rotation.z = start + k * 1.1;
          bolt.children[1].rotation.y = k * 1.1; // head turns
        },
        cameraPath: function () {
          var cpos = w.center.clone().add(new THREE.Vector3(0.45, 0.25, 1.35));
          return { pos: cpos, target: w.center.clone().add(new THREE.Vector3(0.05, 0.04, 0)) };
        },
        labels: [{ text: V('↺ proti směru hodin', '↺ counter-clockwise'), at: function () { return boltWorld(w.fw, 0).add(new THREE.Vector3(0, 0.1, 0.05)); }, level: 'accent' }],
        captions: [
          { text: V('Povolit o ½ otáčky – kolo ještě stojí na zemi', 'Loosen ½ turn – wheel still on the ground') },
          { text: V('Nestoupat na klíč celou vahou', 'Do not stand on the bar with full weight'), level: 'info', show: [2, 4] }
        ]
      };
    }
  });

  R('lift.wheeloff', {
    duration: 10, camera: { pos: [1.0, 1.1, 3.4], target: [0.4, 0.25, 0.7], fov: 36 }, shadow: 3, thumbT: 6,
    build: function (ctx, K) {
      var T = K.T, w = wheelCloseup(ctx, K, true);
      var bolts = w.fw.wheel.userData.bolts;
      var order = [2, 4, 1, 3, 0]; // top bolt (index 0) last
      var fades = bolts.map(function (b) { return K.FX.fader(b); });
      var basePos = bolts.map(function (b) { return b.position.clone(); });
      var wheel = w.fw.wheel, wheelBase = { p: wheel.position.clone(), r: wheel.rotation.clone() };
      var fwPivotW = w.fw.pivot.getWorldPosition(new THREE.Vector3());
      var d = w.car.dims;
      // where the wheel ends up: lying flat under the sill, in world coords → convert into pivot space each frame
      var restW = new THREE.Vector3(d.xf - d.wr - 1.25, 0.12, d.W / 2 - 0.12);
      return {
        root: w.root,
        update: function (t) {
          order.forEach(function (bi, i) {
            var k = T.seg(t, 0.4 + i * 0.7, 0.9 + i * 0.7);
            bolts[bi].position.copy(basePos[bi]).add(new THREE.Vector3(0, 0, k * 0.08));
            fades[bi](1 - T.seg(t, 0.8 + i * 0.7, 1.1 + i * 0.7));
          });
          var off = T.seg(t, 4.3, 5.5), down = T.seg(t, 5.8, 7.6);
          wheel.position.copy(wheelBase.p);
          wheel.rotation.copy(wheelBase.r);
          wheel.position.z += off * 0.35;
          if (down > 0) {
            var pivotInv = new THREE.Matrix4().copy(w.fw.pivot.matrixWorld).invert();
            var target = restW.clone().applyMatrix4(pivotInv);
            var from = wheelBase.p.clone(); from.z += 0.35;
            wheel.position.copy(from.lerp(target, down));
            wheel.rotation.x = wheelBase.r.x - down * PI / 2;
          }
          if (t > 9.4) { var r = T.seg(t, 9.4, 10); bolts.forEach(function (b, i) { fades[i](r); b.position.copy(basePos[i]); }); wheel.position.copy(wheelBase.p); wheel.rotation.copy(wheelBase.r); }
        },
        labels: [
          { text: V('horní šroub naposledy', 'top bolt last'), at: function () { return boltWorld(w.fw, 0).add(new THREE.Vector3(0, 0.08, 0.05)); }, show: [0.4, 4], level: 'accent' },
          { text: V('kolo naplocho pod práh = pojistka', 'wheel flat under the sill = backup'), at: function () { return restW.clone().add(new THREE.Vector3(0, 0.12, 0.2)); }, show: [7.6, 9.4], level: 'ok' }
        ],
        captions: [
          { text: V('Šrouby do kříže, horní naposledy', 'Bolts in a star pattern, top one last'), show: [0, 4.3] },
          { text: V('Kolo uchopit na 3 a 9 hodinách, stáhnout k sobě', 'Grip at 3 and 9 o\'clock, pull towards you'), show: [4.3, 5.8] },
          { text: V('Kolo položit pod práh – kdyby vůz spadl, dopadne na kolo', 'Put the wheel under the sill – if the car falls, it lands on the wheel'), show: [5.8, 10], level: 'info' }
        ]
      };
    }
  });

  R('lift.lower', {
    duration: 9, camera: CAM_SIDE, shadow: 3, thumbT: 2,
    build: function (ctx, K) {
      var T = K.T, rig = liftRig(ctx, K), r = rig.restA / rig.maxA;
      return {
        root: rig.root,
        update: function (t) {
          var up = T.seg(t, 0.8, 2.0), out = T.seg(t, 2.4, 3.8), down = T.seg(t, 4.2, 7.2);
          var lift = (r + (1 - r) * up) * (1 - down);
          var drop = t < 0.8 ? 0.012 * (1 - T.seg(t, 0, 0.8)) : 0;
          if (t > 8.4) { var k = T.seg(t, 8.4, 9); lift = r * k; out = 1 - k; }
          rig.set({ lift: lift, standIn: 1 - out, jackDrop: drop });
        },
        labels: [{ text: V('stojan ven', 'stand out'), at: function () { return rig.stand.position.clone().add(new THREE.Vector3(0, 0.25, 0)); }, show: [2.2, 3.8] }],
        captions: [
          { text: V('1. Heverem nadzvednout', '1. Raise slightly with the jack'), show: [0, 2.2] },
          { text: V('2. Vyndat stojan', '2. Remove the stand'), show: [2.2, 4] },
          { text: V('3. Pomalu spustit – ruce a nohy pryč', '3. Lower slowly – hands and feet clear'), show: [4, 9], level: 'danger' }
        ]
      };
    }
  });

  R('lift.torque', {
    duration: 11, camera: { pos: [1.7, 0.7, 2.3], target: [1.3, 0.34, 0.6], fov: 30 }, shadow: 2.5, thumbT: 3,
    build: function (ctx, K) {
      var T = K.T, w = wheelCloseup(ctx, K, false);
      var bolts = w.fw.wheel.userData.bolts;
      var order = [0, 2, 4, 1, 3];
      var tw = K.P.torqueWrench(0.48); tw.rotation.x = PI / 2;
      var holder = new THREE.Group(); holder.add(tw); tw.position.z = 0.06;
      w.fw.wheel.add(holder);
      var torque = S.t(TORQUE[ctx.vehicle] || TORQUE.generic);
      var labels = order.map(function (bi, i) {
        return { text: String(i + 1), at: function () { return boltWorld(w.fw, bi).add(new THREE.Vector3(0, 0.045, 0.03)); }, show: [0.3 + i * 2, 11], level: 'accent' };
      });
      labels.push({ text: { cs: 'klik! ' + torque, en: 'click! ' + torque }, at: function () { return w.center.clone().add(new THREE.Vector3(0.25, -0.15, 0.2)); }, show: function (t) { var k = (t - 0.3) % 2; return t < 10.3 && k > 1.2 && k < 1.9; }, level: 'ok' });
      return {
        root: w.root,
        update: function (t) {
          var i = Math.min(4, Math.floor(Math.max(0, t - 0.3) / 2));
          var b = bolts[order[i]];
          holder.position.copy(b.position);
          var k = T.seg((t - 0.3) % 2, 0.4, 1.2);
          holder.rotation.z = -0.3 - k * 0.5;
        },
        cameraPath: function () {
          return { pos: w.center.clone().add(new THREE.Vector3(0.4, 0.3, 1.45)), target: w.center.clone().add(new THREE.Vector3(0.05, 0.03, 0)) };
        },
        labels: labels,
        captions: [
          { text: V('Do kříže, ve 2 krocích (½ momentu → plný moment)', 'Star pattern, in 2 passes (½ torque → full torque)') },
          { text: { cs: 'Moment: ' + torque, en: 'Torque: ' + torque }, level: 'accent' }
        ]
      };
    }
  });
})(window.STU);
