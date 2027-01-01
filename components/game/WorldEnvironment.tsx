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
// Sin rotacion de grupo para garantizar alineacion matematica perfecta entre poza, orilla, agua y nenufares.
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

// Cesped 100% ESTATICO en coordenadas mundiales fijas (ZERO circulo siguiendo al jugador)
const STATIC_GRASS_CELL = 3.85
const EDGE_GRASS_TARGET = 760

const REAL_SHRUB_COUNT = 78
const REAL_ROCK_COUNT = 92
const REAL_REED_COUNT = 30
const FLOWER_COUNT = 280
const BUTTERFLY_SPECIES_COUNT = 6
const BUTTERFLIES_PER_SPECIES = 4 // 24 mariposas detalladas repartidas en las 6 especies reales del GLB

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
  [0, 10, 0, -4, 4.1],
  [0, 10, -26, 24, 3.3],
  [0, 10, 27, 10, 3.4],
  [0, 10, -20.5, -7.2, 3.2], // sendero directo hacia la orilla del estanque
  [0, 10, 24, 52, 3.4],
  [24, 52, 84, 32, 3.0],
  [24, 52, 18, 146, 3.1],
  [-26, 24, -92, 72, 3.0],
  [-92, 72, -66, 140, 3.0],
  [18, 146, 92, 120, 3.0],
]

