'use client'

import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { TerrainTheme, TreesTheme } from '@/lib/firebase/worldSettings'
import { CLASSIC_HOUSES } from './ClassicScenery'
import { getTreeSites } from './Trees'
import { HERO_SAKURA_CLEAR_X, HERO_SAKURA_CLEAR_Z, RealSakuraForest } from './RealSakuraForest'

const SAKURA_GLB_URL = '/roblox/models/sakura-mistico.glb'
const TERRAIN_GLB_URL = '/roblox/models/terrain-wildlife-living.glb'
const TERRAIN_DIFFUSE_URL = '/roblox/textures/terrain-grounddetail.png'
const TERRAIN_NORMAL_URL = '/roblox/textures/terrain-groundnormal.png'

// Hero Sakura autentico despejado de las farolas en (-11, 2), (11, 2), (-11, 18), (11, 18)
const HERO_SAKURA_POS: [number, number, number] = [HERO_SAKURA_CLEAR_X, 0.16, HERO_SAKURA_CLEAR_Z]
// Claro del estanque de Terrain_Wildlife_Living.glb integrado a ras de pradera
const HERO_TERRAIN_POS: [number, number, number] = [-30, -0.1, -14]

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

// Ruido suave 2D determinista para mezclar biomas de pradera, claros soleados y caminos de tierra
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

// Distancia a segmento 2D para trazar caminos organicos de tierra conectando el mundo
function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax
  const abz = bz - az
  const lenSq = abx * abx + abz * abz
  const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq)) : 0
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t))
}

function getPathWeight(x: number, z: number): number {
  const wobble = (noise2(x * 0.08, z * 0.08) - 0.5) * 4.2
  const segs: [number, number, number, number, number][] = [
    [0, 10, 0, -4, 4.4], // Spawn -> inicio obby
    [0, 10, -26, 24, 3.6], // Spawn -> Casa 1
    [0, 10, 27, 10, 3.8], // Spawn -> Sakura Hero
    [0, 10, -24, -10, 3.4], // Spawn -> Estanque vivo
    [0, 10, 24, 52, 3.6], // Spawn -> camino sur
    [24, 52, 84, 32, 3.2], // Camino -> Casa 2
    [24, 52, 18, 146, 3.4], // Camino -> Casa 5
    [-26, 24, -92, 72, 3.2], // Casa 1 -> Casa 3
    [-92, 72, -66, 140, 3.2], // Casa 3 -> Casa 4
    [18, 146, 92, 120, 3.2], // Casa 5 -> Casa 6
  ]
  let best = 0
  for (const [ax, az, bx, bz, w] of segs) {
    const d = distToSegment(x + wobble * 0.45, z - wobble * 0.45, ax, az, bx, bz)
    const k = Math.max(0, 1 - d / w)
    if (k > best) best = k
  }
  return Math.min(1, best * best * (3 - 2 * best))
}

/* ==================== 1. SAKURA MÍSTICO AUTÉNTICO (ÚNICO HERO GLB + PÉTALOS) ==================== */

