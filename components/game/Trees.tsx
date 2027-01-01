'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { TreesTheme } from '@/lib/firebase/worldSettings'
import { CLASSIC_HOUSES } from './ClassicScenery'

// Islas flotantes con cesped (deben coincidir con la seccion 8 de public/lua/world.lua)
export const ISLANDS = [
  { x: -30, top: 2.5, z: -56, sx: 16, sz: 14, trees: 3 },
  { x: 30, top: 3.5, z: -62, sx: 15, sz: 15, trees: 3 },
  { x: -31, top: 7.5, z: -108, sx: 15, sz: 18, trees: 4 },
  { x: 31, top: 8.5, z: -132, sx: 16, sz: 16, trees: 3 },
  { x: -32, top: 11.5, z: -168, sx: 16, sz: 16, trees: 3 },
  { x: 33, top: 13, z: -186, sx: 15, sz: 14, trees: 3 },
  { x: -29, top: 9, z: -214, sx: 14, sz: 14, trees: 3 },
  { x: 30, top: 13.5, z: -233, sx: 16, sz: 16, trees: 4 },
  { x: 0, top: 18, z: -264, sx: 34, sz: 13, trees: 5 },
]

// arboles sobre la baseplate (superficie y = 0) y la plataforma final (y = 12)
const GROUND_TREES: [number, number, number][] = [
  [-36, 0, 40],
  [36, 0, 43],
  [-37, 0, 20],
  [37, 0, 16],
  [-36, 0, -6],
  [36, 0, -8],
  [-21, 0, 45],
  [23, 0, 47],
  [-8.8, 12, -232.2],
  [8.8, 12, -232.2],
]

// Genera arboles adicionales repartidos por todo el suelo ampliado (260x220)
function generateExtraBaseplateTrees(): [number, number, number][] {
  const r = rng(948271)
  const extra: [number, number, number][] = []
  const placed: [number, number][] = GROUND_TREES.filter(([, y]) => y === 0).map(([x, , z]) => [x, z])
  const targetCount = 62

  for (let attempt = 0; attempt < 1800 && extra.length < targetCount; attempt++) {
    const x = Math.round((-122 + r() * 244) * 10) / 10
    const z = Math.round((-38 + r() * 206) * 10) / 10

    // Despejar plaza de spawn, farolas y arranque del obby
    if (Math.abs(x) < 18 && z < 32) continue
    // Despejar las 6 casas clasicas con margen generoso para las copas
    if (CLASSIC_HOUSES.some(({ position: [hx, , hz] }) => Math.abs(x - hx) < 16.5 && Math.abs(z - hz) < 16.5)) continue
    // Separacion minima entre arboles para explorar con libertad
    if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 12.5)) continue

    placed.push([x, z])
    extra.push([x, 0, z])
  }
  return extra
}

const LEAF_COLORS = ['#3ba65c', '#2f9152', '#48bb6c', '#2b854d']
const SAKURA_COLORS = ['#ffb7d5', '#ff9ec8', '#ffd9e8', '#f78fb8']
const SAKURA_BUSH_COLORS = ['#5e8a4f', '#f7a8c9', '#73a15c', '#ffcce0']

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

interface Blob {
  x: number
  y: number
  z: number
  s: number
  sy: number
  color: string
  phase: number
  amp: number
}

export interface TreeSite {
  x: number
  y: number
  z: number
  seed: number
  isIsland: boolean
}

interface TreeBuild {
  trunks: { x: number; y: number; z: number; h: number; r: number }[]
  blobs: Blob[]
  bushes: Blob[]
  rocks: { x: number; y: number; z: number; sx: number; sy: number; sz: number; color: string }[]
}