function getPathWeight(x: number, z: number): number {
  const wobbleA = (noise2(x * 0.085, z * 0.085) - 0.5) * 3.8
  const wobbleB = (noise2(x * 0.21 + 19, z * 0.21 + 7) - 0.5) * 1.15
  const px = x + (wobbleA + wobbleB) * 0.45
  const pz = z - (wobbleA - wobbleB) * 0.42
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

function linearToSrgbByte(v: number): number {
  const c = clamp01(v)
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
  return Math.round(clamp01(s) * 255)
}

// Mapa macro 1024x1024 (SRGB) con caminos de tierra de alto detalle fieles a las capturas reales:
// centro apisonado marron-topo, bordes arenosos palidos, guijarros, borde musgoso, orilla del estanque y AO bajo estructuras.
function createDetailedGroundAlbedoTexture(): THREE.CanvasTexture {
  const W = 1024
  const H = 1024
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  const img = ctx.createImageData(W, H)
  const data = img.data

  const treeSites = getTreeSites().filter((s) => s.y === 0)

  for (let iz = 0; iz < H; iz++) {
    const wz = GROUND_MIN_Z + ((iz + 0.5) / H) * GROUND_D
    for (let ix = 0; ix < W; ix++) {
      const wx = GROUND_MIN_X + ((ix + 0.5) / W) * GROUND_W
      const idx = (iz * W + ix) * 4

      const moisture = fbm2(wx * 0.065 + 31, wz * 0.065 + 17)
      const fine = noise2(wx * 0.55 + 11, wz * 0.55 + 3)
      const grit = hash2(ix * 3 + 7, iz * 3 + 13)

      // Pradera base sage-oliva (igual que la imagen de referencia IMG_9535)
      let r = lerp(0.45, 0.25, moisture) + (fine - 0.5) * 0.055 + (grit - 0.5) * 0.022
      let g = lerp(0.49, 0.42, moisture) + (fine - 0.5) * 0.052 + (grit - 0.5) * 0.020
      let b = lerp(0.24, 0.17, moisture) + (fine - 0.5) * 0.032 + (grit - 0.5) * 0.014

      // Sombra suave organica bajo arboles
      for (let t = 0; t < treeSites.length; t++) {
        const dx = Math.abs(wx - treeSites[t].x)
        const dz = Math.abs(wz - treeSites[t].z)
        if (dx < 5.5 && dz < 5.5) {
          const d = Math.hypot(dx, dz)
          if (d < 5.5) {
            const shade = (1 - d / 5.5) * 0.26
            r = lerp(r, 0.17, shade)
            g = lerp(g, 0.24, shade)
            b = lerp(b, 0.11, shade)
          }
        }
      }

      // Sombra suave bajo el Sakura original y el banco de madera
      const heroD = Math.hypot(wx - HERO_SAKURA_POS[0], wz - HERO_SAKURA_POS[2])
      if (heroD < 8.5) {
        const shade = (1 - heroD / 8.5) * 0.24
        r = lerp(r, 0.19, shade)
        g = lerp(g, 0.25, shade)
        b = lerp(b, 0.13, shade)
      }

      // AO sutil bajo casas clasicas
      for (let h = 0; h < CLASSIC_HOUSES.length; h++) {
        const [hx, , hz] = CLASSIC_HOUSES[h].position
        const hd = Math.max(Math.abs(wx - hx) - 9.8, Math.abs(wz - hz) - 9.8)
        if (hd < 3.0) {
          const ao = sstep(3.0, 0.0, hd) * 0.30
          r *= 1 - ao
          g *= 1 - ao
          b *= 1 - ao
        }
      }

      // Senderos de tierra de alto detalle (borde musgoso -> arenoso palido -> topo -> surco central oscuro)
      const pw = getPathWeight(wx, wz)
      if (pw > 0.04) {
        const edgeBreak = (noise2(wx * 0.85, wz * 0.85) - 0.5) * 0.16
        const p = clamp01(pw + edgeBreak * (1 - pw * 0.5))

        // Borde musgoso ligeramente mas calido donde empieza la tierra
        const moss = sstep(0.06, 0.24, p) * (1 - sstep(0.28, 0.52, p))
        r = lerp(r, 0.36, moss * 0.55)
        g = lerp(g, 0.38, moss * 0.55)
        b = lerp(b, 0.20, moss * 0.55)

        // Capa exterior arenosa / tierra seca desgastada
        const sandy = sstep(0.16, 0.42, p)
        const sp = grit > 0.965 ? 0.09 : grit < 0.04 ? -0.07 : (grit - 0.5) * 0.04
        const dirtNoise = (fbm2(wx * 0.95 + 5, wz * 0.95 + 19) - 0.5) * 0.10
        let dr = 0.58 + dirtNoise + sp
        let dg = 0.49 + dirtNoise * 0.85 + sp
        let db = 0.35 + dirtNoise * 0.65 + sp

        // Cuerpo principal marron-topo (fiel a IMG_9535)
        const core = sstep(0.40, 0.72, p)
        dr = lerp(dr, 0.42 + dirtNoise * 0.9 + sp, core)
        dg = lerp(dg, 0.32 + dirtNoise * 0.7 + sp, core)
        db = lerp(db, 0.22 + dirtNoise * 0.5 + sp, core)

        // Surco central mas pisado/oscuro
        const rut = sstep(0.72, 0.96, p)
        dr = lerp(dr, 0.30 + dirtNoise * 0.6 + sp * 0.7, rut)
        dg = lerp(dg, 0.22 + dirtNoise * 0.5 + sp * 0.7, rut)
        db = lerp(db, 0.15 + dirtNoise * 0.4 + sp * 0.7, rut)

        r = lerp(r, dr, sandy * 0.97)
        g = lerp(g, dg, sandy * 0.97)
        b = lerp(b, db, sandy * 0.97)
      }

      // Orilla del estanque: arena seca -> barro humedo oscuro -> lecho de guijarros bajo el agua
      const pd = getPondLocalDist(wx, wz)
      if (pd < 1.24) {
        const pebble = grit > 0.94 ? 0.07 : (noise2(wx * 2.2, wz * 2.2) - 0.5) * 0.05
        const shore = sstep(1.24, 1.02, pd) * 0.92
        r = lerp(r, 0.56 + pebble, shore)
        g = lerp(g, 0.49 + pebble, shore)
        b = lerp(b, 0.35 + pebble * 0.8, shore)

        const wet = sstep(1.06, 0.96, pd)
        r = lerp(r, 0.30 + pebble * 0.5, wet)
        g = lerp(g, 0.26 + pebble * 0.5, wet)
        b = lerp(b, 0.18 + pebble * 0.4, wet)

        const bed = sstep(0.95, 0.78, pd)
        r = lerp(r, 0.15 + pebble * 0.4, bed)
        g = lerp(g, 0.24 + pebble * 0.5, bed)
        b = lerp(b, 0.23 + pebble * 0.5, bed)
      }

      // Valores de color sRGB correctos para CanvasTexture
      data[idx] = linearToSrgbByte(r * 0.55)
      data[idx + 1] = linearToSrgbByte(g * 0.55)
      data[idx + 2] = linearToSrgbByte(b * 0.55)
      data[idx + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)

  // Pinceladas finas de gravilla y pequeños guijarros sobre los senderos
  const r = rng(49201)
  for (let i = 0; i < 4200; i++) {
    const seg = PATH_SEGS[Math.floor(r() * PATH_SEGS.length)]
    const t = r()
    const wx = lerp(seg[0], seg[2], t) + (r() - 0.5) * seg[4] * 1.45
    const wz = lerp(seg[1], seg[3], t) + (r() - 0.5) * seg[4] * 1.45
    if (getPondLocalDist(wx, wz) < 1.1) continue
    const u = ((wx - GROUND_MIN_X) / GROUND_W) * W
    const v = ((wz - GROUND_MIN_Z) / GROUND_D) * H
    const sz = 0.8 + r() * 1.9
    const light = r() < 0.55
    ctx.fillStyle = light
      ? `rgba(210, 198, 174, ${(0.28 + r() * 0.34).toFixed(2)})`
      : `rgba(88, 70, 50, ${(0.24 + r() * 0.30).toFixed(2)})`
    ctx.beginPath()
    ctx.ellipse(u, v, sz, sz * (0.65 + r() * 0.45), r() * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = false
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

// Textura fina de alas de mariposa (venacion delicada, borde aterciopelado oscuro y motitas perladas)
// Se multiplica con los vertex colors autenticos de cada una de las 6 especies reales del GLB!
function createButterflyWingDetailTexture(): THREE.CanvasTexture {
  const S = 256
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D

  // Fondo blanco limpio para preservar 100% los gradientes vertexColors del GLB
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, S, S)

  // Sutil brillo iridiscente interno desde el torax hacia la mitad del ala
  const innerGlow = ctx.createRadialGradient(30, S * 0.5, 8, 30, S * 0.5, S * 0.85)
  innerGlow.addColorStop(0, 'rgba(255, 248, 228, 1)')
  innerGlow.addColorStop(0.55, 'rgba(255, 255, 255, 1)')
  innerGlow.addColorStop(0.84, 'rgba(218, 208, 200, 1)')
  innerGlow.addColorStop(1, 'rgba(92, 74, 68, 1)')
  ctx.fillStyle = innerGlow
  ctx.fillRect(0, 0, S, S)

  // Nervaduras finas organicas radiales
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

  // Pequeña celda discal sutil en el centro del ala
  ctx.lineWidth = 2.0
  ctx.strokeStyle = 'rgba(54, 40, 34, 0.42)'
  ctx.beginPath()
  ctx.ellipse(98, 122, 42, 24, -0.15, 0, Math.PI * 2)
  ctx.stroke()

  // Borde festoneado aterciopelado con lunares blancos/crema tipo monarca/morpho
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

      const pw = getPathWeight(wx, wz)
      let density = 1 - sstep(0.24, 0.62, pw)

      const pd = getPondLocalDist(wx, wz)
      if (pd < 1.24) density *= sstep(0.98, 1.24, pd)

      // Placa de spawn (0, 10)
      const sd = Math.max(Math.abs(wx) - 6.2, Math.abs(wz - 10) - 6.2)
      if (sd < 1.8) density *= sstep(0, 1.8, sd)

      // Casas clasicas
      for (let h = 0; h < CLASSIC_HOUSES.length; h++) {
        const [hx, , hz] = CLASSIC_HOUSES[h].position
        const hd = Math.max(Math.abs(wx - hx) - 10.6, Math.abs(wz - hz) - 10.6)
        if (hd < 2.2) density *= sstep(0, 2.2, hd)
      }

      // Tronco Sakura heroico y base del banco de madera
      const heroD = Math.hypot(wx - HERO_SAKURA_POS[0], wz - HERO_SAKURA_POS[2])
      if (heroD < 2.6) density *= sstep(1.1, 2.6, heroD)

      const benchD = Math.hypot(wx - SAKURA_BENCH_POS[0], wz - SAKURA_BENCH_POS[2])
      if (benchD < 2.9) density *= sstep(1.5, 2.9, benchD)

      let lush = fbm2(wx * 0.065 + 31, wz * 0.065 + 17)
      if (pd < 1.7) lush = Math.max(lush, 0.78)

      const edgeX = Math.min(wx - GROUND_MIN_X, GROUND_MIN_X + GROUND_W - wx)
      const edgeZ = Math.min(wz - GROUND_MIN_Z, GROUND_MIN_Z + GROUND_D - wz)
      const edge = sstep(0.4, 3.0, Math.min(edgeX, edgeZ))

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

// Geometria de manojo de briznas curvadas (4 verts / 2 tris optimizados para cubrir TODO el mapa 260x220 permanentemente)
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
  const vertsPerBlade = 4
  const trisPerBlade = 2
  const posArr = new Float32Array(bladeCount * vertsPerBlade * 3)
  const colArr = new Float32Array(bladeCount * vertsPerBlade * 3)
  const normArr = new Float32Array(bladeCount * vertsPerBlade * 3)
  const uvArr = new Float32Array(bladeCount * vertsPerBlade * 2)
  const idxArr = new Uint32Array(bladeCount * trisPerBlade * 3)

  for (let b = 0; b < bladeCount; b++) {
    const ox = (r() - 0.5) * spread
    const oz = (r() - 0.5) * spread
    const lush = r()
    const seedHead = r() < 0.06
    let H = lerp(heightMin, heightMax, lush) * (0.85 + r() * 0.36)
    if (seedHead) H *= 1.32
    const W = lerp(widthMin, widthMax, r())
    const yaw = r() * Math.PI * 2
    const wdx = Math.cos(yaw)
    const wdz = Math.sin(yaw)
    const la = r() * Math.PI * 2
    const ldx = Math.cos(la)
    const ldz = Math.sin(la)
    const leanAmt = 0.16 + r() * 0.42

    // Paleta lineal exacta de Living_Grass (pradera salvia-oliva luminosa fiel a IMG_9535)
    const cBaseR = lerp(0.32, 0.17, lush)
    const cBaseG = lerp(0.36, 0.33, lush)
    const cBaseB = lerp(0.14, 0.12, lush)
    const cTipR = seedHead ? 0.80 : lerp(0.64, 0.44, lush)
    const cTipG = seedHead ? 0.72 : lerp(0.66, 0.65, lush)
    const cTipB = seedHead ? 0.44 : lerp(0.34, 0.27, lush)
    const jtR = 0.88 + r() * 0.22
    const jtG = 0.90 + r() * 0.18
    const jtB = 0.88 + r() * 0.20

    const vBase = b * vertsPerBlade
    const hw = W * 0.5

    // v0: base izquierda
    posArr[vBase * 3] = ox - wdx * hw
    posArr[vBase * 3 + 1] = 0
    posArr[vBase * 3 + 2] = oz - wdz * hw
    colArr[vBase * 3] = cBaseR * jtR
    colArr[vBase * 3 + 1] = cBaseG * jtG
    colArr[vBase * 3 + 2] = cBaseB * jtB
    normArr[vBase * 3] = -ldz * 0.52
    normArr[vBase * 3 + 1] = 0.85
    normArr[vBase * 3 + 2] = ldx * 0.52
    uvArr[vBase * 2] = 0
    uvArr[vBase * 2 + 1] = 0

    // v1: base derecha
    const v1 = vBase + 1
    posArr[v1 * 3] = ox + wdx * hw
    posArr[v1 * 3 + 1] = 0
    posArr[v1 * 3 + 2] = oz + wdz * hw
    colArr[v1 * 3] = cBaseR * jtR
    colArr[v1 * 3 + 1] = cBaseG * jtG
    colArr[v1 * 3 + 2] = cBaseB * jtB
    normArr[v1 * 3] = -ldz * 0.52
    normArr[v1 * 3 + 1] = 0.85
    normArr[v1 * 3 + 2] = ldx * 0.52
    uvArr[v1 * 2] = 1
    uvArr[v1 * 2 + 1] = 0

    // v2: curvatura media (da perfil arqueado suave con solo 2 triangulos)
    const v2 = vBase + 2
    const mv = 0.52
    const mLean = leanAmt * H * 0.42 * mv
    posArr[v2 * 3] = ox + ldx * mLean + wdx * (hw * 0.46)
    posArr[v2 * 3 + 1] = H * mv * (1 - 0.08 * leanAmt)
    posArr[v2 * 3 + 2] = oz + ldz * mLean + wdz * (hw * 0.46)
    colArr[v2 * 3] = lerp(cBaseR, cTipR, mv) * jtR
    colArr[v2 * 3 + 1] = lerp(cBaseG, cTipG, mv) * jtG
    colArr[v2 * 3 + 2] = lerp(cBaseB, cTipB, mv) * jtB
    normArr[v2 * 3] = -ldz * 0.34
    normArr[v2 * 3 + 1] = 0.94
    normArr[v2 * 3 + 2] = ldx * 0.34
    uvArr[v2 * 2] = 0.72
    uvArr[v2 * 2 + 1] = mv

    // v3: punta fina
    const v3 = vBase + 3
    posArr[v3 * 3] = ox + ldx * leanAmt * H * 0.58
    posArr[v3 * 3 + 1] = H * (1 - 0.16 * leanAmt)
    posArr[v3 * 3 + 2] = oz + ldz * leanAmt * H * 0.58
    colArr[v3 * 3] = cTipR * jtR
    colArr[v3 * 3 + 1] = cTipG * jtG
    colArr[v3 * 3 + 2] = cTipB * jtB
    normArr[v3 * 3] = 0
    normArr[v3 * 3 + 1] = 1
    normArr[v3 * 3 + 2] = 0
    uvArr[v3 * 2] = 0.5
    uvArr[v3 * 2 + 1] = 1

    const ii = b * trisPerBlade * 3
    idxArr[ii + 0] = vBase
    idxArr[ii + 1] = v2
    idxArr[ii + 2] = v1
    idxArr[ii + 3] = vBase
    idxArr[ii + 4] = v3
    idxArr[ii + 5] = v2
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

// Material PBR para cesped 100% ESTATICO mundial (sin circulo ni wrapping alrededor del jugador)
function createStaticLivingGrassMaterial(
  maskTex: THREE.DataTexture,
  cacheKey: string,
): { mat: THREE.MeshStandardMaterial; uTime: { value: number } } {
  const uTime = { value: 0 }

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.0,
    emissive: 0x1a2a10,
    emissiveIntensity: 0.36,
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
  float gWind = sin(uTime * 1.42 + gWorldXZ.x * 0.14 + gWorldXZ.y * 0.11) * 0.16
              + sin(uTime * 2.65 + gWorldXZ.x * 0.31 - gWorldXZ.y * 0.24) * 0.065;
  float gFlutter = sin(uTime * 4.7 + instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 2.6) * 0.032;
  mvPosition.x += (gWind * 0.88 + gFlutter) * gBend * gHScale;
  mvPosition.z += (gWind * 0.44 - gFlutter * 0.65) * gBend * gHScale;
  if (gHScale < 0.06) {
    mvPosition.y = -2.0;
  } else {
    mvPosition.y *= gHScale * (0.88 + gMask.g * 0.32);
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
vec3 gWarmTint = vec3(1.10, 1.05, 0.92);
vec3 gLushTint = vec3(0.88, 1.06, 0.86);
diffuseColor.rgb *= mix(gWarmTint, gLushTint, vGrassLush);
diffuseColor.rgb *= mix(0.88, 1.09, vGrassTip);
`,
    )
  }

  return { mat, uTime }
}

// Extrae y centra una geometria REAL de Terrain_Wildlife_Living.glb en (0, 0, 0) apoyada en y = 0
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

// Asigna UVs planares suaves en las alas del GLB para poder superponer venacion y lunares finos sin tocar vertexColors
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

// Combina el cuerpo real de la mariposa con un par de antenas curvadas finas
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

  // Normalizar atributos antes de fusionar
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
  const geo = new THREE.CylinderGeometry(0.54, 0.66, 0.09, 10)
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const a = Math.atan2(z, x)
    const warp = 1 + Math.sin(a * 3 + 0.7) * 0.11 + Math.cos(a * 2 - 0.5) * 0.08
    pos.setX(i, x * warp)
    pos.setZ(i, z * warp)
  }
  geo.computeVertexNormals()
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

    // 1. Suelo 260x220 de alta resolucion (128x108) con poza perfectamente alineada al estanque
    const groundGeo = new THREE.PlaneGeometry(GROUND_W, GROUND_D, 128, 108)
    groundGeo.rotateX(-Math.PI / 2)
    groundGeo.translate(0, 0, GROUND_CENTER_Z)

    const pos = groundGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, getMeadowHeight(pos.getX(i), pos.getZ(i)))
    }
    groundGeo.computeVertexNormals()
    groundGeo.computeBoundingSphere()

    // Macro albedo 1024x1024 + micro detalle GroundDetail + relieve GroundNormal
    const macroTex = createDetailedGroundAlbedoTexture()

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
      map: macroTex,
      normalMap: nTex,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.96,
      metalness: 0.0,
      emissive: 0x0e1808,
      emissiveIntensity: 0.22,
      envMapIntensity: 0.36,
    })

    groundMat.customProgramCacheKey = () => 'lwbox-detailed-ground-macro-v2'
    groundMat.onBeforeCompile = (shader) => {
      shader.uniforms.uDetailTex = { value: dTex }
      shader.fragmentShader = `uniform sampler2D uDetailTex;\n` + shader.fragmentShader
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
#include <map_fragment>
#ifdef USE_MAP
  vec3 gMicro = texture2D(uDetailTex, vMapUv * vec2(${(GROUND_W / 3).toFixed(2)}, ${(GROUND_D / 3).toFixed(2)})).rgb;
  float gMicroLuma = dot(gMicro, vec3(0.30, 0.59, 0.11));
  diffuseColor.rgb *= mix(0.84, 1.18, clamp(gMicroLuma * 1.18, 0.0, 1.0));
#endif
`,
      )
    }

    // 2. Mascara mundial + cesped 100% ESTATICO en toda la baseplate 260x220 (sin circulo de jugador)
    const maskTex = createGrassMaskTexture()
    const meadowGrassGeo = createAuthenticGrassClumpGeometry(101, 18, 4.15, 0.055, 0.098, 0.44, 0.98)
    const edgeGrassGeo = createAuthenticGrassClumpGeometry(202, 12, 1.65, 0.045, 0.078, 0.36, 0.84)
    const meadowGrass = createStaticLivingGrassMaterial(maskTex, 'lwbox-static-meadow-grass-v2')
    const edgeGrass = createStaticLivingGrassMaterial(maskTex, 'lwbox-static-edge-grass-v2')

    // 3. Props REALES extraidos de Terrain_Wildlife_Living.glb
    const shrubA = extractCenteredMesh(src, 'Shrub_0_Foliage', -0.05)
    const shrubB = extractCenteredMesh(src, 'Shrub_1_Foliage', -0.05)
    const shrubC = extractCenteredMesh(src, 'Shrub_2_Foliage', -0.05)
    const shrubD = extractCenteredMesh(src, 'Shrub_3_Foliage', -0.05)
    const rockA = extractCenteredMesh(src, 'Rock_0', -0.08)
    const rockB = extractCenteredMesh(src, 'Rock_1', -0.08)
    const reed = extractCenteredMesh(src, 'ReedCluster_0_Reeds', -0.04)

    // 4. Todas las 6 especies REALES de mariposas del GLB (conservando gradientes vertexColors + textura fina de venas/lunares + cuerpo y antenas)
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

    // 5. Estanque vivo perfectamente alineado (agua cristalina translucida, ondas animadas, nenufares y rocas de orilla)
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
          // Asegurar que los nenufares floten justo sobre la lamina de agua
          cm.position.y += 0.025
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

    // Piedras de sendero planas irregulares con variacion tonal calida/fria
    const stoneGeo = createSteppingStoneGeometry()
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.36,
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
      macroTex,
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

  // Limpieza ligada estrictamente al ciclo de vida de realAssets
  useEffect(() => {
    if (!realAssets) return
    return () => {
      realAssets.groundGeo.dispose()
      realAssets.macroTex.dispose()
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

    // Rejilla estatica permanente cubriendo TODA la baseplate 260x220 (zero circulo alrededor del jugador)
    const meadowClumps: { x: number; z: number; yaw: number; s: number; sy: number }[] = []
    const cols = Math.floor((GROUND_W - 4) / STATIC_GRASS_CELL)
    const rows = Math.floor((GROUND_D - 4) / STATIC_GRASS_CELL)
    for (let gz = 0; gz < rows; gz++) {
      for (let gx = 0; gx < cols; gx++) {
        const x = GROUND_MIN_X + 2 + (gx + 0.14 + r() * 0.72) * STATIC_GRASS_CELL
        const z = GROUND_MIN_Z + 2 + (gz + 0.14 + r() * 0.72) * STATIC_GRASS_CELL
        if (getPondLocalDist(x, z) < 1.15) continue
        if (getPathWeight(x, z) > 0.62) continue
        if (Math.abs(x) < 6.6 && z > 3.2 && z < 16.8) continue
        if (CLASSIC_HOUSES.some(({ position: [hx, , hz] }) => Math.abs(x - hx) < 10.6 && Math.abs(z - hz) < 10.6)) continue
        if (Math.hypot(x - SAKURA_BENCH_POS[0], z - SAKURA_BENCH_POS[2]) < 2.2) continue
        meadowClumps.push({
          x,
          z,
          yaw: r() * Math.PI * 2,
          s: 0.96 + r() * 0.34,
          sy: 0.86 + r() * 0.38,
        })
      }
    }

    // Fleco tupido estatico bordeando caminos de tierra y orilla del estanque (fiel a IMG_9535)
    const edgeClumps: { x: number; z: number; yaw: number; s: number; sy: number }[] = []
    for (let i = 0; i < 650 && edgeClumps.length < EDGE_GRASS_TARGET; i++) {
      const seg = PATH_SEGS[i % PATH_SEGS.length]
      const t = r()
      const side = r() < 0.5 ? -1 : 1
      const dx = seg[2] - seg[0]
      const dz = seg[3] - seg[1]
      const len = Math.hypot(dx, dz) || 1
      const nx = -dz / len
      const nz = dx / len
      const dist = seg[4] * (0.76 + r() * 0.38)
      const x = lerp(seg[0], seg[2], t) + nx * side * dist
      const z = lerp(seg[1], seg[3], t) + nz * side * dist
      if (getPondLocalDist(x, z) < 1.16) continue
      if (getPathWeight(x, z) > 0.52) continue
      if (Math.abs(x) < 7.2 && z > 3 && z < 17) continue
      if (Math.hypot(x - SAKURA_BENCH_POS[0], z - SAKURA_BENCH_POS[2]) < 2.8) continue
      edgeClumps.push({
        x,
        z,
        yaw: r() * Math.PI * 2,
        s: 0.85 + r() * 0.35,
        sy: 0.82 + r() * 0.38,
      })
    }
    for (let i = 0; i < 56; i++) {
      const a = (i / 56) * Math.PI * 2 + (r() - 0.5) * 0.14
      const rad = 1.24 + r() * 0.24
      const x = POND_WORLD_X + Math.cos(a) * GLB_POND_RX * POND_ANCHOR_SCALE * rad
      const z = POND_WORLD_Z + Math.sin(a) * GLB_POND_RZ * POND_ANCHOR_SCALE * rad
      edgeClumps.push({ x, z, yaw: r() * Math.PI * 2, s: 0.9 + r() * 0.35, sy: 0.9 + r() * 0.4 })
    }

    // 4 variantes REALES de arbustos
    const shrubs: { x: number; z: number; s: number; yaw: number }[][] = [[], [], [], []]
    for (let i = 0; i < 1000; i++) {
      const total = shrubs[0].length + shrubs[1].length + shrubs[2].length + shrubs[3].length
      if (total >= REAL_SHRUB_COUNT) break
      const x = -120 + r() * 240
      const z = -38 + r() * 204
      if (isBlocked(x, z, 15)) continue
      if (getPathWeight(x, z) > 0.24) continue
      shrubs[total % 4].push({ x, z, s: 1.05 + r() * 0.82, yaw: r() * Math.PI * 2 })
    }

    // Rocas REALES (incluyendo piedras decorativas alrededor de la orilla del estanque)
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
      if (getPathWeight(x, z) > 0.32) continue
      const item = {
        x,
        z,
        sx: 0.82 + r() * 1.12,
        sy: 0.62 + r() * 0.68,
        sz: 0.80 + r() * 0.96,
        yaw: r() * Math.PI * 2,
      }
      if (i % 2 === 0) rocksA.push(item)
      else rocksB.push(item)
    }

    // Piedras planas variadas incrustadas a lo largo de los senderos reales
    const stonePalette = ['#c8c5bc', '#b6b1a5', '#a6a39a', '#d0ccc2', '#9e9c92']
    const stones: { x: number; z: number; sx: number; sz: number; yaw: number; color: string }[] = []
    for (const [ax, az, bx, bz] of PATH_SEGS) {
      const len = Math.hypot(bx - ax, bz - az)
      const steps = Math.max(3, Math.floor(len / 4.2))
      for (let i = 1; i < steps; i++) {
        const t = i / steps
        const x = lerp(ax, bx, t) + (r() - 0.5) * 2.1
        const z = lerp(az, bz, t) + (r() - 0.5) * 2.1
        if (Math.abs(x) < 7.5 && z > 3 && z < 17) continue
        if (getPondLocalDist(x, z) < 1.12) continue
        stones.push({
          x,
          z,
          sx: 0.72 + r() * 0.72,
          sz: 0.68 + r() * 0.62,
          yaw: r() * Math.PI * 2,
          color: stonePalette[Math.floor(r() * stonePalette.length)],
        })
      }
    }

    // Juncos REALES rodeando la orilla limpia del estanque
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
    const flowerPalette = ['#f8f3e6', '#facd33', '#a67de8', '#f799bf', '#fa8c40']
    for (let i = 0; i < 2000 && flowers.length < FLOWER_COUNT; i++) {
      const x = -118 + r() * 236
      const z = -36 + r() * 202
      if (isBlocked(x, z, 13.5)) continue
      if (getPathWeight(x, z) > 0.30) continue
      flowers.push({
        x,
        z,
        h: 0.38 + r() * 0.36,
        s: 0.72 + r() * 0.56,
        yaw: r() * Math.PI * 2,
        color: flowerPalette[Math.floor(r() * flowerPalette.length)],
      })
    }

    // Mariposas repartidas por las 6 especies reales (destacando el estanque y el banco Sakura)
    const butterflies = Array.from({ length: BUTTERFLY_SPECIES_COUNT }, (_, sp) =>
      Array.from({ length: BUTTERFLIES_PER_SPECIES }, (__, k) => {
        const nearPond = k === 0
        const nearBench = k === 1
        return {
          cx: nearPond ? POND_WORLD_X + (r() - 0.5) * 9 : nearBench ? SAKURA_BENCH_POS[0] + (r() - 0.5) * 9 : -75 + r() * 150,
          cz: nearPond ? POND_WORLD_Z + (r() - 0.5) * 9 : nearBench ? SAKURA_BENCH_POS[2] + (r() - 0.5) * 9 : -22 + r() * 145,
          radius: nearPond || nearBench ? 3.8 + r() * 4.5 : 6.0 + r() * 12,
          y: 1.55 + r() * 2.5,
          speed: 0.36 + r() * 0.38,
          phase: r() * Math.PI * 2 + sp * 1.1,
          flapRate: 11.5 + r() * 4.5,
          gateRate: 0.85 + r() * 0.55,
          scale: 1.38 + r() * 0.35,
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

  // Poblar matrices estaticas una sola vez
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
        dummy.position.set(s.x, GROUND_BASE_Y + 0.012, s.z)
        dummy.rotation.set(0, s.yaw, 0)
        dummy.scale.set(s.sx, 1, s.sz)
        dummy.updateMatrix()
        stn.setMatrixAt(i, dummy.matrix)
        stn.setColorAt(i, col.set(s.color))
      })
      stn.instanceMatrix.needsUpdate = true
      if (stn.instanceColor) stn.instanceColor.needsUpdate = true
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

    // Solo viento global GPU (cero wrapping ni circulos alrededor del jugador)
    realAssets.meadowGrass.uTime.value = t
    realAssets.edgeGrass.uTime.value = t

    // Ondas suaves en el estanque
    for (let i = 0; i < realAssets.pondRipples.length; i++) {
      const rp = realAssets.pondRipples[i]
      const cyc = (t * 0.24 + rp.phase) % 1
      rp.mesh.scale.setScalar(0.45 + cyc * rp.maxScale)
      const mat = rp.mesh.material
      if (mat instanceof THREE.MeshBasicMaterial) {
        mat.opacity = (1 - cyc) * 0.34
      }
    }

    // Mariposas detalladas con aleteo realista (rafagas de aleteo y planeos suaves)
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
      {/* Suelo 260x220 de alta resolucion con caminos de tierra detallados y poza exactamente alineada */}
      <mesh geometry={realAssets.groundGeo} material={realAssets.groundMat} receiveShadow />

      {/* Cesped 100% ESTATICO mundial en toda la baseplate (zero circulo de revelado) */}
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

      {/* Piedras planas irregulares en los senderos */}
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

      {/* Estanque vivo real centrado sin rotacion en la poza excavada (-25.5, -14.5) */}
      <group position={[POND_ANCHOR_X, pondGroupY, POND_ANCHOR_Z]} scale={POND_ANCHOR_SCALE}>
        <primitive object={realAssets.pondGroup} />
      </group>

      {/* Tronco caido y hongos reales junto a la orilla despejada */}
      <group position={[-17.2, GROUND_BASE_Y, -10.8]} scale={1.35} rotation={[0, 0.52, 0]}>
        <primitive object={realAssets.logGroup} />
      </group>

      {/* 6 especies REALES de mariposas detalladas con venas, lunares perlados, cuerpo y antenas */}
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
