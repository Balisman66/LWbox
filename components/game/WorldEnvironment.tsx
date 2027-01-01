'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { loadCachedGLTF, loadCachedTexture } from '@/lib/game/glbCache'
import type { TerrainTheme, TreesTheme } from '@/lib/firebase/worldSettings'
import { CLASSIC_HOUSES } from './ClassicScenery'
import { getTreeSites } from './Trees'
import { HERO_SAKURA_CLEAR_X, HERO_SAKURA_CLEAR_Z, RealSakuraForest } from './RealSakuraForest'

const SAKURA_GLB_URL = '/roblox/models/sakura-mistico.glb'
const TERRAIN_GLB_URL = '/roblox/models/terrain-wildlife-living.glb'
const TERRAIN_DIFFUSE_URL = '/roblox/textures/terrain-grounddetail.png'
const TERRAIN_NORMAL_URL = '/roblox/textures/terrain-groundnormal.png'

// Posicion del 1 arbol Sakura autentico despejado de farolas en (-11, 2), (11, 2), (-11, 18), (11, 18)
const HERO_SAKURA_POS: [number, number, number] = [HERO_SAKURA_CLEAR_X, 0.16, HERO_SAKURA_CLEAR_Z]

// Ubicacion del estanque vivo real extraido de Terrain_Wildlife_Living.glb (sin el borde circular)
const POND_ANCHOR_X = -30
const POND_ANCHOR_Z = -14
const POND_ANCHOR_SCALE = 1.35
const POND_ANCHOR_ROT_Y = 0.35

// Centro y semiejes locales del agua dentro de Terrain_Wildlife_Living.glb
const GLB_POND_LOCAL_X = -4.8
const GLB_POND_LOCAL_Z = 3.6
const GLB_POND_RX = 2.65
const GLB_POND_RZ = 2.15
const GLB_POND_WATER_Y = -0.477

// Paleta EXACTA extraida de Terrain_Wildlife_Living.glb
const GLB_GRASS_HEX = '#a5ba7c'
const GLB_GRASS_SHADE_HEX = '#92a86b'
const GLB_GRASS_SUN_HEX = '#b5c88c'
const GLB_DIRT_HEX = '#ae9a7f'
const GLB_DIRT_EDGE_HEX = '#9c8b70'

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

const PATH_SEGS: [number, number, number, number, number][] = [
  [0, 10, 0, -4, 4.4],
  [0, 10, -26, 24, 3.6],
  [0, 10, 27, 10, 3.8],
  [0, 10, -28, -10, 3.5],
  [0, 10, 24, 52, 3.6],
  [24, 52, 84, 32, 3.2],
  [24, 52, 18, 146, 3.4],
  [-26, 24, -92, 72, 3.2],
  [-92, 72, -66, 140, 3.2],
  [18, 146, 92, 120, 3.2],
]

function getPathWeight(x: number, z: number): number {
  const wobble = (noise2(x * 0.08, z * 0.08) - 0.5) * 4.2
  const px = x + wobble * 0.45
  const pz = z - wobble * 0.45
  let best = 0
  for (let i = 0; i < PATH_SEGS.length; i++) {
    const [ax, az, bx, bz, w] = PATH_SEGS[i]
    const d = distToSegment(px, pz, ax, az, bx, bz)
    const k = Math.max(0, 1 - d / w)
    if (k > best) best = k
  }
  return Math.min(1, best * best * (3 - 2 * best))
}

// Convierte coordenadas del mundo a coordenadas locales del estanque real para excavar la poza sin borde circular
function getPondLocalDist(wx: number, wz: number): number {
  const dx = (wx - POND_ANCHOR_X) / POND_ANCHOR_SCALE
  const dz = (wz - POND_ANCHOR_Z) / POND_ANCHOR_SCALE
  const cos = Math.cos(-POND_ANCHOR_ROT_Y)
  const sin = Math.sin(-POND_ANCHOR_ROT_Y)
  const lx = dx * cos - dz * sin
  const lz = dx * sin + dz * cos
  const nx = (lx - GLB_POND_LOCAL_X) / GLB_POND_RX
  const nz = (lz - GLB_POND_LOCAL_Z) / GLB_POND_RZ
  return Math.hypot(nx, nz)
}

function getPondWorldCenter(): [number, number] {
  const cos = Math.cos(POND_ANCHOR_ROT_Y)
  const sin = Math.sin(POND_ANCHOR_ROT_Y)
  const wx = POND_ANCHOR_X + (GLB_POND_LOCAL_X * cos - GLB_POND_LOCAL_Z * sin) * POND_ANCHOR_SCALE
  const wz = POND_ANCHOR_Z + (GLB_POND_LOCAL_X * sin + GLB_POND_LOCAL_Z * cos) * POND_ANCHOR_SCALE
  return [wx, wz]
}

function getMeadowHeight(wx: number, wz: number): number {
  const pd = getPondLocalDist(wx, wz)
  if (pd >= 1.55) return 0.02
  if (pd <= 0.72) return -0.78
  const t = (pd - 0.72) / (1.55 - 0.72)
  const s = t * t * (3 - 2 * t)
  return -0.78 + s * 0.8
}

