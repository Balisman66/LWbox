'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { loadCachedGLTF, loadCachedTexture } from '@/lib/game/glbCache'
import type { GameEngine } from '@/lib/game/engine'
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

// Ubicacion del estanque vivo real extraido de Terrain_Wildlife_Living.glb (sin el disco circular)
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

// Dimensiones exactas de la baseplate 260x220 centrada en (0, 0, 66)
const GROUND_W = 260
const GROUND_D = 220
const GROUND_MIN_X = -130
const GROUND_MIN_Z = -44
const GROUND_CENTER_Z = 66
const GROUND_BASE_Y = 0.01

// Densidad optimizada para aspecto identico a Terrain_Wildlife_Living.glb con alto FPS en movil/iOS
const INNER_GRASS_TILE = 38
const INNER_GRASS_GRID = 38 // 1,444 manojos x 16 briznas = 23,104 briznas finas alrededor del jugador
const MID_GRASS_TILE = 90
const MID_GRASS_GRID = 34 // 1,156 manojos x 10 briznas = 11,560 briznas de transicion media
const FAR_GRASS_COUNT = 960 // 960 manojos x 6 briznas repartidos estaticamente por todo el mapa 260x220

const REAL_SHRUB_COUNT = 72
const REAL_ROCK_COUNT = 88
const REAL_REED_COUNT = 28
const FLOWER_COUNT = 260
const BUTTERFLY_COUNT = 24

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
  [0, 10, 0, -4, 4.2],
  [0, 10, -26, 24, 3.4],
  [0, 10, 27, 10, 3.5],
  [0, 10, -28, -10, 3.4],
  [0, 10, 24, 52, 3.5],
  [24, 52, 84, 32, 3.1],
  [24, 52, 18, 146, 3.2],
  [-26, 24, -92, 72, 3.1],
  [-92, 72, -66, 140, 3.1],
  [18, 146, 92, 120, 3.1],
]

function getPathWeight(x: number, z: number): number {
  const wobble = (noise2(x * 0.085, z * 0.085) - 0.5) * 4.2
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
  if (pd >= 1.55) return GROUND_BASE_Y
  if (pd <= 0.72) return -0.78
  const t = (pd - 0.72) / (1.55 - 0.72)
  const s = t * t * (3 - 2 * t)
  return -0.78 + s * (GROUND_BASE_Y + 0.78)
}

// Textura de mascara 256x256 (R=densidad cesped, G=humedad/lushness, B=dentro de la baseplate)
function createGrassMaskTexture(): THREE.DataTexture {
  const W = 256
  const H = 256
  const data = new Uint8Array(W * H * 4)

  for (let iz = 0; iz < H; iz++) {
    const wz = GROUND_MIN_Z + ((iz + 0.5) / H) * GROUND_D
    for (let ix = 0; ix < W; ix++) {
      const wx = GROUND_MIN_X + ((ix + 0.5) / W) * GROUND_W
      const idx = (iz * W + ix) * 4

      // Recorte suave en el sendero de tierra (igual que build-terrain.mjs: deja muy poca hierba en los bordes)
      const pw = getPathWeight(wx, wz)
      let density = 1 - sstep(0.28, 0.72, pw)

      // Recorte limpio del estanque
      const pd = getPondLocalDist(wx, wz)
      if (pd < 1.18) density *= sstep(0.86, 1.18, pd)

      // Despejar ligeramente la placa de spawn (0, 10)
      const sd = Math.max(Math.abs(wx) - 6.2, Math.abs(wz - 10) - 6.2)
      if (sd < 1.8) density *= sstep(0, 1.8, sd)

      // Despejar interior de las casas clasicas
      for (let h = 0; h < CLASSIC_HOUSES.length; h++) {
        const [hx, , hz] = CLASSIC_HOUSES[h].position
        const hd = Math.max(Math.abs(wx - hx) - 10.6, Math.abs(wz - hz) - 10.6)
        if (hd < 2.2) density *= sstep(0, 2.2, hd)
      }

      // Despejar nucleo del tronco Sakura heroico
      const heroD = Math.hypot(wx - HERO_SAKURA_POS[0], wz - HERO_SAKURA_POS[2])
      if (heroD < 2.8) density *= sstep(1.2, 2.8, heroD)

      // Humedad/frondosidad para alternar pradera verde fresca y salvia dorada
      let lush = fbm2(wx * 0.065 + 31, wz * 0.065 + 17)
      if (pd < 1.75) lush = Math.max(lush, 0.78)

      // Borde exterior de la baseplate 260x220
      const edgeX = Math.min(wx - GROUND_MIN_X, GROUND_MIN_X + GROUND_W - wx)
      const edgeZ = Math.min(wz - GROUND_MIN_Z, GROUND_MIN_Z + GROUND_D - wz)
      const edge = sstep(0.4, 3.2, Math.min(edgeX, edgeZ))

      data[idx] = Math.round(clamp01(density) * 255)
      data[idx + 1] = Math.round(clamp01(lush) * 255)
      data[idx + 2] = Math.round(clamp01(edge) * 255)
      data[idx + 3] = 255
    }
  }

  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat)
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.generateMipmaps = false
  tex.flipY = false
  tex.needsUpdate = true
  return tex
}

