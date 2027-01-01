'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { PLAYER_HALF, type GameEngine } from '@/lib/game/engine'

export type TrailId = 'trail-flame' | 'trail-dark-smoke'

export function isTrailId(id: string | undefined | null): id is TrailId {
  return id === 'trail-flame' || id === 'trail-dark-smoke'
}

interface TrailConfig {
  isDark: boolean
  colorHead: string
  colorMid: string
  colorTail: string
  colorEdge: string
  particleColor: string
  ribbonHeight: number
  footprintLife: number
  particleLife: number
  spawnInterval: number
}

const TRAIL_CONFIGS: Record<TrailId, TrailConfig> = {
  'trail-flame': {
    isDark: false,
    colorHead: '#fef08a',
    colorMid: '#f97316',
    colorTail: '#991b1b',
    colorEdge: '#ef4444',
    particleColor: '#fbbf24',
    ribbonHeight: 2.35,
    footprintLife: 3.4,
    particleLife: 1.05,
    spawnInterval: 0.045,
  },
  'trail-dark-smoke': {
    isDark: true,
    colorHead: '#09070d',
    colorMid: '#181022',
    colorTail: '#050408',
    colorEdge: '#6b21a8',
    particleColor: '#1a1224',
    ribbonHeight: 2.65,
    footprintLife: 4.2,
    particleLife: 1.45,
    spawnInterval: 0.055,
  },
}

const NOISE_GLSL = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p *= 2.08;
    a *= 0.5;
  }
  return v;
}
`

const RIBBON_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const RIBBON_FRAG = /* glsl */ `
uniform float uTime;
uniform float uIsDark;
uniform vec3 uColorHead;
uniform vec3 uColorMid;
uniform vec3 uColorTail;
uniform vec3 uColorEdge;

varying vec2 vUv;

${NOISE_GLSL}

void main() {
  float age = vUv.x; // 0 = attached behind player, 1 = tail tip
  float v = vUv.y;   // 0 = bottom, 1 = top

  // Vertical envelope narrows gently along the tail
  float edgeDist = abs(v - 0.5) * 2.0;
  float speed = mix(4.2, 2.3, uIsDark);
  float n1 = fbm(vec2(age * 4.5 - uTime * speed, v * 3.8 + uTime * 0.65));
  float n2 = fbm(vec2(age * 8.2 - uTime * speed * 1.4, v * 6.5 - uTime * 0.9));
  float noise = n1 * 0.65 + n2 * 0.35;

  float headFade = smoothstep(0.0, 0.08, age);
  float tailFade = 1.0 - smoothstep(0.28, 1.0, age);
  float shape = (1.0 - edgeDist * (0.85 + age * 0.65)) + (noise - 0.42) * (0.95 + age * 0.45);
  float alpha = smoothstep(0.18, 0.62, shape) * headFade * tailFade;

  if (alpha < 0.03) discard;

  vec3 col;
  if (uIsDark < 0.5) {
    // Flame: bright yellow core -> orange tongues -> crimson tips
    float heat = clamp((1.0 - age * 0.85) * (1.0 - edgeDist * 0.55) + noise * 0.35, 0.0, 1.0);
    col = mix(uColorTail, uColorMid, smoothstep(0.15, 0.55, heat));
    col = mix(col, uColorHead, smoothstep(0.58, 0.92, heat));
    col *= 1.3;
    gl_FragColor = vec4(col, clamp(alpha * 0.9, 0.0, 0.92));
  } else {
    // Dark evil smoke: dense obsidian core with sinister glowing purple edge
    float rim = smoothstep(0.46, 0.16, shape);
    float swirl = smoothstep(0.52, 0.82, n2);
    col = mix(uColorHead, uColorMid, swirl * 0.8);
    col = mix(col, uColorEdge, clamp(rim * 0.88 + swirl * (1.0 - age) * 0.25, 0.0, 0.9));
    gl_FragColor = vec4(col, clamp(alpha * 0.88, 0.0, 0.88));
  }
}
`

const FOOTPRINT_VERT = /* glsl */ `
attribute float aLife;
varying vec2 vUv;
varying float vLife;
void main() {
  vUv = uv;
  vLife = aLife;
  vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPos;
}
`

const FOOTPRINT_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime;
uniform float uIsDark;
varying vec2 vUv;
varying float vLife;
void main() {
  if (vLife <= 0.01) discard;
  vec4 tex = texture2D(uMap, vUv);
  float flicker = uIsDark < 0.5
    ? (0.85 + 0.15 * sin(uTime * 11.0 + vUv.y * 8.0))
    : (0.9 + 0.1 * sin(uTime * 5.0 + vUv.y * 6.0));
  float fade = smoothstep(0.0, 0.35, vLife) * clamp(vLife * 1.15, 0.0, 1.0);
  float a = tex.a * fade;
  if (a < 0.03) discard;
  vec3 col = tex.rgb * (uIsDark < 0.5 ? (1.28 * flicker) : (1.0 * flicker));
  gl_FragColor = vec4(col, a);
}
`