function SakuraHeroModel() {
  const gltf = useLoader(GLTFLoader, SAKURA_GLB_URL)
  const lanternLightRef = useRef<THREE.PointLight>(null)

  const { model, mixer, haloTex } = useMemo(() => {
    const tex = createGlowTexture('rgba(255,255,200,1)', 'rgba(190,255,120,0.30)')
    const root = gltf.scene.clone(true)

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
        if (o instanceof THREE.Sprite) o.material.dispose()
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
    <group position={HERO_SAKURA_POS} scale={1.85} rotation={[0, -0.55, 0]}>
      <primitive object={model} />
      <pointLight
        ref={lanternLightRef}
        color="#ffb45e"
        intensity={15}
        distance={15}
        decay={1.8}
        position={[2.05, 1.35, 1.45]}
      />
    </group>
  )
}

const PETAL_COUNT = 240

function SakuraPetalRain() {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const { geo, mat, seeds } = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.4, 0.26)
    const m = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const r = rng(774123)
    const palette = ['#ffb7d5', '#ff99c8', '#ffd9e8', '#ffffff', '#f78fb8']
    const s = Array.from({ length: PETAL_COUNT }, () => ({
      x: (r() - 0.5) * 190,
      y: 2 + r() * 26,
      z: -36 + r() * 185,
      speedY: 1.05 + r() * 1.2,
      driftX: 0.7 + r() * 1.35,
      phase: r() * Math.PI * 2,
      spin: 1.4 + r() * 2.4,
      scale: 0.72 + r() * 0.78,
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
      const y = (((s.y - t * s.speedY) % 28) + 28) % 28 + 0.4
      const x = s.x + Math.sin(t * 0.75 + s.phase) * 4.2 + ((t * s.driftX) % 36) - 18
      const z = s.z + Math.cos(t * 0.65 + s.phase) * 2.8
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

/* ==================== 2. TERRENO ORGÁNICO COMPLETO (PRADERA 3D REAL + FLORA + MARIPOSAS) ==================== */

// Construye un manojo REAL de 5 briznas de hierba curvas y ahusadas (nada de conos planos)
function createGrassTuftGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const r = rng(5150)

  for (let b = 0; b < 5; b++) {
    const angle = (b / 5) * Math.PI * 2 + r() * 0.45
    const h = 0.72 + r() * 0.62
    const w = 0.085 + r() * 0.035
    const lean = 0.24 + r() * 0.26
    const segs = 3
    const blade = new THREE.PlaneGeometry(w, h, 1, segs)
    const pos = blade.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i) + h / 2 // 0 en base -> h en punta
      const t = py / h
      const taper = 1 - Math.pow(t, 1.35)
      const px = pos.getX(i) * taper
      const pz = t * t * lean
      pos.setXYZ(i, px, py, pz)
    }
    blade.computeVertexNormals()
    blade.rotateY(angle)
    blade.translate(Math.cos(angle) * 0.12, 0, Math.sin(angle) * 0.12)
    parts.push(blade.index ? blade.toNonIndexed() : blade)
  }
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  return merged ?? new THREE.PlaneGeometry(0.4, 0.9)
}

// Tarjeta de follaje frondoso para arbustos organicos reales
function createShrubLeafTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.clearRect(0, 0, 128, 128)
  const r = rng(90210)
  const cols = ['#2f6b28', '#3f8431', '#539e3c', '#6ab54b', '#7ec756']
  for (let i = 0; i < 42; i++) {
    const a = r() * Math.PI * 2
    const d = Math.pow(r(), 0.72) * 44
    g.save()
    g.translate(64 + Math.cos(a) * d, 64 + Math.sin(a) * d)
    g.rotate(r() * Math.PI * 2)
    g.fillStyle = cols[Math.floor(r() * cols.length)]
    g.beginPath()
    g.ellipse(0, 0, 13 + r() * 8, 6 + r() * 4, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createShrubClusterGeometry(): THREE.BufferGeometry {
  const r = rng(421)
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 6; i++) {
    const p = new THREE.PlaneGeometry(2.1, 1.7, 2, 2)
    const pos = p.attributes.position as THREE.BufferAttribute
    for (let k = 0; k < pos.count; k++) {
      const px = pos.getX(k)
      const py = pos.getY(k)
      pos.setZ(k, -(px * px + py * py) * 0.12)
    }
    p.computeVertexNormals()
    const m = new THREE.Matrix4()
    const rot = new THREE.Euler((r() - 0.5) * 0.65, (i / 6) * Math.PI + r() * 0.4, (r() - 0.5) * 0.25)
    m.compose(
      new THREE.Vector3((r() - 0.5) * 0.65, 0.7 + (r() - 0.5) * 0.35, (r() - 0.5) * 0.65),
      new THREE.Quaternion().setFromEuler(rot),
      new THREE.Vector3(1, 1, 1),
    )
    p.applyMatrix4(m)
    parts.push(p.index ? p.toNonIndexed() : p)
  }
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  return merged ?? new THREE.PlaneGeometry(1.8, 1.5)
}

function createWildflowerHeadGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2
    const petal = new THREE.CircleGeometry(0.16, 6)
    petal.rotateX(-Math.PI / 2)
    petal.translate(Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16)
    parts.push(petal.index ? petal.toNonIndexed() : petal)
  }
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  return merged ?? new THREE.CircleGeometry(0.25, 6)
}

const GRASS_TUFTS_COUNT = 3400
const FLOWER_COUNT = 240
const SHRUB_COUNT = 54
const STONE_COUNT = 85
const BUTTERFLY_COUNT = 28

