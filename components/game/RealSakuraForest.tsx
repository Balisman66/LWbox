'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { loadCachedTexture } from '@/lib/game/glbCache'
import { getTreeSites, type TreeSite } from './Trees'
import { runWhenIdle, yieldToFrame } from '@/lib/game/cacheCleanup'
import { warmGroupProgressive } from '@/lib/game/gpuWarm'

const BARK_DIFFUSE_URL = '/roblox/textures/sakura-barkcolor.png'
const BARK_NORMAL_URL = '/roblox/textures/sakura-barknormal.png'

// Posicion exacta del 1 arbol Sakura autentico (Sakura_Mistico.glb) para no solapar copias encima
export const HERO_SAKURA_CLEAR_X = 27
export const HERO_SAKURA_CLEAR_Z = 10
export const HERO_SAKURA_CLEAR_R = 13.5

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function normalizeForMerge(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIdx = g.index ? g.toNonIndexed() : g.clone()
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals()
  const count = nonIdx.attributes.position.count
  if (!nonIdx.attributes.uv) {
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2))
  }
  for (const key of Object.keys(nonIdx.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      nonIdx.deleteAttribute(key)
    }
  }
  g.dispose()
  return nonIdx
}

function makeTaperedBranch(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points)
  const g = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false)
  const pos = g.attributes.position as THREE.BufferAttribute
  const center = new THREE.Vector3()
  const v = new THREE.Vector3()

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs
    curve.getPointAt(t, center)
    const r = rStart + (rEnd - rStart) * Math.pow(t, 0.85)
    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * (radialSegs + 1) + j
      v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(r).add(center)
      pos.setXYZ(idx, v.x, v.y, v.z)
    }
  }
  pos.needsUpdate = true
  g.computeVertexNormals()
  return normalizeForMerge(g)
}