const PARTICLE_VERT = /* glsl */ `
attribute float aLife;
varying vec2 vUv;
varying float vLife;
void main() {
  vUv = uv;
  vLife = aLife;
  vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPos;
}
`

const PARTICLE_FRAG = /* glsl */ `
uniform float uIsDark;
uniform vec3 uColorA;
uniform vec3 uColorB;
varying vec2 vUv;
varying float vLife;
void main() {
  if (vLife <= 0.01) discard;
  vec2 c = vUv * 2.0 - 1.0;
  float d = length(c);
  if (d > 1.0) discard;
  float soft = pow(1.0 - d, uIsDark < 0.5 ? 1.55 : 1.9);
  float fade = smoothstep(0.0, 0.25, vLife) * (1.0 - smoothstep(0.65, 1.0, 1.0 - vLife));
  vec3 col = mix(uColorB, uColorA, vLife);
  if (uIsDark < 0.5) {
    col *= 1.4;
  }
  gl_FragColor = vec4(col, soft * fade * (uIsDark < 0.5 ? 0.95 : 0.72));
}
`

const footprintTexCache = new Map<TrailId, THREE.CanvasTexture>()

function getFootprintTexture(id: TrailId): THREE.CanvasTexture {
  const cached = footprintTexCache.get(id)
  if (cached) return cached

  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 192
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 128, 192)

  const isDark = id === 'trail-dark-smoke'

  // Soft outer glow halo
  const halo = ctx.createRadialGradient(64, 96, 12, 64, 96, 76)
  if (isDark) {
    halo.addColorStop(0, 'rgba(88, 28, 135, 0.85)')
    halo.addColorStop(0.55, 'rgba(15, 7, 25, 0.6)')
    halo.addColorStop(1, 'rgba(5, 3, 10, 0)')
  } else {
    halo.addColorStop(0, 'rgba(254, 240, 138, 0.92)')
    halo.addColorStop(0.45, 'rgba(249, 115, 22, 0.68)')
    halo.addColorStop(1, 'rgba(185, 28, 28, 0)')
  }
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, 128, 192)

  // Sole forefoot shape
  const drawSole = (fill: string | CanvasGradient, pad = 0) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.ellipse(64, 68, 28 + pad, 46 + pad, 0, 0, Math.PI * 2)
    ctx.fill()
    // Heel shape
    ctx.beginPath()
    ctx.ellipse(64, 146, 20 + pad, 24 + pad, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  if (isDark) {
    drawSole('rgba(126, 34, 206, 0.85)', 5)
    drawSole('rgba(8, 5, 12, 0.97)', 0)
    // Eerie tiny inner highlight crack
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.7)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(56, 48)
    ctx.lineTo(66, 74)
    ctx.lineTo(59, 98)
    ctx.stroke()
  } else {
    drawSole('rgba(239, 68, 68, 0.88)', 5)
    const grad = ctx.createLinearGradient(0, 22, 0, 170)
    grad.addColorStop(0, 'rgba(254, 249, 195, 0.98)')
    grad.addColorStop(0.55, 'rgba(251, 146, 60, 0.96)')
    grad.addColorStop(1, 'rgba(220, 38, 38, 0.9)')
    drawSole(grad, 0)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  footprintTexCache.set(id, tex)
  return tex
}