const GRASS_VERT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vHeight;
  void main() {
    vUv = uv;
    vHeight = clamp(position.y / 1.25, 0.0, 1.0);
    #ifdef USE_INSTANCING_COLOR
      vColor = instanceColor;
    #else
      vColor = vec3(0.36, 0.66, 0.25);
    #endif
    vec4 wp = instanceMatrix * vec4(position, 1.0);
    float wind = sin(uTime * 1.8 + wp.x * 0.14 + wp.z * 0.11) * 0.26
               + sin(uTime * 3.1 + wp.x * 0.35 - wp.z * 0.28) * 0.09;
    wp.x += wind * vHeight * vHeight;
    wp.z += wind * 0.45 * vHeight * vHeight;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const GRASS_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vHeight;
  void main() {
    // Sombra suave en la raiz y puntas luminosas besadas por el sol
    vec3 root = vColor * 0.56;
    vec3 tip = vColor * vec3(1.18, 1.22, 0.92);
    vec3 col = mix(root, tip, smoothstep(0.0, 0.95, vHeight));
    gl_FragColor = vec4(col, 1.0);
  }
`

function OrganicBaseplateMeadow() {
  const [diffuse, normal] = useLoader(THREE.TextureLoader, [TERRAIN_DIFFUSE_URL, TERRAIN_NORMAL_URL])

  // Suelo vertex-colored de 260x220 con praderas, claros soleados, anillos bajo arboles y caminos de tierra
  const { groundGeo, groundMat } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(260, 220, 96, 80)
    geo.rotateX(-Math.PI / 2)
    geo.translate(0, 0.015, 66)

    const pos = geo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const treeSites = getTreeSites().filter((s) => s.y === 0)
    const colGrassA = new THREE.Color('#5a983e')
    const colGrassB = new THREE.Color('#77b451')
    const colMoss = new THREE.Color('#447834')
    const colDirt = new THREE.Color('#8e704c')
    const colMud = new THREE.Color('#665138')
    const tmp = new THREE.Color()

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const n = fbm2(x * 0.032, z * 0.032)
      const m = noise2(x * 0.085 + 31, z * 0.085 - 17)

      tmp.copy(colGrassA).lerp(colGrassB, Math.max(0, Math.min(1, n * 1.25 - 0.1)))
      if (m < 0.36) tmp.lerp(colMoss, (0.36 - m) * 1.45)

      // Anillo suave de sombra/musgo humedo bajo cada arbol
      for (let t = 0; t < treeSites.length; t++) {
        const d = Math.hypot(x - treeSites[t].x, z - treeSites[t].z)
        if (d < 6.5) {
          tmp.lerp(colMoss, (1 - d / 6.5) * 0.45)
        }
      }

      // Camino de tierra organico conectando todo el mapa
      const pw = getPathWeight(x, z)
      if (pw > 0.01) {
        const edgeMix = pw < 0.55 ? colMud : colDirt
        tmp.lerp(edgeMix, pw * 0.92)
      }

      // Disolver el borde exacto del estanque vivo para evitar el corte ovalado
      const dPond = Math.hypot(x - HERO_TERRAIN_POS[0], z - HERO_TERRAIN_POS[2])
      if (dPond < 19) {
        tmp.lerp(colMoss, Math.max(0, (1 - dPond / 19) * 0.32))
      }

      colors[i * 3] = tmp.r
      colors[i * 3 + 1] = tmp.g
      colors[i * 3 + 2] = tmp.b
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()

    const d = diffuse.clone()
    d.colorSpace = THREE.SRGBColorSpace
    d.wrapS = THREE.RepeatWrapping
    d.wrapT = THREE.RepeatWrapping
    d.repeat.set(32, 26)
    d.needsUpdate = true

    const nrm = normal.clone()
    nrm.wrapS = THREE.RepeatWrapping
    nrm.wrapT = THREE.RepeatWrapping
    nrm.repeat.set(32, 26)
    nrm.needsUpdate = true

    const mat = new THREE.MeshStandardMaterial({
      map: d,
      normalMap: nrm,
      normalScale: new THREE.Vector2(1.05, 1.05),
      vertexColors: true,
      roughness: 0.95,
      metalness: 0,
      envMapIntensity: 0.35,
    })

    return { groundGeo: geo, groundMat: mat }
  }, [diffuse, normal])

  // Densidad de cesped 3D real, flores, arbustos organicos, piedras y mariposas por TODO el mapa
  const scatter = useMemo(() => {
    const r = rng(339201)
    const grass: { x: number; z: number; s: number; sy: number; yaw: number; color: string }[] = []
    const flowers: { x: number; z: number; h: number; s: number; yaw: number; color: string }[] = []
    const shrubs: { x: number; z: number; s: number; yaw: number; color: string }[] = []
    const stones: { x: number; z: number; sx: number; sy: number; sz: number; yaw: number; color: string }[] = []
    const butterflies: {
      cx: number
      cz: number
      radius: number
      y: number
      speed: number
      phase: number
      color: string
    }[] = []

    const grassPalette = ['#4b8e32', '#5ea63e', '#6fb747', '#3f7b2c', '#82bf50', '#549637']
    const flowerPalette = ['#fff9e6', '#ffe45e', '#ffbdd6', '#d8c2ff', '#ffffff']
    const isBlocked = (x: number, z: number, padHouse = 14) => {
      if (Math.abs(x) < 8.5 && z > 2 && z < 18) return true // SpawnPad
      if (Math.abs(x) < 6 && z < 2) return true // Entrada obby
      if (Math.hypot(x - HERO_TERRAIN_POS[0], z - HERO_TERRAIN_POS[2]) < 15.2) return true // Claro GLB
      if (Math.hypot(x - HERO_SAKURA_POS[0], z - HERO_SAKURA_POS[2]) < 8.5) return true // Base hero sakura
      if (CLASSIC_HOUSES.some(({ position: [hx, , hz] }) => Math.abs(x - hx) < padHouse && Math.abs(z - hz) < padHouse))
        return true
      return false
    }

    for (let i = 0; i < 12000 && grass.length < GRASS_TUFTS_COUNT; i++) {
      const x = -125 + r() * 250
      const z = -40 + r() * 210
      if (isBlocked(x, z, 12.2)) continue
      // Menos hierba justo en el centro de los caminos de tierra para dejarlos legibles
      if (getPathWeight(x, z) > 0.58 && r() > 0.14) continue
      const patch = fbm2(x * 0.09, z * 0.09)
      grass.push({
        x,
        z,
        s: 0.78 + r() * 0.78 + patch * 0.4,
        sy: 0.65 + r() * 0.85,
        yaw: r() * Math.PI * 2,
        color: grassPalette[Math.floor(r() * grassPalette.length)],
      })
    }

    for (let i = 0; i < 1400 && flowers.length < FLOWER_COUNT; i++) {
      const x = -118 + r() * 236
      const z = -38 + r() * 204
      if (isBlocked(x, z, 13.5)) continue
      if (getPathWeight(x, z) > 0.4) continue
      flowers.push({
        x,
        z,
        h: 0.36 + r() * 0.34,
        s: 0.65 + r() * 0.6,
        yaw: r() * Math.PI * 2,
        color: flowerPalette[Math.floor(r() * flowerPalette.length)],
      })
    }

    for (let i = 0; i < 600 && shrubs.length < SHRUB_COUNT; i++) {
      const x = -118 + r() * 236
      const z = -36 + r() * 200
      if (isBlocked(x, z, 15)) continue
      if (getPathWeight(x, z) > 0.25) continue
      shrubs.push({
        x,
        z,
        s: 0.95 + r() * 0.9,
        yaw: r() * Math.PI * 2,
        color: r() > 0.3 ? '#8ec96e' : '#a8d984',
      })
    }

    for (let i = 0; i < 700 && stones.length < STONE_COUNT; i++) {
      const x = -118 + r() * 236
      const z = -36 + r() * 202
      if (isBlocked(x, z, 13.5)) continue
      const onPath = getPathWeight(x, z) > 0.62
      if (!onPath && r() > 0.22) continue
      stones.push({
        x,
        z,
        sx: onPath ? 0.95 + r() * 0.6 : 0.75 + r() * 0.85,
        sy: onPath ? 0.14 : 0.35 + r() * 0.4,
        sz: onPath ? 0.75 + r() * 0.5 : 0.65 + r() * 0.75,
        yaw: r() * Math.PI * 2,
        color: onPath ? '#9d9890' : r() > 0.5 ? '#7f8782' : '#6e7671',
      })
    }

    const bfPalette = ['#ffe45e', '#7de3ff', '#ffb0d8', '#fff4cc']
    for (let i = 0; i < BUTTERFLY_COUNT; i++) {
      butterflies.push({
        cx: -68 + r() * 136,
        cz: -22 + r() * 135,
        radius: 5 + r() * 11,
        y: 1.8 + r() * 3.6,
        speed: 0.35 + r() * 0.45,
        phase: r() * Math.PI * 2,
        color: bfPalette[i % bfPalette.length],
      })
    }

    return { grass, flowers, shrubs, stones, butterflies }
  }, [])

  const grassGeo = useMemo(createGrassTuftGeometry, [])
  const grassMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: GRASS_VERT,
        fragmentShader: GRASS_FRAG,
        side: THREE.DoubleSide,
      }),
    [],
  )
  const stemGeo = useMemo(() => new THREE.CylinderGeometry(0.025, 0.032, 1, 5), [])
  const stemMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4d8a35', roughness: 0.9 }), [])
  const flowerGeo = useMemo(createWildflowerHeadGeometry, [])
  const flowerMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65, side: THREE.DoubleSide }),
    [],
  )
  const shrubTex = useMemo(createShrubLeafTexture, [])
  const shrubGeo = useMemo(createShrubClusterGeometry, [])
  const shrubMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: shrubTex,
        alphaTest: 0.32,
        side: THREE.DoubleSide,
        roughness: 0.84,
      }),
    [shrubTex],
  )
  const stoneGeo = useMemo(() => new THREE.DodecahedronGeometry(0.7, 1), [])
  const stoneMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 }), [])
  const wingLeftGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.28, 0.34)
    g.rotateX(-Math.PI / 2)
    g.translate(-0.14, 0, 0)
    return g
  }, [])
  const wingRightGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.28, 0.34)
    g.rotateX(-Math.PI / 2)
    g.translate(0.14, 0, 0)
    return g
  }, [])
  const wingMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      }),
    [],
  )

  const grassRef = useRef<THREE.InstancedMesh>(null)
  const stemRef = useRef<THREE.InstancedMesh>(null)
  const flowerRef = useRef<THREE.InstancedMesh>(null)
  const shrubRef = useRef<THREE.InstancedMesh>(null)
  const stoneRef = useRef<THREE.InstancedMesh>(null)
  const bfLeftRef = useRef<THREE.InstancedMesh>(null)
  const bfRightRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useEffect(() => {
    const col = new THREE.Color()

    const gm = grassRef.current
    if (gm) {
      scatter.grass.forEach((g, i) => {
        dummy.position.set(g.x, 0.01, g.z)
        dummy.rotation.set(0, g.yaw, 0)
        dummy.scale.set(g.s, g.sy, g.s)
        dummy.updateMatrix()
        gm.setMatrixAt(i, dummy.matrix)
        gm.setColorAt(i, col.set(g.color))
      })
      gm.instanceMatrix.needsUpdate = true
      if (gm.instanceColor) gm.instanceColor.needsUpdate = true
    }

    const st = stemRef.current
    const fl = flowerRef.current
    if (st && fl) {
      scatter.flowers.forEach((f, i) => {
        dummy.position.set(f.x, f.h / 2, f.z)
        dummy.rotation.set(0, f.yaw, 0)
        dummy.scale.set(1, f.h, 1)
        dummy.updateMatrix()
        st.setMatrixAt(i, dummy.matrix)

        dummy.position.set(f.x, f.h + 0.02, f.z)
        dummy.rotation.set(0.18, f.yaw, 0)
        dummy.scale.setScalar(f.s)
        dummy.updateMatrix()
        fl.setMatrixAt(i, dummy.matrix)
        fl.setColorAt(i, col.set(f.color))
      })
      st.instanceMatrix.needsUpdate = true
      fl.instanceMatrix.needsUpdate = true
      if (fl.instanceColor) fl.instanceColor.needsUpdate = true
    }

    const sh = shrubRef.current
    if (sh) {
      scatter.shrubs.forEach((b, i) => {
        dummy.position.set(b.x, 0.02, b.z)
        dummy.rotation.set(0, b.yaw, 0)
        dummy.scale.setScalar(b.s)
        dummy.updateMatrix()
        sh.setMatrixAt(i, dummy.matrix)
        sh.setColorAt(i, col.set(b.color))
      })
      sh.instanceMatrix.needsUpdate = true
      if (sh.instanceColor) sh.instanceColor.needsUpdate = true
    }

    const rk = stoneRef.current
    if (rk) {
      scatter.stones.forEach((s, i) => {
        dummy.position.set(s.x, s.sy * 0.25, s.z)
        dummy.rotation.set(0.08, s.yaw, 0.06)
        dummy.scale.set(s.sx, s.sy, s.sz)
        dummy.updateMatrix()
        rk.setMatrixAt(i, dummy.matrix)
        rk.setColorAt(i, col.set(s.color))
      })
      rk.instanceMatrix.needsUpdate = true
      if (rk.instanceColor) rk.instanceColor.needsUpdate = true
    }

    const bL = bfLeftRef.current
    const bR = bfRightRef.current
    if (bL && bR) {
      scatter.butterflies.forEach((bf, i) => {
        bL.setColorAt(i, col.set(bf.color))
        bR.setColorAt(i, col.set(bf.color))
      })
      if (bL.instanceColor) bL.instanceColor.needsUpdate = true
      if (bR.instanceColor) bR.instanceColor.needsUpdate = true
    }

    return () => {
      groundGeo.dispose()
      groundMat.map?.dispose()
      groundMat.normalMap?.dispose()
      groundMat.dispose()
      grassGeo.dispose()
      grassMat.dispose()
      stemGeo.dispose()
      stemMat.dispose()
      flowerGeo.dispose()
      flowerMat.dispose()
      shrubTex.dispose()
      shrubGeo.dispose()
      shrubMat.dispose()
      stoneGeo.dispose()
      stoneMat.dispose()
      wingLeftGeo.dispose()
      wingRightGeo.dispose()
      wingMat.dispose()
    }
  }, [
    scatter,
    dummy,
    groundGeo,
    groundMat,
    grassGeo,
    grassMat,
    stemGeo,
    stemMat,
    flowerGeo,
    flowerMat,
    shrubTex,
    shrubGeo,
    shrubMat,
    stoneGeo,
    stoneMat,
    wingLeftGeo,
    wingRightGeo,
    wingMat,
  ])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    grassMat.uniforms.uTime.value = t

    const bL = bfLeftRef.current
    const bR = bfRightRef.current
    if (bL && bR) {
      for (let i = 0; i < scatter.butterflies.length; i++) {
        const bf = scatter.butterflies[i]
        const a = t * bf.speed + bf.phase
        const x = bf.cx + Math.cos(a) * bf.radius
        const z = bf.cz + Math.sin(a * 0.85) * bf.radius
        const y = bf.y + Math.sin(t * 2.1 + bf.phase) * 0.65
        const yaw = -a
        const flap = Math.sin(t * 14 + bf.phase) * 0.95

        dummy.position.set(x, y, z)
        dummy.rotation.set(0, yaw, flap)
        dummy.scale.setScalar(1)
        dummy.updateMatrix()
        bL.setMatrixAt(i, dummy.matrix)

        dummy.rotation.set(0, yaw, -flap)
        dummy.updateMatrix()
        bR.setMatrixAt(i, dummy.matrix)
      }
      bL.instanceMatrix.needsUpdate = true
      bR.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group>
      {/* Pradera organica completa con caminos de tierra, musgo y claros de sol */}
      <mesh geometry={groundGeo} material={groundMat} receiveShadow />
      {/* 3,400 manojos 3D (~17,000 briznas curvas) animados en GPU */}
      <instancedMesh ref={grassRef} args={[grassGeo, grassMat, scatter.grass.length]} frustumCulled={false} />
      {/* Flores silvestres 3D */}
      <instancedMesh ref={stemRef} args={[stemGeo, stemMat, scatter.flowers.length]} />
      <instancedMesh ref={flowerRef} args={[flowerGeo, flowerMat, scatter.flowers.length]} />
      {/* Arbustos organicos frondosos */}
      <instancedMesh ref={shrubRef} args={[shrubGeo, shrubMat, scatter.shrubs.length]} castShadow receiveShadow />
      {/* Piedras de sendero y rocas musgosas */}
      <instancedMesh ref={stoneRef} args={[stoneGeo, stoneMat, scatter.stones.length]} castShadow receiveShadow />
      {/* Mariposas animadas por toda la pradera */}
      <instancedMesh ref={bfLeftRef} args={[wingLeftGeo, wingMat, scatter.butterflies.length]} frustumCulled={false} />
      <instancedMesh ref={bfRightRef} args={[wingRightGeo, wingMat, scatter.butterflies.length]} frustumCulled={false} />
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
    <group position={HERO_TERRAIN_POS} scale={1.3} rotation={[0, 0.35, 0]}>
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
            <RealSakuraForest />
          </Suspense>
        </>
      )}
    </>
  )
}