// Extrae y centra una geometria REAL de un GLB en (0, 0, 0) apoyada en y = 0
function extractCenteredMesh(
  root: THREE.Object3D,
  name: string,
  groundOffset = 0,
  preserveX = false,
): { geo: THREE.BufferGeometry; mat: THREE.Material } | null {
  const obj = root.getObjectByName(name)
  if (!obj || !(obj as THREE.Mesh).isMesh) return null
  const mesh = obj as THREE.Mesh
  mesh.updateWorldMatrix(true, false)
  const geo = mesh.geometry.clone()
  geo.computeBoundingBox()
  const box = geo.boundingBox
  if (box) {
    const cx = preserveX ? 0 : (box.min.x + box.max.x) * 0.5
    const cz = (box.min.z + box.max.z) * 0.5
    const minY = box.min.y
    geo.translate(-cx, -minY + groundOffset, -cz)
  }
  const mat = Array.isArray(mesh.material) ? mesh.material[0].clone() : mesh.material.clone()
  return { geo, mat }
}

// Extrae una geometria ligera de hierba ultrafina (9 briznas, 1 triangulo cada una = 9 tris!)
// usando los colores EXACTOS de GrassPatch_0 en Terrain_Wildlife_Living.glb (#8b9e60 -> #b5cb85)
function createGlbMatchedGrassTuftGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const r = rng(5150)
  for (let b = 0; b < 9; b++) {
    const angle = (b / 9) * Math.PI * 2 + r() * 0.5
    const h = 0.72 + r() * 0.56
    const w = 0.055 + r() * 0.025
    const lean = 0.22 + r() * 0.28
    const ox = (r() - 0.5) * 0.95
    const oz = (r() - 0.5) * 0.95

    const positions = new Float32Array([
      -w * 0.5, 0, 0,
      w * 0.5, 0, 0,
      0, h, lean,
    ])
    const normals = new Float32Array([0, 0.3, 0.95, 0, 0.3, 0.95, 0, 0.45, 0.89])
    const heights = new Float32Array([0, 0, 1])
    const blade = new THREE.BufferGeometry()
    blade.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    blade.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    blade.setAttribute('aTip', new THREE.BufferAttribute(heights, 1))
    blade.rotateY(angle)
    blade.translate(ox, 0, oz)
    parts.push(blade)
  }
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  return merged ?? new THREE.BufferGeometry()
}

function createWildflowerHeadGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2
    const petal = new THREE.CircleGeometry(0.14, 5)
    petal.rotateX(-Math.PI / 2)
    petal.translate(Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13)
    parts.push(petal.index ? petal.toNonIndexed() : petal)
  }
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  return merged ?? new THREE.CircleGeometry(0.2, 5)
}

// Shader liviano para la alfombra de hierba fina con paleta EXACTA #8b9e60 -> #b5cb85 del GLB
const GRASS_VERT = /* glsl */ `
  uniform float uTime;
  attribute float aTip;
  varying float vTip;
  varying vec3 vCol;
  void main() {
    vTip = aTip;
    #ifdef USE_INSTANCING_COLOR
      vCol = instanceColor;
    #else
      vCol = vec3(0.55, 0.62, 0.38);
    #endif
    vec4 wp = instanceMatrix * vec4(position, 1.0);
    float wind = sin(uTime * 1.65 + wp.x * 0.16 + wp.z * 0.12) * 0.22
               + sin(uTime * 2.9 + wp.x * 0.32 - wp.z * 0.25) * 0.08;
    wp.x += wind * vTip;
    wp.z += wind * 0.4 * vTip;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const GRASS_FRAG = /* glsl */ `
  varying float vTip;
  varying vec3 vCol;
  void main() {
    // Raiz #8b9e60 y punta luminosa #b5cb85 identica a GrassPatch_0 de Terrain_Wildlife_Living.glb
    vec3 root = vCol * 0.88;
    vec3 tip = vCol * vec3(1.16, 1.18, 1.08);
    gl_FragColor = vec4(mix(root, tip, vTip), 1.0);
  }