const RIBBON_SEGS = 28
const FOOTPRINT_POOL = 28
const PARTICLE_POOL = 48

interface FootprintSlot {
  x: number
  y: number
  z: number
  facing: number
  life: number
  side: number
}

interface ParticleSlot {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  maxLife: number
  scale: number
}

function buildRibbonGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry()
  const verts = new Float32Array((RIBBON_SEGS + 1) * 2 * 3)
  const uvs = new Float32Array((RIBBON_SEGS + 1) * 2 * 2)
  const indices: number[] = []
  for (let i = 0; i <= RIBBON_SEGS; i++) {
    const u = i / RIBBON_SEGS
    const vi = i * 4
    uvs[vi] = u
    uvs[vi + 1] = 0
    uvs[vi + 2] = u
    uvs[vi + 3] = 1
    if (i < RIBBON_SEGS) {
      const a = i * 2
      const b = a + 1
      const c = a + 2
      const d = a + 3
      indices.push(a, b, c, b, d, c)
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  return geo
}

function createTrailMaterials(cfg: TrailConfig, id: TrailId) {
  const blending = cfg.isDark ? THREE.NormalBlending : THREE.AdditiveBlending

  const ribbonMat = new THREE.ShaderMaterial({
    vertexShader: RIBBON_VERT,
    fragmentShader: RIBBON_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending,
    uniforms: {
      uTime: { value: 0 },
      uIsDark: { value: cfg.isDark ? 1.0 : 0.0 },
      uColorHead: { value: new THREE.Color(cfg.colorHead) },
      uColorMid: { value: new THREE.Color(cfg.colorMid) },
      uColorTail: { value: new THREE.Color(cfg.colorTail) },
      uColorEdge: { value: new THREE.Color(cfg.colorEdge) },
    },
  })

  const footprintMat = new THREE.ShaderMaterial({
    vertexShader: FOOTPRINT_VERT,
    fragmentShader: FOOTPRINT_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending,
    uniforms: {
      uMap: { value: getFootprintTexture(id) },
      uTime: { value: 0 },
      uIsDark: { value: cfg.isDark ? 1.0 : 0.0 },
    },
  })

  const particleMat = new THREE.ShaderMaterial({
    vertexShader: PARTICLE_VERT,
    fragmentShader: PARTICLE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending,
    uniforms: {
      uIsDark: { value: cfg.isDark ? 1.0 : 0.0 },
      uColorA: { value: new THREE.Color(cfg.isDark ? '#1e102e' : '#fef08a') },
      uColorB: { value: new THREE.Color(cfg.isDark ? '#07050a' : '#ea580c') },
    },
  })

  return { ribbonMat, footprintMat, particleMat }
}

export interface TrailPose {
  x: number
  y: number // feet ground Y
  z: number
  facing: number
  moving: boolean
  grounded: boolean
}

function WorldTrailCore({
  id,
  getPose,
  hidden = false,
}: {
  id: TrailId
  getPose: () => TrailPose | null
  hidden?: boolean
}) {
  const cfg = TRAIL_CONFIGS[id]
  const fpRef = useRef<THREE.InstancedMesh>(null)
  const ptRef = useRef<THREE.InstancedMesh>(null)

  const resources = useMemo(() => {
    const ribbonGeo = buildRibbonGeometry()
    const fpGeo = new THREE.PlaneGeometry(0.68, 1.08, 1, 1)
    const ptGeo = new THREE.PlaneGeometry(1, 1, 1, 1)

    const fpLives = new Float32Array(FOOTPRINT_POOL)
    fpGeo.setAttribute('aLife', new THREE.InstancedBufferAttribute(fpLives, 1))

    const ptLives = new Float32Array(PARTICLE_POOL)
    ptGeo.setAttribute('aLife', new THREE.InstancedBufferAttribute(ptLives, 1))

    const mats = createTrailMaterials(cfg, id)
    return { ribbonGeo, fpGeo, ptGeo, fpLives, ptLives, ...mats }
  }, [cfg, id])

  useEffect(() => {
    return () => {
      resources.ribbonGeo.dispose()
      resources.fpGeo.dispose()
      resources.ptGeo.dispose()
      resources.ribbonMat.dispose()
      resources.footprintMat.dispose()
      resources.particleMat.dispose()
    }
  }, [resources])

  // Internal mutable simulation state (no React re-renders)
  const sim = useRef({
    init: false,
    time: 0,
    points: Array.from({ length: RIBBON_SEGS + 1 }, () => new THREE.Vector3()),
    footprints: Array.from<unknown, FootprintSlot>({ length: FOOTPRINT_POOL }, () => ({
      x: 0,
      y: -500,
      z: 0,
      facing: 0,
      life: 0,
      side: 1,
    })),
    fpIdx: 0,
    fpSide: 1,
    stepDist: 0,
    lastFootX: 0,
    lastFootZ: 0,
    particles: Array.from<unknown, ParticleSlot>({ length: PARTICLE_POOL }, () => ({
      x: 0,
      y: -500,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      scale: 0.3,
    })),
    ptIdx: 0,
    spawnTimer: 0,
  })

  const dummy = useMemo(() => new THREE.Object3D(), [])
  const tmpT = useMemo(() => new THREE.Vector3(), [])
  const tmpV = useMemo(() => new THREE.Vector3(), [])
  const tmpS = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = sim.current
    s.time += dt
    resources.ribbonMat.uniforms.uTime.value = s.time
    resources.footprintMat.uniforms.uTime.value = s.time

    const pose = hidden ? null : getPose()
    const posAttr = resources.ribbonGeo.getAttribute('position') as THREE.BufferAttribute

    if (pose) {
      const bx = -Math.sin(pose.facing)
      const bz = -Math.cos(pose.facing)
      const ax = pose.x + bx * 0.55
      const ay = pose.y + 1.55
      const az = pose.z + bz * 0.55

      if (!s.init || s.points[0].distanceToSquared(dummy.position.set(ax, ay, az)) > 900) {
        s.init = true
        for (let i = 0; i <= RIBBON_SEGS; i++) {
          s.points[i].set(ax + bx * i * 0.25, ay + i * 0.02, az + bz * i * 0.25)
        }
        s.lastFootX = pose.x
        s.lastFootZ = pose.z
      }

      // Anchor point follows player back tightly
      s.points[0].set(ax, ay, az)

      // Smooth follow-the-leader chain with natural rising & billowing drift
      const followRate = 1 - Math.exp(-dt * 26)
      const driftBack = pose.moving ? 0.04 : 0.24
      const halfH = cfg.ribbonHeight * 0.5

      for (let i = 1; i <= RIBBON_SEGS; i++) {
        const prev = s.points[i - 1]
        const cur = s.points[i]
        cur.x += (prev.x + bx * driftBack - cur.x) * followRate
        cur.y += (prev.y + (cfg.isDark ? 0.045 : 0.028) - cur.y) * followRate
        cur.z += (prev.z + bz * driftBack - cur.z) * followRate
        cur.y += (cfg.isDark ? 0.35 : 0.22) * dt * (i / RIBBON_SEGS)
      }

      // Stamp camera-facing ribbon triangle strip vertices so it stays lush from behind, side & above
      for (let i = 0; i <= RIBBON_SEGS; i++) {
        const pt = s.points[i]
        const prevPt = s.points[Math.max(0, i - 1)]
        const nextPt = s.points[Math.min(RIBBON_SEGS, i + 1)]
        tmpT.subVectors(prevPt, nextPt)
        if (tmpT.lengthSq() < 0.00001) tmpT.set(-bx, 0, -bz)
        else tmpT.normalize()
        tmpV.subVectors(camera.position, pt)
        if (tmpV.lengthSq() < 0.0001) tmpV.set(0, 0, 1)
        else tmpV.normalize()
        tmpS.crossVectors(tmpT, tmpV)
        if (tmpS.lengthSq() < 0.0001) tmpS.set(0, 1, 0)
        else tmpS.normalize()

        const u = i / RIBBON_SEGS
        const taper = (1 - u * 0.52) * (cfg.isDark ? 1.0 + u * 0.6 : 1.0)
        const h = halfH * taper
        const wave = Math.sin(s.time * 5.2 - u * 6.5) * 0.14 * u
        const idx = i * 2
        posAttr.setXYZ(
          idx,
          pt.x - tmpS.x * h + wave * tmpS.x,
          pt.y - tmpS.y * h + wave * tmpS.y,
          pt.z - tmpS.z * h + wave * tmpS.z,
        )
        posAttr.setXYZ(
          idx + 1,
          pt.x + tmpS.x * h + wave * tmpS.x,
          pt.y + tmpS.y * h + wave * tmpS.y,
          pt.z + tmpS.z * h + wave * tmpS.z,
        )
      }
      posAttr.needsUpdate = true

      // Alternating Left/Right footprints when moving on the ground
      if (pose.grounded) {
        const dx = pose.x - s.lastFootX
        const dz = pose.z - s.lastFootZ
        const step = Math.hypot(dx, dz)
        s.lastFootX = pose.x
        s.lastFootZ = pose.z
        if (step < 8) s.stepDist += step
        if (s.stepDist >= 1.55) {
          s.stepDist = 0
          const slot = s.footprints[s.fpIdx]
          s.fpIdx = (s.fpIdx + 1) % FOOTPRINT_POOL
          const rx = Math.cos(pose.facing) * 0.44 * s.fpSide
          const rz = -Math.sin(pose.facing) * 0.44 * s.fpSide
          slot.x = pose.x + rx
          slot.y = pose.y + 0.06
          slot.z = pose.z + rz
          slot.facing = pose.facing
          slot.life = cfg.footprintLife
          slot.side = s.fpSide
          s.fpSide = -s.fpSide
        }
      } else {
        s.lastFootX = pose.x
        s.lastFootZ = pose.z
      }

      // Emit rising embers or dark smoke puffs behind the player
      s.spawnTimer += dt
      const interval = pose.moving ? cfg.spawnInterval : cfg.spawnInterval * 1.9
      if (s.spawnTimer >= interval) {
        s.spawnTimer = 0
        const p = s.particles[s.ptIdx]
        s.ptIdx = (s.ptIdx + 1) % PARTICLE_POOL
        const spread = cfg.isDark ? 0.85 : 0.65
        const tIdx = Math.min(RIBBON_SEGS, pose.moving ? 2 + Math.floor(Math.random() * 5) : 1)
        const src = s.points[tIdx]
        p.x = src.x + (Math.random() - 0.5) * spread
        p.y = (pose.moving ? pose.y + 0.4 + Math.random() * 1.6 : src.y + (Math.random() - 0.5) * 0.8)
        p.z = src.z + (Math.random() - 0.5) * spread
        p.vx = bx * (0.4 + Math.random() * 0.6) + (Math.random() - 0.5) * 0.5
        p.vy = cfg.isDark ? 0.9 + Math.random() * 1.15 : 1.7 + Math.random() * 2.1
        p.vz = bz * (0.4 + Math.random() * 0.6) + (Math.random() - 0.5) * 0.5
        p.maxLife = cfg.particleLife * (0.75 + Math.random() * 0.5)
        p.life = p.maxLife
        p.scale = cfg.isDark ? 0.72 + Math.random() * 0.55 : 0.24 + Math.random() * 0.26
      }
    } else if (s.init) {
      // Hide ribbon off-view when hidden
      for (let i = 0; i <= RIBBON_SEGS; i++) {
        posAttr.setXYZ(i * 2, 0, -900, 0)
        posAttr.setXYZ(i * 2 + 1, 0, -900, 0)
      }
      posAttr.needsUpdate = true
    }

    // Update footprints InstancedMesh
    const fpInst = fpRef.current
    if (fpInst) {
      const fpLifeAttr = resources.fpGeo.getAttribute('aLife') as THREE.InstancedBufferAttribute
      for (let i = 0; i < FOOTPRINT_POOL; i++) {
        const f = s.footprints[i]
        if (f.life > 0) {
          f.life = Math.max(0, f.life - dt)
          const norm = f.life / cfg.footprintLife
          resources.fpLives[i] = norm
          dummy.position.set(f.x, f.y, f.z)
          dummy.rotation.set(-Math.PI / 2, 0, f.facing + Math.PI)
          const sc = 0.92 + (1 - norm) * 0.22
          dummy.scale.set(sc * f.side, sc, 1)
        } else {
          resources.fpLives[i] = 0
          dummy.position.set(0, -900, 0)
          dummy.scale.setScalar(0.001)
        }
        dummy.updateMatrix()
        fpInst.setMatrixAt(i, dummy.matrix)
      }
      fpInst.instanceMatrix.needsUpdate = true
      fpLifeAttr.needsUpdate = true
    }

    // Update billboarded rising particles InstancedMesh
    const ptInst = ptRef.current
    if (ptInst) {
      const ptLifeAttr = resources.ptGeo.getAttribute('aLife') as THREE.InstancedBufferAttribute
      for (let i = 0; i < PARTICLE_POOL; i++) {
        const p = s.particles[i]
        if (p.life > 0) {
          p.life = Math.max(0, p.life - dt)
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.z += p.vz * dt
          if (cfg.isDark) {
            p.vx *= 1 - dt * 1.1
            p.vz *= 1 - dt * 1.1
          }
          const norm = p.life / p.maxLife
          resources.ptLives[i] = norm
          const sc = cfg.isDark
            ? p.scale * (0.75 + (1 - norm) * 1.15)
            : p.scale * (0.35 + norm * 0.85)
          dummy.position.set(p.x, p.y, p.z)
          dummy.quaternion.copy(camera.quaternion)
          dummy.scale.set(sc, sc, sc)
        } else {
          resources.ptLives[i] = 0
          dummy.position.set(0, -900, 0)
          dummy.scale.setScalar(0.001)
        }
        dummy.updateMatrix()
        ptInst.setMatrixAt(i, dummy.matrix)
      }
      ptInst.instanceMatrix.needsUpdate = true
      ptLifeAttr.needsUpdate = true
    }
  })

  return (
    <group>
      <mesh geometry={resources.ribbonGeo} material={resources.ribbonMat} frustumCulled={false} renderOrder={cfg.isDark ? 3 : 5} />
      <instancedMesh
        ref={fpRef}
        args={[resources.fpGeo, resources.footprintMat, FOOTPRINT_POOL]}
        frustumCulled={false}
        renderOrder={2}
      />
      <instancedMesh
        ref={ptRef}
        args={[resources.ptGeo, resources.particleMat, PARTICLE_POOL]}
        frustumCulled={false}
        renderOrder={cfg.isDark ? 4 : 6}
      />
    </group>
  )
}

