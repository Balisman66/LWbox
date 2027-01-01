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
import { SAKURA_BENCH_CLEAR_R, SAKURA_BENCH_POS, SakuraBench } from './SakuraBench'

const SAKURA_GLB_URL = '/roblox/models/sakura-mistico.glb'
const TERRAIN_GLB_URL = '/roblox/models/terrain-wildlife-living.glb'
const TERRAIN_DIFFUSE_URL = '/roblox/textures/terrain-grounddetail.png'
const TERRAIN_NORMAL_URL = '/roblox/textures/terrain-groundnormal.png'

// Posicion del 1 arbol Sakura autentico despejado de farolas en (-11, 2), (11, 2), (-11, 18), (11, 18)
const HERO_SAKURA_POS: [number, number, number] = [HERO_SAKURA_CLEAR_X, 0.16, HERO_SAKURA_CLEAR_Z]

// Centro mundial EXACTO del estanque vivo (despejado de todos los arboles, incluida la posicion (-36, -6))
// Sin rotacion de grupo para garantizar alineacion matematica perfecta entre poza, orilla, agua, nenufares y peces.
const POND_WORLD_X = -25.5
const POND_WORLD_Z = -14.5
const POND_ANCHOR_SCALE = 1.42
const POND_WATER_Y = -0.11
const POND_BED_Y = -0.78

// Centro y semiejes locales del agua dentro de Terrain_Wildlife_Living.glb
const GLB_POND_LOCAL_X = -4.8
const GLB_POND_LOCAL_Z = 3.6
const GLB_POND_RX = 2.55
const GLB_POND_RZ = 2.02
const GLB_POND_WATER_Y = -0.477

const POND_ANCHOR_X = POND_WORLD_X - GLB_POND_LOCAL_X * POND_ANCHOR_SCALE
const POND_ANCHOR_Z = POND_WORLD_Z - GLB_POND_LOCAL_Z * POND_ANCHOR_SCALE

// Dimensiones exactas de la baseplate 260x220 centrada en (0, 0, 66)
const GROUND_W = 260
const GROUND_D = 220
const GROUND_MIN_X = -130
const GROUND_MIN_Z = -44
const GROUND_CENTER_Z = 66
const GROUND_BASE_Y = 0.01

// Cesped fino autentico de Terrain_Wildlife_Living.glb, 100% ESTATICO por todo el mapa (sin circulo de revelado)
const STATIC_GRASS_CELL = 2.85
const EDGE_GRASS_TARGET = 920

const REAL_SHRUB_COUNT = 78
const REAL_ROCK_COUNT = 92
const REAL_REED_COUNT = 30
const FLOWER_COUNT = 280
const BUTTERFLY_SPECIES_COUNT = 6
const BUTTERFLIES_PER_SPECIES = 9 // 54 mariposas detalladas expandidas por todo el mapa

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

// Rutas organicas originales del terreno autentico (con salida natural hacia el estanque y las casas)
const PATH_SEGS: [number, number, number, number, number][] = [
  [0, 10, 0, -4, 4.2],
  [0, 10, -26, 24, 3.4],
  [0, 10, 27, 10, 3.5],
  [0, 10, -20.5, -7.2, 3.4],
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
  const dx = (wx - POND_WORLD_X) / POND_ANCHOR_SCALE
  const dz = (wz - POND_WORLD_Z) / POND_ANCHOR_SCALE
  return Math.hypot(dx / GLB_POND_RX, dz / GLB_POND_RZ)
}

function getMeadowHeight(wx: number, wz: number): number {
  const pd = getPondLocalDist(wx, wz)
  if (pd >= 1.06) return GROUND_BASE_Y
  if (pd <= 0.80) return POND_BED_Y
  const t = (pd - 0.80) / (1.06 - 0.80)
  const s = t * t * (3 - 2 * t)
  return POND_BED_Y + s * (GROUND_BASE_Y - POND_BED_Y)
}

