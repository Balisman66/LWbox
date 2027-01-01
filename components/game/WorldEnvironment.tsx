'use client'

import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { TerrainTheme, TreesTheme } from '@/lib/firebase/worldSettings'
import { CLASSIC_HOUSES } from './ClassicScenery'

const SAKURA_GLB_URL = '/roblox/models/sakura-mistico.glb'
const TERRAIN_GLB_URL = '/roblox/models/terrain-wildlife-living.glb'
const TERRAIN_DIFFUSE_URL = '/roblox/textures/terrain-grounddetail.png'
const TERRAIN_NORMAL_URL = '/roblox/textures/terrain-groundnormal.png'

// Coordenadas despejadas junto al spawn para que no choquen con SpawnPad (0,0,10), casas ni el inicio del obby
const HERO_SAKURA_POS: [number, number, number] = [20, 0.14, 2]
const HERO_TERRAIN_POS: [number, number, number] = [-28, 0.18, -14]

function createGlowTexture(inner: string, outer: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const ctx = c.getContext('2d') as CanvasRenderingContext2D
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, inner)
  grad.addColorStop(0.35, outer)
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/* ==================== SAKURA MÍSTICO ANIMADO (GLB + PÉTALOS) ==================== */

function SakuraHeroModel() {
  const gltf = useLoader(GLTFLoader, SAKURA_GLB_URL)
  const lanternLightRef = useRef<THREE.PointLight>(null)

  const { model, mixer, haloTex } = useMemo(() => {
    const tex = createGlowTexture('rgba(255,255,200,1)', 'rgba(190,255,120,0.30)')
    const root = gltf.scene.clone(true)
    const addedHalos: THREE.Sprite[] = []

    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      if (mesh.name.startsWith('Firefly_')) {
        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: tex,
            color: 0xe4ff9a,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        )
        halo.scale.setScalar(0.45)
        mesh.add(halo)
        addedHalos.push(halo)
      }
    })

    const animMixer = new THREE.AnimationMixer(root)
    const preferred =
      gltf.animations.find((c) => c.name === 'sakura_wind_idle') ??
      gltf.animations.find((c) => c.name === 'spring_gust') ??
      gltf.animations[0]
    if (preferred) {
      const action = animMixer.clipAction(preferred)
      action.setLoop(THREE.LoopRepeat, Infinity)
      action.play()
    }

    return { model: root, mixer: animMixer, haloTex: tex }
  }, [gltf])

  useEffect(() => {
    return () => {
      mixer.stopAllAction()
      haloTex.dispose()
      model.traverse((o) => {
        if (o instanceof THREE.Sprite) {
          o.material.dispose()
        }
      })
    }
  }, [model, mixer, haloTex])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    mixer.update(dt)
    const t = state.clock.elapsedTime
    if (lanternLightRef.current) {
      lanternLightRef.current.intensity = 15 + Math.sin(t * 11) * 1.1 + Math.sin(t * 23 + 1.7) * 0.8
    }
  })

  return (
    <group position={HERO_SAKURA_POS} scale={1.9} rotation={[0, -0.45, 0]}>
      <primitive object={model} />
      <pointLight
        ref={lanternLightRef}
        color="#ffb45e"
        intensity={15}
        distance={14}
        decay={1.8}
        position={[2.05, 1.35, 1.45]}
      />
    </group>
  )
}

const PETAL_COUNT = 160

