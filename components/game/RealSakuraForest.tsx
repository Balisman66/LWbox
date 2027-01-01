'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { getTreeSites, type TreeSite } from './Trees'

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
  // Conservar solo atributos compatibles para evitar fallos en mergeGeometries
  for (const key of Object.keys(nonIdx.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      nonIdx.deleteAttribute(key)
    }
  }
  g.dispose()
  return nonIdx
}

// Crea una rama organica con grosor ahusado (de base gruesa a punta fina) a lo largo de una curva 3D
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

// Genera una tarjeta transparente de racimo de flores de cerezo realistas (5 petalos, centros rosados y capullos)
function createBlossomSprayTexture(variant: 0 | 1 | 2): THREE.CanvasTexture {
  const size = 256
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.clearRect(0, 0, size, size)

  const r = rng(variant === 0 ? 4411 : variant === 1 ? 8823 : 1937)
  const palettes = [
    ['#ffd1e4', '#ffa8cd', '#ff80b5', '#fff2f7', '#e85d99'], // Clasico rosa suave
    ['#ffe6f0', '#ffc2dd', '#fff5f9', '#ffa6cc', '#f071a8'], // Sauce lloron / perla
    ['#ffb3d4', '#ff7fb8', '#ffe3ef', '#f55c9e', '#fff8fb'], // Magenta intenso primaveral
  ]
  const pal = palettes[variant]

  // Ramitas oscuras finas detras de las flores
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

  // Dibujar flor sakura de 5 petalos con muesca sutil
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
    // Estambres rosados/dorados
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

  // Capa frondosa interior (sombra rosada suave para volumen)
  for (let i = 0; i < 20; i++) {
    const a = r() * Math.PI * 2
    const d = Math.pow(r(), 0.72) * 86
    const fx = 128 + Math.cos(a) * d
    const fy = 128 + Math.sin(a) * d
    const rad = 16 + r() * 14
    drawFlower(fx, fy, rad, r() * Math.PI * 2, pal[1], pal[4])
  }

  // Capa brillante exterior de flores sakura definidas
  for (let i = 0; i < 18; i++) {
    const a = r() * Math.PI * 2
    const d = Math.pow(r(), 0.65) * 92
    const fx = 128 + Math.cos(a) * d
    const fy = 128 + Math.sin(a) * d
    const rad = 15 + r() * 14
    drawFlower(fx, fy, rad, r() * Math.PI * 2, pal[Math.floor(r() * 4)], pal[4])
  }

  // Hojitas tiernas verdes muy puntuales como un cerezo real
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

// Crea una flor de varios planos cruzados curvos (no una esfera ni un cuadrado plano)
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
    // Ligero abombado para que cada tarjeta capte luz suavemente desde todos los angulos
    const pos = p.attributes.position as THREE.BufferAttribute
    for (let k = 0; k < pos.count; k++) {
      const px = pos.getX(k)
      const py = pos.getY(k)
      const bend = -(px * px + py * py) * (droop > 0 ? 0.14 : 0.22) / Math.max(0.5, radius)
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

// 4 arquetipos REALES distintos de arbol Sakura con troncos retorcidos, raices limpias (SIN tierra pelada) y ramas
function buildSakuraArchetype(type: 0 | 1 | 2 | 3): SakuraArchetype {
  const r = rng(1000 + type * 977)
  const woodParts: THREE.BufferGeometry[] = []
  const blossomParts: THREE.BufferGeometry[] = []

  // Raices sutiles que bajan limpio al cesped sin tapar el suelo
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
    // Sub-ramita lateral para silueta natural
    const subDir = tip.clone().sub(mid).normalize()
    const side = new THREE.Vector3(-subDir.z, 0.4, subDir.x).normalize()
    const forkStart = mid.clone().lerp(tip, 0.55)
    const forkTip = forkStart.clone().addScaledVector(side, 1.35 + r() * 0.85).add(new THREE.Vector3(0, droop > 0 ? -0.25 : 0.75 + r() * 0.5, 0))
    woodParts.push(makeTaperedBranch([forkStart, forkStart.clone().lerp(forkTip, 0.5).add(new THREE.Vector3(0, 0.25, 0)), forkTip], r0 * 0.52, r1 * 0.7, 4, 4))
    blossomParts.push(...makeBlossomCluster(forkTip, clusterRadius * 0.82, Math.floor(r() * 99999), droop))
  }

  if (type === 0) {
    // 0: Sakura Clasico Extendido (copa ancha asimetrica y majestuosa)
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
    const branches = 5
    for (let i = 0; i < branches; i++) {
      const a = (i / branches) * Math.PI * 2 + r() * 0.35
      const reach = 3.0 + r() * 1.15
      const origin = new THREE.Vector3(0, 3.1 + r() * 1.45, 0)
      const mid = origin.clone().add(new THREE.Vector3(Math.cos(a) * reach * 0.55, 0.95 + r() * 0.35, Math.sin(a) * reach * 0.55))
      const tip = origin.clone().add(new THREE.Vector3(Math.cos(a) * reach, 1.85 + r() * 0.85, Math.sin(a) * reach))
      addBranchWithBlossoms(origin, mid, tip, 0.23, 0.06, 2.05 + r() * 0.4)
    }
    blossomParts.push(...makeBlossomCluster(new THREE.Vector3(0.1, 6.2, 0.1), 2.35, 701))
  } else if (type === 1) {
    // 1: Shidare-Zakura (Sakura Lloron con cortinas colgantes de flores)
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
      const tip = origin.clone().add(new THREE.Vector3(Math.cos(a) * reach, -0.15 + r() * 0.5, Math.sin(a) * reach))
      addBranchWithBlossoms(origin, mid, tip, 0.2, 0.05, 1.9 + r() * 0.35, 1.35)
    }
    blossomParts.push(...makeBlossomCluster(new THREE.Vector3(0.1, 6.3, 0.1), 2.15, 702, 0.65))
  } else if (type === 2) {
    // 2: Sakura Ancestral de Tronco Doble (elegante abertura en Y)
    const dirA = new THREE.Vector3(-0.7, 1, 0.35).normalize()
    const dirB = new THREE.Vector3(0.75, 1, -0.25).normalize()
    const forkTopA = new THREE.Vector3(-2.15, 4.85, 0.95)
    const forkTopB = new THREE.Vector3(2.35, 4.45, -0.85)
    woodParts.push(
      makeTaperedBranch(
        [new THREE.Vector3(0, -0.15, 0), new THREE.Vector3(-0.5, 1.5, 0.15), new THREE.Vector3(-1.35, 3.25, 0.65), forkTopA],
        0.48,
        0.18,
        8,
        7,
      ),
      makeTaperedBranch(
        [new THREE.Vector3(0, -0.15, 0), new THREE.Vector3(0.45, 1.4, -0.15), new THREE.Vector3(1.5, 3.0, -0.55), forkTopB],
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
      const tipB = forkTopB.clone().add(new THREE.Vector3(Math.cos(a + 1.0) * 2.15, 1.1 + r() * 0.8, Math.sin(a + 1.0) * 2.15))
      addBranchWithBlossoms(forkTopB, forkTopB.clone().lerp(tipB, 0.5).addScaledVector(dirB, 0.3), tipB, 0.18, 0.05, 1.85)
    }
    blossomParts.push(...makeBlossomCluster(forkTopA.clone().add(new THREE.Vector3(0, 1.05, 0)), 2.2, 703))
    blossomParts.push(...makeBlossomCluster(forkTopB.clone().add(new THREE.Vector3(0, 1.05, 0)), 2.1, 704))
  } else {
    // 3: Sakura Joven Compacto y Esbelto (ideal para islas flotantes y claros)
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
      const tip = origin.clone().add(new THREE.Vector3(Math.cos(a) * reach, 1.45 + r() * 0.55, Math.sin(a) * reach))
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

export function RealSakuraForest() {
  const [barkDiff, barkNorm] = useLoader(THREE.TextureLoader, [BARK_DIFFUSE_URL, BARK_NORMAL_URL])

  const assets = useMemo(() => {
    const bd = barkDiff.clone()
    bd.colorSpace = THREE.SRGBColorSpace
    bd.wrapS = THREE.RepeatWrapping
    bd.wrapT = THREE.RepeatWrapping
    bd.repeat.set(1.2, 2.4)
    bd.needsUpdate = true

    const bn = barkNorm.clone()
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

    const blossomTex = [
      createBlossomSprayTexture(0),
      createBlossomSprayTexture(1),
      createBlossomSprayTexture(2),
    ]

    const blossomMats = blossomTex.map((tex) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.3,
        side: THREE.DoubleSide,
        roughness: 0.72,
        metalness: 0,
        envMapIntensity: 0.55,
      }),
    )

    const archetypes = [
      buildSakuraArchetype(0),
      buildSakuraArchetype(1),
      buildSakuraArchetype(2),
      buildSakuraArchetype(3),
    ]

    // Repartir TODOS los arboles del mapa (suelo + islas flotantes) en los 4 arquetipos reales
    const sites = getTreeSites().filter(
      (s) => s.y > 0 || Math.hypot(s.x - HERO_SAKURA_CLEAR_X, s.z - HERO_SAKURA_CLEAR_Z) > HERO_SAKURA_CLEAR_R,
    )
    const buckets: TreeSite[][] = [[], [], [], []]
    sites.forEach((site, i) => {
      const r = rng(site.seed)
      // En las islas flotantes predominan el arquetipo compacto y el lloron
      const bucket = site.isIsland
        ? (r() > 0.42 ? 3 : r() > 0.5 ? 1 : 0)
        : (i % 4)
      buckets[bucket].push(site)
    })

    return { barkMat, blossomTex, blossomMats, archetypes, buckets }
  }, [barkDiff, barkNorm])

  const barkRefs = useRef<(THREE.InstancedMesh | null)[]>([])
  const blossomRefs = useRef<(THREE.InstancedMesh | null)[]>([])
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useEffect(() => {
    assets.buckets.forEach((list, bIdx) => {
      const bm = barkRefs.current[bIdx]
      const fm = blossomRefs.current[bIdx]
      list.forEach((site, i) => {
        const r = rng(site.seed + 17)
        const scale = site.isIsland ? 0.85 + r() * 0.38 : 0.92 + r() * 0.52
        dummy.position.set(site.x, site.y, site.z)
        dummy.rotation.set((r() - 0.5) * 0.05, r() * Math.PI * 2, (r() - 0.5) * 0.05)
        dummy.scale.setScalar(scale)
        dummy.updateMatrix()
        bm?.setMatrixAt(i, dummy.matrix)
        fm?.setMatrixAt(i, dummy.matrix)
      })
      if (bm) bm.instanceMatrix.needsUpdate = true
      if (fm) fm.instanceMatrix.needsUpdate = true
    })

    return () => {
      assets.barkMat.map?.dispose()
      assets.barkMat.normalMap?.dispose()
      assets.barkMat.dispose()
      for (const t of assets.blossomTex) t.dispose()
      for (const m of assets.blossomMats) m.dispose()
      for (const a of assets.archetypes) {
        a.barkGeo.dispose()
        a.blossomGeo.dispose()
      }
    }
  }, [assets, dummy])

  // Suave vaiven de brisa primaveral en las copas de todos los Sakuras
  useFrame((state) => {
    const t = state.clock.elapsedTime
    assets.buckets.forEach((list, bIdx) => {
      const fm = blossomRefs.current[bIdx]
      if (!fm) return
      for (let i = 0; i < list.length; i++) {
        const site = list[i]
        const r = rng(site.seed + 17)
        const scale = site.isIsland ? 0.85 + r() * 0.38 : 0.92 + r() * 0.52
        const baseYaw = r() * Math.PI * 2
        const sway = Math.sin(t * 1.1 + site.seed * 0.01) * 0.022
        dummy.position.set(site.x, site.y, site.z)
        dummy.rotation.set(sway, baseYaw, sway * 0.8)
        dummy.scale.setScalar(scale)
        dummy.updateMatrix()
        fm.setMatrixAt(i, dummy.matrix)
      }
      fm.instanceMatrix.needsUpdate = true
    })
  })

  return (
    <group>
      {assets.archetypes.map((arch, idx) => {
        const count = assets.buckets[idx].length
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
            />
            <instancedMesh
              ref={(el) => {
                blossomRefs.current[idx] = el
              }}
              args={[arch.blossomGeo, assets.blossomMats[arch.texVariant], count]}
              castShadow
              receiveShadow
            />
          </group>
        )
      })}
    </group>
  )
}
