'use client'

/**
 * Single-shot inline Blob Web Worker for off-main-thread procedural terrain & dense
 * clustered grass generation. Returns zero-copy Transferable ArrayBuffers so toggling
 * the organic terrain never freezes the game loop or UI thread.
 *
 * Inline Blob URL guarantees 100% compatibility with both Next.js dev server and
 * static export builds (NEXT_EXPORT=1 / iOS WKWebView).
 */

export interface TerrainWorkerInput {
  groundW: number
  groundD: number
  groundMinX: number
  groundMinZ: number
  groundCenterZ: number
  groundBaseY: number
  segX: number
  segZ: number
  pondWorldX: number
  pondWorldZ: number
  pondAnchorScale: number
  pondBedY: number
  glbPondRx: number
  glbPondRz: number
  heroSakuraX: number
  heroSakuraZ: number
  benchX: number
  benchZ: number
  benchClearR: number
  staticGrassCell: number
  edgeGrassTarget: number
  meadowBladesPerClump: number
  meadowSpread: number
  meadowSubTufts: number
  edgeBladesPerClump: number
  edgeSpread: number
  edgeSubTufts: number
  shrubTarget: number
  rockTarget: number
  reedTarget: number
  flowerTarget: number
  butterflySpeciesCount: number
  butterfliesPerSpecies: number
  pathSegs: [number, number, number, number, number][]
  treeSites: [number, number][]
  houses: [number, number][]
}

export interface GrassClumpBuffers {
  positions: Float32Array
  colors: Float32Array
  normals: Float32Array
  uvs: Float32Array
  indices: Uint32Array
}

export interface ShrubItem {
  x: number
  z: number
  s: number
  yaw: number
}

export interface RockItem {
  x: number
  z: number
  sx: number
  sy: number
  sz: number
  yaw: number
}

export interface StoneItem {
  x: number
  z: number
  sx: number
  sz: number
  yaw: number
}

export interface ReedItem {
  x: number
  z: number
  s: number
  yaw: number
}

export interface FlowerItem {
  x: number
  z: number
  h: number
  s: number
  yaw: number
  color: string
}

export interface ButterflySeed {
  cx: number
  cz: number
  y: number
  radius: number
  speed: number
  phase: number
  flapRate: number
  gateRate: number
  scale: number
}

export interface TerrainWorkerOutput {
  groundPositions: Float32Array
  groundNormals: Float32Array
  groundColors: Float32Array
  groundUvs: Float32Array
  groundIndices: Uint32Array
  maskData: Uint8Array
  maskSize: number
  meadowGrassGeo: GrassClumpBuffers
  edgeGrassGeo: GrassClumpBuffers
  meadowMatrices: Float32Array
  meadowCount: number
  edgeMatrices: Float32Array
  edgeCount: number
  shrubs: ShrubItem[][]
  rocksA: RockItem[]
  rocksB: RockItem[]
  stones: StoneItem[]
  reeds: ReedItem[]
  flowers: FlowerItem[]
  butterflies: ButterflySeed[][]
}

