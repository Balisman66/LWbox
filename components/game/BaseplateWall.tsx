'use client'

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'

// Coordenadas exactas de la baseplate en public/lua/world.lua:
// x in [-130, +130], z in [-44, +176], top y = 0
const MIN_X = -130
const MAX_X = 130
const MIN_Z = -44
const MAX_Z = 176
const GATE_HALF_W = 10 // abertura norte x in [-10, +10] para entrar al parkour

const WALL_HEIGHT = 7.2 // ~2.3 m a escala de avatar (altura jugador = 5 studs)
const WALL_THICK = 1.8
const PLINTH_H = 0.9
const COPING_H = 0.48
const BRICK_H = WALL_HEIGHT - COPING_H - 0.55 // 6.17

function hash2(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123
  return s - Math.floor(s)
}

interface BrickTextures {
  brickMap: THREE.CanvasTexture
  brickNormal: THREE.CanvasTexture
  brickRough: THREE.CanvasTexture
  stoneMap: THREE.CanvasTexture
  stoneBump: THREE.CanvasTexture
}

function createBrickTextures(maxAniso: number): BrickTextures {
  const W = 512
  const H = 512

  // --- Albedo & height canvas for terracotta running-bond brick ---
  const colorCanvas = document.createElement('canvas')
  colorCanvas.width = W
  colorCanvas.height = H
  const ctx = colorCanvas.getContext('2d')!

  const heightCanvas = document.createElement('canvas')
  heightCanvas.width = W
  heightCanvas.height = H
  const hctx = heightCanvas.getContext('2d')!

  const roughCanvas = document.createElement('canvas')
  roughCanvas.width = W
  roughCanvas.height = H
  const rctx = roughCanvas.getContext('2d')!

  // Mortar base (warm weathered lime-sand gray)
  ctx.fillStyle = '#b9afa0'
  ctx.fillRect(0, 0, W, H)
  hctx.fillStyle = '#262626'
  hctx.fillRect(0, 0, W, H)
  rctx.fillStyle = '#ececec'
  rctx.fillRect(0, 0, W, H)

  // Mortar grain speckle
  for (let i = 0; i < 6500; i++) {
    const x = hash2(i, 1.3) * W
    const y = hash2(i, 7.9) * H
    const v = 148 + Math.floor(hash2(i, 3.7) * 58)
    ctx.fillStyle = `rgb(${v},${v - 7},${v - 18})`
    ctx.fillRect(x, y, 2, 2)
  }

  const rows = 12
  const cols = 4
  const mortar = 5
  const rowH = H / rows
  const colW = W / cols

  // Rich reddish terracotta / kilned clay palette
  const palette: [number, number, number][] = [
    [176, 62, 42],
    [158, 52, 36],
    [190, 74, 48],
    [138, 45, 33],
    [166, 58, 44],
    [146, 56, 38],
    [182, 66, 44],
    [126, 42, 32],
  ]

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? colW * 0.5 : 0
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset + mortar * 0.5
      const by = r * rowH + mortar * 0.5
      const bw = colW - mortar
      const bh = rowH - mortar

      const seed = r * 31 + ((c + cols) % cols) * 17
      const base = palette[Math.floor(hash2(seed, 2.1) * palette.length)]
      const shade = 0.86 + hash2(seed, 5.4) * 0.28
      const cr = Math.min(255, Math.max(0, Math.round(base[0] * shade)))
      const cg = Math.min(255, Math.max(0, Math.round(base[1] * shade)))
      const cb = Math.min(255, Math.max(0, Math.round(base[2] * shade)))

      // Brick face with soft bevel highlight & bottom darkening
      const grad = ctx.createLinearGradient(bx, by, bx, by + bh)
      grad.addColorStop(0, `rgb(${Math.min(255, cr + 14)},${Math.min(255, cg + 9)},${Math.min(255, cb + 6)})`)
      grad.addColorStop(0.18, `rgb(${cr},${cg},${cb})`)
      grad.addColorStop(0.84, `rgb(${Math.max(0, cr - 12)},${Math.max(0, cg - 8)},${Math.max(0, cb - 6)})`)
      grad.addColorStop(1, `rgb(${Math.max(0, cr - 28)},${Math.max(0, cg - 20)},${Math.max(0, cb - 16)})`)

      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.roundRect(bx, by, bw, bh, 3)
      ctx.fill()

      // Fine clay pitting, kiln scorch & mineral grain inside each brick
      for (let s = 0; s < 38; s++) {
        const sx = bx + 2 + hash2(seed + s, 9.1) * (bw - 4)
        const sy = by + 2 + hash2(seed + s, 11.4) * (bh - 4)
        const sw = 1 + hash2(seed + s, 13.7) * 5
        const sh = 1 + hash2(seed + s, 15.2) * 2.5
        const dark = hash2(seed + s, 17.8) > 0.42
        ctx.fillStyle = dark ? 'rgba(55,14,10,0.2)' : 'rgba(225,180,152,0.14)'
        ctx.fillRect(sx, sy, sw, sh)
      }

      // Subtle lime efflorescence dust on occasional bricks
      if (hash2(seed, 23.3) > 0.72) {
        const ex = bx + hash2(seed, 29.1) * bw * 0.5
        const ey = by + hash2(seed, 31.7) * bh * 0.4
        const eg = ctx.createRadialGradient(ex + 18, ey + 10, 2, ex + 18, ey + 10, 28)
        eg.addColorStop(0, 'rgba(218,210,196,0.18)')
        eg.addColorStop(1, 'rgba(218,210,196,0)')
        ctx.fillStyle = eg
        ctx.fillRect(bx, by, bw, bh)
      }

      // Height map brick face (raised above recessed mortar)
      const hVal = Math.round(186 + hash2(seed, 41.2) * 52)
      hctx.fillStyle = `rgb(${hVal},${hVal},${hVal})`
      hctx.beginPath()
      hctx.roundRect(bx + 1, by + 1, bw - 2, bh - 2, 3)
      hctx.fill()

      // Micro relief inside brick face
      for (let p = 0; p < 20; p++) {
        const px = bx + 3 + hash2(seed + p, 51.3) * (bw - 6)
        const py = by + 3 + hash2(seed + p, 53.9) * (bh - 6)
        const pv = hVal + Math.round((hash2(seed + p, 57.1) - 0.5) * 44)
        hctx.fillStyle = `rgb(${pv},${pv},${pv})`
        hctx.fillRect(px, py, 3, 2)
      }

      // Roughness per brick (matte terracotta clay ~0.72 - 0.90)
      const rv = Math.round(182 + hash2(seed, 61.5) * 48)
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`
      rctx.fillRect(bx, by, bw, bh)
    }
  }

  // Sobel normal map derived from heightCanvas
  const hData = hctx.getImageData(0, 0, W, H).data
  const normalCanvas = document.createElement('canvas')
  normalCanvas.width = W
  normalCanvas.height = H
  const nctx = normalCanvas.getContext('2d')!
  const nImg = nctx.createImageData(W, H)
  const nd = nImg.data
  const strength = 3.2
  const sampleH = (x: number, y: number): number => {
    const wx = ((x % W) + W) % W
    const wy = ((y % H) + H) % H
    return hData[(wy * W + wx) * 4] / 255
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const tl = sampleH(x - 1, y - 1)
      const t = sampleH(x, y - 1)
      const tr = sampleH(x + 1, y - 1)
      const l = sampleH(x - 1, y)
      const r = sampleH(x + 1, y)
      const bl = sampleH(x - 1, y + 1)
      const b = sampleH(x, y + 1)
      const br = sampleH(x + 1, y + 1)
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength
      const dz = 1
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz)
      const idx = (y * W + x) * 4
      nd[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255)
      nd[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255)
      nd[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255)
      nd[idx + 3] = 255
    }
  }
  nctx.putImageData(nImg, 0, 0)

  // --- Weathered stone coping / plinth texture ---
  const stoneCanvas = document.createElement('canvas')
  stoneCanvas.width = 256
  stoneCanvas.height = 256
  const sctx = stoneCanvas.getContext('2d')!
  const sbCanvas = document.createElement('canvas')
  sbCanvas.width = 256
  sbCanvas.height = 256
  const sbctx = sbCanvas.getContext('2d')!
  sctx.fillStyle = '#aba396'
  sctx.fillRect(0, 0, 256, 256)
  sbctx.fillStyle = '#808080'
  sbctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 4200; i++) {
    const x = hash2(i, 4.4) * 256
    const y = hash2(i, 8.8) * 256
    const sz = 1 + hash2(i, 12.1) * 4
    const v = 135 + Math.floor(hash2(i, 16.5) * 68)
    sctx.fillStyle = `rgba(${v},${v - 4},${v - 11},0.35)`
    sctx.fillRect(x, y, sz, sz)
    const bv = 96 + Math.floor(hash2(i, 21.3) * 80)
    sbctx.fillStyle = `rgb(${bv},${bv},${bv})`
    sbctx.fillRect(x, y, sz, sz)
  }
  // Faint expansion seams on stone blocks
  sctx.strokeStyle = 'rgba(72,66,58,0.45)'
  sctx.lineWidth = 2
  sbctx.strokeStyle = '#303030'
  sbctx.lineWidth = 2
  for (let x = 0; x <= 256; x += 64) {
    sctx.beginPath()
    sctx.moveTo(x, 0)
    sctx.lineTo(x, 256)
    sctx.stroke()
    sbctx.beginPath()
    sbctx.moveTo(x, 0)
    sbctx.lineTo(x, 256)
    sbctx.stroke()
  }

  const configure = (tex: THREE.CanvasTexture, isColor: boolean) => {
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
    tex.anisotropy = maxAniso
    tex.needsUpdate = true
    return tex
  }

  return {
    brickMap: configure(new THREE.CanvasTexture(colorCanvas), true),
    brickNormal: configure(new THREE.CanvasTexture(normalCanvas), false),
    brickRough: configure(new THREE.CanvasTexture(roughCanvas), false),
    stoneMap: configure(new THREE.CanvasTexture(stoneCanvas), true),
    stoneBump: configure(new THREE.CanvasTexture(sbCanvas), false),
  }
}

function makeScaledBox(sx: number, sy: number, sz: number, tileU: number, tileV: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(sx, sy, sz)
  const uv = geo.attributes.uv as THREE.BufferAttribute
  const dims: [number, number][] = [
    [sz, sy],
    [sz, sy],
    [sx, sz],
    [sx, sz],
    [sx, sy],
    [sx, sy],
  ]
  for (let face = 0; face < 6; face++) {
    for (let v = 0; v < 4; v++) {
      const i = face * 4 + v
      uv.setXY(i, (uv.getX(i) * dims[face][0]) / tileU, (uv.getY(i) * dims[face][1]) / tileV)
    }
  }
  uv.needsUpdate = true
  geo.computeTangents()
  return geo
}

interface WallSegment {
  key: string
  x: number
  z: number
  sx: number
  sz: number
}

const WALL_SEGMENTS: WallSegment[] = [
  { key: 'west', x: MIN_X, z: (MIN_Z + MAX_Z) * 0.5, sx: WALL_THICK, sz: MAX_Z - MIN_Z + WALL_THICK },
  { key: 'east', x: MAX_X, z: (MIN_Z + MAX_Z) * 0.5, sx: WALL_THICK, sz: MAX_Z - MIN_Z + WALL_THICK },
  { key: 'south', x: 0, z: MAX_Z, sx: MAX_X - MIN_X + WALL_THICK, sz: WALL_THICK },
  { key: 'north-w', x: (MIN_X - GATE_HALF_W) * 0.5, z: MIN_Z, sx: GATE_HALF_W - MIN_X, sz: WALL_THICK },
  { key: 'north-e', x: (MAX_X + GATE_HALF_W) * 0.5, z: MIN_Z, sx: MAX_X - GATE_HALF_W, sz: WALL_THICK },
]

interface PillarSpec {
  x: number
  z: number
  w: number
  h: number
  isGate?: boolean
  isCorner?: boolean
}

function buildPillars(): PillarSpec[] {
  const out: PillarSpec[] = []
  const pushUnique = (p: PillarSpec) => {
    if (out.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 2)) return
    out.push(p)
  }

  // Corners (massive bastion piers)
  pushUnique({ x: MIN_X, z: MIN_Z, w: 3.1, h: 8.2, isCorner: true })
  pushUnique({ x: MAX_X, z: MIN_Z, w: 3.1, h: 8.2, isCorner: true })
  pushUnique({ x: MIN_X, z: MAX_Z, w: 3.1, h: 8.2, isCorner: true })
  pushUnique({ x: MAX_X, z: MAX_Z, w: 3.1, h: 8.2, isCorner: true })

  // Twin North Parkour Gateway piers
  pushUnique({ x: -GATE_HALF_W - 0.95, z: MIN_Z, w: 2.9, h: 8.8, isGate: true })
  pushUnique({ x: GATE_HALF_W + 0.95, z: MIN_Z, w: 2.9, h: 8.8, isGate: true })

  // Along West and East walls every ~27.5 studs
  for (let z = MIN_Z + 27.5; z < MAX_Z - 14; z += 27.5) {
    pushUnique({ x: MIN_X, z, w: 2.45, h: 7.75 })
    pushUnique({ x: MAX_X, z, w: 2.45, h: 7.75 })
  }

  // Along South wall
  for (let x = MIN_X + 26; x < MAX_X - 14; x += 26) {
    pushUnique({ x, z: MAX_Z, w: 2.45, h: 7.75 })
  }

  // Along North-West and North-East wings
  for (let x = MIN_X + 30; x < -GATE_HALF_W - 14; x += 30) {
    pushUnique({ x, z: MIN_Z, w: 2.45, h: 7.75 })
  }
  for (let x = GATE_HALF_W + 30; x < MAX_X - 14; x += 30) {
    pushUnique({ x, z: MIN_Z, w: 2.45, h: 7.75 })
  }

  return out
}

export function BaseplateWall() {
  const { gl } = useThree()
  const maxAniso = useMemo(() => Math.min(8, gl.capabilities.getMaxAnisotropy()), [gl])

  const assets = useMemo(() => {
    const tex = createBrickTextures(maxAniso)
    const brickMat = new THREE.MeshStandardMaterial({
      map: tex.brickMap,
      normalMap: tex.brickNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: tex.brickRough,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.45,
    })

    const pillarBrickMat = new THREE.MeshStandardMaterial({
      map: tex.brickMap,
      normalMap: tex.brickNormal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: tex.brickRough,
      roughness: 0.86,
      metalness: 0.02,
      color: '#ebd5cb',
      envMapIntensity: 0.48,
    })

    const stoneMat = new THREE.MeshStandardMaterial({
      map: tex.stoneMap,
      bumpMap: tex.stoneBump,
      bumpScale: 0.16,
      roughness: 0.92,
      metalness: 0.04,
      color: '#c9c1b4',
      envMapIntensity: 0.42,
    })

    const plinthMat = new THREE.MeshStandardMaterial({
      map: tex.stoneMap,
      bumpMap: tex.stoneBump,
      bumpScale: 0.22,
      roughness: 0.95,
      metalness: 0.02,
      color: '#8f8b80',
      envMapIntensity: 0.35,
    })

    const ironMat = new THREE.MeshStandardMaterial({
      color: '#26282e',
      roughness: 0.42,
      metalness: 0.84,
      envMapIntensity: 1.1,
    })

    const lanternGlassMat = new THREE.MeshStandardMaterial({
      color: '#ffe5a3',
      emissive: '#ffb84d',
      emissiveIntensity: 1.45,
      roughness: 0.18,
      metalness: 0.05,
    })

    // Build scaled box geometries per wall segment so brick courses stay uniformly sized everywhere
    const brickTileU = 6.2
    const brickTileV = 5.6
    const segments = WALL_SEGMENTS.map((seg) => ({
      seg,
      wallGeo: makeScaledBox(seg.sx, BRICK_H, seg.sz, brickTileU, brickTileV),
      plinthGeo: makeScaledBox(
        seg.sx + 0.55,
        PLINTH_H,
        seg.sz + 0.55,
        6,
        3,
      ),
      copingGeo: makeScaledBox(
        seg.sx + 0.65,
        COPING_H,
        seg.sz + 0.65,
        6,
        2,
      ),
      trimGeo: makeScaledBox(
        seg.sx + 0.28,
        0.22,
        seg.sz + 0.28,
        6,
        2,
      ),
    }))

    const pillars = buildPillars()
    const pillarGeos = new Map<string, { body: THREE.BoxGeometry; base: THREE.BoxGeometry; cap: THREE.BoxGeometry; finial: THREE.BoxGeometry }>()
    for (const p of pillars) {
      const k = `${p.w}_${p.h}`
      if (!pillarGeos.has(k)) {
        pillarGeos.set(k, {
          body: makeScaledBox(p.w, p.h - 0.55, p.w, brickTileU, brickTileV),
          base: makeScaledBox(p.w + 0.45, PLINTH_H + 0.2, p.w + 0.45, 5, 2),
          cap: makeScaledBox(p.w + 0.65, 0.52, p.w + 0.65, 5, 2),
          finial: makeScaledBox(p.w + 0.12, 0.3, p.w + 0.12, 4, 2),
        })
      }
    }

    const lanternBaseGeo = new THREE.CylinderGeometry(0.45, 0.58, 0.28, 6)
    const lanternGlassGeo = new THREE.CylinderGeometry(0.36, 0.3, 0.72, 6)
    const lanternRoofGeo = new THREE.ConeGeometry(0.62, 0.55, 6)

    return {
      tex,
      brickMat,
      pillarBrickMat,
      stoneMat,
      plinthMat,
      ironMat,
      lanternGlassMat,
      segments,
      pillars,
      pillarGeos,
      lanternBaseGeo,
      lanternGlassGeo,
      lanternRoofGeo,
    }
  }, [maxAniso])

  useEffect(() => {
    return () => {
      assets.tex.brickMap.dispose()
      assets.tex.brickNormal.dispose()
      assets.tex.brickRough.dispose()
      assets.tex.stoneMap.dispose()
      assets.tex.stoneBump.dispose()
      assets.brickMat.dispose()
      assets.pillarBrickMat.dispose()
      assets.stoneMat.dispose()
      assets.plinthMat.dispose()
      assets.ironMat.dispose()
      assets.lanternGlassMat.dispose()
      for (const s of assets.segments) {
        s.wallGeo.dispose()
        s.plinthGeo.dispose()
        s.copingGeo.dispose()
        s.trimGeo.dispose()
      }
      for (const pg of assets.pillarGeos.values()) {
        pg.body.dispose()
        pg.base.dispose()
        pg.cap.dispose()
        pg.finial.dispose()
      }
      assets.lanternBaseGeo.dispose()
      assets.lanternGlassGeo.dispose()
      assets.lanternRoofGeo.dispose()
    }
  }, [assets])

  return (
    <group name="baseplate-brick-wall">
      {assets.segments.map(({ seg, wallGeo, plinthGeo, copingGeo, trimGeo }) => (
        <group key={seg.key} position={[seg.x, 0, seg.z]}>
          {/* Grounded stone plinth embedded below y=0 */}
          <mesh
            geometry={plinthGeo}
            material={assets.plinthMat}
            position={[0, 0.1, 0]}
            castShadow
            receiveShadow
          />
          {/* Decorative mortar/stone band at bottom of brick course */}
          <mesh
            geometry={trimGeo}
            material={assets.stoneMat}
            position={[0, 0.64, 0]}
            receiveShadow
          />
          {/* Main reddish terracotta running-bond brick wall */}
          <mesh
            geometry={wallGeo}
            material={assets.brickMat}
            position={[0, 0.55 + BRICK_H * 0.5, 0]}
            castShadow
            receiveShadow
          />
          {/* Overhanging chamfered limestone coping cap */}
          <mesh
            geometry={copingGeo}
            material={assets.stoneMat}
            position={[0, WALL_HEIGHT - COPING_H * 0.5, 0]}
            castShadow
            receiveShadow
          />
        </group>
      ))}

      {assets.pillars.map((p, idx) => {
        const pg = assets.pillarGeos.get(`${p.w}_${p.h}`)!
        return (
          <group key={idx} position={[p.x, 0, p.z]}>
            <mesh
              geometry={pg.base}
              material={assets.plinthMat}
              position={[0, 0.18, 0]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={pg.body}
              material={assets.pillarBrickMat}
              position={[0, (p.h - 0.55) * 0.5, 0]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={pg.cap}
              material={assets.stoneMat}
              position={[0, p.h - 0.29, 0]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={pg.finial}
              material={assets.stoneMat}
              position={[0, p.h + 0.12, 0]}
              castShadow
              receiveShadow
            />
            {p.isGate && (
              <group position={[0, p.h + 0.28, 0]}>
                <mesh geometry={assets.lanternBaseGeo} material={assets.ironMat} position={[0, 0.14, 0]} castShadow />
                <mesh geometry={assets.lanternGlassGeo} material={assets.lanternGlassMat} position={[0, 0.62, 0]} />
                <mesh geometry={assets.lanternRoofGeo} material={assets.ironMat} position={[0, 1.24, 0]} castShadow />
              </group>
            )}
          </group>
        )
      })}
    </group>
  )
}
