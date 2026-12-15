/* Runs inside a browser page (three.js + FBXLoader loaded). Converts one car of the
 * "Generic passenger car pack" (Comrade1280, CC-BY 4.0) into STUMechanic's compact asset format:
 * canonical frame (metres, front = +X, up = +Y, ground y = 0), indexed + quantised geometry,
 * recoloured / downscaled textures as data URLs. Called from build.js. */
window.convertCar = async function (root, cfg, texDir) {
  const V3 = THREE.Vector3;
  const body = root.children.find(o => o.name === cfg.body);
  const bc = new THREE.Box3().setFromObject(body).getCenter(new V3());
  const wheels = root.children.filter(o => /^Wheel/.test(o.name) && new THREE.Box3().setFromObject(o).getCenter(new V3()).distanceTo(bc) < 3200);
  const wc = wheels.map(w => new THREE.Box3().setFromObject(w).getCenter(new V3()));
  // pair wheels into axles (closest partner), forward axis from axle midpoints
  const used = {}, axles = [];
  wc.forEach((c, i) => { if (used[i]) return; let best = -1, bd = 1e9; wc.forEach((d, j) => { if (j !== i && !used[j] && c.distanceTo(d) < bd) { bd = c.distanceTo(d); best = j; } }); used[i] = used[best] = 1; axles.push({ mid: c.clone().add(wc[best]).multiplyScalar(0.5), idx: [i, best] }); });
  let f = axles[1].mid.clone().sub(axles[0].mid); f.y = 0; f.normalize(); if (cfg.flip) f.negate();
  const ang = Math.atan2(f.z, f.x);
  const ground = Math.min.apply(null, wheels.map(w => new THREE.Box3().setFromObject(w).min.y));
  const centre = axles[0].mid.clone().add(axles[1].mid).multiplyScalar(0.5);
  const M = new THREE.Matrix4().makeScale(0.001, 0.001, 0.001)
    .multiply(new THREE.Matrix4().makeRotationY(ang))
    .multiply(new THREE.Matrix4().makeTranslation(-centre.x, -ground, -centre.z));
  function bake(mesh) {
    const g = mesh.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(M, mesh.matrixWorld));
    g.computeBoundingBox(); return g;
  }
  const bg = bake(body);
  // re-centre x on the body's length
  const xmid = (bg.boundingBox.min.x + bg.boundingBox.max.x) / 2;
  bg.translate(-xmid, 0, 0); bg.computeBoundingBox();
  const wpos = wc.map(c => { const p = c.clone().applyMatrix4(M); p.x -= xmid; return p; });
  // body width without mirrors: 98.5th percentile of |z|
  const P = bg.attributes.position, zs = []; for (let i = 0; i < P.count; i++) zs.push(Math.abs(P.getZ(i))); zs.sort((a, b) => a - b);
  const halfW = zs[Math.floor(zs.length * 0.985)];
  const L = bg.boundingBox.max.x - bg.boundingBox.min.x, H = bg.boundingBox.max.y;
  let sill = 1e9; for (let i = 0; i < P.count; i++) { if (Math.abs(P.getX(i)) < 0.2 * L && Math.abs(P.getZ(i)) > 0.8 * halfW) sill = Math.min(sill, P.getY(i)); }

  // ---- classify triangles: 0 paint/body, 1 glass, 2..5 lamps (hlR hlL tlR tlL by x / z sign), 6 other optics, 7 panel (blanked glass)
  const matNames = body.material.map(m => m.name);
  const N = bg.attributes.normal, UV = bg.attributes.uv, triClass = new Uint8Array(P.count / 3);
  bg.groups.forEach(gr => {
    const name = matNames[gr.materialIndex];
    for (let t = gr.start / 3; t < (gr.start + gr.count) / 3; t++) {
      const cx = (P.getX(t * 3) + P.getX(t * 3 + 1) + P.getX(t * 3 + 2)) / 3, cz = (P.getZ(t * 3) + P.getZ(t * 3 + 1) + P.getZ(t * 3 + 2)) / 3;
      const cy = (P.getY(t * 3) + P.getY(t * 3 + 1) + P.getY(t * 3 + 2)) / 3;
      const nx = (N.getX(t * 3) + N.getX(t * 3 + 1) + N.getX(t * 3 + 2)) / 3, nz = (N.getZ(t * 3) + N.getZ(t * 3 + 1) + N.getZ(t * 3 + 2)) / 3;
      let c = 0;
      if (name === 'Glass') { c = 1; if (cfg.blankGlass && cfg.blankGlass(cx / L, cy / H, cz / halfW, nx, nz)) c = 7; }
      else if (name === 'Optics') {
        const front = cx > 0, side = Math.abs(cz) > 0.25 * halfW;
        c = !side ? 6 : (front ? (cz > 0 ? 2 : 3) : (cz > 0 ? 4 : 5));
        if (Math.abs(cx) < 0.3 * L) c = 6;
      }
      triClass[t] = c;
    }
  });
  function pack(geo, classes) {
    // dedupe + quantise; returns {pos,nrm,uv,idx base64, bbox, ranges}
    const p = geo.attributes.position, n = geo.attributes.normal, u = geo.attributes.uv; geo.computeBoundingBox();
    const bb = geo.boundingBox, sz = bb.getSize(new V3());
    const map = new Map(), pos = [], nrm = [], uv = [], byClass = {};
    for (let i = 0; i < p.count; i++) {
      const q = [Math.round((p.getX(i) - bb.min.x) / sz.x * 65535), Math.round((p.getY(i) - bb.min.y) / sz.y * 65535), Math.round((p.getZ(i) - bb.min.z) / sz.z * 65535),
        Math.round(n.getX(i) * 127), Math.round(n.getY(i) * 127), Math.round(n.getZ(i) * 127),
        Math.round(Math.min(1, Math.max(0, u.getX(i))) * 65535), Math.round(Math.min(1, Math.max(0, u.getY(i))) * 65535)];
      const k = q.join(',');
      let id = map.get(k);
      if (id === undefined) { id = pos.length / 3; map.set(k, id); pos.push(q[0], q[1], q[2]); nrm.push(q[3], q[4], q[5], 0); uv.push(q[6], q[7]); }
      const c = classes ? classes[Math.floor(i / 3)] : 0;
      (byClass[c] = byClass[c] || []).push(id);
    }
    const idx = [], ranges = {};
    Object.keys(byClass).sort().forEach(c => { ranges[c] = [idx.length, byClass[c].length]; Array.prototype.push.apply(idx, byClass[c]); });
    const b64 = ta => { const b = new Uint8Array(ta.buffer); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
    return { n: pos.length / 3, pos: b64(new Uint16Array(pos)), nrm: b64(new Int8Array(nrm)), uv: b64(new Uint16Array(uv)), idx: b64(pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)),
      idx32: pos.length / 3 > 65535, min: bb.min.toArray().map(v => +v.toFixed(5)), size: sz.toArray().map(v => +v.toFixed(5)), ranges: ranges, tris: idx.length / 3 };
  }
  const bodyPack = pack(bg, triClass);
  // wheel: instance on the +Z side, front axle
  let wi = 0, bestScore = -1e9; wpos.forEach((p, i) => { const s = p.z * 10 + p.x; if (p.z > 0 && s > bestScore) { bestScore = s; wi = i; } });
  const wg = bake(wheels[wi]); wg.translate(-xmid, 0, 0); wg.translate(-wpos[wi].x, -wpos[wi].y, -wpos[wi].z); wg.computeBoundingBox();
  const wsz = wg.boundingBox.getSize(new V3());
  const wheelPack = pack(wg, null);

  // ---- textures
  const loadImg = src => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('img ' + src)); im.src = 'file://' + texDir + src; });
  function pixels(im, size) { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, size, size); return { c, x, d: x.getImageData(0, 0, size, size) }; }
  async function texSet(diffuse, gloss, metal, size, ormSize, paint) {
    const A = pixels(await loadImg(diffuse), size), G = pixels(await loadImg(gloss), size), Mt = pixels(await loadImg(metal), size);
    const a = A.d.data, g = G.d.data, m = Mt.d.data, orm = new ImageData(size, size), o = orm.data;
    // the pack's PNGs are tagged gamma 1.0, so the browser converts them to sRGB on decode – right for the colour map,
    // but the gloss / metal maps are data: convert them back to their raw (linear) values
    const LUT = new Uint8Array(256); for (let v = 0; v < 256; v++) { const c = v / 255; LUT[v] = Math.round(255 * (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))); }
    for (let i = 0; i < g.length; i += 4) { g[i] = LUT[g[i]]; m[i] = LUT[m[i]]; }
    let lums = [];
    const gMin = paint ? (paint.glossMin || 215) : 0, gMax = paint ? (paint.glossMax || 240) : 0;
    if (paint) for (let i = 0; i < a.length; i += 16) { if (g[i] >= gMin && g[i] <= gMax && m[i] < 40) lums.push(0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]); }
    lums.sort((x, y) => x - y); const ref = lums.length ? Math.max(8, lums[Math.floor(lums.length * 0.72)]) : 1;
    let nPaint = 0;
    for (let i = 0; i < a.length; i += 4) {
      let rough = 255 - g[i], metalV = m[i], mask = 0;
      if (paint && g[i] >= gMin && g[i] <= gMax && m[i] < 40) {
        const lum = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2], sh = Math.min(1.12, Math.pow(lum / ref, paint.gamma || 1));
        a[i] = Math.min(255, paint.rgb[0] * sh); a[i + 1] = Math.min(255, paint.rgb[1] * sh); a[i + 2] = Math.min(255, paint.rgb[2] * sh);
        rough = 105; metalV = 110; mask = 255; nPaint++;
      }
      o[i] = mask; o[i + 1] = rough; o[i + 2] = metalV; o[i + 3] = 255;
    }
    A.x.putImageData(A.d, 0, 0);
    const oc = document.createElement('canvas'); oc.width = oc.height = size; oc.getContext('2d').putImageData(orm, 0, 0);
    const os = document.createElement('canvas'); os.width = os.height = ormSize; const ox = os.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(oc, 0, 0, ormSize, ormSize);
    return { map: A.c.toDataURL('image/jpeg', 0.86), orm: os.toDataURL('image/png'), paintShare: nPaint / (size * size) };
  }
  const bt = await texSet(cfg.tex, cfg.gloss, cfg.metal, 1024, 512, cfg.paint);
  const wt = await texSet(cfg.wheelTex + '_Diffuse.png', cfg.wheelTex + '_Glossiness.png', cfg.wheelTex + '_Metallic.png', 512, 256, null);
  return {
    info: { source: cfg.body, L: +L.toFixed(4), W: +(halfW * 2).toFixed(4), H: +H.toFixed(4), sill: +sill.toFixed(4), wheelR: +(Math.max(wsz.x, wsz.y) / 2).toFixed(4), wheelW: +wsz.z.toFixed(4),
      wheels: wpos.map(p => [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)]), bodyTris: bodyPack.tris, bodyVerts: bodyPack.n, wheelVerts: wheelPack.n, paintShare: +bt.paintShare.toFixed(3) },
    asset: { L: +L.toFixed(4), W: +(halfW * 2).toFixed(4), H: +H.toFixed(4), sill: +sill.toFixed(4), wheelR: +(Math.max(wsz.x, wsz.y) / 2).toFixed(4), wheelW: +wsz.z.toFixed(4),
      wheels: wpos.map(p => [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)]), paint: cfg.paint.rgb, body: bodyPack, wheel: wheelPack, tex: { body: bt.map, bodyOrm: bt.orm, wheel: wt.map, wheelOrm: wt.orm } }
  };
};