export function getTreeSites(): TreeSite[] {
  const r = rng(20261228)
  const out: TreeSite[] = []
  const sites: { x: number; y: number; z: number; trees: number; sx: number; sz: number; decor: boolean }[] = []
  for (const isl of ISLANDS) sites.push({ x: isl.x, y: isl.top, z: isl.z, trees: isl.trees, sx: isl.sx, sz: isl.sz, decor: true })
  const allGroundTrees = [...GROUND_TREES, ...generateExtraBaseplateTrees()]
  for (const [x, y, z] of allGroundTrees) sites.push({ x, y, z, trees: 1, sx: 0, sz: 0, decor: false })

  let idx = 0
  for (const site of sites) {
    const placed: [number, number][] = []
    for (let t = 0; t < site.trees; t++) {
      let x = site.x
      let z = site.z
      if (site.decor) {
        for (let tries = 0; tries < 24; tries++) {
          const px = site.x + (r() - 0.5) * (site.sx - 4.5)
          const pz = site.z + (r() - 0.5) * (site.sz - 4.5)
          if (placed.every(([qx, qz]) => Math.hypot(qx - px, qz - pz) > 3.4)) {
            x = px
            z = pz
            break
          }
        }
        placed.push([x, z])
      }
      out.push({ x, y: site.y, z, seed: idx * 7919 + 131, isIsland: site.decor })
      idx++
    }
  }
  return out
}

function build(): TreeBuild {
  const r = rng(20261228)
  const out: TreeBuild = { trunks: [], blobs: [], bushes: [], rocks: [] }
  const sites: { x: number; y: number; z: number; trees: number; sx: number; sz: number; decor: boolean }[] = []
  for (const isl of ISLANDS) sites.push({ x: isl.x, y: isl.top, z: isl.z, trees: isl.trees, sx: isl.sx, sz: isl.sz, decor: true })
  const allGroundTrees = [...GROUND_TREES, ...generateExtraBaseplateTrees()]
  for (const [x, y, z] of allGroundTrees) sites.push({ x, y, z, trees: 1, sx: 0, sz: 0, decor: false })

  for (const site of sites) {
    const placed: [number, number][] = []
    for (let t = 0; t < site.trees; t++) {
      let x = site.x
      let z = site.z
      if (site.decor) {
        for (let tries = 0; tries < 24; tries++) {
          const px = site.x + (r() - 0.5) * (site.sx - 4.5)
          const pz = site.z + (r() - 0.5) * (site.sz - 4.5)
          if (placed.every(([qx, qz]) => Math.hypot(qx - px, qz - pz) > 3.4)) {
            x = px
            z = pz
            break
          }
        }
        placed.push([x, z])
      }
      const h = 3.6 + r() * 2.4
      const tr = 0.42 + r() * 0.22
      const rad = 1.85 + r() * 0.85
      const color = LEAF_COLORS[Math.floor(r() * LEAF_COLORS.length)]
      out.trunks.push({ x, y: site.y + h / 2, z, h: h + 0.4, r: tr })
      const baseY = site.y + h
      // copa principal
      out.blobs.push({ x, y: baseY + rad * 0.42, z, s: rad, sy: rad * 0.86, color, phase: r() * 6.28, amp: 0.018 })
      // copas satelite alrededor
      const n = 4 + Math.floor(r() * 2)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.7
        const d = rad * (0.62 + r() * 0.35)
        const s = rad * (0.52 + r() * 0.24)
        out.blobs.push({
          x: x + Math.cos(a) * d,
          y: baseY + rad * (0.1 + r() * 0.55),
          z: z + Math.sin(a) * d,
          s,
          sy: s * 0.86,
          color: LEAF_COLORS[Math.floor(r() * LEAF_COLORS.length)],
          phase: r() * 6.28,
          amp: 0.03,
        })
      }
      out.blobs.push({
        x: x + (r() - 0.5) * 0.5,
        y: baseY + rad * 1.05,
        z: z + (r() - 0.5) * 0.5,
        s: rad * 0.6,
        sy: rad * 0.56,
        color,
        phase: r() * 6.28,
        amp: 0.035,
      })
    }
    if (site.decor) {
      // arbustos y rocas
      for (let i = 0; i < 3; i++) {
        const a = r() * Math.PI * 2
        const d = 0.32 + r() * 0.14
        const s = 0.55 + r() * 0.5
        out.bushes.push({
          x: site.x + Math.cos(a) * site.sx * d,
          y: site.y + s * 0.45,
          z: site.z + Math.sin(a) * site.sz * d,
          s: s * 1.6,
          sy: s,
          color: LEAF_COLORS[Math.floor(r() * LEAF_COLORS.length)],
          phase: r() * 6.28,
          amp: 0.004,
        })
      }
      for (let i = 0; i < 2; i++) {
        const a = r() * Math.PI * 2
        const d = 0.36 + r() * 0.1
        const s = 0.55 + r() * 0.55
        out.rocks.push({
          x: site.x + Math.cos(a) * site.sx * d,
          y: site.y + s * 0.35,
          z: site.z + Math.sin(a) * site.sz * d,
          sx: s,
          sy: s * 0.72,
          sz: s * (0.8 + r() * 0.3),
          color: r() > 0.5 ? '#8d97a3' : '#7b8692',
        })
      }
    } else {
      // una roca y ocasionalmente un arbusto junto a los arboles del suelo
      out.rocks.push({
        x: site.x + (r() - 0.5) * 3.5,
        y: site.y + 0.3,
        z: site.z + (r() - 0.5) * 3.5,
        sx: 0.7 + r() * 0.4,
        sy: 0.5 + r() * 0.25,
        sz: 0.7 + r() * 0.4,
        color: '#8d97a3',
      })
      if (site.y === 0 && r() > 0.45) {
        const a = r() * Math.PI * 2
        const d = 1.8 + r() * 1.4
        const s = 0.55 + r() * 0.45
        out.bushes.push({
          x: site.x + Math.cos(a) * d,
          y: site.y + s * 0.45,
          z: site.z + Math.sin(a) * d,
          s: s * 1.6,
          sy: s,
          color: LEAF_COLORS[Math.floor(r() * LEAF_COLORS.length)],
          phase: r() * 6.28,
          amp: 0.004,
        })
      }
    }
  }
  return out
}