// Self-contained pure JS function serialized inside the Blob Web Worker.
function workerComputeTerrain(cfg: TerrainWorkerInput): TerrainWorkerOutput {
  function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t
  }
  function clamp01(v: number): number {
    return v < 0 ? 0 : v > 1 ? 1 : v
  }
  function sstep(e0: number, e1: number, x: number): number {
    const t = clamp01((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)
  }
  function rng(seed: number): () => number {
    let s = seed >>> 0
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0
      return s / 4294967296
    }
  }
  function hash2(ix: number, iz: number): number {
    const h = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123
    return h - Math.floor(h)
  }
  function noise2(x: number, z: number): number {
    const ix = Math.floor(x)
    const iz = Math.floor(z)
    const fx = x - ix
    const fz = z - iz
    const ux = fx * fx * (3 - 2 * fx)
    const uz = fz * fz * (3 - 2 * fz)
    const a = hash2(ix, iz)
    const b = hash2(ix + 1, iz)
    const c = hash2(ix, iz + 1)
    const d = hash2(ix + 1, iz + 1)
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz
  }
  function fbm2(x: number, z: number): number {
    return noise2(x, z) * 0.55 + noise2(x * 2.1, z * 2.1) * 0.3 + noise2(x * 4.3, z * 4.3) * 0.15
  }
  function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
    const abx = bx - ax
    const abz = bz - az
    const lenSq = abx * abx + abz * abz
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq)) : 0
    return Math.hypot(px - (ax + abx * t), pz - (az + abz * t))
  }
  function getPathWeight(x: number, z: number): number {
    const wobble = (noise2(x * 0.085, z * 0.085) - 0.5) * 4.2
    const px = x + wobble * 0.45
    const pz = z - wobble * 0.45
    let best = 0
    const segs = cfg.pathSegs
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i]
      const d = distToSegment(px, pz, seg[0], seg[1], seg[2], seg[3])
      const k = Math.max(0, 1 - d / seg[4])
      if (k > best) best = k
    }
    return Math.min(1, best * best * (3 - 2 * best))
  }
  function getPondLocalDist(wx: number, wz: number): number {
    const dx = (wx - cfg.pondWorldX) / cfg.pondAnchorScale
    const dz = (wz - cfg.pondWorldZ) / cfg.pondAnchorScale
    return Math.hypot(dx / cfg.glbPondRx, dz / cfg.glbPondRz)
  }
  function getMeadowHeight(wx: number, wz: number): number {
    const pd = getPondLocalDist(wx, wz)
    if (pd >= 1.06) return cfg.groundBaseY
    if (pd <= 0.8) return cfg.pondBedY
    const t = (pd - 0.8) / (1.06 - 0.8)
    const s = t * t * (3 - 2 * t)
    return cfg.pondBedY + s * (cfg.groundBaseY - cfg.pondBedY)
  }

  // 1. Ground mesh buffers (exact GLB vertex colors, paths, pond depression, analytical normals)
  var segX = cfg.segX
  var segZ = cfg.segZ
  var vxCount = (segX + 1) * (segZ + 1)
  var groundPositions = new Float32Array(vxCount * 3)
  var groundNormals = new Float32Array(vxCount * 3)
  var groundColors = new Float32Array(vxCount * 3)
  var groundUvs = new Float32Array(vxCount * 2)
  var groundIndices = new Uint32Array(segX * segZ * 6)
  var treeSites = cfg.treeSites

  var vi = 0
  for (var iz = 0; iz <= segZ; iz++) {
    var tz = iz / segZ
    var wz = cfg.groundMinZ + tz * cfg.groundD
    for (var ix = 0; ix <= segX; ix++) {
      var tx = ix / segX
      var wx = cfg.groundMinX + tx * cfg.groundW
      var wy = getMeadowHeight(wx, wz)

      groundPositions[vi * 3] = wx
      groundPositions[vi * 3 + 1] = wy
      groundPositions[vi * 3 + 2] = wz

      groundUvs[vi * 2] = tx
      groundUvs[vi * 2 + 1] = 1 - tz

      // Finite-difference surface normal for smooth pond slope shading
      var hL = getMeadowHeight(wx - 0.35, wz)
      var hR = getMeadowHeight(wx + 0.35, wz)
      var hD = getMeadowHeight(wx, wz - 0.35)
      var hU = getMeadowHeight(wx, wz + 0.35)
      var nx = hL - hR
      var ny = 0.7
      var nz = hD - hU
      var invLen = 1 / Math.hypot(nx, ny, nz)
      groundNormals[vi * 3] = nx * invLen
      groundNormals[vi * 3 + 1] = ny * invLen
      groundNormals[vi * 3 + 2] = nz * invLen

      var moisture = fbm2(wx * 0.065 + 31, wz * 0.065 + 17)
      // Pradera seca calida <-> verde exuberante (EXACTO de Terrain_Wildlife_Living.glb)
      var r = lerp(0.52, 0.24, moisture)
      var g = lerp(0.52, 0.46, moisture)
      var b = lerp(0.24, 0.16, moisture)

      for (var t = 0; t < treeSites.length; t++) {
        var tdx = Math.abs(wx - treeSites[t][0])
        var tdz = Math.abs(wz - treeSites[t][1])
        if (tdx < 6.5 && tdz < 6.5) {
          var td = Math.hypot(tdx, tdz)
          if (td < 6.5) {
            var shade = (1 - td / 6.5) * 0.28
            r = lerp(r, 0.18, shade)
            g = lerp(g, 0.26, shade)
            b = lerp(b, 0.12, shade)
          }
        }
      }

      var pw = getPathWeight(wx, wz)
      if (pw > 0.01) {
        r = lerp(r, 0.6, pw * 0.94)
        g = lerp(g, 0.46, pw * 0.94)
        b = lerp(b, 0.31, pw * 0.94)
      }

      var pd = getPondLocalDist(wx, wz)
      if (pd < 1.24) {
        var shore = sstep(1.24, 0.98, pd) * 0.8
        r = lerp(r, 0.64, shore)
        g = lerp(g, 0.56, shore)
        b = lerp(b, 0.4, shore)
        var deep = sstep(0.95, 0.72, pd)
        r = lerp(r, 0.36, deep)
        g = lerp(g, 0.34, deep)
        b = lerp(b, 0.24, deep)
      }

      groundColors[vi * 3] = r
      groundColors[vi * 3 + 1] = g
      groundColors[vi * 3 + 2] = b
      vi++
    }
  }

  var ii = 0
  var rowStride = segX + 1
  for (var gz = 0; gz < segZ; gz++) {
    for (var gx = 0; gx < segX; gx++) {
      var a = gz * rowStride + gx
      var bIdx = a + 1
      var c = a + rowStride
      var d = c + 1
      // Winding facing +Y upwards (CCW viewed from above)
      groundIndices[ii++] = a
      groundIndices[ii++] = c
      groundIndices[ii++] = bIdx
      groundIndices[ii++] = bIdx
      groundIndices[ii++] = c
      groundIndices[ii++] = d
    }
  }

  // 2. Grass mask 256x256 (R=density, G=lushness, B=baseplate edge)
  var maskSize = 256
  var maskData = new Uint8Array(maskSize * maskSize * 4)
  var houses = cfg.houses
  for (var mz = 0; mz < maskSize; mz++) {
    var mwz = cfg.groundMinZ + ((mz + 0.5) / maskSize) * cfg.groundD
    for (var mx = 0; mx < maskSize; mx++) {
      var mwx = cfg.groundMinX + ((mx + 0.5) / maskSize) * cfg.groundW
      var midx = (mz * maskSize + mx) * 4

      var mpw = getPathWeight(mwx, mwz)
      var density = 1 - sstep(0.42, 0.8, mpw)

      var mpd = getPondLocalDist(mwx, mwz)
      if (mpd < 1.1) density *= sstep(0.92, 1.1, mpd)

      var sd = Math.max(Math.abs(mwx) - 5.9, Math.abs(mwz - 10) - 5.9)
      if (sd < 0.9) density *= sstep(0, 0.9, sd)

      for (var h = 0; h < houses.length; h++) {
        var hd = Math.max(Math.abs(mwx - houses[h][0]) - 10.2, Math.abs(mwz - houses[h][1]) - 10.2)
        if (hd < 1.2) density *= sstep(0, 1.2, hd)
      }

      // Snug clearance right under hero sakura trunk & bench so green corners fill up completely
      var heroD = Math.hypot(mwx - cfg.heroSakuraX, mwz - cfg.heroSakuraZ)
      if (heroD < 1.35) density *= sstep(0.7, 1.35, heroD)

      var benchD = Math.hypot(mwx - cfg.benchX, mwz - cfg.benchZ)
      if (benchD < 2.05) density *= sstep(1.25, 2.05, benchD)

      var lush = fbm2(mwx * 0.065 + 31, mwz * 0.065 + 17)
      if (mpd < 1.75) lush = Math.max(lush, 0.82)

      var edgeX = Math.min(mwx - cfg.groundMinX, cfg.groundMinX + cfg.groundW - mwx)
      var edgeZ = Math.min(mwz - cfg.groundMinZ, cfg.groundMinZ + cfg.groundD - mwz)
      var edge = sstep(0.15, 1.4, Math.min(edgeX, edgeZ))

      maskData[midx] = Math.round(clamp01(density) * 255)
      maskData[midx + 1] = Math.round(clamp01(lush) * 255)
      maskData[midx + 2] = Math.round(clamp01(edge) * 255)
      maskData[midx + 3] = 255
    }
  }

  // 3. Hybrid tall overgrown clustered pale-sage grass clumps filling every green corner
  //    Half tall arching 5-vert/3-tri hero blades + half dense 3-vert/1-tri base filler blades
  //    so tufts pile up richly with minimal extra triangle cost.
  function buildClusteredGrass(
    seed: number,
    bladeCount: number,
    spread: number,
    subTufts: number,
    widthMin: number,
    widthMax: number,
    heightMin: number,
    heightMax: number,
  ): GrassClumpBuffers {
    var r = rng(seed)
    var heroCount = Math.floor(bladeCount * 0.48)
    var fillerCount = bladeCount - heroCount
    var totalVerts = heroCount * 5 + fillerCount * 3
    var totalTris = heroCount * 3 + fillerCount * 1
    var positions = new Float32Array(totalVerts * 3)
    var colors = new Float32Array(totalVerts * 3)
    var normals = new Float32Array(totalVerts * 3)
    var uvs = new Float32Array(totalVerts * 2)
    var indices = new Uint32Array(totalTris * 3)

    // Mini-tuft anchor centers so blades burst together in thick overlapping piles
    var centers = []
    for (var tc = 0; tc < subTufts; tc++) {
      var ang = (tc / subTufts) * Math.PI * 2 + r() * 0.65
      var rad = tc === 0 ? r() * spread * 0.14 : spread * (0.22 + r() * 0.25)
      centers.push([Math.cos(ang) * rad, Math.sin(ang) * rad])
    }

    var stages = [
      [0, 1],
      [0.48, 0.64],
      [1, 0],
    ]

    var vCursor = 0
    var iCursor = 0

    for (var bl = 0; bl < bladeCount; bl++) {
      var isHero = bl < heroCount
      var ctr = centers[bl % subTufts]
      var ca = r() * Math.PI * 2
      var crOff = Math.pow(r(), 0.72) * (spread * 0.22)
      var ox = ctr[0] + Math.cos(ca) * crOff
      var oz = ctr[1] + Math.sin(ca) * crOff

      var lush = r()
      var seedHead = isHero && r() < 0.055
      var hScale = isHero ? 1.0 : 0.76
      var H = lerp(heightMin, heightMax, lush) * hScale * (0.9 + r() * 0.28)
      if (seedHead) H *= 1.22
      var W = lerp(widthMin, widthMax, r()) * (isHero ? 1.0 : 1.18)
      var yaw = r() * Math.PI * 2
      var wdx = Math.cos(yaw)
      var wdz = Math.sin(yaw)

      var fanAngle = ca + (r() - 0.5) * 1.15
      var ldx = Math.cos(fanAngle)
      var ldz = Math.sin(fanAngle)
      var leanAmt = 0.09 + r() * (isHero ? 0.27 : 0.19)

      // Rich olive bases fading into tall luminous pale-sage tips
      var cBaseR = lerp(0.26, 0.17, lush)
      var cBaseG = lerp(0.35, 0.34, lush)
      var cBaseB = lerp(0.14, 0.13, lush)
      var cTipR = seedHead ? 0.82 : lerp(0.68, 0.49, lush)
      var cTipG = seedHead ? 0.76 : lerp(0.73, 0.73, lush)
      var cTipB = seedHead ? 0.46 : lerp(0.46, 0.40, lush)
      var jtR = 0.9 + r() * 0.2
      var jtG = 0.92 + r() * 0.16
      var jtB = 0.9 + r() * 0.18

      var vBase = vCursor
      if (isHero) {
        for (var s = 0; s < stages.length; s++) {
          var v = stages[s][0]
          var wf = stages[s][1]
          var cx = ox + ldx * leanAmt * H * 0.54 * v * v
          var cz = oz + ldz * leanAmt * H * 0.54 * v * v
          var cy = H * v * (1 - 0.12 * leanAmt * v * v)

          var cr = lerp(cBaseR, cTipR, v) * jtR
          var cg = lerp(cBaseG, cTipG, v) * jtG
          var cb = lerp(cBaseB, cTipB, v) * jtB

          var nyVal = lerp(0.78, 0.97, v)
          var nh = Math.sqrt(1 - nyVal * nyVal)
          var nxVal = -ldz * nh
          var nzVal = ldx * nh

          if (wf === 0) {
            positions[vCursor * 3] = cx
            positions[vCursor * 3 + 1] = cy
            positions[vCursor * 3 + 2] = cz
            colors[vCursor * 3] = cr
            colors[vCursor * 3 + 1] = cg
            colors[vCursor * 3 + 2] = cb
            normals[vCursor * 3] = 0
            normals[vCursor * 3 + 1] = 1
            normals[vCursor * 3 + 2] = 0
            uvs[vCursor * 2] = 0.5
            uvs[vCursor * 2 + 1] = v
            vCursor++
          } else {
            var hw = W * wf * 0.5
            positions[vCursor * 3] = cx - wdx * hw
            positions[vCursor * 3 + 1] = cy
            positions[vCursor * 3 + 2] = cz - wdz * hw
            colors[vCursor * 3] = cr
            colors[vCursor * 3 + 1] = cg
            colors[vCursor * 3 + 2] = cb
            normals[vCursor * 3] = nxVal
            normals[vCursor * 3 + 1] = nyVal
            normals[vCursor * 3 + 2] = nzVal
            uvs[vCursor * 2] = 0
            uvs[vCursor * 2 + 1] = v
            vCursor++

            positions[vCursor * 3] = cx + wdx * hw
            positions[vCursor * 3 + 1] = cy
            positions[vCursor * 3 + 2] = cz + wdz * hw
            colors[vCursor * 3] = cr
            colors[vCursor * 3 + 1] = cg
            colors[vCursor * 3 + 2] = cb
            normals[vCursor * 3] = nxVal
            normals[vCursor * 3 + 1] = nyVal
            normals[vCursor * 3 + 2] = nzVal
            uvs[vCursor * 2] = 1
            uvs[vCursor * 2 + 1] = v
            vCursor++
          }
        }
        indices[iCursor++] = vBase
        indices[iCursor++] = vBase + 2
        indices[iCursor++] = vBase + 1
        indices[iCursor++] = vBase + 1
        indices[iCursor++] = vBase + 2
        indices[iCursor++] = vBase + 3
        indices[iCursor++] = vBase + 2
        indices[iCursor++] = vBase + 4
        indices[iCursor++] = vBase + 3
      } else {
        // Dense overlapping 3-vert/1-tri base filler blade
        var fhw = W * 0.5
        var bR = cBaseR * jtR
        var bG = cBaseG * jtG
        var bB = cBaseB * jtB
        var tR = cTipR * jtR
        var tG = cTipG * jtG
        var tB = cTipB * jtB
        var tipX = ox + ldx * leanAmt * H * 0.45
        var tipZ = oz + ldz * leanAmt * H * 0.45
        var tipY = H * (1 - 0.08 * leanAmt)

        positions[vCursor * 3] = ox - wdx * fhw
        positions[vCursor * 3 + 1] = 0
        positions[vCursor * 3 + 2] = oz - wdz * fhw
        colors[vCursor * 3] = bR
        colors[vCursor * 3 + 1] = bG
        colors[vCursor * 3 + 2] = bB
        normals[vCursor * 3] = -ldz * 0.45
        normals[vCursor * 3 + 1] = 0.89
        normals[vCursor * 3 + 2] = ldx * 0.45
        uvs[vCursor * 2] = 0
        uvs[vCursor * 2 + 1] = 0
        vCursor++

        positions[vCursor * 3] = ox + wdx * fhw
        positions[vCursor * 3 + 1] = 0
        positions[vCursor * 3 + 2] = oz + wdz * fhw
        colors[vCursor * 3] = bR
        colors[vCursor * 3 + 1] = bG
        colors[vCursor * 3 + 2] = bB
        normals[vCursor * 3] = -ldz * 0.45
        normals[vCursor * 3 + 1] = 0.89
        normals[vCursor * 3 + 2] = ldx * 0.45
        uvs[vCursor * 2] = 1
        uvs[vCursor * 2 + 1] = 0
        vCursor++

        positions[vCursor * 3] = tipX
        positions[vCursor * 3 + 1] = tipY
        positions[vCursor * 3 + 2] = tipZ
        colors[vCursor * 3] = tR
        colors[vCursor * 3 + 1] = tG
        colors[vCursor * 3 + 2] = tB
        normals[vCursor * 3] = 0
        normals[vCursor * 3 + 1] = 1
        normals[vCursor * 3 + 2] = 0
        uvs[vCursor * 2] = 0.5
        uvs[vCursor * 2 + 1] = 1
        vCursor++

        indices[iCursor++] = vBase
        indices[iCursor++] = vBase + 2
        indices[iCursor++] = vBase + 1
      }
    }

    return {
      positions: positions,
      colors: colors,
      normals: normals,
      uvs: uvs,
      indices: indices,
    }
  }

  var meadowGrassGeo = buildClusteredGrass(
    101,
    cfg.meadowBladesPerClump,
    cfg.meadowSpread,
    cfg.meadowSubTufts,
    0.064,
    0.104,
    0.68,
    1.48,
  )
  var edgeGrassGeo = buildClusteredGrass(
    202,
    cfg.edgeBladesPerClump,
    cfg.edgeSpread,
    cfg.edgeSubTufts,
    0.060,
    0.098,
    0.62,
    1.34,
  )

  // Helper to pack TRS matrix (Y-axis rotation + scale + translation) directly into Float32Array
  function writeMatrixTRS(
    arr: Float32Array,
    idx: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    sx: number,
    sy: number,
    sz: number,
  ) {
    var o = idx * 16
    var cy = Math.cos(yaw)
    var syaw = Math.sin(yaw)
    arr[o + 0] = cy * sx
    arr[o + 1] = 0
    arr[o + 2] = -syaw * sx
    arr[o + 3] = 0
    arr[o + 4] = 0
    arr[o + 5] = sy
    arr[o + 6] = 0
    arr[o + 7] = 0
    arr[o + 8] = syaw * sz
    arr[o + 9] = 0
    arr[o + 10] = cy * sz
    arr[o + 11] = 0
    arr[o + 12] = x
    arr[o + 13] = y
    arr[o + 14] = z
    arr[o + 15] = 1
  }

  var sr = rng(339201)
  function isBlocked(x: number, z: number, padHouse: number): boolean {
    if (Math.abs(x) < 8.2 && z > 2 && z < 18) return true
    if (Math.abs(x) < 5.8 && z < 2) return true
    if (getPondLocalDist(x, z) < 1.24) return true
    if (Math.hypot(x - cfg.heroSakuraX, z - cfg.heroSakuraZ) < 7.8) return true
    if (Math.hypot(x - cfg.benchX, z - cfg.benchZ) < cfg.benchClearR) return true
    for (var hi = 0; hi < houses.length; hi++) {
      if (Math.abs(x - houses[hi][0]) < padHouse && Math.abs(z - houses[hi][1]) < padHouse) return true
    }
    return false
  }

  // 4. Static full-map meadow grass matrices filling every green corner out to 0.6 studs from edge
  var cols = Math.floor((cfg.groundW - 1.2) / cfg.staticGrassCell)
  var rows = Math.floor((cfg.groundD - 1.2) / cfg.staticGrassCell)
  var meadowTemp = []
  for (var mgz = 0; mgz < rows; mgz++) {
    for (var mgx = 0; mgx < cols; mgx++) {
      var gxPos = cfg.groundMinX + 0.6 + (mgx + 0.1 + sr() * 0.8) * cfg.staticGrassCell
      var gzPos = cfg.groundMinZ + 0.6 + (mgz + 0.1 + sr() * 0.8) * cfg.staticGrassCell
      if (getPondLocalDist(gxPos, gzPos) < 1.09) continue
      if (getPathWeight(gxPos, gzPos) > 0.78) continue
      if (Math.abs(gxPos) < 6.0 && gzPos > 3.8 && gzPos < 16.2) continue
      var skipHouse = false
      for (var hh = 0; hh < houses.length; hh++) {
        if (Math.abs(gxPos - houses[hh][0]) < 10.1 && Math.abs(gzPos - houses[hh][1]) < 10.1) {
          skipHouse = true
          break
        }
      }
      if (skipHouse) continue
      if (Math.hypot(gxPos - cfg.benchX, gzPos - cfg.benchZ) < 1.95) continue
      meadowTemp.push(gxPos, gzPos, sr() * Math.PI * 2, 1.02 + sr() * 0.3, 0.94 + sr() * 0.36)
    }
  }
  var meadowCount = meadowTemp.length / 5
  var meadowMatrices = new Float32Array(meadowCount * 16)
  for (var mi = 0; mi < meadowCount; mi++) {
    var ms = meadowTemp[mi * 5 + 3]
    writeMatrixTRS(
      meadowMatrices,
      mi,
      meadowTemp[mi * 5],
      0,
      meadowTemp[mi * 5 + 1],
      meadowTemp[mi * 5 + 2],
      ms,
      meadowTemp[mi * 5 + 4],
      ms,
    )
  }

  // 5. Dense path-edge & pond-shore grass matrices
  var edgeTemp = []
  var edgeLen = 0
  for (var ei = 0; ei < 1450 && edgeLen < cfg.edgeGrassTarget; ei++) {
    var eseg = cfg.pathSegs[ei % cfg.pathSegs.length]
    var et = sr()
    var eside = sr() < 0.5 ? -1 : 1
    var edx = eseg[2] - eseg[0]
    var edz = eseg[3] - eseg[1]
    var elen = Math.hypot(edx, edz) || 1
    var enx = -edz / elen
    var enz = edx / elen
    var edist = eseg[4] * (0.7 + sr() * 0.6)
    var ex = lerp(eseg[0], eseg[2], et) + enx * eside * edist
    var ez = lerp(eseg[1], eseg[3], et) + enz * eside * edist
    if (getPondLocalDist(ex, ez) < 1.15) continue
    if (getPathWeight(ex, ez) > 0.56) continue
    if (Math.abs(ex) < 7.2 && ez > 3 && ez < 17) continue
    if (Math.hypot(ex - cfg.benchX, ez - cfg.benchZ) < 2.6) continue
    edgeTemp.push(ex, ez, sr() * Math.PI * 2, 0.96 + sr() * 0.3, 0.86 + sr() * 0.36)
    edgeLen++
  }
  for (var pe = 0; pe < 64; pe++) {
    var pa = (pe / 64) * Math.PI * 2 + (sr() - 0.5) * 0.14
    var prad = 1.22 + sr() * 0.25
    var pex = cfg.pondWorldX + Math.cos(pa) * cfg.glbPondRx * cfg.pondAnchorScale * prad
    var pez = cfg.pondWorldZ + Math.sin(pa) * cfg.glbPondRz * cfg.pondAnchorScale * prad
    edgeTemp.push(pex, pez, sr() * Math.PI * 2, 0.95 + sr() * 0.32, 0.92 + sr() * 0.36)
    edgeLen++
  }
  var edgeCount = edgeLen
  var edgeMatrices = new Float32Array(edgeCount * 16)
  for (var eci = 0; eci < edgeCount; eci++) {
    var es = edgeTemp[eci * 5 + 3]
    writeMatrixTRS(
      edgeMatrices,
      eci,
      edgeTemp[eci * 5],
      0,
      edgeTemp[eci * 5 + 1],
      edgeTemp[eci * 5 + 2],
      es,
      edgeTemp[eci * 5 + 4],
      es,
    )
  }

  // 6. Shrubs, rocks, stepping stones, reeds, flowers & 54 butterflies
  const shrubs: ShrubItem[][] = [[], [], [], []]
  var totalShrubs = 0
  for (var si = 0; si < 1000 && totalShrubs < cfg.shrubTarget; si++) {
    var sx = -120 + sr() * 240
    var sz = -38 + sr() * 204
    if (isBlocked(sx, sz, 15) || getPathWeight(sx, sz) > 0.25) continue
    shrubs[totalShrubs % 4].push({ x: sx, z: sz, s: 1.05 + sr() * 0.82, yaw: sr() * Math.PI * 2 })
    totalShrubs++
  }

  const rocksA: RockItem[] = []
  const rocksB: RockItem[] = []
  for (var ri = 0; ri < 10; ri++) {
    var ra = (ri / 10) * Math.PI * 2 + sr() * 0.35
    var rx = cfg.pondWorldX + Math.cos(ra) * cfg.glbPondRx * cfg.pondAnchorScale * (1.06 + sr() * 0.2)
    var rz = cfg.pondWorldZ + Math.sin(ra) * cfg.glbPondRz * cfg.pondAnchorScale * (1.06 + sr() * 0.2)
    var rItem = { x: rx, z: rz, sx: 0.65 + sr() * 0.72, sy: 0.48 + sr() * 0.45, sz: 0.65 + sr() * 0.65, yaw: sr() * Math.PI * 2 }
    if (ri % 2 === 0) rocksA.push(rItem)
    else rocksB.push(rItem)
  }
  for (var rj = 0; rj < 900 && rocksA.length + rocksB.length < cfg.rockTarget; rj++) {
    var rxx = -120 + sr() * 240
    var rzz = -38 + sr() * 206
    if (isBlocked(rxx, rzz, 13.5) || getPathWeight(rxx, rzz) > 0.35) continue
    var item = { x: rxx, z: rzz, sx: 0.85 + sr() * 1.15, sy: 0.65 + sr() * 0.72, sz: 0.82 + sr() * 0.98, yaw: sr() * Math.PI * 2 }
    if (rj % 2 === 0) rocksA.push(item)
    else rocksB.push(item)
  }

  const stones: StoneItem[] = []
  for (var pIdx = 0; pIdx < cfg.pathSegs.length; pIdx++) {
    var ps = cfg.pathSegs[pIdx]
    var slen = Math.hypot(ps[2] - ps[0], ps[3] - ps[1])
    var steps = Math.max(2, Math.floor(slen / 5.2))
    for (var st = 1; st < steps; st++) {
      var stt = st / steps
      var stx = lerp(ps[0], ps[2], stt) + (sr() - 0.5) * 1.25
      var stz = lerp(ps[1], ps[3], stt) + (sr() - 0.5) * 1.25
      if (Math.abs(stx) < 7.5 && stz > 3 && stz < 17) continue
      if (getPondLocalDist(stx, stz) < 1.12) continue
      stones.push({ x: stx, z: stz, sx: 0.85 + sr() * 0.65, sz: 0.78 + sr() * 0.58, yaw: sr() * Math.PI * 2 })
    }
  }

  const reeds: ReedItem[] = []
  for (var rdi = 0; rdi < 18; rdi++) {
    var rda = (rdi / 18) * Math.PI * 2 + sr() * 0.24
    var rdx = cfg.pondWorldX + Math.cos(rda) * cfg.glbPondRx * cfg.pondAnchorScale * (1.06 + sr() * 0.26)
    var rdz = cfg.pondWorldZ + Math.sin(rda) * cfg.glbPondRz * cfg.pondAnchorScale * (1.06 + sr() * 0.26)
    reeds.push({ x: rdx, z: rdz, s: 0.95 + sr() * 0.58, yaw: sr() * Math.PI * 2 })
  }
  for (var rdj = 0; rdj < 200 && reeds.length < cfg.reedTarget; rdj++) {
    var rdxx = -105 + sr() * 210
    var rdzz = -30 + sr() * 175
    if (isBlocked(rdxx, rdzz, 15) || getPathWeight(rdxx, rdzz) > 0.2) continue
    reeds.push({ x: rdxx, z: rdzz, s: 0.95 + sr() * 0.52, yaw: sr() * Math.PI * 2 })
  }

  const flowers: FlowerItem[] = []
  var flowerPalette = ['#f8f3e6', '#facd33', '#9e73e6', '#f799bf', '#fa8c40']
  for (var fi = 0; fi < 2000 && flowers.length < cfg.flowerTarget; fi++) {
    var fx = -118 + sr() * 236
    var fz = -36 + sr() * 202
    if (isBlocked(fx, fz, 13.5) || getPathWeight(fx, fz) > 0.32) continue
    flowers.push({
      x: fx,
      z: fz,
      h: 0.38 + sr() * 0.36,
      s: 0.72 + sr() * 0.56,
      yaw: sr() * Math.PI * 2,
      color: flowerPalette[Math.floor(sr() * flowerPalette.length)],
    })
  }

  var anchors = [
    [cfg.pondWorldX, cfg.pondWorldZ],
    [cfg.benchX, cfg.benchZ],
    [0, 10],
    [-26, 24],
    [84, 32],
    [-92, 72],
    [-66, 140],
    [18, 146],
    [92, 120],
  ]
  const butterflies: ButterflySeed[][] = []
  for (let bsp = 0; bsp < cfg.butterflySpeciesCount; bsp++) {
    const list: ButterflySeed[] = []
    for (var bk = 0; bk < cfg.butterfliesPerSpecies; bk++) {
      var anc = anchors[(bk + bsp) % anchors.length]
      var wide = bk >= 6
      list.push({
        cx: anc[0] + (sr() - 0.5) * (wide ? 42 : 16),
        cz: anc[1] + (sr() - 0.5) * (wide ? 38 : 16),
        y: 1.55 + sr() * 3.1,
        radius: 3.4 + sr() * (wide ? 8.5 : 5.2),
        speed: 0.34 + sr() * 0.32,
        phase: sr() * Math.PI * 2,
        flapRate: 13 + sr() * 6,
        gateRate: 0.65 + sr() * 0.55,
        scale: 1.1 + sr() * 0.62,
      })
    }
    butterflies.push(list)
  }

  return {
    groundPositions: groundPositions,
    groundNormals: groundNormals,
    groundColors: groundColors,
    groundUvs: groundUvs,
    groundIndices: groundIndices,
    maskData: maskData,
    maskSize: maskSize,
    meadowGrassGeo: meadowGrassGeo,
    edgeGrassGeo: edgeGrassGeo,
    meadowMatrices: meadowMatrices,
    meadowCount: meadowCount,
    edgeMatrices: edgeMatrices,
    edgeCount: edgeCount,
    shrubs: shrubs,
    rocksA: rocksA,
    rocksB: rocksB,
    stones: stones,
    reeds: reeds,
    flowers: flowers,
    butterflies: butterflies,
  }
}