`

const REAL_GRASS_PATCH_COUNT = 155
const FINE_GRASS_TUFT_COUNT = 4200
const REAL_SHRUB_COUNT = 82
const REAL_ROCK_COUNT = 115
const REAL_REED_COUNT = 30
const FLOWER_COUNT = 220
const BUTTERFLY_COUNT = 26

/* ==================== 1. SAKURA MÍSTICO AUTÉNTICO (1 HERO GLB + PÉTALOS) ==================== */

function SakuraHeroModel({ active }: { active: boolean }) {
  const [gltf, setGltf] = useState<GLTF | null>(null)
  const lanternLightRef = useRef<THREE.PointLight>(null)

  useEffect(() => {
    let cancelled = false
    loadCachedGLTF(SAKURA_GLB_URL)
      .then((g) => {
        if (!cancelled) setGltf(g)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const built = useMemo(() => {
    if (!gltf) return null
    const tex = createGlowTexture('rgba(255,255,200,1)', 'rgba(190,255,120,0.30)')
    const root = gltf.scene.clone(true)

    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      // CRITICO para FPS en movil/iOS: solo proyectan sombra tronco, raices y ramas principales
      const casts =
        mesh.name === 'Trunk' || mesh.name.startsWith('Root') || mesh.name.startsWith('Branch')
      mesh.castShadow = casts
      mesh.receiveShadow = !mesh.name.startsWith('Firefly_') && !mesh.name.startsWith('PetalFall_')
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

    const shadowTex = createGlowTexture('rgba(20, 32, 22, 0.34)', 'rgba(20, 32, 22, 0.16)')
    return { model: root, mixer: animMixer, haloTex: tex, shadowTex }
  }, [gltf])

  useEffect(() => {
    if (!built) return
    return () => {
      built.mixer.stopAllAction()
      built.haloTex.dispose()
      built.shadowTex.dispose()
      built.model.traverse((o) => {
        if (o instanceof THREE.Sprite) o.material.dispose()
      })
    }
  }, [built])

  useFrame((state, rawDt) => {
    if (!active || !built) return
    built.mixer.update(Math.min(rawDt, 0.05))
    const t = state.clock.elapsedTime
    if (lanternLightRef.current) {
      lanternLightRef.current.intensity = 15 + Math.sin(t * 11) * 1.1 + Math.sin(t * 23 + 1.7) * 0.8
    }
  })

  if (!built) return null

  return (
    <group position={HERO_SAKURA_POS} scale={1.85} rotation={[0, -0.55, 0]} visible={active}>
      <primitive object={built.model} />
      {/* Sombra suave moteada de la copa del Sakura heroico alineada con la direccion real del sol */}
      <mesh position={[-0.95, 0.025, -2.15]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.15, 0.96, 1]}>
        <planeGeometry args={[5.4, 5.4]} />
        <meshBasicMaterial
          map={built.shadowTex}
          transparent
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
      <pointLight
        ref={lanternLightRef}
        color="#ffb45e"
        intensity={active ? 15 : 0}
        distance={15}
        decay={1.8}
        position={[2.05, 1.35, 1.45]}
        visible={active}
      />
    </group>
  )
}

const PETAL_COUNT = 200

function SakuraPetalRain({ active }: { active: boolean }) {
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
    if (!active) return
    const mesh = meshRef.current
    if (!mesh) return
    const t = state.clock.elapsedTime
    for (let i = 0; i < PETAL_COUNT; i++) {
      const s = seeds[i]
      const y = ((((s.y - t * s.speedY) % 28) + 28) % 28) + 0.4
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

  return <instancedMesh ref={meshRef} args={[geo, mat, PETAL_COUNT]} frustumCulled={false} visible={active} />
}

/* ==================== 2. TERRENO ORGÁNICO 100% REAL (EXTRAÍDO DE Terrain_Wildlife_Living.glb) ==================== */

function OrganicWildlifeWorld({ active }: { active: boolean }) {
  const [bundle, setBundle] = useState<{
    gltf: GLTF
    diffuse: THREE.Texture
    normal: THREE.Texture
  } | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([
      loadCachedGLTF(TERRAIN_GLB_URL),
      loadCachedTexture(TERRAIN_DIFFUSE_URL),
      loadCachedTexture(TERRAIN_NORMAL_URL),
    ])
      .then(([gltf, diffuse, normal]) => {
        if (!cancelled) setBundle({ gltf, diffuse, normal })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Extraer las geometrias y materiales REALES de Terrain_Wildlife_Living.glb (SIN el borde circular!)
  const realAssets = useMemo(() => {
    if (!bundle) return null
    const { gltf, diffuse, normal } = bundle
    const src = gltf.scene

    // 1. Suelo 260x220 con las texturas EXACTAS GroundDetail/GroundNormal a la escala exacta del GLB
    //    y la paleta EXACTA de WildlifeTerrain (#a5ba7c cesped, #ae9a7f camino de tierra)
    const groundGeo = new THREE.PlaneGeometry(260, 220, 64, 54)
    groundGeo.rotateX(-Math.PI / 2)
    groundGeo.translate(0, 0, 66)

    const pos = groundGeo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const treeSites = getTreeSites().filter((s) => s.y === 0)

    const colGrass = new THREE.Color(GLB_GRASS_HEX)
    const colGrassShade = new THREE.Color(GLB_GRASS_SHADE_HEX)
    const colGrassSun = new THREE.Color(GLB_GRASS_SUN_HEX)
    const colDirt = new THREE.Color(GLB_DIRT_HEX)
    const colDirtEdge = new THREE.Color(GLB_DIRT_EDGE_HEX)
    const colPondBed = new THREE.Color('#6f6c53')
    const tmp = new THREE.Color()

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const y = getMeadowHeight(x, z)
      pos.setY(i, y)

      const n = fbm2(x * 0.036, z * 0.036)
      const m = noise2(x * 0.095 + 19, z * 0.095 - 11)

      tmp.copy(colGrass).lerp(colGrassSun, Math.max(0, Math.min(1, (n - 0.35) * 1.45)))
      if (m < 0.42) tmp.lerp(colGrassShade, (0.42 - m) * 0.95)

      // Sombra suave bajo los arboles (solo los cercanos por distancia Manhattan rapida)
      for (let t = 0; t < treeSites.length; t++) {
        const dx = Math.abs(x - treeSites[t].x)
        const dz = Math.abs(z - treeSites[t].z)
        if (dx < 6.5 && dz < 6.5) {
          const d = Math.hypot(dx, dz)
          if (d < 6.5) tmp.lerp(colGrassShade, (1 - d / 6.5) * 0.45)
        }
      }

      // Camino de tierra organico identico al sendero del GLB (#ae9a7f)
      const pw = getPathWeight(x, z)
      if (pw > 0.02) {
        tmp.lerp(pw < 0.55 ? colDirtEdge : colDirt, pw * 0.95)
      }

      // Lecho suave bajo el estanque real
      const pd = getPondLocalDist(x, z)
      if (pd < 1.25) {
        const blend = Math.max(0, Math.min(1, (1.25 - pd) / 0.55))
        tmp.lerp(colPondBed, blend * 0.85)
      }

      colors[i * 3] = tmp.r
      colors[i * 3 + 1] = tmp.g
      colors[i * 3 + 2] = tmp.b
    }
    groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    groundGeo.computeVertexNormals()

    const dTex = diffuse.clone()
    dTex.colorSpace = THREE.SRGBColorSpace
    dTex.wrapS = THREE.RepeatWrapping
    dTex.wrapT = THREE.RepeatWrapping
    dTex.repeat.set(86, 73) // Escala 1:1 con UV (-4.17..4.17 en 25u) de Terrain_Wildlife_Living.glb
    dTex.needsUpdate = true

    const nTex = normal.clone()
    nTex.wrapS = THREE.RepeatWrapping
    nTex.wrapT = THREE.RepeatWrapping
    nTex.repeat.set(86, 73)
    nTex.needsUpdate = true

    const groundMat = new THREE.MeshStandardMaterial({
      map: dTex,
      normalMap: nTex,
      normalScale: new THREE.Vector2(0.85, 0.85),
      vertexColors: true,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.45,
    })

    // 2. Piezas REALES extraidas directamente de Terrain_Wildlife_Living.glb
    const grassPatch = extractCenteredMesh(src, 'GrassPatch_0', -0.02)
    const shrubA = extractCenteredMesh(src, 'Shrub_0_Foliage', -0.04)
    const shrubB = extractCenteredMesh(src, 'Shrub_1_Foliage', -0.04)
    const rockA = extractCenteredMesh(src, 'Rock_0', -0.08)
    const rockB = extractCenteredMesh(src, 'Rock_1', -0.08)
    const reed = extractCenteredMesh(src, 'ReedCluster_0_Reeds', -0.04)
    const bfLeft = extractCenteredMesh(src, 'Butterfly_0_WingLMesh', 0, true)
    const bfRight = extractCenteredMesh(src, 'Butterfly_0_WingRMesh', 0, true)

    // 3. Grupo del estanque y props autenticos (SIN WildlifeTerrain para eliminar por completo el disco ovalado!)
    const propsGroup = new THREE.Group()
    const cloned = src.clone(true)
    const keepNames = [
      'PondWater',
      'Ripple_',
      'LilyPads',
      'PondRock_',
      'SteppingStones',
      'FallenLog',
      'Mushrooms',
      'Wildflowers',
    ]
    const toKeep: THREE.Object3D[] = []
    cloned.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      if (keepNames.some((k) => mesh.name === k || mesh.name.startsWith(k))) {
        mesh.updateWorldMatrix(true, false)
        const cloneMesh = mesh.clone()
        mesh.matrixWorld.decompose(cloneMesh.position, cloneMesh.quaternion, cloneMesh.scale)
        cloneMesh.castShadow = mesh.name === 'FallenLog' || mesh.name.startsWith('PondRock_')
        cloneMesh.receiveShadow = mesh.name !== 'PondWater' && !mesh.name.startsWith('Ripple_')
        // Elevar ligeramente el tronco, hongos y piedras para apoyar limpio sobre y = 0.02
        if (mesh.name === 'FallenLog' || mesh.name === 'Mushrooms' || mesh.name === 'SteppingStones') {
          cloneMesh.position.y += 0.04
        }
        toKeep.push(cloneMesh)
      }
    })
    for (const k of toKeep) propsGroup.add(k)

    // 4. Alfombra fina animada en GPU con el color exacto de GrassPatch_0 (#8b9e60 -> #b5cb85)
    const fineGrassGeo = createGlbMatchedGrassTuftGeometry()
    const fineGrassMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: GRASS_VERT,
      fragmentShader: GRASS_FRAG,
      side: THREE.DoubleSide,
    })

    const stemGeo = new THREE.CylinderGeometry(0.022, 0.028, 1, 5)
    const stemMat = new THREE.MeshStandardMaterial({ color: '#86a265', roughness: 0.9 })
    const flowerGeo = createWildflowerHeadGeometry()
    const flowerMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.72,
      side: THREE.DoubleSide,
    })

    return {
      groundGeo,
      groundMat,
      grassPatch,
      shrubA,
      shrubB,
      rockA,
      rockB,
      reed,
      bfLeft,
      bfRight,
      propsGroup,
      fineGrassGeo,
      fineGrassMat,
      stemGeo,
      stemMat,
      flowerGeo,
      flowerMat,
    }
  }, [bundle])

  // Distribucion organica por TODO el suelo 260x220
  const scatter = useMemo(() => {
    const r = rng(339201)
    const [pondX, pondZ] = getPondWorldCenter()
    const isBlocked = (x: number, z: number, padHouse = 14) => {
      if (Math.abs(x) < 8.5 && z > 2 && z < 18) return true
      if (Math.abs(x) < 6 && z < 2) return true
      if (getPondLocalDist(x, z) < 1.32) return true
      if (Math.hypot(x - HERO_SAKURA_POS[0], z - HERO_SAKURA_POS[2]) < 8.5) return true
      if (CLASSIC_HOUSES.some(({ position: [hx, , hz] }) => Math.abs(x - hx) < padHouse && Math.abs(z - hz) < padHouse)) {
        return true
      }
      return false
    }

    // 155 parches REALES GrassPatch_0 extraidos del GLB (concentrados alrededor de todo el recorrido y bordes)
    const realPatches: { x: number; z: number; sx: number; sy: number; sz: number; yaw: number }[] = []
    for (let i = 0; i < 1800 && realPatches.length < REAL_GRASS_PATCH_COUNT; i++) {
      // Mitad en la zona jugable cercana (spawn, estanque, camino principal) y mitad repartidos por todo el mapa
      const near = i < 900
      const x = near ? -82 + r() * 164 : -124 + r() * 248
      const z = near ? -34 + r() * 124 : -40 + r() * 208
      if (isBlocked(x, z, 12.2)) continue
      if (getPathWeight(x, z) > 0.56 && r() > 0.1) continue
      const sc = 1.25 + r() * 0.72
      realPatches.push({ x, z, sx: sc, sy: 0.92 + r() * 0.45, sz: sc, yaw: r() * Math.PI * 2 })
    }

    // 4,200 manojos ultrafinos (#8b9e60 -> #b5cb85) cubriendo TODO el mapa 260x220 de forma uniforme
    const fineGrass: { x: number; z: number; s: number; sy: number; yaw: number; color: string }[] = []
    const bladePalette = ['#8ea565', '#9cb272', '#a8bc7b', '#879e61', '#b2c584', '#94ab6c']
    for (let i = 0; i < 12000 && fineGrass.length < FINE_GRASS_TUFT_COUNT; i++) {
      const x = -126 + r() * 252
      const z = -42 + r() * 214
      if (isBlocked(x, z, 12)) continue
      if (getPathWeight(x, z) > 0.55 && r() > 0.12) continue
      fineGrass.push({
        x,
        z,
        s: 0.95 + r() * 0.9,
        sy: 0.75 + r() * 0.7,
        yaw: r() * Math.PI * 2,
        color: bladePalette[Math.floor(r() * bladePalette.length)],
      })
    }

    // Arbustos REALES extraidos del GLB (Shrub_0_Foliage y Shrub_1_Foliage) por todo el suelo
    const shrubsA: { x: number; z: number; s: number; yaw: number }[] = []
    const shrubsB: { x: number; z: number; s: number; yaw: number }[] = []
    for (let i = 0; i < 800 && shrubsA.length + shrubsB.length < REAL_SHRUB_COUNT; i++) {
      const x = -120 + r() * 240
      const z = -38 + r() * 204
      if (isBlocked(x, z, 15)) continue
      if (getPathWeight(x, z) > 0.25) continue
      const item = { x, z, s: 1.05 + r() * 0.85, yaw: r() * Math.PI * 2 }
      if (i % 2 === 0) shrubsA.push(item)
      else shrubsB.push(item)
    }

    // Piedras REALES extraidas del GLB (Rock_0 y Rock_1, blanco mate suave) por senderos y pradera
    const rocksA: { x: number; z: number; sx: number; sy: number; sz: number; yaw: number }[] = []
    const rocksB: { x: number; z: number; sx: number; sy: number; sz: number; yaw: number }[] = []
    for (let i = 0; i < 900 && rocksA.length + rocksB.length < REAL_ROCK_COUNT; i++) {
      const x = -120 + r() * 240
      const z = -38 + r() * 206
      if (isBlocked(x, z, 13.5)) continue
      const onPath = getPathWeight(x, z) > 0.58
      if (!onPath && r() > 0.28) continue
      const item = {
        x,
        z,
        sx: onPath ? 1.05 + r() * 0.65 : 0.85 + r() * 1.1,
        sy: onPath ? 0.35 + r() * 0.15 : 0.72 + r() * 0.75,
        sz: onPath ? 0.9 + r() * 0.55 : 0.8 + r() * 0.95,
        yaw: r() * Math.PI * 2,
      }
      if (i % 2 === 0) rocksA.push(item)
      else rocksB.push(item)
    }

    // Juncos REALES (ReedCluster_0_Reeds) rodeando la orilla del estanque real y zonas frescas
    const reeds: { x: number; z: number; s: number; yaw: number }[] = []
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + r() * 0.22
      const rx = pondX + Math.cos(a) * (4.3 + r() * 1.9)
      const rz = pondZ + Math.sin(a) * (3.7 + r() * 1.7)
      reeds.push({ x: rx, z: rz, s: 1.05 + r() * 0.55, yaw: r() * Math.PI * 2 })
    }
    for (let i = 0; i < 200 && reeds.length < REAL_REED_COUNT; i++) {
      const x = -105 + r() * 210
      const z = -30 + r() * 175
      if (isBlocked(x, z, 15) || getPathWeight(x, z) > 0.2) continue
      reeds.push({ x, z, s: 0.95 + r() * 0.55, yaw: r() * Math.PI * 2 })
    }

    // Flores silvestres delicadas (colores suaves del GLB: crema, blanco, rosa palo, lavanda)
    const flowers: { x: number; z: number; h: number; s: number; yaw: number; color: string }[] = []
    const flowerPalette = ['#fdf9f3', '#fff4cc', '#f9cedd', '#e4d4f7', '#ffe8d6']
    for (let i = 0; i < 1400 && flowers.length < FLOWER_COUNT; i++) {
      const x = -118 + r() * 236
      const z = -36 + r() * 202
      if (isBlocked(x, z, 13.5)) continue
      if (getPathWeight(x, z) > 0.35) continue
      flowers.push({
        x,
        z,
        h: 0.34 + r() * 0.32,
        s: 0.65 + r() * 0.55,
        yaw: r() * Math.PI * 2,
        color: flowerPalette[Math.floor(r() * flowerPalette.length)],
      })
    }

    // Mariposas REALES volando por toda la pradera
    const butterflies = Array.from({ length: BUTTERFLY_COUNT }, (_, i) => ({
      cx: i < 8 ? pondX + (r() - 0.5) * 18 : -85 + r() * 170,
      cz: i < 8 ? pondZ + (r() - 0.5) * 18 : -25 + r() * 155,
      radius: 4.5 + r() * 11,
      y: 1.4 + r() * 3.4,
      speed: 0.38 + r() * 0.45,
      phase: r() * Math.PI * 2,
    }))

    return { realPatches, fineGrass, shrubsA, shrubsB, rocksA, rocksB, reeds, flowers, butterflies }
  }, [])

  const realPatchRef = useRef<THREE.InstancedMesh>(null)
  const fineGrassRef = useRef<THREE.InstancedMesh>(null)
  const shrubARef = useRef<THREE.InstancedMesh>(null)
  const shrubBRef = useRef<THREE.InstancedMesh>(null)
  const rockARef = useRef<THREE.InstancedMesh>(null)
  const rockBRef = useRef<THREE.InstancedMesh>(null)
  const reedRef = useRef<THREE.InstancedMesh>(null)
  const stemRef = useRef<THREE.InstancedMesh>(null)
  const flowerRef = useRef<THREE.InstancedMesh>(null)
  const bfLeftRef = useRef<THREE.InstancedMesh>(null)
  const bfRightRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useEffect(() => {
    if (!realAssets) return
    const col = new THREE.Color()

    const rp = realPatchRef.current
    if (rp) {
      scatter.realPatches.forEach((p, i) => {
        dummy.position.set(p.x, getMeadowHeight(p.x, p.z), p.z)
        dummy.rotation.set(0, p.yaw, 0)
        dummy.scale.set(p.sx, p.sy, p.sz)
        dummy.updateMatrix()
        rp.setMatrixAt(i, dummy.matrix)
      })
      rp.instanceMatrix.needsUpdate = true
    }

    const fg = fineGrassRef.current
    if (fg) {
      scatter.fineGrass.forEach((g, i) => {
        dummy.position.set(g.x, getMeadowHeight(g.x, g.z), g.z)
        dummy.rotation.set(0, g.yaw, 0)
        dummy.scale.set(g.s, g.sy, g.s)
        dummy.updateMatrix()
        fg.setMatrixAt(i, dummy.matrix)
        fg.setColorAt(i, col.set(g.color))
      })
      fg.instanceMatrix.needsUpdate = true
      if (fg.instanceColor) fg.instanceColor.needsUpdate = true
    }

    const sa = shrubARef.current
    if (sa) {
      scatter.shrubsA.forEach((b, i) => {
        dummy.position.set(b.x, getMeadowHeight(b.x, b.z), b.z)
        dummy.rotation.set(0, b.yaw, 0)
        dummy.scale.setScalar(b.s)
        dummy.updateMatrix()
        sa.setMatrixAt(i, dummy.matrix)
      })
      sa.instanceMatrix.needsUpdate = true
    }

    const sb = shrubBRef.current
    if (sb) {
      scatter.shrubsB.forEach((b, i) => {
        dummy.position.set(b.x, getMeadowHeight(b.x, b.z), b.z)
        dummy.rotation.set(0, b.yaw, 0)
        dummy.scale.setScalar(b.s)
        dummy.updateMatrix()
        sb.setMatrixAt(i, dummy.matrix)
      })
      sb.instanceMatrix.needsUpdate = true
    }

    const ra = rockARef.current
    if (ra) {
      scatter.rocksA.forEach((rk, i) => {
        dummy.position.set(rk.x, getMeadowHeight(rk.x, rk.z), rk.z)
        dummy.rotation.set(0.06, rk.yaw, 0.04)
        dummy.scale.set(rk.sx, rk.sy, rk.sz)
        dummy.updateMatrix()
        ra.setMatrixAt(i, dummy.matrix)
      })
      ra.instanceMatrix.needsUpdate = true
    }

    const rb = rockBRef.current
    if (rb) {
      scatter.rocksB.forEach((rk, i) => {
        dummy.position.set(rk.x, getMeadowHeight(rk.x, rk.z), rk.z)
        dummy.rotation.set(0.04, rk.yaw, 0.06)
        dummy.scale.set(rk.sx, rk.sy, rk.sz)
        dummy.updateMatrix()
        rb.setMatrixAt(i, dummy.matrix)
      })
      rb.instanceMatrix.needsUpdate = true
    }

    const rd = reedRef.current
    if (rd) {
      scatter.reeds.forEach((p, i) => {
        dummy.position.set(p.x, getMeadowHeight(p.x, p.z), p.z)
        dummy.rotation.set(0, p.yaw, 0)
        dummy.scale.setScalar(p.s)
        dummy.updateMatrix()
        rd.setMatrixAt(i, dummy.matrix)
      })
      rd.instanceMatrix.needsUpdate = true
    }

    const st = stemRef.current
    const fl = flowerRef.current
    if (st && fl) {
      scatter.flowers.forEach((f, i) => {
        const y0 = getMeadowHeight(f.x, f.z)
        dummy.position.set(f.x, y0 + f.h * 0.5, f.z)
        dummy.rotation.set(0, f.yaw, 0)
        dummy.scale.set(1, f.h, 1)
        dummy.updateMatrix()
        st.setMatrixAt(i, dummy.matrix)

        dummy.position.set(f.x, y0 + f.h + 0.01, f.z)
        dummy.rotation.set(0.16, f.yaw, 0)
        dummy.scale.setScalar(f.s)
        dummy.updateMatrix()
        fl.setMatrixAt(i, dummy.matrix)
        fl.setColorAt(i, col.set(f.color))
      })
      st.instanceMatrix.needsUpdate = true
      fl.instanceMatrix.needsUpdate = true
      if (fl.instanceColor) fl.instanceColor.needsUpdate = true
    }

    return () => {
      realAssets.groundGeo.dispose()
      realAssets.groundMat.map?.dispose()
      realAssets.groundMat.normalMap?.dispose()
      realAssets.groundMat.dispose()
      realAssets.grassPatch?.geo.dispose()
      realAssets.grassPatch?.mat.dispose()
      realAssets.shrubA?.geo.dispose()
      realAssets.shrubA?.mat.dispose()
      realAssets.shrubB?.geo.dispose()
      realAssets.shrubB?.mat.dispose()
      realAssets.rockA?.geo.dispose()
      realAssets.rockA?.mat.dispose()
      realAssets.rockB?.geo.dispose()
      realAssets.rockB?.mat.dispose()
      realAssets.reed?.geo.dispose()
      realAssets.reed?.mat.dispose()
      realAssets.bfLeft?.geo.dispose()
      realAssets.bfLeft?.mat.dispose()
      realAssets.bfRight?.geo.dispose()
      realAssets.bfRight?.mat.dispose()
      realAssets.fineGrassGeo.dispose()
      realAssets.fineGrassMat.dispose()
      realAssets.stemGeo.dispose()
      realAssets.stemMat.dispose()
      realAssets.flowerGeo.dispose()
      realAssets.flowerMat.dispose()
    }
  }, [realAssets, scatter, dummy])

  useFrame((state) => {
    if (!active || !realAssets) return
    const t = state.clock.elapsedTime
    realAssets.fineGrassMat.uniforms.uTime.value = t

    const bL = bfLeftRef.current
    const bR = bfRightRef.current
    if (bL && bR) {
      for (let i = 0; i < scatter.butterflies.length; i++) {
        const bf = scatter.butterflies[i]
        const a = t * bf.speed + bf.phase
        const x = bf.cx + Math.cos(a) * bf.radius
        const z = bf.cz + Math.sin(a * 0.85) * bf.radius
        const y = bf.y + Math.sin(t * 2.1 + bf.phase) * 0.55
        const yaw = -a
        const flap = Math.sin(t * 14 + bf.phase) * 0.9

        dummy.position.set(x, y, z)
        dummy.rotation.set(0, yaw, flap)
        dummy.scale.setScalar(1.35)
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

  if (!realAssets) return null

  return (
    <group visible={active}>
      {/* Suelo completo 260x220 con texturas, UV y paleta EXACTA de Terrain_Wildlife_Living.glb */}
      <mesh geometry={realAssets.groundGeo} material={realAssets.groundMat} receiveShadow />

      {/* Alfombra continua de 4,200 manojos ultrafinos (#8b9e60 -> #b5cb85) animados en GPU */}
      <instancedMesh
        ref={fineGrassRef}
        args={[realAssets.fineGrassGeo, realAssets.fineGrassMat, scatter.fineGrass.length]}
        frustumCulled={false}
      />

      {/* 155 parches REALES GrassPatch_0 extraidos del GLB distribuidos por todo el mapa */}
      {realAssets.grassPatch && (
        <instancedMesh
          ref={realPatchRef}
          args={[realAssets.grassPatch.geo, realAssets.grassPatch.mat, scatter.realPatches.length]}
          receiveShadow
          frustumCulled={false}
        />
      )}

      {/* Arbustos REALES Shrub_0 / Shrub_1 extraidos del GLB */}
      {realAssets.shrubA && (
        <instancedMesh
          ref={shrubARef}
          args={[realAssets.shrubA.geo, realAssets.shrubA.mat, scatter.shrubsA.length]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
      )}
      {realAssets.shrubB && (
        <instancedMesh
          ref={shrubBRef}
          args={[realAssets.shrubB.geo, realAssets.shrubB.mat, scatter.shrubsB.length]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
      )}

      {/* Rocas REALES Rock_0 / Rock_1 extraidas del GLB (con sombras reales, muy livianas) */}
      {realAssets.rockA && (
        <instancedMesh
          ref={rockARef}
          args={[realAssets.rockA.geo, realAssets.rockA.mat, scatter.rocksA.length]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
      )}
      {realAssets.rockB && (
        <instancedMesh
          ref={rockBRef}
          args={[realAssets.rockB.geo, realAssets.rockB.mat, scatter.rocksB.length]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
      )}

      {/* Juncos REALES ReedCluster_0 extraidos del GLB */}
      {realAssets.reed && (
        <instancedMesh
          ref={reedRef}
          args={[realAssets.reed.geo, realAssets.reed.mat, scatter.reeds.length]}
          receiveShadow
          frustumCulled={false}
        />
      )}

      {/* Flores silvestres suaves */}
      <instancedMesh ref={stemRef} args={[realAssets.stemGeo, realAssets.stemMat, scatter.flowers.length]} frustumCulled={false} />
      <instancedMesh ref={flowerRef} args={[realAssets.flowerGeo, realAssets.flowerMat, scatter.flowers.length]} frustumCulled={false} />

      {/* Estanque real, nenufares, ondas, tronco caido, hongos y piedras integrados SIN borde ovalado */}
      <group
        position={[POND_ANCHOR_X, -GLB_POND_WATER_Y * 0.08, POND_ANCHOR_Z]}
        scale={POND_ANCHOR_SCALE}
        rotation={[0, POND_ANCHOR_ROT_Y, 0]}
      >
        <primitive object={realAssets.propsGroup} />
      </group>

      {/* Mariposas REALES extraidas del GLB volando por todo el mapa */}
      {realAssets.bfLeft && realAssets.bfRight && (
        <>
          <instancedMesh
            ref={bfLeftRef}
            args={[realAssets.bfLeft.geo, realAssets.bfLeft.mat, scatter.butterflies.length]}
            frustumCulled={false}
          />
          <instancedMesh
            ref={bfRightRef}
            args={[realAssets.bfRight.geo, realAssets.bfRight.mat, scatter.butterflies.length]}
            frustumCulled={false}
          />
        </>
      )}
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
  // Montaje perezoso permanente: se carga una sola vez cuando el admin lo activa y luego
  // alternar Default <-> Realista es instantaneo (visible={...}), sin congelar ni usar Suspense.
  const [hasOrganic, setHasOrganic] = useState(terrain === 'organic')
  const [hasSakura, setHasSakura] = useState(trees === 'sakura')

  useEffect(() => {
    if (terrain === 'organic' && !hasOrganic) setHasOrganic(true)
  }, [terrain, hasOrganic])

  useEffect(() => {
    if (trees === 'sakura' && !hasSakura) setHasSakura(true)
  }, [trees, hasSakura])

  return (
    <>
      {hasOrganic && <OrganicWildlifeWorld active={terrain === 'organic'} />}
      {hasSakura && (
        <>
          <SakuraPetalRain active={trees === 'sakura'} />
          <SakuraHeroModel active={trees === 'sakura'} />
          <RealSakuraForest active={trees === 'sakura'} />
        </>
      )}
    </>
  )
}
