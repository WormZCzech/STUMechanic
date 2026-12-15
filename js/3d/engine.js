/* STUMechanic 3D engine – realistic, interactive tutorial scenes on three.js (r147, global THREE).
 *
 * SCENE AUTHORING (see js/3d/scenes/lifting.js for a full example)
 * ---------------------------------------------------------------
 * STU.scene3d.register('<topic>.<name>', {
 *   duration: 8,                       // loop length in seconds
 *   camera: { pos: [x,y,z], target: [x,y,z], fov: 35 },   // metres, Y up
 *   shadow: 3,                         // half-size of the shadow camera box (m), default 3
 *   ground: true,                      // workshop floor (default true)
 *   thumbT: 4,                         // time used for still thumbnails
 *   build: function (ctx, K) {         // ctx = { t(localized), vehicle, lang }, K = kit (THREE, M, G, P, T, car…)
 *     var root = new THREE.Group();
 *     ...
 *     return {
 *       root: root,
 *       update: function (t, dt) { ... },            // animate by absolute loop time t
 *       labels:   [{ text, at: Object3D | [x,y,z] | fn(t)->Vector3, show: [t0,t1] | fn(t), level: 'danger'|'ok'|'accent' }],
 *       captions: [{ text, show: [t0,t1] (optional), level }],
 *       cameraPath: function (t) { return { pos:[..], target:[..] }; }   // optional animated camera
 *     };
 *   }
 * });
 *
 * Units: metres. Car length along X (front = +X), width along Z, up = +Y. Ground at y = 0.
 * Use materials from K.M (shared, never mutate them – clone if you need a variant: K.M.clone('steel')).
 * Animate ONLY inside update(t) using K.T helpers (seg, pulse, lerp…) so replay/scrub is deterministic.
 */