// Geometria de manojo de briznas curvadas IDENTICA a build-terrain.mjs (5 verts / 3 tris por brizna)
// usando los colores lineales EXACTOS de Living_Grass en Terrain_Wildlife_Living.glb
function createAuthenticGrassClumpGeometry(
  seed: number,
  bladeCount: number,
  spread: number,
  widthMin: number,
  widthMax: number,
  heightMin: number,
  heightMax: number,
): THREE.BufferGeometry {
  const r = rng(seed)
  const vertsPerBlade = 5
  const trisPerBlade = 3
  const posArr = new Float32Array(bladeCount * vertsPerBlade * 3)
  const colArr = new Float32Array(bladeCount * vertsPerBlade * 3)
  const normArr = new Float32Array(bladeCount * vertsPerBlade * 3)
  const uvArr = new Float32Array(bladeCount * vertsPerBlade * 2)
  const idxArr = new Uint32Array(bladeCount * trisPerBlade * 3)

  for (let b = 0; b < bladeCount; b++) {
    const ox = (r() - 0.5) * spread
    const oz = (r() - 0.5) * spread
    const lush = r()
    const seedHead = r() < 0.055
    let H = lerp(heightMin, heightMax, lush) * (0.85 + r() * 0.35)
    if (seedHead) H *= 1.28
    const W = lerp(widthMin, widthMax, r())
    const yaw = r() * Math.PI * 2
    const wdx = Math.cos(yaw)
    const wdz = Math.sin(yaw)
    const la = r() * Math.PI * 2
    const ldx = Math.cos(la)
    const ldz = Math.sin(la)
    const leanAmt = 0.14 + r() * 0.38

    // Colores lineales EXACTOS de tools/build-terrain.mjs (Terrain_Wildlife_Living.glb)
    const cBaseR = lerp(0.30, 0.15, lush)
    const cBaseG = lerp(0.33, 0.30, lush)
    const cBaseB = lerp(0.12, 0.10, lush)
    const cTipR = seedHead ? 0.78 : lerp(0.62, 0.40, lush)
    const cTipG = seedHead ? 0.68 : lerp(0.62, 0.62, lush)
    const cTipB = seedHead ? 0.40 : lerp(0.29, 0.23, lush)
    const jtR = 0.88 + r() * 0.22
    const jtG = 0.90 + r() * 0.18
    const jtB = 0.88 + r() * 0.20

    const vBase = b * vertsPerBlade
    const stages: [number, number][] = [
      [0, 1],
      [0.45, 0.6],
      [1, 0],
    ]
    let write = 0
    for (let s = 0; s < stages.length; s++) {
      const [v, wf] = stages[s]
      const cx = ox + ldx * leanAmt * H * 0.55 * v * v
      const cz = oz + ldz * leanAmt * H * 0.55 * v * v
      const cy = H * v * (1 - 0.16 * leanAmt * v * v)

      const cr = lerp(cBaseR, cTipR, v) * jtR
      const cg = lerp(cBaseG, cTipG, v) * jtG
      const cb = lerp(cBaseB, cTipB, v) * jtB

      // Normales suaves orientadas hacia arriba para evitar caras negras con el sol
      const ny = lerp(0.76, 0.96, v)
      const nh = Math.sqrt(1 - ny * ny)
      const nx = -ldz * nh
      const nz = ldx * nh

      if (wf === 0) {
        const vi = vBase + write
        posArr[vi * 3] = cx
        posArr[vi * 3 + 1] = cy
        posArr[vi * 3 + 2] = cz
        colArr[vi * 3] = cr
        colArr[vi * 3 + 1] = cg
        colArr[vi * 3 + 2] = cb
        normArr[vi * 3] = 0
        normArr[vi * 3 + 1] = 1
        normArr[vi * 3 + 2] = 0
        uvArr[vi * 2] = 0.5
        uvArr[vi * 2 + 1] = v
        write++
      } else {
        const hw = W * wf * 0.5
        const vl = vBase + write
        posArr[vl * 3] = cx - wdx * hw
        posArr[vl * 3 + 1] = cy
        posArr[vl * 3 + 2] = cz - wdz * hw
        colArr[vl * 3] = cr
        colArr[vl * 3 + 1] = cg
        colArr[vl * 3 + 2] = cb
        normArr[vl * 3] = nx
        normArr[vl * 3 + 1] = ny
        normArr[vl * 3 + 2] = nz
        uvArr[vl * 2] = 0
        uvArr[vl * 2 + 1] = v
        write++

        const vr = vBase + write
        posArr[vr * 3] = cx + wdx * hw
        posArr[vr * 3 + 1] = cy
        posArr[vr * 3 + 2] = cz + wdz * hw
        colArr[vr * 3] = cr
        colArr[vr * 3 + 1] = cg
        colArr[vr * 3 + 2] = cb
        normArr[vr * 3] = nx
        normArr[vr * 3 + 1] = ny
        normArr[vr * 3 + 2] = nz
        uvArr[vr * 2] = 1
        uvArr[vr * 2 + 1] = v
        write++
      }
    }

    const ii = b * trisPerBlade * 3
    idxArr[ii + 0] = vBase
    idxArr[ii + 1] = vBase + 2
    idxArr[ii + 2] = vBase + 1
    idxArr[ii + 3] = vBase + 1
    idxArr[ii + 4] = vBase + 2
    idxArr[ii + 5] = vBase + 3
    idxArr[ii + 6] = vBase + 2
    idxArr[ii + 7] = vBase + 4
    idxArr[ii + 8] = vBase + 3
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2))
  geo.setIndex(new THREE.BufferAttribute(idxArr, 1))
  geo.computeBoundingSphere()
  return geo
}

interface GrassShaderUniforms {
  uTime: { value: number }
  uPlayerPos: { value: THREE.Vector2 }
  uTileSize: { value: number }
  uFadeStart: { value: number }
  uFadeEnd: { value: number }
  uMaskTex: { value: THREE.DataTexture }
}