export function Trees({ theme = 'default' }: { theme?: TreesTheme }) {
  const data = useMemo(build, [])
  const trunks = useRef<THREE.InstancedMesh>(null)
  const leaves = useRef<THREE.InstancedMesh>(null)
  const bushes = useRef<THREE.InstancedMesh>(null)
  const rocks = useRef<THREE.InstancedMesh>(null)

  const geo = useMemo(
    () => ({
      trunk: new THREE.CylinderGeometry(0.5, 0.72, 1, 7),
      leaf: new THREE.IcosahedronGeometry(0.5, 1),
      rock: new THREE.DodecahedronGeometry(0.5, 0),
      trunkMat: new THREE.MeshStandardMaterial({ color: '#7a4f2c', roughness: 0.82, envMapIntensity: 0.5 }),
      leafMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.68, flatShading: true, envMapIntensity: 0.65 }),
      rockMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true, envMapIntensity: 0.5 }),
    }),
    [],
  )

  const dummy = useMemo(() => new THREE.Object3D(), [])
  const color = useMemo(() => new THREE.Color(), [])

  // Actualiza colores de troncos, copas y arbustos en vivo al alternar Default <-> Sakura
  useEffect(() => {
    const isSakura = theme === 'sakura'
    geo.trunkMat.color.set(isSakura ? '#4e2a29' : '#7a4f2c')
    geo.trunkMat.needsUpdate = true

    const lm = leaves.current
    if (lm) {
      data.blobs.forEach((b, i) => {
        const pal = isSakura ? SAKURA_COLORS[i % SAKURA_COLORS.length] : b.color
        lm.setColorAt(i, color.set(pal))
      })
      if (lm.instanceColor) lm.instanceColor.needsUpdate = true
    }
    const bm = bushes.current
    if (bm) {
      data.bushes.forEach((b, i) => {
        const pal = isSakura ? SAKURA_BUSH_COLORS[i % SAKURA_BUSH_COLORS.length] : b.color
        bm.setColorAt(i, color.set(pal).multiplyScalar(isSakura ? 0.96 : 0.92))
      })
      if (bm.instanceColor) bm.instanceColor.needsUpdate = true
    }
  }, [theme, geo, data, color])

  const init = useRef(false)
  useFrame((state) => {
    if (!init.current) {
      init.current = true
      const tm = trunks.current
      if (tm) {
        data.trunks.forEach((t, i) => {
          dummy.position.set(t.x, t.y, t.z)
          dummy.rotation.set(0, i * 1.7, 0)
          dummy.scale.set(t.r * 2, t.h, t.r * 2)
          dummy.updateMatrix()
          tm.setMatrixAt(i, dummy.matrix)
        })
        tm.instanceMatrix.needsUpdate = true
      }
      const bm = bushes.current
      if (bm) {
        data.bushes.forEach((b, i) => {
          dummy.position.set(b.x, b.y, b.z)
          dummy.rotation.set(0, b.phase, 0)
          dummy.scale.set(b.s, b.sy, b.s)
          dummy.updateMatrix()
          bm.setMatrixAt(i, dummy.matrix)
          bm.setColorAt(i, color.set(b.color).multiplyScalar(0.92))
        })
        bm.instanceMatrix.needsUpdate = true
        if (bm.instanceColor) bm.instanceColor.needsUpdate = true
      }
      const rm = rocks.current
      if (rm) {
        data.rocks.forEach((rk, i) => {
          dummy.position.set(rk.x, rk.y, rk.z)
          dummy.rotation.set(rk.sx * 2.1, rk.sz * 3.3, rk.sy * 1.9)
          dummy.scale.set(rk.sx, rk.sy, rk.sz)
          dummy.updateMatrix()
          rm.setMatrixAt(i, dummy.matrix)
          rm.setColorAt(i, color.set(rk.color))
        })
        rm.instanceMatrix.needsUpdate = true
        if (rm.instanceColor) rm.instanceColor.needsUpdate = true
      }
      const lm = leaves.current
      if (lm) {
        data.blobs.forEach((b, i) => lm.setColorAt(i, color.set(b.color)))
        if (lm.instanceColor) lm.instanceColor.needsUpdate = true
      }
    }

    // las copas se mecen con el viento
    const lm = leaves.current
    if (lm) {
      const t = state.clock.elapsedTime
      data.blobs.forEach((b, i) => {
        dummy.position.set(b.x, b.y, b.z)
        dummy.rotation.set(
          Math.sin(t * 1.15 + b.phase) * b.amp * 8,
          b.phase,
          Math.cos(t * 0.95 + b.phase * 1.3) * b.amp * 8,
        )
        dummy.scale.set(b.s * 2, b.sy * 2, b.s * 2)
        dummy.updateMatrix()
        lm.setMatrixAt(i, dummy.matrix)
      })
      lm.instanceMatrix.needsUpdate = true
    }
  })

  const showDefault = theme === 'default'

  return (
    <group>
      <instancedMesh ref={trunks} args={[geo.trunk, geo.trunkMat, data.trunks.length]} castShadow receiveShadow visible={showDefault} />
      <instancedMesh ref={leaves} args={[geo.leaf, geo.leafMat, data.blobs.length]} castShadow receiveShadow visible={showDefault} />
      <instancedMesh ref={bushes} args={[geo.leaf, geo.leafMat, data.bushes.length]} castShadow receiveShadow visible={showDefault} />
      <instancedMesh ref={rocks} args={[geo.rock, geo.rockMat, data.rocks.length]} castShadow receiveShadow />
    </group>
  )
}
