/* STUMechanic 3D – shared materials (K.M), geometry helpers (K.G), parts (K.P) and FX (K.FX).
 * All parts are built in metres. Conventions per part are documented above each builder.
 */
(function (S) {
  'use strict';
  var THREE = window.THREE;
  if (!THREE) return;
  var K = S.three.kit;
  var M = K.M = {}, G = K.G = {}, P = K.P = {}, FX = K.FX = {};
  var PI = Math.PI;

  /* ================================================================ DETAIL
   * Procedural surface micro-detail injected into Standard/Physical materials (no texture files):
   * M.detail(material, { pattern, scale, bump, rough, color, space, ... })
   *   pattern: 'grain' (cast / rubber / plastic), 'floor' (concrete, world space), 'lathe' (concentric machining
   *            marks around the object's Z axis), 'tyre' (tread blocks + sidewall ribs, axis Z; needs R, W),
   *            'flake' (metallic paint sparkle), 'weave' (fabric), 'rust' (mottled two-tone)
   *   scale: features per metre · bump: normal strength · rough: ± roughness variation · color: ± albedo variation
   *   space: 'object' (default, sticks to moving parts) | 'world'
   * Clones made with material.clone() keep the detail (Material.copy is patched below). */
  var _matCopy = THREE.Material.prototype.copy;
  THREE.Material.prototype.copy = function (src) {
    _matCopy.call(this, src);
    if (src.userData && src.userData.detailOpts) {
      this.onBeforeCompile = src.onBeforeCompile;
      this.customProgramCacheKey = src.customProgramCacheKey;
      this.extensions = src.extensions;
    }
    if (this.userData) { delete this.userData.shared; delete this.userData.keepMap; } // a copy is never the shared original
    return this;
  };
  var NOISE_GLSL = [
    'float stuHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
    'float stuNoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(mix(stuHash(i), stuHash(i + vec3(1,0,0)), f.x), mix(stuHash(i + vec3(0,1,0)), stuHash(i + vec3(1,1,0)), f.x), f.y),',
    '             mix(mix(stuHash(i + vec3(0,0,1)), stuHash(i + vec3(1,0,1)), f.x), mix(stuHash(i + vec3(0,1,1)), stuHash(i + vec3(1,1,1)), f.x), f.y), f.z); }',
    'float stuFbm(vec3 p){ return stuNoise(p) * 0.6 + stuNoise(p * 2.7 + 3.1) * 0.3 + stuNoise(p * 6.3 + 7.7) * 0.1; }'
  ].join('\n');
  function f(n) { var t = String(+n); return t.indexOf('.') < 0 && t.indexOf('e') < 0 ? t + '.0' : t; }
  /** GLSL that sets: float stuH (height 0..1 for bump), float stuR (roughness factor), vec3 stuC (albedo factor),
   *  float stuF (0..1 fade: 0 when the detail is smaller than a pixel – avoids shimmering "TV static"). */
  function patternGLSL(o) {
    var sc = f(o.scale || 200), rv = f(o.rough || 0), cv = f(o.color || 0);
    var fade = 'float stuF = 1.0 - smoothstep(0.25, 0.7, max(length(dFdx(q)), length(dFdy(q))));';
    switch (o.pattern) {
      case 'floor':
        return 'vec3 q0 = vStuPos * ' + sc + '; vec3 q = q0 * 60.0; ' + fade +
          ' float midF = 1.0 - smoothstep(0.02, 0.08, max(length(dFdx(q0)), length(dFdy(q0))));' +
          ' float big = mix(0.5, stuFbm(q0 * 0.3), 1.0 - smoothstep(0.05, 0.3, max(length(dFdx(q0)), length(dFdy(q0))))); float mid = mix(0.5, stuNoise(q0 * 4.0), midF); float fine = stuNoise(q) * stuF;' +
          ' float px = max(length(dFdx(q0.xz)), length(dFdy(q0.xz)));' +
          ' vec2 jt = abs(fract(q0.xz / 4.0) - 0.5) * 4.0; float jd = 2.0 - max(jt.x, jt.y); float joint = (1.0 - smoothstep(0.004, 0.006 + px, jd)) * (1.0 - smoothstep(0.02, 0.06, px));' +
          ' float dF = 1.0 - smoothstep(5.0, 13.0, length(vViewPosition)); big = mix(0.5, big, dF); mid = mix(0.5, mid, dF); joint *= dF;' +
          ' float stuH = fine;' +
          ' float stuR = 1.0 + (big - 0.5) * 2.0 * ' + rv + ' + (mid - 0.5) * ' + rv + ' + joint * 0.5;' +
          ' vec3 stuC = vec3(1.0 + (big - 0.5) * 2.0 * ' + cv + ' + (mid - 0.5) * 0.04 + (fine - 0.5 * stuF) * 0.05 - joint * 0.3);';
      case 'lathe':
        return 'float rr = length(vStuPos.xy); vec3 q = vec3(rr * ' + sc + ' * 0.16); ' + fade +
          ' float ring = sin(rr * ' + sc + ') * 0.5 + 0.5; float n1 = stuNoise(vec3(rr * ' + sc + ' * 0.07, 0.0, 0.0)); float n2 = stuNoise(vec3(rr * ' + sc + ' * 0.011, 3.0, 0.0));' +
          ' float stuH = (ring * 0.6 + n1 * 0.4) * stuF;' +
          ' float stuR = 1.0 + ((n1 - 0.5) * stuF + (n2 - 0.5)) * 2.0 * ' + rv + ';' +
          ' vec3 stuC = vec3(1.0 + ((n1 - 0.5) * stuF + (n2 - 0.5)) * 2.0 * ' + cv + ');';
      case 'tyre':
        return 'float R = ' + f(o.R) + '; float W = ' + f(o.W) + '; float rr = length(vStuPos.xy); float ang = atan(vStuPos.y, vStuPos.x); float az = abs(vStuPos.z);' +
          ' vec3 q = vStuPos * 160.0; ' + fade + ' vec3 q2 = vStuPos * 900.0; float fineF = 1.0 - smoothstep(0.25, 0.7, max(length(dFdx(q2)), length(dFdy(q2))));' +
          ' float tread = smoothstep(R - 0.024, R - 0.012, rr) * (1.0 - smoothstep(W * 0.41, W * 0.47, az));' +
          ' float lug = fract(ang * ' + f(o.lugs || 64) + ' / 6.2831853 + az / W * 1.4 * sign(vStuPos.z));' +
          ' float sipe = smoothstep(0.0, 0.1, lug) * (1.0 - smoothstep(0.84, 0.94, lug));' +
          ' float zc = az / W; float groove = (1.0 - smoothstep(0.014, 0.03, abs(zc - 0.11))) + (1.0 - smoothstep(0.014, 0.03, abs(zc - 0.29)));' +
          ' float blocks = mix(1.0, sipe, stuF) * (1.0 - clamp(groove, 0.0, 1.0));' +
          ' float side = 1.0 - tread; float rib = (sin(rr * 1100.0) * 0.5 + 0.5) * smoothstep(R * 0.74, R * 0.78, rr) * (1.0 - smoothstep(R * 0.80, R * 0.82, rr)) * fineF;' +
          ' float letters = step(0.5, stuNoise(vec3(ang * 26.0, rr * 300.0, 1.0))) * smoothstep(R * 0.845, R * 0.855, rr) * (1.0 - smoothstep(R * 0.905, R * 0.915, rr)) * stuF;' +
          ' float grain = stuNoise(q2) * fineF;' +
          ' float stuH = tread * blocks * 40.0 + side * (rib * 3.0 + letters * 8.0) + grain;' +
          ' float stuR = 1.0 - side * letters * 0.1 + (grain - 0.5 * fineF) * 0.1;' +
          ' vec3 stuC = vec3(1.0 - tread * (1.0 - blocks) * 0.5 + side * letters * 0.3 + (grain - 0.5 * fineF) * 0.1);';
      case 'flake':
        return 'vec3 q = vStuPos * ' + sc + '; ' + fade + ' float fl = stuHash(floor(q)); float stuH = fl * stuF; float stuR = 1.0; vec3 stuC = vec3(1.0 + (fl - 0.5) * 2.0 * ' + cv + ' * stuF);';
      case 'weave':
        return 'vec3 q = vStuPos * ' + sc + '; ' + fade + ' float wv = sin(q.x * 6.2831853) * sin(q.y * 6.2831853) * sin(q.z * 6.2831853 + 1.0); float n1 = stuNoise(q * 0.07);' +
          ' float stuH = (wv * 0.5 + 0.5) * stuF; float stuR = 1.0 + (n1 - 0.5) * 2.0 * ' + rv + '; vec3 stuC = vec3(1.0 + (wv * 0.5) * 2.0 * ' + cv + ' * stuF + (n1 - 0.5) * ' + cv + ');';
      case 'rust':
        return 'vec3 q = vStuPos * ' + sc + '; ' + fade + ' float big = stuFbm(q * 0.12); float fine = stuFbm(q);' +
          ' float stuH = fine * stuF; float stuR = 1.0 + (fine - 0.5) * 2.0 * ' + rv + ' * stuF;' +
          ' vec3 stuC = mix(vec3(0.6, 0.45, 0.38), vec3(1.3, 1.08, 0.86), smoothstep(0.3, 0.7, big)) * (1.0 + (fine - 0.5) * 2.0 * ' + cv + ' * stuF);';
      default: // grain
        return 'vec3 q = vStuPos * ' + sc + '; ' + fade + ' float g = stuFbm(q); float big = stuNoise(q * 0.045); float stuH = g * stuF;' +
          ' float stuR = 1.0 + (g - 0.5) * 2.0 * ' + rv + ' * stuF + (big - 0.5) * ' + rv + ';' +
          ' vec3 stuC = vec3(1.0 + (g - 0.5) * 2.0 * ' + cv + ' * stuF + (big - 0.5) * ' + cv + ');';
    }
  }
  M.detail = function (mat, o) {
    o = Object.assign({ pattern: 'grain', scale: 200, bump: 1, rough: 0.1, color: 0.05, space: 'object' }, o || {});
    var key = JSON.stringify(o);
    mat.userData.detailOpts = o;
    mat.extensions = { derivatives: true };
    mat.customProgramCacheKey = function () { return 'stu:' + key; };
    mat.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vStuPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.space === 'world' ? 'vStuPos = (modelMatrix * vec4(position, 1.0)).xyz;' : 'vStuPos = position;'));
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vStuPos;\n' + NOISE_GLSL)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + patternGLSL(o) + '\ndiffuseColor.rgb *= stuC;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * stuR, 0.03, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.bump ? [
          '{ vec2 dH = vec2(dFdx(stuH), dFdy(stuH)) * ' + f(o.height != null ? o.height : o.bump * 0.1 / ((o.pattern === 'floor' ? 60 : (o.pattern === 'lathe' ? 0.16 : 1)) * (o.scale || 200))) + ';',
          '  vec3 sX = dFdx(-vViewPosition); vec3 sY = dFdy(-vViewPosition);',
          '  vec3 r1 = cross(sY, normal); vec3 r2 = cross(normal, sX);',
          '  float det = dot(sX, r1);',
          '  vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);',
          '  normal = normalize(abs(det) * normal - grad); }'
        ].join('\n') : ''));
    };
    mat.needsUpdate = true;
    return mat;
  };

  /* =============================================================== MATERIALS */
  function def(name, params, physical) {
    var m = physical ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params);
    m.name = name;
    m.userData.shared = true;
    M[name] = m;
    return m;
  }
  def('steel', { color: 0xbfc5cc, metalness: 0.8, roughness: 0.3 });
  def('steelDark', { color: 0x777d86, metalness: 0.75, roughness: 0.42 });
  def('chrome', { color: 0xf2f4f6, metalness: 1, roughness: 0.14 });
  def('zinc', { color: 0xd4cba2, metalness: 0.8, roughness: 0.38 });
  def('blackOxide', { color: 0x2a2c30, metalness: 0.8, roughness: 0.45 });
  def('castIron', { color: 0x6c7077, metalness: 0.6, roughness: 0.74 });
  def('discFace', { color: 0xb6bbc1, metalness: 0.55, roughness: 0.34 });
  def('alu', { color: 0xcdd2d8, metalness: 0.8, roughness: 0.32 });
  def('aluCast', { color: 0xa7abb1, metalness: 0.85, roughness: 0.58 });
  def('rimSilver', { color: 0xc3c8cf, metalness: 0.9, roughness: 0.22 }, true);
  def('rimDark', { color: 0x2c2f34, metalness: 0.7, roughness: 0.3 }, true);
  def('rubber', { color: 0x17181b, metalness: 0, roughness: 0.92 });
  def('tire', { color: 0x1c1d20, metalness: 0, roughness: 0.82 });
  def('plasticBlack', { color: 0x1d1f22, metalness: 0, roughness: 0.55 });
  def('plasticTex', { color: 0x26282c, metalness: 0, roughness: 0.85 });
  def('plasticGrey', { color: 0x5d636b, metalness: 0, roughness: 0.6 });
  def('plasticWhite', { color: 0xe7e8ea, metalness: 0, roughness: 0.45 });
  def('blackGloss', { color: 0x0b0c0e, metalness: 0.3, roughness: 0.12 }, true);
  def('caliperRed', { color: 0xc4191c, metalness: 0.1, roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.15 }, true);
  def('caliperBlack', { color: 0x1c1d20, metalness: 0.2, roughness: 0.4, clearcoat: 0.5 }, true);
  def('padFriction', { color: 0x3b322c, metalness: 0.1, roughness: 1 });
  def('rust', { color: 0x7a3a17, metalness: 0.2, roughness: 1 });
  def('jackRed', { color: 0xb3191b, metalness: 0.3, roughness: 0.38 });
  def('toolYellow', { color: 0xf2b705, metalness: 0.1, roughness: 0.45 });
  def('toolBlue', { color: 0x1e5bb8, metalness: 0.1, roughness: 0.45 });
  def('toolRed', { color: 0xc8262b, metalness: 0.1, roughness: 0.45 });
  def('nitrile', { color: 0x2a63b8, metalness: 0, roughness: 0.55 });
  def('gripRubber', { color: 0x202124, metalness: 0, roughness: 0.95 });
  def('copper', { color: 0xc07850, metalness: 1, roughness: 0.32 });
  def('brass', { color: 0xc9a227, metalness: 1, roughness: 0.3 });
  def('paper', { color: 0xe4d6a8, metalness: 0, roughness: 1 });
  def('paperDirty', { color: 0x5a4527, metalness: 0, roughness: 1 });
  def('glass', { color: 0x10181f, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.72, clearcoat: 1 }, true);
  def('glassClear', { color: 0xffffff, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.22 }, true);
  def('lens', { color: 0xf4f7fb, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.35, clearcoat: 1 }, true);
  def('reflector', { color: 0xe6e9ee, metalness: 1, roughness: 0.12 });
  def('oil', { color: 0xc98a12, metalness: 0, roughness: 0.06, transparent: true, opacity: 0.9 }, true);
  def('oilOld', { color: 0x2b1d0c, metalness: 0, roughness: 0.08, transparent: true, opacity: 0.95, envMapIntensity: 0.45 }, true);
  def('brakeFluid', { color: 0xd8b25a, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.65 }, true);
  def('coolantPink', { color: 0xe0487a, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.75 }, true);
  def('coolantViolet', { color: 0x9b4fd1, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.75 }, true);
  def('coolantBlue', { color: 0x3fa6e0, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.75 }, true);
  def('water', { color: 0x9fd3f2, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.45 }, true);
  def('lightWhite', { color: 0xffffff, emissive: 0xfff4dd, emissiveIntensity: 1.6, roughness: 0.3 });
  def('lightRed', { color: 0x8e0b0b, emissive: 0xff1a1a, emissiveIntensity: 1.1, roughness: 0.3 });
  def('lightAmber', { color: 0x9a5a00, emissive: 0xff9a00, emissiveIntensity: 1.2, roughness: 0.3 });
  def('lightOff', { color: 0x3a1010, metalness: 0.1, roughness: 0.2 });
  def('xenon', { color: 0xdfe9ff, emissive: 0xcfe0ff, emissiveIntensity: 3, roughness: 0.2 });
  def('hiAccent', { color: 0xf5a524, emissive: 0xf5a524, emissiveIntensity: 0.6, roughness: 0.4 });
  def('hiOk', { color: 0x30a46c, emissive: 0x30a46c, emissiveIntensity: 0.6, roughness: 0.4 });
  def('hiDanger', { color: 0xe5484d, emissive: 0xe5484d, emissiveIntensity: 0.7, roughness: 0.4 });
  def('hiInfo', { color: 0x3e8ed0, emissive: 0x3e8ed0, emissiveIntensity: 0.6, roughness: 0.4 });
  def('screen', { color: 0x0d1a24, emissive: 0x1d4f73, emissiveIntensity: 0.6, roughness: 0.2 });
  def('fabric', { color: 0x2b2d31, metalness: 0, roughness: 1 });
  def('leather', { color: 0x1f1f21, metalness: 0, roughness: 0.62 });
  def('concrete', { color: 0x8d8f92, metalness: 0, roughness: 0.95 });
  def('wood', { color: 0x9a6b3c, metalness: 0, roughness: 0.85 });
  def('filler', { color: 0xd8cdb0, metalness: 0, roughness: 0.9 });
  def('primerGrey', { color: 0x8c9096, metalness: 0, roughness: 0.75 });
  def('epoxy', { color: 0x6a7a68, metalness: 0, roughness: 0.6 });
  def('tape', { color: 0xe9d8a6, metalness: 0, roughness: 0.9 });

  // ---- surface detail on the shared materials (lifts every scene that uses them)
  M.detail(M.castIron, { pattern: 'grain', scale: 420, bump: 1.3, rough: 0.16, color: 0.09 });
  M.detail(M.aluCast, { pattern: 'grain', scale: 520, bump: 1.0, rough: 0.14, color: 0.06 });
  M.detail(M.steelDark, { pattern: 'grain', scale: 900, bump: 0.35, rough: 0.14, color: 0.04 });
  M.detail(M.steel, { pattern: 'grain', scale: 1400, bump: 0.15, rough: 0.12, color: 0.03 });
  M.detail(M.zinc, { pattern: 'grain', scale: 1100, bump: 0.2, rough: 0.14, color: 0.05 });
  M.detail(M.blackOxide, { pattern: 'grain', scale: 1000, bump: 0.3, rough: 0.12, color: 0.05 });
  M.detail(M.discFace, { pattern: 'lathe', scale: 2600, bump: 0.5, rough: 0.22, color: 0.04 });
  M.detail(M.rubber, { pattern: 'grain', scale: 700, bump: 0.6, rough: 0.06, color: 0.08 });
  M.detail(M.tire, { pattern: 'grain', scale: 700, bump: 0.6, rough: 0.06, color: 0.08 });
  /** Tyre rubber with tread blocks and sidewall ribs for a tyre of radius R and width W (axis Z). */
  var tyreMats = {};
  M.tyre = function (R, W) {
    var k = R.toFixed(3) + '|' + W.toFixed(3);
    if (!tyreMats[k]) {
      var m = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, metalness: 0, roughness: 0.86 });
      m.userData.shared = true;
      tyreMats[k] = M.detail(m, { pattern: 'tyre', R: R, W: W, lugs: Math.round(R * 230), bump: 1, height: 0.00012 });
    }
    return tyreMats[k];
  };
  M.detail(M.nitrile, { pattern: 'grain', scale: 900, bump: 0.5, rough: 0.1, color: 0.05 });
  M.detail(M.gripRubber, { pattern: 'grain', scale: 500, bump: 1.0, rough: 0.05, color: 0.08 });
  M.detail(M.plasticTex, { pattern: 'grain', scale: 1100, bump: 0.9, rough: 0.06, color: 0.05 });
  M.detail(M.plasticBlack, { pattern: 'grain', scale: 1500, bump: 0.3, rough: 0.1, color: 0.04 });
  M.detail(M.plasticGrey, { pattern: 'grain', scale: 1500, bump: 0.3, rough: 0.1, color: 0.04 });
  M.detail(M.padFriction, { pattern: 'grain', scale: 900, bump: 1.2, rough: 0.0, color: 0.22 });
  M.detail(M.rust, { pattern: 'rust', scale: 260, bump: 1.6, rough: 0.0, color: 0.15 });
  M.detail(M.concrete, { pattern: 'grain', scale: 160, bump: 1.4, rough: 0.05, color: 0.1 });
  M.detail(M.wood, { pattern: 'grain', scale: 60, bump: 0.8, rough: 0.1, color: 0.14 });
  M.detail(M.fabric, { pattern: 'weave', scale: 900, bump: 1.0, rough: 0.05, color: 0.1 });
  M.detail(M.leather, { pattern: 'grain', scale: 380, bump: 1.4, rough: 0.12, color: 0.06 });
  M.detail(M.filler, { pattern: 'grain', scale: 500, bump: 0.8, rough: 0.05, color: 0.05 });
  M.detail(M.primerGrey, { pattern: 'grain', scale: 1500, bump: 0.3, rough: 0.05, color: 0.03 });
  M.detail(M.paper, { pattern: 'grain', scale: 600, bump: 0.6, rough: 0.0, color: 0.06 });
  M.detail(M.paperDirty, { pattern: 'grain', scale: 300, bump: 0.8, rough: 0.0, color: 0.2 });
  M.detail(M.jackRed, { pattern: 'grain', scale: 1300, bump: 0.25, rough: 0.12, color: 0.04 });
  M.detail(M.toolYellow, { pattern: 'grain', scale: 1300, bump: 0.2, rough: 0.1, color: 0.04 });
  M.detail(M.toolRed, { pattern: 'grain', scale: 1300, bump: 0.2, rough: 0.1, color: 0.04 });
  M.detail(M.toolBlue, { pattern: 'grain', scale: 1300, bump: 0.2, rough: 0.1, color: 0.04 });

  var paintCache = {};
  /** Metallic car paint with clear coat. */
  M.carPaint = function (hex, opts) {
    var key = hex + JSON.stringify(opts || {});
    if (paintCache[key]) return paintCache[key];
    var m = new THREE.MeshPhysicalMaterial(Object.assign({
      color: hex, metalness: 0.45, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.03
    }, opts || {}));
    m.userData.shared = true;
    M.detail(m, { pattern: 'flake', scale: 3500, bump: 0.7, rough: 0, color: 0.06 });
    paintCache[key] = m;
    return m;
  };
  /** Non-shared copy of a material (safe to animate opacity / emissive). */
  M.clone = function (name, overrides) {
    var src = typeof name === 'string' ? M[name] : name;
    var m = src.clone();
    if (overrides) Object.keys(overrides).forEach(function (k) {
      if (k === 'color' || k === 'emissive') m[k] = new THREE.Color(overrides[k]); else m[k] = overrides[k];
    });
    return m;
  };

  /* ================================================================ GEOMETRY */
  /** Lathe around Y. pts = [[radius, y], ...] */
  G.lathe = function (pts, seg) {
    return new THREE.LatheGeometry(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), seg || 48);
  };
  /** Lathe whose axis is Z (good for wheels, discs, pulleys facing the viewer). */
  G.latheZ = function (pts, seg) { var g = G.lathe(pts, seg); g.rotateX(PI / 2); return g; };
  /** Surface of revolution around Y with CRISP edges: every profile segment gets its own flat-shaded band
   *  (pass smooth = true to average normals along the profile for curved shapes). pts = [[radius, y], ...]
   *  ordered centre-bottom → outwards → up → centre-top. */
  G.revolve = function (pts, seg, smooth) {
    seg = seg || 32;
    var pos = [], nrm = [], uv = [], idx = [], n = pts.length, segN = [], i, j;
    for (i = 0; i < n - 1; i++) {
      var dr = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.sqrt(dr * dr + dy * dy) || 1;
      segN.push([dy / l, -dr / l]);
    }
    var total = 0, acc = [0];
    for (i = 0; i < n - 1; i++) { total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); acc.push(total); }
    function ring(pt, nr, v) {
      var start = pos.length / 3;
      for (var k = 0; k <= seg; k++) {
        var a = k / seg * PI * 2, c = Math.cos(a), sn = Math.sin(a);
        pos.push(pt[0] * c, pt[1], pt[0] * sn); nrm.push(nr[0] * c, nr[1], nr[0] * sn); uv.push(k / seg, v);
      }
      return start;
    }
    for (i = 0; i < n - 1; i++) {
      if (pts[i][0] === 0 && pts[i + 1][0] === 0) continue;
      var n0 = segN[i], n1 = segN[i];
      if (smooth) {
        if (i > 0) { n0 = [segN[i][0] + segN[i - 1][0], segN[i][1] + segN[i - 1][1]]; }
        if (i < n - 2) { n1 = [segN[i][0] + segN[i + 1][0], segN[i][1] + segN[i + 1][1]]; }
        var l0 = Math.hypot(n0[0], n0[1]) || 1, l1 = Math.hypot(n1[0], n1[1]) || 1;
        n0 = [n0[0] / l0, n0[1] / l0]; n1 = [n1[0] / l1, n1[1] / l1];
      }
      var a0 = ring(pts[i], n0, acc[i] / (total || 1)), b0 = ring(pts[i + 1], n1, acc[i + 1] / (total || 1));
      for (j = 0; j < seg; j++) {
        if (pts[i][0] !== 0) idx.push(a0 + j, a0 + j + 1, b0 + j);
        if (pts[i + 1][0] !== 0) idx.push(a0 + j + 1, b0 + j + 1, b0 + j);
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  };
  function chamfer(dim) { return Math.max(0.00015, Math.min(0.0016, dim * 0.1)); }
  /** Cylinder along Y (bottom radius r, top radius r2) with machined chamfers on both rims. */
  G.cyl = function (r, h, seg, r2) {
    if (r2 == null) r2 = r;
    var c = chamfer(Math.min(r || r2, r2 || r, h)), hh = h / 2, p = [[0, -hh]];
    if (r > c * 2) { p.push([r - c, -hh], [r, -hh + c]); } else if (r > 0) p.push([r, -hh]);
    if (r2 > c * 2) { p.push([r2, hh - c], [r2 - c, hh]); } else if (r2 > 0) p.push([r2, hh]);
    p.push([0, hh]);
    return G.revolve(p, seg || 32);
  };
  G.cylZ = function (r, h, seg) { var g = G.cyl(r, h, seg); g.rotateX(PI / 2); return g; };
  G.cylX = function (r, h, seg) { var g = G.cyl(r, h, seg); g.rotateZ(PI / 2); return g; };
  /** Hex prism (bolt head / nut) across-corners radius r, with the typical 30° chamfer on both faces. */
  G.hex = function (r, h) {
    var c = Math.min(r * 0.14, h * 0.3), hh = h / 2;
    var g = G.revolve([[0, -hh], [r - c, -hh], [r, -hh + c * 0.6], [r, hh - c * 0.6], [r - c, hh], [0, hh]], 6);
    g.rotateY(PI / 6); return g;
  };
  /** Box with small chamfered edges (real parts never have razor-sharp edges). Keeps BoxGeometry's
   *  face groups (+x,-x,+y,-y,+z,-z) and 0..1 UVs per face so material arrays and labels still work. */
  G.box = function (w, h, d, c) {
    if (c == null) c = chamfer(Math.min(w, h, d));
    c = Math.min(c, w * 0.45, h * 0.45, d * 0.45);
    if (!(c > 0.00005)) return new THREE.BoxGeometry(w, h, d);
    var hx = w / 2, hy = h / 2, hz = d / 2, pos = [], nrm = [], uv = [], idx = [], g = new THREE.BufferGeometry();
    function quad(a, b, cc, dd, nx, ny, nz, withUv) {
      var s0 = pos.length / 3;
      [a, b, cc, dd].forEach(function (p, k) { pos.push(p[0], p[1], p[2]); nrm.push(nx, ny, nz); uv.push(withUv ? [0, 1, 1, 0][k] : 0.5, withUv ? [0, 0, 1, 1][k] : 0.5); });
      idx.push(s0, s0 + 1, s0 + 2, s0, s0 + 2, s0 + 3);
    }
    var faces = [ // [normal axis, sign, u axis, v axis]
      [0, 1, 2, 1, -1], [0, -1, 2, 1, 1], [1, 1, 0, 2, -1], [1, -1, 0, 2, 1], [2, 1, 0, 1, 1], [2, -1, 0, 1, -1]
    ], H = [hx, hy, hz];
    faces.forEach(function (f, fi) {
      var start = idx.length, n = [0, 0, 0]; n[f[0]] = f[1];
      function P(su, sv) { var p = [0, 0, 0]; p[f[0]] = f[1] * H[f[0]]; p[f[2]] = su * (H[f[2]] - c) * f[4] * f[1]; p[f[3]] = sv * (H[f[3]] - c); return p; }
      var a = P(-1, -1), b = P(1, -1), cc = P(1, 1), dd = P(-1, 1);
      // make sure the winding faces outwards
      var e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]];
      var cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0) quad(b, a, dd, cc, n[0], n[1], n[2], true); else quad(a, b, cc, dd, n[0], n[1], n[2], true);
      g.addGroup(start, idx.length - start, fi);
    });
    // 12 edge chamfers + 8 corner triangles (assigned to the last group so material arrays keep working)
    var start2 = idx.length;
    function tri(a, b, cc) {
      var e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]];
      var n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
      var mid = [(a[0] + b[0] + cc[0]) / 3, (a[1] + b[1] + cc[1]) / 3, (a[2] + b[2] + cc[2]) / 3];
      var flip = (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2]) < 0, s0 = pos.length / 3;
      n = n.map(function (v) { return (flip ? -v : v) / l; });
      (flip ? [a, cc, b] : [a, b, cc]).forEach(function (p) { pos.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); uv.push(0.5, 0.5); });
      idx.push(s0, s0 + 1, s0 + 2);
    }
    function pt(ax, s, other) { // point on face 'ax' (sign s) at the corner given by signs of the other two axes
      var p = [0, 0, 0]; p[ax] = s * H[ax];
      for (var k = 0; k < 3; k++) if (k !== ax) p[k] = other[k] * (H[k] - c);
      return p;
    }
    [[0, 1, 2], [0, 2, 1], [1, 2, 0]].forEach(function (e) { // edges between face axes e[0], e[1]; running along e[2]
      [-1, 1].forEach(function (sa) { [-1, 1].forEach(function (sb) {
        var o1 = [0, 0, 0], o2 = [0, 0, 0];
        o1[e[1]] = sb; o1[e[2]] = -1; o2[e[1]] = sb; o2[e[2]] = 1;
        var a1 = pt(e[0], sa, o1), a2 = pt(e[0], sa, o2);
        var q1 = [0, 0, 0], q2 = [0, 0, 0]; q1[e[0]] = sa; q1[e[2]] = -1; q2[e[0]] = sa; q2[e[2]] = 1;
        var b1 = pt(e[1], sb, q1), b2 = pt(e[1], sb, q2);
        tri(a1, a2, b2); tri(a1, b2, b1);
      }); });
    });
    [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sy) { [-1, 1].forEach(function (sz) {
      tri(pt(0, sx, [0, sy, sz]), pt(1, sy, [sx, 0, sz]), pt(2, sz, [sx, sy, 0]));
    }); }); });
    g.addGroup(start2, idx.length - start2, 5);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  };
  G.sphere = function (r, seg) { return new THREE.SphereGeometry(r, seg || 24, Math.max(8, (seg || 24) / 2)); };
  G.torus = function (R, r, arc, seg) { return new THREE.TorusGeometry(R, r, 12, seg || 48, arc == null ? PI * 2 : arc); };

  /** Shape from [[x,y],...] */
  G.shape = function (pts, holes) {
    var s = new THREE.Shape(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }));
    (holes || []).forEach(function (h) {
      if (h.isPath) s.holes.push(h);
      else s.holes.push(new THREE.Path(h.map(function (p) { return new THREE.Vector2(p[0], p[1]); })));
    });
    return s;
  };
  /** Extrude a 2D outline (XY) along Z by depth, centred on z = 0. bevel in metres (0 = sharp). */
  G.extrude = function (shapeOrPts, depth, bevel, curveSeg) {
    var shape = Array.isArray(shapeOrPts) ? G.shape(shapeOrPts) : shapeOrPts;
    bevel = bevel || 0;
    var g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.0001, depth - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.9,
      bevelSegments: bevel > 0 ? 3 : 0, curveSegments: curveSeg || 24
    });
    g.translate(0, 0, -(depth - 2 * bevel) / 2);
    g.computeVertexNormals();
    return g;
  };
  /** Rounded rectangle path (centered). */
  G.rrect = function (w, h, r) {
    var s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    r = Math.min(r, w / 2, h / 2);
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  };
  /** Rounded box w×h×d with edge radius r. */
  G.rbox = function (w, h, d, r) {
    r = r == null ? Math.min(w, h, d) * 0.12 : r;
    r = Math.min(r, d * 0.45, w * 0.45, h * 0.45); // bevel adds to the size – keep the box at w×h×d
    return G.extrude(G.rrect(w - 2 * r * 0.9, h - 2 * r * 0.9, r * 0.5), d, r);
  };
  /** Annular sector (in XY plane) from radius r1 to r2, angles a0..a1, extruded depth along Z. */
  G.sector = function (r1, r2, a0, a1, depth, bevel) {
    var s = new THREE.Shape();
    s.absarc(0, 0, r2, a0, a1, false);
    s.absarc(0, 0, r1, a1, a0, true);
    return G.extrude(s, depth, bevel || 0, 32);
  };
  /** Gear / sprocket with n teeth, axis Z. */
  G.gear = function (n, rOut, rRoot, depth, holeR) {
    var s = new THREE.Shape();
    for (var i = 0; i < n; i++) {
      var a = i / n * PI * 2, w = PI * 2 / n;
      var pts = [[rRoot, a], [rRoot, a + w * 0.2], [rOut, a + w * 0.35], [rOut, a + w * 0.65], [rRoot, a + w * 0.8]];
      pts.forEach(function (p, j) {
        var x = Math.cos(p[1]) * p[0], y = Math.sin(p[1]) * p[0];
        if (i === 0 && j === 0) s.moveTo(x, y); else s.lineTo(x, y);
      });
    }
    s.closePath();
    if (holeR) { var h = new THREE.Path(); h.absarc(0, 0, holeR, 0, PI * 2, true); s.holes.push(h); }
    return G.extrude(s, depth, 0, 8);
  };
  /** Tube through 3D points. */
  G.tube = function (points, r, closed, seg, radial) {
    var curve = new THREE.CatmullRomCurve3(points.map(K.v3), !!closed, 'catmullrom', 0.5);
    return new THREE.TubeGeometry(curve, seg || Math.max(16, points.length * 12), r, radial || 12, !!closed);
  };

  /** Closed belt / chain path around circles (convex order, counter-clockwise). circles = [{x,y,r}] in XY.
   *  Returns dense array of THREE.Vector2 along the outer contact line. */
  G.beltPath = function (circles, stepLen) {
    stepLen = stepLen || 0.004;
    var n = circles.length, out = [];
    function tangent(a, b) {
      // outer tangent for CCW traversal (belt on the outside), returns [angleOnA, angleOnB]
      var dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      var base = Math.atan2(dy, dx);
      var phi = Math.acos(T_clamp((a.r - b.r) / d, -1, 1));
      var ang = base - phi;
      return ang;
    }
    var angs = [];
    for (var i = 0; i < n; i++) angs.push(tangent(circles[i], circles[(i + 1) % n]));
    for (var j = 0; j < n; j++) {
      var c = circles[j];
      var aIn = angs[(j - 1 + n) % n], aOut = angs[j];
      while (aOut < aIn) aOut += PI * 2;
      while (aOut - aIn > PI * 2) aOut -= PI * 2;
      var steps = Math.max(2, Math.ceil((aOut - aIn) * c.r / stepLen));
      for (var k = 0; k <= steps; k++) {
        var a = aIn + (aOut - aIn) * k / steps;
        out.push(new THREE.Vector2(c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r));
      }
      var nx = circles[(j + 1) % n];
      var p0 = out[out.length - 1];
      var p1 = new THREE.Vector2(nx.x + Math.cos(aOut) * nx.r, nx.y + Math.sin(aOut) * nx.r);
      var segs = Math.max(1, Math.ceil(p0.distanceTo(p1) / stepLen));
      for (var q = 1; q < segs; q++) out.push(p0.clone().lerp(p1, q / segs));
    }
    return out;
  };
  function T_clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  /** Ribbon (belt) geometry from a closed 2D path: thickness outward, width along Z. */
  G.ribbon = function (path, thick, width) {
    var outer = [], inner = [], n = path.length;
    for (var i = 0; i < n; i++) {
      var a = path[(i - 1 + n) % n], b = path[(i + 1) % n];
      var tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
      var nx = ty / l, ny = -tx / l; // outward normal for CCW path
      outer.push(new THREE.Vector2(path[i].x + nx * thick, path[i].y + ny * thick));
      inner.push(path[i].clone());
    }
    var s = new THREE.Shape(outer);
    s.holes.push(new THREE.Path(inner.reverse()));
    return G.extrude(s, width, 0, 1);
  };

  /** Arc length position on a path (for moving markers along a belt). */
  G.pathLengths = function (path) {
    var L = [0];
    for (var i = 1; i <= path.length; i++) L.push(L[i - 1] + path[i % path.length].distanceTo(path[i - 1]));
    return L;
  };
  G.pointAt = function (path, lengths, s) {
    var total = lengths[lengths.length - 1];
    s = ((s % total) + total) % total;
    var lo = 0, hi = lengths.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (lengths[mid] <= s) lo = mid; else hi = mid; }
    var k = (s - lengths[lo]) / ((lengths[hi] - lengths[lo]) || 1);
    return path[lo % path.length].clone().lerp(path[hi % path.length], k);
  };

  /* =================================================================== HELPERS */
  function mesh(geo, mat, name) {
    var m = new THREE.Mesh(geo, typeof mat === 'string' ? M[mat] : mat);
    if (name) m.name = name;
    return m;
  }
  K.mesh = mesh;
  function at(obj, x, y, z) { obj.position.set(x || 0, y || 0, z || 0); return obj; }
  K.at = at;
  K.group = function (name) { var g = new THREE.Group(); if (name) g.name = name; return g; };

  /* ======================================================================= FX */
  /** Make a mesh (or all meshes in a group) highlightable. Returns fn(k 0..1, colorHex?) */
  FX.glow = function (obj, color) {
    var mats = [];
    obj.traverse(function (o) {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      o.material.emissive = new THREE.Color(color || 0xf5a524);
      o.material.emissiveIntensity = 0;
      mats.push(o.material);
    });
    return function (k) { mats.forEach(function (m) { m.emissiveIntensity = k * 0.9; }); };
  };
  /** Fade a group (clones materials once). Returns fn(opacity 0..1). */
  FX.fader = function (obj) {
    var mats = [];
    obj.traverse(function (o) {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      o.material.transparent = true;
      o.material._baseOpacity = o.material.opacity;
      mats.push(o.material);
    });
    return function (k) {
      obj.visible = k > 0.01;
      mats.forEach(function (m) { m.opacity = m._baseOpacity * k; m.depthWrite = k > 0.98; });
    };
  };
  /** Soft contact shadow (blurred dark ellipse) lying on the ground. size in metres (x by z). */
  var shadowTex = null;
  FX.contactShadow = function (sx, sz, opacity) {
    if (!shadowTex) {
      var c = document.createElement('canvas'); c.width = c.height = 128;
      var x = c.getContext('2d');
      var gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      shadowTex = new THREE.CanvasTexture(c);
    }
    var m = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: opacity == null ? 0.55 : opacity, depthWrite: false });
    m.userData.keepMap = true;
    var p = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), m);
    p.rotation.x = -PI / 2; p.position.y = 0.002; p.userData.noShadow = true; p.castShadow = false; p.receiveShadow = false;
    p.renderOrder = -1;
    return p;
  };

  /** Flat panel with a canvas texture (screens, labels on parts, gauges). Unlit so it stays readable.
   *  draw(ctx2d, W, H, state) paints the canvas; call panel.userData.redraw(state) when the content changes
   *  (only when it changes – never every frame). Plane faces +Z, size wM × hM metres. */
  FX.canvasPanel = function (wM, hM, draw, opts) {
    opts = opts || {};
    var px = opts.px || 512, W = px, H = Math.round(px * hM / wM);
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x2 = c.getContext('2d');
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    var m = new THREE.MeshBasicMaterial({ map: tex, transparent: !!opts.transparent, toneMapped: false });
    var p = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), m);
    p.userData.noShadow = true;
    var last = null;
    p.userData.redraw = function (state) {
      var key = JSON.stringify(state == null ? null : state);
      if (key === last) return;
      last = key;
      x2.clearRect(0, 0, W, H);
      draw(x2, W, H, state);
      tex.needsUpdate = true;
    };
    p.userData.redraw(opts.state == null ? null : opts.state);
    return p;
  };

  /** Straight 3D arrow from a to b (glowing). */
  FX.arrow = function (a, b, color, r) {
    a = K.v3(a); b = K.v3(b); r = r || 0.012;
    var g = new THREE.Group();
    var mat = new THREE.MeshStandardMaterial({ color: color || 0xf5a524, emissive: color || 0xf5a524, emissiveIntensity: 0.55, roughness: 0.4 });
    var dir = b.clone().sub(a), len = dir.length();
    var head = Math.min(len * 0.35, r * 5);
    var shaft = mesh(G.cyl(r, len - head, 12), mat); shaft.position.y = (len - head) / 2;
    var cone = mesh(new THREE.ConeGeometry(r * 2.6, head, 16), mat); cone.position.y = len - head / 2;
    g.add(shaft); g.add(cone);
    g.position.copy(a);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    g.traverse(function (o) { o.userData.noShadow = true; o.castShadow = false; });
    return g;
  };
  /** Rotation arrow (arc with head) around local Z axis. dir 'cw' | 'ccw' as seen from +Z. */
  FX.rotArrow = function (R, dir, color, arcDeg, r) {
    var arc = (arcDeg || 240) * PI / 180; r = r || R * 0.06;
    var g = new THREE.Group();
    var mat = new THREE.MeshStandardMaterial({ color: color || 0xf5a524, emissive: color || 0xf5a524, emissiveIntensity: 0.55, roughness: 0.4 });
    var t = mesh(G.torus(R, r, arc, 48), mat);
    t.rotation.z = PI / 2 - arc / 2;
    g.add(t);
    var endA = dir === 'ccw' ? PI / 2 + arc / 2 : PI / 2 - arc / 2;
    var cone = mesh(new THREE.ConeGeometry(r * 2.6, r * 6, 16), mat);
    cone.position.set(Math.cos(endA) * R, Math.sin(endA) * R, 0);
    cone.rotation.z = endA + (dir === 'ccw' ? 0 : PI);
    g.add(cone);
    g.traverse(function (o) { o.castShadow = false; o.userData.noShadow = true; });
    return g;
  };
  /** Particle drops (e.g. oil, coolant): returns {group, update(t, active)} falling from origin along -Y. */
  FX.drops = function (mat, count, fall, size) {
    var g = new THREE.Group(), list = [];
    for (var i = 0; i < (count || 10); i++) {
      var d = mesh(G.sphere(size || 0.008, 10), mat);
      d.scale.y = 1.6; d.userData.off = i / (count || 10);
      g.add(d); list.push(d);
    }
    return {
      group: g,
      update: function (t, on, speed) {
        list.forEach(function (d) {
          var k = ((t * (speed || 1.4)) + d.userData.off) % 1;
          d.visible = !!on;
          d.position.set(Math.sin(d.userData.off * 40) * 0.004, -k * (fall || 0.4), Math.cos(d.userData.off * 30) * 0.004);
        });
      }
    };
  };
  /** Liquid stream: a tube along a quadratic curve that "flows" via scale. returns {mesh, set(k)} */
  FX.stream = function (a, c, b, mat, r) {
    var curve = new THREE.QuadraticBezierCurve3(K.v3(a), K.v3(c), K.v3(b));
    var geo = new THREE.TubeGeometry(curve, 40, r || 0.008, 10, false);
    var m = mesh(geo, mat);
    m.userData.noShadow = true;
    return { mesh: m, set: function (k) { m.visible = k > 0.01; geo.setDrawRange(0, Math.floor(geo.index.count * T_clamp(k, 0, 1) / 6) * 6); } };
  };
  /** Particle puff / spray cone (dust, mist, steam). returns {group, update(t, on)} */
  FX.puff = function (color, count, spread, rise) {
    var g = new THREE.Group(), list = [];
    var mat = new THREE.MeshStandardMaterial({ color: color || 0xdddddd, transparent: true, opacity: 0.35, roughness: 1, depthWrite: false });
    for (var i = 0; i < (count || 14); i++) {
      var p = mesh(G.sphere(0.02, 10), mat);
      p.userData.o = i / (count || 14);
      p.userData.noShadow = true;
      g.add(p); list.push(p);
    }
    return {
      group: g,
      update: function (t, on) {
        list.forEach(function (p) {
          var k = (t * 0.6 + p.userData.o) % 1;
          p.visible = !!on;
          var a = p.userData.o * 37;
          p.position.set(Math.cos(a) * (spread || 0.08) * k, k * (rise || 0.3), Math.sin(a) * (spread || 0.08) * k);
          var s = 0.4 + k * 1.6; p.scale.set(s, s, s);
        });
        mat.opacity = on ? 0.32 : 0;
      }
    };
  };

  /* ===================================================================== PARTS */

  /** Hex bolt. Head at y=0 (on top), shank down along -Y. opts {r, len, headH, mat, flange} */
  P.bolt = function (o) {
    o = o || {};
    var r = o.r || 0.007, len = o.len || 0.035, hh = o.headH || r * 0.9;
    var g = new THREE.Group();
    var head = mesh(G.hex(r * 1.6, hh), o.mat || 'zinc'); head.position.y = hh / 2;
    g.add(head);
    if (o.flange !== false) { var f = mesh(G.cyl(r * 1.85, hh * 0.25, 24), o.mat || 'zinc'); g.add(f); }
    var sh = mesh(G.cyl(r, len, 16), o.shankMat || 'steelDark'); sh.position.y = -len / 2;
    g.add(sh);
    // thread rings
    // thread: fine ridges on the lower 70 % of the shank (one merged-looking stack of thin rings)
    var pitch = Math.max(r * 0.32, 0.0012), nT = Math.min(36, Math.floor(len * 0.7 / pitch));
    for (var i = 0; i < nT; i++) {
      var ring = mesh(G.torus(r * 1.0, r * 0.075, PI * 2, 14), o.shankMat || 'steelDark');
      ring.rotation.x = PI / 2; ring.position.y = -len + pitch * 0.6 + i * pitch;
      ring.userData.noShadow = true;
      g.add(ring);
    }
    g.userData.head = head;
    return g;
  };

  /** Road wheel (tyre + alloy rim + bolts). Axis = Z, outer face towards +Z, centre at origin.
   *  opts {r: tyre radius, w: tyre width, rim: rim radius, spokes, bolts, rimMat, inner: true (dark backing)} */
  P.wheel = function (o) {
    o = o || {};
    // use the selected car's real wheel model when it is loaded (pass procedural: true to force the generated one)
    if (!o.procedural && K.modelWheel) { var mw = K.modelWheel(K.vehicle, o.r || 0.32); if (mw) return mw; }
    var r = o.r || 0.32, w = o.w || 0.225, rr = o.rim || r * 0.7, ns = o.spokes || 5, nb = o.bolts || 5;
    var g = new THREE.Group(); g.name = 'wheel';
    var mid = (rr + r) / 2;
    var tyre = mesh(G.latheZ([
      [rr, -w * 0.42], [rr + 0.012, -w * 0.5], [mid, -w * 0.53], [r - 0.028, -w * 0.5], [r - 0.006, -w * 0.44], [r, -w * 0.32],
      [r, w * 0.32], [r - 0.006, w * 0.44], [r - 0.028, w * 0.5], [mid, w * 0.53], [rr + 0.012, w * 0.5], [rr, w * 0.42]
    ], 72), 'tire');
    g.add(tyre);
    var rimMat = o.rimMat || 'rimSilver';
    // barrel
    var barrel = mesh(G.latheZ([[rr - 0.004, -w * 0.43], [rr - 0.012, -w * 0.38], [rr - 0.012, w * 0.34], [rr - 0.004, w * 0.4]], 64), 'aluCast');
    barrel.material = M.clone('aluCast', { side: THREE.DoubleSide });
    g.add(barrel);
    var lip = mesh(G.torus(rr - 0.002, 0.009, PI * 2, 64), rimMat); lip.position.z = w * 0.41; g.add(lip);
    if (o.inner !== false) {
      var back = mesh(G.cylZ(rr - 0.012, 0.01, 48), 'plasticTex'); back.position.z = -w * 0.15; g.add(back);
    }
    // spokes (split-spoke design)
    var hubR = 0.075, depthZ = w * 0.34;
    for (var i = 0; i < ns; i++) {
      var a = i / ns * PI * 2 + PI / 2;
      [-0.12, 0.12].forEach(function (off) {
        var s = G.shape([[hubR * 0.85, -0.018], [rr - 0.02, -0.012], [rr - 0.012, 0.012], [hubR * 0.85, 0.018]]);
        var sp = mesh(G.extrude(s, 0.026, 0.004, 4), rimMat);
        sp.rotation.z = a + off;
        sp.position.z = depthZ;
        g.add(sp);
      });
    }
    var hub = mesh(G.latheZ([[0, 0.02], [hubR, 0.018], [hubR + 0.006, 0], [hubR, -0.02], [0, -0.02]], 48), rimMat);
    hub.position.z = depthZ; g.add(hub);
    var cap = mesh(G.cylZ(0.03, 0.01, 32), 'blackGloss'); cap.position.z = depthZ + 0.022; g.add(cap);
    g.userData.bolts = [];
    for (var j = 0; j < nb; j++) {
      var b = j / nb * PI * 2 + PI / 2;
      var bolt = new THREE.Group();
      var head = mesh(G.hex(0.0115, 0.016), o.boltMat || 'chrome'); head.rotation.x = PI / 2;
      var seat = mesh(G.cyl(0.012, 0.006, 20), o.boltMat || 'chrome'); seat.rotation.x = PI / 2; seat.position.z = -0.009;
      bolt.add(seat); bolt.add(head);
      bolt.position.set(Math.cos(b) * 0.056, Math.sin(b) * 0.056, depthZ + 0.02);
      g.add(bolt);
      g.userData.bolts.push(bolt);
    }
    g.userData.tyre = tyre;
    return g;
  };

  /** Brake disc, axis Z, friction face centred at z=0, hat towards +Z (outboard). opts {r, t, vented, drilled, hatR, hatH} */
  P.brakeDisc = function (o) {
    o = o || {};
    var r = o.r || 0.16, t = o.t || 0.026, hr = o.hatR || 0.085, hh = o.hatH || 0.045;
    var g = new THREE.Group(); g.name = 'disc';
    var ri = hr + 0.012;
    var rotor = mesh(G.latheZ([[ri, -t / 2], [r, -t / 2], [r, t / 2], [ri, t / 2]], 96), 'discFace');
    rotor.material = M.discFace; g.add(rotor);
    if (o.vented !== false) {
      var band = mesh(G.latheZ([[r + 0.0005, -t * 0.22], [r + 0.0005, t * 0.22]], 96), 'castIron');
      g.add(band);
      for (var i = 0; i < 36; i++) {
        var v = mesh(G.box(0.03, 0.004, t * 0.46), 'castIron');
        var a = i / 36 * PI * 2;
        v.position.set(Math.cos(a) * (r - 0.012), Math.sin(a) * (r - 0.012), 0);
        v.rotation.z = a;
        g.add(v);
      }
    }
    if (o.drilled) {
      for (var j = 0; j < 24; j++) {
        var h = mesh(G.cylZ(0.004, t + 0.002, 10), 'blackOxide');
        var b = j / 24 * PI * 2, rr = ri + 0.02 + (j % 3) * ((r - ri - 0.035) / 2);
        h.position.set(Math.cos(b) * rr, Math.sin(b) * rr, 0); g.add(h);
      }
    }
    // hat
    var hat = mesh(G.latheZ([[ri, t / 2], [hr, t / 2 + 0.004], [hr, hh], [0.035, hh], [0.035, hh - 0.006], [hr - 0.006, hh - 0.006], [hr - 0.006, t / 2]], 64), 'castIron');
    g.add(hat);
    for (var k = 0; k < 5; k++) {
      var c = k / 5 * PI * 2 + PI / 2;
      var hole = mesh(G.cylZ(0.0075, 0.004, 16), 'blackOxide'); hole.position.set(Math.cos(c) * 0.056, Math.sin(c) * 0.056, hh + 0.001); g.add(hole);
    }
    var ret = mesh(G.cylZ(0.004, 0.003, 12), 'zinc'); ret.position.set(0.07 * Math.cos(PI / 5), 0.07 * Math.sin(PI / 5), hh + 0.002); g.add(ret);
    g.userData.rotor = rotor;
    return g;
  };

  /** Brake pad (backing plate + friction) as an arc segment in XY, thickness along Z. Friction faces -Z (towards disc) when outboard. */
  P.pad = function (o) {
    o = o || {};
    var r = o.discR || 0.16, span = o.span || 0.55, a0 = (o.angle || 0) - span / 2, a1 = a0 + span;
    var g = new THREE.Group(); g.name = 'pad';
    var back = mesh(G.sector(r - 0.058, r + 0.004, a0 - 0.05, a1 + 0.05, 0.005, 0.0008), 'steelDark'); back.position.z = 0.009;
    var fr = mesh(G.sector(r - 0.054, r - 0.003, a0, a1, 0.011, 0.0015), o.worn ? 'rust' : 'padFriction'); fr.position.z = 0.0005;
    g.add(back); g.add(fr);
    // wear indicator groove
    var gro = mesh(G.box(0.002, 0.04, 0.011), 'plasticBlack');
    gro.position.set(Math.cos(o.angle || 0) * (r - 0.03), Math.sin(o.angle || 0) * (r - 0.03), 0.0005);
    gro.rotation.z = (o.angle || 0);
    g.add(gro);
    return g;
  };

  /** Floating (sliding) caliper on a carrier, around a disc in the XY plane (axis Z, outboard +Z).
   *  Returns group with userData { body, carrier, padIn, padOut, piston, guides[], hose } (all children of group).
   *  opts {discR, t, angle (rad, centre of caliper on disc), mat} */
  P.caliperFloating = function (o) {
    o = o || {};
    var r = o.discR || 0.16, t = o.t || 0.026, ang = o.angle == null ? PI : o.angle, span = 0.7;
    var g = new THREE.Group(); g.name = 'caliper';
    var a0 = ang - span / 2, a1 = ang + span / 2;
    // carrier (bracket) – inboard, straddling the disc edge
    var carrier = new THREE.Group(); carrier.name = 'carrier';
    var cb = mesh(G.sector(r - 0.07, r + 0.018, a0 - 0.12, a1 + 0.12, 0.016, 0.003), 'castIron'); cb.position.z = -(t / 2 + 0.03);
    carrier.add(cb);
    [a0 - 0.08, a1 + 0.08].forEach(function (a) {
      var arm = mesh(G.box(0.03, 0.022, t + 0.07), 'castIron');
      arm.position.set(Math.cos(a) * (r + 0.008), Math.sin(a) * (r + 0.008), -0.008); arm.rotation.z = a;
      carrier.add(arm);
      var mb = P.bolt({ r: 0.0075, len: 0.03, mat: 'blackOxide' }); mb.rotation.x = -PI / 2;
      mb.position.set(Math.cos(a) * (r - 0.045), Math.sin(a) * (r - 0.045), -(t / 2 + 0.04));
      carrier.add(mb);
    });
    g.add(carrier);
    // pads
    var padIn = P.pad({ discR: r, span: span - 0.08, angle: ang }); padIn.rotation.y = PI; padIn.position.z = -(t / 2 + 0.0005);
    var padOut = P.pad({ discR: r, span: span - 0.08, angle: ang }); padOut.position.z = t / 2 + 0.0005;
    // pad mirrored for inboard (rotation.y = PI flips x); correct angle by mirroring geometry
    padIn.scale.x = -1; padIn.rotation.y = 0; padIn.scale.z = -1;
    g.add(padIn); g.add(padOut);
    // caliper body (floating) – piston housing inboard, bridge, fingers outboard
    var body = new THREE.Group(); body.name = 'body';
    var mat = o.mat || 'caliperRed';
    var housing = mesh(G.sector(r - 0.066, r + 0.03, a0 + 0.04, a1 - 0.04, 0.05, 0.008), mat); housing.position.z = -(t / 2 + 0.042);
    var bridge = mesh(G.sector(r + 0.006, r + 0.032, a0 + 0.06, a1 - 0.06, t + 0.07, 0.006), mat); bridge.position.z = -0.005;
    var fingers = mesh(G.sector(r - 0.05, r + 0.03, a0 + 0.08, a1 - 0.08, 0.016, 0.004), mat); fingers.position.z = t / 2 + 0.02;
    body.add(housing); body.add(bridge); body.add(fingers);
    var pc = new THREE.Vector2(Math.cos(ang) * (r - 0.026), Math.sin(ang) * (r - 0.026));
    var bulge = mesh(G.cylZ(0.032, 0.028, 40), mat); bulge.position.set(pc.x, pc.y, -(t / 2 + 0.07)); body.add(bulge);
    var piston = mesh(G.cylZ(0.026, 0.03, 40), 'chrome'); piston.position.set(pc.x, pc.y, -(t / 2 + 0.024)); piston.name = 'piston';
    g.add(piston);
    // guide bolts with dust boots
    var guides = [];
    [a0 + 0.02, a1 - 0.02].forEach(function (a) {
      var gb = new THREE.Group();
      var boot = mesh(G.latheZ([[0.009, 0], [0.012, 0.006], [0.009, 0.012], [0.012, 0.018], [0.009, 0.024]], 20), 'rubber');
      gb.add(boot);
      var bh = mesh(G.hex(0.011, 0.012), 'zinc'); bh.rotation.x = PI / 2; bh.position.z = -0.008; gb.add(bh);
      var cap = mesh(G.cylZ(0.0045, 0.006, 12), 'plasticBlack'); cap.position.z = -0.016; gb.add(cap);
      gb.position.set(Math.cos(a) * (r - 0.06), Math.sin(a) * (r - 0.06), -(t / 2 + 0.07));
      body.add(gb); guides.push(gb);
    });
    // brake hose + banjo
    var hp = new THREE.Vector3(Math.cos(ang) * (r + 0.03), Math.sin(ang) * (r + 0.03), -(t / 2 + 0.06));
    var banjo = mesh(G.hex(0.009, 0.014), 'zinc'); banjo.position.copy(hp); body.add(banjo);
    var hose = mesh(G.tube([hp, hp.clone().add(new THREE.Vector3(Math.cos(ang) * 0.06, Math.sin(ang) * 0.05 + 0.04, -0.05)), hp.clone().add(new THREE.Vector3(Math.cos(ang) * 0.08, 0.16, -0.12))], 0.0055), 'rubber');
    body.add(hose);
    // bleed nipple
    var nip = mesh(G.cyl(0.004, 0.018, 12), 'zinc'); nip.position.set(Math.cos(ang + 0.2) * (r + 0.03), Math.sin(ang + 0.2) * (r + 0.03) + 0.008, -(t / 2 + 0.05)); body.add(nip);
    var nipCap = mesh(G.cyl(0.005, 0.008, 12), 'rubber'); nipCap.position.copy(nip.position); nipCap.position.y += 0.012; body.add(nipCap);
    g.add(body);
    g.userData = { body: body, carrier: carrier, padIn: padIn, padOut: padOut, piston: piston, guides: guides, hose: hose, angle: ang, nipple: nip };
    return g;
  };

  /** Fixed multi-piston caliper (monoblock) around disc, axis Z. opts {discR, t, angle, pistons:4, mat} */
  P.caliperFixed = function (o) {
    o = o || {};
    var r = o.discR || 0.178, t = o.t || 0.032, ang = o.angle == null ? PI : o.angle, span = 0.78;
    var a0 = ang - span / 2, a1 = ang + span / 2, mat = o.mat || 'caliperRed';
    var g = new THREE.Group(); g.name = 'caliperFixed';
    var body = new THREE.Group();
    [-1, 1].forEach(function (side) {
      var half = mesh(G.sector(r - 0.07, r + 0.03, a0, a1, 0.042, 0.009), mat); half.position.z = side * (t / 2 + 0.024);
      body.add(half);
    });
    [a0 + 0.02, a1 - 0.02].forEach(function (a) {
      var br = mesh(G.sector(r + 0.004, r + 0.03, a - 0.07, a + 0.07, t + 0.06, 0.006), mat); body.add(br);
    });
    // window bridge piece in the middle
    var mid = mesh(G.sector(r + 0.018, r + 0.03, ang - 0.08, ang + 0.08, t + 0.06, 0.004), mat); body.add(mid);
    g.add(body);
    var pistons = [];
    var np = (o.pistons || 4) / 2;
    [-1, 1].forEach(function (side) {
      for (var i = 0; i < np; i++) {
        var a = ang + (i - (np - 1) / 2) * (span / (np + 0.4));
        var p = mesh(G.cylZ(0.019, 0.02, 32), 'chrome');
        p.position.set(Math.cos(a) * (r - 0.03), Math.sin(a) * (r - 0.03), side * (t / 2 + 0.012));
        p.userData.side = side; pistons.push(p); g.add(p);
      }
    });
    var padIn = P.pad({ discR: r, span: span - 0.12, angle: ang }); padIn.scale.z = -1; padIn.position.z = -(t / 2 + 0.0005);
    var padOut = P.pad({ discR: r, span: span - 0.12, angle: ang }); padOut.position.z = t / 2 + 0.0005;
    g.add(padIn); g.add(padOut);
    // retaining pins across the window + anti-rattle spring
    var pins = [];
    [-0.09, 0.09].forEach(function (da) {
      var a = ang + da;
      var pin = mesh(G.cylZ(0.0035, t + 0.1, 12), 'steel');
      pin.position.set(Math.cos(a) * (r + 0.012), Math.sin(a) * (r + 0.012), 0);
      g.add(pin); pins.push(pin);
    });
    var spring = mesh(G.box(0.05, 0.003, t + 0.04), 'steel');
    spring.position.set(Math.cos(ang) * (r + 0.016), Math.sin(ang) * (r + 0.016), 0); spring.rotation.z = ang + PI / 2;
    g.add(spring);
    var mounts = [];
    [a0 + 0.05, a1 - 0.05].forEach(function (a) {
      var mb = P.bolt({ r: 0.008, len: 0.035, mat: 'blackOxide' }); mb.rotation.x = -PI / 2;
      mb.position.set(Math.cos(a) * (r - 0.05), Math.sin(a) * (r - 0.05), -(t / 2 + 0.05));
      g.add(mb); mounts.push(mb);
    });
    g.userData = { body: body, pistons: pistons, padIn: padIn, padOut: padOut, pins: pins, spring: spring, mounts: mounts, angle: ang };
    return g;
  };

  /** Front suspension corner: wheel hub flange, bearing housing, cast knuckle (upright) with strut clamp, caliper ears,
   *  steering arm and ball-joint boss, MacPherson strut with spring, dust boot and top mount, lower arm stub, tie rod,
   *  brake dust shield, CV boot + driveshaft, ABS sensor. Axis Z, hub flange face at z = 0 facing +Z (outboard). */
  P.hub = function (o) {
    o = o || {};
    var g = new THREE.Group(); g.name = 'hub';
    function add(m, x, y, z) { m.position.set(x || 0, y || 0, z || 0); g.add(m); return m; }
    var flange = mesh(G.latheZ([[0.032, 0.012], [0.07, 0.012], [0.072, 0.0], [0.05, -0.008], [0.04, -0.03], [0.032, -0.03]], 64), o.rusty ? 'rust' : 'steelDark');
    g.add(flange);
    var pilot = mesh(G.latheZ([[0.03, 0.03], [0.033, 0.012], [0.02, 0.012], [0.02, 0.03]], 48), 'steel'); g.add(pilot);
    add(mesh(G.cylZ(0.0195, 0.004, 24), 'blackOxide'), 0, 0, 0.0285);
    for (var i = 0; i < 5; i++) {
      var a = i / 5 * PI * 2 + PI / 2;
      add(mesh(G.cylZ(0.0075, 0.004, 16), 'blackOxide'), Math.cos(a) * 0.056, Math.sin(a) * 0.056, 0.0125);
    }
    // dust shield behind the disc
    var sh = new THREE.Shape(); sh.absarc(0, 0, 0.15, PI * 0.72, PI * 1.28, true); sh.absarc(0, 0, 0.058, PI * 1.28, PI * 0.72, false);
    add(mesh(G.extrude(sh, 0.0025, 0.0008, 40), 'steelDark'), 0, 0, -0.03);
    // bearing housing + knuckle (one casting)
    add(mesh(G.revolve([[0.03, 0], [0.058, 0], [0.062, 0.004], [0.062, 0.046], [0.056, 0.052], [0.03, 0.052]], 40), 'castIron'), 0, 0, -0.084).rotation.x = PI / 2;
    var kn = G.extrude([[0.128, -0.05], [0.128, -0.014], [0.062, 0.022], [0.036, 0.075], [0.036, 0.2], [-0.036, 0.2], [-0.036, 0.075], [-0.076, 0.078], [-0.124, 0.072], [-0.124, 0.04], [-0.072, 0.03],
      [-0.064, 0], [-0.072, -0.03], [-0.124, -0.04], [-0.124, -0.072], [-0.076, -0.078], [-0.032, -0.092], [-0.03, -0.165], [0.03, -0.165], [0.032, -0.092], [0.064, -0.064]], 0.04, 0.009, 6);
    add(mesh(kn, 'castIron'), 0, 0, -0.062);
    add(mesh(G.rbox(0.012, 0.1, 0.05, 0.004), 'castIron'), 0.0, 0.135, -0.045);                    // strut clamp slot rib
    [0.115, 0.165].forEach(function (y) { var b = P.bolt({ r: 0.006, len: 0.08, mat: 'zinc' }); b.rotation.z = -PI / 2; add(b, 0.04, y, -0.062); add(mesh(G.hex(0.01, 0.008), 'zinc'), -0.04, y, -0.062).rotation.z = PI / 2; });
    // strut (damper + spring + boot + top mount), leaning slightly inboard
    var strut = new THREE.Group(); strut.position.set(0, 0.1, -0.08); strut.rotation.z = 0.06; g.add(strut);
    strut.add(mesh(G.revolve([[0, 0], [0.024, 0], [0.026, 0.003], [0.026, 0.2], [0.03, 0.205], [0.074, 0.212], [0.078, 0.222], [0.07, 0.226], [0.03, 0.22], [0.026, 0.26], [0.02, 0.265], [0, 0.265]], 32), 'blackOxide'));
    var rod = mesh(G.cyl(0.011, 0.2, 16), 'chrome'); rod.position.y = 0.36; strut.add(rod);
    var bootS = mesh(G.lathe([[0.024, 0.27], [0.032, 0.282], [0.024, 0.294], [0.032, 0.306], [0.024, 0.318], [0.032, 0.33], [0.024, 0.342], [0.032, 0.354], [0.024, 0.366], [0.03, 0.378], [0.02, 0.39]], 24), 'rubber'); strut.add(bootS);
    var coil = [], turns = 5.2, y0 = 0.226, y1 = 0.44;
    for (var k = 0; k <= 130; k++) { var u = k / 130, ang = u * PI * 2 * turns; coil.push([Math.cos(ang) * 0.063, y0 + u * (y1 - y0), Math.sin(ang) * 0.063]); }
    var spring = mesh(G.tube(coil, 0.0068, false, 300, 8), o.springMat || 'blackGloss'); strut.add(spring);
    strut.add(mesh(G.revolve([[0.012, 0.445], [0.074, 0.445], [0.078, 0.452], [0.06, 0.462], [0.05, 0.478], [0.03, 0.482], [0.012, 0.482]], 32), 'steelDark'));
    strut.add(mesh(G.revolve([[0.012, 0.482], [0.046, 0.482], [0.05, 0.488], [0.05, 0.498], [0.012, 0.498]], 32), 'rubber'));
    var topNut = mesh(G.hex(0.012, 0.01), 'zinc'); topNut.position.y = 0.503; strut.add(topNut);
    // lower arm stub with ball joint, tie rod with boot
    add(mesh(G.lathe([[0.014, 0], [0.024, 0.006], [0.02, 0.02], [0.012, 0.028]], 20), 'rubber'), 0, -0.196, -0.062);
    var armL = mesh(G.extrude([[-0.035, -0.02], [0.035, -0.02], [0.06, -0.3], [-0.06, -0.3]], 0.022, 0.006, 4), 'blackOxide'); armL.rotation.x = PI / 2; add(armL, 0, -0.205, -0.04);
    add(mesh(G.hex(0.011, 0.01), 'zinc'), 0, -0.162, -0.062);
    add(mesh(G.cylZ(0.0085, 0.3, 14), 'steelDark'), 0.112, -0.032, -0.235);
    add(mesh(G.lathe([[0.012, 0], [0.02, 0.008], [0.016, 0.022], [0.01, 0.03]], 18), 'rubber'), 0.112, -0.062, -0.068);
    add(mesh(G.rbox(0.03, 0.022, 0.05, 0.007), 'steelDark'), 0.112, -0.034, -0.078);
    add(mesh(G.hex(0.009, 0.008), 'zinc'), 0.112, -0.012, -0.066);
    // CV boot + driveshaft, ABS sensor with cable
    var boot = mesh(G.lathe([[0.03, 0], [0.044, 0.012], [0.032, 0.026], [0.043, 0.04], [0.031, 0.054], [0.04, 0.068], [0.028, 0.082], [0.022, 0.1]], 32), 'rubber');
    boot.rotation.x = -PI / 2; boot.position.z = -0.1; g.add(boot);
    add(mesh(G.cylZ(0.014, 0.25, 16), 'steelDark'), 0, 0, -0.3);
    add(mesh(G.rbox(0.016, 0.022, 0.014, 0.004), 'plasticBlack'), -0.05, 0.062, -0.058);
    add(mesh(G.tube([[-0.05, 0.07, -0.062], [-0.06, 0.16, -0.09], [-0.03, 0.3, -0.13]], 0.003), 'rubber'));
    g.userData.strut = strut; g.userData.spring = spring;
    return g;
  };

  /** Trolley jack. Handle towards -X, saddle towards +X. Ground at y=0.
   *  userData.setLift(k 0..1); userData.saddleLocal(k) -> Vector3 (top of saddle). */
  P.trolleyJack = function () {
    var g = new THREE.Group(); g.name = 'jack';
    var len = 0.7, wid = 0.26;
    [-1, 1].forEach(function (s) {
      var plate = mesh(G.extrude([[-0.35, 0.03], [0.32, 0.03], [0.34, 0.1], [-0.2, 0.15], [-0.35, 0.14]], 0.008, 0.002), 'jackRed');
      plate.position.z = s * wid / 2; g.add(plate);
    });
    var cross = mesh(G.box(0.08, 0.04, wid), 'jackRed'); cross.position.set(-0.3, 0.08, 0); g.add(cross);
    var cross2 = mesh(G.box(0.04, 0.03, wid), 'jackRed'); cross2.position.set(0.3, 0.05, 0); g.add(cross2);
    // wheels
    [[0.28, 0.03, 0.04], [-0.3, 0.035, 0.05]].forEach(function (w) {
      [-1, 1].forEach(function (s) {
        var wh = mesh(G.cylZ(w[1], 0.03, 24), 'steel'); wh.position.set(w[0], w[1], s * (wid / 2 + 0.02)); g.add(wh);
        var tr = mesh(G.torus(w[1] - 0.003, 0.006, PI * 2, 24), 'rubber'); tr.position.copy(wh.position); g.add(tr);
      });
    });
    // pump + handle
    var pump = mesh(G.cyl(0.03, 0.13, 24), 'jackRed'); pump.position.set(-0.27, 0.15, 0); g.add(pump);
    var handle = new THREE.Group();
    var tube = mesh(G.cyl(0.016, 0.8, 16), 'steelDark'); tube.position.y = 0.4; handle.add(tube);
    var grip = mesh(G.cyl(0.021, 0.14, 16), 'gripRubber'); grip.position.y = 0.76; handle.add(grip);
    handle.position.set(-0.33, 0.17, 0); handle.rotation.z = 0.8;
    g.add(handle);
    // lift arm pivoting at rear
    var pivot = new THREE.Vector3(-0.2, 0.075, 0), armLen = 0.5;
    var arm = new THREE.Group(); arm.position.copy(pivot);
    [-1, 1].forEach(function (s) {
      var side = mesh(G.extrude([[0, -0.03], [armLen, -0.015], [armLen, 0.025], [0, 0.04]], 0.01, 0.002), 'jackRed');
      side.position.z = s * 0.06; arm.add(side);
    });
    var ramPivot = mesh(G.cylZ(0.012, 0.14, 12), 'steel'); arm.add(ramPivot);
    g.add(arm);
    var saddle = new THREE.Group();
    var cup = mesh(G.lathe([[0, 0], [0.055, 0], [0.06, 0.025], [0.052, 0.028], [0.045, 0.01], [0, 0.01]], 32), 'steelDark');
    var pad = mesh(G.cyl(0.045, 0.012, 32), 'rubber'); pad.position.y = 0.017;
    var post = mesh(G.cyl(0.018, 0.05, 16), 'steel'); post.position.y = -0.025;
    saddle.add(cup); saddle.add(pad); saddle.add(post);
    g.add(saddle);
    var ram = mesh(G.cyl(0.016, 1, 16), 'chrome'); g.add(ram);
    var a0 = -0.075, a1 = 0.6;
    function setLift(k) {
      var a = a0 + (a1 - a0) * k;
      arm.rotation.z = a;
      var tip = new THREE.Vector3(Math.cos(a) * armLen, Math.sin(a) * armLen, 0).add(pivot);
      saddle.position.set(tip.x, tip.y + 0.05, 0);
      // hydraulic ram from pump to mid-arm
      var base = new THREE.Vector3(-0.22, 0.09, 0), mid = new THREE.Vector3(Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0).add(pivot);
      var d = mid.clone().sub(base);
      ram.scale.y = d.length();
      ram.position.copy(base).add(d.clone().multiplyScalar(0.5));
      ram.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }
    function saddleLocal(k) {
      var a = a0 + (a1 - a0) * k;
      return new THREE.Vector3(Math.cos(a) * armLen + pivot.x, Math.sin(a) * armLen + pivot.y + 0.078, 0);
    }
    setLift(0);
    g.userData = { setLift: setLift, saddleLocal: saddleLocal, saddle: saddle, arm: arm, handle: handle };
    return g;
  };

  /** Axle stand. Ground at y=0, saddle top at userData.topY. opts {h: column extension 0..} */
  P.axleStand = function (o) {
    o = o || {};
    var base = o.base || 0.3;
    var g = new THREE.Group(); g.name = 'stand';
    for (var i = 0; i < 4; i++) {
      var a = i / 4 * PI * 2 + PI / 4;
      var foot = new THREE.Vector3(Math.cos(a) * 0.15, 0.01, Math.sin(a) * 0.15);
      var top = new THREE.Vector3(Math.cos(a) * 0.035, base, Math.sin(a) * 0.035);
      var d = top.clone().sub(foot);
      var leg = mesh(G.box(0.025, d.length(), 0.025), 'toolRed');
      leg.position.copy(foot).add(d.clone().multiplyScalar(0.5));
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      g.add(leg);
      var pad = mesh(G.box(0.05, 0.008, 0.05), 'toolRed'); pad.position.copy(foot); pad.position.y = 0.004; g.add(pad);
    }
    var sleeve = mesh(G.box(0.06, 0.1, 0.06), 'toolRed'); sleeve.position.y = base - 0.03; g.add(sleeve);
    var col = new THREE.Group();
    var post = mesh(G.box(0.036, 0.3, 0.036), 'steel'); post.position.y = -0.1; col.add(post);
    for (var k = 0; k < 8; k++) { var tooth = mesh(G.box(0.006, 0.01, 0.034), 'steelDark'); tooth.position.set(0.02, -0.2 + k * 0.025, 0); col.add(tooth); }
    var cradle = mesh(G.extrude([[-0.06, 0.05], [-0.045, 0.05], [-0.02, 0.012], [0.02, 0.012], [0.045, 0.05], [0.06, 0.05], [0.04, 0], [-0.04, 0]], 0.05, 0.004), 'steel');
    cradle.position.y = 0.05; col.add(cradle);
    g.add(col);
    var pin = mesh(G.cylX(0.006, 0.1, 12), 'chrome'); pin.position.set(0, base - 0.02, 0); g.add(pin);
    var ring = mesh(G.torus(0.018, 0.003, PI * 2, 16), 'chrome'); ring.position.set(0.055, base - 0.02, 0); ring.rotation.y = PI / 2; g.add(ring);
    function setH(h) { col.position.y = base + h; g.userData.topY = base + h + 0.062; }
    setH(o.h || 0.05);
    g.userData.setH = setH;
    g.userData.col = col;
    return g;
  };

  /** Wheel chock (wedge), long side along X, ground at y=0. */
  P.chock = function () {
    var g = new THREE.Group();
    var w = mesh(G.extrude([[-0.12, 0], [0.12, 0], [0.12, 0.012], [-0.06, 0.12], [-0.12, 0.12]], 0.13, 0.008), 'toolYellow');
    g.add(w);
    for (var i = 0; i < 4; i++) { var rib = mesh(G.box(0.012, 0.01, 0.13), 'rubber'); rib.position.set(-0.1 + i * 0.05, 0.004, 0); g.add(rib); }
    return g;
  };

  /* ------------------------------------------------------------------ tools
   * All hand tools: working head at the origin, drive/bolt axis = Y (socket opening towards -Y),
   * handle along +X, lying in the XZ plane. Rotate the returned group about Y to swing the handle. */
  /** Knurled grip material (diamond knurl as fine grain). */
  def('knurl', { color: 0x9aa0a8, metalness: 0.85, roughness: 0.5 });
  M.detail(M.knurl, { pattern: 'weave', scale: 1300, bump: 2.2, rough: 0.1, color: 0.12 });

  P.socket = function (r, len) {
    r = r || 0.012; len = len || 0.045;
    var g = new THREE.Group();
    // stepped chrome socket: drive end, knurled band, working end with dark bore
    var body = mesh(G.revolve([[r * 0.62, -len / 2], [r * 1.18, -len / 2], [r * 1.27, -len / 2 + 0.0025], [r * 1.27, len * 0.02], [r * 1.02, len * 0.12],
      [r * 1.02, len / 2 - 0.0015], [r * 0.92, len / 2], [r * 0.5, len / 2]], 28), 'chrome');
    g.add(body);
    var band = mesh(G.revolve([[r * 1.28, -len * 0.18], [r * 1.285, -len * 0.18], [r * 1.285, -len * 0.04], [r * 1.28, -len * 0.04]], 28), 'knurl'); g.add(band);
    var bore = mesh(G.cyl(r * 0.61, len * 0.5, 12), 'blackOxide'); bore.position.y = -len * 0.251; g.add(bore);
    return g;
  };
  /** teardrop ratchet-head outline + tapered neck, extruded and bevelled (lies in the XZ plane, head at origin) */
  function ratchetBody(headR, neckW, len, thick) {
    var sh = new THREE.Shape(), a = Math.asin(Math.min(0.95, neckW / headR));
    sh.absarc(0, 0, headR, a, PI * 2 - a, false);
    sh.lineTo(headR * 1.9, -neckW * 0.62); sh.lineTo(len, -neckW * 0.5); sh.lineTo(len, neckW * 0.5); sh.lineTo(headR * 1.9, neckW * 0.62);
    sh.closePath();
    var geo = G.extrude(sh, thick, thick * 0.22, 20); geo.rotateX(-PI / 2);
    return geo;
  }
  P.ratchet = function (len, socketR) {
    len = len || 0.26;
    var g = new THREE.Group(), y = 0.055;
    var sock = P.socket(socketR || 0.012, 0.045); sock.position.y = 0.022; g.add(sock);
    var body = mesh(ratchetBody(0.0215, 0.0075, len * 0.6, 0.015), 'chrome'); body.position.y = y; g.add(body);
    var drive = mesh(G.box(0.0095, 0.012, 0.0095), 'steelDark'); drive.position.y = y - 0.012; g.add(drive);
    var capRing = mesh(G.revolve([[0.0, 0.0075], [0.016, 0.0075], [0.0175, 0.009], [0.0, 0.0095]], 28), 'steelDark'); capRing.position.y = y; g.add(capRing);
    var lever = mesh(G.rbox(0.02, 0.005, 0.008, 0.002), 'steelDark'); lever.position.set(-0.002, y + 0.0115, 0); lever.rotation.y = 0.5; g.add(lever);
    var btn = mesh(G.cyl(0.0042, 0.004, 12), 'chrome'); btn.position.set(0, y + 0.011, 0); g.add(btn);
    var grip = mesh(G.revolve([[0, 0], [0.0095, 0], [0.0125, 0.006], [0.0135, len * 0.2], [0.0125, len * 0.36], [0.0135, len * 0.4], [0.011, len * 0.42], [0, len * 0.42]], 22, true), 'gripRubber');
    grip.rotation.z = -PI / 2; grip.position.set(len * 0.58, y, 0); g.add(grip);
    for (var i = 0; i < 5; i++) { var rib = mesh(G.torus(0.0134, 0.0012, PI * 2, 18), 'rubber'); rib.rotation.y = PI / 2; rib.position.set(len * (0.66 + i * 0.045), y, 0); g.add(rib); }
    var hang = mesh(G.torus(0.004, 0.0015, PI * 2, 12), 'chrome'); hang.rotation.x = PI / 2; hang.position.set(len + 0.004, y, 0); g.add(hang);
    return g;
  };
  P.breakerBar = function (len) {
    len = len || 0.45;
    var g = new THREE.Group(), y = 0.062;
    var sock = P.socket(0.013, 0.05); sock.position.y = 0.025; g.add(sock);
    var drive = mesh(G.box(0.012, 0.016, 0.012), 'steelDark'); drive.position.y = y - 0.012; g.add(drive);
    var block = mesh(G.rbox(0.022, 0.02, 0.02, 0.004), 'chrome'); block.position.y = y; g.add(block);
    [-1, 1].forEach(function (sd) { var ear = mesh(G.rbox(0.03, 0.02, 0.005, 0.002), 'chrome'); ear.position.set(0.012, y, sd * 0.0125); g.add(ear); });
    var pin = mesh(G.cylZ(0.004, 0.032, 12), 'steelDark'); pin.position.set(0.004, y, 0); g.add(pin);
    var bar = mesh(G.revolve([[0, 0], [0.0085, 0], [0.011, 0.02], [0.011, len * 0.72], [0.0125, len * 0.74], [0.0125, len - 0.004], [0.011, len], [0, len]], 20), 'chrome');
    bar.rotation.z = -PI / 2; bar.position.set(0.018, y, 0); g.add(bar);
    var kn = mesh(G.revolve([[0.0127, 0], [0.0128, 0], [0.0128, len * 0.22], [0.0127, len * 0.22]], 20), 'knurl'); kn.rotation.z = -PI / 2; kn.position.set(0.018 + len * 0.75, y, 0); g.add(kn);
    return g;
  };
  P.torqueWrench = function (len) {
    len = len || 0.45;
    var g = new THREE.Group(), y = 0.053;
    var sock = P.socket(0.012, 0.045); sock.position.y = 0.022; g.add(sock);
    var body = mesh(ratchetBody(0.0195, 0.0072, len * 0.2, 0.014), 'chrome'); body.position.y = y; g.add(body);
    var drive = mesh(G.box(0.0095, 0.012, 0.0095), 'steelDark'); drive.position.y = y - 0.011; g.add(drive);
    var lever = mesh(G.rbox(0.018, 0.005, 0.007, 0.002), 'steelDark'); lever.position.set(0, y + 0.0105, 0); lever.rotation.y = 0.5; g.add(lever);
    var tube = mesh(G.revolve([[0, 0], [0.009, 0], [0.0125, 0.012], [0.0125, len * 0.5], [0.0145, len * 0.505], [0.0145, len * 0.62], [0, len * 0.62]], 22), 'chrome');
    tube.rotation.z = -PI / 2; tube.position.set(len * 0.17, y, 0); g.add(tube);
    // scale window with graduations + micrometer collar
    var scale = FX.canvasPanel(len * 0.1, 0.016, function (x, W, H) {
      x.fillStyle = '#f4f1e4'; x.fillRect(0, 0, W, H); x.fillStyle = '#111'; x.font = 'bold ' + Math.round(H * 0.42) + 'px sans-serif'; x.textBaseline = 'top';
      for (var i = 0; i <= 10; i++) { var px = W * (0.05 + i * 0.09); x.fillRect(px, H * 0.55, i % 5 === 0 ? 3 : 1.5, H * (i % 5 === 0 ? 0.45 : 0.28)); }
      x.fillText('Nm 40', W * 0.04, H * 0.04); x.fillText('120', W * 0.44, H * 0.04); x.fillText('200', W * 0.8, H * 0.04);
    }, { px: 256 });
    scale.rotation.x = -PI / 2; scale.position.set(len * 0.56, y + 0.0128, 0); g.add(scale);
    var win = mesh(G.rbox(len * 0.11, 0.004, 0.02, 0.0015), 'blackOxide'); win.position.set(len * 0.56, y + 0.0105, 0); g.add(win);
    var collar = mesh(G.revolve([[0.0146, 0], [0.0165, 0.002], [0.0165, 0.02], [0.0146, 0.022]], 22), 'toolYellow'); collar.rotation.z = -PI / 2; collar.position.set(len * 0.63, y, 0); g.add(collar);
    var grip = mesh(G.revolve([[0, 0], [0.0165, 0], [0.018, 0.004], [0.018, len * 0.26], [0.0165, len * 0.265], [0, len * 0.265]], 22), 'knurl'); grip.rotation.z = -PI / 2; grip.position.set(len * 0.685, y, 0); g.add(grip);
    var knob = mesh(G.revolve([[0, 0], [0.013, 0], [0.0155, 0.003], [0.0155, 0.02], [0.012, 0.024], [0, 0.024]], 22), 'blackOxide'); knob.rotation.z = -PI / 2; knob.position.set(len * 0.955, y, 0); g.add(knob);
    return g;
  };
  /** Combination spanner (ring end at origin, lies in the XZ plane, handle along +X). */
  P.spanner = function (len, ringR) {
    len = len || 0.18; ringR = ringR || 0.013;
    var g = new THREE.Group();
    var s = new THREE.Shape(), a = 0.42;
    s.absarc(0, 0, ringR * 1.62, a, PI * 2 - a, false);
    s.lineTo(ringR * 2.6, -ringR * 0.62); s.lineTo(len - ringR * 2.2, -ringR * 0.66);
    // open end (jaw)
    s.lineTo(len - ringR * 1.1, -ringR * 1.75); s.lineTo(len + ringR * 1.5, -ringR * 1.75); s.lineTo(len + ringR * 1.5, -ringR * 0.95);
    s.lineTo(len + ringR * 0.25, -ringR * 0.95); s.lineTo(len - ringR * 0.25, 0); s.lineTo(len + ringR * 0.25, ringR * 0.95);
    s.lineTo(len + ringR * 1.5, ringR * 0.95); s.lineTo(len + ringR * 1.5, ringR * 1.75); s.lineTo(len - ringR * 1.1, ringR * 1.75);
    s.lineTo(len - ringR * 2.2, ringR * 0.66); s.lineTo(ringR * 2.6, ringR * 0.62);
    s.closePath();
    var hole = new THREE.Path(); for (var i = 0; i < 12; i++) { var t = i / 12 * PI * 2, rr = ringR * (i % 2 ? 0.93 : 1.06); if (i === 0) hole.moveTo(Math.cos(t) * rr, Math.sin(t) * rr); else hole.lineTo(Math.cos(t) * rr, Math.sin(t) * rr); }
    hole.closePath(); s.holes.push(hole);
    var body = mesh(G.extrude(s, 0.0065, 0.0016, 18), 'chrome'); body.rotation.x = PI / 2; g.add(body);
    var web = mesh(G.rbox(len * 0.5, 0.0015, ringR * 0.55, 0.0006), 'steel'); web.position.set(len * 0.5, 0.0033, 0); g.add(web);
    return g;
  };
  P.screwdriver = function (len, matHandle) {
    len = len || 0.2;
    var g = new THREE.Group();
    var shaft = mesh(G.cylX(0.003, len * 0.55, 12), 'chrome'); shaft.position.x = len * 0.275; g.add(shaft);
    var tip = mesh(G.extrude([[0, -0.0005], [0.014, -0.003], [0.014, 0.003], [0, 0.0005]], 0.0058, 0), 'steelDark'); tip.rotation.x = PI / 2; tip.position.x = 0; g.add(tip);
    var bolster = mesh(G.hex(0.0052, 0.008), 'chrome'); bolster.rotation.z = PI / 2; bolster.position.x = len * 0.54; g.add(bolster);
    var hm = typeof matHandle === 'string' || !matHandle ? M[matHandle || 'toolRed'] : matHandle;
    var handle = mesh(G.revolve([[0, 0], [0.006, 0], [0.0085, 0.004], [0.0125, 0.014], [0.0105, 0.03], [0.0145, 0.05], [0.0155, 0.075], [0.013, 0.092], [0.006, 0.099], [0, 0.1]], 20, true), hm);
    handle.rotation.z = -PI / 2; handle.position.x = len * 0.55; g.add(handle);
    for (var i = 0; i < 6; i++) { var fl = mesh(G.rbox(0.03, 0.0035, 0.0045, 0.0015), 'plasticBlack'); var a = i / 6 * PI * 2; fl.position.set(len * 0.55 + 0.064, Math.cos(a) * 0.0138, Math.sin(a) * 0.0138); fl.rotation.x = a + PI / 2; g.add(fl); }
    return g;
  };
  /** Engineer's (ball-peen) hammer: head centred at origin along X, handle down -Y. */
  P.hammer = function () {
    var g = new THREE.Group();
    var face = mesh(G.revolve([[0, 0], [0.0135, 0], [0.0155, 0.003], [0.0155, 0.03], [0.013, 0.045], [0, 0.045]], 20), 'steelDark'); face.rotation.z = -PI / 2; face.position.x = 0.012; g.add(face);
    var eye = mesh(G.rbox(0.03, 0.03, 0.026, 0.006), 'steelDark'); g.add(eye);
    var neck = mesh(G.revolve([[0, 0], [0.012, 0], [0.008, 0.02], [0.0, 0.02]], 18), 'steelDark'); neck.rotation.z = PI / 2; neck.position.x = -0.013; g.add(neck);
    var peen = mesh(G.sphere(0.0115, 18), 'steel'); peen.position.x = -0.04; g.add(peen);
    var polished = mesh(G.cylX(0.0152, 0.004, 20), 'steel'); polished.position.x = 0.0555; g.add(polished);
    var handle = mesh(G.revolve([[0, 0], [0.0095, 0], [0.011, 0.02], [0.0115, 0.06], [0.0135, 0.2], [0.0145, 0.27], [0.012, 0.3], [0, 0.302]], 16, true), 'wood');
    handle.scale.z = 0.72; handle.rotation.x = PI; handle.position.y = 0.012; g.add(handle);
    var wedge = mesh(G.box(0.012, 0.002, 0.003), 'steel'); wedge.position.y = 0.0152; g.add(wedge);
    return g;
  };
  /** Hand (simplified glove) – for push / press cues. Palm faces -Z. */
  /** Gloved hand. Palm faces -Z, fingers point +Y, origin at the palm centre (wrist towards -Y).
   *  opts.curl 0..1 closes the fingers (0 = open hand for pushing, ~0.7 = gripping a tool). */
  P.glove = function (mat, opts) {
    opts = opts || {};
    var curl = opts.curl == null ? 0.18 : opts.curl;
    var g = new THREE.Group(); g.name = 'hand';
    var m = mat || M.nitrile;
    var palm = mesh(G.rbox(0.084, 0.092, 0.03, 0.013), m); g.add(palm);
    var heel = mesh(G.sphere(0.03, 16), m); heel.scale.set(1.25, 0.8, 0.55); heel.position.set(0.012, -0.03, -0.006); g.add(heel);
    var lens = [0.072, 0.082, 0.076, 0.06], xs = [-0.031, -0.0105, 0.0105, 0.031];
    g.userData.fingers = [];
    for (var i = 0; i < 4; i++) {
      var base = new THREE.Group(); base.position.set(xs[i], 0.046 - Math.abs(i - 1.5) * 0.004, 0);
      base.rotation.x = -curl * 1.0; base.rotation.z = (1.5 - i) * 0.045;
      var l1 = lens[i] * 0.52, l2 = lens[i] * 0.48;
      var p1 = mesh(new THREE.CapsuleGeometry(0.0098, l1, 4, 10), m); p1.position.y = l1 / 2; base.add(p1);
      var j = new THREE.Group(); j.position.y = l1; j.rotation.x = -curl * 1.3; base.add(j);
      var p2 = mesh(new THREE.CapsuleGeometry(0.0088, l2, 4, 10), m); p2.position.y = l2 / 2; j.add(p2);
      g.add(base); g.userData.fingers.push({ base: base, mid: j });
    }
    var tb = new THREE.Group(); tb.position.set(0.04, -0.012, -0.004); tb.rotation.set(-0.25 - curl * 0.5, 0, -0.95);
    var t1 = mesh(new THREE.CapsuleGeometry(0.0115, 0.034, 4, 10), m); t1.position.y = 0.017; tb.add(t1);
    var tj = new THREE.Group(); tj.position.y = 0.036; tj.rotation.z = 0.35; tj.rotation.x = -curl * 0.6; tb.add(tj);
    var t2 = mesh(new THREE.CapsuleGeometry(0.0102, 0.026, 4, 10), m); t2.position.y = 0.013; tj.add(t2);
    g.add(tb);
    var cuff = mesh(G.lathe([[0.03, -0.1], [0.033, -0.07], [0.031, -0.045], [0.034, -0.04]], 20), m); cuff.scale.z = 0.62; g.add(cuff);
    var roll = mesh(G.torus(0.031, 0.0035, PI * 2, 20), m); roll.rotation.x = PI / 2; roll.scale.y = 0.62; roll.position.y = -0.1; g.add(roll);
    g.userData.setCurl = function (c) {
      g.userData.fingers.forEach(function (f) { f.base.rotation.x = -c * 1.0; f.mid.rotation.x = -c * 1.3; });
    };
    return g;
  };

  /** Mechanic figure, 1.78 m, feet at y = 0, facing +Z. A posable mannequin in workwear:
   *  opts { shirt, trousers (hex), cap: true, armL/armR: { raise: rad (forward swing), out: rad (sideways), bend: rad (elbow) }, crouch 0..1 }
   *  userData: { armL, armR (shoulder pivots), elbowL, elbowR, handL, handR, head, torso } – animate their rotations. */
  P.person = function (opts) {
    opts = opts || {};
    var g = new THREE.Group(); g.name = 'person';
    var shirt = new THREE.MeshStandardMaterial({ color: opts.shirt || 0x2f4a6b, roughness: 0.92 }); M.detail(shirt, { pattern: 'weave', scale: 700, bump: 0.9, rough: 0.04, color: 0.08 });
    var trousers = new THREE.MeshStandardMaterial({ color: opts.trousers || 0x23272e, roughness: 0.9 }); M.detail(trousers, { pattern: 'weave', scale: 700, bump: 0.9, rough: 0.04, color: 0.08 });
    var skin = new THREE.MeshStandardMaterial({ color: 0xc99676, roughness: 0.7 });
    var cr = opts.crouch || 0, hipY = 0.93 - cr * 0.38;
    var body = new THREE.Group(); body.position.y = hipY; g.add(body);
    // legs
    [-1, 1].forEach(function (sd) {
      var hip = new THREE.Group(); hip.position.set(sd * 0.095, 0, 0); hip.rotation.x = -cr * 1.15; body.add(hip);
      var thigh = mesh(new THREE.CapsuleGeometry(0.078, 0.34, 4, 14), trousers); thigh.position.y = -0.21; hip.add(thigh);
      var knee = new THREE.Group(); knee.position.y = -0.43; knee.rotation.x = cr * 2.1; hip.add(knee);
      var shin = mesh(new THREE.CapsuleGeometry(0.06, 0.36, 4, 14), trousers); shin.position.y = -0.22; knee.add(shin);
      var foot = new THREE.Group(); foot.position.y = -0.46; foot.rotation.x = -cr * 0.95; knee.add(foot);
      var shoe = mesh(G.rbox(0.1, 0.075, 0.27, 0.03), 'plasticBlack'); shoe.position.set(0, 0.0, 0.06); foot.add(shoe);
      var sole = mesh(G.rbox(0.104, 0.02, 0.275, 0.008), 'rubber'); sole.position.set(0, -0.034, 0.06); foot.add(sole);
    });
    // torso
    var torso = new THREE.Group(); torso.rotation.x = cr * 0.45; body.add(torso);
    var pelvis = mesh(new THREE.CapsuleGeometry(0.125, 0.1, 4, 16), trousers); pelvis.rotation.z = PI / 2; pelvis.scale.set(0.9, 1.0, 0.8); pelvis.position.y = 0.04; torso.add(pelvis);
    var chest = mesh(G.lathe([[0.0, 0.07], [0.13, 0.08], [0.15, 0.2], [0.175, 0.38], [0.17, 0.5], [0.12, 0.57], [0.055, 0.6], [0, 0.6]], 24), shirt); chest.scale.z = 0.68; torso.add(chest);
    var belt = mesh(G.torus(0.135, 0.014, PI * 2, 24), 'leather'); belt.rotation.x = PI / 2; belt.scale.y = 0.7; belt.position.y = 0.1; torso.add(belt);
    var neck = mesh(G.cyl(0.047, 0.07, 14), skin); neck.position.y = 0.63; torso.add(neck);
    var head = new THREE.Group(); head.position.y = 0.745; torso.add(head);
    var skull = mesh(G.sphere(0.098, 24), skin); skull.scale.set(0.92, 1.12, 1.0); head.add(skull);
    var nose = mesh(G.sphere(0.014, 10), skin); nose.position.set(0, -0.012, 0.098); head.add(nose);
    [-1, 1].forEach(function (sd) { var ear = mesh(G.sphere(0.02, 10), skin); ear.scale.set(0.45, 1, 0.8); ear.position.set(sd * 0.092, -0.005, 0); head.add(ear); });
    if (opts.cap !== false) {
      var cap = mesh(new THREE.SphereGeometry(0.102, 24, 12, 0, PI * 2, 0, PI * 0.5), shirt); cap.scale.set(0.95, 0.95, 1.03); cap.position.y = 0.03; head.add(cap);
      var peak = mesh(G.rbox(0.13, 0.008, 0.09, 0.004), shirt); peak.position.set(0, 0.036, 0.125); peak.rotation.x = 0.12; head.add(peak);
    } else {
      var hair = mesh(new THREE.SphereGeometry(0.101, 24, 12, 0, PI * 2, 0, PI * 0.55), 'plasticBlack'); hair.scale.set(0.95, 1.1, 1.02); hair.position.y = 0.012; head.add(hair);
    }
    // arms
    var ud = { head: head, torso: torso, body: body };
    [['L', 1], ['R', -1]].forEach(function (a) {
      var o = opts['arm' + a[0]] || {};
      var sh = new THREE.Group(); sh.position.set(a[1] * 0.2, 0.52, 0); sh.rotation.set(-(o.raise || 0), 0, a[1] * (0.1 + (o.out || 0))); torso.add(sh);
      var sleeve = mesh(G.sphere(0.066, 14), shirt); sh.add(sleeve);
      var upper = mesh(new THREE.CapsuleGeometry(0.05, 0.24, 4, 12), shirt); upper.position.y = -0.15; sh.add(upper);
      var el = new THREE.Group(); el.position.y = -0.3; el.rotation.x = -(o.bend == null ? 0.25 : o.bend); sh.add(el);
      var fore = mesh(new THREE.CapsuleGeometry(0.041, 0.22, 4, 12), skin); fore.position.y = -0.13; el.add(fore);
      var hand = P.glove(null, { curl: o.grip == null ? 0.35 : o.grip }); hand.rotation.set(PI, a[1] > 0 ? PI / 2 : -PI / 2, 0); hand.position.y = -0.31; el.add(hand);
      ud['arm' + a[0]] = sh; ud['elbow' + a[0]] = el; ud['hand' + a[0]] = hand;
    });
    g.userData = ud;
    return g;
  };

  /* -------------------------------------------------------------- workshop */
  /** Oil drain pan (open tub), rim top at y = h. */
  P.drainPan = function (r, h) {
    r = r || 0.22; h = h || 0.08;
    var g = new THREE.Group();
    var tub = mesh(G.lathe([[0, 0.002], [r * 0.8, 0.002], [r, h], [r + 0.012, h + 0.004], [r + 0.012, h - 0.004], [r * 0.82, -0.002], [0, -0.002]], 48), 'plasticBlack');
    tub.material = M.plasticBlack; g.add(tub);
    var spout = mesh(G.box(0.05, 0.02, 0.04), 'plasticBlack'); spout.position.set(r + 0.01, h - 0.005, 0); g.add(spout);
    var liquid = mesh(G.cyl(r * 0.8, 0.002, 48, r * 0.8), 'oilOld'); liquid.position.y = 0.004; g.add(liquid);
    g.userData.setLevel = function (k) {
      var y = 0.004 + k * (h - 0.012), rr = r * 0.8 + (r * 0.2) * (y / h);
      liquid.position.y = y; liquid.scale.set(rr / (r * 0.8), 1, rr / (r * 0.8)); liquid.visible = k > 0.02;
    };
    g.userData.setLevel(0);
    return g;
  };
  /** 5 L oil can (jerrycan style). Bottom at y=0, spout at top-front (+X). */
  P.oilCan = function (color) {
    var g = new THREE.Group();
    var m = M.clone('plasticBlack', { color: color || 0x1d1f22, roughness: 0.4 });
    var body = mesh(G.rbox(0.19, 0.27, 0.12, 0.03), m); body.position.y = 0.135; g.add(body);
    var label = mesh(G.box(0.15, 0.13, 0.002), 'toolYellow'); label.position.set(0, 0.12, 0.061); g.add(label);
    var label2 = label.clone(); label2.position.z = -0.061; g.add(label2);
    var handle = mesh(G.rbox(0.06, 0.03, 0.03, 0.01), m); handle.position.set(-0.04, 0.29, 0); g.add(handle);
    var neck = mesh(G.cyl(0.02, 0.04, 24), m); neck.position.set(0.06, 0.285, 0); g.add(neck);
    var cap = mesh(G.cyl(0.022, 0.018, 24), 'toolYellow'); cap.position.set(0.06, 0.31, 0); g.add(cap);
    g.userData.spout = new THREE.Vector3(0.06, 0.31, 0);
    g.userData.cap = cap;
    return g;
  };
  P.funnel = function () {
    var g = new THREE.Group();
    var f = mesh(G.lathe([[0.012, -0.12], [0.014, -0.12], [0.014, -0.04], [0.08, 0.04], [0.082, 0.045], [0.078, 0.045], [0.012, -0.035], [0.01, -0.12]], 40), 'plasticWhite');
    f.material = M.clone('plasticWhite', { side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    g.add(f);
    return g;
  };
  /** Spin-on oil filter, axis Y, base (gasket) at y=0, can downwards. */
  P.filterCan = function (color) {
    var g = new THREE.Group();
    var m = M.clone('caliperRed', { color: color || 0x1f4fa8 });
    var can = mesh(G.lathe([[0.034, 0], [0.038, -0.004], [0.04, -0.012], [0.04, -0.1], [0.036, -0.108], [0, -0.11]], 40), m); g.add(can);
    var base = mesh(G.cyl(0.038, 0.006, 40), 'steel'); base.position.y = -0.002; g.add(base);
    var gasket = mesh(G.torus(0.03, 0.0035, PI * 2, 32), 'rubber'); gasket.rotation.x = PI / 2; gasket.position.y = 0.002; g.add(gasket);
    for (var i = 0; i < 24; i++) {
      var flute = mesh(G.box(0.004, 0.012, 0.004), 'steelDark');
      var a = i / 24 * PI * 2; flute.position.set(Math.cos(a) * 0.038, -0.1, Math.sin(a) * 0.038); g.add(flute);
    }
    g.userData.gasket = gasket;
    return g;
  };
  /** Cartridge (paper element) filter, axis Y, centred, height h. */
  P.filterCartridge = function (dirty, h) {
    h = h || 0.11;
    var g = new THREE.Group();
    var pleats = 40;
    for (var i = 0; i < pleats; i++) {
      var a = i / pleats * PI * 2;
      var p = mesh(G.box(0.022, h, 0.0035), dirty ? 'paperDirty' : 'paper');
      p.position.set(Math.cos(a) * 0.026, 0, Math.sin(a) * 0.026); p.rotation.y = -a;
      g.add(p);
    }
    [-1, 1].forEach(function (s) {
      var cap = mesh(G.latheZ([[0.012, -0.002], [0.039, -0.002], [0.039, 0.002], [0.012, 0.002]], 40), 'plasticBlack');
      cap.rotation.x = PI / 2; cap.position.y = s * h / 2; g.add(cap);
    });
    var core = mesh(G.cyl(0.012, h, 20), 'plasticGrey'); g.add(core);
    return g;
  };

  /** Grooved poly-V / belt pulley, axis X, centred. */
  function pulley(r, w, grooves, mat) {
    var pts = [[0, -w / 2], [r * 0.45, -w / 2], [r * 0.5, -w / 2 + 0.002], [r - 0.004, -w / 2 + 0.002], [r, -w / 2], [r + 0.002, -w / 2 + 0.0015]];
    var n = grooves || 6, gw = (w - 0.006) / n;
    for (var i = 0; i < n; i++) { var y0 = -w / 2 + 0.003 + i * gw; pts.push([r - 0.0005, y0], [r - 0.003, y0 + gw / 2], [r - 0.0005, y0 + gw]); }
    pts.push([r + 0.002, w / 2 - 0.0015], [r, w / 2], [r - 0.004, w / 2 - 0.002], [r * 0.5, w / 2 - 0.002], [r * 0.45, w / 2], [0, w / 2]);
    var g = G.revolve(pts, 40); g.rotateZ(-PI / 2);
    return mesh(g, mat || 'steelDark');
  }
  K.P.pulley = pulley;

  /** Inline engine (transverse layout): cast block with ribs and freeze plugs, flanged sump, head, ribbed valve cover
   *  with coils and loom, intake plenum + runners + throttle body, exhaust manifold with heat shield, accessory drive
   *  (crank pulley, alternator, A/C compressor, tensioner, poly-V belt), starter, bellhousing flange and flywheel.
   *  Crank axis along X, front of engine (pulleys) at -X. Bottom of sump at y = 0.
   *  opts {cyl: 3|4, diesel, filter: 'cartridge'|'spin'}; userData { len, cap, dipstick, filter (.userData.cap), drainPlug, sumpTopY, sump }. */
  P.engine = function (o) {
    o = o || {};
    var n = o.cyl || 4, len = 0.12 * n + 0.14, hl = len / 2;
    var g = new THREE.Group(); g.name = 'engine';
    function add(m, x, y, z) { m.position.set(x || 0, y || 0, z || 0); g.add(m); return m; }
    var boltGeo = G.hex(0.0065, 0.006), boltMat = M.zinc;
    function boltAt(x, y, z, ax) { var b = new THREE.Mesh(boltGeo, boltMat); b.position.set(x, y, z); if (ax === 'x') b.rotation.z = PI / 2; else if (ax === 'z') b.rotation.x = PI / 2; g.add(b); return b; }

    // ---- sump (cast aluminium) with flange, bolts and cooling ribs
    var sump = mesh(G.extrude([[-hl, 0.02], [hl - 0.05, 0.02], [hl, 0.08], [hl, 0.17], [-hl, 0.17]], 0.26, 0.012), 'aluCast'); g.add(sump);
    add(mesh(G.rbox(len + 0.03, 0.012, 0.3, 0.004), 'aluCast'), 0, 0.172, 0);
    for (var sb = 0; sb < n * 2 + 2; sb++) { var sx = -hl + 0.02 + sb * (len - 0.04) / (n * 2 + 1); boltAt(sx, 0.163, 0.142); boltAt(sx, 0.163, -0.142); }
    for (var rf = 0; rf < 7; rf++) add(mesh(G.rbox(0.006, 0.1, 0.27, 0.002), 'aluCast'), -hl + 0.06 + rf * (len - 0.16) / 6, 0.085, 0);
    // ---- block (cast iron): deck, side ribs, freeze plugs, mount bosses
    add(mesh(G.rbox(len, 0.3, 0.32, 0.02), 'castIron'), 0, 0.32, 0);
    add(mesh(G.rbox(len - 0.02, 0.014, 0.34, 0.004), 'castIron'), 0, 0.462, 0);
    [-1, 1].forEach(function (sd) {
      for (var i = 0; i <= n; i++) add(mesh(G.rbox(0.012, 0.25, 0.012, 0.004), 'castIron'), -hl + 0.07 + i * 0.12, 0.32, sd * 0.163);
      add(mesh(G.rbox(len - 0.06, 0.014, 0.012, 0.004), 'castIron'), 0, 0.24, sd * 0.163);
      for (var k = 0; k < n; k++) { var fp = mesh(G.revolve([[0, 0], [0.017, 0], [0.019, 0.002], [0.019, 0.005], [0.015, 0.006], [0.013, 0.003], [0, 0.003]], 20), 'brass'); fp.rotation.x = sd * PI / 2; add(fp, -hl + 0.13 + k * 0.12, 0.36, sd * 0.161); }
    });
    // ---- cylinder head (aluminium) + exhaust / intake flanges
    add(mesh(G.rbox(len - 0.02, 0.12, 0.3, 0.015), 'aluCast'), 0, 0.53, 0);
    add(mesh(G.rbox(len - 0.06, 0.07, 0.016, 0.004), 'steelDark'), 0, 0.515, -0.157);
    add(mesh(G.rbox(len - 0.06, 0.06, 0.014, 0.004), 'aluCast'), 0, 0.535, 0.156);
    for (var hb = 0; hb <= n; hb++) { boltAt(-hl + 0.07 + hb * 0.12, 0.594, 0.125); boltAt(-hl + 0.07 + hb * 0.12, 0.594, -0.125); }
    // ---- valve cover (black composite) with ribs, coils / injectors, loom
    var cover = mesh(G.extrude([[-hl + 0.02, 0], [hl - 0.02, 0], [hl - 0.035, 0.05], [hl - 0.07, 0.062], [-hl + 0.07, 0.062], [-hl + 0.035, 0.05]], 0.24, 0.014), 'plasticBlack'); add(cover, 0, 0.59, 0);
    for (var cr = 0; cr < n + 1; cr++) add(mesh(G.rbox(0.008, 0.008, 0.2, 0.003), 'plasticBlack'), -hl + 0.07 + cr * 0.12, 0.654, 0);
    for (var i2 = 0; i2 < n; i2++) {
      var cxp = -hl + 0.13 + i2 * 0.12;
      if (o.diesel) {
        add(mesh(G.revolve([[0, 0], [0.011, 0], [0.011, 0.03], [0.016, 0.034], [0.016, 0.06], [0.009, 0.066], [0, 0.066]], 16), 'steel'), cxp, 0.652, 0);
        add(mesh(G.rbox(0.02, 0.014, 0.024, 0.004), 'plasticGrey'), cxp, 0.705, 0.02);
        add(mesh(G.tube([[cxp, 0.71, -0.008], [cxp, 0.73, -0.05], [cxp + 0.01, 0.7, -0.1]], 0.003), 'steel'));
      } else {
        add(mesh(G.rbox(0.05, 0.032, 0.085, 0.01), 'plasticTex'), cxp, 0.668, 0);
        add(mesh(G.rbox(0.03, 0.016, 0.03, 0.005), 'plasticGrey'), cxp, 0.676, 0.055);
        add(mesh(G.cyl(0.006, 0.006, 10), 'zinc'), cxp, 0.687, -0.03);
      }
    }
    if (o.diesel) add(mesh(G.cylX(0.011, len * 0.72, 16), 'steelDark'), 0, 0.7, -0.105);
    add(mesh(G.tube([[-hl + 0.08, 0.668, 0.08], [0, 0.676, 0.085], [hl - 0.16, 0.668, 0.08], [hl - 0.06, 0.63, 0.12]], 0.008), 'plasticTex'));
    // oil filler cap (yellow, with grip bar) on its neck
    var cap = new THREE.Group();
    cap.add(mesh(G.revolve([[0, 0], [0.03, 0], [0.033, 0.004], [0.033, 0.016], [0.029, 0.022], [0, 0.022]], 28), 'toolYellow'));
    var capRib = mesh(G.rbox(0.052, 0.012, 0.013, 0.004), 'toolYellow'); capRib.position.y = 0.026; cap.add(capRib);
    for (var kn = 0; kn < 12; kn++) { var kb = mesh(G.box(0.004, 0.014, 0.004), 'toolYellow'); var ka = kn / 12 * PI * 2; kb.position.set(Math.cos(ka) * 0.033, 0.01, Math.sin(ka) * 0.033); cap.add(kb); }
    cap.position.set(hl - 0.12, 0.654, 0.06); g.add(cap);
    add(mesh(G.cyl(0.027, 0.02, 24), 'plasticBlack'), hl - 0.12, 0.652, 0.06);
    // ---- intake: runners, plenum with end caps, throttle body, hose stub
    for (var j = 0; j < n; j++) {
      add(mesh(G.tube([[-hl + 0.13 + j * 0.12, 0.535, 0.15], [-hl + 0.13 + j * 0.12, 0.57, 0.24], [-hl + 0.13 + j * 0.115, 0.625, 0.295]], 0.023), 'plasticBlack'));
      add(mesh(G.tube([[-hl + 0.13 + j * 0.12, 0.5, -0.15], [-hl + 0.13 + j * 0.12, 0.47, -0.215], [-0.02 + (j - (n - 1) / 2) * 0.03, 0.39, -0.25]], 0.021), 'castIron'));
      boltAt(-hl + 0.13 + j * 0.12 - 0.03, 0.52, -0.166, 'z'); boltAt(-hl + 0.13 + j * 0.12 + 0.03, 0.52, -0.166, 'z');
    }
    add(mesh(G.cylX(0.052, len * 0.8, 24), 'plasticBlack'), 0, 0.63, 0.3);
    [-1, 1].forEach(function (sd) { add(mesh(G.sphere(0.052, 20), 'plasticBlack'), sd * len * 0.4, 0.63, 0.3).scale.x = 0.45; });
    add(mesh(G.revolve([[0, 0], [0.036, 0], [0.036, 0.012], [0.03, 0.014], [0.03, 0.05], [0.034, 0.052], [0.034, 0.06], [0, 0.06]], 24), 'aluCast'), -len * 0.4 - 0.02, 0.63, 0.3).rotation.z = PI / 2;
    add(mesh(G.rbox(0.04, 0.04, 0.03, 0.006), 'plasticGrey'), -len * 0.4 - 0.05, 0.672, 0.3);
    add(mesh(G.tube([[-len * 0.4 - 0.08, 0.63, 0.3], [-len * 0.4 - 0.16, 0.64, 0.27], [-len * 0.4 - 0.2, 0.66, 0.2]], 0.032), 'rubber'));
    // collector + heat shield + lambda sensor
    add(mesh(G.revolve([[0, 0], [0.045, 0], [0.05, 0.02], [0.04, 0.09], [0.028, 0.12], [0, 0.12]], 20, true), 'castIron'), -0.02, 0.4, -0.25).rotation.x = PI;
    var shield = mesh(G.extrude([[-len * 0.32, 0.0], [len * 0.32, 0.0], [len * 0.28, 0.15], [-len * 0.28, 0.15]], 0.004, 0.0015), 'alu'); shield.rotation.x = 0.28; add(shield, 0, 0.405, -0.262);
    for (var sr = 0; sr < 4; sr++) { var srb = mesh(G.rbox(len * 0.5, 0.006, 0.008, 0.002), 'alu'); srb.rotation.x = 0.28; add(srb, 0, 0.43 + sr * 0.028, -0.268 - sr * 0.008); }
    [[-len * 0.27, 0.42], [len * 0.27, 0.42], [-len * 0.24, 0.535], [len * 0.24, 0.535]].forEach(function (q) { boltAt(q[0], q[1], -0.266 - (q[1] - 0.405) * 0.28, 'z'); });
    add(mesh(G.revolve([[0, 0], [0.008, 0], [0.011, 0.004], [0.011, 0.014], [0.007, 0.018], [0.007, 0.05], [0, 0.05]], 6), 'steel'), 0.06, 0.33, -0.27).rotation.x = -1.2;
    // ---- front (−X): timing cover, pulleys, accessories, belt
    add(mesh(G.rbox(0.03, 0.26, 0.29, 0.02), 'plasticBlack'), -hl - 0.005, 0.5, -0.02);
    add(mesh(G.rbox(0.026, 0.25, 0.3, 0.02), 'aluCast'), -hl - 0.003, 0.28, -0.01);
    for (var tb = 0; tb < 5; tb++) { boltAt(-hl - 0.019, 0.17 + tb * 0.105, 0.13, 'x'); boltAt(-hl - 0.019, 0.17 + tb * 0.105, -0.15, 'x'); }
    var fx = -hl - 0.036;
    var crankP = pulley(0.075, 0.03, 6); add(crankP, fx, 0.2, 0);
    add(mesh(G.hex(0.012, 0.01), 'zinc'), fx - 0.018, 0.2, 0).rotation.z = PI / 2;
    var altP = pulley(0.028, 0.026, 6); add(altP, fx, 0.43, 0.2);
    var acP = pulley(0.055, 0.028, 6); add(acP, fx, 0.13, 0.2);
    var wpP = pulley(0.05, 0.026, 6); add(wpP, fx, 0.4, -0.08);
    var tenP = mesh(G.cylX(0.032, 0.026, 28), 'plasticBlack'); add(tenP, fx, 0.3, 0.115);
    add(mesh(G.rbox(0.014, 0.1, 0.03, 0.006), 'aluCast'), fx + 0.02, 0.33, 0.085).rotation.x = -0.5;
    // alternator: ribbed aluminium housing with vent slots, B+ stud
    add(mesh(G.revolve([[0, 0], [0.05, 0], [0.066, 0.012], [0.07, 0.03], [0.07, 0.1], [0.064, 0.118], [0.04, 0.128], [0, 0.128]], 28), 'alu'), -hl - 0.02, 0.43, 0.2).rotation.z = -PI / 2;
    for (var av = 0; av < 14; av++) { var aa = av / 14 * PI * 2; add(mesh(G.box(0.04, 0.006, 0.012), 'blackOxide'), -hl + 0.05, 0.43 + Math.cos(aa) * 0.068, 0.2 + Math.sin(aa) * 0.068).rotation.x = aa; }
    add(mesh(G.cylX(0.004, 0.02, 10), 'copper'), -hl + 0.115, 0.455, 0.215);
    add(mesh(G.rbox(0.05, 0.03, 0.06, 0.008), 'aluCast'), -hl + 0.04, 0.37, 0.165);
    // A/C compressor
    add(mesh(G.revolve([[0, 0], [0.05, 0], [0.056, 0.006], [0.056, 0.13], [0.05, 0.14], [0, 0.14]], 24), 'aluCast'), -hl - 0.015, 0.13, 0.2).rotation.z = -PI / 2;
    add(mesh(G.rbox(0.05, 0.03, 0.05, 0.008), 'aluCast'), -hl + 0.08, 0.19, 0.2);
    // belt around crank → A/C → tensioner (back side) → alternator → water pump
    try {
      var path = G.beltPath([{ x: 0, y: 0.2, r: 0.076 }, { x: -0.2, y: 0.13, r: 0.056 }, { x: -0.2, y: 0.43, r: 0.029 }, { x: 0.08, y: 0.4, r: 0.051 }], 0.006);
      var belt = mesh(G.ribbon(path, 0.004, 0.022), 'rubber'); belt.rotation.y = PI / 2; belt.position.x = fx; g.add(belt);
    } catch (e) { /* belt is cosmetic */ }
    // ---- rear (+X): bellhousing flange + flywheel with ring gear, starter
    add(mesh(G.revolve([[0.13, 0], [0.2, 0], [0.2, 0.014], [0.13, 0.014]], 40), 'castIron'), hl - 0.004, 0.3, 0).rotation.z = -PI / 2;
    for (var bf = 0; bf < 8; bf++) { var ba = bf / 8 * PI * 2 + 0.3; boltAt(hl + 0.012, 0.3 + Math.cos(ba) * 0.185, Math.sin(ba) * 0.185, 'x'); }
    add(mesh(G.revolve([[0.03, 0], [0.125, 0], [0.128, 0.004], [0.128, 0.022], [0.11, 0.026], [0.03, 0.026]], 48), 'steelDark'), hl + 0.012, 0.3, 0).rotation.z = -PI / 2;
    var ring = mesh(G.gear(72, 0.134, 0.128, 0.012, 0.12), 'steel'); ring.rotation.y = PI / 2; add(ring, hl + 0.02, 0.3, 0);
    add(mesh(G.revolve([[0, 0], [0.036, 0], [0.04, 0.006], [0.04, 0.13], [0.034, 0.14], [0, 0.14]], 24), 'blackOxide'), hl - 0.16, 0.24, 0.2).rotation.z = -PI / 2;
    add(mesh(G.revolve([[0, 0], [0.02, 0], [0.022, 0.004], [0.022, 0.07], [0, 0.07]], 18), 'zinc'), hl - 0.14, 0.3, 0.21).rotation.z = -PI / 2;
    // engine mount bracket + lifting eyes
    add(mesh(G.rbox(0.1, 0.05, 0.08, 0.012), 'aluCast'), hl - 0.1, 0.55, -0.19);
    [[-hl + 0.06, -0.1], [hl - 0.06, 0.1]].forEach(function (q) { var eye = mesh(G.torus(0.018, 0.005, PI * 2, 16), 'steelDark'); add(eye, q[0], 0.612, q[1]).rotation.y = PI / 2; });
    // ---- dipstick
    var dip = new THREE.Group();
    add(mesh(G.tube([[hl - 0.06, 0.22, 0.14], [hl - 0.04, 0.45, 0.2], [hl - 0.05, 0.66, 0.2]], 0.006), 'steelDark'));
    var loop = mesh(G.torus(0.018, 0.005, PI * 2, 24), 'toolYellow'); loop.position.set(hl - 0.05, 0.692, 0.2); dip.add(loop);
    var stem = mesh(G.cyl(0.007, 0.016, 12), 'toolYellow'); stem.position.set(hl - 0.05, 0.668, 0.2); dip.add(stem);
    g.add(dip);
    // ---- oil filter
    var filter = new THREE.Group(); filter.name = 'filter';
    if (o.filter === 'spin') {
      var fc = P.filterCan(); fc.rotation.z = PI * 0.75; filter.add(fc);
      filter.position.set(hl - 0.1, 0.22, 0.18);
      add(mesh(G.rbox(0.07, 0.05, 0.03, 0.008), 'aluCast'), hl - 0.1, 0.235, 0.168);
    } else {
      filter.add(mesh(G.revolve([[0.03, -0.02], [0.046, -0.02], [0.046, 0.0], [0.043, 0.004], [0.045, 0.01], [0.045, 0.12], [0.04, 0.125]], 36), 'plasticBlack'));
      for (var fr = 0; fr < 8; fr++) { var fa = fr / 8 * PI * 2; var rb = mesh(G.box(0.005, 0.1, 0.006), 'plasticBlack'); rb.position.set(Math.cos(fa) * 0.046, 0.06, Math.sin(fa) * 0.046); rb.rotation.y = -fa; filter.add(rb); }
      var fcap = new THREE.Group(); fcap.name = 'filterCap';
      fcap.add(mesh(G.revolve([[0, -0.012], [0.047, -0.012], [0.05, -0.008], [0.05, 0.008], [0.044, 0.015], [0, 0.015]], 36), 'plasticBlack'));
      var fhex = mesh(G.hex(0.019, 0.016), 'plasticBlack'); fhex.position.y = 0.022; fcap.add(fhex);
      for (var fk = 0; fk < 16; fk++) { var fka = fk / 16 * PI * 2; var fkb = mesh(G.box(0.004, 0.018, 0.005), 'plasticBlack'); fkb.position.set(Math.cos(fka) * 0.05, 0, Math.sin(fka) * 0.05); fkb.rotation.y = -fka; fcap.add(fkb); }
      fcap.position.y = 0.14; filter.add(fcap);
      filter.userData.cap = fcap;
      filter.position.set(-hl + 0.06, 0.62, 0.2);
    }
    g.add(filter);
    // ---- drain plug with copper washer on a boss
    add(mesh(G.cylX(0.02, 0.012, 20), 'aluCast'), hl - 0.004, 0.05, 0);
    var plug = new THREE.Group(); plug.name = 'drainPlug';
    var ph = mesh(G.hex(0.011, 0.012), 'zinc'); ph.rotation.z = PI / 2; plug.add(ph);
    var pw = mesh(G.cylX(0.014, 0.003, 24), 'copper'); pw.position.x = -0.007; plug.add(pw);
    plug.position.set(hl + 0.004, 0.05, 0); g.add(plug);
    g.userData = { len: len, cap: cap, dipstick: dip, filter: filter, drainPlug: plug, sumpTopY: 0.17, sump: sump };
    return g;
  };
})(window.STU);
