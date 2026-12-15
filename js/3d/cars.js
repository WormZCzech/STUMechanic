/* STUMechanic 3D – procedural car bodies per vehicle (shape & proportions only, no logos/badges).
 * K.car(vehicleId, opts) -> { group, body, wheels:[{pivot, wheel, axle:'f'|'r', side:1|-1}], dims, jackPoints:[Vector3] }
 * Car is centred at x=0 (front = +X), z=0, standing on y=0. Left side of the car = +Z.
 */
(function (S) {
  'use strict';
  var THREE = window.THREE;
  if (!THREE) return;
  var K = S.three.kit, M = K.M, G = K.G, P = K.P;
  var PI = Math.PI;

  /* Real-world proportions (metres). Paint colours are placeholders – tell us your real colours. */
  var SPEC = {
    'generic': {
      L: 3.95, W: 1.74, H: 1.5, wb: 2.52, rOH: 0.68, wr: 0.295, tw: 0.2, clr: 0.15, belt: 0.95, hoodF: 0.85, deckR: 1.0,
      ws0: 2.75, rf: 2.1, rr: 0.5, rg0: 0.2, paint: 0x5f7fa6, style: 'hatch'
    },
    'mb-cl500-c216': {
      L: 5.07, W: 1.87, H: 1.42, wb: 2.955, rOH: 1.1, wr: 0.345, tw: 0.255, clr: 0.13, belt: 0.92, hoodF: 0.79, deckR: 0.97,
      ws0: 3.38, rf: 2.62, rr: 1.38, rg0: 0.72, paint: 0xb8bcc2, style: 'coupe', rim: 'rimSilver'
    },
    'volvo-xc60-b4': {
      L: 4.71, W: 1.9, H: 1.66, wb: 2.865, rOH: 0.9, wr: 0.37, tw: 0.235, clr: 0.21, belt: 1.12, hoodF: 1.0, deckR: 1.2,
      ws0: 3.22, rf: 2.48, rr: 0.42, rg0: 0.16, paint: 0x3f5a78, style: 'suv', rim: 'rimDark'
    },
    'skoda-octavia-rs-tdi': {
      L: 4.57, W: 1.77, H: 1.46, wb: 2.58, rOH: 1.03, wr: 0.315, tw: 0.225, clr: 0.13, belt: 0.96, hoodF: 0.8, deckR: 1.0,
      ws0: 3.08, rf: 2.32, rr: 1.0, rg0: 0.42, paint: 0x2f6b3b, style: 'liftback', rim: 'rimSilver'
    },
    'toyota-gr-yaris': {
      L: 3.995, W: 1.805, H: 1.455, wb: 2.56, rOH: 0.63, wr: 0.32, tw: 0.225, clr: 0.13, belt: 0.93, hoodF: 0.82, deckR: 1.02,
      ws0: 2.58, rf: 1.98, rr: 0.62, rg0: 0.16, paint: 0xb5262c, style: 'hothatch', rim: 'rimDark'
    },
    // Citroën Jumper X250 panel van, modelled as L2H2 (length/height not confirmed by the owner)
    'citroen-jumper-22hdi': {
      L: 5.413, W: 2.05, H: 2.254, wb: 3.45, rOH: 1.0, wr: 0.345, tw: 0.215, clr: 0.19, belt: 1.3, hoodF: 1.13, deckR: 2.44,
      ws0: 4.66, rf: 3.98, rr: 0.05, rg0: 3.33, paint: 0x24508f, style: 'van', rim: 'plasticGrey'
    }
  };
  K.carSpec = function (id) { return SPEC[id] || SPEC.generic; };

  function smooth(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }

  /* ---------------------------------------------------------- loft surface
   * The body is a smooth "loft": cross-sections (superellipses) swept along the car length.
   * top(x)/bot(x): section top/bottom heights; half(x, y): half-width at height y. */
  function lineFn(pts) {
    return function (x) {
      if (x <= pts[0][0]) return pts[0][1];
      for (var i = 1; i < pts.length; i++) {
        if (x <= pts[i][0]) { var k = (x - pts[i - 1][0]) / ((pts[i][0] - pts[i - 1][0]) || 1); return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k; }
      }
      return pts[pts.length - 1][1];
    };
  }
  function sgnPow(v, e) { return (v < 0 ? -1 : 1) * Math.pow(Math.abs(v), e); }
  /** Build a lofted surface. o = {x0, x1, nx, nt, top, bot, half, nTop, nBot, t0, t1 (angle range), xs (optional custom samples)} */
  function loft(o) {
    var xs = o.xs || [];
    if (!xs.length) for (var i = 0; i <= o.nx; i++) { var u = i / o.nx; xs.push(o.x0 + (o.x1 - o.x0) * (0.5 - 0.5 * Math.cos(u * PI))); }
    var nt = o.nt || 56, t0 = o.t0 == null ? 0 : o.t0, t1 = o.t1 == null ? PI * 2 : o.t1;
    var pos = [], idx = [];
    xs.forEach(function (x) {
      var top = o.top(x), bot = o.bot(x), mid = (top + bot) / 2, hh = (top - bot) / 2;
      for (var j = 0; j <= nt; j++) {
        var th = t0 + (t1 - t0) * j / nt, c = Math.cos(th), sn = Math.sin(th);
        var e = sn >= 0 ? 2 / (o.nTop || 4) : 2 / (o.nBot || 8);
        var y = mid + hh * sgnPow(sn, e);
        var z = o.half(x, y) * sgnPow(c, 2 / (o.nSide || 4)) * (o.scale || 1);
        pos.push(x, y + (o.lift || 0), z);
      }
    });
    var row = nt + 1;
    for (var a = 0; a < xs.length - 1; a++) {
      for (var b = 0; b < nt; b++) {
        var p0 = a * row + b, p1 = p0 + 1, p2 = p0 + row, p3 = p2 + 1;
        idx.push(p0, p2, p1, p1, p2, p3);
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  K.loft = loft;

  function endRound(x, L, e) {
    var d = Math.min(x, L - x);
    if (d >= e) return 1;
    var k = 1 - d / e;
    return Math.pow(Math.max(0, 1 - Math.pow(k, 3.6)), 1 / 3.6);
  }
  function tumble(y, s, amt) {
    if (y <= s.belt - 0.04) return 1;
    var k = Math.min(1, (y - s.belt + 0.04) / (s.H - s.belt + 0.04));
    return 1 - amt * k * k * (3 - 2 * k) ;
  }

  /** plan-view rounding length of the front / rear end */
  function endE(s, x) {
    if (s.style === 'van') return x < s.L / 2 ? 0.1 : 0.36;
    return s.style === 'suv' ? 0.3 : 0.42;
  }
  function lowerTop(s) {
    if (s.style === 'van') {
      return lineFn([[0, s.H - 0.12], [0.03, s.H - 0.03], [0.1, s.H], [s.rg0 - 0.07, s.H], [s.rg0 - 0.02, s.H - 0.08], [s.rg0 + 0.03, s.belt],
        [s.ws0, s.belt], [s.ws0 + 0.1, s.belt - 0.04], [s.L - 0.32, s.hoodF + 0.05], [s.L - 0.12, s.hoodF - 0.02], [s.L - 0.04, s.hoodF - 0.16], [s.L, s.hoodF - 0.32]]);
    }
    var p = [[0, s.deckR - 0.16], [0.04, s.deckR - 0.05], [0.14, s.deckR]];
    if (s.style === 'coupe' || s.style === 'liftback') p.push([s.rg0 - 0.12, s.belt + 0.03]);
    p.push([s.rg0, s.belt], [s.ws0, s.belt], [s.ws0 + 0.12, s.belt - 0.015],
      [s.L - 0.45, s.hoodF + 0.03], [s.L - 0.16, s.hoodF - 0.02], [s.L - 0.04, s.hoodF - 0.13], [s.L, s.hoodF - 0.26]);
    return lineFn(p);
  }
  function lowerBot(s) {
    var bot = s.clr + 0.03, suv = s.style === 'suv';
    var base = lineFn([[0, bot + 0.3], [0.08, bot + 0.1], [0.3, bot], [s.L - 0.3, bot], [s.L - 0.08, bot + (suv ? 0.14 : 0.05)], [s.L, bot + 0.22]]);
    var ar = s.wr + 0.045;
    return function (x) {
      var y = base(x);
      [s.rOH, s.rOH + s.wb].forEach(function (ax) {
        var d = x - ax;
        if (Math.abs(d) < ar) y = Math.max(y, s.wr + Math.sqrt(ar * ar - d * d) * 0.98);
      });
      return y;
    };
  }
  function roofTop(s) {
    var H = s.H, p = [[s.rg0, s.belt - 0.005]];
    if (s.style === 'van') {
      return lineFn([[s.rg0, s.belt - 0.005], [s.rg0 + 0.02, H - 0.04], [s.rg0 + 0.08, H], [s.rf - 0.1, H], [s.rf + 0.06, H - 0.07], [s.ws0, s.belt - 0.005]]);
    }
    if (s.style === 'suv') p.push([s.rr - 0.03, H - 0.08], [s.rr + 0.08, H - 0.01]);
    else if (s.style === 'hothatch') p.push([s.rr - 0.1, H - 0.13], [s.rr + 0.12, H - 0.015]);
    else if (s.style === 'hatch') p.push([s.rr - 0.06, H - 0.08], [s.rr + 0.1, H - 0.01]);
    else p.push([s.rr - 0.18, H - 0.13], [s.rr + 0.14, H - 0.015]);
    p.push([(s.rr + s.rf) / 2, H], [s.rf - 0.12, H - 0.005], [s.rf + 0.02, H - 0.04], [s.ws0, s.belt - 0.005]);
    return lineFn(p);
  }
  function xSamples(s, x0, x1, n) {
    var xs = [];
    for (var i = 0; i <= n; i++) { var u = i / n; xs.push(x0 + (x1 - x0) * (0.5 - 0.5 * Math.cos(u * PI))); }
    // densify around wheel arches
    [s.rOH, s.rOH + s.wb].forEach(function (ax) { for (var k = -1; k <= 1; k += 0.08) xs.push(ax + k * (s.wr + 0.05)); });
    xs = xs.filter(function (x) { return x >= x0 && x <= x1; }).sort(function (a, b) { return a - b; });
    return xs.filter(function (x, i) { return i === 0 || x - xs[i - 1] > 0.004; });
  }

  function mesh(geo, mat) { return new THREE.Mesh(geo, typeof mat === 'string' ? M[mat] : mat); }

  function carProcedural(vid, opts) {
    opts = opts || {};
    var s = SPEC[vid] || SPEC.generic;
    var paint = M.carPaint(opts.paint || s.paint);
    var root = new THREE.Group(); root.name = 'car';
    var body = new THREE.Group(); body.name = 'body';
    root.add(body);
    var W = s.W, cx = s.L / 2, van = s.style === 'van';

    // ---- lower body (lofted shell)
    var topF = lowerTop(s), botF = lowerBot(s);
    var lower = loft({
      xs: xSamples(s, 0, s.L, 90), nt: 64, top: topF, bot: botF, nTop: 5, nBot: 10, nSide: 4.5,
      half: function (x, y) { return W / 2 * endRound(x, s.L, endE(s, x)) * tumble(y, s, van ? 0.025 : 0.05) * (y < s.clr + 0.12 ? 0.97 : 1); }
    });
    lower.translate(-cx, 0, 0);
    var lowerM = mesh(lower, paint); body.add(lowerM);

    // ---- greenhouse (glass) + painted roof skin
    var gw = W * (van ? 0.95 : (s.style === 'suv' ? 0.9 : 0.87));
    var rt = roofTop(s);
    var ghBot = function () { return s.belt - 0.04; };
    var ghHalf = function (x, y) { return gw / 2 * endRound(x - s.rg0, s.ws0 - s.rg0, van ? 0.04 : 0.12) * tumble(y, s, van ? 0.09 : 0.24); };
    var gh = loft({ x0: s.rg0 + 0.005, x1: s.ws0 - 0.005, nx: 60, nt: 48, top: rt, bot: ghBot, nTop: 3.2, nBot: 8, nSide: 3, half: ghHalf });
    gh.translate(-cx, 0, 0);
    body.add(mesh(gh, 'glass'));
    var roofMat = s.style === 'hothatch' ? M.clone('plasticBlack', { roughness: 0.3, color: 0x141517 }) : paint;
    var roofG = loft({ x0: s.rr + 0.02, x1: s.rf - 0.02, nx: 40, nt: 40, top: rt, bot: ghBot, nTop: 3.2, nBot: 8, nSide: 3,
      t0: PI * 0.2, t1: PI * 0.8, lift: 0.004, scale: 1.01, half: ghHalf });
    roofG.translate(-cx, 0, 0);
    var roofMesh = mesh(roofG, roofMat); roofMesh.material.side = THREE.FrontSide; body.add(roofMesh);

    // ---- surface helpers (so details sit exactly on the shell)
    function halfAt(x, y) { return W / 2 * endRound(x, s.L, endE(s, x)) * tumble(y, s, van ? 0.025 : 0.05); }
    /** x (car coords, centred) where the front (+1) or rear (-1) surface is at lateral offset z, height y */
    function endX(z, y, dir) {
      var lo = 0, hi = 0.8;
      for (var it = 0; it < 30; it++) {
        var mid = (lo + hi) / 2, x = dir > 0 ? s.L - mid : mid;
        if (halfAt(x, y) >= Math.abs(z)) hi = mid; else lo = mid;
      }
      return (dir > 0 ? s.L - hi : hi) - cx;
    }
    /** place an object on the front/rear surface, oriented with it */
    function onEnd(obj, z, y, dir, inset) {
      var x1 = endX(z, y, dir), x2 = endX(z + 0.02 * (z >= 0 ? 1 : -1), y, dir);
      var slope = (x2 - x1) / (0.02 * (z >= 0 ? 1 : -1));
      obj.position.set(x1 - dir * (inset || 0), y, z);
      obj.rotation.y = Math.atan(slope) + (dir < 0 ? PI : 0);
      return obj;
    }
    /** point on the greenhouse shell at length x and section angle th (0 = belt side, PI/2 = roof centre) */
    function ghPoint(x, th, side) {
      var top = rt(x), bot = ghBot(), mid = (top + bot) / 2, hh = (top - bot) / 2;
      var y = mid + hh * sgnPow(Math.sin(th), 2 / 3.2);
      var z = ghHalf(x, y) * sgnPow(Math.cos(th), 2 / 3);
      return new THREE.Vector3(x - cx, y, side * z);
    }
    // pillars (A, B, C) as painted / black strips on both sides
    function zHalf(y, x) { return ghHalf(x == null ? (s.rg0 + s.ws0) / 2 : x, y) * 1.0 + 0.006; }
    [-1, 1].forEach(function (side) {
      // A pillar
      var apts = [];
      for (var ai = 0; ai <= 10; ai++) apts.push(ghPoint(s.ws0 - 0.04 - (s.ws0 - s.rf - 0.02) * ai / 10, 0.04 + ai / 10 * 0.42, side));
      body.add(mesh(G.tube(apts, 0.022, false, 30, 8), paint));
      // B pillar (black)
      var bx = (s.rf + s.rr) / 2 + (s.style === 'coupe' ? 0.25 : 0.05);
      if (s.style !== 'coupe' && !van) {
        var bpts = [];
        for (var bi = 0; bi <= 8; bi++) bpts.push(ghPoint(bx, 0.02 + bi / 8 * 0.62, side));
        body.add(mesh(G.tube(bpts, 0.03, false, 20, 8), 'blackGloss'));
      }
      // C pillar (painted sail) for coupé / liftback / hatches
      var cpts = [];
      if (van) {
        // van: cab door shut line, sliding door (right side = -Z), rear door seam, rubbing strip
        var seam = function (x, y0, y1) {
          var sm = mesh(G.box(0.008, y1 - y0, 0.004), 'blackOxide');
          sm.position.set(x - cx, (y0 + y1) / 2, side * (halfAt(x, (y0 + y1) / 2) + 0.002)); body.add(sm);
        };
        seam(s.rg0 - 0.03, s.clr + 0.25, s.H - 0.12);
        if (side < 0) { seam(s.rg0 - 1.3, s.clr + 0.25, s.H - 0.25); var rail = mesh(G.box(1.3, 0.025, 0.012), 'plasticBlack'); rail.position.set(s.rg0 - 0.7 - cx, s.H - 0.62, side * (halfAt(s.rg0 - 0.7, s.H - 0.62) + 0.006)); body.add(rail); }
        var sl = s.wb - 2 * s.wr - 0.25;
        var strip = mesh(G.rbox(sl, 0.07, 0.03, 0.012), 'plasticTex');
        strip.position.set(s.rOH + s.wb / 2 - cx, 0.62, side * (halfAt(s.rOH + s.wb / 2, 0.62) + 0.008)); body.add(strip);
      }
      var cx0 = s.rg0 + 0.05, cx1 = s.rr + (s.style === 'suv' ? 0.06 : 0.14);
      for (var ci = 0; ci <= 10; ci++) cpts.push(ghPoint(cx0 + (cx1 - cx0) * ci / 10, 0.04 + ci / 10 * 0.45, side));
      var cR = s.style === 'suv' ? 0.04 : (s.style === 'coupe' ? 0.055 : 0.045);
      if (!van) body.add(mesh(G.tube(cpts, cR, false, 30, 8), s.style === 'hothatch' ? 'blackGloss' : paint));
      // window line trim
      var tpts = [];
      for (var ti = 0; ti <= 10; ti++) { var tx = s.rg0 + 0.1 + (s.ws0 - s.rg0 - 0.2) * ti / 10; tpts.push(new THREE.Vector3(tx - cx, s.belt - 0.025, side * (W / 2 * endRound(tx, s.L, 0.42) * tumble(s.belt - 0.025, s, 0.05) + 0.002))); }
      var trim = mesh(G.tube(tpts, 0.006, false, 30, 6), s.style === 'suv' || s.style === 'coupe' ? 'chrome' : 'blackGloss');
      body.add(trim);
      // mirror
      var mir = new THREE.Group();
      if (van) {
        var arm = mesh(G.box(0.03, 0.03, 0.16), 'plasticBlack'); arm.position.z = side * 0.08; mir.add(arm);
        var mhv = mesh(G.rbox(0.08, 0.3, 0.14, 0.03), 'plasticBlack'); mhv.position.set(0, 0.1, side * 0.2); mir.add(mhv);
        var mgv = mesh(G.box(0.005, 0.26, 0.12), 'chrome'); mgv.position.set(-0.042, 0.1, side * 0.2); mir.add(mgv);
      } else {
        var mh = mesh(G.rbox(0.09, 0.08, 0.16, 0.025), s.style === 'hothatch' ? 'blackGloss' : paint); mh.position.z = side * 0.08; mir.add(mh);
        var mg = mesh(G.box(0.005, 0.06, 0.13), 'chrome'); mg.position.set(-0.047, 0, side * 0.08); mir.add(mg);
      }
      var mp = ghPoint(s.ws0 - 0.14, 0.12, side); mir.position.set(mp.x, mp.y, mp.z + side * 0.015);
      body.add(mir);
      // door handles + shut lines
      var doorX = van ? (side < 0 ? [s.rg0 + 0.12, s.rg0 - 0.2] : [s.rg0 + 0.12]) : (s.style === 'coupe' ? [(s.ws0 + s.rf) / 2 - 0.55] : [(s.ws0 + s.rf) / 2 - 0.35, (s.rf + s.rr) / 2 - 0.3]);
      doorX.forEach(function (dx) {
        var hdl = mesh(G.rbox(0.13, 0.025, 0.02, 0.008), s.style === 'coupe' ? 'chrome' : (van ? 'plasticBlack' : paint));
        hdl.position.set(dx - cx, s.belt - 0.08, side * (van ? halfAt(dx, s.belt - 0.08) + 0.008 : W / 2 - 0.035)); body.add(hdl);
      });
      // side sill / cladding
      var sillMat = s.style === 'suv' || van ? 'plasticTex' : (s.style === 'hothatch' ? 'blackGloss' : paint);
      var sill = mesh(G.rbox(s.wb - 2 * (s.wr + 0.06), 0.09, 0.05, 0.02), sillMat);
      sill.position.set(s.rOH + s.wb / 2 - cx, s.clr + 0.07, side * (W / 2 - 0.045)); body.add(sill);
      if (s.style === 'suv') {
        [s.rOH, s.rOH + s.wb].forEach(function (ax) {
          var arch = mesh(G.torus(s.wr + 0.06, 0.03, PI, 32), 'plasticTex');
          arch.position.set(ax - cx, s.wr, side * (W / 2 - 0.05)); body.add(arch);
        });
      }
      if (s.style === 'hothatch') {
        [s.rOH, s.rOH + s.wb].forEach(function (ax) {
          var flare = mesh(G.torus(s.wr + 0.055, 0.035, PI, 32), paint);
          flare.position.set(ax - cx, s.wr + 0.01, side * (W / 2 - 0.04)); body.add(flare);
        });
      }
    });

    // ---- lights, grille, bumpers, plates (all placed on the shell surface)
    var frontX = s.L / 2;
    [-1, 1].forEach(function (side) {
      var hl = new THREE.Group();
      var hlw = van ? 0.36 : (s.style === 'suv' ? 0.3 : (s.style === 'hothatch' ? 0.28 : 0.34)), hlh = van ? 0.2 : (s.style === 'coupe' ? 0.11 : 0.085);
      var housing = mesh(G.rbox(0.12, hlh, hlw, 0.025), 'blackGloss'); hl.add(housing);
      var lens = mesh(G.rbox(0.125, hlh * 0.94, hlw * 0.97, 0.025), 'lens'); hl.add(lens);
      var proj = mesh(G.cylX(0.026, 0.03, 24), 'reflector'); proj.position.set(0.045, 0, -side * hlw * 0.18); hl.add(proj);
      var p2 = proj.clone(); p2.position.z = side * hlw * 0.18; hl.add(p2);
      if (vid === 'volvo-xc60-b4') {
        var t1 = mesh(G.box(0.012, 0.01, hlw * 0.6), 'lightWhite'); t1.position.set(0.058, 0.004, 0); hl.add(t1);
        var t2 = mesh(G.box(0.012, hlh * 0.7, 0.01), 'lightWhite'); t2.position.set(0.058, -0.004, 0); hl.add(t2);
      } else {
        var drl = mesh(G.box(0.012, 0.008, hlw * 0.75), 'lightWhite'); drl.position.set(0.058, -hlh * 0.36, 0); hl.add(drl);
      }
      onEnd(hl, side * (W / 2 - hlw / 2 - (van ? 0.04 : 0.09)), s.hoodF - (van ? 0.12 : 0.1), 1, 0.035);
      hl.name = side > 0 ? 'headlightL' : 'headlightR';
      body.add(hl);
      var tl = new THREE.Group();
      var tlh = van ? 0.5 : (s.style === 'suv' ? 0.32 : 0.1), tlw = van ? 0.12 : (s.style === 'suv' ? 0.14 : 0.3);
      var tlm = mesh(G.rbox(0.06, tlh, tlw, 0.02), 'lightRed'); tl.add(tlm);
      var tlg = mesh(G.rbox(0.064, tlh * 0.92, tlw * 0.96, 0.02), 'lens'); tl.add(tlg);
      onEnd(tl, side * (W / 2 - tlw / 2 - (van ? 0.03 : 0.07)), van ? 0.95 : (s.style === 'suv' ? s.deckR - 0.2 : s.deckR - 0.13), -1, 0.02);
      tl.name = side > 0 ? 'taillightL' : 'taillightR';
      body.add(tl);
    });
    var grilleW = van ? 0.9 : (s.style === 'suv' ? 0.6 : (s.style === 'hothatch' ? 0.66 : 0.5));
    var gH = van ? 0.24 : (s.style === 'hothatch' ? 0.18 : 0.15), gY = s.hoodF - (van ? 0.3 : (s.style === 'hothatch' ? 0.33 : 0.17));
    var grille = mesh(G.rbox(0.05, gH, grilleW, 0.03), 'blackGloss');
    grille.position.set(endX(grilleW / 2, gY, 1) - 0.012, gY, 0); body.add(grille);
    if (vid === 'mb-cl500-c216') {
      for (var gi = 0; gi < 3; gi++) { var bar = mesh(G.box(0.01, 0.012, grilleW * 0.95), 'chrome'); bar.position.set(grille.position.x + 0.027, gY - 0.04 + gi * 0.04, 0); body.add(bar); }
    }
    var iY = s.clr + 0.16, iW = s.W * 0.5;
    var intake = mesh(G.rbox(0.05, 0.09, iW, 0.03), 'plasticTex'); intake.position.set(endX(iW / 2, iY, 1) - 0.014, iY, 0); body.add(intake);
    var pY = s.clr + 0.29;
    var plateF = mesh(G.box(0.006, 0.11, 0.52), 'plasticWhite'); plateF.position.set(endX(0.26, pY, 1) + 0.001, pY, 0); body.add(plateF);
    var prY = van ? s.clr + 0.42 : s.deckR - 0.33;
    var plateR = mesh(G.box(0.006, 0.11, 0.52), 'plasticWhite'); plateR.position.set(endX(0.26, prY, -1) - 0.001, prY, 0); body.add(plateR);
    var dY = van ? s.clr + 0.2 : s.clr + 0.11, dW = van ? s.W * 0.92 : s.W * 0.6;
    var diff = mesh(G.rbox(0.06, van ? 0.22 : 0.08, dW, 0.025), 'plasticTex'); diff.position.set(endX(dW / 2, dY, -1) + 0.02, dY, 0); body.add(diff);
    // exhaust tips
    var tips = vid === 'mb-cl500-c216' || vid === 'toyota-gr-yaris' ? [-1, 1] : (vid === 'skoda-octavia-rs-tdi' ? [-1] : []);
    tips.forEach(function (sd) {
      var tz = sd * (vid === 'toyota-gr-yaris' ? 0.18 : 0.55);
      var tip = mesh(G.cylX(0.038, 0.12, 24), 'chrome'); tip.position.set(endX(tz, s.clr + 0.1, -1) + 0.03, s.clr + 0.1, tz); body.add(tip);
      var hole = mesh(G.cylX(0.03, 0.122, 24), 'blackOxide'); hole.position.copy(tip.position); body.add(hole);
    });
    if (s.style === 'hothatch') {
      var spoiler = mesh(G.rbox(0.2, 0.025, gw * 0.85, 0.01), 'blackGloss'); spoiler.position.set(s.rr - 0.02 - cx, rt(s.rr) + 0.01, 0); spoiler.rotation.z = -0.25; body.add(spoiler);
      var hx = s.L - 0.6;
      var scoop = mesh(G.rbox(0.24, 0.035, 0.38, 0.015), 'blackGloss'); scoop.position.set(hx - cx, topF(hx) + 0.012, 0); body.add(scoop);
    }
    if (van) {
      var bumperF = mesh(G.rbox(0.08, 0.3, W * 0.94, 0.04), 'plasticTex');
      bumperF.position.set(endX(W * 0.47, s.clr + 0.24, 1) - 0.01, s.clr + 0.24, 0); body.add(bumperF);
      plateF.position.x = bumperF.position.x + 0.042; plateF.position.y = s.clr + 0.26;
      var rearSeam = mesh(G.box(0.004, s.H - s.clr - 0.5, 0.008), 'blackOxide');
      rearSeam.position.set(endX(0.004, 1.4, -1) - 0.002, (s.H + s.clr + 0.35) / 2, 0); body.add(rearSeam);
      [-0.32, 0.32].forEach(function (hz) { var rh = mesh(G.rbox(0.02, 0.03, 0.12, 0.008), 'plasticBlack'); rh.position.set(endX(Math.abs(hz), 1.25, -1) - 0.01, 1.25, hz * 0.1); body.add(rh); });
    }
    if (s.style === 'suv') {
      [-1, 1].forEach(function (sd) {
        var rp = [];
        for (var ri = 0; ri <= 10; ri++) { var q = ghPoint(s.rr + 0.12 + (s.rf - s.rr - 0.3) * ri / 10, 1.2, sd); q.y += 0.03; rp.push(q); }
        body.add(mesh(G.tube(rp, 0.014, false, 30, 8), 'alu'));
        [0, 10].forEach(function (ri) { var f = mesh(G.rbox(0.06, 0.035, 0.03, 0.01), 'plasticBlack'); f.position.copy(rp[ri]); f.position.y -= 0.015; body.add(f); });
      });
      var skidF = mesh(G.rbox(0.04, 0.05, 0.8, 0.015), 'alu'); skidF.position.set(endX(0.4, s.clr + 0.09, 1) - 0.01, s.clr + 0.09, 0); body.add(skidF);
    }
    if (opts.contactShadow !== false) root.add(K.FX.contactShadow(s.L * 1.15, W * 1.25, 0.6));
    // underbody (dark floor so lifting views look right)
    var floor = mesh(G.box(s.L - 1.0, 0.03, W - 0.45), 'plasticTex'); floor.position.set(0, s.clr + 0.015, 0); body.add(floor);

    // ---- wheels
    var wheels = [];
    var tz = W / 2 - s.tw / 2 - 0.035;
    [['r', s.rOH - cx], ['f', s.rOH + s.wb - cx]].forEach(function (ax) {
      [-1, 1].forEach(function (side) {
        var pivot = new THREE.Group();
        pivot.position.set(ax[1], s.wr, side * tz);
        var w = P.wheel({ r: s.wr, w: s.tw, rim: s.wr * (vid === 'volvo-xc60-b4' ? 0.66 : (van ? 0.64 : 0.7)), rimMat: s.rim || 'rimSilver', spokes: vid === 'toyota-gr-yaris' ? 10 : (van ? 8 : 5) });
        if (side < 0) w.rotation.y = PI; // outer face always outwards
        pivot.add(w);
        // brake disc + caliper visible through spokes
        var disc = P.brakeDisc({ r: s.wr * 0.5, vented: true });
        disc.position.z = side * -0.02; if (side < 0) disc.rotation.y = PI;
        pivot.add(disc);
        var calMat = vid === 'toyota-gr-yaris' ? 'caliperRed' : (vid === 'skoda-octavia-rs-tdi' ? 'caliperRed' : 'caliperBlack');
        var cal = mesh(G.sector(s.wr * 0.5 - 0.05, s.wr * 0.5 + 0.02, ax[0] === 'f' ? PI * 0.7 : PI * 0.6, ax[0] === 'f' ? PI * 1.15 : PI * 1.0, 0.07, 0.01), calMat);
        cal.position.z = side * -0.02; if (side < 0) cal.rotation.y = PI;
        pivot.add(cal);
        root.add(pivot);
        wheels.push({ pivot: pivot, wheel: w, axle: ax[0], side: side, base: pivot.position.clone() });
      });
    });

    var dims = {
      L: s.L, W: W, H: s.H, wb: s.wb, wr: s.wr, clr: s.clr, belt: s.belt, hoodF: s.hoodF,
      xr: s.rOH - cx, xf: s.rOH + s.wb - cx, track: tz * 2, front: frontX, rear: -frontX
    };
    var jy = s.clr + 0.01, jz = W / 2 - 0.1;
    var jackPoints = [
      new THREE.Vector3(dims.xf - s.wr - 0.28, jy, jz), new THREE.Vector3(dims.xr + s.wr + 0.28, jy, jz),
      new THREE.Vector3(dims.xf - s.wr - 0.28, jy, -jz), new THREE.Vector3(dims.xr + s.wr + 0.28, jy, -jz)
    ];
    root.userData = { body: body, wheels: wheels, dims: dims, jackPoints: jackPoints, spec: s };
    return { group: root, body: body, wheels: wheels, dims: dims, jackPoints: jackPoints, spec: s };
  };

  /* ====================================================================== MODEL-BASED CARS
   * Real car models (assets/cars/<vehicleId>.js, generated by tools/car-assets from the
   * "Generic passenger car pack" by Comrade1280, CC-BY 4.0). Loaded on demand as classic scripts so the
   * app also works from file://. K.car() uses them when ready and falls back to the procedural body. */
  var assetState = {}, assetWaiters = {}, built = {};
  function b64bytes(s) { var bin = atob(s), n = bin.length, a = new Uint8Array(n); for (var i = 0; i < n; i++) a[i] = bin.charCodeAt(i); return a; }
  function loadScript(src, cb) {
    var el = document.createElement('script'); el.src = src; el.async = true;
    el.onload = function () { cb(true); }; el.onerror = function () { cb(false); };
    document.head.appendChild(el);
  }
  function loadTex(url, srgb, cb) {
    var img = new Image();
    img.onload = function () {
      var t = new THREE.Texture(img); t.encoding = srgb ? THREE.sRGBEncoding : THREE.LinearEncoding; t.anisotropy = 4;
      t.userData = { keep: true }; t.needsUpdate = true; cb(t);
    };
    img.onerror = function () { cb(null); };
    img.src = url;
  }
  /** decode quantised geometry; scale = [sx, sy, sz] baked into positions (normals corrected) */
  function decodeGeo(pk, scale) {
    var q = new Uint16Array(b64bytes(pk.pos).buffer), nq = new Int8Array(b64bytes(pk.nrm).buffer), uq = new Uint16Array(b64bytes(pk.uv).buffer);
    var ib = b64bytes(pk.idx), idx = pk.idx32 ? new Uint32Array(ib.buffer) : new Uint16Array(ib.buffer);
    var n = pk.n, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (var i = 0; i < n; i++) {
      pos[i * 3] = (pk.min[0] + q[i * 3] / 65535 * pk.size[0]) * scale[0];
      pos[i * 3 + 1] = (pk.min[1] + q[i * 3 + 1] / 65535 * pk.size[1]) * scale[1];
      pos[i * 3 + 2] = (pk.min[2] + q[i * 3 + 2] / 65535 * pk.size[2]) * scale[2];
      var nx = nq[i * 4] / scale[0], ny = nq[i * 4 + 1] / scale[1], nz = nq[i * 4 + 2] / scale[2], l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nrm[i * 3] = nx / l; nrm[i * 3 + 1] = ny / l; nrm[i * 3 + 2] = nz / l;
      uv[i * 2] = uq[i * 2] / 65535; uv[i * 2 + 1] = uq[i * 2 + 1] / 65535;
    }
    return { pos: pos, nrm: nrm, uv: uv, idx: idx, ranges: pk.ranges };
  }
  function geoFrom(d, ranges, centre) {
    // ranges: [[start,count,materialIndex]...] over d.idx; builds a compact geometry (only used vertices)
    var remap = {}, pos = [], nrm = [], uv = [], idx = [], groups = [], c = centre || [0, 0, 0];
    ranges.forEach(function (r) {
      var start = idx.length;
      for (var i = r[0]; i < r[0] + r[1]; i++) {
        var v = d.idx[i], k = remap[v];
        if (k === undefined) { k = remap[v] = pos.length / 3; pos.push(d.pos[v * 3] - c[0], d.pos[v * 3 + 1] - c[1], d.pos[v * 3 + 2] - c[2]); nrm.push(d.nrm[v * 3], d.nrm[v * 3 + 1], d.nrm[v * 3 + 2]); uv.push(d.uv[v * 2], d.uv[v * 2 + 1]); }
        idx.push(k);
      }
      groups.push([start, idx.length - start, r[2]]);
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.userData.shared = true;
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
  function centroid(d, r) {
    var x = 0, y = 0, z = 0;
    for (var i = r[0]; i < r[0] + r[1]; i++) { var v = d.idx[i]; x += d.pos[v * 3]; y += d.pos[v * 3 + 1]; z += d.pos[v * 3 + 2]; }
    return [x / r[1], y / r[1], z / r[1]];
  }
  function shared(m) { m.userData.shared = true; return m; }

  function buildAsset(vid, A, sharedA, tex) {
    var s = SPEC[vid] || SPEC.generic;
    var sc = [s.L / A.L, s.H / A.H, s.W / A.W];
    var d = decodeGeo(A.body, sc), R = A.body.ranges;
    var bodyMat = shared(new THREE.MeshPhysicalMaterial({ map: tex.body, roughnessMap: tex.bodyOrm, metalnessMap: tex.bodyOrm, roughness: 1, metalness: 1,
      clearcoat: 1, clearcoatMap: tex.bodyOrm, clearcoatRoughness: 0.035, envMapIntensity: 1.0 }));
    var opticsMat = shared(new THREE.MeshStandardMaterial({ map: tex.lights, emissiveMap: tex.lights, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.12, metalness: 0.15 }));
    var glassMat = shared(new THREE.MeshPhysicalMaterial({ color: 0x0b1116, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.8, clearcoat: 1, envMapIntensity: 1.2 }));
    var panelMat = M.carPaint((Math.round(A.paint[0] * 0.9) << 16) | (Math.round(A.paint[1] * 0.9) << 8) | Math.round(A.paint[2] * 0.9));
    // one mesh per material (scenes clone / fade materials per mesh, so no multi-material meshes)
    var shell = {};
    [['0', 'body'], ['1', 'glass'], ['6', 'optics'], ['7', 'panel']].forEach(function (m) { if (R[m[0]]) shell[m[1]] = geoFrom(d, [[R[m[0]][0], R[m[0]][1], null]]); });
    var lamps = {};
    [['2', 'headlightL'], ['3', 'headlightR'], ['4', 'taillightL'], ['5', 'taillightR']].forEach(function (m) {
      if (!R[m[0]]) return;
      var c = centroid(d, R[m[0]]);
      lamps[m[1]] = { centre: c, geo: geoFrom(d, [[R[m[0]][0], R[m[0]][1], null]], c) };
    });
    // wheel: uniform scale to the real tyre radius (keeps it round), width follows
    var wr = s.wr, ws = wr / A.wheelR;
    var wd = decodeGeo(A.wheel, [ws, ws, ws * Math.min(1.15, Math.max(0.8, s.tw / (A.wheelW * ws)))]);
    var wheelGeo = geoFrom(wd, [[0, wd.idx.length, null]]);
    var wheelMat = shared(new THREE.MeshStandardMaterial({ map: tex.wheel, roughnessMap: tex.wheelOrm, metalnessMap: tex.wheelOrm, roughness: 1, metalness: 0.5, envMapIntensity: 1.5 }));
    // find the wheel face depth at the bolt circle (for the separate, removable wheel bolts)
    var probe = new THREE.Mesh(wheelGeo, wheelMat), rc = new THREE.Raycaster(), pcd = Math.min(0.058, wr * 0.19), faceZ = 0;
    probe.updateMatrixWorld(true);
    for (var i = 0; i < 5; i++) {
      var a = i / 5 * PI * 2 + PI / 2;
      rc.set(new THREE.Vector3(Math.cos(a) * pcd, Math.sin(a) * pcd, 1), new THREE.Vector3(0, 0, -1));
      var hit = rc.intersectObject(probe, false)[0];
      if (hit) faceZ += hit.point.z / 5;
    }
    return { spec: s, scale: sc, shell: shell, lamps: lamps, wheelGeo: wheelGeo, wheelR: wr, pcd: pcd, faceZ: faceZ,
      mats: { body: bodyMat, optics: opticsMat, glass: glassMat, panel: panelMat, wheel: wheelMat },
      wheels: A.wheels.map(function (w) { return [w[0] * sc[0], wr, w[2] * sc[2]]; }), sill: A.sill * sc[1] };
  }

  /** Load the car model for a vehicle (once); cb() is called when K.car(vid) can use it (or it failed → procedural fallback). */
  K.ensureCar = function (vid, cb) {
    if (!SPEC[vid]) vid = 'generic';
    if (assetState[vid] === 'ready' || assetState[vid] === 'failed') { cb(); return; }
    (assetWaiters[vid] = assetWaiters[vid] || []).push(cb);
    if (assetState[vid] === 'loading') return;
    assetState[vid] = 'loading';
    function done(ok) {
      assetState[vid] = ok ? 'ready' : 'failed';
      var w = assetWaiters[vid]; assetWaiters[vid] = [];
      w.forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
    }
    function step2() {
      var all = S.carAssets || {}, A = all[vid], sh = all._shared;
      if (!A || !sh) { done(false); return; }
      var tex = {}, todo = 5, failed = false;
      function got(k) { return function (t) { if (!t) failed = true; tex[k] = t; if (--todo === 0) { if (failed) { done(false); return; } try { built[vid] = buildAsset(vid, A, sh, tex); done(true); } catch (e) { console.error('car asset ' + vid, e); done(false); } } }; }
      loadTex(A.tex.body, true, got('body')); loadTex(A.tex.bodyOrm, false, got('bodyOrm'));
      loadTex(A.tex.wheel, true, got('wheel')); loadTex(A.tex.wheelOrm, false, got('wheelOrm'));
      if (K._lightsTex) { got('lights')(K._lightsTex); } else loadTex(sh.lights, true, function (t) { K._lightsTex = t; got('lights')(t); });
    }
    var need = [];
    if (!(S.carAssets && S.carAssets._shared)) need.push('assets/cars/_shared.js');
    if (!(S.carAssets && S.carAssets[vid])) need.push('assets/cars/' + vid + '.js');
    var left = need.length;
    if (!left) { step2(); return; }
    need.forEach(function (src) { loadScript(src, function () { if (--left === 0) step2(); }); });
  };
  K.carReady = function (vid) { return assetState[SPEC[vid] ? vid : 'generic'] === 'ready'; };

  function wheelBolts(parent, B, mat) {
    var bolts = [];
    for (var j = 0; j < 5; j++) {
      var b = j / 5 * PI * 2 + PI / 2;
      var bolt = new THREE.Group();
      var seat = mesh(G.cyl(0.0125, 0.006, 20), mat || 'chrome'); seat.rotation.x = PI / 2; seat.position.z = -0.006;
      var head = mesh(G.hex(0.0105, 0.014), mat || 'chrome'); head.rotation.x = PI / 2;
      bolt.add(seat); bolt.add(head);
      bolt.position.set(Math.cos(b) * B.pcd, Math.sin(b) * B.pcd, B.faceZ + 0.006);
      parent.add(bolt); bolts.push(bolt);
    }
    return bolts;
  }
  /** Model wheel of a vehicle as a group (axis Z, outer face +Z) with userData.bolts; null if the model is not loaded. */
  K.modelWheel = function (vid, r) {
    var B = built[SPEC[vid] ? vid : 'generic'];
    if (!B) return null;
    var g = new THREE.Group(); g.name = 'wheel';
    var m = new THREE.Mesh(B.wheelGeo, B.mats.wheel); g.add(m);
    var k = r ? r / B.wheelR : 1;
    g.userData.bolts = wheelBolts(g, B);
    g.userData.tyre = m;
    if (k !== 1) g.scale.setScalar(k);
    return g;
  };

  function carFromModel(vid, opts) {
    var B = built[vid], s = B.spec, W = s.W;
    var root = new THREE.Group(); root.name = 'car';
    var body = new THREE.Group(); body.name = 'body'; root.add(body);
    ['body', 'panel', 'optics', 'glass'].forEach(function (k) {
      if (!B.shell[k]) return;
      var m = new THREE.Mesh(B.shell[k], B.mats[k]); m.name = 'shell-' + k; if (k === 'glass') m.renderOrder = 2;
      body.add(m);
    });
    ['headlightL', 'headlightR', 'taillightL', 'taillightR'].forEach(function (n) {
      var L = B.lamps[n], g = new THREE.Group(); g.name = n;
      if (L) { g.position.set(L.centre[0], L.centre[1], L.centre[2]); g.add(new THREE.Mesh(L.geo, B.mats.optics)); }
      else { g.position.set((n.indexOf('head') === 0 ? 1 : -1) * (s.L / 2 - 0.1), s.hoodF - 0.1, (n.slice(-1) === 'L' ? 1 : -1) * (W / 2 - 0.3)); g.add(mesh(G.box(0.02, 0.06, 0.2), 'lightOff')); }
      body.add(g);
    });
    if (opts.contactShadow !== false) root.add(K.FX.contactShadow(s.L * 1.15, W * 1.25, 0.6));
    var xs = B.wheels.map(function (w) { return w[0]; }), xr = Math.min.apply(null, xs), xf = Math.max.apply(null, xs);
    var tz = Math.abs(B.wheels[0][2]);
    var wheels = [];
    [['r', xr], ['f', xf]].forEach(function (ax) {
      [-1, 1].forEach(function (side) {
        var pivot = new THREE.Group(); pivot.position.set(ax[1], B.wheelR, side * tz);
        var w = K.modelWheel(vid);
        if (side < 0) w.rotation.y = PI;
        pivot.add(w);
        var disc = P.brakeDisc({ r: B.wheelR * 0.5, vented: true });
        disc.position.z = side * -0.03; if (side < 0) disc.rotation.y = PI;
        pivot.add(disc);
        root.add(pivot);
        wheels.push({ pivot: pivot, wheel: w, axle: ax[0], side: side, base: pivot.position.clone() });
      });
    });
    var dims = { L: s.L, W: W, H: s.H, wb: xf - xr, wr: B.wheelR, clr: s.clr, belt: s.belt, hoodF: s.hoodF, xr: xr, xf: xf, track: tz * 2, front: s.L / 2, rear: -s.L / 2 };
    var jy = Math.max(0.12, B.sill) + 0.005, jz = W / 2 - 0.1;
    var jackPoints = [
      new THREE.Vector3(xf - B.wheelR - 0.28, jy, jz), new THREE.Vector3(xr + B.wheelR + 0.28, jy, jz),
      new THREE.Vector3(xf - B.wheelR - 0.28, jy, -jz), new THREE.Vector3(xr + B.wheelR + 0.28, jy, -jz)
    ];
    root.userData = { body: body, wheels: wheels, dims: dims, jackPoints: jackPoints, spec: s, model: true };
    return { group: root, body: body, wheels: wheels, dims: dims, jackPoints: jackPoints, spec: s, model: true };
  }

  K.car = function (vid, opts) {
    opts = opts || {};
    if (!SPEC[vid]) vid = 'generic';
    if (built[vid] && !opts.procedural && !opts.paint) return carFromModel(vid, opts);
    return carProcedural(vid, opts);
  };
})(window.STU);
