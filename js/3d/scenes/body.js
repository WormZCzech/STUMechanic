/* 3D scenes: bodywork – dent & rust repair, filler, primer, paint. */
(function (S) {
  'use strict';
  if (!window.THREE || !S.scene3d) return;
  var THREE = window.THREE, R = S.scene3d.register, PI = Math.PI;
  var V = function (cs, en) { return { cs: cs, en: en }; };
  function isAlu(v) { return v === 'mb-cl500-c216' || v === 'toyota-gr-yaris'; }

  var PY = 1.0;                       // panel centre height
  var CAM = { pos: [0.55, 1.28, 1.35], target: [0.02, 0.98, 0], fov: 34 };

  /** Curved body panel – a rear door skin (wheel-arch cut-out, swage line, handle recess, hemmed edge,
   *  e-coat grey inside) hanging on a tubular panel stand. Height field z = f(x, y) in panel space,
   *  facing +Z. Dent and repair patches follow the same surface. */
  function panelRig(ctx, K, o) {
    o = o || {};
    var W = 0.95, H = 0.6, nx = 96, ny = 60;
    var dent = { x: 0.05, y: 0.0, sx: 0.12, sy: 0.085, depth: o.depth == null ? 0.012 : o.depth };
    var k = { dent: o.dent == null ? 1 : o.dent };
    var SW = 0.185, HX = 0.33, HY = 0.232;               // swage line height, door handle position
    function f(x, y, dk) {
      var e = Math.exp(-((x - dent.x) * (x - dent.x) / (dent.sx * dent.sx) + (y - dent.y) * (y - dent.y) / (dent.sy * dent.sy)));
      var r = y - SW, lean = r > 0 ? -0.16 * r - 1.2 * r * r : 0;                 // surface leans in above the swage
      var ridge = 0.004 * Math.exp(-r * r / (0.012 * 0.012));                     // crisp character line
      var rec = -0.011 * Math.exp(-((x - HX) * (x - HX) / (0.07 * 0.07) + (y - HY) * (y - HY) / (0.024 * 0.024)));
      return -0.2 * x * x - 0.1 * y * y + 0.02 * y + lean + ridge + rec - dk * dent.depth * e;
    }
    // outline: slightly raked front edge, wheel-arch cut-out in the lower rear corner
    var ACX = W / 2 + 0.2, ACY = -H / 2 - 0.2, AR = 0.42;
    function xl(y) { return -W / 2 + 0.025 * (0.5 - y / H); }
    function xr(y) { var dy = y - ACY; return dy < AR ? Math.min(W / 2, ACX - Math.sqrt(AR * AR - dy * dy)) : W / 2; }
    var root = new THREE.Group(); root.position.set(0, PY, 0);
    var geo = new THREE.PlaneGeometry(W, H, nx, ny);
    var pos = geo.attributes.position;
    for (var q0 = 0; q0 < pos.count; q0++) {
      var y0 = pos.getY(q0), u0 = pos.getX(q0) / W + 0.5;
      pos.setX(q0, xl(y0) + (xr(y0) - xl(y0)) * u0);
    }
    var paint = K.M.carPaint(K.carSpec(ctx.vehicle).paint).clone();
    paint.side = THREE.FrontSide;
    var panel = new THREE.Mesh(geo, paint); root.add(panel);
    var inner = new THREE.Mesh(geo, K.M.clone('primerGrey', { color: 0x565b60, side: THREE.BackSide, roughness: 0.6 })); root.add(inner);
    // hemmed edge following the outline
    var edge = [], i, j;
    for (i = 0; i <= 40; i++) { var ex = xl(H / 2) + (xr(H / 2) - xl(H / 2)) * i / 40; edge.push([ex, H / 2]); }
    for (j = 1; j <= 40; j++) { var ey = H / 2 - H * j / 40; edge.push([xr(ey), ey]); }
    for (i = 1; i <= 40; i++) { var ex2 = xr(-H / 2) + (xl(-H / 2) - xr(-H / 2)) * i / 40; edge.push([ex2, -H / 2]); }
    for (j = 1; j < 40; j++) { var ey2 = -H / 2 + H * j / 40; edge.push([xl(ey2), ey2]); }
    var hem = new THREE.Mesh(K.G.tube(edge.map(function (p) { return [p[0], p[1], f(p[0], p[1], 0) - 0.0035]; }), 0.0045, true, 320, 6), paint);
    root.add(hem);
    // door handle in its recess + lock cylinder
    var handle = new THREE.Group();
    var bar = K.mesh(K.G.rbox(0.125, 0.02, 0.014, 0.006), 'chrome'); bar.position.z = 0.012; handle.add(bar);
    [-0.05, 0.05].forEach(function (hx) { var foot = K.mesh(K.G.rbox(0.02, 0.018, 0.014, 0.004), 'chrome'); foot.position.set(hx, 0, 0.004); handle.add(foot); });
    var lock = K.mesh(K.G.cylZ(0.008, 0.004, 20), 'chrome'); lock.position.set(0.09, -0.004, 0.006); handle.add(lock);
    handle.position.set(HX, HY, f(HX, HY, 0)); handle.rotation.x = -0.17; root.add(handle);
    // tubular panel stand: two A-frames with rubber-coated hooks and a padded upper rest
    var stand = new THREE.Group(), frameMat = K.M.clone('plasticGrey', { color: 0x27303b, metalness: 0.35, roughness: 0.45 });
    var hooks = [-0.33, 0.2], zr = -0.44, zf = 0.3, yF = -PY + 0.012;
    function tubeM(pts, r, mat) { return K.mesh(K.G.tube(pts, r, false, Math.max(8, pts.length * 6), 10), mat); }
    hooks.forEach(function (hx) {
      var zb = f(hx, -H / 2, 0), apex = [hx, -H / 2 - 0.045, zb - 0.06];
      stand.add(tubeM([apex, [hx, yF, zr]], 0.013, frameMat));
      stand.add(tubeM([[hx, -H / 2 - 0.2, zb - 0.06 + (zr - zb + 0.06) * 0.24], [hx, yF, zf]], 0.013, frameMat));
      stand.add(tubeM([apex, [hx, -0.05, zb - 0.075], [hx, 0.2, f(hx, 0.2, 0) - 0.05]], 0.011, frameMat));
      stand.add(tubeM([[hx, -H / 2 - 0.02, zb - 0.062], [hx, -H / 2 - 0.05, zb - 0.045], [hx, -H / 2 - 0.05, zb + 0.004], [hx, -H / 2 - 0.036, zb + 0.022], [hx, -H / 2 - 0.012, zb + 0.026]], 0.0075, 'toolRed'));
      var pad = K.mesh(K.G.cylZ(0.022, 0.022, 20), 'rubber'); pad.position.set(hx, 0.2, f(hx, 0.2, 0) - 0.017); stand.add(pad);
      [zr, zf].forEach(function (z) { var cap = K.mesh(K.G.cyl(0.017, 0.024, 16), 'rubber'); cap.position.set(hx, yF, z); stand.add(cap); });
    });
    [[-0.62, 0.52], [-0.3, 0.74]].forEach(function (b) {
      var zz = -0.1 + (zr + 0.1) * b[1];
      stand.add(tubeM([[hooks[0], b[0], zz], [hooks[1], b[0], zz]], 0.01, frameMat));
    });
    var chain = tubeM([[hooks[0], -0.72, 0.105], [(hooks[0] + hooks[1]) / 2, -0.76, 0.1], [hooks[1], -0.72, 0.105]], 0.003, 'steel'); stand.add(chain);
    root.add(stand);
    var patches = [];
    function setDent(dk) {
      if (Math.abs(dk - k.dent) < 1e-4 && k.inited) return;
      k.dent = dk; k.inited = true;
      for (var q = 0; q < pos.count; q++) pos.setZ(q, f(pos.getX(q), pos.getY(q), dk));
      pos.needsUpdate = true; geo.computeVertexNormals();
      patches.forEach(function (p) { p.userData.refresh(); });
    }
    /** Circular patch following the surface. off(d) = offset above surface at radius d (0..r). */
    function patch(r, off, mat, cx, cy, segs) {
      cx = cx == null ? dent.x : cx; cy = cy == null ? dent.y : cy;
      var g = new THREE.RingGeometry(0.0001, r, segs || 64, 18);
      var pp = g.attributes.position;
      var base = [];
      for (var a = 0; a < pp.count; a++) base.push([pp.getX(a), pp.getY(a)]);
      var m = new THREE.Mesh(g, typeof mat === 'string' ? K.M[mat] : mat);
      m.userData.offScale = 1;
      m.userData.refresh = function () {
        for (var b = 0; b < pp.count; b++) {
          var x = base[b][0] + cx, y = base[b][1] + cy, d = Math.hypot(base[b][0], base[b][1]) / r;
          pp.setXYZ(b, x, y, f(x, y, k.dent) + off(d) * m.userData.offScale);
        }
        pp.needsUpdate = true; g.computeVertexNormals();
      };
      m.userData.refresh();
      m.userData.noShadow = true;
      root.add(m); patches.push(m);
      return m;
    }
    function surf(x, y, lift) { return new THREE.Vector3(x, y + PY, f(x, y, k.dent) + (lift || 0)); }
    setDent(k.dent);
    return { root: root, setDent: setDent, patch: patch, f: f, surf: surf, dent: dent, paint: paint, W: W, H: H, k: k };
  }

  /* ----------------------------------------------------------------- props */
  /** Workshop bench: beech top on a welded steel frame with a lower shelf. Top surface at y = h. */
  function workbench(K, w, d, h) {
    var g = new THREE.Group(), fm = K.M.clone('plasticGrey', { color: 0x2d3640, metalness: 0.4, roughness: 0.5 });
    var top = K.mesh(K.G.rbox(w, 0.045, d, 0.008), 'wood'); top.position.y = h - 0.0225; g.add(top);
    var lx = w / 2 - 0.06, lz = d / 2 - 0.05;
    [-lx, lx].forEach(function (x) { [-lz, lz].forEach(function (z) {
      var leg = K.mesh(K.G.box(0.04, h - 0.045, 0.04, 0.003), fm); leg.position.set(x, (h - 0.045) / 2, z); g.add(leg);
      var foot = K.mesh(K.G.box(0.06, 0.006, 0.06), 'steelDark'); foot.position.set(x, 0.003, z); g.add(foot);
    }); });
    [h - 0.075, 0.22].forEach(function (y) {
      [-lz, lz].forEach(function (z) { var r = K.mesh(K.G.box(lx * 2, 0.03, 0.03, 0.002), fm); r.position.set(0, y, z); g.add(r); });
      [-lx, lx].forEach(function (x) { var r = K.mesh(K.G.box(0.03, 0.03, lz * 2, 0.002), fm); r.position.set(x, y, 0); g.add(r); });
    });
    var shelf = K.mesh(K.G.box(lx * 2 - 0.02, 0.012, lz * 2 - 0.02), K.M.clone('steelDark', { roughness: 0.6 })); shelf.position.y = 0.241; g.add(shelf);
    return g;
  }

  /* ----------------------------------------------------------------- tools */
  /** Random-orbit (DA) sander. Abrasive disc in the z = 0 plane facing -Z, machine towards +Z, handle towards -Y. */
  function sander(K) {
    var g = new THREE.Group();
    var disc = K.mesh(K.G.cylZ(0.075, 0.0016, 48), K.M.clone('padFriction', { color: 0x9a8257 })); g.add(disc);
    var pad = new THREE.Group();
    var foam = K.mesh(K.G.latheZ([[0.0, 0.0016], [0.075, 0.0016], [0.075, 0.011], [0.06, 0.016], [0.03, 0.022], [0, 0.022]], 48), 'plasticBlack'); pad.add(foam);
    var mark = K.mesh(K.G.box(0.02, 0.006, 0.002), 'toolYellow'); mark.position.set(0.05, 0, 0.0145); pad.add(mark);   // makes the spin visible
    g.add(pad);
    var skirt = K.mesh(K.G.latheZ([[0.05, 0.02], [0.066, 0.022], [0.07, 0.034], [0.05, 0.04]], 40), 'plasticBlack'); g.add(skirt);
    var bodyM = K.M.clone('toolYellow', { color: 0xd6dbe0, roughness: 0.4 });
    var body = K.mesh(K.G.latheZ([[0.03, 0.034], [0.047, 0.04], [0.049, 0.078], [0.043, 0.092], [0.0, 0.092]], 40), bodyM); g.add(body);
    var palm = K.mesh(K.G.latheZ([[0.041, 0.09], [0.045, 0.1], [0.04, 0.116], [0.024, 0.128], [0, 0.131]], 40), 'gripRubber'); g.add(palm);
    var neck = K.mesh(K.G.rbox(0.04, 0.05, 0.038, 0.012), bodyM); neck.position.set(0, -0.055, 0.064); g.add(neck);
    var grip = K.mesh(K.G.cyl(0.019, 0.12, 24), 'gripRubber'); grip.position.set(0, -0.135, 0.064); g.add(grip);
    var lever = K.mesh(K.G.rbox(0.018, 0.1, 0.005, 0.002), 'steelDark'); lever.position.set(0, -0.11, 0.09); lever.rotation.x = 0.1; g.add(lever);
    var port = K.mesh(K.G.cyl(0.016, 0.06, 20), 'plasticBlack'); port.position.set(0, -0.085, 0.03); port.rotation.x = -0.25; g.add(port);
    var hose = K.mesh(K.G.tube([[0, -0.11, 0.024], [0, -0.2, 0.02], [0.02, -0.34, 0.06], [0.1, -0.52, 0.14]], 0.015, false, 60, 10), 'plasticGrey'); g.add(hose);
    for (var i = 0; i < 5; i++) { var cuff = K.mesh(K.G.torus(0.0165, 0.0022, PI * 2, 16), 'plasticBlack'); cuff.rotation.x = PI / 2; cuff.position.set(0, -0.118 - i * 0.012, 0.0232 - i * 0.0005); g.add(cuff); }
    var air = K.mesh(K.G.tube([[0, -0.195, 0.064], [-0.01, -0.3, 0.09], [-0.06, -0.5, 0.2]], 0.006, false, 40, 8), K.M.clone('rubber', { color: 0x1d4f9e })); g.add(air);
    var fit = K.mesh(K.G.cyl(0.009, 0.02, 12), 'brass'); fit.position.set(0, -0.2, 0.064); g.add(fit);
    g.userData.pad = pad; g.userData.disc = disc;
    return g;
  }
  /** Rubber sanding block wrapped with paper. Paper face in the z = 0 plane. */
  function block(K, wet) {
    var g = new THREE.Group();
    var rub = K.mesh(K.G.rbox(0.13, 0.066, 0.03, 0.01), wet ? K.M.clone('rubber', { color: 0x1f4a8a }) : 'rubber'); rub.position.z = 0.0175; g.add(rub);
    [-0.018, 0.018].forEach(function (y) { var groove = K.mesh(K.G.cylX(0.006, 0.1, 12), 'plasticBlack'); groove.position.set(0, y * 1.9, 0.02); groove.scale.z = 0.5; g.add(groove); });
    var paperM = K.M.clone('padFriction', { color: wet ? 0x2b2f3a : 0x9b8659 });
    var p = K.mesh(K.G.box(0.134, 0.07, 0.0016), paperM); p.position.z = 0.0008; g.add(p);
    [-1, 1].forEach(function (sd) { var flap = K.mesh(K.G.box(0.134, 0.0014, 0.022), paperM); flap.position.set(0, sd * 0.0345, 0.011); g.add(flap); });
    return g;
  }
  /** Gravity-feed HVLP spray gun. Nozzle at the origin spraying towards -Z, handle -Y, cup +Y. */
  function sprayGun(K, cupMat, liquid) {
    var g = new THREE.Group();
    var cap = K.mesh(K.G.latheZ([[0.0, -0.002], [0.012, -0.002], [0.022, 0.002], [0.023, 0.013], [0.019, 0.016], [0, 0.016]], 28), 'chrome'); g.add(cap);
    [-1, 1].forEach(function (sd) { var horn = K.mesh(K.G.rbox(0.008, 0.012, 0.014, 0.003), 'chrome'); horn.position.set(0, sd * 0.019, -0.006); g.add(horn); });
    var tip = K.mesh(K.G.latheZ([[0, -0.007], [0.002, -0.007], [0.005, -0.002], [0, -0.002]], 12), 'brass'); g.add(tip);
    var ring = K.mesh(K.G.cylZ(0.0245, 0.008, 28), K.M.clone('alu', { color: 0x9aa0a8 })); ring.position.z = 0.021; g.add(ring);
    var barrel = K.mesh(K.G.latheZ([[0, 0.016], [0.017, 0.018], [0.018, 0.05], [0.02, 0.085], [0, 0.085]], 24), 'alu'); g.add(barrel);
    // body + handle: side profile (z, y) extruded across x
    var prof = [[0.06, 0.024], [0.135, 0.026], [0.146, 0.012], [0.146, -0.02], [0.156, -0.15], [0.15, -0.165], [0.122, -0.165], [0.116, -0.15], [0.112, -0.04], [0.09, -0.024], [0.06, -0.022]];
    var bg = K.G.extrude(prof.map(function (p) { return [-p[0], p[1]]; }), 0.03, 0.007); bg.rotateY(PI / 2);
    g.add(K.mesh(bg, 'alu'));
    var trig = K.G.extrude([[-0.088, -0.012], [-0.096, -0.014], [-0.103, -0.1], [-0.094, -0.112], [-0.09, -0.1]], 0.012, 0.002); trig.rotateY(PI / 2);
    g.add(K.mesh(trig, 'chrome'));
    [[0.02, 0.006], [-0.006, 0.012]].forEach(function (kn, i) { var knob = K.mesh(K.G.cylZ(0.009 - i * 0.002, 0.018, 16), 'chrome'); knob.position.set(0, kn[0], 0.154); g.add(knob); });
    var fan = K.mesh(K.G.cylX(0.007, 0.014, 14), 'chrome'); fan.position.set(0.02, 0.012, 0.125); g.add(fan);
    // cup on an angled neck
    var neck = K.mesh(K.G.cyl(0.011, 0.035, 16), 'alu'); neck.position.set(0, 0.04, 0.062); g.add(neck);
    var cupG = new THREE.Group(); cupG.position.set(0, 0.056, 0.062);
    var cup = K.mesh(K.G.lathe([[0.011, 0], [0.02, 0.006], [0.044, 0.04], [0.047, 0.118], [0.045, 0.118], [0.042, 0.041], [0.018, 0.009], [0.011, 0.004]], 32), cupMat || K.M.clone('glassClear', { opacity: 0.32, side: THREE.DoubleSide })); cupG.add(cup);
    if (liquid != null) { var liq = K.mesh(K.G.lathe([[0, 0.012], [0.019, 0.012], [0.041, 0.042], [0.0435, 0.085], [0, 0.085]], 28), K.M.clone('plasticWhite', { color: liquid, roughness: 0.25 })); cupG.add(liq); }
    var lid = K.mesh(K.G.revolve([[0, 0.116], [0.049, 0.116], [0.05, 0.126], [0.03, 0.132], [0, 0.132]], 32), 'plasticBlack'); cupG.add(lid);
    var vent = K.mesh(K.G.cyl(0.004, 0.008, 10), 'plasticBlack'); vent.position.set(0.02, 0.135, 0); cupG.add(vent);
    g.add(cupG);
    // air inlet, mini regulator with gauge, hose
    var inlet = K.mesh(K.G.cyl(0.008, 0.02, 14), 'brass'); inlet.position.set(0, -0.174, 0.136); g.add(inlet);
    var reg = K.mesh(K.G.cyl(0.012, 0.03, 16), 'chrome'); reg.position.set(0, -0.198, 0.136); g.add(reg);
    var gauge = K.mesh(K.G.cylX(0.017, 0.012, 24), 'blackOxide'); gauge.position.set(0.016, -0.198, 0.136); g.add(gauge);
    var face = K.mesh(K.G.cylX(0.0145, 0.002, 24), 'plasticWhite'); face.position.set(0.0225, -0.198, 0.136); g.add(face);
    var hose = K.mesh(K.G.tube([[0, -0.21, 0.136], [0, -0.36, 0.17], [0.06, -0.5, 0.26], [0.16, -0.66, 0.36]], 0.007, false, 60, 8), K.M.clone('rubber', { color: 0x1d4f9e })); g.add(hose);
    return g;
  }
  /** Mist cone from the gun nozzle towards -Z. */
  function mist(K, color) {
    var p = K.FX.puff(color, 22, 0.09, 0.26);
    var holder = new THREE.Group(); holder.add(p.group); p.group.rotation.x = -PI / 2;
    return { group: holder, update: p.update };
  }
  /** Flexible plastic filler spreader (blade edge towards -Y). */
  function spreader(K) {
    var g = new THREE.Group(), m = K.M.clone('toolYellow', { transparent: true, opacity: 0.93, roughness: 0.35 });
    var b = K.mesh(K.G.extrude([[-0.05, 0.036], [0.05, 0.036], [0.058, -0.036], [-0.058, -0.036]], 0.0022, 0.0008), m); g.add(b);
    var rib = K.mesh(K.G.rbox(0.096, 0.012, 0.005, 0.002), m); rib.position.set(0, 0.03, 0); g.add(rib);
    return g;
  }
  /** Panel-beating hammer: striking face at the origin facing -Z, head towards +Z, handle towards +X. */
  function bodyHammer(K) {
    var g = new THREE.Group();
    var head = K.mesh(K.G.latheZ([[0, 0.0], [0.016, 0.0], [0.0175, 0.003], [0.0175, 0.012], [0.011, 0.02], [0.011, 0.062], [0.013, 0.07], [0.008, 0.098], [0.002, 0.104], [0, 0.104]], 28), 'steel'); g.add(head);
    var eye = K.mesh(K.G.rbox(0.026, 0.026, 0.03, 0.006), 'steel'); eye.position.z = 0.046; g.add(eye);
    var handle = K.mesh(K.G.lathe([[0.0, 0], [0.011, 0], [0.0095, 0.1], [0.012, 0.21], [0.0145, 0.28], [0.012, 0.3], [0, 0.302]], 16), 'wood'); handle.rotation.z = -PI / 2; handle.position.set(0.006, 0, 0.046); handle.scale.z = 1.25; g.add(handle);
    return g;
  }
  /** Heel dolly (polished steel, crowned working face towards +Z). */
  function dollyBlock(K) {
    var geo = K.G.extrude([[-0.034, -0.02], [0.03, -0.024], [0.036, 0.0], [0.03, 0.02], [0.0, 0.026], [-0.03, 0.022], [-0.038, 0.004]], 0.052, 0.008, 6);
    geo.rotateX(PI / 2);
    return K.mesh(geo, K.M.clone('steel', { roughness: 0.16 }));
  }
  function faded(K, mesh, start) {
    var mat = mesh.material.clone(); mat.userData = {}; mat.transparent = true; mesh.material = mat;
    var base = mat.opacity;
    var set = function (k) { mesh.visible = k > 0.01; mat.opacity = base * k; mat.depthWrite = k > 0.95; };
    set(start == null ? 0 : start);
    return set;
  }

  /** Common scene wrapper for panel scenes. */
  function sceneOn(ctx, K, o) {
    var p = panelRig(ctx, K, o);
    var root = new THREE.Group(); root.add(p.root);
    return { p: p, root: root };
  }

  /* --------------------------------------------------------------- assess */
  R('body.assess', {
    duration: 9, camera: { pos: [0.75, 1.3, 1.25], target: [0.03, 0.98, 0], fov: 34 }, shadow: 1.5, thumbT: 3,
    build: function (ctx, K) {
      var T = K.T, s = sceneOn(ctx, K, { dent: 1, depth: 0.016 });
      // strip lights whose reflections reveal the dent
      var lights = new THREE.Group();
      for (var i = 0; i < 4; i++) {
        var tube = K.mesh(K.G.cylX(0.012, 1.4, 16), 'lightWhite'); tube.position.set(0, 1.5 + i * 0.1, 0.9 + i * 0.05); lights.add(tube);
      }
      s.root.add(lights);
      var lamp = new THREE.Group();     // LED inspection bar with rubber end caps, handle and hook
      var lh = K.mesh(K.G.rbox(0.3, 0.042, 0.03, 0.01), K.M.clone('alu', { color: 0x30343a, roughness: 0.4 })); lamp.add(lh);
      var lled = K.mesh(K.G.rbox(0.27, 0.026, 0.006, 0.002), 'lightWhite'); lled.position.z = 0.0155; lamp.add(lled);
      [-1, 1].forEach(function (sd) { var capE = K.mesh(K.G.rbox(0.03, 0.05, 0.038, 0.01), 'rubber'); capE.position.x = sd * 0.15; lamp.add(capE); });
      var lgrip = K.mesh(K.G.cylX(0.016, 0.1, 16), 'gripRubber'); lgrip.position.x = 0.215; lamp.add(lgrip);
      var lhook = K.mesh(K.G.torus(0.015, 0.0025, PI * 1.4, 16), 'steel'); lhook.position.set(-0.17, 0.02, 0); lamp.add(lhook);
      lamp.rotation.x = -0.4; s.root.add(lamp);
      var alu = isAlu(ctx.vehicle);
      var mag = new THREE.Group();
      // horseshoe magnet: red enamelled bow, bare steel pole faces (poles at y = -0.012)
      var bowPts = [[-0.012, 0.004, 0], [-0.012, 0.03, 0], [-0.0095, 0.042, 0], [0, 0.048, 0], [0.0095, 0.042, 0], [0.012, 0.03, 0], [0.012, 0.004, 0]];
      var bow = K.mesh(K.G.tube(bowPts, 0.0065, false, 48, 12), K.M.clone('toolRed', { roughness: 0.3 })); bow.scale.z = 1.25; mag.add(bow);
      [-1, 1].forEach(function (sd) { var tip = K.mesh(K.G.cyl(0.0066, 0.018, 16), K.M.clone('steel', { roughness: 0.2 })); tip.position.set(sd * 0.012, -0.004, 0); tip.scale.z = 1.25; mag.add(tip); });
      mag.scale.setScalar(2.2); s.root.add(mag);
      var target = s.p.surf(0.32, -0.12, 0.012);
      return {
        root: s.root,
        update: function (t) {
          var sw = T.seg(t, 0.3, 3.5);
          lamp.position.set(-0.45 + 0.9 * sw, 1.32, 0.35);
          var inK = T.seg(t, 4.0, 5.2);
          mag.position.set(target.x + 0.25 * (1 - inK), target.y + 0.05 * (1 - inK), target.z + 0.01 + 0.25 * (1 - inK));
          mag.rotation.set(PI / 2 - 0.2, 0, 0);
          if (alu) {
            var fall = T.seg(t, 5.6, 6.6);
            mag.position.y -= fall * 0.62; mag.position.z += fall * 0.12; mag.rotation.z = fall * 1.4;
          }
        },
        labels: [
          { text: V('promáčklina', 'dent'), at: s.p.surf(s.p.dent.x, s.p.dent.y - 0.1, 0.01), show: [1.5, 9], level: 'accent' },
          { text: ctx.vehicle === 'generic' ? V('Magnet drží = ocel · nedrží = hliník / plast', 'Magnet sticks = steel · not = aluminium / plastic')
            : alu ? V('Magnet nedrží = hliník!', 'Magnet falls = aluminium!') : V('Magnet drží = ocelový díl', 'Magnet sticks = steel panel'),
            at: function () { return mag.position.clone().add(new THREE.Vector3(0, 0.08, 0)); }, show: [5.4, 9], level: alu ? 'danger' : 'ok' }
        ],
        captions: [
          { text: V('Odraz rovných čar odhalí promáčklinu', 'Reflected straight lines reveal the dent'), show: [0, 4] },
          { text: V('Test magnetem: ocel × hliník / plast', 'Magnet test: steel vs aluminium / plastic'), show: [4, 9] },
          { text: V('Prorezavělé / strukturální díly → karosárna', 'Rust-through / structural parts → body shop'), level: 'info', show: [6, 9] },
          { text: V('Jumper: velké rovné plechy – při ohřevu / natažení se „vyboulí“ (oil-canning)', 'Jumper: large flat panels – heat or stretching makes them "oil-can"'), level: 'info', show: ctx.vehicle === 'citroen-jumper-22hdi' ? [0, 4] : [99, 99] }
        ]
      };
    }
  });

  /* ------------------------------------------------------------------ ppe */
  R('body.ppe', {
    duration: 8, camera: { pos: [0.3, 1.45, 1.75], target: [0.16, 0.62, 0], fov: 36 }, shadow: 1.6, thumbT: 2,
    build: function (ctx, K) {
      var root = new THREE.Group();
      root.add(workbench(K, 1.25, 0.62, 0.825));
      var items = new THREE.Group(); items.position.y = 0.83; root.add(items);
      // half-mask respirator: TPE facepiece, twin bayonet A2P3 cartridges, exhalation valve, head harness
      var mask = new THREE.Group();
      var tpe = K.M.clone('rubber', { color: 0x2c3138, roughness: 0.7 });
      var face = K.mesh(K.G.latheZ([[0.0, 0.058], [0.022, 0.056], [0.046, 0.042], [0.062, 0.018], [0.068, -0.01], [0.064, -0.03], [0.058, -0.034]], 36), tpe); face.scale.set(1, 1.12, 1); mask.add(face);
      var seal = K.mesh(K.G.torus(0.061, 0.006, PI * 2, 36), tpe); seal.scale.set(1, 1.12, 1); seal.position.z = -0.032; mask.add(seal);
      var nose = K.mesh(K.G.rbox(0.05, 0.05, 0.03, 0.014), tpe); nose.position.set(0, 0.058, 0.012); nose.rotation.x = -0.55; mask.add(nose);
      var cartM = K.M.clone('plasticGrey', { color: 0x7a4f28, roughness: 0.55 });
      [-1, 1].forEach(function (sd) {
        var c = new THREE.Group();
        c.add(K.mesh(K.G.revolve([[0, 0], [0.018, 0], [0.018, 0.008], [0.041, 0.01], [0.044, 0.014], [0.044, 0.04], [0.041, 0.044], [0, 0.044]], 36), cartM));
        var pre = K.mesh(K.G.revolve([[0, 0.044], [0.043, 0.044], [0.0445, 0.047], [0.0445, 0.054], [0.04, 0.057], [0, 0.057]], 36), 'plasticWhite'); c.add(pre);
        for (var r = 1; r <= 3; r++) { var gr = K.mesh(K.G.torus(0.01 * r, 0.0014, PI * 2, 24), 'plasticGrey'); gr.rotation.x = PI / 2; gr.position.y = 0.0575; c.add(gr); }
        var band = K.mesh(K.G.cyl(0.0446, 0.01, 36), K.M.clone('plasticWhite', { color: 0xe8e2d0 })); band.position.y = 0.03; c.add(band);
        c.rotation.set(PI / 2, 0, -sd * 0.62); c.position.set(sd * 0.05, -0.012, 0.02);
        mask.add(c);
      });
      var valve = K.mesh(K.G.latheZ([[0, 0.012], [0.018, 0.012], [0.024, 0.004], [0.025, -0.004], [0, -0.004]], 24), 'plasticBlack'); valve.position.set(0, -0.012, 0.058); mask.add(valve);
      for (var vg = -1; vg <= 1; vg++) { var slot = K.mesh(K.G.box(0.026, 0.003, 0.002), 'plasticGrey'); slot.position.set(0, -0.012 + vg * 0.008, 0.0705); mask.add(slot); }
      var strapM = K.M.clone('fabric', { color: 0x3a3d42 });
      [0.03, -0.035].forEach(function (yy, si) {
        var st = K.mesh(K.G.tube([[-0.064, yy, -0.01], [-0.085, yy + 0.01, -0.07], [-0.05, yy + 0.02 - si * 0.03, -0.13], [0.05, yy + 0.02 - si * 0.03, -0.13], [0.085, yy + 0.01, -0.07], [0.064, yy, -0.01]], 0.0045, false, 60, 6), strapM); st.scale.y = 1; mask.add(st);
      });
      var cradle = K.mesh(K.G.rbox(0.11, 0.05, 0.006, 0.003), tpe); cradle.position.set(0, 0.03, -0.132); mask.add(cradle);
      mask.position.set(-0.34, 0.075, 0.02); mask.rotation.x = -0.25; items.add(mask);
      // sealed safety goggles: soft frame, one-piece lens, indirect vents, elastic strap with buckles
      var gog = new THREE.Group();
      var fr = K.M.clone('plasticGrey', { color: 0x4d5560, transparent: true, opacity: 0.92, roughness: 0.5 });
      var frame = K.mesh(K.G.rbox(0.172, 0.076, 0.05, 0.024), fr); gog.add(frame);
      var lens = K.mesh(K.G.rbox(0.158, 0.062, 0.012, 0.005), 'lens'); lens.position.z = 0.022; gog.add(lens);
      var bridge = K.mesh(K.G.rbox(0.03, 0.03, 0.052, 0.012), fr); bridge.position.set(0, -0.03, 0); gog.add(bridge);
      [-1, 1].forEach(function (sd) {
        [0.02, -0.005].forEach(function (yy) { var vent = K.mesh(K.G.cyl(0.006, 0.006, 12), 'plasticBlack'); vent.position.set(sd * 0.05, 0.039, yy - 0.005); gog.add(vent); });
        var buckle = K.mesh(K.G.rbox(0.012, 0.03, 0.02, 0.004), 'plasticBlack'); buckle.position.set(sd * 0.09, 0, -0.01); gog.add(buckle);
      });
      var band2 = K.mesh(K.G.tube([[-0.09, 0, -0.012], [-0.1, 0, -0.07], [-0.055, 0, -0.125], [0.055, 0, -0.125], [0.1, 0, -0.07], [0.09, 0, -0.012]], 0.004, false, 60, 6), K.M.clone('fabric', { color: 0x20242a })); band2.scale.y = 5; gog.add(band2);
      gog.position.set(0, 0.04, 0.04); gog.rotation.x = -0.12; items.add(gog);
      // nitrile gloves, lying flat (plus the dispenser box behind them)
      var nit = K.M.clone('nitrile', { color: 0x3b7bd8, roughness: 0.5 });
      var glove = K.P.glove(nit, { curl: 0.06 }); glove.rotation.set(-PI / 2, 0, 0.3); glove.position.set(0.3, 0.017, 0.06); items.add(glove);
      var glove2 = K.P.glove(nit, { curl: 0.1 }); glove2.rotation.set(-PI / 2, 0, -0.25); glove2.position.set(0.42, 0.019, 0.0); glove2.scale.x = -1; items.add(glove2);
      var gbox = K.mesh(K.G.box(0.24, 0.07, 0.125, 0.002), K.M.clone('paper', { color: 0x2a5fb0 })); gbox.position.set(0.36, 0.035, -0.19); items.add(gbox);
      var gslot = K.mesh(K.G.rbox(0.12, 0.002, 0.05, 0.001), nit); gslot.position.set(0.36, 0.0705, -0.19); items.add(gslot);
      // 6 kg powder extinguisher: cylinder with skirt, valve with levers, gauge, hose and nozzle, label
      var ext = new THREE.Group();
      var redE = K.M.clone('toolRed', { color: 0xc8161c, roughness: 0.28, metalness: 0.2 });
      ext.add(K.mesh(K.G.revolve([[0, 0.012], [0.07, 0.012], [0.075, 0.02], [0.075, 0.4], [0.066, 0.44], [0.04, 0.468], [0.024, 0.474], [0.024, 0.49], [0, 0.49]], 40, true), redE));
      var skirt = K.mesh(K.G.revolve([[0, 0], [0.077, 0], [0.078, 0.03], [0.075, 0.034]], 40), 'plasticBlack'); ext.add(skirt);
      var lab = K.mesh(K.G.cyl(0.0756, 0.15, 40), K.M.clone('plasticWhite', { roughness: 0.4 })); lab.position.y = 0.25; ext.add(lab);
      [0.3, 0.2].forEach(function (yy, bi) { var stripe = K.mesh(K.G.cyl(0.0759, bi ? 0.03 : 0.018, 40), bi ? redE : 'plasticBlack'); stripe.position.y = yy; ext.add(stripe); });
      var vb = K.mesh(K.G.cyl(0.02, 0.05, 20), 'brass'); vb.position.y = 0.515; ext.add(vb);
      var lev1 = K.mesh(K.G.rbox(0.13, 0.012, 0.03, 0.005), 'plasticBlack'); lev1.position.set(-0.045, 0.535, 0); ext.add(lev1);
      var lev2 = K.mesh(K.G.rbox(0.14, 0.012, 0.03, 0.005), redE); lev2.position.set(-0.05, 0.575, 0); lev2.rotation.z = -0.22; ext.add(lev2);
      var pin = K.mesh(K.G.torus(0.014, 0.002, PI * 2, 16), 'steel'); pin.position.set(0.01, 0.55, 0.03); ext.add(pin);
      var gaugeE = K.mesh(K.G.cylZ(0.017, 0.012, 20), 'brass'); gaugeE.position.set(0, 0.51, 0.026); ext.add(gaugeE);
      var gfE = K.mesh(K.G.cylZ(0.0145, 0.002, 20), K.M.clone('plasticWhite', { color: 0x58b05a })); gfE.position.set(0, 0.51, 0.033); ext.add(gfE);
      var hose = K.mesh(K.G.tube([[0.02, 0.51, 0], [0.07, 0.5, 0.0], [0.092, 0.42, 0.0], [0.092, 0.2, 0.0]], 0.009, false, 40, 10), 'rubber'); ext.add(hose);
      var nozz = K.mesh(K.G.revolve([[0, 0], [0.012, 0], [0.01, 0.07], [0, 0.07]], 16), 'plasticBlack'); nozz.position.set(0.092, 0.13, 0); ext.add(nozz);
      var clip = K.mesh(K.G.rbox(0.03, 0.02, 0.03, 0.005), 'plasticBlack'); clip.position.set(0.084, 0.25, 0); ext.add(clip);
      ext.position.set(0.74, 0, 0.16); root.add(ext);
      return {
        root: root,
        update: function (t) {
          var pulse = function (o, a) { var s = 1 + 0.06 * Math.max(0, Math.sin((t - a) * PI)) * (t > a && t < a + 1 ? 1 : 0); o.scale.setScalar(s); };
          pulse(mask, 0.5); pulse(gog, 1.5); pulse(glove, 2.5);
          items.rotation.y = Math.sin(t * PI / 4) * 0.12;
        },
        labels: [
          { text: V('Polomaska A2P3', 'A2P3 half mask'), at: function () { return mask.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.1, 0)); }, show: [0.4, 8] },
          { text: V('Uzavřené brýle', 'Sealed goggles'), at: function () { return gog.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.08, 0)); }, show: [1.4, 8] },
          { text: V('Nitrilové rukavice', 'Nitrile gloves'), at: function () { return glove.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0.03, 0.1, 0)); }, show: [2.4, 8] },
          { text: V('Hasicí přístroj', 'Fire extinguisher'), at: [0.74, 0.66, 0.16], show: [3.4, 8] }
        ],
        captions: [
          { text: V('2K laky = isokyanáty → bez masky nestříkat!', '2K paints = isocyanates → never spray without a mask!'), level: 'danger' },
          { text: V('Isokyanáty – jen s maskou s přívodem vzduchu / A2P3', 'Isocyanates – supplied-air / A2P3 mask only'), show: [2, 8] },
          { text: V('Broušení: respirátor P2/P3 · odsávání · hasicí přístroj', 'Sanding: P2/P3 respirator · extraction · extinguisher'), show: [4, 8], level: 'info' }
        ]
      };
    }
  });

  /* ---------------------------------------------------------------- clean */
  R('body.clean', {
    duration: 7, camera: CAM, shadow: 1.5, thumbT: 2,
    build: function (ctx, K) {
      var T = K.T, s = sceneOn(ctx, K, { dent: 1 });
      // folded microfibre cloth
      var cloth = new THREE.Group(), clM = K.M.clone('fabric', { color: 0xe6d23a, roughness: 1 });
      var cl1 = K.mesh(K.G.rbox(0.13, 0.11, 0.008, 0.004), clM); cloth.add(cl1);
      var cl2 = K.mesh(K.G.rbox(0.125, 0.06, 0.008, 0.004), clM); cl2.position.set(0.002, -0.024, 0.007); cl2.rotation.z = 0.05; cloth.add(cl2);
      s.root.add(cloth);
      // trigger spray bottle with silicone remover
      var bottle = new THREE.Group();
      var bb = K.mesh(K.G.lathe([[0, -0.09], [0.036, -0.09], [0.04, -0.082], [0.04, 0.03], [0.034, 0.06], [0.016, 0.085], [0.014, 0.1], [0, 0.1]], 28), K.M.clone('plasticWhite', { color: 0xe9eef4, transparent: true, opacity: 0.8, roughness: 0.3 })); bottle.add(bb);
      var liq = K.mesh(K.G.lathe([[0, -0.086], [0.036, -0.084], [0.036, 0.0], [0, 0.0]], 24), K.M.clone('water', { color: 0x9fd0ee, opacity: 0.7 })); bottle.add(liq);
      var lbl = K.mesh(K.G.cyl(0.0405, 0.07, 28), K.M.clone('plasticWhite', { color: 0x1d5fae })); lbl.position.y = -0.03; bottle.add(lbl);
      var collar = K.mesh(K.G.cyl(0.017, 0.016, 20), 'toolRed'); collar.position.y = 0.106; bottle.add(collar);
      var hd = K.G.extrude([[-0.02, 0], [0.05, 0.004], [0.058, 0.02], [0.05, 0.034], [-0.012, 0.036], [-0.024, 0.02]], 0.028, 0.005); hd.rotateY(-PI / 2);
      var head = K.mesh(hd, 'toolRed'); head.position.y = 0.112; bottle.add(head);
      var nozzle = K.mesh(K.G.cylZ(0.007, 0.012, 12), 'plasticWhite'); nozzle.position.set(0, 0.132, -0.062); bottle.add(nozzle);
      var trg = K.mesh(K.G.rbox(0.014, 0.05, 0.008, 0.003), 'plasticWhite'); trg.position.set(0, 0.092, -0.032); trg.rotation.x = 0.35; bottle.add(trg);
      bottle.position.set(0.25, 1.1, 0.36); bottle.rotation.set(0.1, 0.6, 0); s.root.add(bottle);
      var spray = mist(K, 0xeaf3ff); spray.group.position.set(0.25, 1.2, 0.26); spray.group.rotation.set(0, -0.6, 0); s.root.add(spray.group);
      var wet = s.p.patch(0.2, function () { return 0.0008; }, K.M.clone('water', { opacity: 0.0 }));
      return {
        root: s.root,
        update: function (t) {
          spray.update(t, t > 0.4 && t < 1.6);
          wet.material.opacity = 0.35 * (T.seg(t, 0.6, 1.4) - T.seg(t, 4.5, 6));
          var k = T.lin(t, 1.8, 6.2), zig = Math.sin(k * PI * 6);
          var x = -0.12 + zig * 0.12, y = 0.12 - k * 0.24;
          var p = s.p.surf(x + s.p.dent.x, y, 0.008);
          cloth.position.copy(p).sub(new THREE.Vector3(0, PY, 0)).add(new THREE.Vector3(0, PY, 0));
          cloth.visible = t > 1.6;
        },
        captions: [
          { text: V('Umýt vodou se saponátem, osušit', 'Wash with water and soap, dry'), show: [0, 1.6] },
          { text: V('Odmašťovač (silikon remover): jedním hadrem nanést, druhým setřít', 'Silicone remover: apply with one cloth, wipe off with another'), show: [1.6, 7] },
          { text: V('Zbytky vosku/silikonu = krátery v laku', 'Wax/silicone residue = craters in the paint'), level: 'info', show: [4, 7] }
        ]
      };
    }
  });

  /* ----------------------------------------------------------------- mask */
  R('body.mask', {
    duration: 8, camera: { pos: [0.4, 1.3, 1.5], target: [0.02, 0.98, 0], fov: 36 }, shadow: 1.5, thumbT: 7,
    build: function (ctx, K) {
      var T = K.T, s = sceneOn(ctx, K, { dent: 1 });
      var p = s.p, x0 = p.dent.x - 0.24, x1 = p.dent.x + 0.24, y0 = -0.17, y1 = 0.17;
      function strip(ax, ay, bx, by, w, mat, lift) {
        var pts = [];
        for (var i = 0; i <= 20; i++) { var x = ax + (bx - ax) * i / 20, y = ay + (by - ay) * i / 20; pts.push(new THREE.Vector3(x, y, p.f(x, y, 1) + (lift || 0.0012))); }
        var len = Math.hypot(bx - ax, by - ay);
        var g = new THREE.PlaneGeometry(len, w, 20, 1);
        var pa = g.attributes.position;
        var horiz = Math.abs(by - ay) < 1e-6;
        for (var q = 0; q < pa.count; q++) {
          var u = (pa.getX(q) + len / 2) / len, v = pa.getY(q);
          var x = ax + (bx - ax) * u + (horiz ? 0 : v), y = ay + (by - ay) * u + (horiz ? v : 0);
          pa.setXYZ(q, x, y, p.f(x, y, 1) + (lift || 0.0012));
        }
        g.computeVertexNormals();
        var m = new THREE.Mesh(g, mat); m.userData.noShadow = true; p.root.add(m); return m;
      }
      var tape = K.M.clone('tape', { side: THREE.DoubleSide });
      var strips = [strip(x0, y1, x1, y1, 0.019, tape), strip(x0, y0, x1, y0, 0.019, tape), strip(x0, y0, x0, y1, 0.019, tape), strip(x1, y0, x1, y1, 0.019, tape)];
      var paperMat = K.M.clone('paper', { side: THREE.DoubleSide, color: 0xd9cfb4 });
      var papers = [strip(-0.45, (y1 + 0.28) / 2 + 0.005, 0.45, (y1 + 0.28) / 2 + 0.005, 0.28 - y1, paperMat, 0.003), strip(-0.45, (y0 - 0.28) / 2 - 0.005, 0.45, (y0 - 0.28) / 2 - 0.005, 0.28 + y0, paperMat, 0.003)];
      var sets = strips.concat(papers).map(function (m) { return faded(K, m, 0); });
      return {
        root: s.root,
        update: function (t) {
          sets.forEach(function (set, i) { set(T.seg(t, 0.5 + i * 0.8, 1.1 + i * 0.8)); });
          strips.concat(papers).forEach(function (m, i) { var k = T.seg(t, 0.5 + i * 0.8, 1.1 + i * 0.8); m.scale.set(0.3 + 0.7 * k, 1, 1); m.position.x = (1 - k) * -0.1; });
        },
        labels: [
          { text: V('Páska', 'Tape'), at: p.surf(x1, y1 + 0.01, 0.01), show: [1.4, 8] },
          { text: V('Papír', 'Paper'), at: p.surf(0.3, 0.22, 0.01), show: [4.4, 8] }
        ],
        captions: [
          { text: V('Zakrýt okolí: páska + papír (fólie)', 'Mask the surroundings: tape + paper (film)') },
          { text: V('Okraj pásky přeložit (měkký přechod)', 'Fold the tape edge back (soft edge)'), show: [3, 8], level: 'info' }
        ]
      };
    }
  });

  /* ------------------------------------------------------------ dent pull */
  R('body.dentPull', {
    duration: 9, camera: { pos: [0.85, 1.18, 0.6], target: [0.05, 0.99, 0], fov: 34 }, shadow: 1.5, thumbT: 2.4,
    build: function (ctx, K) {
      var T = K.T, s = sceneOn(ctx, K, { dent: 1, depth: 0.02 });
      var p = s.p;
      var dolly = dollyBlock(K); s.root.add(dolly);
      var ham = new THREE.Group(); var hh = bodyHammer(K); ham.add(hh); s.root.add(ham);
      var hitsAt = [1.0, 1.8, 2.6, 3.4, 4.2, 5.0, 5.8];
      return {
        root: s.root,
        update: function (t) {
          var n = 0, bounce = 0;
          hitsAt.forEach(function (h) { if (t > h) n++; var d = t - h; if (d > -0.4 && d < 0) bounce = Math.max(bounce, 1 - Math.abs(d + 0.2) / 0.2); });
          p.setDent(Math.max(0.05, 1 - n * 0.135));
          var c = p.surf(p.dent.x, p.dent.y);
          dolly.position.set(c.x, c.y, c.z - 0.03);
          var ang = 0.2 + (1 - bounce) * 0.5;
          var hx = c.x + Math.sin(t * 7) * 0.03 * (t < 6 ? 1 : 0);
          ham.position.set(hx, c.y, c.z + 0.002 + (1 - bounce) * 0.07);
          ham.rotation.y = -(ang - 0.2) * 0.5;
          ham.visible = t < 6.5;
        },
        labels: [
          { text: V('Kladivo', 'Hammer'), at: function () { return ham.position.clone().add(new THREE.Vector3(0.14, 0.05, 0.06)); }, show: [0.3, 6.5] },
          { text: V('Kovadlinka zespodu', 'Dolly from behind'), at: function () { return dolly.position.clone().add(new THREE.Vector3(0, -0.06, -0.02)); }, show: [0.3, 9] }
        ],
        captions: [
          { text: V('Mnoho lehkých úderů – od okrajů ke středu', 'Many light taps – from the edges to the centre') },
          { text: V('Plech nenatahovat silnými ranami!', 'Do not stretch the metal with heavy blows!'), level: 'danger', show: [2.5, 9] },
          { text: V('Hliník: jen hliníkové nářadí, bez ohřevu', 'Aluminium: aluminium tools only, no heat'), level: 'info', show: [5.5, 9] }
        ]
      };
    }
  });

  /* ---------------------------------------------------------------- grind */
  R('body.grind', {
    duration: 9, camera: CAM, shadow: 1.5, thumbT: 5,
    build: function (ctx, K) {
      var T = K.T, s = sceneOn(ctx, K, { dent: 0 });
      var p = s.p;
      var feather = [
        p.patch(0.16, function () { return 0.0004; }, K.M.clone('primerGrey', { color: 0x9aa0a6 })),
        p.patch(0.13, function () { return 0.0008; }, K.M.clone('plasticGrey', { color: 0x7c8086 })),
        p.patch(0.1, function () { return 0.0012; }, K.M.clone('steel', { roughness: 0.55 }))
      ];
      var fset = feather.map(function (m) { return faded(K, m, 0); });
      var rust = p.patch(0.075, function (d) { return 0.0016 + 0.0015 * (1 - d); }, K.M.clone('rust'));
      var rset = faded(K, rust, 1);
      var spots = [];
      [[0.06, 0.06, 0.02], [-0.07, -0.03, 0.015], [0.08, -0.06, 0.012], [-0.04, 0.07, 0.01]].forEach(function (q) {
        var m = p.patch(q[2], function () { return 0.0017; }, K.M.clone('rust'), p.dent.x + q[0], p.dent.y + q[1], 20);
        spots.push(faded(K, m, 1));
      });
      var tool = sander(K); s.root.add(tool);
      var dust = K.FX.puff(0x9b7b55, 16, 0.12, 0.18); s.root.add(dust.group);
      return {
        root: s.root,
        update: function (t) {
          var k = T.lin(t, 0.8, 6.8);
          var on = t > 0.8 && t < 6.8;
          var a = k * PI * 8, r = 0.05 + 0.05 * Math.sin(k * PI * 3);
          var c = p.surf(p.dent.x + Math.cos(a) * r, p.dent.y + Math.sin(a) * r * 0.8, 0.002);
          tool.position.copy(c).add(new THREE.Vector3(0, 0, on ? 0 : 0.12));
          tool.userData.pad.rotation.z = t * 40; tool.userData.disc.rotation.z = t * 40;
          rset(1 - T.seg(t, 2.0, 5.5));
          spots.forEach(function (set, i) { set(1 - T.seg(t, 1.5 + i * 0.8, 2.5 + i * 0.8)); });
          fset[2](T.seg(t, 2.0, 4.0)); fset[1](T.seg(t, 4.5, 5.8)); fset[0](T.seg(t, 5.2, 6.6));
          dust.group.position.copy(c).add(new THREE.Vector3(0.05, 0, 0.02));
          dust.update(t, on);
        },
        labels: [
          { text: V('holý kov', 'bare metal'), at: p.surf(p.dent.x, p.dent.y - 0.06, 0.01), show: [5.5, 9], level: 'ok' },
          { text: V('kov → základ → lak: plynulý přechod', 'metal → primer → paint: smooth feather'), at: p.surf(p.dent.x + 0.13, p.dent.y + 0.13, 0.01), show: [6.6, 9] }
        ],
        captions: [
          { text: V('P80 – rez odstranit 100 %, +2–3 cm za její okraj', 'P80 – remove 100 % of the rust, +2–3 cm beyond its edge') },
          { text: V('Respirátor P3 + brýle · jiskry pryč od paliva', 'P3 respirator + goggles · sparks away from fuel'), level: 'danger', show: [1.5, 9] },
          { text: V('Holá ocel začne rezavět během hodin', 'Bare steel starts to rust within hours'), level: 'info', show: [6, 9] }
        ]
      };
    }
  });

  /* ------------------------------------------------- spray-type scenes */
  function sprayScene(o) {
    return {
      duration: 9, camera: { pos: [0.6, 1.3, 1.45], target: [0.02, 0.98, 0], fov: 36 }, shadow: 1.5, thumbT: 5.5,
      build: function (ctx, K) {
        var T = K.T, s = sceneOn(ctx, K, { dent: o.dent == null ? 0 : o.dent });
        var p = s.p;
        (o.under || []).forEach(function (u) { p.patch(u.r, function (d) { return u.off * (u.mound ? (1 - d * d) : 1); }, typeof u.mat === 'function' ? u.mat(ctx, K) : K.M.clone(u.mat)); });
        var layer = p.patch(o.r || 0.16, function (d) { return o.off + (o.mound || 0) * (1 - d * d); }, o.mat(ctx, K));
        var set = faded(K, layer, 0);
        var gun = sprayGun(K, o.cup && o.cup(ctx, K), o.mist(ctx, K)); s.root.add(gun);
        var m = mist(K, o.mist(ctx, K)); s.root.add(m.group);
        var passes = 5;
        return {
          root: s.root,
          update: function (t) {
            var k = T.lin(t, 0.6, 6.6), pass = Math.min(passes - 1, Math.floor(k * passes)), pk = (k * passes) % 1;
            var dir = pass % 2 ? -1 : 1;
            var x = p.dent.x + dir * (-0.28 + 0.56 * pk), y = p.dent.y + 0.12 - pass * 0.06;
            var c = p.surf(x, y, 0.18);
            gun.position.copy(c);
            m.group.position.copy(c).add(new THREE.Vector3(0, 0, -0.01));
            var on = t > 0.6 && t < 6.6 && pk > 0.08 && pk < 0.92;
            m.update(t * 3, on);
            set(T.seg(t, 0.8, 6.8) * (o.coats ? 1 : 1));
            if (o.anim) o.anim(t, layer, T);
          },
          labels: o.labels ? o.labels(V) : [],
          captions: o.captions
        };
      }
    };
  }

  R('body.epoxy', sprayScene({
    r: 0.12, off: 0.0016, under: [{ r: 0.12, off: 0.0011, mat: 'steel' }],
    mat: function (ctx, K) { return K.M.clone('epoxy'); }, mist: function () { return 0x7a8a78; },
    captions: [
      { text: V('Epoxidový základ na holý kov', 'Epoxy primer on bare metal') },
      { text: V('Holý kov ihned chránit epoxidovým základem', 'Protect bare metal immediately with epoxy primer'), level: 'info', show: [2, 9] },
      { text: V('Respirátor A2P3, větrání', 'A2P3 respirator, ventilation'), level: 'danger', show: [4, 9] }
    ]
  }));

  R('body.primer', sprayScene({
    r: 0.19, off: 0.0032, under: [{ r: 0.11, off: 0.0024, mat: 'filler', mound: true }],
    mat: function (ctx, K) { return K.M.clone('primerGrey'); }, mist: function () { return 0xa7abb0; },
    captions: [
      { text: V('Plnič 2K: 15–20 cm od dílu, překrytí 50 %', '2K primer: 15–20 cm from panel, 50 % overlap') },
      { text: V('Isokyanáty – jen s maskou s přívodem vzduchu / A2P3', 'Isocyanates – supplied-air / A2P3 mask only'), level: 'danger', show: [1.5, 9] },
      { text: V('Mezi vrstvami nechat odvětrat (flash-off)', 'Let each coat flash off before the next'), level: 'info', show: [4, 9] }
    ]
  }));

  R('body.base', sprayScene({
    r: 0.24, off: 0.0036, under: [{ r: 0.2, off: 0.003, mat: 'primerGrey' }],
    mat: function (ctx, K) { return K.M.clone(K.M.carPaint(K.carSpec(ctx.vehicle).paint), { roughness: 0.62, clearcoat: 0 }); },
    mist: function (ctx, K) { return K.carSpec(ctx.vehicle).paint; },
    captions: [
      { text: V('Báze: tenké vrstvy do krytí, 50 % překrytí', 'Base coat: thin coats until covered, 50 % overlap') },
      { text: V('Kód barvy ze štítku vozu · nejdřív zkušební plech', 'Colour code from the car label · test panel first'), level: 'info', show: [2, 9] },
      { text: V('Maska A2P3, rukavice, kombinéza', 'A2P3 mask, gloves, coverall'), level: 'danger', show: [4.5, 9] }
    ]
  }));

  R('body.clear', sprayScene({
    r: 0.3, off: 0.0042, under: [{ r: 0.24, off: 0.0036, mat: function (ctx, K) { return K.M.clone(K.M.carPaint(K.carSpec(ctx.vehicle).paint), { roughness: 0.62, clearcoat: 0 }); } }],
    mat: function (ctx, K) { return K.M.clone(K.M.carPaint(K.carSpec(ctx.vehicle).paint), { roughness: 0.18 }); },
    mist: function () { return 0xf2f4f6; },
    captions: [
      { text: V('Bezbarvý 2K lak: 2 mokré vrstvy', '2K clear coat: 2 wet coats') },
      { text: V('Isokyanáty – jen s maskou s přívodem vzduchu / A2P3', 'Isocyanates – supplied-air / A2P3 mask only'), level: 'danger', show: [1, 9] },
      { text: V('Vytvrzení dle technického listu (teplota!)', 'Cure per the data sheet (temperature!)'), level: 'info', show: [5, 9] }
    ]
  }));

  /* ------------------------------------------------------------------ mix */
  R('body.mix', {
    duration: 8, camera: { pos: [0.25, 1.25, 0.55], target: [0, 0.86, 0], fov: 36 }, shadow: 1, thumbT: 3,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      root.add(workbench(K, 1.05, 0.62, 0.825));
      // mixing board with thumb hole
      var bs = K.G.shape([[-0.15, -0.12], [0.15, -0.12], [0.15, 0.12], [-0.15, 0.12]], [(function () { var h = []; for (var a = 0; a < 20; a++) h.push([-0.115 + Math.cos(-a / 20 * PI * 2) * 0.016, -0.085 + Math.sin(-a / 20 * PI * 2) * 0.012]); return h; })()]);
      var bgm = K.G.extrude(bs, 0.006, 0.0015); bgm.rotateX(-PI / 2);
      var board = K.mesh(bgm, 'plasticWhite'); board.position.y = 0.828; root.add(board);
      var fillMat = K.M.clone('filler');
      var heap = K.mesh(K.G.lathe([[0, 1], [0.35, 0.96], [0.68, 0.78], [0.9, 0.46], [1, 0.12], [1.0, 0]], 32), fillMat); heap.geometry.scale(0.04, 0.04, 0.04);
      heap.scale.set(1, 0.35, 0.8); heap.position.set(-0.02, 0.831, 0); root.add(heap);
      var hard = K.mesh(K.G.cylX(0.0035, 0.08, 12), K.M.clone('toolRed', { color: 0xd02a2a, roughness: 0.3 })); hard.position.set(-0.02, 0.8465, 0.0); root.add(hard);
      var spr = spreader(K); spr.rotation.set(-0.35, 0.4, 0); root.add(spr);
      // open filler tin with lid, label and remaining filler
      var can = new THREE.Group();
      can.add(K.mesh(K.G.revolve([[0, 0], [0.068, 0], [0.07, 0.003], [0.07, 0.011], [0.0675, 0.013], [0.0675, 0.099], [0.07, 0.101], [0.07, 0.112], [0.0665, 0.112], [0.0665, 0.004], [0, 0.004]], 40), K.M.clone('steel', { roughness: 0.25, side: THREE.DoubleSide })));
      var bead = K.mesh(K.G.torus(0.0695, 0.0025, PI * 2, 40), 'steel'); bead.rotation.x = PI / 2; bead.position.y = 0.112; can.add(bead);
      var inside = K.mesh(K.G.cyl(0.066, 0.002, 40), 'filler'); inside.position.y = 0.075; can.add(inside);
      var lab = K.mesh(K.G.cyl(0.0698, 0.084, 40), K.M.clone('toolYellow', { color: 0xe2b21a, roughness: 0.45 })); lab.position.y = 0.056; can.add(lab);
      var lab2 = K.mesh(K.G.cyl(0.0716, 0.022, 40), K.M.clone('plasticBlack', { color: 0x1b2f5c })); lab2.position.y = 0.07; can.add(lab2);
      can.position.set(0.2, 0.825, -0.15); root.add(can);
      var lid = K.mesh(K.G.revolve([[0, 0.004], [0.06, 0.004], [0.064, 0.0], [0.072, 0.0], [0.072, 0.008], [0.064, 0.008], [0, 0.009]], 40), K.M.clone('steel', { roughness: 0.25 })); lid.position.set(0.285, 0.825, 0.0); root.add(lid);
      // hardener tube: body, shoulder, cap, crimped tail
      var tube = new THREE.Group(), tubeM = K.M.clone('toolRed', { color: 0xc8202a, roughness: 0.35 });
      tube.add(K.mesh(K.G.lathe([[0.0125, 0], [0.0125, 0.07], [0.006, 0.08], [0.005, 0.088]], 20), tubeM));
      var tcap = K.mesh(K.G.revolve([[0, 0.086], [0.007, 0.086], [0.006, 0.104], [0, 0.104]], 12), 'plasticWhite'); tube.add(tcap);
      var tail = K.mesh(K.G.extrude([[-0.0125, 0], [0.0125, 0], [0.014, -0.022], [-0.014, -0.022]], 0.002, 0.0006), tubeM); tube.add(tail);
      var taper = K.mesh(K.G.lathe([[0.0125, 0.001], [0.0125, 0.0], [0.013, -0.02]], 20), tubeM); taper.scale.z = 0.25; tube.add(taper);
      tube.rotation.set(PI / 2, 0, PI / 2 + 0.3); tube.position.set(0.19, 0.838, 0.15); root.add(tube);
      var white = new THREE.Color(0xd8cdb0), pink = new THREE.Color(0xd99a8f);
      return {
        root: root,
        update: function (t) {
          hard.visible = t > 0.8 && t < 2.6; hard.scale.x = T.seg(t, 0.8, 1.6);
          var k = T.seg(t, 2.4, 6.2);
          fillMat.color.copy(white).lerp(pink, Math.min(1, k * 1.1) * 0.6);
          heap.scale.set(1 + k * 0.5, 0.42 - k * 0.14, 0.8 + k * 0.3);
          var a = t * 3;
          spr.position.set(0.07 + Math.sin(a) * 0.05 * (t > 2.4 && t < 6.4 ? 1 : 0), 0.872, 0.075 + Math.cos(a) * 0.015);
        },
        labels: [
          { text: V('Tmel', 'Filler'), at: [-0.02, 0.88, 0], show: [0, 2.4] },
          { text: V('tužidlo 2–3 %', 'hardener 2–3 %'), at: [0.0, 0.87, 0.02], show: [0.9, 2.6], level: 'accent' },
          { text: V('jednotná barva bez pruhů', 'even colour, no streaks'), at: [-0.02, 0.88, 0.02], show: [6.2, 8], level: 'ok' }
        ],
        captions: [
          { text: V('Míchat stíráním, ne šleháním (bez bublin)', 'Mix by folding, not whipping (no bubbles)') },
          { text: V('Zpracovat do ~4–5 min · víc tužidla ≠ lepší', 'Use within ~4–5 min · more hardener ≠ better'), level: 'info', show: [3, 8] },
          { text: V('Rukavice – tužidlo dráždí kůži', 'Gloves – hardener irritates skin'), level: 'danger', show: [5, 8] }
        ]
      };
    }
  });

  /* --------------------------------------------------------------- filler */
  R('body.filler', {
    duration: 9, camera: { pos: [0.75, 1.15, 0.85], target: [0.05, 0.99, 0], fov: 34 }, shadow: 1.5, thumbT: 7,
    build: function (ctx, K) {
      var T = K.T, s = sceneOn(ctx, K, { dent: 0.45, depth: 0.012 });
      var p = s.p;
      p.patch(0.13, function () { return 0.001; }, K.M.clone('epoxy'));
      var layers = [0.0018, 0.003, 0.0045].map(function (h, i) {
        var m = p.patch(0.12 - i * 0.012, function (d) { var e = 1 - d * d; return 0.0012 + h * e * e + 0.004 * e; }, K.M.clone('filler', { color: [0xd2c1a6, 0xd8c8ae, 0xdecfb6][i] }));
        return faded(K, m, 0);
      });
      var spr = spreader(K); s.root.add(spr);
      return {
        root: s.root,
        update: function (t) {
          layers.forEach(function (set, i) { set(T.seg(t, 0.8 + i * 2.3, 2.6 + i * 2.3)); });
          var i = Math.min(2, Math.floor(Math.max(0, t - 0.8) / 2.3)), k = ((t - 0.8) % 2.3) / 2.3;
          var c = p.surf(p.dent.x - 0.14 + 0.28 * k, p.dent.y + 0.02 - i * 0.02, 0.02);
          spr.position.copy(c); spr.rotation.set(0.0, -0.7, 0.08);
          spr.visible = t > 0.8 && t < 7.7;
        },
        labels: [{ text: V('max. cca 3 mm celkem', 'max. approx. 3 mm in total'), at: p.surf(p.dent.x, p.dent.y + 0.14, 0.01), show: [5, 9], level: 'accent' }],
        captions: [
          { text: V('Tenké vrstvy: 1. vtlačit, další dorovnat, mírně přeplnit', 'Thin layers: 1st press in, next build up, slightly overfill') },
          { text: V('Tmel jen na základ / holý kov – nikdy na rez', 'Filler only on primer / bare metal – never on rust'), level: 'info', show: [3, 9] }
        ]
      };
    }
  });

  /* ------------------------------------------------------------ block sand */
  function sandScene(o) {
    return {
      duration: 9, camera: { pos: [0.7, 1.2, 0.95], target: [0.05, 0.99, 0], fov: 34 }, shadow: 1.5, thumbT: 6,
      build: function (ctx, K) {
        var T = K.T, s = sceneOn(ctx, K, { dent: o.dent == null ? 0.45 : o.dent, depth: 0.012 });
        var p = s.p;
        var mound = p.patch(o.r, function (d) { var e = 1 - d * d; return 0.0012 + 0.005 * e; }, K.M.clone(o.baseMat));
        var guide = p.patch(o.r * 0.95, function (d) { var e = 1 - d * d; return 0.0024 + 0.005 * e; }, K.M.clone('plasticBlack', { roughness: 1, color: o.coatColor || 0x1a1a1a }));
        var gset = faded(K, guide, 0.75);
        var low = p.patch(0.025, function () { return 0.0062 - 0.0035; }, K.M.clone('plasticBlack', { roughness: 1 }), p.dent.x + 0.03, p.dent.y - 0.02, 24);
        var lset = faded(K, low, 0);
        var blk = block(K, o.wet); s.root.add(blk);
        var drops = o.wet ? K.FX.drops(K.M.water, 8, 0.25, 0.006) : null;
        if (drops) s.root.add(drops.group);
        return {
          root: s.root,
          update: function (t) {
            var k = T.lin(t, 0.6, 6.6), on = t > 0.6 && t < 6.6;
            mound.userData.offScale = 1 - 0.55 * T.seg(t, 0.6, 6.6); mound.userData.refresh();
            guide.userData.offScale = mound.userData.offScale; guide.userData.refresh();
            gset(0.75 * (1 - T.seg(t, 1.5, 6.4)));
            lset(o.lowSpot ? T.seg(t, 4.8, 6) : 0);
            var a = k * PI * 10, dx = Math.sin(a) * 0.1, dy = Math.sin(a * 0.5 + (Math.floor(k * 4) % 2) * PI / 2) * 0.08;
            var c = p.surf(p.dent.x + dx, p.dent.y + dy, 0.007);
            blk.position.copy(c).add(new THREE.Vector3(0, 0, on ? 0 : 0.1));
            blk.rotation.z = (Math.floor(k * 4) % 2) ? 0.6 : -0.6;
            if (drops) { drops.group.position.copy(c).add(new THREE.Vector3(0.05, -0.03, 0.02)); drops.update(t, on); }
          },
          labels: o.lowSpot ? [{ text: V('zbylý prášek = důlek', 'remaining coat = low spot'), level: 'accent', at: p.surf(p.dent.x + 0.03, p.dent.y - 0.05, 0.01), show: [5.2, 9] }] : [],
          captions: o.captions
        };
      }
    };
  }
  R('body.blockSand', sandScene({
    r: 0.13, baseMat: 'filler', lowSpot: true,
    captions: [
      { text: V('Kontrolní prášek + brusný blok: P80 → P180 → P240', 'Guide coat + sanding block: P80 → P180 → P240') },
      { text: V('Blok vždy naplocho, křížem – nikdy jen prsty', 'Block always flat, criss-cross – never with fingers only'), level: 'info', show: [2, 9] },
      { text: V('Respirátor P2/P3 – prach z tmelu', 'P2/P3 respirator – filler dust'), level: 'danger', show: [4, 9] }
    ]
  }));
  R('body.wetSand', sandScene({
    r: 0.19, baseMat: 'primerGrey', wet: true, coatColor: 0x2c2c2c,
    captions: [
      { text: V('Plnič za mokra P400 → P600 (pod bázi)', 'Wet sand primer P400 → P600 (for base coat)') },
      { text: V('Neprobrousit na kov – jinak znovu základ', 'Do not sand through to metal – else prime again'), level: 'danger', show: [2.5, 9] }
    ]
  }));

  /* --------------------------------------------------------------- polish */
  R('body.polish', {
    duration: 9, camera: { pos: [0.75, 1.32, 1.2], target: [0.03, 0.98, 0], fov: 34 }, shadow: 1.5, thumbT: 7,
    build: function (ctx, K) {
      var T = K.T, s = sceneOn(ctx, K, { dent: 0 });
      var p = s.p;
      var haze = K.M.clone(K.M.carPaint(K.carSpec(ctx.vehicle).paint), { roughness: 0.55, clearcoatRoughness: 0.6 });
      var patch = p.patch(0.26, function () { return 0.0012; }, haze);
      var lights = new THREE.Group();
      for (var i = 0; i < 3; i++) { var tube = K.mesh(K.G.cylX(0.012, 1.4, 16), 'lightWhite'); tube.position.set(0, 1.55 + i * 0.1, 0.9); lights.add(tube); }
      s.root.add(lights);
      // rotary polisher: foam pad + backing plate, angle gear head, motor body along +X, side handle, cable
      var pol = new THREE.Group();
      var pad = new THREE.Group();
      pad.add(K.mesh(K.G.latheZ([[0, 0], [0.066, 0], [0.078, 0.01], [0.078, 0.022], [0.07, 0.03], [0, 0.03]], 40), K.M.clone('fabric', { color: 0xf08a24, roughness: 1 })));
      var pmark = K.mesh(K.G.box(0.03, 0.008, 0.002), 'plasticBlack'); pmark.position.set(0.045, 0, 0.0305); pad.add(pmark);
      pol.add(pad);
      var plate = K.mesh(K.G.latheZ([[0, 0.03], [0.062, 0.03], [0.062, 0.036], [0.03, 0.044], [0.012, 0.05], [0, 0.05]], 32), 'plasticBlack'); pol.add(plate);
      var gear = K.mesh(K.G.rbox(0.07, 0.07, 0.062, 0.02), 'aluCast'); gear.position.set(0.005, 0, 0.082); pol.add(gear);
      var bodyM = K.M.clone('toolBlue', { color: 0x1f63b5, roughness: 0.4 });
      var mb = K.G.revolve([[0, 0.035], [0.036, 0.04], [0.04, 0.06], [0.04, 0.17], [0.03, 0.2], [0.026, 0.3], [0.03, 0.33], [0, 0.335]], 32, true); mb.rotateZ(-PI / 2);
      var body = K.mesh(mb, bodyM); body.position.set(0, 0, 0.085); pol.add(body);
      for (var vi = 0; vi < 5; vi++) { var vs = K.mesh(K.G.box(0.004, 0.03, 0.002), 'plasticBlack'); vs.position.set(0.09 + vi * 0.012, 0, 0.1255); pol.add(vs); }
      var trig = K.mesh(K.G.rbox(0.06, 0.016, 0.012, 0.004), 'plasticBlack'); trig.position.set(0.26, 0, 0.058); pol.add(trig);
      var side = K.mesh(K.G.lathe([[0.007, 0], [0.007, 0.03], [0.016, 0.04], [0.018, 0.11], [0.014, 0.125], [0, 0.127]], 20), 'gripRubber'); side.position.set(0.005, 0.032, 0.085); pol.add(side);
      var cord = K.mesh(K.G.tube([[0.335, 0, 0.085], [0.42, -0.04, 0.1], [0.5, -0.2, 0.16], [0.56, -0.5, 0.25]], 0.006, false, 50, 8), 'rubber'); pol.add(cord);
      s.root.add(pol);
      return {
        root: s.root,
        update: function (t) {
          var k = T.lin(t, 0.8, 7), on = t > 0.8 && t < 7;
          var a = k * PI * 10, r = 0.1 * (0.5 + 0.5 * Math.sin(k * PI * 2));
          var c = p.surf(p.dent.x + Math.cos(a) * r, p.dent.y + Math.sin(a) * r * 0.7, 0.002);
          pol.position.copy(c).add(new THREE.Vector3(0, 0, on ? 0 : 0.12));
          pad.rotation.z = t * 30;
          var g = T.seg(t, 1, 6.8);
          haze.roughness = 0.55 - 0.5 * g; haze.clearcoatRoughness = 0.6 - 0.56 * g;
        },
        labels: [{ text: V('vysoký lesk', 'high gloss'), at: p.surf(p.dent.x, p.dent.y + 0.17, 0.01), show: [6.8, 9], level: 'ok' }],
        captions: [
          { text: V('Po úplném vytvrzení: P1500 → P3000, pak leštit', 'After full cure: P1500 → P3000, then polish') },
          { text: V('Hrany a lišty nepřeleštit – lak je tam tenký', 'Do not over-polish edges – the paint is thin there'), level: 'info', show: [3, 9] }
        ]
      };
    }
  });

  /* --------------------------------------------------------------- layers */
  R('body.layers', {
    duration: 9, camera: { pos: [0.36, 1.02, 0.5], target: [0.02, 0.95, 0], fov: 34 }, shadow: 1, thumbT: 6.5, ground: true,
    build: function (ctx, K) {
      var T = K.T, root = new THREE.Group();
      var spec = K.carSpec(ctx.vehicle);
      var defs = [
        { n: V('Plech (ocel / hliník)', 'Metal (steel / aluminium)'), h: 0.012, mat: isAlu(ctx.vehicle) ? K.M.clone('alu') : K.M.clone('steel', { roughness: 0.5 }) },
        { n: V('Epoxidový základ', 'Epoxy primer'), h: 0.006, mat: K.M.clone('epoxy') },
        { n: V('Tmel (tence!)', 'Filler (thin!)'), h: 0.014, mat: K.M.clone('filler'), mound: true },
        { n: V('Plnič 2K', '2K primer'), h: 0.007, mat: K.M.clone('primerGrey') },
        { n: V('Báze (barva)', 'Base coat (colour)'), h: 0.005, mat: K.M.clone(K.M.carPaint(spec.paint), { roughness: 0.6, clearcoat: 0 }) },
        { n: V('Bezbarvý lak', 'Clear coat'), h: 0.006, mat: K.M.clone('glassClear', { opacity: 0.55, roughness: 0.05 }) }
      ];
      var y = 0.9, objs = [];
      defs.forEach(function (d, i) {
        var w = 0.34 - i * 0.025;
        var g = d.mound ? K.G.extrude([[-w / 2, 0], [w / 2, 0], [w / 2 - 0.04, d.h], [-w / 2 + 0.04, d.h]], 0.16, 0.001) : K.G.rbox(w, d.h, 0.16, 0.001);
        var m = new THREE.Mesh(g, d.mat);
        if (!d.mound) g.translate(0, d.h / 2, 0);
        root.add(m);
        objs.push({ m: m, y: y, h: d.h, i: i });
        y += d.h;
      });
      root.add(workbench(K, 0.62, 0.34, 0.899));
      return {
        root: root,
        update: function (t) {
          objs.forEach(function (o) {
            var k = T.seg(t, 0.5 + o.i * 0.7, 1.1 + o.i * 0.7);
            var spread = 1 - T.seg(t, 6.0, 7.4);
            o.m.position.y = o.y + o.i * 0.018 * spread + (1 - k) * 0.12;
            o.m.visible = k > 0.02;
          });
        },
        labels: defs.map(function (d, i) {
          return { text: d.n, at: function () { return objs[i].m.position.clone().add(new THREE.Vector3(0.2, objs[i].h / 2, 0.08)); }, show: [0.9 + i * 0.7, 9] };
        }),
        captions: [
          { text: V('Skladba opravy (řez, přehnaná tloušťka)', 'Repair build-up (cross-section, exaggerated)') },
          { text: V('Každá vrstva jen na správně připravený podklad', 'Each layer only on a correctly prepared base'), level: 'info', show: [5, 9] }
        ]
      };
    }
  });
})(window.STU);