let cachedPromise: Promise<TerrainWorkerOutput> | null = null

/**
 * Computes all organic terrain & dense clustered grass buffers ONCE off the main thread
 * using a dedicated Blob Web Worker with zero-copy Transferable ArrayBuffers.
 * Subsequent calls reuse the same resolved promise/data with 0ms overhead.
 */
export function buildOrganicTerrainOnce(input: TerrainWorkerInput): Promise<TerrainWorkerOutput> {
  if (cachedPromise) return cachedPromise

  cachedPromise = new Promise<TerrainWorkerOutput>((resolve, reject) => {
    if (typeof window !== 'undefined' && typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
      try {
        const script = `
          ${workerComputeTerrain.toString()}
          self.onmessage = function(ev) {
            var out = workerComputeTerrain(ev.data);
            var transfers = [
              out.groundPositions.buffer,
              out.groundNormals.buffer,
              out.groundColors.buffer,
              out.groundUvs.buffer,
              out.groundIndices.buffer,
              out.maskData.buffer,
              out.meadowGrassGeo.positions.buffer,
              out.meadowGrassGeo.colors.buffer,
              out.meadowGrassGeo.normals.buffer,
              out.meadowGrassGeo.uvs.buffer,
              out.meadowGrassGeo.indices.buffer,
              out.edgeGrassGeo.positions.buffer,
              out.edgeGrassGeo.colors.buffer,
              out.edgeGrassGeo.normals.buffer,
              out.edgeGrassGeo.uvs.buffer,
              out.edgeGrassGeo.indices.buffer,
              out.meadowMatrices.buffer,
              out.edgeMatrices.buffer
            ];
            self.postMessage(out, transfers);
          };
        `
        const blob = new Blob([script], { type: 'application/javascript' })
        const url = URL.createObjectURL(blob)
        const worker = new Worker(url)

        const cleanup = () => {
          worker.terminate()
          URL.revokeObjectURL(url)
        }

        worker.onmessage = (ev: MessageEvent<TerrainWorkerOutput>) => {
          cleanup()
          resolve(ev.data)
        }
        worker.onerror = () => {
          cleanup()
          // Fallback asynchronously if WebView blocks Blob Workers
          window.setTimeout(() => {
            try {
              const fn = workerComputeTerrain as unknown as (cfg: TerrainWorkerInput) => TerrainWorkerOutput
              resolve(fn(input))
            } catch (e) {
              cachedPromise = null
              reject(e)
            }
          }, 0)
        }
        worker.postMessage(input)
        return
      } catch {
        // Fall through to async timeout fallback
      }
    }

    setTimeout(() => {
      try {
        const fn = workerComputeTerrain as unknown as (cfg: TerrainWorkerInput) => TerrainWorkerOutput
        resolve(fn(input))
      } catch (e) {
        cachedPromise = null
        reject(e)
      }
    }, 0)
  })

  return cachedPromise
}