export function LocalTrailEffect({
  engine,
  id,
  hidden = false,
}: {
  engine: GameEngine
  id?: string | null
  hidden?: boolean
}) {
  const poseRef = useRef<TrailPose>({ x: 0, y: 0, z: 0, facing: 0, moving: false, grounded: true })
  if (!isTrailId(id)) return null
  return (
    <WorldTrailCore
      key={id}
      id={id}
      hidden={hidden}
      getPose={() => {
        const p = poseRef.current
        p.x = engine.pos.x
        p.y = engine.pos.y - PLAYER_HALF.y
        p.z = engine.pos.z
        p.facing = engine.facing
        p.moving = Math.hypot(engine.vel.x, engine.vel.z) > 0.8
        p.grounded = engine.grounded
        return p
      }}
    />
  )
}

export function RemoteTrailEffect({
  id,
  getPose,
}: {
  id?: string | null
  getPose: () => TrailPose
}) {
  if (!isTrailId(id)) return null
  return <WorldTrailCore key={id} id={id} getPose={getPose} />
}

export function PreviewTrailEffect({ id }: { id?: string | null }) {
  if (!isTrailId(id)) return null
  return <PreviewTrailInner key={id} id={id} />
}

function PreviewTrailInner({ id }: { id: TrailId }) {
  const cfg = TRAIL_CONFIGS[id]
  const timeRef = useRef(0)

  const resources = useMemo(() => {
    const segs = 16
    const geo = new THREE.BufferGeometry()
    const verts = new Float32Array((segs + 1) * 2 * 3)
    const uvs = new Float32Array((segs + 1) * 2 * 2)
    const indices: number[] = []
    for (let i = 0; i <= segs; i++) {
      const u = i / segs
      const vi = i * 4
      uvs[vi] = u
      uvs[vi + 1] = 0
      uvs[vi + 2] = u
      uvs[vi + 3] = 1
      if (i < segs) {
        const a = i * 2
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geo.setIndex(indices)

    const fpGeo = new THREE.PlaneGeometry(0.62, 0.96)
    const mats = createTrailMaterials(cfg, id)
    // Static full-life preview footprint material
    const fpPreviewMat = new THREE.MeshBasicMaterial({
      map: getFootprintTexture(id),
      transparent: true,
      depthWrite: false,
      blending: cfg.isDark ? THREE.NormalBlending : THREE.AdditiveBlending,
    })

    return { segs, geo, fpGeo, ribbonMat: mats.ribbonMat, fpPreviewMat }
  }, [cfg, id])

  useEffect(() => {
    return () => {
      resources.geo.dispose()
      resources.fpGeo.dispose()
      resources.ribbonMat.dispose()
      resources.fpPreviewMat.dispose()
    }
  }, [resources])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    timeRef.current += dt
    const t = timeRef.current
    resources.ribbonMat.uniforms.uTime.value = t

    const posAttr = resources.geo.getAttribute('position') as THREE.BufferAttribute
    const halfH = cfg.ribbonHeight * 0.42
    for (let i = 0; i <= resources.segs; i++) {
      const u = i / resources.segs
      const z = -0.65 - u * 3.1
      const x = Math.sin(u * 3.4 - t * 3.2) * 0.42 * u
      const y = 1.6 + u * (cfg.isDark ? 0.5 : 0.35) + Math.cos(u * 4.0 - t * 2.6) * 0.14
      const h = halfH * (1 - u * 0.5)
      posAttr.setXYZ(i * 2, x, y - h, z)
      posAttr.setXYZ(i * 2 + 1, x, y + h, z)
    }
    posAttr.needsUpdate = true
  })

  return (
    <group>
      <mesh geometry={resources.geo} material={resources.ribbonMat} frustumCulled={false} renderOrder={4} />
      <mesh position={[-0.42, -0.05, -0.95]} rotation={[-Math.PI / 2, 0, Math.PI]} geometry={resources.fpGeo} material={resources.fpPreviewMat} />
      <mesh position={[0.42, -0.05, -1.85]} rotation={[-Math.PI / 2, 0, Math.PI]} geometry={resources.fpGeo} material={resources.fpPreviewMat} />
    </group>
  )
}
