'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CLASSIC_HOUSES } from './ClassicScenery'
import {
  buildMushroomHouseOnce,
  type MeshBufferData,
  type MushroomHouseBuffers,
} from '@/lib/game/mushroomHouseWorker'
import { runWhenIdle, yieldToFrame } from '@/lib/game/cacheCleanup'
import { warmGroupProgressive } from '@/lib/game/gpuWarm'

function hash2(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123
  return s - Math.floor(s)
}

function toBufferGeometry(data: MeshBufferData): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(data.position, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(data.normal, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2))
  geo.setIndex(new THREE.BufferAttribute(data.index, 1))
  geo.computeBoundingSphere()
  return geo
}

function configureCanvasTex(c: HTMLCanvasElement, isColor: boolean, maxAniso: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.anisotropy = maxAniso
  tex.needsUpdate = true
  return tex
}

interface MushroomTextures {
  capMap: THREE.CanvasTexture
  capBump: THREE.CanvasTexture
  stemMap: THREE.CanvasTexture
  stemBump: THREE.CanvasTexture
  woodMap: THREE.CanvasTexture
  stoneMap: THREE.CanvasTexture
  glassMap: THREE.CanvasTexture
}

/**
 * Generates each procedural canvas texture across separate idle animation frames
 * so the main thread never hitches when pre-building HongoFantasy-House.
 */