function SakuraPetalRain() {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const { geo, mat, seeds } = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.42, 0.28)
    const m = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const r = rng(774123)
    const palette = ['#ffb7d5', '#ff99c8', '#ffd9e8', '#ffffff', '#f78fb8']
    const s = Array.from({ length: PETAL_COUNT }, () => ({
      x: (r() - 0.5) * 150,
      y: 2 + r() * 26,
      z: -30 + r() * 145,
      speedY: 1.15 + r() * 1.25,
      driftX: 0.8 + r() * 1.4,
      phase: r() * Math.PI * 2,
      spin: 1.5 + r() * 2.5,
      scale: 0.75 + r() * 0.75,
      color: palette[Math.floor(r() * palette.length)],
    }))
    return { geo: g, mat: m, seeds: s }
  }, [])

  useEffect(() => {
    const mesh = meshRef.current
    if (mesh) {
      const col = new THREE.Color()
      seeds.forEach((s, i) => mesh.setColorAt(i, col.set(s.color)))
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    return () => {
      geo.dispose()
      mat.dispose()
    }
  }, [geo, mat, seeds])

  useFrame((state) => {
    const mesh = meshRef.current
    if (!mesh) return
    const t = state.clock.elapsedTime
    for (let i = 0; i < PETAL_COUNT; i++) {
      const s = seeds[i]
      const y = ((s.y - t * s.speedY) % 28 + 28) % 28 + 0.4
      const x = s.x + Math.sin(t * 0.75 + s.phase) * 3.8 + ((t * s.driftX) % 40) - 20
      const z = s.z + Math.cos(t * 0.65 + s.phase) * 2.6
      dummy.position.set(x, y, z)
      dummy.rotation.set(t * s.spin + s.phase, t * s.spin * 0.7, Math.sin(t * 2 + s.phase))
      dummy.scale.setScalar(s.scale)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={meshRef} args={[geo, mat, PETAL_COUNT]} frustumCulled={false} />
}

/* ==================== TERRENO ORGÁNICO VIVO (GLB + PRADERA COMPLETA) ==================== */

function OrganicBaseplateMeadow() {
  const [diffuse, normal] = useLoader(THREE.TextureLoader, [TERRAIN_DIFFUSE_URL, TERRAIN_NORMAL_URL])

  const mat = useMemo(() => {
    const d = diffuse.clone()
    d.colorSpace = THREE.SRGBColorSpace
    d.wrapS = THREE.RepeatWrapping
    d.wrapT = THREE.RepeatWrapping
    d.repeat.set(16, 14)
    d.needsUpdate = true

    const n = normal.clone()
    n.wrapS = THREE.RepeatWrapping
    n.wrapT = THREE.RepeatWrapping
    n.repeat.set(16, 14)
    n.needsUpdate = true

    return new THREE.MeshStandardMaterial({
      map: d,
      normalMap: n,
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: '#98c474',
      roughness: 0.94,
      metalness: 0,
      envMapIntensity: 0.45,
    })
  }, [diffuse, normal])

  const grassData = useMemo(() => {
    const r = rng(339201)
    const tufts: { x: number; z: number; scale: number; phase: number; color: string }[] = []
    const colors = ['#4e8f35', '#61a843', '#3f762b', '#73ba4e', '#e9d86b']
    for (let i = 0; i < 480 && tufts.length < 220; i++) {
      const x = -118 + r() * 236
      const z = -38 + r() * 204
      // Despejar plaza de spawn, inicio del obby, claro del terreno GLB y casas
      if (Math.abs(x) < 12 && z > -2 && z < 22) continue
      if (Math.abs(x) < 10 && z < 0) continue
      if (Math.hypot(x - HERO_TERRAIN_POS[0], z - HERO_TERRAIN_POS[2]) < 16.5) continue
      if (CLASSIC_HOUSES.some(({ position: [hx, , hz] }) => Math.abs(x - hx) < 15 && Math.abs(z - hz) < 15)) continue
      const isFlower = r() > 0.88
      tufts.push({
        x,
        z,
        scale: isFlower ? 0.45 + r() * 0.35 : 0.7 + r() * 0.75,
        phase: r() * Math.PI * 2,
        color: isFlower ? (r() > 0.5 ? '#ffe87c' : '#ffd1e3') : colors[Math.floor(r() * 4)],
      })
    }
    return tufts
  }, [])

  const grassRef = useRef<THREE.InstancedMesh>(null)
  const grassGeo = useMemo(() => new THREE.ConeGeometry(0.45, 1.35, 5), [])
  const grassMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, envMapIntensity: 0.35 }),
    [],
  )
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useEffect(() => {
    const gm = grassRef.current
    if (gm) {
      const c = new THREE.Color()
      grassData.forEach((g, i) => gm.setColorAt(i, c.set(g.color)))
      if (gm.instanceColor) gm.instanceColor.needsUpdate = true
    }
    return () => {
      mat.map?.dispose()
      mat.normalMap?.dispose()
      mat.dispose()
      grassGeo.dispose()
      grassMat.dispose()
    }
  }, [mat, grassGeo, grassMat, grassData])

  useFrame((state) => {
    const gm = grassRef.current
    if (!gm) return
    const t = state.clock.elapsedTime
    for (let i = 0; i < grassData.length; i++) {
      const g = grassData[i]
      dummy.position.set(g.x, g.scale * 0.55, g.z)
      dummy.rotation.set(
        Math.sin(t * 1.45 + g.phase) * 0.14,
        g.phase,
        Math.cos(t * 1.15 + g.phase) * 0.14,
      )
      dummy.scale.set(g.scale, g.scale, g.scale)
      dummy.updateMatrix()
      gm.setMatrixAt(i, dummy.matrix)
    }
    gm.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      {/* Pradera orgánica continua que reemplaza visualmente el suelo gris con studs */}
      <mesh position={[0, 0.015, 66]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[260, 220, 1, 1]} />
        <primitive object={mat} attach="material" />
      </mesh>
      <instancedMesh ref={grassRef} args={[grassGeo, grassMat, grassData.length]} receiveShadow />
    </group>
  )
}

function LivingTerrainHeroModel() {
  const gltf = useLoader(GLTFLoader, TERRAIN_GLB_URL)

  const { model, mixer } = useMemo(() => {
    const root = gltf.scene.clone(true)
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.receiveShadow = true
      const noCast =
        mesh.name.startsWith('GrassPatch') ||
        mesh.name === 'WildlifeTerrain' ||
        mesh.name === 'PondWater' ||
        mesh.name.startsWith('Ripple') ||
        mesh.name === 'Wildflowers'
      mesh.castShadow = !noCast
    })

    const animMixer = new THREE.AnimationMixer(root)
    // Combinar movimiento suave de hierba y mariposas animadas del GLB
    const windClip = gltf.animations.find((c) => c.name === 'grass_wind_idle')
    const butterflyClip = gltf.animations.find((c) => c.name === 'wildlife_butterflies')
    if (windClip) {
      const a = animMixer.clipAction(windClip)
      a.setLoop(THREE.LoopRepeat, Infinity)
      a.play()
    }
    if (butterflyClip) {
      const b = animMixer.clipAction(butterflyClip)
      b.setLoop(THREE.LoopRepeat, Infinity)
      b.play()
    }
    if (!windClip && !butterflyClip && gltf.animations[0]) {
      const f = animMixer.clipAction(gltf.animations[0])
      f.setLoop(THREE.LoopRepeat, Infinity)
      f.play()
    }

    return { model: root, mixer: animMixer }
  }, [gltf])

  useEffect(() => {
    return () => {
      mixer.stopAllAction()
    }
  }, [mixer])

  useFrame((_, rawDt) => {
    mixer.update(Math.min(rawDt, 0.05))
  })

  return (
    <group position={HERO_TERRAIN_POS} scale={1.15} rotation={[0, 0.35, 0]}>
      <primitive object={model} />
    </group>
  )
}

export function WorldEnvironment({
  terrain,
  trees,
}: {
  terrain: TerrainTheme
  trees: TreesTheme
}) {
  return (
    <>
      {terrain === 'organic' && (
        <Suspense fallback={null}>
          <OrganicBaseplateMeadow />
          <LivingTerrainHeroModel />
        </Suspense>
      )}
      {trees === 'sakura' && (
        <>
          <SakuraPetalRain />
          <Suspense fallback={null}>
            <SakuraHeroModel />
          </Suspense>
        </>
      )}
    </>
  )
}