// Textura fina de alas de mariposa (venacion delicada, borde aterciopelado oscuro y motitas perladas)
function createButterflyWingDetailTexture(): THREE.CanvasTexture {
  const S = 256
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, S, S)

  const innerGlow = ctx.createRadialGradient(30, S * 0.5, 8, 30, S * 0.5, S * 0.85)
  innerGlow.addColorStop(0, 'rgba(255, 248, 228, 1)')
  innerGlow.addColorStop(0.55, 'rgba(255, 255, 255, 1)')
  innerGlow.addColorStop(0.84, 'rgba(218, 208, 200, 1)')
  innerGlow.addColorStop(1, 'rgba(92, 74, 68, 1)')
  ctx.fillStyle = innerGlow
  ctx.fillRect(0, 0, S, S)

  ctx.strokeStyle = 'rgba(46, 34, 30, 0.58)'
  ctx.lineCap = 'round'
  const veins: [number, number, number, number, number, number, number][] = [
    [16, 128, 90, 82, 232, 34, 3.2],
    [16, 128, 108, 96, 244, 78, 2.5],
    [16, 128, 114, 118, 246, 118, 2.2],
    [16, 128, 112, 142, 238, 158, 2.2],
    [16, 128, 96, 168, 224, 196, 2.6],
    [16, 128, 76, 190, 196, 228, 2.2],
  ]
  for (const [x0, y0, cx, cy, x1, y1, lw] of veins) {
    ctx.lineWidth = lw
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.quadraticCurveTo(cx, cy, x1, y1)
    ctx.stroke()
  }

  ctx.lineWidth = 2.0
  ctx.strokeStyle = 'rgba(54, 40, 34, 0.42)'
  ctx.beginPath()
  ctx.ellipse(98, 122, 42, 24, -0.15, 0, Math.PI * 2)
  ctx.stroke()

  ctx.fillStyle = 'rgba(32, 24, 22, 0.62)'
  ctx.fillRect(S - 28, 0, 28, S)
  ctx.fillStyle = 'rgba(255, 250, 238, 0.95)'
  for (let i = 0; i < 8; i++) {
    const py = 18 + i * 31
    ctx.beginPath()
    ctx.arc(S - 13, py, 5.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(S - 25, py + 12, 3.0, 0, Math.PI * 2)
    ctx.fill()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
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

      // Recorte suave identico a build-terrain.mjs para que el cesped borde el sendero de tierra natural
      const pw = getPathWeight(wx, wz)
      let density = 1 - sstep(0.28, 0.72, pw)

      const pd = getPondLocalDist(wx, wz)
      if (pd < 1.18) density *= sstep(0.92, 1.18, pd)

      const sd = Math.max(Math.abs(wx) - 6.2, Math.abs(wz - 10) - 6.2)
      if (sd < 1.8) density *= sstep(0, 1.8, sd)

      for (let h = 0; h < CLASSIC_HOUSES.length; h++) {
        const [hx, , hz] = CLASSIC_HOUSES[h].position
        const hd = Math.max(Math.abs(wx - hx) - 10.6, Math.abs(wz - hz) - 10.6)
        if (hd < 2.2) density *= sstep(0, 2.2, hd)
      }

      const heroD = Math.hypot(wx - HERO_SAKURA_POS[0], wz - HERO_SAKURA_POS[2])
      if (heroD < 2.6) density *= sstep(1.1, 2.6, heroD)

      const benchD = Math.hypot(wx - SAKURA_BENCH_POS[0], wz - SAKURA_BENCH_POS[2])
      if (benchD < 2.9) density *= sstep(1.5, 2.9, benchD)

      let lush = fbm2(wx * 0.065 + 31, wz * 0.065 + 17)
      if (pd < 1.75) lush = Math.max(lush, 0.78)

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

// Geometria EXACTA de briznas finas curvadas de build-terrain.mjs / Terrain_Wildlife_Living.glb (5 verts / 3 tris)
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

    // Colores lineales EXACTOS de Living_Grass en Terrain_Wildlife_Living.glb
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

// Material PBR exacto de Living_Grass (100% ESTATICO mundial, cero circulo de revelado)
function createStaticLivingGrassMaterial(
  maskTex: THREE.DataTexture,
  cacheKey: string,
): { mat: THREE.MeshStandardMaterial; uTime: { value: number } } {
  const uTime = { value: 0 }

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
    shader.uniforms.uTime = uTime
    shader.uniforms.uMaskTex = { value: maskTex }

    shader.vertexShader =
      `
uniform float uTime;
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
  vec2 gWorldXZ = mvPosition.xz;
  vec2 gMaskUv = (gWorldXZ - vec2(${GROUND_MIN_X.toFixed(1)}, ${GROUND_MIN_Z.toFixed(1)})) / vec2(${GROUND_W.toFixed(1)}, ${GROUND_D.toFixed(1)});
  vec4 gMask = texture2D(uMaskTex, clamp(gMaskUv, 0.0, 1.0));
  vGrassLush = gMask.g;
  float gHScale = gMask.r * gMask.b;
  float gBend = uv.y * uv.y;
  float gWind = sin(uTime * 1.45 + gWorldXZ.x * 0.16 + gWorldXZ.y * 0.12) * 0.15
              + sin(uTime * 2.8 + gWorldXZ.x * 0.34 - gWorldXZ.y * 0.27) * 0.06;
  float gFlutter = sin(uTime * 5.0 + instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 2.9) * 0.03;
  mvPosition.x += (gWind * 0.88 + gFlutter) * gBend * gHScale;
  mvPosition.z += (gWind * 0.44 - gFlutter * 0.7) * gBend * gHScale;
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
vec3 gWarmTint = vec3(1.10, 1.04, 0.90);
vec3 gLushTint = vec3(0.86, 1.06, 0.84);
diffuseColor.rgb *= mix(gWarmTint, gLushTint, vGrassLush);
diffuseColor.rgb *= mix(0.88, 1.08, vGrassTip);
`,
    )
  }

  return { mat, uTime }
}

function extractCenteredMesh(
  root: THREE.Object3D,
  name: string,
  groundOffset = 0,
  preserveX = false,
  centerY = false,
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
    const cy = centerY ? (box.min.y + box.max.y) * 0.5 : box.min.y - groundOffset
    const cz = (box.min.z + box.max.z) * 0.5
    geo.translate(-cx, -cy, -cz)
  }
  geo.computeBoundingSphere()
  const mat = Array.isArray(mesh.material) ? mesh.material[0].clone() : mesh.material.clone()
  if (mat instanceof THREE.MeshStandardMaterial) {
    mat.envMapIntensity = 0.45
  }
  return { geo, mat }
}

function applyButterflyWingUVs(geo: THREE.BufferGeometry, sideSign: 1 | -1) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const uvs = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * sideSign
    const z = pos.getZ(i)
    const u = clamp01(x / 0.17)
    const v = clamp01((z + 0.105) / 0.21)
    uvs[i * 2] = u
    uvs[i * 2 + 1] = v
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
}