function createBlossomSprayTexture(variant: 0 | 1 | 2): THREE.CanvasTexture {
  const size = 256
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.clearRect(0, 0, size, size)

  const r = rng(variant === 0 ? 4411 : variant === 1 ? 8823 : 1937)
  const palettes = [
    ['#ffd1e4', '#ffa8cd', '#ff80b5', '#fff2f7', '#e85d99'],
    ['#ffe6f0', '#ffc2dd', '#fff5f9', '#ffa6cc', '#f071a8'],
    ['#ffb3d4', '#ff7fb8', '#ffe3ef', '#f55c9e', '#fff8fb'],
  ]
  const pal = palettes[variant]

  g.strokeStyle = 'rgba(72, 42, 40, 0.85)'
  g.lineCap = 'round'
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + r() * 0.4
    g.lineWidth = 2.5 + r() * 2.5
    g.beginPath()
    g.moveTo(128, 128)
    g.quadraticCurveTo(
      128 + Math.cos(a + 0.2) * 48,
      128 + Math.sin(a + 0.2) * 48,
      128 + Math.cos(a) * (76 + r() * 28),
      128 + Math.sin(a) * (76 + r() * 28),
    )
    g.stroke()
  }

  const drawFlower = (cx: number, cy: number, rad: number, rot: number, color: string, centerCol: string) => {
    g.save()
    g.translate(cx, cy)
    g.rotate(rot)
    for (let p = 0; p < 5; p++) {
      g.save()
      g.rotate((p / 5) * Math.PI * 2)
      const grad = g.createRadialGradient(0, -rad * 0.35, 0.5, 0, -rad * 0.55, rad)
      grad.addColorStop(0, centerCol)
      grad.addColorStop(0.55, color)
      grad.addColorStop(1, '#fff5f9')
      g.fillStyle = grad
      g.beginPath()
      g.moveTo(0, 0)
      g.bezierCurveTo(-rad * 0.58, -rad * 0.28, -rad * 0.52, -rad * 0.96, -rad * 0.12, -rad)
      g.lineTo(0, -rad * 0.84)
      g.lineTo(rad * 0.12, -rad)
      g.bezierCurveTo(rad * 0.52, -rad * 0.96, rad * 0.58, -rad * 0.28, 0, 0)
      g.closePath()
      g.fill()
      g.restore()
    }
    g.fillStyle = '#d93878'
    g.beginPath()
    g.arc(0, 0, rad * 0.18, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#ffe082'
    for (let s = 0; s < 5; s++) {
      const sa = (s / 5) * Math.PI * 2 + 0.3
      g.beginPath()
      g.arc(Math.cos(sa) * rad * 0.22, Math.sin(sa) * rad * 0.22, rad * 0.06, 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
  }

  for (let i = 0; i < 20; i++) {
    const a = r() * Math.PI * 2
    const d = Math.pow(r(), 0.72) * 86
    drawFlower(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 16 + r() * 14, r() * Math.PI * 2, pal[1], pal[4])
  }

  for (let i = 0; i < 18; i++) {
    const a = r() * Math.PI * 2
    const d = Math.pow(r(), 0.65) * 92
    drawFlower(
      128 + Math.cos(a) * d,
      128 + Math.sin(a) * d,
      15 + r() * 14,
      r() * Math.PI * 2,
      pal[Math.floor(r() * 4)],
      pal[4],
    )
  }

  g.fillStyle = '#73ab58'
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2
    const d = 40 + r() * 48
    g.save()
    g.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d)
    g.rotate(a + 0.4)
    g.beginPath()
    g.ellipse(0, 0, 12, 5, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

// Sombra moteada suave proyectada en el suelo bajo cada copa Sakura (cero costo de shadow-map y sin bugs)
function createCanopyShadowTexture(): THREE.CanvasTexture {
  const size = 128
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.clearRect(0, 0, size, size)

  const base = g.createRadialGradient(64, 64, 8, 64, 64, 60)
  base.addColorStop(0, 'rgba(20, 32, 22, 0.34)')
  base.addColorStop(0.52, 'rgba(20, 32, 22, 0.22)')
  base.addColorStop(0.82, 'rgba(20, 32, 22, 0.08)')
  base.addColorStop(1, 'rgba(20, 32, 22, 0)')
  g.fillStyle = base
  g.fillRect(0, 0, size, size)

  // Toque moteado de hojas/flores dejando pasar pequeños rayos de luz
  const r = rng(31415)
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2
    const d = r() * 40
    const rad = 8 + r() * 14
    const gr = g.createRadialGradient(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 1, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rad)
    gr.addColorStop(0, 'rgba(18, 28, 20, 0.16)')
    gr.addColorStop(1, 'rgba(18, 28, 20, 0)')
    g.fillStyle = gr
    g.beginPath()
    g.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rad, 0, Math.PI * 2)
    g.fill()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function makeBlossomCluster(
  center: THREE.Vector3,
  radius: number,
  seed: number,
  droop = 0,
): THREE.BufferGeometry[] {
  const r = rng(seed)
  const cards: THREE.BufferGeometry[] = []
  const count = droop > 0 ? 5 : 4
  for (let i = 0; i < count; i++) {
    const w = radius * (droop > 0 ? 1.05 : 1.38)
    const h = radius * (droop > 0 ? 1.75 : 1.24)
    const p = new THREE.PlaneGeometry(w, h, 2, 2)
    const pos = p.attributes.position as THREE.BufferAttribute
    for (let k = 0; k < pos.count; k++) {
      const px = pos.getX(k)
      const py = pos.getY(k)
      const bend = (-(px * px + py * py) * (droop > 0 ? 0.14 : 0.22)) / Math.max(0.5, radius)
      pos.setZ(k, bend)
    }
    p.computeVertexNormals()
    const m = new THREE.Matrix4()
    const rot = new THREE.Euler(
      droop > 0 ? (r() - 0.5) * 0.35 : (r() - 0.5) * 0.95 + (i === 0 ? -Math.PI * 0.38 : 0),
      (i / count) * Math.PI + r() * 0.65,
      (r() - 0.5) * 0.4,
    )
    const off = new THREE.Vector3(
      (r() - 0.5) * radius * 0.38,
      droop > 0 ? -radius * 0.55 - r() * droop * 0.4 : (r() - 0.5) * radius * 0.3,
      (r() - 0.5) * radius * 0.38,
    )
    m.compose(center.clone().add(off), new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(1, 1, 1))
    p.applyMatrix4(m)
    cards.push(normalizeForMerge(p))
  }
  return cards
}

interface SakuraArchetype {
  barkGeo: THREE.BufferGeometry
  blossomGeo: THREE.BufferGeometry
  texVariant: 0 | 1 | 2
}

interface PrecomputedTreeInstance {
  x: number
  y: number
  z: number
  scale: number
  yaw: number
  tiltX: number
  tiltZ: number
  phase: number
}

function buildSakuraArchetype(type: 0 | 1 | 2 | 3): SakuraArchetype {
  const r = rng(1000 + type * 977)
  const woodParts: THREE.BufferGeometry[] = []
  const blossomParts: THREE.BufferGeometry[] = []

  const rootCount = type === 2 ? 5 : 4
  for (let i = 0; i < rootCount; i++) {
    const a = (i / rootCount) * Math.PI * 2 + r() * 0.4
    const len = type === 0 ? 1.45 : type === 2 ? 1.75 : 1.15
    woodParts.push(
      makeTaperedBranch(
        [
          new THREE.Vector3(0, 0.75, 0),
          new THREE.Vector3(Math.cos(a) * len * 0.55, 0.28, Math.sin(a) * len * 0.55),
          new THREE.Vector3(Math.cos(a) * len, -0.15, Math.sin(a) * len),
        ],
        0.26,
        0.07,
        5,
        5,
      ),
    )
  }

  const addBranchWithBlossoms = (
    origin: THREE.Vector3,
    mid: THREE.Vector3,
    tip: THREE.Vector3,
    r0: number,
    r1: number,
    clusterRadius: number,
    droop = 0,
  ) => {
    woodParts.push(makeTaperedBranch([origin, mid, tip], r0, r1, 6, 5))
    blossomParts.push(...makeBlossomCluster(tip, clusterRadius, Math.floor(r() * 99999), droop))
    const subDir = tip.clone().sub(mid).normalize()
    const side = new THREE.Vector3(-subDir.z, 0.4, subDir.x).normalize()
    const forkStart = mid.clone().lerp(tip, 0.55)
    const forkTip = forkStart
      .clone()
      .addScaledVector(side, 1.35 + r() * 0.85)
      .add(new THREE.Vector3(0, droop > 0 ? -0.25 : 0.75 + r() * 0.5, 0))
    woodParts.push(
      makeTaperedBranch(
        [forkStart, forkStart.clone().lerp(forkTip, 0.5).add(new THREE.Vector3(0, 0.25, 0)), forkTip],
        r0 * 0.52,
        r1 * 0.7,
        4,
        4,
      ),
    )
    blossomParts.push(...makeBlossomCluster(forkTip, clusterRadius * 0.82, Math.floor(r() * 99999), droop))
  }

  if (type === 0) {
    woodParts.push(
      makeTaperedBranch(
        [
          new THREE.Vector3(0, -0.15, 0),
          new THREE.Vector3(0.35, 1.85, -0.2),
          new THREE.Vector3(-0.2, 3.65, 0.28),
          new THREE.Vector3(0.15, 5.15, 0.1),
        ],
        0.52,
        0.2,
        9,
        7,
      ),
    )
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + r() * 0.35
      const reach = 3.0 + r() * 1.15
      const origin = new THREE.Vector3(0, 3.1 + r() * 1.45, 0)
      const mid = origin
        .clone()
        .add(new THREE.Vector3(Math.cos(a) * reach * 0.55, 0.95 + r() * 0.35, Math.sin(a) * reach * 0.55))
      const tip = origin
        .clone()
        .add(new THREE.Vector3(Math.cos(a) * reach, 1.85 + r() * 0.85, Math.sin(a) * reach))
      addBranchWithBlossoms(origin, mid, tip, 0.23, 0.06, 2.05 + r() * 0.4)
    }
    blossomParts.push(...makeBlossomCluster(new THREE.Vector3(0.1, 6.2, 0.1), 2.35, 701))
  } else if (type === 1) {
    woodParts.push(
      makeTaperedBranch(
        [
          new THREE.Vector3(0, -0.15, 0),
          new THREE.Vector3(-0.45, 2.1, 0.3),
          new THREE.Vector3(0.35, 4.4, -0.2),
          new THREE.Vector3(0.05, 6.1, 0.1),
        ],
        0.48,
        0.18,
        10,
        7,
      ),
    )
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + r() * 0.28
      const reach = 2.8 + r() * 1.0
      const origin = new THREE.Vector3(0.08, 4.5 + r() * 1.1, 0)
      const mid = origin.clone().add(new THREE.Vector3(Math.cos(a) * reach * 0.58, 1.05, Math.sin(a) * reach * 0.58))
      const tip = origin
        .clone()
        .add(new THREE.Vector3(Math.cos(a) * reach, -0.15 + r() * 0.5, Math.sin(a) * reach))
      addBranchWithBlossoms(origin, mid, tip, 0.2, 0.05, 1.9 + r() * 0.35, 1.35)
    }
    blossomParts.push(...makeBlossomCluster(new THREE.Vector3(0.1, 6.3, 0.1), 2.15, 702, 0.65))
  } else if (type === 2) {
    const dirA = new THREE.Vector3(-0.7, 1, 0.35).normalize()
    const dirB = new THREE.Vector3(0.75, 1, -0.25).normalize()
    const forkTopA = new THREE.Vector3(-2.15, 4.85, 0.95)
    const forkTopB = new THREE.Vector3(2.35, 4.45, -0.85)
    woodParts.push(
      makeTaperedBranch(
        [
          new THREE.Vector3(0, -0.15, 0),
          new THREE.Vector3(-0.5, 1.5, 0.15),
          new THREE.Vector3(-1.35, 3.25, 0.65),
          forkTopA,
        ],
        0.48,
        0.18,
        8,
        7,
      ),
      makeTaperedBranch(
        [
          new THREE.Vector3(0, -0.15, 0),
          new THREE.Vector3(0.45, 1.4, -0.15),
          new THREE.Vector3(1.5, 3.0, -0.55),
          forkTopB,
        ],
        0.44,
        0.16,
        8,
        7,
      ),
    )
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + r() * 0.4
      const tipA = forkTopA.clone().add(new THREE.Vector3(Math.cos(a) * 2.25, 1.2 + r() * 0.8, Math.sin(a) * 2.25))
      addBranchWithBlossoms(forkTopA, forkTopA.clone().lerp(tipA, 0.5).addScaledVector(dirA, 0.3), tipA, 0.19, 0.05, 1.95)
      const tipB = forkTopB
        .clone()
        .add(new THREE.Vector3(Math.cos(a + 1.0) * 2.15, 1.1 + r() * 0.8, Math.sin(a + 1.0) * 2.15))
      addBranchWithBlossoms(forkTopB, forkTopB.clone().lerp(tipB, 0.5).addScaledVector(dirB, 0.3), tipB, 0.18, 0.05, 1.85)
    }
    blossomParts.push(...makeBlossomCluster(forkTopA.clone().add(new THREE.Vector3(0, 1.05, 0)), 2.2, 703))
    blossomParts.push(...makeBlossomCluster(forkTopB.clone().add(new THREE.Vector3(0, 1.05, 0)), 2.1, 704))
  } else {
    woodParts.push(
      makeTaperedBranch(
        [
          new THREE.Vector3(0, -0.15, 0),
          new THREE.Vector3(0.22, 1.5, 0.18),
          new THREE.Vector3(-0.18, 3.0, -0.12),
          new THREE.Vector3(0.08, 4.3, 0.05),
        ],
        0.34,
        0.13,
        8,
        6,
      ),
    )
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + r() * 0.45
      const reach = 2.0 + r() * 0.75
      const origin = new THREE.Vector3(0, 2.75 + r() * 0.9, 0)
      const mid = origin.clone().add(new THREE.Vector3(Math.cos(a) * reach * 0.55, 0.65, Math.sin(a) * reach * 0.55))
      const tip = origin
        .clone()
        .add(new THREE.Vector3(Math.cos(a) * reach, 1.45 + r() * 0.55, Math.sin(a) * reach))
      addBranchWithBlossoms(origin, mid, tip, 0.16, 0.045, 1.7 + r() * 0.3)
    }
    blossomParts.push(...makeBlossomCluster(new THREE.Vector3(0.06, 4.95, 0.05), 1.9, 705))
  }

  const barkGeo = mergeGeometries(woodParts, false)
  const blossomGeo = mergeGeometries(blossomParts, false)
  for (const g of woodParts) g.dispose()
  for (const g of blossomParts) g.dispose()

  const texVariant: 0 | 1 | 2 = type === 1 ? 1 : type === 2 ? 2 : 0
  return {
    barkGeo: barkGeo ?? new THREE.CylinderGeometry(0.2, 0.45, 5, 6),
    blossomGeo: blossomGeo ?? new THREE.SphereGeometry(2, 8, 6),
    texVariant,
  }
}