(function (S) {
  'use strict';
  var E = S.three = {};
  S.scenes = {};
  S.scene3d = {
    register: function (id, def) {
      if (S.scenes[id]) throw new Error('Duplicate 3D scene ' + id);
      S.scenes[id] = def;
    }
  };

  var THREE = window.THREE;
  if (THREE && THREE.ColorManagement) THREE.ColorManagement.legacyMode = false; // treat hex colours as sRGB
  var K = E.kit = { THREE: THREE };

  /* ------------------------------------------------------------------ support */
  var _sup = null;
  E.supported = function () {
    if (_sup !== null) return _sup;
    try {
      var c = document.createElement('canvas');
      _sup = !!(window.THREE && window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) { _sup = false; }
    return _sup;
  };
  E.enabled = function () { return E.supported() && S.store.get('mode3d', true) !== false; };

  /* ----------------------------------------------------------------- timeline */
  var T = K.T = {
    clamp: function (x, a, b) { return Math.max(a == null ? 0 : a, Math.min(b == null ? 1 : b, x)); },
    smooth: function (x) { x = T.clamp(x); return x * x * (3 - 2 * x); },
    /** eased 0→1 progress between times a and b */
    seg: function (t, a, b) { return T.smooth((t - a) / (b - a)); },
    /** linear 0→1 progress between a and b */
    lin: function (t, a, b) { return T.clamp((t - a) / (b - a)); },
    /** 0→1→0 bump between a and b */
    pulse: function (t, a, b) { var k = T.lin(t, a, b); return Math.sin(Math.PI * k); },
    between: function (t, a, b) { return t >= a && t < b; },
    lerp: function (a, b, k) { return a + (b - a) * k; },
    /** piecewise keyframes: keys = [[t, value], ...] (numbers), eased */
    keys: function (t, keys) {
      if (t <= keys[0][0]) return keys[0][1];
      for (var i = 1; i < keys.length; i++) {
        if (t <= keys[i][0]) {
          var k = T.seg(t, keys[i - 1][0], keys[i][0]);
          return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * k;
        }
      }
      return keys[keys.length - 1][1];
    }
  };

  function v3(a) {
    if (!a) return new THREE.Vector3();
    if (a.isVector3) return a.clone();
    return new THREE.Vector3(a[0], a[1], a[2]);
  }
  K.v3 = v3;

  /* ------------------------------------------------------------------- theme */
  function cssVar(name, fallback) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    } catch (e) { return fallback; }
  }
  function themeColors() {
    return {
      bg: new THREE.Color(cssVar('--a-bg', '#1b2130')),
      floor: (function () {
        var c = new THREE.Color(cssVar('--a-ground', '#252c3a')), hsl = {};
        c.getHSL(hsl);
        // light theme → mid-light concrete (so shadows read), dark theme → dark workshop floor
        return c.setHSL(hsl.h, hsl.s * 0.35, hsl.l > 0.5 ? 0.33 : Math.max(0.1, hsl.l * 0.9));
      })()
    };
  }

  /* ------------------------------------------------------------- environment */
  /** Photo-studio environment for reflections: dark-to-light walls, long overhead light strips
   *  (they draw the highlight lines along car bodies), side softboxes and a dark floor. */
  function makeEnv(renderer) {
    var scene = new THREE.Scene();
    function wall(w, h, x, y, z, ry, top, bottom) {
      var g = new THREE.PlaneGeometry(w, h, 1, 8);
      var col = [], pos = g.attributes.position, ct = new THREE.Color(top), cb = new THREE.Color(bottom), c = new THREE.Color();
      for (var i = 0; i < pos.count; i++) { var k = (pos.getY(i) / h) + 0.5; c.copy(cb).lerp(ct, k); col.push(c.r, c.g, c.b); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
    }
    wall(24, 10, 0, 4, -12, 0, 0x8e959f, 0x2a2d32);
    wall(24, 10, 0, 4, 12, Math.PI, 0x858c96, 0x282b30);
    wall(24, 10, -12, 4, 0, Math.PI / 2, 0x8e959f, 0x2a2d32);
    wall(24, 10, 12, 4, 0, -Math.PI / 2, 0x7c838d, 0x282b30);
    var ceil = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshBasicMaterial({ color: 0x9299a3, side: THREE.DoubleSide }));   // bright ceiling bank: polished metal reflects light, not black
    ceil.rotation.x = Math.PI / 2; ceil.position.y = 9; scene.add(ceil);
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshBasicMaterial({ color: 0x24262a, side: THREE.DoubleSide }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -1; scene.add(floor);
    function light(w, h, x, y, z, intensity, look) {
      var m = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
      m.color.setScalar(intensity);
      var b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      b.position.set(x, y, z);
      if (look) b.lookAt(look[0], look[1], look[2]); else b.rotation.x = Math.PI / 2;
      scene.add(b);
    }
    light(16, 0.8, 0, 8.6, -3.2, 6);          // three long ceiling strips along the car
    light(16, 0.9, 0, 8.8, 0, 7);
    light(16, 0.8, 0, 8.6, 3.2, 6);
    light(5, 3.2, -11, 4.2, 4, 3.6, [0, 1, 0]);  // left softbox
    light(5, 3.2, 11, 3.8, -5, 3, [0, 1, 0]);  // right softbox
    light(6, 2.4, 3, 3.5, 11.5, 2.6, [0, 1, 0]); // front panel
    light(3, 5, -6, 3.5, -11.5, 2, [0, 1, 0]); // rear kicker
    var pm = new THREE.PMREMGenerator(renderer);
    var tex = pm.fromScene(scene, 0.03).texture;
    pm.dispose();
    scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return tex;
  }

  /* ------------------------------------------------------ graphics quality */
  /** 'high' = ambient occlusion + MSAA post pipeline (desktop); 'low' = direct render (phones, weak GPUs).
   *  Override with localStorage stu.gfx = "high" | "low". */
  E.quality = function () {
    var forced = S.store.get('gfx', 'auto');
    if (forced === 'high' || forced === 'low') return forced;
    try {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return 'low';
      if (Math.min(screen.width, screen.height) < 700) return 'low';
    } catch (e) { /* */ }
    return 'high';
  };

  /* -------------------------------------------------------------- renderers */
  function makeRenderer(preserve) {
    var r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!preserve, powerPreference: 'high-performance' });
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r._env = makeEnv(r);
    r._post = null;
    return r;
  }
  var liveRenderer = null, snapRenderer = null;
  function getLive() { if (!liveRenderer) liveRenderer = makeRenderer(false); return liveRenderer; }
  function getSnap() { if (!snapRenderer) { snapRenderer = makeRenderer(true); snapRenderer.setPixelRatio(1); } return snapRenderer; }

  /* ------------------------------------------------------- post-processing
   * beauty (MSAA, half-float) + normal/depth pre-pass → SSAO (half res) → depth-aware blur → composite to screen.
   * Tone mapping happens in the materials (r147), the composite only converts linear → sRGB. */
  var FSQ_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  var AO_FS = [
    '#include <packing>',
    'uniform sampler2D tNormal; uniform sampler2D tDepth; uniform vec3 kernel[16];',
    'uniform mat4 proj; uniform mat4 projInv; uniform float near; uniform float far; uniform float radius; uniform vec2 res;',
    'varying vec2 vUv;',
    'float vz(vec2 uv){ return perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far); }',
    'vec3 vpos(vec2 uv, float z){ float d = viewZToPerspectiveDepth(z, near, far); float w = proj[2][3] * z + proj[3][3];',
    '  vec4 c = vec4((vec3(uv, d) - 0.5) * 2.0, 1.0) * w; return (projInv * c).xyz; }',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
    'void main(){',
    '  float d0 = texture2D(tDepth, vUv).x;',
    '  if (d0 >= 0.9999) { gl_FragColor = vec4(1.0); return; }',
    '  float z = vz(vUv); vec3 P = vpos(vUv, z);',
    '  vec3 N = normalize(texture2D(tNormal, vUv).xyz * 2.0 - 1.0);',
    '  float a = hash(gl_FragCoord.xy) * 6.2831853;',
    '  vec3 rnd = vec3(cos(a), sin(a), 0.0);',
    '  vec3 T = normalize(rnd - N * dot(rnd, N)); vec3 B = cross(N, T); mat3 TBN = mat3(T, B, N);',
    '  float occ = 0.0;',
    '  for (int i = 0; i < 16; i++) {',
    '    vec3 sp = P + TBN * kernel[i] * radius;',
    '    vec4 o = proj * vec4(sp, 1.0); vec2 uv = o.xy / o.w * 0.5 + 0.5;',
    '    float sz = vz(uv);',
    '    float range = smoothstep(0.0, 1.0, radius / max(abs(z - sz), 1e-4));',
    '    occ += step(sp.z + radius * 0.05 + abs(z) * 0.004, sz) * range;',
    '  }',
    '  float ao = 1.0 - occ / 16.0;',
    '  ao = mix(ao, 1.0, smoothstep(radius * 50.0, radius * 110.0, -z));   // no AO far away (grazing-angle noise)',
    '  gl_FragColor = vec4(vec3(ao), 1.0);',
    '}'
  ].join('\n');
  var BLUR_FS = [
    '#include <packing>',
    'uniform sampler2D tAO; uniform sampler2D tDepth; uniform vec2 texel; uniform float near; uniform float far; uniform float radius;',
    'varying vec2 vUv;',
    'float vz(vec2 uv){ return perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far); }',
    'void main(){',
    '  float z = vz(vUv); float sum = 0.0; float wsum = 0.0;',
    '  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {',
    '    vec2 uv = vUv + vec2(float(x), float(y)) * texel;',
    '    float w = 1.0 - smoothstep(0.0, radius * 0.6, abs(vz(uv) - z));',
    '    sum += texture2D(tAO, uv).r * w; wsum += w;',
    '  }',
    '  gl_FragColor = vec4(vec3(wsum > 0.0 ? sum / wsum : 1.0), 1.0);',
    '}'
  ].join('\n');
  var COMP_FS = [
    'uniform sampler2D tAO; uniform float aoStrength; uniform float vignette;',
    'varying vec2 vUv;',
    'void main(){',
    '  float ao = texture2D(tAO, vUv).r; ao = mix(1.0, ao, aoStrength);',
    '  vec2 q = vUv - 0.5; float v = 1.0 - vignette * dot(q, q);',
    '  gl_FragColor = vec4(vec3(ao * v), 1.0);',
    '}'
  ].join('\n');

  /** Ambient occlusion: the scene is rendered normally to the canvas (identical colours / blending / MSAA),
   *  then a half-resolution normal+depth pre-pass feeds an SSAO pass whose result is multiplied on top. */
  function Post(renderer) {
    this.ok = renderer.capabilities.isWebGL2;
    if (!this.ok) return;
    this.renderer = renderer;
    this.w = 0; this.h = 0;
    this.normalMat = new THREE.MeshNormalMaterial();
    var kernel = [], seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    for (var i = 0; i < 16; i++) {
      var v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 0.9 + 0.1).normalize();
      var sc = i / 16; sc = 0.1 + 0.9 * sc * sc;
      kernel.push(v.multiplyScalar(sc * (0.4 + 0.6 * rnd())));
    }
    var geo = new THREE.PlaneGeometry(2, 2);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    function quad(fs, uniforms, extra) {
      var m = new THREE.ShaderMaterial(Object.assign({ vertexShader: FSQ_VS, fragmentShader: fs, uniforms: uniforms, depthTest: false, depthWrite: false, toneMapped: false }, extra || {}));
      var q = new THREE.Mesh(geo, m); q.frustumCulled = false; return q;
    }
    this.aoQuad = quad(AO_FS, { tNormal: { value: null }, tDepth: { value: null }, kernel: { value: kernel }, proj: { value: new THREE.Matrix4() }, projInv: { value: new THREE.Matrix4() },
      near: { value: 0.03 }, far: { value: 120 }, radius: { value: 0.1 }, res: { value: new THREE.Vector2() } });
    this.blurQuad = quad(BLUR_FS, { tAO: { value: null }, tDepth: { value: null }, texel: { value: new THREE.Vector2() }, near: { value: 0.03 }, far: { value: 120 }, radius: { value: 0.1 } });
    this.compQuad = quad(COMP_FS, { tAO: { value: null }, aoStrength: { value: 0.9 }, vignette: { value: 0.3 } }, { blending: THREE.MultiplyBlending, transparent: true });
  }
  Post.prototype.setSize = function (w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    ['rtNormal', 'rtAO', 'rtBlur'].forEach(function (k) { if (this[k]) this[k].dispose(); }, this);
    var hw = Math.max(2, Math.round(w / 2)), hh = Math.max(2, Math.round(h / 2));
    this.rtNormal = new THREE.WebGLRenderTarget(hw, hh, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.rtNormal.depthTexture = new THREE.DepthTexture(hw, hh);
    this.rtNormal.depthTexture.type = THREE.UnsignedIntType;
    this.rtAO = new THREE.WebGLRenderTarget(hw, hh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rtBlur = new THREE.WebGLRenderTarget(hw, hh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.aoQuad.material.uniforms.res.value.set(hw, hh);
    this.blurQuad.material.uniforms.texel.value.set(1 / hw, 1 / hh);
  };
  Post.prototype.render = function (scene, camera, focusDist) {
    var r = this.renderer, size = r.getDrawingBufferSize(new THREE.Vector2());
    this.setSize(size.x, size.y);
    // 1) beauty straight to the canvas
    r.setRenderTarget(null); r.render(scene, camera);
    // 2) normals + depth of opaque geometry only
    var hidden = [], bg = scene.background, fog = scene.fog;
    scene.traverse(function (o) {
      if (!o.visible) return;
      var m = o.material;
      var skip = o.isLine || o.isPoints || o.isSprite || (o.isMesh && (o.userData.noShadow || (m && !Array.isArray(m) && (m.transparent || m.opacity < 1 || m.isMeshBasicMaterial))));
      if (skip) { o.visible = false; hidden.push(o); }
    });
    scene.background = null; scene.fog = null; scene.overrideMaterial = this.normalMat;
    var sh = r.shadowMap.autoUpdate, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), ac = r.autoClear;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.rtNormal); r.setClearColor(0x8080ff, 1); r.clear(); r.render(scene, camera);
    r.shadowMap.autoUpdate = sh; r.setClearColor(cc, ca);
    scene.overrideMaterial = null; scene.background = bg; scene.fog = fog;
    hidden.forEach(function (o) { o.visible = true; });
    // 3) AO + blur
    var radius = Math.max(0.012, Math.min(0.4, (focusDist || 3) * 0.05));
    var u = this.aoQuad.material.uniforms;
    u.tNormal.value = this.rtNormal.texture; u.tDepth.value = this.rtNormal.depthTexture;
    u.proj.value.copy(camera.projectionMatrix); u.projInv.value.copy(camera.projectionMatrixInverse);
    u.near.value = camera.near; u.far.value = camera.far; u.radius.value = radius;
    r.setRenderTarget(this.rtAO); r.render(this.aoQuad, this.cam);
    var b = this.blurQuad.material.uniforms;
    b.tAO.value = this.rtAO.texture; b.tDepth.value = this.rtNormal.depthTexture; b.near.value = camera.near; b.far.value = camera.far; b.radius.value = radius;
    r.setRenderTarget(this.rtBlur); r.render(this.blurQuad, this.cam);
    // 4) multiply onto the canvas
    this.compQuad.material.uniforms.tAO.value = this.rtBlur.texture;
    r.setRenderTarget(null); r.autoClear = false; r.render(this.compQuad, this.cam); r.autoClear = ac;
  };

  /** Render one frame with the best pipeline available for this device. */
  function renderFrame(renderer, scene, camera, focusDist) {
    if (E.quality() === 'high') {
      if (!renderer._post) renderer._post = new Post(renderer);
      if (renderer._post.ok) {
        try { renderer._post.render(scene, camera, focusDist); return; }
        catch (e) { console.warn('3D post-processing disabled', e); renderer._post.ok = false; renderer.setRenderTarget(null); }
      }
    }
    renderer.render(scene, camera);
  }
  E.renderFrame = renderFrame;

  /* -------------------------------------------------------------- world */
  var bgCache = {};
  function backdrop(col) {
    var key = col.bg.getHexString();
    if (bgCache[key]) return bgCache[key];
    var c = document.createElement('canvas'); c.width = 4; c.height = 256;
    var x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    var top = col.bg.clone().multiplyScalar(0.72), mid = col.bg.clone();
    g.addColorStop(0, '#' + top.getHexString()); g.addColorStop(0.55, '#' + mid.getHexString()); g.addColorStop(1, '#' + mid.getHexString());
    x.fillStyle = g; x.fillRect(0, 0, 4, 256);
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.userData = { keep: true };
    bgCache[key] = t;
    return t;
  }
  var floorMats = {};
  function floorMaterial(col) {
    var key = col.floor.getHexString();
    if (floorMats[key]) return floorMats[key];
    var m = new THREE.MeshStandardMaterial({ color: col.floor, roughness: 0.8, metalness: 0.0, envMapIntensity: 0.5 });
    m.userData.shared = true;
    if (K.M && K.M.detail) K.M.detail(m, { pattern: 'floor', space: 'world', scale: 1, bump: 0.6, rough: 0.05, color: 0.035 });
    floorMats[key] = m;
    return m;
  }

  function buildWorld(def, ctx, renderer) {
    var col = themeColors();
    var scene = new THREE.Scene();
    scene.background = col.bg;   // uniform backdrop: the fogged floor meets it without a visible horizon
    scene.environment = renderer._env;
    // fog is mixed after tone mapping / sRGB encoding in three r147 → give it the display-space colour so it meets the backdrop seamlessly
    scene.fog = new THREE.Fog(col.bg.clone().convertLinearToSRGB(), 16, 34);

    var hemi = new THREE.HemisphereLight(0xdfe8ff, 0x3a3a40, 0.08);
    scene.add(hemi);
    var key = new THREE.DirectionalLight(0xfff4e6, 2.3);
    var sz = def.shadow || 3;
    key.position.set(sz * 1.2, sz * 3, sz * 1.6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -sz; key.shadow.camera.right = sz;
    key.shadow.camera.top = sz; key.shadow.camera.bottom = -sz;
    key.shadow.camera.near = 0.1; key.shadow.camera.far = sz * 10;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 3;
    var tgt = v3((def.camera && def.camera.target) || [0, 0, 0]);
    key.target.position.copy(tgt);
    key.position.add(tgt);
    scene.add(key); scene.add(key.target);
    var fill = new THREE.DirectionalLight(0xc8d8ff, 0.3);
    fill.position.set(-5, 3, -4);
    scene.add(fill);
    var rim = new THREE.DirectionalLight(0xffffff, 0.55);
    rim.position.set(-3, 4, -6).add(tgt); rim.target.position.copy(tgt);
    scene.add(rim); scene.add(rim.target);

    if (def.ground !== false) {
      var g = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), floorMaterial(col));
      g.rotation.x = -Math.PI / 2;
      g.receiveShadow = true;
      g.name = 'ground';
      scene.add(g);
    }

    var inst = def.build(ctx, K) || {};
    if (!inst.root) inst.root = new THREE.Group();
    inst.root.traverse(function (o) {
      if (o.isMesh) {
        if (o.userData.noShadow) return;
        o.castShadow = true; o.receiveShadow = true;
      }
    });
    scene.add(inst.root);
    return { scene: scene, inst: inst, key: key };
  }

  function disposeTree(obj) {
    obj.traverse(function (o) {
      if (o.geometry && !(o.geometry.userData && o.geometry.userData.shared)) o.geometry.dispose();
      if (o.material) {
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(function (m) {
          if (m.userData && m.userData.shared) return;
          if (m.map && !m.userData.keepMap && !(m.map.userData && m.map.userData.keep)) m.map.dispose();
          m.dispose();
        });
      }
    });
  }

  function makeCtx(vehicle) {
    K.vehicle = vehicle;   // lets shared parts (e.g. K.P.wheel) pick the selected car's model
    return { t: S.t, vehicle: vehicle, lang: S.lang };
  }
  /** Make sure the selected vehicle's car model is loaded before a scene is built. */
  E.ensureAssets = function (vehicle, cb) { if (K.ensureCar) K.ensureCar(vehicle, cb); else cb(); };

  /* ---------------------------------------------------------------- viewer */
  var activeViewers = [];

  function Viewer(box, id, opts) {
    this.box = box;
    this.stage = box.querySelector('.stage');
    this.id = id;
    this.def = S.scenes[id];
    this.opts = opts || {};
    this.rate = 1;
    this.paused = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) && !this.opts.forceMotion;
    this.time = this.paused ? (this.def.thumbT != null ? this.def.thumbT : (this.def.duration || 6) * 0.5) : 0;
    this.userCam = false;
    this.visible = true;
  }

  Viewer.prototype.mount = function (vehicle) {
    var self = this, def = this.def;
    // only one live viewer at a time shares the live renderer
    activeViewers.slice().forEach(function (v) { if (v !== self) v.destroy(); });
    activeViewers = [this];

    var renderer = this.renderer = getLive();
    this.stage.innerHTML = '';
    this.stage.classList.add('stage3d');
    this.stage.appendChild(renderer.domElement);
    renderer.domElement.className = 'gl';
    this.overlay = document.createElement('div');
    this.overlay.className = 'ov3d';
    this.stage.appendChild(this.overlay);
    this.capBox = document.createElement('div');
    this.capBox.className = 'cap3d';
    this.overlay.appendChild(this.capBox);
    if (!this.opts.noHint) {
      var hint = document.createElement('div');
      hint.className = 'hint3d';
      hint.textContent = S.ui('drag3d');
      this.overlay.appendChild(hint);
      setTimeout(function () { hint.classList.add('fade'); }, 3500);
    }

    var w = buildWorld(def, makeCtx(vehicle), renderer);
    this.world = w;
    var cam = def.camera || {};
    this.camera = new THREE.PerspectiveCamera(cam.fov || 35, 1.6, 0.03, 120);
    this.home = { pos: v3(cam.pos || [4, 2.5, 5]), target: v3(cam.target || [0, 0.5, 0]) };
    this.target = this.home.target.clone();
    this.setSpherical(this.home.pos, this.home.target);

    // labels
    this.labelEls = (w.inst.labels || []).map(function (l) {
      var el = document.createElement('div');
      el.className = 'l3d' + (l.level ? ' ' + l.level : '');
      el.textContent = S.t(l.text);
      self.overlay.appendChild(el);
      return el;
    });
    this.capEls = (w.inst.captions || []).map(function (c) {
      var el = document.createElement('div');
      el.className = 'c3d' + (c.level ? ' ' + c.level : '');
      el.textContent = S.t(c.text);
      self.capBox.appendChild(el);
      return el;
    });

    this.bindControls();
    this.resize();
    if (window.ResizeObserver) {
      this.ro = new ResizeObserver(function () { self.resize(); });
      this.ro.observe(this.stage);
    }
    if (window.IntersectionObserver) {
      this.io = new IntersectionObserver(function (es) { self.visible = es[0].isIntersecting; });
      this.io.observe(this.stage);
    }
    this.last = performance.now();
    var loop = function (now) {
      if (self.dead) return;
      self.raf = requestAnimationFrame(loop);
      var dt = Math.min(0.1, (now - self.last) / 1000);
      self.last = now;
      if (!self.paused) self.time += dt * self.rate;
      if (self.visible || self.firstFrame !== true) { self.frame(dt); self.firstFrame = true; }
    };
    this.raf = requestAnimationFrame(loop);
  };

  Viewer.prototype.setSpherical = function (pos, target) {
    var off = pos.clone().sub(target);
    this.sph = new THREE.Spherical().setFromVector3(off);
    this.target = target.clone();
  };

  Viewer.prototype.applyCamera = function () {
    var p = new THREE.Vector3().setFromSpherical(this.sph).add(this.target);
    this.camera.position.copy(p);
    this.camera.lookAt(this.target);
  };

  Viewer.prototype.frame = function (dt) {
    var def = this.def, inst = this.world.inst;
    var D = def.duration || 6;
    var t = ((this.time % D) + D) % D;
    if (inst.update) inst.update(t, dt);
    if (!this.userCam && inst.cameraPath) {
      var cp = inst.cameraPath(t);
      if (cp) this.setSpherical(v3(cp.pos), v3(cp.target));
    }
    this.applyCamera();
    renderFrame(this.renderer, this.world.scene, this.camera, this.sph.radius);
    this.updateOverlay(t);
  };

  function visibleAt(show, t) {
    if (!show) return true;
    if (typeof show === 'function') return !!show(t);
    return t >= show[0] && t < show[1];
  }

  Viewer.prototype.updateOverlay = function (t) {
    var self = this, inst = this.world.inst;
    var rect = { w: this.stage.clientWidth, h: this.stage.clientHeight };
    var tmp = new THREE.Vector3();
    (inst.labels || []).forEach(function (l, i) {
      var el = self.labelEls[i];
      var on = visibleAt(l.show, t);
      if (on) {
        if (typeof l.at === 'function') { var a = l.at(t); if (a && a.isVector3) tmp.copy(a); else if (a) tmp.set(a[0], a[1], a[2]); }
        else if (l.at && l.at.isObject3D) l.at.getWorldPosition(tmp);
        else if (l.at && l.at.isVector3) tmp.copy(l.at);
        else tmp.set(l.at[0], l.at[1], l.at[2]);
        tmp.project(self.camera);
        if (tmp.z > 1 || tmp.z < -1) on = false;
        el.style.transform = 'translate(' + ((tmp.x + 1) / 2 * rect.w).toFixed(1) + 'px,' + ((1 - tmp.y) / 2 * rect.h).toFixed(1) + 'px) translate(-50%,-100%)';
      }
      el.classList.toggle('on', on);
    });
    (inst.captions || []).forEach(function (c, i) {
      self.capEls[i].classList.toggle('on', visibleAt(c.show, t));
    });
  };

  Viewer.prototype.resize = function () {
    var w = this.stage.clientWidth || 480, h = this.stage.clientHeight || 300;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    // keep the framing comparable on narrow screens
    this.camera.fov = (this.def.camera && this.def.camera.fov || 35) * (w / h < 1.3 ? 1.25 : 1);
    this.camera.updateProjectionMatrix();
  };

  Viewer.prototype.bindControls = function () {
    var self = this, el = this.renderer.domElement;
    var pts = {}, lastDist = 0;
    var minR = (this.def.zoom && this.def.zoom[0]) || this.sph.radius * 0.35;
    var maxR = (this.def.zoom && this.def.zoom[1]) || this.sph.radius * 2.2;
    this._down = function (e) {
      pts[e.pointerId] = { x: e.clientX, y: e.clientY, type: e.pointerType };
      if (el.setPointerCapture) try { el.setPointerCapture(e.pointerId); } catch (x) { /* */ }
    };
    this._move = function (e) {
      var p = pts[e.pointerId];
      if (!p) return;
      var ids = Object.keys(pts);
      if (ids.length === 2) {
        var a = pts[ids[0]], b = pts[ids[1]];
        p.x = e.clientX; p.y = e.clientY;
        var d = Math.hypot(a.x - b.x, a.y - b.y);
        if (lastDist) { self.sph.radius = T.clamp(self.sph.radius * lastDist / d, minR, maxR); self.userCam = true; }
        lastDist = d;
        return;
      }
      var dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      self.sph.theta -= dx * 0.008;
      if (p.type === 'mouse' || Math.abs(dy) > Math.abs(dx)) self.sph.phi = T.clamp(self.sph.phi - dy * 0.006, 0.12, 1.52);
      self.userCam = true;
      if (self.paused) self.frame(0);
    };
    this._up = function (e) { delete pts[e.pointerId]; lastDist = 0; };
    this._wheel = function (e) {
      e.preventDefault();
      self.sph.radius = T.clamp(self.sph.radius * (e.deltaY > 0 ? 1.1 : 0.9), minR, maxR);
      self.userCam = true;
      if (self.paused) self.frame(0);
    };
    this._dbl = function () { self.resetView(); };
    el.addEventListener('pointerdown', this._down);
    el.addEventListener('pointermove', this._move);
    el.addEventListener('pointerup', this._up);
    el.addEventListener('pointercancel', this._up);
    el.addEventListener('wheel', this._wheel, { passive: false });
    el.addEventListener('dblclick', this._dbl);
  };

  Viewer.prototype.resetView = function () {
    if (!this.world) return;   // model still loading
    this.userCam = false;
    this.setSpherical(this.home.pos, this.home.target);
    if (this.paused) this.frame(0);
  };
  Viewer.prototype.togglePause = function () { this.paused = !this.paused; return this.paused; };
  Viewer.prototype.toggleSlow = function () { this.rate = this.rate === 1 ? 0.35 : 1; return this.rate !== 1; };
  Viewer.prototype.replay = function () { this.time = 0; this.paused = false; };

  Viewer.prototype.destroy = function () {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this.raf);
    if (this.ro) this.ro.disconnect();
    if (this.io) this.io.disconnect();
    var el = this.renderer && this.renderer.domElement;
    if (el) {
      el.removeEventListener('pointerdown', this._down);
      el.removeEventListener('pointermove', this._move);
      el.removeEventListener('pointerup', this._up);
      el.removeEventListener('pointercancel', this._up);
      el.removeEventListener('wheel', this._wheel);
      el.removeEventListener('dblclick', this._dbl);
      if (el.parentNode) el.parentNode.removeChild(el);
    }
    if (this.world) {
      if (this.world.inst.dispose) try { this.world.inst.dispose(); } catch (e) { /* */ }
      disposeTree(this.world.scene);
    }
    var i = activeViewers.indexOf(this);
    if (i >= 0) activeViewers.splice(i, 1);
  };

  E.Viewer = Viewer;
  E.mount = function (box, id, vehicle, opts) {
    var v = new Viewer(box, id, opts);
    E.ensureAssets(vehicle, function () { if (!v.dead) v.mount(vehicle); });
    return v;
  };
  E.destroyAll = function () { activeViewers.slice().forEach(function (v) { v.destroy(); }); };

  /* -------------------------------------------------------------- snapshots */
  var snapCache = {};
  var snapQueue = [];
  var snapBusy = false;
  /** Render a still image of a scene (for thumbnails). Returns a data URL. */
  E.snapshot = function (id, vehicle, w, h, t) {
    var def = S.scenes[id];
    var r = getSnap();
    r.setSize(w, h, false);
    var world = buildWorld(def, makeCtx(vehicle), r);
    var cam = def.camera || {};
    var camera = new THREE.PerspectiveCamera(cam.fov || 35, w / h, 0.03, 120);
    var tt = t != null ? t : (def.thumbT != null ? def.thumbT : (def.duration || 6) * 0.5);
    if (world.inst.update) world.inst.update(tt, 0);
    var cp = world.inst.cameraPath ? world.inst.cameraPath(tt) : null;
    camera.position.copy(v3((cp && cp.pos) || cam.pos || [4, 2.5, 5]));
    camera.lookAt(v3((cp && cp.target) || cam.target || [0, 0.5, 0]));
    renderFrame(r, world.scene, camera, camera.position.distanceTo(v3((cp && cp.target) || cam.target || [0, 0.5, 0])));
    var url = r.domElement.toDataURL('image/jpeg', 0.86);
    if (world.inst.dispose) try { world.inst.dispose(); } catch (e) { /* */ }
    disposeTree(world.scene);
    return url;
  };

  /** Queue a thumbnail into an <img> (rendered one by one so the UI stays responsive). */
  E.thumb = function (img, id, vehicle) {
    var key = id + '|' + vehicle + '|' + cssVar('--a-bg', '') + '|' + S.lang;
    if (snapCache[key]) { img.src = snapCache[key]; return; }
    snapQueue.push({ img: img, id: id, vehicle: vehicle, key: key });
    pump();
  };
  function pump() {
    if (snapBusy || !snapQueue.length) return;
    snapBusy = true;
    setTimeout(function () {
      var job = snapQueue.shift();
      if (!job) { snapBusy = false; return; }
      E.ensureAssets(job.vehicle, function () {
        try {
          if (!snapCache[job.key]) snapCache[job.key] = E.snapshot(job.id, job.vehicle, 480, 270);
          if (job.img.isConnected) job.img.src = snapCache[job.key];
        } catch (e) { console.error('thumbnail ' + job.id, e); }
        snapBusy = false;
        pump();
      });
    }, 16);
  }
  E.clearThumbQueue = function () { snapQueue.length = 0; };
})(window.STU);