async function createMushroomTexturesAsync(
  maxAniso: number,
  isCancelled: () => boolean,
): Promise<MushroomTextures | null> {
  // 1. Crimson-to-coral mushroom cap albedo + bump
  const capC = document.createElement('canvas')
  capC.width = 512
  capC.height = 512
  const ctx = capC.getContext('2d')!
  const capB = document.createElement('canvas')
  capB.width = 512
  capB.height = 512
  const bctx = capB.getContext('2d')!

  const capGrad = ctx.createLinearGradient(0, 0, 0, 512)
  capGrad.addColorStop(0, '#961515')
  capGrad.addColorStop(0.42, '#c8231e')
  capGrad.addColorStop(0.78, '#dd4124')
  capGrad.addColorStop(1, '#e66c33')
  ctx.fillStyle = capGrad
  ctx.fillRect(0, 0, 512, 512)

  bctx.fillStyle = '#808080'
  bctx.fillRect(0, 0, 512, 512)

  for (let i = 0; i < 420; i++) {
    const x = hash2(i, 1.7) * 512
    const w = 1 + hash2(i, 2.9) * 3.5
    ctx.fillStyle = i % 2 === 0 ? 'rgba(110,12,12,0.16)' : 'rgba(255,165,112,0.12)'
    ctx.fillRect(x, 0, w, 512)
    const bv = i % 2 === 0 ? 110 : 148
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`
    bctx.fillRect(x, 0, w, 512)
  }
  for (let i = 0; i < 4200; i++) {
    const x = hash2(i, 5.1) * 512
    const y = hash2(i, 7.3) * 512
    const r = 0.8 + hash2(i, 9.5) * 2.8
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,220,175,0.08)' : 'rgba(75,10,8,0.1)'
    ctx.fillRect(x, y, r, r)
  }
  const capMap = configureCanvasTex(capC, true, maxAniso)
  const capBump = configureCanvasTex(capB, false, maxAniso)

  await yieldToFrame()
  if (isCancelled()) {
    capMap.dispose()
    capBump.dispose()
    return null
  }

  // 2. Warm cream fairy-cottage plaster wall + damp mossy base gradient
  const stemC = document.createElement('canvas')
  stemC.width = 512
  stemC.height = 512
  const sctx = stemC.getContext('2d')!
  const stemB = document.createElement('canvas')
  stemB.width = 512
  stemB.height = 512
  const sbctx = stemB.getContext('2d')!

  const sg = sctx.createLinearGradient(0, 0, 0, 512)
  sg.addColorStop(0, '#c8b89b')
  sg.addColorStop(0.28, '#e8dcc3')
  sg.addColorStop(0.75, '#f2e8d4')
  sg.addColorStop(1, '#c3b699')
  sctx.fillStyle = sg
  sctx.fillRect(0, 0, 512, 512)

  sbctx.fillStyle = '#808080'
  sbctx.fillRect(0, 0, 512, 512)

  for (let i = 0; i < 5500; i++) {
    const x = hash2(i, 11.2) * 512
    const y = hash2(i, 13.7) * 512
    const w = 2 + hash2(i, 15.1) * 14
    const h = 1 + hash2(i, 17.8) * 6
    const dark = hash2(i, 19.3) > 0.5
    sctx.fillStyle = dark ? 'rgba(135,112,82,0.09)' : 'rgba(255,250,238,0.1)'
    sctx.fillRect(x, y, w, h)
    sbctx.fillStyle = dark ? 'rgba(102,102,102,0.28)' : 'rgba(162,162,162,0.24)'
    sbctx.fillRect(x, y, w, h)
  }
  const stemMap = configureCanvasTex(stemC, true, maxAniso)
  const stemBump = configureCanvasTex(stemB, false, maxAniso)

  await yieldToFrame()
  if (isCancelled()) {
    capMap.dispose()
    capBump.dispose()
    stemMap.dispose()
    stemBump.dispose()
    return null
  }

  // 3. Aged oak timber grain
  const woodC = document.createElement('canvas')
  woodC.width = 256
  woodC.height = 256
  const wctx = woodC.getContext('2d')!
  wctx.fillStyle = '#5c381f'
  wctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 65; i++) {
    const y = (i / 65) * 256
    wctx.fillStyle = i % 3 === 0 ? 'rgba(34,18,8,0.26)' : 'rgba(132,86,48,0.18)'
    wctx.fillRect(0, y, 256, 2 + (i % 3))
  }
  const woodMap = configureCanvasTex(woodC, true, maxAniso)

  // 4. Cobblestone plinth / chimney stone
  const stoneC = document.createElement('canvas')
  stoneC.width = 256
  stoneC.height = 256
  const stctx = stoneC.getContext('2d')!
  stctx.fillStyle = '#6f6c64'
  stctx.fillRect(0, 0, 256, 256)
  for (let r = 0; r < 6; r++) {
    const off = (r % 2) * 24
    for (let c = -1; c < 6; c++) {
      const bx = c * 48 + off + 3
      const by = r * 42 + 3
      const v = 112 + Math.floor(hash2(r * 13 + c, 4.4) * 52)
      stctx.fillStyle = `rgb(${v},${v - 2},${v - 7})`
      stctx.beginPath()
      stctx.roundRect(bx, by, 42, 36, 8)
      stctx.fill()
      if (hash2(r * 7 + c, 9.9) > 0.65) {
        stctx.fillStyle = 'rgba(78,108,58,0.28)'
        stctx.fillRect(bx, by + 24, 42, 12)
      }
    }
  }
  const stoneMap = configureCanvasTex(stoneC, true, maxAniso)

  // 5. Warm glowing leaded glass window panes
  const glassC = document.createElement('canvas')
  glassC.width = 128
  glassC.height = 128
  const gctx = glassC.getContext('2d')!
  const gg = gctx.createRadialGradient(64, 64, 8, 64, 64, 72)
  gg.addColorStop(0, '#fff2b2')
  gg.addColorStop(0.55, '#ffc957')
  gg.addColorStop(1, '#d98a2b')
  gctx.fillStyle = gg
  gctx.fillRect(0, 0, 128, 128)
  gctx.strokeStyle = 'rgba(65,42,18,0.45)'
  gctx.lineWidth = 3
  for (let i = 0; i <= 128; i += 32) {
    gctx.beginPath()
    gctx.moveTo(i, 0)
    gctx.lineTo(i, 128)
    gctx.stroke()
    gctx.beginPath()
    gctx.moveTo(0, i)
    gctx.lineTo(128, i)
    gctx.stroke()
  }
  const glassMap = configureCanvasTex(glassC, true, maxAniso)

  return { capMap, capBump, stemMap, stemBump, woodMap, stoneMap, glassMap }
}

interface MushroomAssets {
  tex: MushroomTextures
  geos: Record<keyof MushroomHouseBuffers, THREE.BufferGeometry>
  mats: {
    cap: THREE.MeshPhysicalMaterial
    stem: THREE.MeshStandardMaterial
    gills: THREE.MeshStandardMaterial
    spots: THREE.MeshStandardMaterial
    stone: THREE.MeshStandardMaterial
    wood: THREE.MeshStandardMaterial
    glass: THREE.MeshStandardMaterial
    metal: THREE.MeshStandardMaterial
    terracotta: THREE.MeshStandardMaterial
    foliage: THREE.MeshStandardMaterial
  }
}

export function MushroomHouses({ active }: { active: boolean }) {
  const { gl, scene, camera } = useThree()
  const groupRef = useRef<THREE.Group>(null)
  const warmedRef = useRef(false)
  const [assets, setAssets] = useState<MushroomAssets | null>(null)
  const maxAniso = useMemo(() => Math.min(8, gl.capabilities.getMaxAnisotropy()), [gl])

  // Build Web Worker geometry + staggered canvas PBR textures once during idle time
  useEffect(() => {
    let cancelled = false
    const isCancelled = () => cancelled
    const cancelIdle = runWhenIdle(() => {
      void (async () => {
        try {
          const [buffers, tex] = await Promise.all([
            buildMushroomHouseOnce(),
            createMushroomTexturesAsync(maxAniso, isCancelled),
          ])
          if (cancelled || !tex) {
            if (tex) Object.values(tex).forEach((t) => t.dispose())
            return
          }
          await yieldToFrame()
          if (cancelled) {
            Object.values(tex).forEach((t) => t.dispose())
            return
          }

          const geos: Record<keyof MushroomHouseBuffers, THREE.BufferGeometry> = {
            stem: toBufferGeometry(buffers.stem),
            plinth: toBufferGeometry(buffers.plinth),
            cap: toBufferGeometry(buffers.cap),
            gills: toBufferGeometry(buffers.gills),
            spots: toBufferGeometry(buffers.spots),
            stone: toBufferGeometry(buffers.stone),
            wood: toBufferGeometry(buffers.wood),
            glass: toBufferGeometry(buffers.glass),
            metal: toBufferGeometry(buffers.metal),
            terracotta: toBufferGeometry(buffers.terracotta),
            foliage: toBufferGeometry(buffers.foliage),
            miniCaps: toBufferGeometry(buffers.miniCaps),
          }

          const mats = {
            cap: new THREE.MeshPhysicalMaterial({
              map: tex.capMap,
              bumpMap: tex.capBump,
              bumpScale: 0.14,
              roughness: 0.56,
              metalness: 0.02,
              clearcoat: 0.18,
              clearcoatRoughness: 0.48,
              envMapIntensity: 0.6,
            }),
            stem: new THREE.MeshStandardMaterial({
              map: tex.stemMap,
              bumpMap: tex.stemBump,
              bumpScale: 0.12,
              roughness: 0.88,
              metalness: 0.02,
              envMapIntensity: 0.45,
            }),
            gills: new THREE.MeshStandardMaterial({
              color: '#e5d4b2',
              roughness: 0.9,
              metalness: 0.0,
              side: THREE.DoubleSide,
              envMapIntensity: 0.32,
            }),
            spots: new THREE.MeshStandardMaterial({
              color: '#f7efd9',
              roughness: 0.72,
              metalness: 0.0,
              envMapIntensity: 0.45,
            }),
            stone: new THREE.MeshStandardMaterial({
              map: tex.stoneMap,
              roughness: 0.92,
              metalness: 0.03,
              envMapIntensity: 0.4,
            }),
            wood: new THREE.MeshStandardMaterial({
              map: tex.woodMap,
              roughness: 0.76,
              metalness: 0.04,
              envMapIntensity: 0.52,
            }),
            glass: new THREE.MeshStandardMaterial({
              map: tex.glassMap,
              emissiveMap: tex.glassMap,
              emissive: '#ffbe4f',
              emissiveIntensity: 1.55,
              roughness: 0.18,
              metalness: 0.08,
            }),
            metal: new THREE.MeshStandardMaterial({
              color: '#2c2f36',
              roughness: 0.38,
              metalness: 0.86,
              envMapIntensity: 1.15,
            }),
            terracotta: new THREE.MeshStandardMaterial({
              color: '#b85d3b',
              roughness: 0.8,
              metalness: 0.03,
              envMapIntensity: 0.42,
            }),
            foliage: new THREE.MeshStandardMaterial({
              color: '#4f7d3a',
              roughness: 0.85,
              metalness: 0.0,
              envMapIntensity: 0.38,
            }),
          }

          setAssets({ tex, geos, mats })
        } catch {
          // Safe fallback if worker fails
        }
      })()
    }, 650)

    return () => {
      cancelled = true
      cancelIdle()
    }
  }, [maxAniso])

  // Pre-warm ALL 10 PBR shaders, textures & VBOs against the REAL lit/shadowed/fogged scene
  useEffect(() => {
    if (!assets || !groupRef.current || warmedRef.current) return
    warmedRef.current = true
    let cancelled = false
    const root = groupRef.current
    const cancelWarm = runWhenIdle(() => {
      if (cancelled) return
      void warmGroupProgressive(gl, scene, camera, root, {
        isCancelled: () => cancelled,
      })
    }, 60)
    return () => {
      cancelled = true
      cancelWarm()
    }
  }, [assets, gl, scene, camera])

  useEffect(() => {
    return () => {
      if (!assets) return
      Object.values(assets.tex).forEach((t) => t.dispose())
      Object.values(assets.geos).forEach((g) => g.dispose())
      Object.values(assets.mats).forEach((m) => m.dispose())
    }
  }, [assets])

  if (!assets) return null

  return (
    <group ref={groupRef} name="hongofantasy-houses" visible={active}>
      {CLASSIC_HOUSES.map((house, i) => (
        <group
          key={i}
          position={house.position}
          rotation={[0, house.rotation, 0]}
          scale={0.96}
        >
          <mesh geometry={assets.geos.stem} material={assets.mats.stem} castShadow receiveShadow />
          <mesh geometry={assets.geos.plinth} material={assets.mats.stone} castShadow receiveShadow />
          <mesh geometry={assets.geos.cap} material={assets.mats.cap} castShadow receiveShadow />
          <mesh geometry={assets.geos.gills} material={assets.mats.gills} receiveShadow />
          <mesh geometry={assets.geos.spots} material={assets.mats.spots} castShadow receiveShadow />
          <mesh geometry={assets.geos.stone} material={assets.mats.stone} castShadow receiveShadow />
          <mesh geometry={assets.geos.wood} material={assets.mats.wood} castShadow receiveShadow />
          <mesh geometry={assets.geos.glass} material={assets.mats.glass} />
          <mesh geometry={assets.geos.metal} material={assets.mats.metal} castShadow />
          <mesh geometry={assets.geos.terracotta} material={assets.mats.terracotta} castShadow />
          <mesh geometry={assets.geos.foliage} material={assets.mats.foliage} castShadow receiveShadow />
          <mesh geometry={assets.geos.miniCaps} material={assets.mats.cap} castShadow receiveShadow />
        </group>
      ))}
    </group>
  )
}