interface SakuraBuiltAssets {
  barkMat: THREE.MeshStandardMaterial
  blossomTex: THREE.CanvasTexture[]
  blossomMats: THREE.MeshStandardMaterial[]
  archetypes: SakuraArchetype[]
  instances: PrecomputedTreeInstance[][]
  shadowTex: THREE.CanvasTexture
  shadowGeo: THREE.PlaneGeometry
  shadowMat: THREE.MeshBasicMaterial
}

export function RealSakuraForest({ active = true }: { active?: boolean }) {
  const { gl, scene, camera } = useThree()
  const groupRef = useRef<THREE.Group>(null)
  const warmedRef = useRef(false)
  const [barkTextures, setBarkTextures] = useState<[THREE.Texture, THREE.Texture] | null>(null)
  const [assets, setAssets] = useState<SakuraBuiltAssets | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([loadCachedTexture(BARK_DIFFUSE_URL), loadCachedTexture(BARK_NORMAL_URL)])
      .then(([diff, norm]) => {
        if (!cancelled) setBarkTextures([diff, norm])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Ensamblado incremental UNA sola vez cediendo control entre frames para no trabar el juego
  useEffect(() => {
    if (!barkTextures || assets) return
    let cancelled = false

    const buildAsync = async () => {
      const [barkDiff, barkNorm] = barkTextures

      const bd = barkDiff.clone()
      bd.colorSpace = THREE.SRGBColorSpace
      bd.wrapS = THREE.RepeatWrapping
      bd.wrapT = THREE.RepeatWrapping
      bd.repeat.set(1.2, 2.4)
      bd.needsUpdate = true

      const bn = barkNorm.clone()
      bn.colorSpace = THREE.NoColorSpace
      bn.wrapS = THREE.RepeatWrapping
      bn.wrapT = THREE.RepeatWrapping
      bn.repeat.set(1.2, 2.4)
      bn.needsUpdate = true

      const barkMat = new THREE.MeshStandardMaterial({
        map: bd,
        normalMap: bn,
        normalScale: new THREE.Vector2(1.1, 1.1),
        color: '#b89490',
        roughness: 0.9,
        metalness: 0,
        envMapIntensity: 0.4,
      })

      await yieldToFrame()
      if (cancelled) { bd.dispose(); bn.dispose(); barkMat.dispose(); return }
      const blossomTex0 = createBlossomSprayTexture(0)
      await yieldToFrame()
      if (cancelled) { bd.dispose(); bn.dispose(); barkMat.dispose(); blossomTex0.dispose(); return }
      const blossomTex1 = createBlossomSprayTexture(1)
      await yieldToFrame()
      if (cancelled) { bd.dispose(); bn.dispose(); barkMat.dispose(); blossomTex0.dispose(); blossomTex1.dispose(); return }
      const blossomTex2 = createBlossomSprayTexture(2)

      const blossomTex = [blossomTex0, blossomTex1, blossomTex2]
      const blossomMats = blossomTex.map(
        (tex) =>
          new THREE.MeshStandardMaterial({
            map: tex,
            alphaTest: 0.3,
            side: THREE.DoubleSide,
            roughness: 0.72,
            metalness: 0,
            envMapIntensity: 0.55,
          }),
      )

      const archetypes: SakuraArchetype[] = []
      for (const t of [0, 1, 2, 3] as const) {
        await yieldToFrame()
        if (cancelled) {
          bd.dispose(); bn.dispose(); barkMat.dispose()
          blossomTex.forEach((tx) => tx.dispose())
          blossomMats.forEach((m) => m.dispose())
          archetypes.forEach((a) => { a.barkGeo.dispose(); a.blossomGeo.dispose() })
          return
        }
        archetypes.push(buildSakuraArchetype(t))
      }

      const sites = getTreeSites().filter(
        (s) => s.y > 0 || Math.hypot(s.x - HERO_SAKURA_CLEAR_X, s.z - HERO_SAKURA_CLEAR_Z) > HERO_SAKURA_CLEAR_R,
      )
      const buckets: TreeSite[][] = [[], [], [], []]
      sites.forEach((site, i) => {
        const r = rng(site.seed)
        const bucket = site.isIsland ? (r() > 0.42 ? 3 : r() > 0.5 ? 1 : 0) : i % 4
        buckets[bucket].push(site)
      })

      const instances: PrecomputedTreeInstance[][] = buckets.map((list) =>
        list.map((site) => {
          const r = rng(site.seed + 17)
          return {
            x: site.x,
            y: site.y,
            z: site.z,
            scale: site.isIsland ? 0.85 + r() * 0.38 : 0.92 + r() * 0.52,
            tiltX: (r() - 0.5) * 0.05,
            yaw: r() * Math.PI * 2,
            tiltZ: (r() - 0.5) * 0.05,
            phase: site.seed * 0.01,
          }
        }),
      )

      const shadowTex = createCanopyShadowTexture()
      const shadowGeo = new THREE.PlaneGeometry(1, 1)
      shadowGeo.rotateX(-Math.PI / 2)
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })

      if (cancelled) {
        bd.dispose(); bn.dispose(); barkMat.dispose()
        blossomTex.forEach((tx) => tx.dispose())
        blossomMats.forEach((m) => m.dispose())
        archetypes.forEach((a) => { a.barkGeo.dispose(); a.blossomGeo.dispose() })
        shadowTex.dispose(); shadowGeo.dispose(); shadowMat.dispose()
        return
      }

      setAssets({ barkMat, blossomTex, blossomMats, archetypes, instances, shadowTex, shadowGeo, shadowMat })
    }

    void buildAsync()
    return () => {
      cancelled = true
    }
  }, [barkTextures, assets])

  const barkRefs = useRef<(THREE.InstancedMesh | null)[]>([])
  const blossomRefs = useRef<(THREE.InstancedMesh | null)[]>([])
  const shadowRefs = useRef<(THREE.InstancedMesh | null)[]>([])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const frameRef = useRef(0)

  useEffect(() => {
    if (!assets) return
    // Desplazamiento exacto opuesto al sol en Scene.tsx (+32, +62, +26) -> (-0.516, -0.419) por stud de altura
    const sunOffX = -32 / 62
    const sunOffZ = -26 / 62
    const canopyHeights = [5.4, 5.2, 5.0, 4.4]
    const canopyRadii = [9.2, 8.6, 9.6, 6.8]

    assets.instances.forEach((list, bIdx) => {
      const bm = barkRefs.current[bIdx]
      const fm = blossomRefs.current[bIdx]
      const sm = shadowRefs.current[bIdx]
      list.forEach((t, i) => {
        dummy.position.set(t.x, t.y, t.z)
        dummy.rotation.set(t.tiltX, t.yaw, t.tiltZ)
        dummy.scale.setScalar(t.scale)
        dummy.updateMatrix()
        bm?.setMatrixAt(i, dummy.matrix)
        fm?.setMatrixAt(i, dummy.matrix)

        if (sm) {
          const h = canopyHeights[bIdx] * t.scale
          const sz = canopyRadii[bIdx] * t.scale
          dummy.position.set(t.x + sunOffX * h, t.y + 0.045, t.z + sunOffZ * h)
          dummy.rotation.set(0, t.yaw, 0)
          dummy.scale.set(sz * 1.12, 1, sz * 0.96)
          dummy.updateMatrix()
          sm.setMatrixAt(i, dummy.matrix)
        }
      })
      if (bm) bm.instanceMatrix.needsUpdate = true
      if (fm) fm.instanceMatrix.needsUpdate = true
      if (sm) sm.instanceMatrix.needsUpdate = true
    })

    // Precalienta los shaders instanciados de troncos, flores y sombras contra la escena real
    let cancelled = false
    const cancelWarm =
      !warmedRef.current && groupRef.current
        ? runWhenIdle(() => {
            if (cancelled || !groupRef.current) return
            warmedRef.current = true
            void warmGroupProgressive(gl, scene, camera, groupRef.current, {
              extraTextures: [...assets.blossomTex, assets.shadowTex],
              isCancelled: () => cancelled,
            })
          }, 80)
        : () => {}

    return () => {
      cancelled = true
      cancelWarm()
      assets.barkMat.map?.dispose()
      assets.barkMat.normalMap?.dispose()
      assets.barkMat.dispose()
      assets.shadowTex.dispose()
      assets.shadowGeo.dispose()
      assets.shadowMat.dispose()
      for (const t of assets.blossomTex) t.dispose()
      for (const m of assets.blossomMats) m.dispose()
      for (const a of assets.archetypes) {
        a.barkGeo.dispose()
        a.blossomGeo.dispose()
      }
    }
  }, [assets, dummy, gl, scene, camera])

  useFrame((state) => {
    if (!active || !assets) return
    // Actualizar cada 2 frames para liberar CPU en movil/iOS sin perder fluidez
    if ((frameRef.current++ & 1) !== 0) return
    const t = state.clock.elapsedTime

    for (let bIdx = 0; bIdx < assets.instances.length; bIdx++) {
      const fm = blossomRefs.current[bIdx]
      if (!fm) continue
      const list = assets.instances[bIdx]
      for (let i = 0; i < list.length; i++) {
        const inst = list[i]
        const sway = Math.sin(t * 1.1 + inst.phase) * 0.02
        dummy.position.set(inst.x, inst.y, inst.z)
        dummy.rotation.set(inst.tiltX + sway, inst.yaw, inst.tiltZ + sway * 0.8)
        dummy.scale.setScalar(inst.scale)
        dummy.updateMatrix()
        fm.setMatrixAt(i, dummy.matrix)
      }
      fm.instanceMatrix.needsUpdate = true
    }
  })

  if (!assets) return null

  return (
    <group ref={groupRef} visible={active}>
      {assets.archetypes.map((arch, idx) => {
        const count = assets.instances[idx].length
        if (count === 0) return null
        return (
          <group key={idx}>
            <instancedMesh
              ref={(el) => {
                barkRefs.current[idx] = el
              }}
              args={[arch.barkGeo, assets.barkMat, count]}
              castShadow
              receiveShadow
              frustumCulled={false}
            />
            {/* Copa con sombra moteada suave en el suelo (sin glitches ni caida de FPS) */}
            <instancedMesh
              ref={(el) => {
                blossomRefs.current[idx] = el
              }}
              args={[arch.blossomGeo, assets.blossomMats[arch.texVariant], count]}
              receiveShadow
              frustumCulled={false}
            />
            <instancedMesh
              ref={(el) => {
                shadowRefs.current[idx] = el
              }}
              args={[assets.shadowGeo, assets.shadowMat, count]}
              frustumCulled={false}
            />
          </group>
        )
      })}
    </group>
  )
}
