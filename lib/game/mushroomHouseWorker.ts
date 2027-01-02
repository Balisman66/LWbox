'use client'

export interface MeshBufferData {
  position: Float32Array
  normal: Float32Array
  uv: Float32Array
  index: Uint32Array
}

export interface MushroomHouseBuffers {
  stem: MeshBufferData
  plinth: MeshBufferData
  cap: MeshBufferData
  gills: MeshBufferData
  spots: MeshBufferData
  stone: MeshBufferData
  wood: MeshBufferData
  glass: MeshBufferData
  metal: MeshBufferData
  terracotta: MeshBufferData
  foliage: MeshBufferData
  miniCaps: MeshBufferData
}

const WORKER_CODE = `
function hash(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

class Builder {
  constructor() {
    this.pos = [];
    this.norm = [];
    this.uv = [];
    this.idx = [];
  }
  get count() { return this.pos.length / 3; }
  addVertex(px, py, pz, nx, ny, nz, u, v) {
    const l = Math.hypot(nx, ny, nz) || 1;
    this.pos.push(px, py, pz);
    this.norm.push(nx / l, ny / l, nz / l);
    this.uv.push(u, v);
    return this.count - 1;
  }
  addTri(a, b, c) {
    this.idx.push(a, b, c);
  }
  addQuad(a, b, c, d) {
    this.idx.push(a, b, c, a, c, d);
  }
  // Box with optional transform (tx, ty, tz, rx, ry, rz)
  addBox(sx, sy, sz, tx, ty, tz, rx, ry, rz) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const cx = Math.cos(rx || 0), srx = Math.sin(rx || 0);
    const cy = Math.cos(ry || 0), sry = Math.sin(ry || 0);
    const cz = Math.cos(rz || 0), srz = Math.sin(rz || 0);
    const xform = (x, y, z, isDir) => {
      // Rz then Rx then Ry
      let x1 = x * cz - y * srz;
      let y1 = x * srz + y * cz;
      let z1 = z;
      let y2 = y1 * cx - z1 * srx;
      let z2 = y1 * srx + z1 * cx;
      let x2 = x1;
      let x3 = x2 * cy + z2 * sry;
      let z3 = -x2 * sry + z2 * cy;
      let y3 = y2;
      if (isDir) return [x3, y3, z3];
      return [x3 + tx, y3 + ty, z3 + tz];
    };
    const faces = [
      { n: [1, 0, 0], v: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]], u: sz, vv: sy },
      { n: [-1, 0, 0], v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]], u: sz, vv: sy },
      { n: [0, 1, 0], v: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]], u: sx, vv: sz },
      { n: [0, -1, 0], v: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]], u: sx, vv: sz },
      { n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]], u: sx, vv: sy },
      { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]], u: sx, vv: sy },
    ];
    for (const f of faces) {
      const rn = xform(f.n[0], f.n[1], f.n[2], true);
      const base = this.count;
      const uvs = [[0, 0], [f.u * 0.25, 0], [f.u * 0.25, f.vv * 0.25], [0, f.vv * 0.25]];
      for (let i = 0; i < 4; i++) {
        const rp = xform(f.v[i][0], f.v[i][1], f.v[i][2], false);
        this.addVertex(rp[0], rp[1], rp[2], rn[0], rn[1], rn[2], uvs[i][0], uvs[i][1]);
      }
      this.addQuad(base, base + 1, base + 2, base + 3);
    }
  }
  addCyl(rt, rb, h, segs, tx, ty, tz, rx, ry, rz, capTop, capBot) {
    const cx = Math.cos(rx || 0), srx = Math.sin(rx || 0);
    const cy = Math.cos(ry || 0), sry = Math.sin(ry || 0);
    const cz = Math.cos(rz || 0), srz = Math.sin(rz || 0);
    const xform = (x, y, z, isDir) => {
      let x1 = x * cz - y * srz;
      let y1 = x * srz + y * cz;
      let z1 = z;
      let y2 = y1 * cx - z1 * srx;
      let z2 = y1 * srx + z1 * cx;
      let x2 = x1;
      let x3 = x2 * cy + z2 * sry;
      let z3 = -x2 * sry + z2 * cy;
      let y3 = y2;
      if (isDir) return [x3, y3, z3];
      return [x3 + tx, y3 + ty, z3 + tz];
    };
    const hy = h * 0.5;
    const slope = (rb - rt) / (h || 1);
    const base = this.count;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const pn = xform(ca, slope, sa, true);
      const pt = xform(ca * rt, hy, sa * rt, false);
      const pb = xform(ca * rb, -hy, sa * rb, false);
      this.addVertex(pb[0], pb[1], pb[2], pn[0], pn[1], pn[2], i / segs, 0);
      this.addVertex(pt[0], pt[1], pt[2], pn[0], pn[1], pn[2], i / segs, 1);
    }
    for (let i = 0; i < segs; i++) {
      const i0 = base + i * 2;
      this.addQuad(i0, i0 + 2, i0 + 3, i0 + 1);
    }
    if (capTop !== false && rt > 0.001) {
      const tn = xform(0, 1, 0, true);
      const tc = xform(0, hy, 0, false);
      const ci = this.addVertex(tc[0], tc[1], tc[2], tn[0], tn[1], tn[2], 0.5, 0.5);
      const rim = this.count;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const p = xform(ca * rt, hy, sa * rt, false);
        this.addVertex(p[0], p[1], p[2], tn[0], tn[1], tn[2], ca * 0.5 + 0.5, sa * 0.5 + 0.5);
      }
      for (let i = 0; i < segs; i++) this.addTri(ci, rim + i + 1, rim + i);
    }
    if (capBot !== false && rb > 0.001) {
      const bn = xform(0, -1, 0, true);
      const bc = xform(0, -hy, 0, false);
      const ci = this.addVertex(bc[0], bc[1], bc[2], bn[0], bn[1], bn[2], 0.5, 0.5);
      const rim = this.count;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const p = xform(ca * rb, -hy, sa * rb, false);
        this.addVertex(p[0], p[1], p[2], bn[0], bn[1], bn[2], ca * 0.5 + 0.5, sa * 0.5 + 0.5);
      }
      for (let i = 0; i < segs; i++) this.addTri(ci, rim + i, rim + i + 1);
    }
  }
  addTorus(R, r, tubSegs, radSegs, tx, ty, tz, rx, ry, rz, arc) {
    const maxA = arc || Math.PI * 2;
    const cx = Math.cos(rx || 0), srx = Math.sin(rx || 0);
    const cy = Math.cos(ry || 0), sry = Math.sin(ry || 0);
    const cz = Math.cos(rz || 0), srz = Math.sin(rz || 0);
    const xform = (x, y, z, isDir) => {
      let x1 = x * cz - y * srz;
      let y1 = x * srz + y * cz;
      let z1 = z;
      let y2 = y1 * cx - z1 * srx;
      let z2 = y1 * srx + z1 * cx;
      let x2 = x1;
      let x3 = x2 * cy + z2 * sry;
      let z3 = -x2 * sry + z2 * cy;
      let y3 = y2;
      if (isDir) return [x3, y3, z3];
      return [x3 + tx, y3 + ty, z3 + tz];
    };
    const base = this.count;
    for (let j = 0; j <= tubSegs; j++) {
      const u = (j / tubSegs) * maxA;
      const cu = Math.cos(u), su = Math.sin(u);
      for (let i = 0; i <= radSegs; i++) {
        const v = (i / radSegs) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        const px = (R + r * cv) * cu;
        const py = (R + r * cv) * su;
        const pz = r * sv;
        const nx = cv * cu;
        const ny = cv * su;
        const nz = sv;
        const rp = xform(px, py, pz, false);
        const rn = xform(nx, ny, nz, true);
        this.addVertex(rp[0], rp[1], rp[2], rn[0], rn[1], rn[2], j / tubSegs * 2, i / radSegs);
      }
    }
    const stride = radSegs + 1;
    for (let j = 0; j < tubSegs; j++) {
      for (let i = 0; i < radSegs; i++) {
        const a = base + j * stride + i;
        const b = a + stride;
        const c = b + 1;
        const d = a + 1;
        this.addQuad(a, b, c, d);
      }
    }
  }
  addDome(rx, ry, rz, segU, segV, tx, ty, tz, nx, ny, nz) {
    // Build unit hemisphere oriented along target normal (nx,ny,nz)
    const up = [nx, ny, nz];
    const ul = Math.hypot(up[0], up[1], up[2]) || 1;
    up[0] /= ul; up[1] /= ul; up[2] /= ul;
    const ref = Math.abs(up[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    // right = ref x up
    const right = [
      ref[1] * up[2] - ref[2] * up[1],
      ref[2] * up[0] - ref[0] * up[2],
      ref[0] * up[1] - ref[1] * up[0],
    ];
    const rl = Math.hypot(right[0], right[1], right[2]) || 1;
    right[0] /= rl; right[1] /= rl; right[2] /= rl;
    // fwd = up x right
    const fwd = [
      up[1] * right[2] - up[2] * right[1],
      up[2] * right[0] - up[0] * right[2],
      up[0] * right[1] - up[1] * right[0],
    ];
    const base = this.count;
    for (let iv = 0; iv <= segV; iv++) {
      const phi = (iv / segV) * (Math.PI * 0.52);
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let iu = 0; iu <= segU; iu++) {
        const th = (iu / segU) * Math.PI * 2;
        const ct = Math.cos(th), st = Math.sin(th);
        const lx = ct * sp * rx;
        const ly = cp * ry;
        const lz = st * sp * rz;
        const px = tx + right[0] * lx + up[0] * ly + fwd[0] * lz;
        const py = ty + right[1] * lx + up[1] * ly + fwd[1] * lz;
        const pz = tz + right[2] * lx + up[2] * ly + fwd[2] * lz;
        const lnx = ct * sp / rx, lny = cp / ry, lnz = st * sp / rz;
        const wnx = right[0] * lnx + up[0] * lny + fwd[0] * lnz;
        const wny = right[1] * lnx + up[1] * lny + fwd[1] * lnz;
        const wnz = right[2] * lnx + up[2] * lny + fwd[2] * lnz;
        this.addVertex(px, py, pz, wnx, wny, wnz, iu / segU, iv / segV);
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = base + iv * stride + iu;
        const b = a + stride;
        const c = b + 1;
        const d = a + 1;
        this.addQuad(a, d, c, b);
      }
    }
  }
  addRock(r, seed, tx, ty, tz, sy) {
    const segU = 10, segV = 7;
    const base = this.count;
    for (let iv = 0; iv <= segV; iv++) {
      const phi = (iv / segV) * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let iu = 0; iu <= segU; iu++) {
        const th = (iu / segU) * Math.PI * 2;
        const noise = 0.78 + 0.34 * hash(Math.round(iu % segU) + seed * 13, iv + seed * 7);
        const rr = r * noise;
        const px = tx + Math.cos(th) * sp * rr;
        const py = ty + cp * rr * (sy || 0.7);
        const pz = tz + Math.sin(th) * sp * rr;
        this.addVertex(px, py, pz, Math.cos(th) * sp, cp, Math.sin(th) * sp, iu / segU, iv / segV);
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = base + iv * stride + iu;
        const b = a + stride;
        const c = b + 1;
        const d = a + 1;
        this.addQuad(a, d, c, b);
      }
    }
  }
  finalize() {
    // Recompute smooth-blended vertex normals only when explicitly desired; keep analytical normals!
    return {
      position: new Float32Array(this.pos),
      normal: new Float32Array(this.norm),
      uv: new Float32Array(this.uv),
      index: new Uint32Array(this.idx),
    };
  }
}

// Compute smooth cap surface point & outward normal for exact wart/dormer/chimney placement
function capPoint(t, th) {
  // t = 0 at apex, t = 1 at outer scalloped rim
  const maxR = 10.6;
  const wave = Math.sin(th * 6 + 0.4) * 0.48 + Math.cos(th * 9 - 0.8) * 0.24;
  const groove = Math.sin(th * 18) * 0.08 * t;
  // Bell-dome profile (thick rounded crown, curving gracefully to scalloped skirt)
  const r = t < 0.86
    ? Math.sin(t / 0.86 * Math.PI * 0.5) * (maxR - 0.5) + wave * t * t + groove
    : (maxR - 0.5) + (t - 0.86) / 0.14 * 0.95 + wave + groove;
  let y;
  if (t < 0.88) {
    const u = t / 0.88;
    y = 19.6 - Math.pow(u, 1.55) * 10.9;
  } else {
    const u = (t - 0.88) / 0.12;
    y = 8.7 - u * 0.55;
  }
  y += Math.sin(th * 6 + 0.4) * 0.34 * t * t + Math.cos(th * 4) * 0.18 * t;
  // Charming slight storybook tilt toward back-left
  const x = Math.cos(th) * r + (1 - t) * 0.35;
  const z = Math.sin(th) * r - (1 - t) * 0.2;
  const yTilted = y + x * 0.045 - z * 0.03;
  return [x, yTilted, z];
}

function capNormal(t, th) {
  const epsT = 0.008, epsTh = 0.02;
  const t0 = Math.max(0.01, t - epsT), t1 = Math.min(0.99, t + epsT);
  const pt0 = capPoint(t0, th), pt1 = capPoint(t1, th);
  const pa0 = capPoint(t, th - epsTh), pa1 = capPoint(t, th + epsTh);
  const dt = [pt1[0] - pt0[0], pt1[1] - pt0[1], pt1[2] - pt0[2]];
  const da = [pa1[0] - pa0[0], pa1[1] - pa0[1], pa1[2] - pa0[2]];
  // Outward normal: da x dt
  const nx = da[1] * dt[2] - da[2] * dt[1];
  const ny = da[2] * dt[0] - da[0] * dt[2];
  const nz = da[0] * dt[1] - da[1] * dt[0];
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function stemRadius(y, th) {
  const t = Math.max(0, Math.min(1, y / 10.6));
  // Bulbous cottage base flaring out to roots, tapering gracefully to waist, flaring slightly under cap
  const baseProfile = 5.4 + Math.exp(-t * 4.5) * 1.65 - Math.sin(t * Math.PI * 0.85) * 0.92 + t * t * 0.48;
  const rootFlute = Math.exp(-t * 5.2) * (Math.sin(th * 7 + 0.5) * 0.45 + Math.cos(th * 5 - 0.3) * 0.25);
  const plasterWave = Math.sin(th * 3 + y * 0.35) * 0.12 + Math.cos(th * 5 - y * 0.28) * 0.06;
  return baseProfile + rootFlute + plasterWave;
}

function buildAll() {
  const stem = new Builder();
  const plinth = new Builder();
  const cap = new Builder();
  const gills = new Builder();
  const spots = new Builder();
  const stone = new Builder();
  const wood = new Builder();
  const glass = new Builder();
  const metal = new Builder();
  const terracotta = new Builder();
  const foliage = new Builder();
  const miniCaps = new Builder();

  // 1. Curved organic cream plaster cottage stalk
  const sSegU = 48, sSegV = 24;
  for (let iv = 0; iv <= sSegV; iv++) {
    const v = iv / sSegV;
    const y = -0.15 + v * 11.4;
    for (let iu = 0; iu <= sSegU; iu++) {
      const u = iu / sSegU;
      const th = u * Math.PI * 2;
      const r = stemRadius(Math.max(0, y), th);
      const leanX = v * v * 0.32;
      const leanZ = -v * v * 0.18;
      const px = Math.cos(th) * r + leanX;
      const pz = Math.sin(th) * r + leanZ;
      const eps = 0.04;
      const rUp = stemRadius(Math.max(0, y + eps), th);
      const rDn = stemRadius(Math.max(0, y - eps), th);
      const slopeY = (rDn - rUp) / (2 * eps);
      stem.addVertex(px, y, pz, Math.cos(th), slopeY, Math.sin(th), u * 3.5, v * 2.2);
    }
  }
  const sStride = sSegU + 1;
  for (let iv = 0; iv < sSegV; iv++) {
    for (let iu = 0; iu < sSegU; iu++) {
      const a = iv * sStride + iu;
      const b = a + sStride;
      const c = b + 1;
      const d = a + 1;
      stem.addQuad(a, d, c, b);
    }
  }

  // 2. Mossy cobblestone foundation plinth ring
  const pSegU = 36, pSegV = 5;
  for (let iv = 0; iv <= pSegV; iv++) {
    const v = iv / pSegV;
    const y = -0.25 + v * 1.85;
    for (let iu = 0; iu <= pSegU; iu++) {
      const u = iu / pSegU;
      const th = u * Math.PI * 2;
      const stoneBump = Math.sin(th * 12) * 0.16 * (1 - v * 0.4) + Math.cos(th * 7 + v * 4) * 0.12;
      const r = stemRadius(Math.max(0, y), th) + 0.36 - v * 0.34 + stoneBump;
      // Leave clean recess right at front doorway (+Z)
      const frontAngle = Math.atan2(Math.sin(th - Math.PI * 0.5), Math.cos(th - Math.PI * 0.5));
      const doorFlatten = Math.abs(frontAngle) < 0.38 ? -0.25 : 0;
      const px = Math.cos(th) * (r + doorFlatten);
      const pz = Math.sin(th) * (r + doorFlatten);
      plinth.addVertex(px, y, pz, Math.cos(th), 0.28 * v, Math.sin(th), u * 5, v * 1.1);
    }
  }
  const pStride = pSegU + 1;
  for (let iv = 0; iv < pSegV; iv++) {
    for (let iu = 0; iu < pSegU; iu++) {
      const a = iv * pStride + iu;
      const b = a + pStride;
      const c = b + 1;
      const d = a + 1;
      plinth.addQuad(a, d, c, b);
    }
  }

  // 3. Oversized sculpted crimson-to-coral mushroom cap dome
  const cSegU = 56, cSegV = 24;
  for (let iv = 0; iv <= cSegV; iv++) {
    const t = iv / cSegV;
    for (let iu = 0; iu <= cSegU; iu++) {
      const u = iu / cSegU;
      const th = u * Math.PI * 2;
      const p = capPoint(t, th);
      const n = capNormal(t, th);
      cap.addVertex(p[0], p[1], p[2], n[0], n[1], n[2], u * 3, t * 1.8);
    }
  }
  const cStride = cSegU + 1;
  for (let iv = 0; iv < cSegV; iv++) {
    for (let iu = 0; iu < cSegU; iu++) {
      const a = iv * cStride + iu;
      const b = a + cStride;
      const c = b + 1;
      const d = a + 1;
      cap.addQuad(a, b, c, d);
    }
  }

  // Underside inner cap lining (cream dome closing the bottom shell)
  const underBase = gills.count;
  const gSegU = 48;
  for (let i = 0; i <= gSegU; i++) {
    const th = (i / gSegU) * Math.PI * 2;
    const rim = capPoint(0.99, th);
    const innerR = 4.9;
    const ix = Math.cos(th) * innerR;
    const iz = Math.sin(th) * innerR;
    gills.addVertex(ix, 10.6, iz, 0, -1, 0, i / gSegU * 6, 0);
    gills.addVertex(rim[0], rim[1], rim[2], 0, -1, 0, i / gSegU * 6, 1);
  }
  for (let i = 0; i < gSegU; i++) {
    const a = underBase + i * 2;
    gills.addQuad(a, a + 1, a + 3, a + 2);
  }

  // 4. 44 crisp radial underside gill fins converging from rim to stalk
  const gillCount = 44;
  for (let g = 0; g < gillCount; g++) {
    const th = (g / gillCount) * Math.PI * 2;
    const rim = capPoint(0.96, th);
    const mid = capPoint(0.76, th);
    const innerR = 4.85;
    const ix = Math.cos(th) * innerR;
    const iz = Math.sin(th) * innerR;
    const tx = -Math.sin(th), tz = Math.cos(th);
    const halfW = 0.09;
    // Two sides of each thin curved gill fin
    const b0 = gills.count;
    gills.addVertex(ix + tx * halfW, 10.1, iz + tz * halfW, tx, -0.35, tz, 0, 0);
    gills.addVertex(mid[0] * 0.88 + tx * halfW, 9.05, mid[2] * 0.88 + tz * halfW, tx, -0.35, tz, 0.5, 0);
    gills.addVertex(rim[0] * 0.96 + tx * halfW, rim[1] + 0.02, rim[2] * 0.96 + tz * halfW, tx, -0.35, tz, 1, 0);
    gills.addVertex(ix + tx * halfW, 10.95, iz + tz * halfW, tx, -0.35, tz, 0, 1);
    gills.addVertex(mid[0] * 0.88 + tx * halfW, mid[1] - 0.15, mid[2] * 0.88 + tz * halfW, tx, -0.35, tz, 0.5, 1);
    gills.addVertex(rim[0] * 0.96 + tx * halfW, rim[1] + 0.18, rim[2] * 0.96 + tz * halfW, tx, -0.35, tz, 1, 1);
    gills.addQuad(b0, b0 + 1, b0 + 4, b0 + 3);
    gills.addQuad(b0 + 1, b0 + 2, b0 + 5, b0 + 4);
    gills.addQuad(b0 + 3, b0 + 4, b0 + 1, b0);
    gills.addQuad(b0 + 4, b0 + 5, b0 + 2, b0 + 1);
  }

  // 5. Raised organic cream/ivory wart spots across the dome (golden angle spiral)
  const spotCount = 54;
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < spotCount; i++) {
    const f = (i + 0.6) / spotCount;
    const t = 0.14 + Math.pow(f, 0.78) * 0.72;
    const th = i * golden + hash(i, 4.1) * 0.25;
    // Skip right over chimney & front attic dormer
    const p = capPoint(t, th);
    if (p[2] > 4.2 && p[1] > 11 && p[1] < 15.8 && Math.abs(p[0]) < 2.6) continue;
    if (Math.hypot(p[0] - 4.3, p[2] + 2.4) < 2.1) continue;
    const n = capNormal(t, th);
    const sz = 0.55 + hash(i, 9.7) * 0.75 * (1 - t * 0.22);
    const ell = 0.85 + hash(i, 12.3) * 0.35;
    spots.addDome(sz, sz * 0.36, sz * ell, 10, 5, p[0] - n[0] * 0.06, p[1] - n[1] * 0.06, p[2] - n[2] * 0.06, n[0], n[1], n[2]);
  }

  // 6. Front Arched Doorway, Planked Oak Door, Porch Canopy & Curved Steps (+Z local)
  const doorZ = 5.95;
  // Curved stone porch threshold + 2 shallow steps
  stone.addCyl(2.9, 3.1, 0.45, 16, 0, 0.22, doorZ + 0.55, 0, 0, 0, true, true);
  stone.addCyl(3.35, 3.55, 0.36, 16, 0, 0.02, doorZ + 1.45, 0, 0, 0, true, true);
  // Side stone cheeks framing the doorway
  stone.addBox(0.85, 5.1, 1.35, -2.0, 2.55, doorZ - 0.15, 0, 0, 0);
  stone.addBox(0.85, 5.1, 1.35, 2.0, 2.55, doorZ - 0.15, 0, 0, 0);
  // Stone arch lintel ring above doorway
  stone.addTorus(1.88, 0.42, 16, 8, 0, 4.95, doorZ + 0.05, 0, 0, 0, Math.PI);
  // Wooden recessed arched door frame & planks
  wood.addBox(0.32, 4.8, 0.9, -1.62, 2.4, doorZ - 0.05, 0, 0, 0);
  wood.addBox(0.32, 4.8, 0.9, 1.62, 2.4, doorZ - 0.05, 0, 0, 0);
  wood.addTorus(1.56, 0.22, 16, 8, 0, 4.9, doorZ + 0.25, 0, 0, 0, Math.PI);
  // Main oak planked door panel
  wood.addBox(2.95, 4.75, 0.38, 0, 2.45, doorZ - 0.18, 0, 0, 0);
  wood.addCyl(1.48, 1.48, 0.38, 16, 0, 4.82, doorZ - 0.18, Math.PI * 0.5, 0, 0, true, true);
  // Door vertical plank seams / trim ribs
  for (let px = -1.0; px <= 1.01; px += 0.66) {
    wood.addBox(0.08, 4.6, 0.44, px, 2.42, doorZ - 0.14, 0, 0, 0);
  }
  // Tiny arched glowing peephole window in door
  wood.addTorus(0.45, 0.1, 12, 6, 0, 4.05, doorZ + 0.06, 0, 0, 0, Math.PI * 2);
  glass.addCyl(0.41, 0.41, 0.12, 12, 0, 4.05, doorZ + 0.04, Math.PI * 0.5, 0, 0, true, true);
  // Porch awning canopy above door
  wood.addBox(4.8, 0.28, 2.35, 0, 6.28, doorZ + 0.72, 0.34, 0, 0);
  wood.addBox(0.32, 0.32, 2.1, -1.9, 5.75, doorZ + 0.58, 0, 0, 0);
  wood.addBox(0.32, 0.32, 2.1, 1.9, 5.75, doorZ + 0.58, 0, 0, 0);
  // Diagonal brace brackets supporting porch roof
  wood.addBox(0.24, 1.85, 0.24, -1.9, 5.15, doorZ + 0.9, 0.55, 0, 0);
  wood.addBox(0.24, 1.85, 0.24, 1.9, 5.15, doorZ + 0.9, 0.55, 0, 0);
  // Iron hinges & door ring handle
  metal.addBox(1.15, 0.18, 0.12, -0.95, 1.55, doorZ + 0.08, 0, 0, 0);
  metal.addBox(1.15, 0.18, 0.12, -0.95, 3.65, doorZ + 0.08, 0, 0, 0);
  metal.addTorus(0.22, 0.055, 12, 6, 0.85, 2.55, doorZ + 0.14, 0, 0, 0, Math.PI * 2);

  // Hanging fairy lantern beside the right porch pillar
  metal.addBox(0.14, 0.14, 1.0, 2.55, 5.45, doorZ + 0.95, 0, 0, 0);
  metal.addCyl(0.06, 0.06, 0.55, 8, 2.55, 5.15, doorZ + 1.32, 0, 0, 0, true, true);
  metal.addCyl(0.38, 0.24, 0.22, 6, 2.55, 4.82, doorZ + 1.32, 0, 0, 0, true, true);
  glass.addCyl(0.26, 0.22, 0.62, 6, 2.55, 4.44, doorZ + 1.32, 0, 0, 0, true, true);
  metal.addCyl(0.3, 0.34, 0.14, 6, 2.55, 4.1, doorZ + 1.32, 0, 0, 0, true, true);

  // 7. 3 Round Warm-Lit Cottage Wall Windows (left, right, back) + Flower Boxes
  const winAngles = [Math.PI * 0.08, Math.PI * 0.92, -Math.PI * 0.5];
  for (let i = 0; i < winAngles.length; i++) {
    const th = winAngles[i];
    const wy = 4.65;
    const wr = stemRadius(wy, th) + 0.18;
    const wx = Math.cos(th) * wr;
    const wz = Math.sin(th) * wr;
    const rotY = Math.atan2(Math.cos(th), Math.sin(th));
    // Timber outer ring & cross mullions
    wood.addTorus(1.18, 0.22, 18, 8, wx, wy, wz, 0, rotY, 0, Math.PI * 2);
    wood.addBox(2.25, 0.16, 0.28, wx, wy, wz, 0, rotY, 0);
    wood.addBox(0.16, 2.25, 0.28, wx, wy, wz, 0, rotY, 0);
    // Warm amber glowing leaded glass disc (Rx pi/2 -> +Z, Ry rotY -> radial outward)
    glass.addCyl(1.06, 1.06, 0.16, 16, wx - Math.cos(th) * 0.06, wy, wz - Math.sin(th) * 0.06, Math.PI * 0.5, rotY, 0, true, true);
    // Stone sill + wooden flower box below window
    const sx = Math.cos(th) * (wr + 0.28);
    const sz = Math.sin(th) * (wr + 0.28);
    stone.addBox(2.7, 0.34, 0.85, sx, wy - 1.32, sz, 0, rotY, 0);
    wood.addBox(2.25, 0.52, 0.68, sx, wy - 0.96, sz, 0, rotY, 0);
    // Mossy green flower box tufts
    foliage.addRock(0.45, i * 11 + 3, sx + Math.sin(th) * 0.65, wy - 0.62, sz - Math.cos(th) * 0.65, 0.65);
    foliage.addRock(0.5, i * 11 + 5, sx, wy - 0.58, sz, 0.72);
    foliage.addRock(0.45, i * 11 + 7, sx - Math.sin(th) * 0.65, wy - 0.62, sz + Math.cos(th) * 0.65, 0.65);
    // Shutters flanking each window
    const leftX = wx + Math.sin(th) * 1.48;
    const leftZ = wz - Math.cos(th) * 1.48;
    const rightX = wx - Math.sin(th) * 1.48;
    const rightZ = wz + Math.cos(th) * 1.48;
    wood.addBox(0.62, 1.95, 0.16, leftX, wy, leftZ, 0, rotY - 0.24, 0);
    wood.addBox(0.62, 1.95, 0.16, rightX, wy, rightZ, 0, rotY + 0.24, 0);
  }

  // 8. Charming Front Attic Dormer Window Nestled in the Red Mushroom Cap (+Z)
  const dx = 0, dy = 13.4, dz = 6.2;
  wood.addBox(3.4, 3.0, 2.8, dx, dy, dz - 0.65, -0.1, 0, 0);
  // Peaked timber gable roof over dormer
  wood.addBox(2.45, 0.26, 3.35, dx - 0.95, dy + 1.95, dz - 0.45, -0.08, 0, 0.68);
  wood.addBox(2.45, 0.26, 3.35, dx + 0.95, dy + 1.95, dz - 0.45, -0.08, 0, -0.68);
  wood.addTorus(1.18, 0.2, 18, 8, dx, dy + 0.1, dz + 0.78, 0, 0, 0, Math.PI * 2);
  wood.addBox(2.2, 0.14, 0.24, dx, dy + 0.1, dz + 0.78, 0, 0, 0);
  wood.addBox(0.14, 2.2, 0.24, dx, dy + 0.1, dz + 0.78, 0, 0, 0);
  glass.addBox(1.86, 1.86, 0.16, dx, dy + 0.1, dz + 0.68, 0, 0, 0);
  stone.addBox(3.2, 0.3, 0.8, dx, dy - 1.28, dz + 0.92, 0, 0, 0);

  // 9. Curved Stone Chimney + Flared Terracotta Chimney Pot emerging from cap slope
  const chX = 4.3, chZ = -2.4;
  stone.addBox(2.1, 4.9, 2.1, chX, 16.5, chZ, 0.08, 0.25, -0.1);
  stone.addBox(2.45, 0.55, 2.45, chX + 0.2, 18.85, chZ - 0.16, 0.08, 0.25, -0.1);
  terracotta.addCyl(0.72, 0.58, 1.45, 12, chX + 0.26, 19.72, chZ - 0.2, 0.08, 0, -0.1, true, true);
  terracotta.addTorus(0.72, 0.16, 12, 8, chX + 0.32, 20.38, chZ - 0.25, Math.PI * 0.5, 0.08, -0.1, Math.PI * 2);

  // 10. Mossy Garden Boulders & Tiny Baby Spotted Toadstools Around the Roots
  const rocks = [
    [-6.6, 3.2, 1.25], [6.4, 3.6, 1.15], [-5.8, -4.8, 1.45],
    [5.6, -5.2, 1.2], [-3.8, 6.2, 0.95], [4.1, 5.9, 1.05], [0.4, -6.9, 1.35],
  ];
  rocks.forEach(([rx, rz, rr], i) => {
    stone.addRock(rr, i + 1, rx, rr * 0.32, rz, 0.62);
    foliage.addRock(rr * 0.65, i + 30, rx + 0.45, rr * 0.62, rz - 0.2, 0.42);
  });

  // 6 tiny baby toadstools flanking the stone porch and roots
  const minis = [
    [-3.15, 6.9, 0.62], [-4.3, 6.1, 0.44], [3.55, 6.8, 0.56],
    [5.05, 5.1, 0.48], [-6.9, 1.8, 0.58], [6.8, -2.5, 0.52],
  ];
  minis.forEach(([mx, mz, sc], i) => {
    const tilt = (hash(i, 2.3) - 0.5) * 0.26;
    const h = 1.9 * sc;
    foliage.addCyl(0.24 * sc, 0.38 * sc, h, 8, mx, h * 0.45, mz, tilt, 0, -tilt * 0.5, true, true);
    miniCaps.addDome(1.25 * sc, 0.85 * sc, 1.25 * sc, 12, 6, mx + Math.sin(tilt) * h * 0.35, h * 0.88, mz + Math.sin(tilt) * h * 0.35, 0, 1, 0);
  });

  return {
    stem: stem.finalize(),
    plinth: plinth.finalize(),
    cap: cap.finalize(),
    gills: gills.finalize(),
    spots: spots.finalize(),
    stone: stone.finalize(),
    wood: wood.finalize(),
    glass: glass.finalize(),
    metal: metal.finalize(),
    terracotta: terracotta.finalize(),
    foliage: foliage.finalize(),
    miniCaps: miniCaps.finalize(),
  };
}

self.onmessage = () => {
  const data = buildAll();
  const transfers = [];
  for (const key of Object.keys(data)) {
    const m = data[key];
    transfers.push(m.position.buffer, m.normal.buffer, m.uv.buffer, m.index.buffer);
  }
  self.postMessage(data, transfers);
};
`

let cachedPromise: Promise<MushroomHouseBuffers> | null = null

/**
 * Generates the hyper-realistic HongoFantasy-House multi-part geometry buffers
 * once inside a dedicated Web Worker using zero-copy Transferable ArrayBuffers.
 */
export function buildMushroomHouseOnce(): Promise<MushroomHouseBuffers> {
  if (cachedPromise) return cachedPromise
  cachedPromise = new Promise<MushroomHouseBuffers>((resolve, reject) => {
    try {
      const blob = new Blob([WORKER_CODE], { type: 'application/javascript' })
      const url = URL.createObjectURL(blob)
      const worker = new Worker(url)
      worker.onmessage = (e: MessageEvent<MushroomHouseBuffers>) => {
        worker.terminate()
        URL.revokeObjectURL(url)
        resolve(e.data)
      }
      worker.onerror = (err) => {
        worker.terminate()
        URL.revokeObjectURL(url)
        cachedPromise = null
        reject(err)
      }
      worker.postMessage(1)
    } catch (err) {
      cachedPromise = null
      reject(err)
    }
  })
  return cachedPromise
}