function createButterflyBodyWithAntennae(baseBodyGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const body = baseBodyGeo.index ? baseBodyGeo.toNonIndexed() : baseBodyGeo.clone()
  if (!body.attributes.normal) body.computeVertexNormals()
  if (!body.attributes.color) {
    const cols = new Float32Array(body.attributes.position.count * 3).fill(0.14)
    body.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  }
  parts.push(body)

  for (const side of [-1, 1]) {
    const ant = new THREE.CylinderGeometry(0.0022, 0.0038, 0.072, 5)
    ant.rotateX(Math.PI * 0.32)
    ant.rotateZ(side * -0.42)
    ant.translate(side * 0.018, 0.022, 0.095)
    const antNonIdx = ant.toNonIndexed()
    ant.dispose()
    const cols = new Float32Array(antNonIdx.attributes.position.count * 3).fill(0.08)
    antNonIdx.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    parts.push(antNonIdx)
  }

  const normalized = parts.map((g) => {
    const clean = new THREE.BufferGeometry()
    clean.setAttribute('position', g.attributes.position)
    clean.setAttribute('normal', g.attributes.normal)
    clean.setAttribute('color', g.attributes.color)
    return clean
  })
  const merged = mergeGeometries(normalized, false)
  for (const p of parts) p.dispose()
  for (const n of normalized) n.dispose()
  if (merged) {
    merged.computeBoundingSphere()
    return merged
  }
  return baseBodyGeo.clone()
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

/* ==================== PECES KOI SALTANDO EN EL ESTANQUE ==================== */

interface JumpingFishSeed {
  startX: number
  startZ: number
  endX: number
  endZ: number
  peakH: number
  jumpDur: number
  cycleDur: number
  phase: number
  scale: number
  bodyColor: string
  finColor: string
}

const POND_FISH_SEEDS: JumpingFishSeed[] = [
  { startX: -1.1, startZ: -0.5, endX: 0.9, endZ: 0.6, peakH: 1.45, jumpDur: 0.95, cycleDur: 4.8, phase: 0.3, scale: 1.0, bodyColor: '#ff6b2b', finColor: '#ffd9b0' },
  { startX: 1.2, startZ: -0.7, endX: -0.7, endZ: 0.8, peakH: 1.72, jumpDur: 1.02, cycleDur: 5.9, phase: 2.1, scale: 1.12, bodyColor: '#fff5e6', finColor: '#ff5226' },
  { startX: -0.3, startZ: 1.0, endX: 1.1, endZ: -0.4, peakH: 1.28, jumpDur: 0.88, cycleDur: 4.3, phase: 3.4, scale: 0.88, bodyColor: '#ffb72e', finColor: '#fff0bf' },
  { startX: 0.4, startZ: -1.1, endX: -1.2, endZ: 0.2, peakH: 1.56, jumpDur: 0.98, cycleDur: 6.4, phase: 4.9, scale: 0.95, bodyColor: '#ff4838', finColor: '#ffc6b8' },
  { startX: -1.4, startZ: 0.4, endX: 0.2, endZ: -0.8, peakH: 1.35, jumpDur: 0.9, cycleDur: 5.3, phase: 1.2, scale: 0.84, bodyColor: '#ffd25a', finColor: '#ff9436' },
]

function PondJumpingFish({ active }: { active: boolean }) {
  const fishRefs = useRef<(THREE.Group | null)[]>([])
  const tailRefs = useRef<(THREE.Mesh | null)[]>([])
  const ringRefs = useRef<(THREE.Mesh | null)[]>([])
  const dropRefs = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const assets = useMemo(() => {
    const bodyGeo = new THREE.SphereGeometry(0.18, 12, 8)
    bodyGeo.scale(0.62, 0.78, 2.05)

    const dorsalGeo = new THREE.ConeGeometry(0.08, 0.22, 4)
    dorsalGeo.rotateX(-0.42)

    const tailGeo = new THREE.ConeGeometry(0.16, 0.34, 4)
    tailGeo.scale(0.16, 1.0, 1.0)
    tailGeo.rotateX(-Math.PI / 2)
    tailGeo.translate(0, 0, -0.17)

    const pecGeo = new THREE.ConeGeometry(0.07, 0.2, 4)
    pecGeo.scale(0.18, 1.0, 0.9)

    const ringGeo = new THREE.RingGeometry(0.18, 0.28, 20)
    ringGeo.rotateX(-Math.PI / 2)

    const dropGeo = new THREE.SphereGeometry(0.055, 6, 5)
    const dropMat = new THREE.MeshBasicMaterial({
      color: '#e6f7ff',
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    })

    const fishMats = POND_FISH_SEEDS.map((s) => ({
      body: new THREE.MeshStandardMaterial({
        color: s.bodyColor,
        roughness: 0.24,
        metalness: 0.14,
        emissive: s.bodyColor,
        emissiveIntensity: 0.14,
      }),
      fin: new THREE.MeshStandardMaterial({
        color: s.finColor,
        roughness: 0.35,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      }),
    }))

    const ringMats = POND_FISH_SEEDS.map(
      () =>
        new THREE.MeshBasicMaterial({
          color: '#e4f8ff',
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
    )

    const dropSeeds = Array.from({ length: POND_FISH_SEEDS.length * 10 }, (_, idx) => {
      const a = (idx % 10) * ((Math.PI * 2) / 10) + ((idx * 17) % 7) * 0.08
      return {
        fishIdx: Math.floor(idx / 10),
        vx: Math.cos(a) * (0.65 + (idx % 3) * 0.28),
        vz: Math.sin(a) * (0.65 + (idx % 3) * 0.28),
        vy: 1.45 + (idx % 4) * 0.36,
      }
    })

    return { bodyGeo, dorsalGeo, tailGeo, pecGeo, ringGeo, dropGeo, dropMat, fishMats, ringMats, dropSeeds }
  }, [])

  useEffect(() => {
    return () => {
      assets.bodyGeo.dispose()
      assets.dorsalGeo.dispose()
      assets.tailGeo.dispose()
      assets.pecGeo.dispose()
      assets.ringGeo.dispose()
      assets.dropGeo.dispose()
      assets.dropMat.dispose()
      for (const fm of assets.fishMats) {
        fm.body.dispose()
        fm.fin.dispose()
      }
      for (const rm of assets.ringMats) rm.dispose()
    }
  }, [assets])

  useFrame((state) => {
    if (!active) return
    const t = state.clock.elapsedTime
    const drops = dropRefs.current

    for (let i = 0; i < POND_FISH_SEEDS.length; i++) {
      const s = POND_FISH_SEEDS[i]
      const fObj = fishRefs.current[i]
      const tObj = tailRefs.current[i]
      const rObj = ringRefs.current[i]
      const rm = assets.ringMats[i]
      const cyc = (t + s.phase) % s.cycleDur

      if (fObj) {
        if (cyc < s.jumpDur) {
          const u = cyc / s.jumpDur
          const x = POND_WORLD_X + lerp(s.startX, s.endX, u)
          const z = POND_WORLD_Z + lerp(s.startZ, s.endZ, u)
          const y = POND_WATER_Y - 0.38 + s.peakH * 4 * u * (1 - u)
          const dyDu = s.peakH * 4 * (1 - 2 * u)
          const dx = s.endX - s.startX
          const dz = s.endZ - s.startZ
          const horiz = Math.hypot(dx, dz) || 1
          const yaw = Math.atan2(dx, dz)
          const pitch = -Math.atan2(dyDu, horiz * 1.15)
          fObj.visible = y > POND_WATER_Y - 0.42
          fObj.position.set(x, y, z)
          fObj.rotation.order = 'YXZ'
          fObj.rotation.set(pitch, yaw, Math.sin(u * Math.PI * 6) * 0.08)
          if (tObj) tObj.rotation.y = Math.sin(t * 24 + s.phase) * 0.42
        } else {
          fObj.visible = false
        }
      }

      // Onda de salpicadura al salir (u ≈ 0.08) y al volver a entrar (u ≈ 0.92)
      const sinceExit = cyc - s.jumpDur * 0.08
      const sinceEnter = cyc - s.jumpDur * 0.92
      let splashT = -1
      let splashX = POND_WORLD_X + s.startX
      let splashZ = POND_WORLD_Z + s.startZ
      if (sinceEnter >= 0 && sinceEnter < 1.05) {
        splashT = sinceEnter
        splashX = POND_WORLD_X + s.endX
        splashZ = POND_WORLD_Z + s.endZ
      } else if (sinceExit >= 0 && sinceExit < 0.95) {
        splashT = sinceExit
      }

      if (rObj) {
        if (splashT >= 0) {
          const k = splashT / 1.0
          rObj.visible = true
          rObj.position.set(splashX, POND_WATER_Y + 0.028, splashZ)
          rObj.scale.setScalar(0.55 + k * 2.8)
          rm.opacity = (1 - k) * 0.65
        } else {
          rObj.visible = false
          rm.opacity = 0
        }
      }

      if (drops) {
        for (let d = 0; d < 10; d++) {
          const di = i * 10 + d
          const ds = assets.dropSeeds[di]
          if (splashT >= 0 && splashT < 0.56) {
            const u = splashT
            dummy.position.set(
              splashX + ds.vx * u,
              POND_WATER_Y + 0.04 + ds.vy * u - 3.6 * u * u,
              splashZ + ds.vz * u,
            )
            const sc = Math.max(0.01, (1 - u / 0.56) * 1.15)
            dummy.scale.setScalar(sc)
          } else {
            dummy.position.set(0, -10, 0)
            dummy.scale.setScalar(0.001)
          }
          dummy.updateMatrix()
          drops.setMatrixAt(di, dummy.matrix)
        }
      }
    }
    if (drops) drops.instanceMatrix.needsUpdate = true
  })

  return (
    <group visible={active}>
      {POND_FISH_SEEDS.map((s, i) => (
        <group key={`fish-${i}`}>
          <group
            ref={(el) => {
              fishRefs.current[i] = el
            }}
            scale={s.scale}
            visible={false}
          >
            <mesh geometry={assets.bodyGeo} material={assets.fishMats[i].body} />
            <mesh geometry={assets.dorsalGeo} material={assets.fishMats[i].fin} position={[0, 0.16, -0.02]} />
            <mesh
              ref={(el) => {
                tailRefs.current[i] = el
              }}
              geometry={assets.tailGeo}
              material={assets.fishMats[i].fin}
              position={[0, 0, -0.32]}
            />
            <mesh
              geometry={assets.pecGeo}
              material={assets.fishMats[i].fin}
              position={[0.11, -0.04, 0.1]}
              rotation={[0.3, 0.5, -1.1]}
            />
            <mesh
              geometry={assets.pecGeo}
              material={assets.fishMats[i].fin}
              position={[-0.11, -0.04, 0.1]}
              rotation={[0.3, -0.5, 1.1]}
            />
          </group>
          <mesh
            ref={(el) => {
              ringRefs.current[i] = el
            }}
            geometry={assets.ringGeo}
            material={assets.ringMats[i]}
            renderOrder={4}
            visible={false}
          />
        </group>
      ))}
      <instancedMesh
        ref={dropRefs}
        args={[assets.dropGeo, assets.dropMat, POND_FISH_SEEDS.length * 10]}
        frustumCulled={false}
      />
    </group>
  )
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

interface ButterflySpeciesAsset {
  wingLGeo: THREE.BufferGeometry
  wingRGeo: THREE.BufferGeometry
  wingMat: THREE.MeshStandardMaterial
  bodyGeo: THREE.BufferGeometry
  bodyMat: THREE.MeshStandardMaterial
}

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

  const realAssets = useMemo(() => {
    if (!bundle) return null
    const { gltf, diffuse, normal } = bundle
    const src = gltf.scene

    // 1. Suelo 260x220 con texturas EXACTAS GroundDetail / GroundNormal y paleta lineal ORIGINAL de build-terrain.mjs
    const groundGeo = new THREE.PlaneGeometry(GROUND_W, GROUND_D, 160, 136)
    groundGeo.rotateX(-Math.PI / 2)
    groundGeo.translate(0, 0, GROUND_CENTER_Z)

    const pos = groundGeo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const treeSites = getTreeSites().filter((s) => s.y === 0)

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      pos.setY(i, getMeadowHeight(x, z))

      const moisture = fbm2(x * 0.065 + 31, z * 0.065 + 17)
      // Pradera seca calida <-> verde exuberante (EXACTO de Terrain_Wildlife_Living.glb / IMG_9529)
      let r = lerp(0.52, 0.24, moisture)
      let g = lerp(0.52, 0.46, moisture)
      let b = lerp(0.24, 0.16, moisture)

      // Sombra suave bajo arboles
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

      // Camino de tierra organico ORIGINAL (lineal [0.60, 0.46, 0.31])
      const pw = getPathWeight(x, z)
      if (pw > 0.01) {
        r = lerp(r, 0.60, pw * 0.94)
        g = lerp(g, 0.46, pw * 0.94)
        b = lerp(b, 0.31, pw * 0.94)
      }

      // Orilla arenosa del estanque -> lodo oscuro bajo el agua
      const pd = getPondLocalDist(x, z)
      if (pd < 1.24) {
        const shore = sstep(1.24, 0.98, pd) * 0.8
        r = lerp(r, 0.64, shore)
        g = lerp(g, 0.56, shore)
        b = lerp(b, 0.40, shore)
        const deep = sstep(0.95, 0.72, pd)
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
    nTex.colorSpace = THREE.NoColorSpace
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

    // 2. Cesped fino sedoso autentico (5 verts / 3 tris) 100% ESTATICO mundial en toda la baseplate
    const maskTex = createGrassMaskTexture()
    const meadowGrassGeo = createAuthenticGrassClumpGeometry(101, 18, 3.15, 0.036, 0.062, 0.42, 0.92)
    const edgeGrassGeo = createAuthenticGrassClumpGeometry(202, 16, 1.55, 0.034, 0.058, 0.40, 0.88)
    const meadowGrass = createStaticLivingGrassMaterial(maskTex, 'lwbox-authentic-meadow-grass-v3')
    const edgeGrass = createStaticLivingGrassMaterial(maskTex, 'lwbox-authentic-edge-grass-v3')

    // 3. Props REALES extraidos de Terrain_Wildlife_Living.glb
    const shrubA = extractCenteredMesh(src, 'Shrub_0_Foliage', -0.05)
    const shrubB = extractCenteredMesh(src, 'Shrub_1_Foliage', -0.05)
    const shrubC = extractCenteredMesh(src, 'Shrub_2_Foliage', -0.05)
    const shrubD = extractCenteredMesh(src, 'Shrub_3_Foliage', -0.05)
    const rockA = extractCenteredMesh(src, 'Rock_0', -0.08)
    const rockB = extractCenteredMesh(src, 'Rock_1', -0.08)
    const reed = extractCenteredMesh(src, 'ReedCluster_0_Reeds', -0.04)

    // 4. Todas las 6 especies REALES de mariposas del GLB (gradientes + venas + lunares + cuerpo + antenas)
    const wingDetailTex = createButterflyWingDetailTexture()
    const butterflySpecies: ButterflySpeciesAsset[] = []
    for (let s = 0; s < BUTTERFLY_SPECIES_COUNT; s++) {
      const wl = extractCenteredMesh(src, `Butterfly_${s}_WingLMesh`, 0, true, true)
      const wr = extractCenteredMesh(src, `Butterfly_${s}_WingRMesh`, 0, true, true)
      const bd = extractCenteredMesh(src, `Butterfly_${s}_Body`, 0, false, true)
      if (!wl || !wr || !bd) continue

      applyButterflyWingUVs(wl.geo, -1)
      applyButterflyWingUVs(wr.geo, 1)

      const wingMat = new THREE.MeshStandardMaterial({
        map: wingDetailTex,
        vertexColors: true,
        side: THREE.DoubleSide,
        roughness: 0.44,
        metalness: 0.05,
        emissive: 0x2a1b10,
        emissiveIntensity: 0.34,
        envMapIntensity: 0.6,
      })
      const bodyGeo = createButterflyBodyWithAntennae(bd.geo)
      bd.geo.dispose()
      bd.mat.dispose()
      const bodyMat = new THREE.MeshStandardMaterial({
        color: '#221a16',
        vertexColors: true,
        roughness: 0.65,
        metalness: 0.05,
      })
      butterflySpecies.push({ wingLGeo: wl.geo, wingRGeo: wr.geo, wingMat, bodyGeo, bodyMat })
    }

    // 5. Estanque vivo alineado sin rotacion en (-25.5, -14.5)
    const pondGroup = new THREE.Group()
    const pondRipples: { mesh: THREE.Mesh; phase: number; maxScale: number }[] = []
    const pondKeep = ['PondWater', 'Ripple_', 'LilyPads']
    const ownedPondMats: THREE.Material[] = []
    const clonedForPond = src.clone(true)
    const pondChildren: THREE.Object3D[] = []

    clonedForPond.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      if (pondKeep.some((k) => mesh.name === k || mesh.name.startsWith(k))) {
        mesh.updateWorldMatrix(true, false)
        const cm = mesh.clone()
        mesh.matrixWorld.decompose(cm.position, cm.quaternion, cm.scale)
        cm.castShadow = false
        cm.receiveShadow = mesh.name === 'PondWater' || mesh.name === 'LilyPads'

        if (mesh.name === 'PondWater') {
          const waterMat = new THREE.MeshStandardMaterial({
            color: '#2c84a3',
            vertexColors: true,
            transparent: true,
            opacity: 0.86,
            roughness: 0.14,
            metalness: 0.12,
            emissive: '#0c2e3d',
            emissiveIntensity: 0.24,
            envMapIntensity: 0.95,
          })
          cm.material = waterMat
          cm.renderOrder = 1
          ownedPondMats.push(waterMat)
        } else if (mesh.name.startsWith('Ripple_')) {
          cm.renderOrder = 2
          cm.position.y = GLB_POND_WATER_Y + 0.018
          const rippleMat = new THREE.MeshBasicMaterial({
            color: '#d8f4ff',
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
          })
          cm.material = rippleMat
          ownedPondMats.push(rippleMat)
          pondRipples.push({
            mesh: cm,
            phase: pondRipples.length * 0.21,
            maxScale: 1.5 + (pondRipples.length % 3) * 0.32,
          })
        } else if (mesh.name === 'LilyPads') {
          cm.renderOrder = 3
          cm.position.y += 0.025
        }
        pondChildren.push(cm)
      }
    })
    for (const c of pondChildren) pondGroup.add(c)

    // Tronco caido + hongos reales emparejados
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

    // Piedras de sendero planas fieles al estilo original (IMG_9529)
    const stoneGeo = createSteppingStoneGeometry()
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#b8b2a6',
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.35,
    })

    // Flores silvestres delicadas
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
      detailTex: dTex,
      normalTex: nTex,
      maskTex,
      wingDetailTex,
      meadowGrassGeo,
      edgeGrassGeo,
      meadowGrass,
      edgeGrass,
      shrubA,
      shrubB,
      shrubC,
      shrubD,
      rockA,
      rockB,
      reed,
      butterflySpecies,
      pondGroup,
      pondRipples,
      ownedPondMats,
      logGroup,
      stoneGeo,
      stoneMat,
      stemGeo,
      stemMat,
      flowerGeo,
      flowerMat,
    }
  }, [bundle])

  useEffect(() => {
    if (!realAssets) return
    return () => {
      realAssets.groundGeo.dispose()
      realAssets.detailTex.dispose()
      realAssets.normalTex.dispose()
      realAssets.groundMat.dispose()
      realAssets.maskTex.dispose()
      realAssets.wingDetailTex.dispose()
      realAssets.meadowGrassGeo.dispose()
      realAssets.edgeGrassGeo.dispose()
      realAssets.meadowGrass.mat.dispose()
      realAssets.edgeGrass.mat.dispose()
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
      for (const sp of realAssets.butterflySpecies) {
        sp.wingLGeo.dispose()
        sp.wingRGeo.dispose()
        sp.wingMat.dispose()
        sp.bodyGeo.dispose()
        sp.bodyMat.dispose()
      }
      for (const m of realAssets.ownedPondMats) m.dispose()
      realAssets.stoneGeo.dispose()
      realAssets.stoneMat.dispose()
      realAssets.stemGeo.dispose()
      realAssets.stemMat.dispose()
      realAssets.flowerGeo.dispose()
      realAssets.flowerMat.dispose()
    }
  }, [realAssets])

  // Distribucion organica 100% ESTATICA en toda la baseplate 260x220
  const scatter = useMemo(() => {
    const r = rng(339201)
    const isBlocked = (x: number, z: number, padHouse = 14) => {
      if (Math.abs(x) < 8.2 && z > 2 && z < 18) return true
      if (Math.abs(x) < 5.8 && z < 2) return true
      if (getPondLocalDist(x, z) < 1.24) return true
      if (Math.hypot(x - HERO_SAKURA_POS[0], z - HERO_SAKURA_POS[2]) < 7.8) return true
      if (Math.hypot(x - SAKURA_BENCH_POS[0], z - SAKURA_BENCH_POS[2]) < SAKURA_BENCH_CLEAR_R) return true
      if (CLASSIC_HOUSES.some(({ position: [hx, , hz] }) => Math.abs(x - hx) < padHouse && Math.abs(z - hz) < padHouse)) {
        return true
      }
      return false
    }

    // Rejilla estatica fina cubriendo TODA la baseplate 260x220 (fiel a IMG_9529, cero circulo)
    const meadowClumps: { x: number; z: number; yaw: number; s: number; sy: number }[] = []
    const cols = Math.floor((GROUND_W - 4) / STATIC_GRASS_CELL)
    const rows = Math.floor((GROUND_D - 4) / STATIC_GRASS_CELL)
    for (let gz = 0; gz < rows; gz++) {
      for (let gx = 0; gx < cols; gx++) {
        const x = GROUND_MIN_X + 2 + (gx + 0.14 + r() * 0.72) * STATIC_GRASS_CELL
        const z = GROUND_MIN_Z + 2 + (gz + 0.14 + r() * 0.72) * STATIC_GRASS_CELL
        if (getPondLocalDist(x, z) < 1.15) continue
        if (getPathWeight(x, z) > 0.68) continue
        if (Math.abs(x) < 6.6 && z > 3.2 && z < 16.8) continue
        if (CLASSIC_HOUSES.some(({ position: [hx, , hz] }) => Math.abs(x - hx) < 10.6 && Math.abs(z - hz) < 10.6)) continue
        if (Math.hypot(x - SAKURA_BENCH_POS[0], z - SAKURA_BENCH_POS[2]) < 2.2) continue
        meadowClumps.push({
          x,
          z,
          yaw: r() * Math.PI * 2,
          s: 0.96 + r() * 0.30,
          sy: 0.86 + r() * 0.36,
        })
      }
    }

    // Refuerzo tupido estatico bordeando los caminos de tierra y la orilla del estanque
    const edgeClumps: { x: number; z: number; yaw: number; s: number; sy: number }[] = []
    for (let i = 0; i < 860 && edgeClumps.length < EDGE_GRASS_TARGET; i++) {
      const seg = PATH_SEGS[i % PATH_SEGS.length]
      const t = r()
      const side = r() < 0.5 ? -1 : 1
      const dx = seg[2] - seg[0]
      const dz = seg[3] - seg[1]
      const len = Math.hypot(dx, dz) || 1
      const nx = -dz / len
      const nz = dx / len
      const dist = seg[4] * (0.72 + r() * 0.58)
      const x = lerp(seg[0], seg[2], t) + nx * side * dist
      const z = lerp(seg[1], seg[3], t) + nz * side * dist
      if (getPondLocalDist(x, z) < 1.16) continue
      if (getPathWeight(x, z) > 0.56) continue
      if (Math.abs(x) < 7.2 && z > 3 && z < 17) continue
      if (Math.hypot(x - SAKURA_BENCH_POS[0], z - SAKURA_BENCH_POS[2]) < 2.8) continue
      edgeClumps.push({
        x,
        z,
        yaw: r() * Math.PI * 2,
        s: 0.9 + r() * 0.32,
        sy: 0.84 + r() * 0.36,
      })
    }
    for (let i = 0; i < 56; i++) {
      const a = (i / 56) * Math.PI * 2 + (r() - 0.5) * 0.14
      const rad = 1.24 + r() * 0.24
      const x = POND_WORLD_X + Math.cos(a) * GLB_POND_RX * POND_ANCHOR_SCALE * rad
      const z = POND_WORLD_Z + Math.sin(a) * GLB_POND_RZ * POND_ANCHOR_SCALE * rad
      edgeClumps.push({ x, z, yaw: r() * Math.PI * 2, s: 0.92 + r() * 0.32, sy: 0.9 + r() * 0.38 })
    }

    // 4 variantes REALES de arbustos
    const shrubs: { x: number; z: number; s: number; yaw: number }[][] = [[], [], [], []]
    for (let i = 0; i < 1000; i++) {
      const total = shrubs[0].length + shrubs[1].length + shrubs[2].length + shrubs[3].length
      if (total >= REAL_SHRUB_COUNT) break
      const x = -120 + r() * 240
      const z = -38 + r() * 204
      if (isBlocked(x, z, 15)) continue
      if (getPathWeight(x, z) > 0.25) continue
      shrubs[total % 4].push({ x, z, s: 1.05 + r() * 0.82, yaw: r() * Math.PI * 2 })
    }

    // Rocas REALES (incluyendo piedras decorativas alrededor del estanque)
    const rocksA: { x: number; z: number; sx: number; sy: number; sz: number; yaw: number }[] = []
    const rocksB: { x: number; z: number; sx: number; sy: number; sz: number; yaw: number }[] = []
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + r() * 0.35
      const x = POND_WORLD_X + Math.cos(a) * GLB_POND_RX * POND_ANCHOR_SCALE * (1.06 + r() * 0.20)
      const z = POND_WORLD_Z + Math.sin(a) * GLB_POND_RZ * POND_ANCHOR_SCALE * (1.06 + r() * 0.20)
      const item = {
        x,
        z,
        sx: 0.65 + r() * 0.72,
        sy: 0.48 + r() * 0.45,
        sz: 0.65 + r() * 0.65,
        yaw: r() * Math.PI * 2,
      }
      if (i % 2 === 0) rocksA.push(item)
      else rocksB.push(item)
    }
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

    // Piedras planas alineadas sobre los senderos originales
    const stones: { x: number; z: number; sx: number; sz: number; yaw: number }[] = []
    for (const [ax, az, bx, bz] of PATH_SEGS) {
      const len = Math.hypot(bx - ax, bz - az)
      const steps = Math.max(2, Math.floor(len / 5.2))
      for (let i = 1; i < steps; i++) {
        const t = i / steps
        const x = lerp(ax, bx, t) + (r() - 0.5) * 1.25
        const z = lerp(az, bz, t) + (r() - 0.5) * 1.25
        if (Math.abs(x) < 7.5 && z > 3 && z < 17) continue
        if (getPondLocalDist(x, z) < 1.12) continue
        stones.push({
          x,
          z,
          sx: 0.85 + r() * 0.65,
          sz: 0.78 + r() * 0.58,
          yaw: r() * Math.PI * 2,
        })
      }
    }

    // Juncos REALES rodeando la orilla del estanque
    const reeds: { x: number; z: number; s: number; yaw: number }[] = []
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + r() * 0.24
      const rx = POND_WORLD_X + Math.cos(a) * GLB_POND_RX * POND_ANCHOR_SCALE * (1.06 + r() * 0.26)
      const rz = POND_WORLD_Z + Math.sin(a) * GLB_POND_RZ * POND_ANCHOR_SCALE * (1.06 + r() * 0.26)
      reeds.push({ x: rx, z: rz, s: 0.95 + r() * 0.58, yaw: r() * Math.PI * 2 })
    }
    for (let i = 0; i < 200 && reeds.length < REAL_REED_COUNT; i++) {
      const x = -105 + r() * 210
      const z = -30 + r() * 175
      if (isBlocked(x, z, 15) || getPathWeight(x, z) > 0.2) continue
      reeds.push({ x, z, s: 0.95 + r() * 0.52, yaw: r() * Math.PI * 2 })
    }

    // Flores silvestres delicadas
    const flowers: { x: number; z: number; h: number; s: number; yaw: number; color: string }[] = []
    const flowerPalette = ['#f8f3e6', '#facd33', '#9e73e6', '#f799bf', '#fa8c40']
    for (let i = 0; i < 2000 && flowers.length < FLOWER_COUNT; i++) {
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

    // 54 mariposas detalladas expandidas por todo el mapa (estanque, Sakura, spawn, jardines de casas y praderas)
    const anchors: [number, number][] = [
      [POND_WORLD_X, POND_WORLD_Z],
      [SAKURA_BENCH_POS[0], SAKURA_BENCH_POS[2]],
      [0, 10],
      [-26, 24],
      [84, 32],
      [-92, 72],
      [-66, 140],
      [18, 146],
      [92, 120],
    ]
    const butterflies = Array.from({ length: BUTTERFLY_SPECIES_COUNT }, (_, sp) =>
      Array.from({ length: BUTTERFLIES_PER_SPECIES }, (__, k) => {
        const [ax, az] = anchors[(k + sp) % anchors.length]
        const wide = k >= 6
        return {
          cx: wide ? -105 + r() * 210 : ax + (r() - 0.5) * 20,
          cz: wide ? -30 + r() * 180 : az + (r() - 0.5) * 20,
          radius: wide ? 10 + r() * 14 : 4.2 + r() * 8.5,
          y: 1.45 + r() * 2.8,
          speed: 0.34 + r() * 0.42,
          phase: r() * Math.PI * 2 + sp * 1.1,
          flapRate: 11.5 + r() * 4.5,
          gateRate: 0.85 + r() * 0.55,
          scale: 1.32 + r() * 0.38,
        }
      }),
    )

    return { meadowClumps, edgeClumps, shrubs, rocksA, rocksB, stones, reeds, flowers, butterflies }
  }, [])

  const meadowGrassRef = useRef<THREE.InstancedMesh>(null)
  const edgeGrassRef = useRef<THREE.InstancedMesh>(null)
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
  const bfLeftRefs = useRef<(THREE.InstancedMesh | null)[]>([])
  const bfRightRefs = useRef<(THREE.InstancedMesh | null)[]>([])
  const bfBodyRefs = useRef<(THREE.InstancedMesh | null)[]>([])
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useEffect(() => {
    if (!realAssets) return
    const col = new THREE.Color()

    const mg = meadowGrassRef.current
    if (mg) {
      scatter.meadowClumps.forEach((c, i) => {
        dummy.position.set(c.x, 0, c.z)
        dummy.rotation.set(0, c.yaw, 0)
        dummy.scale.set(c.s, c.sy, c.s)
        dummy.updateMatrix()
        mg.setMatrixAt(i, dummy.matrix)
      })
      mg.instanceMatrix.needsUpdate = true
      mg.computeBoundingSphere()
    }

    const eg = edgeGrassRef.current
    if (eg) {
      scatter.edgeClumps.forEach((c, i) => {
        dummy.position.set(c.x, 0, c.z)
        dummy.rotation.set(0, c.yaw, 0)
        dummy.scale.set(c.s, c.sy, c.s)
        dummy.updateMatrix()
        eg.setMatrixAt(i, dummy.matrix)
      })
      eg.instanceMatrix.needsUpdate = true
      eg.computeBoundingSphere()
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
      ref.computeBoundingSphere()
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
      ra.computeBoundingSphere()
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
      rb.computeBoundingSphere()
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
      stn.computeBoundingSphere()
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
      rd.computeBoundingSphere()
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
  }, [realAssets, scatter, dummy])

  useFrame((state) => {
    if (!active || !realAssets) return
    const t = state.clock.elapsedTime

    realAssets.meadowGrass.uTime.value = t
    realAssets.edgeGrass.uTime.value = t

    for (let i = 0; i < realAssets.pondRipples.length; i++) {
      const rp = realAssets.pondRipples[i]
      const cyc = (t * 0.24 + rp.phase) % 1
      rp.mesh.scale.setScalar(0.45 + cyc * rp.maxScale)
      const mat = rp.mesh.material
      if (mat instanceof THREE.MeshBasicMaterial) {
        mat.opacity = (1 - cyc) * 0.34
      }
    }

    for (let s = 0; s < realAssets.butterflySpecies.length; s++) {
      const bL = bfLeftRefs.current[s]
      const bR = bfRightRefs.current[s]
      const bB = bfBodyRefs.current[s]
      if (!bL || !bR || !bB) continue
      const list = scatter.butterflies[s]
      for (let i = 0; i < list.length; i++) {
        const bf = list[i]
        const a = t * bf.speed + bf.phase
        const x = bf.cx + Math.cos(a) * bf.radius
        const z = bf.cz + Math.sin(a * 0.82) * bf.radius * 0.86
        const vx = -Math.sin(a) * bf.speed * bf.radius
        const vz = Math.cos(a * 0.82) * bf.speed * 0.82 * bf.radius * 0.86
        const yaw = Math.atan2(vx, vz)
        const gate = Math.max(0.22, Math.sin(t * bf.gateRate + bf.phase) * 0.65 + 0.55)
        const flap = Math.sin(t * bf.flapRate + bf.phase) * 0.96 * gate + 0.14
        const y = bf.y + Math.sin(t * 2.2 + bf.phase) * 0.48 + Math.sin(t * bf.flapRate + bf.phase) * 0.045 * gate
        const pitch = Math.sin(t * 2.2 + bf.phase) * 0.08

        dummy.position.set(x, y, z)
        dummy.rotation.order = 'YXZ'
        dummy.rotation.set(pitch, yaw, 0)
        dummy.scale.setScalar(bf.scale)
        dummy.updateMatrix()
        bB.setMatrixAt(i, dummy.matrix)

        dummy.rotation.set(pitch, yaw, flap)
        dummy.updateMatrix()
        bL.setMatrixAt(i, dummy.matrix)

        dummy.rotation.set(pitch, yaw, -flap)
        dummy.updateMatrix()
        bR.setMatrixAt(i, dummy.matrix)
      }
      bL.instanceMatrix.needsUpdate = true
      bR.instanceMatrix.needsUpdate = true
      bB.instanceMatrix.needsUpdate = true
    }
  })

  if (!realAssets) return null

  const pondGroupY = POND_WATER_Y - GLB_POND_WATER_Y * POND_ANCHOR_SCALE

  return (
    <group visible={active}>
      {/* Suelo autentico 260x220 con texturas GroundDetail/GroundNormal y paleta exacta de Terrain_Wildlife_Living.glb */}
      <mesh geometry={realAssets.groundGeo} material={realAssets.groundMat} receiveShadow />

      {/* Cesped fino sedoso autentico (100% ESTATICO mundial, cero circulo de revelado) */}
      <instancedMesh
        ref={meadowGrassRef}
        args={[realAssets.meadowGrassGeo, realAssets.meadowGrass.mat, scatter.meadowClumps.length]}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={edgeGrassRef}
        args={[realAssets.edgeGrassGeo, realAssets.edgeGrass.mat, scatter.edgeClumps.length]}
        receiveShadow
        frustumCulled={false}
      />

      {/* 4 variantes de arbustos REALES */}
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

      {/* Rocas REALES */}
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

      {/* Piedras planas alineadas sobre los senderos originales */}
      <instancedMesh
        ref={stoneRef}
        args={[realAssets.stoneGeo, realAssets.stoneMat, scatter.stones.length]}
        receiveShadow
        frustumCulled={false}
      />

      {/* Juncos REALES alrededor del estanque */}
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

      {/* Estanque vivo real centrado sin rotacion en (-25.5, -14.5) */}
      <group position={[POND_ANCHOR_X, pondGroupY, POND_ANCHOR_Z]} scale={POND_ANCHOR_SCALE}>
        <primitive object={realAssets.pondGroup} />
      </group>

      {/* Peces koi saltando y salpicando agua en el estanque */}
      <PondJumpingFish active={active} />

      {/* Tronco caido y hongos reales junto a la orilla despejada */}
      <group position={[-17.2, GROUND_BASE_Y, -10.8]} scale={1.35} rotation={[0, 0.52, 0]}>
        <primitive object={realAssets.logGroup} />
      </group>

      {/* 54 mariposas REALES detalladas (6 especies) expandidas por todo el mapa */}
      {realAssets.butterflySpecies.map((sp, sIdx) => (
        <group key={`bf-sp-${sIdx}`}>
          <instancedMesh
            ref={(el) => {
              bfLeftRefs.current[sIdx] = el
            }}
            args={[sp.wingLGeo, sp.wingMat, BUTTERFLIES_PER_SPECIES]}
            frustumCulled={false}
          />
          <instancedMesh
            ref={(el) => {
              bfRightRefs.current[sIdx] = el
            }}
            args={[sp.wingRGeo, sp.wingMat, BUTTERFLIES_PER_SPECIES]}
            frustumCulled={false}
          />
          <instancedMesh
            ref={(el) => {
              bfBodyRefs.current[sIdx] = el
            }}
            args={[sp.bodyGeo, sp.bodyMat, BUTTERFLIES_PER_SPECIES]}
            frustumCulled={false}
          />
        </group>
      ))}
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
      {hasOrganic && <OrganicWildlifeWorld active={terrain === 'organic'} />}
      {hasSakura && (
        <>
          <SakuraPetalRain active={trees === 'sakura'} />
          <SakuraHeroModel active={trees === 'sakura'} />
          <SakuraBench active={trees === 'sakura'} engine={engine} />
          <RealSakuraForest active={trees === 'sakura'} />
        </>
      )}
    </>
  )
}