// Extiende MeshStandardMaterial de Living_Grass para soportar viento, mascara y wrapping infinito
// conservando iluminacion PBR real, sombras recibidas, niebla y ciclo dia/noche/lluvia/nieve/matrix
function createLivingGrassMaterial(
  maskTex: THREE.DataTexture,
  tileSize: number,
  fadeStart: number,
  fadeEnd: number,
  cacheKey: string,
): { mat: THREE.MeshStandardMaterial; uniforms: GrassShaderUniforms } {
  const uniforms: GrassShaderUniforms = {
    uTime: { value: 0 },
    uPlayerPos: { value: new THREE.Vector2(0, 10) },
    uTileSize: { value: tileSize },
    uFadeStart: { value: fadeStart },
    uFadeEnd: { value: fadeEnd },
    uMaskTex: { value: maskTex },
  }

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.0,
    emissive: 0x16240c,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
    envMapIntensity: 0.45,
  })

  mat.customProgramCacheKey = () => cacheKey
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime
    shader.uniforms.uPlayerPos = uniforms.uPlayerPos
    shader.uniforms.uTileSize = uniforms.uTileSize
    shader.uniforms.uFadeStart = uniforms.uFadeStart
    shader.uniforms.uFadeEnd = uniforms.uFadeEnd
    shader.uniforms.uMaskTex = uniforms.uMaskTex

    shader.vertexShader =
      `
uniform float uTime;
uniform vec2 uPlayerPos;
uniform float uTileSize;
uniform float uFadeStart;
uniform float uFadeEnd;
uniform sampler2D uMaskTex;
varying float vGrassLush;
varying float vGrassTip;
` + shader.vertexShader

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `
vec4 mvPosition = vec4( transformed, 1.0 );
vec4 gWorldPosOut = mvPosition;
vGrassTip = uv.y;
vGrassLush = 0.5;
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  vec2 gBaseXZ = instanceMatrix[3].xz;
  vec2 gShift = uTileSize > 0.0 ? uTileSize * floor((uPlayerPos - gBaseXZ) / uTileSize + 0.5) : vec2(0.0);
  vec2 gWorldXZ = gBaseXZ + gShift;
  vec2 gMaskUv = (gWorldXZ - vec2(${GROUND_MIN_X.toFixed(1)}, ${GROUND_MIN_Z.toFixed(1)})) / vec2(${GROUND_W.toFixed(1)}, ${GROUND_D.toFixed(1)});
  vec4 gMask = texture2D(uMaskTex, clamp(gMaskUv, 0.0, 1.0));
  vGrassLush = gMask.g;
  float gEdgeFade = 1.0;
  if (uTileSize > 0.0) {
    float gDist = length(gWorldXZ - uPlayerPos);
    gEdgeFade = 1.0 - smoothstep(uFadeStart, uFadeEnd, gDist);
  }
  float gHScale = gMask.r * gMask.b * gEdgeFade;
  float gBend = uv.y * uv.y;
  float gWind = sin(uTime * 1.45 + gWorldXZ.x * 0.16 + gWorldXZ.y * 0.12) * 0.15
              + sin(uTime * 2.8 + gWorldXZ.x * 0.34 - gWorldXZ.y * 0.27) * 0.06;
  float gFlutter = sin(uTime * 5.0 + gBaseXZ.x * 3.7 + gBaseXZ.y * 2.9) * 0.03;
  mvPosition.x += gShift.x + (gWind * 0.88 + gFlutter) * gBend * gHScale;
  mvPosition.z += gShift.y + (gWind * 0.44 - gFlutter * 0.7) * gBend * gHScale;
  if (gHScale < 0.06) {
    mvPosition.y = -2.0;
  } else {
    mvPosition.y *= gHScale * (0.86 + gMask.g * 0.34);
    mvPosition.y += ${GROUND_BASE_Y.toFixed(3)};
  }
  gWorldPosOut = mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`,
    )

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
  vec4 worldPosition = modelMatrix * gWorldPosOut;
#endif
`,
    )

    shader.fragmentShader =
      `
varying float vGrassLush;
varying float vGrassTip;
` + shader.fragmentShader

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
#include <color_fragment>
// Variacion organica sutil entre zonas secas calidas y zonas humedas verdes (fiel al GLB original)
vec3 gWarmTint = vec3(1.10, 1.04, 0.90);
vec3 gLushTint = vec3(0.86, 1.06, 0.84);
diffuseColor.rgb *= mix(gWarmTint, gLushTint, vGrassLush);
diffuseColor.rgb *= mix(0.88, 1.08, vGrassTip);
`,
    )
  }

  return { mat, uniforms }
}

// Extrae y centra una geometria REAL de Terrain_Wildlife_Living.glb en (0, 0, 0) apoyada en y = 0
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
  geo.computeBoundingSphere()
  const mat = Array.isArray(mesh.material) ? mesh.material[0].clone() : mesh.material.clone()
  if (mat instanceof THREE.MeshStandardMaterial) {
    mat.envMapIntensity = 0.45
  }
  return { geo, mat }
}

function createWildflowerHeadGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2
    const petal = new THREE.CircleGeometry(0.11, 5)
    petal.rotateX(-Math.PI / 2)
    petal.translate(Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1)
    parts.push(petal.index ? petal.toNonIndexed() : petal)
  }
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  return merged ?? new THREE.CircleGeometry(0.18, 5)
}

function createSteppingStoneGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.56, 0.64, 0.08, 9)
  geo.computeBoundingSphere()
  return geo
}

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

/* ==================== 2. TERRENO ORGÁNICO 100% AUTÉNTICO EXPANDIDO A 260×220 ==================== */

function OrganicWildlifeWorld({ active, engine }: { active: boolean; engine?: GameEngine }) {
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

  const realAssets = useMemo(() => {
    if (!bundle) return null
    const { gltf, diffuse, normal } = bundle
    const src = gltf.scene

    // 1. Suelo 260x220 con las texturas EXACTAS GroundDetail/GroundNormal (repeat x/3, z/3)
    //    y colores lineales EXACTOS de tools/build-terrain.mjs (sin borde circular)
    const groundGeo = new THREE.PlaneGeometry(GROUND_W, GROUND_D, 72, 60)
    groundGeo.rotateX(-Math.PI / 2)
    groundGeo.translate(0, 0, GROUND_CENTER_Z)

    const pos = groundGeo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const treeSites = getTreeSites().filter((s) => s.y === 0)

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const y = getMeadowHeight(x, z)
      pos.setY(i, y)

      const moisture = fbm2(x * 0.065 + 31, z * 0.065 + 17)
      // Pradera seca calida <-> verde exuberante (valores lineales EXACTOS de build-terrain.mjs)
      let r = lerp(0.52, 0.24, moisture)
      let g = lerp(0.52, 0.46, moisture)
      let b = lerp(0.24, 0.16, moisture)

      // Sombra suave bajo los arboles
      for (let t = 0; t < treeSites.length; t++) {
        const dx = Math.abs(x - treeSites[t].x)
        const dz = Math.abs(z - treeSites[t].z)
        if (dx < 6.5 && dz < 6.5) {
          const d = Math.hypot(dx, dz)
          if (d < 6.5) {
            const shade = (1 - d / 6.5) * 0.28
            r = lerp(r, 0.18, shade)
            g = lerp(g, 0.26, shade)
            b = lerp(b, 0.12, shade)
          }
        }
      }

      // Camino de tierra organico (lineal [0.60, 0.46, 0.31])
      const pw = getPathWeight(x, z)
      if (pw > 0.01) {
        r = lerp(r, 0.60, pw * 0.94)
        g = lerp(g, 0.46, pw * 0.94)
        b = lerp(b, 0.31, pw * 0.94)
      }

      // Orilla arenosa del estanque -> lodo oscuro bajo el agua
      const pd = getPondLocalDist(x, z)
      if (pd < 1.38) {
        const shore = sstep(1.38, 0.95, pd) * 0.8
        r = lerp(r, 0.64, shore)
        g = lerp(g, 0.56, shore)
        b = lerp(b, 0.40, shore)
        const deep = sstep(0.96, 0.68, pd)
        r = lerp(r, 0.36, deep)
        g = lerp(g, 0.34, deep)
        b = lerp(b, 0.24, deep)
      }

      colors[i * 3] = r
      colors[i * 3 + 1] = g
      colors[i * 3 + 2] = b
    }
    groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    groundGeo.computeVertexNormals()
    groundGeo.computeBoundingSphere()

    const dTex = diffuse.clone()
    dTex.colorSpace = THREE.SRGBColorSpace
    dTex.wrapS = THREE.RepeatWrapping
    dTex.wrapT = THREE.RepeatWrapping
    dTex.repeat.set(GROUND_W / 3, GROUND_D / 3)
    dTex.needsUpdate = true

    const nTex = normal.clone()
    nTex.wrapS = THREE.RepeatWrapping
    nTex.wrapT = THREE.RepeatWrapping
    nTex.repeat.set(GROUND_W / 3, GROUND_D / 3)
    nTex.needsUpdate = true

    const groundMat = new THREE.MeshStandardMaterial({
      map: dTex,
      normalMap: nTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.0,
      emissive: 0x101b09,
      emissiveIntensity: 0.24,
      envMapIntensity: 0.38,
    })

    // 2. Mascara mundial + cesped vivo autentico en 3 capas (inner denso + mid + far estatico)
    const maskTex = createGrassMaskTexture()
    const innerGrassGeo = createAuthenticGrassClumpGeometry(101, 16, 1.35, 0.036, 0.062, 0.42, 0.92)
    const midGrassGeo = createAuthenticGrassClumpGeometry(202, 10, 2.75, 0.068, 0.105, 0.44, 0.98)
    const farGrassGeo = createAuthenticGrassClumpGeometry(303, 6, 3.6, 0.105, 0.16, 0.45, 1.02)

    const innerGrass = createLivingGrassMaterial(
      maskTex,
      INNER_GRASS_TILE,
      INNER_GRASS_TILE * 0.31,
      INNER_GRASS_TILE * 0.48,
      'lwbox-living-grass-inner-v1',
    )
    const midGrass = createLivingGrassMaterial(
      maskTex,
      MID_GRASS_TILE,
      MID_GRASS_TILE * 0.33,
      MID_GRASS_TILE * 0.49,
      'lwbox-living-grass-mid-v1',
    )
    const farGrass = createLivingGrassMaterial(
      maskTex,
      0,
      999,
      999,
      'lwbox-living-grass-far-v1',
    )

    // 3. Props REALES extraidos de Terrain_Wildlife_Living.glb
    const shrubA = extractCenteredMesh(src, 'Shrub_0_Foliage', -0.05)
    const shrubB = extractCenteredMesh(src, 'Shrub_1_Foliage', -0.05)
    const shrubC = extractCenteredMesh(src, 'Shrub_2_Foliage', -0.05)
    const shrubD = extractCenteredMesh(src, 'Shrub_3_Foliage', -0.05)
    const rockA = extractCenteredMesh(src, 'Rock_0', -0.08)
    const rockB = extractCenteredMesh(src, 'Rock_1', -0.08)
    const reed = extractCenteredMesh(src, 'ReedCluster_0_Reeds', -0.04)
    const bfLeft = extractCenteredMesh(src, 'Butterfly_0_WingLMesh', 0, true)
    const bfRight = extractCenteredMesh(src, 'Butterfly_0_WingRMesh', 0, true)
    if (bfLeft && bfLeft.mat instanceof THREE.MeshStandardMaterial) {
      bfLeft.mat.color.set('#ffffff')
      bfLeft.mat.vertexColors = false
    }
    if (bfRight && bfRight.mat instanceof THREE.MeshStandardMaterial) {
      bfRight.mat.color.set('#ffffff')
      bfRight.mat.vertexColors = false
    }

    // Estanque autentico (PondWater + Ripples + LilyPads) sin disco circular ni bordes flotando
    const pondGroup = new THREE.Group()
    const pondRipples: { mesh: THREE.Mesh; phase: number; maxScale: number }[] = []
    const pondKeep = ['PondWater', 'Ripple_', 'LilyPads']
    const pondChildren: THREE.Object3D[] = []
    const clonedForPond = src.clone(true)
    clonedForPond.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      if (pondKeep.some((k) => mesh.name === k || mesh.name.startsWith(k))) {
        mesh.updateWorldMatrix(true, false)
        const cm = mesh.clone()
        mesh.matrixWorld.decompose(cm.position, cm.quaternion, cm.scale)
        cm.castShadow = false
        cm.receiveShadow = false
        if (mesh.name.startsWith('Ripple_')) {
          cm.renderOrder = 2
          const rippleMat = Array.isArray(mesh.material) ? mesh.material[0].clone() : mesh.material.clone()
          rippleMat.transparent = true
          rippleMat.depthWrite = false
          cm.material = rippleMat
          pondRipples.push({
            mesh: cm,
            phase: pondRipples.length * 0.21,
            maxScale: 1.55 + (pondRipples.length % 3) * 0.35,
          })
        }
        pondChildren.push(cm)
      }
    })
    for (const c of pondChildren) pondGroup.add(c)

    // Tronco caido + hongos reales emparejados y apoyados exactamente en y = 0.01
    const logGroup = new THREE.Group()
    const logObj = src.getObjectByName('FallenLog') as THREE.Mesh | undefined
    const shroomObj = src.getObjectByName('Mushrooms') as THREE.Mesh | undefined
    if (logObj?.isMesh) {
      const lm = logObj.clone()
      logObj.updateWorldMatrix(true, false)
      logObj.matrixWorld.decompose(lm.position, lm.quaternion, lm.scale)
      lm.position.y -= 0.002
      lm.castShadow = true
      lm.receiveShadow = true
      logGroup.add(lm)
    }
    if (shroomObj?.isMesh) {
      const sm = shroomObj.clone()
      shroomObj.updateWorldMatrix(true, false)
      shroomObj.matrixWorld.decompose(sm.position, sm.quaternion, sm.scale)
      sm.position.y -= 0.002
      sm.castShadow = false
      sm.receiveShadow = true
      logGroup.add(sm)
    }

    // Piedras de sendero planas usando material real de roca del GLB (sin flotar ni enterrarse)
    const stoneGeo = createSteppingStoneGeometry()
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#b8b2a6',
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.35,
    })

    // Flores silvestres delicadas (paleta exacta de build-terrain.mjs)
    const stemGeo = new THREE.CylinderGeometry(0.018, 0.024, 1, 5)
    const stemMat = new THREE.MeshStandardMaterial({ color: '#6e8f4e', roughness: 0.88 })
    const flowerGeo = createWildflowerHeadGeometry()
    const flowerMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.72,
      side: THREE.DoubleSide,
    })

    return {
      groundGeo,
      groundMat,
      maskTex,
      innerGrassGeo,
      midGrassGeo,
      farGrassGeo,
      innerGrass,
      midGrass,
      farGrass,
      shrubA,
      shrubB,
      shrubC,
      shrubD,
      rockA,
      rockB,
      reed,
      bfLeft,
      bfRight,
      pondGroup,
      pondRipples,
      logGroup,
      stoneGeo,
      stoneMat,
      stemGeo,
      stemMat,
      flowerGeo,
      flowerMat,
    }
  }, [bundle])

  // Limpieza strictly ligada al ciclo de vida de realAssets
  useEffect(() => {
    if (!realAssets) return
    return () => {
      realAssets.groundGeo.dispose()
      realAssets.groundMat.map?.dispose()
      realAssets.groundMat.normalMap?.dispose()
      realAssets.groundMat.dispose()
      realAssets.maskTex.dispose()
      realAssets.innerGrassGeo.dispose()
      realAssets.midGrassGeo.dispose()
      realAssets.farGrassGeo.dispose()
      realAssets.innerGrass.mat.dispose()
      realAssets.midGrass.mat.dispose()
      realAssets.farGrass.mat.dispose()
      realAssets.shrubA?.geo.dispose()
      realAssets.shrubA?.mat.dispose()
      realAssets.shrubB?.geo.dispose()
      realAssets.shrubB?.mat.dispose()
      realAssets.shrubC?.geo.dispose()
      realAssets.shrubC?.mat.dispose()
      realAssets.shrubD?.geo.dispose()
      realAssets.shrubD?.mat.dispose()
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
      realAssets.stoneGeo.dispose()
      realAssets.stoneMat.dispose()
      realAssets.stemGeo.dispose()
      realAssets.stemMat.dispose()
      realAssets.flowerGeo.dispose()
      realAssets.flowerMat.dispose()
      for (const rp of realAssets.pondRipples) {
        if (Array.isArray(rp.mesh.material)) {
          for (const m of rp.mesh.material) m.dispose()
        } else {
          rp.mesh.material.dispose()
        }
      }
    }
  }, [realAssets])

  // Distribucion organica uniforme en toda la baseplate 260x220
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

    // Rejillas jittered para los 2 anillos que siguen al jugador (cobertura uniforme sin calvas)
    const innerClumps: { ox: number; oz: number; yaw: number; s: number; sy: number }[] = []
    const iStep = INNER_GRASS_TILE / INNER_GRASS_GRID
    for (let gz = 0; gz < INNER_GRASS_GRID; gz++) {
      for (let gx = 0; gx < INNER_GRASS_GRID; gx++) {
        innerClumps.push({
          ox: -INNER_GRASS_TILE * 0.5 + (gx + 0.12 + r() * 0.76) * iStep,
          oz: -INNER_GRASS_TILE * 0.5 + (gz + 0.12 + r() * 0.76) * iStep,
          yaw: r() * Math.PI * 2,
          s: 0.92 + r() * 0.28,
          sy: 0.85 + r() * 0.36,
        })
      }
    }

    const midClumps: { ox: number; oz: number; yaw: number; s: number; sy: number }[] = []
    const mStep = MID_GRASS_TILE / MID_GRASS_GRID
    for (let gz = 0; gz < MID_GRASS_GRID; gz++) {
      for (let gx = 0; gx < MID_GRASS_GRID; gx++) {
        midClumps.push({
          ox: -MID_GRASS_TILE * 0.5 + (gx + 0.1 + r() * 0.8) * mStep,
          oz: -MID_GRASS_TILE * 0.5 + (gz + 0.1 + r() * 0.8) * mStep,
          yaw: r() * Math.PI * 2,
          s: 0.95 + r() * 0.32,
          sy: 0.88 + r() * 0.34,
        })
      }
    }

    // Manchas estaticas por toda la baseplate 260x220 para riqueza visual en planos lejanos
    const farClumps: { x: number; z: number; yaw: number; s: number; sy: number }[] = []
    for (let i = 0; i < 3200 && farClumps.length < FAR_GRASS_COUNT; i++) {
      const x = -126 + r() * 252
      const z = -40 + r() * 212
      if (isBlocked(x, z, 12)) continue
      if (getPathWeight(x, z) > 0.45) continue
      farClumps.push({
        x,
        z,
        yaw: r() * Math.PI * 2,
        s: 0.95 + r() * 0.45,
        sy: 0.82 + r() * 0.42,
      })
    }

    // 4 variantes REALES de arbustos (Shrub_0..3_Foliage)
    const shrubs: { x: number; z: number; s: number; yaw: number }[][] = [[], [], [], []]
    for (let i = 0; i < 900; i++) {
      const total = shrubs[0].length + shrubs[1].length + shrubs[2].length + shrubs[3].length
      if (total >= REAL_SHRUB_COUNT) break
      const x = -120 + r() * 240
      const z = -38 + r() * 204
      if (isBlocked(x, z, 15)) continue
      if (getPathWeight(x, z) > 0.25) continue
      shrubs[total % 4].push({ x, z, s: 1.05 + r() * 0.82, yaw: r() * Math.PI * 2 })
    }

    // Rocas REALES (Rock_0, Rock_1) por toda la pradera
    const rocksA: { x: number; z: number; sx: number; sy: number; sz: number; yaw: number }[] = []
    const rocksB: { x: number; z: number; sx: number; sy: number; sz: number; yaw: number }[] = []
    for (let i = 0; i < 900 && rocksA.length + rocksB.length < REAL_ROCK_COUNT; i++) {
      const x = -120 + r() * 240
      const z = -38 + r() * 206
      if (isBlocked(x, z, 13.5)) continue
      if (getPathWeight(x, z) > 0.35) continue
      const item = {
        x,
        z,
        sx: 0.85 + r() * 1.15,
        sy: 0.65 + r() * 0.72,
        sz: 0.82 + r() * 0.98,
        yaw: r() * Math.PI * 2,
      }
      if (i % 2 === 0) rocksA.push(item)
      else rocksB.push(item)
    }

    // Piedras planas alineadas a los senderos organicos (apoyadas limpiamente en y = 0.025)
    const stones: { x: number; z: number; sx: number; sz: number; yaw: number }[] = []
    for (const [ax, az, bx, bz] of PATH_SEGS) {
      const len = Math.hypot(bx - ax, bz - az)
      const steps = Math.max(2, Math.floor(len / 5.4))
      for (let i = 1; i < steps; i++) {
        const t = i / steps
        const x = lerp(ax, bx, t) + (r() - 0.5) * 1.25
        const z = lerp(az, bz, t) + (r() - 0.5) * 1.25
        if (Math.abs(x) < 7.5 && z > 3 && z < 17) continue
        if (getPondLocalDist(x, z) < 1.35) continue
        stones.push({
          x,
          z,
          sx: 0.85 + r() * 0.65,
          sz: 0.78 + r() * 0.58,
          yaw: r() * Math.PI * 2,
        })
      }
    }

    // Juncos REALES rodeando la orilla del estanque y zonas humedas
    const reeds: { x: number; z: number; s: number; yaw: number }[] = []
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + r() * 0.22
      const rx = pondX + Math.cos(a) * (4.15 + r() * 1.8)
      const rz = pondZ + Math.sin(a) * (3.55 + r() * 1.6)
      reeds.push({ x: rx, z: rz, s: 1.0 + r() * 0.55, yaw: r() * Math.PI * 2 })
    }
    for (let i = 0; i < 200 && reeds.length < REAL_REED_COUNT; i++) {
      const x = -105 + r() * 210
      const z = -30 + r() * 175
      if (isBlocked(x, z, 15) || getPathWeight(x, z) > 0.2) continue
      reeds.push({ x, z, s: 0.95 + r() * 0.55, yaw: r() * Math.PI * 2 })
    }

    // Flores silvestres delicadas (colores de build-terrain.mjs)
    const flowers: { x: number; z: number; h: number; s: number; yaw: number; color: string }[] = []
    const flowerPalette = ['#f8f3e6', '#facd33', '#9e73e6', '#f799bf', '#fa8c40']
    for (let i = 0; i < 1800 && flowers.length < FLOWER_COUNT; i++) {
      const x = -118 + r() * 236
      const z = -36 + r() * 202
      if (isBlocked(x, z, 13.5)) continue
      if (getPathWeight(x, z) > 0.32) continue
      flowers.push({
        x,
        z,
        h: 0.38 + r() * 0.36,
        s: 0.72 + r() * 0.56,
        yaw: r() * Math.PI * 2,
        color: flowerPalette[Math.floor(r() * flowerPalette.length)],
      })
    }

    // Mariposas REALES multicolores (esquema de build-terrain.mjs)
    const butterflyColors = ['#ff8c26', '#6fa6ff', '#f7f2e0', '#bf8cff', '#ffbf4c', '#fa99bf']
    const butterflies = Array.from({ length: BUTTERFLY_COUNT }, (_, i) => ({
      cx: i < 8 ? pondX + (r() - 0.5) * 18 : -85 + r() * 170,
      cz: i < 8 ? pondZ + (r() - 0.5) * 18 : -25 + r() * 155,
      radius: 4.5 + r() * 11,
      y: 1.5 + r() * 3.2,
      speed: 0.38 + r() * 0.45,
      phase: r() * Math.PI * 2,
      color: butterflyColors[i % butterflyColors.length],
    }))

    return { innerClumps, midClumps, farClumps, shrubs, rocksA, rocksB, stones, reeds, flowers, butterflies }
  }, [])

  const innerGrassRef = useRef<THREE.InstancedMesh>(null)
  const midGrassRef = useRef<THREE.InstancedMesh>(null)
  const farGrassRef = useRef<THREE.InstancedMesh>(null)
  const shrubARef = useRef<THREE.InstancedMesh>(null)
  const shrubBRef = useRef<THREE.InstancedMesh>(null)
  const shrubCRef = useRef<THREE.InstancedMesh>(null)
  const shrubDRef = useRef<THREE.InstancedMesh>(null)
  const rockARef = useRef<THREE.InstancedMesh>(null)
  const rockBRef = useRef<THREE.InstancedMesh>(null)
  const stoneRef = useRef<THREE.InstancedMesh>(null)
  const reedRef = useRef<THREE.InstancedMesh>(null)
  const stemRef = useRef<THREE.InstancedMesh>(null)
  const flowerRef = useRef<THREE.InstancedMesh>(null)
  const bfLeftRef = useRef<THREE.InstancedMesh>(null)
  const bfRightRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  // Poblar las matrices de InstancedMesh (separado del dispose para seguridad en StrictMode)
  useEffect(() => {
    if (!realAssets) return
    const col = new THREE.Color()

    const ig = innerGrassRef.current
    if (ig) {
      scatter.innerClumps.forEach((c, i) => {
        dummy.position.set(c.ox, 0, c.oz)
        dummy.rotation.set(0, c.yaw, 0)
        dummy.scale.set(c.s, c.sy, c.s)
        dummy.updateMatrix()
        ig.setMatrixAt(i, dummy.matrix)
      })
      ig.instanceMatrix.needsUpdate = true
    }

    const mg = midGrassRef.current
    if (mg) {
      scatter.midClumps.forEach((c, i) => {
        dummy.position.set(c.ox, 0, c.oz)
        dummy.rotation.set(0, c.yaw, 0)
        dummy.scale.set(c.s, c.sy, c.s)
        dummy.updateMatrix()
        mg.setMatrixAt(i, dummy.matrix)
      })
      mg.instanceMatrix.needsUpdate = true
    }

    const fg = farGrassRef.current
    if (fg) {
      scatter.farClumps.forEach((c, i) => {
        dummy.position.set(c.x, 0, c.z)
        dummy.rotation.set(0, c.yaw, 0)
        dummy.scale.set(c.s, c.sy, c.s)
        dummy.updateMatrix()
        fg.setMatrixAt(i, dummy.matrix)
      })
      fg.instanceMatrix.needsUpdate = true
    }

    const shrubRefs = [shrubARef.current, shrubBRef.current, shrubCRef.current, shrubDRef.current]
    shrubRefs.forEach((ref, sIdx) => {
      if (!ref) return
      scatter.shrubs[sIdx].forEach((b, i) => {
        dummy.position.set(b.x, getMeadowHeight(b.x, b.z), b.z)
        dummy.rotation.set(0, b.yaw, 0)
        dummy.scale.setScalar(b.s)
        dummy.updateMatrix()
        ref.setMatrixAt(i, dummy.matrix)
      })
      ref.instanceMatrix.needsUpdate = true
    })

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

    const stn = stoneRef.current
    if (stn) {
      scatter.stones.forEach((s, i) => {
        dummy.position.set(s.x, GROUND_BASE_Y + 0.015, s.z)
        dummy.rotation.set(0, s.yaw, 0)
        dummy.scale.set(s.sx, 1, s.sz)
        dummy.updateMatrix()
        stn.setMatrixAt(i, dummy.matrix)
      })
      stn.instanceMatrix.needsUpdate = true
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
  }, [realAssets, scatter, dummy])

  useFrame((state) => {
    if (!active || !realAssets) return
    const t = state.clock.elapsedTime
    const px = engine ? engine.pos.x : 0
    const pz = engine ? engine.pos.z : 10

    realAssets.innerGrass.uniforms.uTime.value = t
    realAssets.innerGrass.uniforms.uPlayerPos.value.set(px, pz)
    realAssets.midGrass.uniforms.uTime.value = t
    realAssets.midGrass.uniforms.uPlayerPos.value.set(px, pz)
    realAssets.farGrass.uniforms.uTime.value = t

    // Ondas suaves en el estanque real
    for (let i = 0; i < realAssets.pondRipples.length; i++) {
      const rp = realAssets.pondRipples[i]
      const cyc = (t * 0.24 + rp.phase) % 1
      rp.mesh.scale.setScalar(0.45 + cyc * rp.maxScale)
      const mat = rp.mesh.material
      if (mat instanceof THREE.Material && 'opacity' in mat) {
        ;(mat as THREE.MeshBasicMaterial).opacity = (1 - cyc) * 0.34
      }
    }

    // Mariposas reales aleteando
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

  const pondGroupY = -0.18 - GLB_POND_WATER_Y * POND_ANCHOR_SCALE

  return (
    <group visible={active}>
      {/* Suelo completo 260x220 con texturas, UV y paleta lineal EXACTA de Terrain_Wildlife_Living.glb */}
      <mesh geometry={realAssets.groundGeo} material={realAssets.groundMat} receiveShadow />

      {/* 3 capas de cesped autentico curvado (inner denso + mid transicion + far estatico) con PBR y viento */}
      <instancedMesh
        ref={innerGrassRef}
        args={[realAssets.innerGrassGeo, realAssets.innerGrass.mat, scatter.innerClumps.length]}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={midGrassRef}
        args={[realAssets.midGrassGeo, realAssets.midGrass.mat, scatter.midClumps.length]}
        receiveShadow
        frustumCulled={false}
      />
      {scatter.farClumps.length > 0 && (
        <instancedMesh
          ref={farGrassRef}
          args={[realAssets.farGrassGeo, realAssets.farGrass.mat, scatter.farClumps.length]}
          receiveShadow
          frustumCulled={false}
        />
      )}

      {/* 4 variantes de arbustos REALES Shrub_0..3_Foliage extraidos del GLB */}
      {realAssets.shrubA && scatter.shrubs[0].length > 0 && (
        <instancedMesh
          ref={shrubARef}
          args={[realAssets.shrubA.geo, realAssets.shrubA.mat, scatter.shrubs[0].length]}
          receiveShadow
          frustumCulled={false}
        />
      )}
      {realAssets.shrubB && scatter.shrubs[1].length > 0 && (
        <instancedMesh
          ref={shrubBRef}
          args={[realAssets.shrubB.geo, realAssets.shrubB.mat, scatter.shrubs[1].length]}
          receiveShadow
          frustumCulled={false}
        />
      )}
      {realAssets.shrubC && scatter.shrubs[2].length > 0 && (
        <instancedMesh
          ref={shrubCRef}
          args={[realAssets.shrubC.geo, realAssets.shrubC.mat, scatter.shrubs[2].length]}
          receiveShadow
          frustumCulled={false}
        />
      )}
      {realAssets.shrubD && scatter.shrubs[3].length > 0 && (
        <instancedMesh
          ref={shrubDRef}
          args={[realAssets.shrubD.geo, realAssets.shrubD.mat, scatter.shrubs[3].length]}
          receiveShadow
          frustumCulled={false}
        />
      )}

      {/* Rocas REALES Rock_0 / Rock_1 extraidas del GLB */}
      {realAssets.rockA && scatter.rocksA.length > 0 && (
        <instancedMesh
          ref={rockARef}
          args={[realAssets.rockA.geo, realAssets.rockA.mat, scatter.rocksA.length]}
          receiveShadow
          frustumCulled={false}
        />
      )}
      {realAssets.rockB && scatter.rocksB.length > 0 && (
        <instancedMesh
          ref={rockBRef}
          args={[realAssets.rockB.geo, realAssets.rockB.mat, scatter.rocksB.length]}
          receiveShadow
          frustumCulled={false}
        />
      )}

      {/* Piedras planas alineadas sobre los senderos de tierra */}
      <instancedMesh
        ref={stoneRef}
        args={[realAssets.stoneGeo, realAssets.stoneMat, scatter.stones.length]}
        receiveShadow
        frustumCulled={false}
      />

      {/* Juncos REALES ReedCluster_0 extraidos del GLB */}
      {realAssets.reed && (
        <instancedMesh
          ref={reedRef}
          args={[realAssets.reed.geo, realAssets.reed.mat, scatter.reeds.length]}
          receiveShadow
          frustumCulled={false}
        />
      )}

      {/* Flores silvestres delicadas */}
      <instancedMesh ref={stemRef} args={[realAssets.stemGeo, realAssets.stemMat, scatter.flowers.length]} frustumCulled={false} />
      <instancedMesh ref={flowerRef} args={[realAssets.flowerGeo, realAssets.flowerMat, scatter.flowers.length]} frustumCulled={false} />

      {/* Estanque vivo real (agua, ondas animadas y nenufares) hundido limpio en la poza */}
      <group
        position={[POND_ANCHOR_X, pondGroupY, POND_ANCHOR_Z]}
        scale={POND_ANCHOR_SCALE}
        rotation={[0, POND_ANCHOR_ROT_Y, 0]}
      >
        <primitive object={realAssets.pondGroup} />
      </group>

      {/* Tronco caido y hongos reales apoyados exactos sobre el cesped junto al estanque */}
      <group
        position={[-18.5, GROUND_BASE_Y, -10.5]}
        scale={1.35}
        rotation={[0, 0.52, 0]}
      >
        <primitive object={realAssets.logGroup} />
      </group>

      {/* Mariposas REALES multicolores volando por todo el mapa */}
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
  engine,
  terrain,
  trees,
}: {
  engine?: GameEngine
  terrain: TerrainTheme
  trees: TreesTheme
}) {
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
      {hasOrganic && <OrganicWildlifeWorld active={terrain === 'organic'} engine={engine} />}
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
