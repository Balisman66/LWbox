'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { GameEngine } from '@/lib/game/engine'
import { loadCachedTexture } from '@/lib/game/glbCache'
import { runWhenIdle } from '@/lib/game/cacheCleanup'

/**
 * Forces strict WebGL2/ANGLE/Metal GPU drivers to actually upload textures, build mipmaps,
 * and finish compiling the vertex/fragment shader pipeline invisibly in a 1x1 offscreen
 * render target BEFORE the user switches weather or rotates the camera toward the Moon.
 */
function gpuWarmObjects(
  gl: THREE.WebGLRenderer,
  objects: THREE.Object3D[],
  textures: THREE.Texture[] = [],
): void {
  let rt: THREE.WebGLRenderTarget | null = null
  const prevTarget = gl.getRenderTarget()
  const prevAutoClear = gl.autoClear
  try {
    for (const tex of textures) gl.initTexture(tex)
    rt = new THREE.WebGLRenderTarget(1, 1)
    const warmScene = new THREE.Scene()
    const warmCam = new THREE.PerspectiveCamera(45, 1, 0.1, 200)
    warmCam.position.set(0, 0, 12)
    warmCam.lookAt(0, 0, 0)
    for (const obj of objects) {
      obj.position.set(0, 0, 0)
      warmScene.add(obj)
    }
    gl.compile(warmScene, warmCam)
    gl.setRenderTarget(rt)
    gl.autoClear = true
    gl.render(warmScene, warmCam)
  } catch {
    // Ignore context loss / unsupported driver quirks
  } finally {
    gl.setRenderTarget(prevTarget)
    gl.autoClear = prevAutoClear
    rt?.dispose()
  }
}

const MOON_ALBEDO_URL = '/roblox/textures/moon-albedo.jpg'
const MOON_BUMP_URL = '/roblox/textures/moon-bump.jpg'

const MOON_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const MOON_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uBump;
  uniform vec3 uSunDir;
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    // Albedo real NASA LROC (sRGB -> lineal aproximado para respuesta natural)
    vec3 albedo = pow(texture2D(uMap, vUv).rgb, vec3(2.2));

    // Perturbacion de relieve real de crateres a partir del mapa de altura lunar
    vec2 texel = vec2(1.0 / 1024.0, 1.0 / 512.0);
    float hC = texture2D(uBump, vUv).r;
    float hR = texture2D(uBump, vUv + vec2(texel.x, 0.0)).r;
    float hU = texture2D(uBump, vUv + vec2(0.0, texel.y)).r;

    vec3 N = normalize(vNormalWorld);
    vec3 up = abs(N.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 T = normalize(cross(up, N));
    vec3 B = normalize(cross(N, T));
    vec3 Nb = normalize(N + T * ((hC - hR) * 14.0) + B * ((hC - hU) * 14.0));

    vec3 L = normalize(uSunDir);
    vec3 V = normalize(cameraPosition - vWorldPos);

    float ndl = max(dot(Nb, L), 0.0);
    float macroNdl = max(dot(N, L), 0.0);
    // Modelo dusty-regolith tipo Lommel-Seeliger para evitar aspecto plastico
    float ndv = max(dot(N, V), 0.05);
    float lommel = ndl / (ndl + ndv * 0.55 + 0.001);
    float shade = mix(macroNdl, lommel, 0.72);
    // Contraste cinematografico real de mares oscuros y tierras altas brillantes
    vec3 sunlit = albedo * vec3(1.16, 1.15, 1.12) * (0.28 + shade * 1.42);
    // Luz cenicienta azulada muy sutil en el borde en sombra (Earthshine)
    vec3 earthshine = albedo * vec3(0.14, 0.22, 0.38) * (1.0 - smoothstep(0.0, 0.5, macroNdl));
    // Brillo atmosferico fino en el limbo
    float rim = pow(1.0 - ndv, 3.0) * (0.22 + 0.55 * macroNdl);
    vec3 col = sunlit + earthshine + vec3(0.68, 0.80, 1.0) * rim * 0.28;

    // Retorno sRGB suave y limpio
    col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
    gl_FragColor = vec4(col, 1.0);
  }
`

function createMoonHaloTexture(): THREE.CanvasTexture {
  const size = 256
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(128, 128, 18, 128, 128, 128)
  g.addColorStop(0.0, 'rgba(235, 244, 255, 0.65)')
  g.addColorStop(0.26, 'rgba(182, 212, 255, 0.30)')
  g.addColorStop(0.55, 'rgba(120, 165, 235, 0.09)')
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export type WeatherMode = 'day' | 'rain' | 'snow' | 'matrix' | 'night'

export const WEATHER_ALERT_PREFIX = '__weather__:'

export function parseWeatherCommandAlert(message: string): WeatherMode | null {
  if (!message.startsWith(WEATHER_ALERT_PREFIX)) return null
  const mode = message.slice(WEATHER_ALERT_PREFIX.length).trim().toLowerCase()
  if (mode === 'day' || mode === 'rain' || mode === 'snow' || mode === 'matrix' || mode === 'night') {
    return mode
  }
  return null
}

const MATRIX_CHARS =
  'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$+-*=%@#<>'

const RAIN_COUNT = 600
const SNOW_COUNT = 460
const STAR_COUNT = 460

const dummy = new THREE.Object3D()

function rand(seed: number): number {
  const x = Math.sin(seed * 91.345 + 47.11) * 43758.5453123
  return x - Math.floor(x)
}

function wrapAround(coord: number, center: number, span: number): number {
  const half = span * 0.5
  let d = (coord - center) % span
  if (d > half) d -= span
  else if (d < -half) d += span
  return center + d
}

const RAIN_SPAN = 96
const RAIN_HEIGHT = 64
const SNOW_SPAN = 96
const SNOW_HEIGHT = 58

function RainEffect({ engine, active }: { engine: GameEngine; active: boolean }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const drops = useMemo(() => {
    const arr: { x: number; y: number; z: number; speed: number; len: number }[] = []
    for (let i = 0; i < RAIN_COUNT; i++) {
      arr.push({
        x: rand(i * 3.1 + 1) * RAIN_SPAN,
        y: rand(i * 7.3 + 2) * RAIN_HEIGHT,
        z: rand(i * 11.7 + 3) * RAIN_SPAN,
        speed: 62 + rand(i * 5.9 + 4) * 30,
        len: 2.1 + rand(i * 2.3 + 5) * 1.9,
      })
    }
    return arr
  }, [])

  const { geo, mat } = useMemo(
    () => ({
      geo: new THREE.BoxGeometry(0.055, 1, 0.055),
      mat: new THREE.MeshBasicMaterial({
        color: '#c8e4ff',
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      }),
    }),
    [],
  )

  const { gl } = useThree()
  useEffect(() => {
    const cancel = runWhenIdle(() => {
      const m = new THREE.InstancedMesh(geo, mat, 1)
      m.setMatrixAt(0, new THREE.Matrix4())
      m.instanceMatrix.needsUpdate = true
      gpuWarmObjects(gl, [m])
      m.dispose()
    }, 800)
    return () => {
      cancel()
      geo.dispose()
      mat.dispose()
    }
  }, [gl, geo, mat])

  useFrame((_, rawDt) => {
    if (!active) return
    const dt = Math.min(rawDt, 0.05)
    const mesh = meshRef.current
    if (!mesh) return
    const px = engine.pos.x
    const py = engine.pos.y
    const pz = engine.pos.z
    const centerY = Math.max(24, py + 14)

    for (let i = 0; i < RAIN_COUNT; i++) {
      const d = drops[i]
      d.y -= d.speed * dt
      if (d.y < 0) d.y += RAIN_HEIGHT
      const wx = wrapAround(d.x, px, RAIN_SPAN)
      const wz = wrapAround(d.z, pz, RAIN_SPAN)
      const wy = wrapAround(d.y, centerY, RAIN_HEIGHT)
      dummy.position.set(wx, wy, wz)
      dummy.rotation.set(0.08, 0, 0.1)
      dummy.scale.set(1, d.len, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={meshRef} args={[geo, mat, RAIN_COUNT]} frustumCulled={false} visible={active} />
}

function SnowEffect({ engine, active }: { engine: GameEngine; active: boolean }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const flakes = useMemo(() => {
    const arr: {
      x: number
      y: number
      z: number
      speed: number
      size: number
      phase: number
      sway: number
    }[] = []
    for (let i = 0; i < SNOW_COUNT; i++) {
      arr.push({
        x: rand(i * 4.3 + 11) * SNOW_SPAN,
        y: rand(i * 8.1 + 12) * SNOW_HEIGHT,
        z: rand(i * 12.9 + 13) * SNOW_SPAN,
        speed: 4.5 + rand(i * 6.7 + 14) * 5.2,
        size: 0.18 + rand(i * 3.7 + 15) * 0.24,
        phase: rand(i * 9.5 + 16) * Math.PI * 2,
        sway: 1.4 + rand(i * 1.9 + 17) * 2.2,
      })
    }
    return arr
  }, [])

  const { geo, mat } = useMemo(
    () => ({
      geo: new THREE.IcosahedronGeometry(0.5, 0),
      mat: new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      }),
    }),
    [],
  )

  const { gl } = useThree()
  useEffect(() => {
    const cancel = runWhenIdle(() => {
      const m = new THREE.InstancedMesh(geo, mat, 1)
      m.setMatrixAt(0, new THREE.Matrix4())
      m.instanceMatrix.needsUpdate = true
      gpuWarmObjects(gl, [m])
      m.dispose()
    }, 900)
    return () => {
      cancel()
      geo.dispose()
      mat.dispose()
    }
  }, [gl, geo, mat])

  useFrame((_, rawDt) => {
    if (!active) return
    const dt = Math.min(rawDt, 0.05)
    const mesh = meshRef.current
    if (!mesh) return
    const px = engine.pos.x
    const py = engine.pos.y
    const pz = engine.pos.z
    const clock = engine.clock
    const centerY = Math.max(22, py + 12)

    for (let i = 0; i < SNOW_COUNT; i++) {
      const f = flakes[i]
      f.y -= f.speed * dt
      if (f.y < 0) f.y += SNOW_HEIGHT
      const swayX = Math.sin(clock * 1.15 + f.phase) * f.sway
      const swayZ = Math.cos(clock * 0.85 + f.phase * 1.3) * f.sway
      const wx = wrapAround(f.x + swayX, px, SNOW_SPAN)
      const wz = wrapAround(f.z + swayZ, pz, SNOW_SPAN)
      const wy = wrapAround(f.y, centerY, SNOW_HEIGHT)
      dummy.position.set(wx, wy, wz)
      dummy.rotation.set(clock * 0.7 + f.phase, clock * 0.9, 0)
      dummy.scale.setScalar(f.size)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={meshRef} args={[geo, mat, SNOW_COUNT]} frustumCulled={false} visible={active} />
}

function NightSky({ active }: { active: boolean }) {
  const { gl } = useThree()
  const starsMatRef = useRef<THREE.PointsMaterial>(null)
  const [moonTex, setMoonTex] = useState<[THREE.Texture, THREE.Texture] | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([loadCachedTexture(MOON_ALBEDO_URL), loadCachedTexture(MOON_BUMP_URL)])
      .then(([albedo, bump]) => {
        if (!cancelled) setMoonTex([albedo, bump])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const starsGeo = useMemo(() => {
    const positions = new Float32Array(STAR_COUNT * 3)
    for (let i = 0; i < STAR_COUNT; i++) {
      const theta = rand(i * 5.1 + 21) * Math.PI * 2
      const phi = Math.acos(0.12 + rand(i * 7.9 + 22) * 0.88)
      const r = 340 + rand(i * 3.3 + 23) * 120
      positions[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.cos(phi)
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return geo
  }, [])

  const moonAssets = useMemo(() => {
    if (!moonTex) return null
    const [albedo, bump] = moonTex
    albedo.wrapS = THREE.RepeatWrapping
    albedo.wrapT = THREE.ClampToEdgeWrapping
    albedo.colorSpace = THREE.NoColorSpace // El shader hace pow(2.2) exacto
    albedo.anisotropy = 4
    albedo.needsUpdate = true

    bump.wrapS = THREE.RepeatWrapping
    bump.wrapT = THREE.ClampToEdgeWrapping
    bump.colorSpace = THREE.NoColorSpace
    bump.anisotropy = 4
    bump.needsUpdate = true

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: albedo },
        uBump: { value: bump },
        // Luz solar lateral suave para resaltar crateres reales en relieve 3D
        uSunDir: { value: new THREE.Vector3(0.55, 0.35, 0.76).normalize() },
      },
      vertexShader: MOON_VERT,
      fragmentShader: MOON_FRAG,
      fog: false,
    })

    const haloTex = createMoonHaloTexture()
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })

    const geo = new THREE.SphereGeometry(22.5, 48, 48)
    return { mat, haloTex, haloMat, geo }
  }, [moonTex])

  useEffect(() => {
    return () => {
      starsGeo.dispose()
    }
  }, [starsGeo])

  useEffect(() => {
    if (!moonAssets || !moonTex) return
    const [albedo, bump] = moonTex
    // Pre-sube albedo/bump NASA LROC y compila el shader lunar + corona en un frame invisible 1x1
    // para que girar la camara hacia la luna por primera vez tenga 0ms de tiron.
    const cancel = runWhenIdle(() => {
      const warmMoon = new THREE.Mesh(moonAssets.geo, moonAssets.mat)
      warmMoon.scale.setScalar(0.15)
      const warmHalo = new THREE.Sprite(moonAssets.haloMat)
      warmHalo.scale.set(4, 4, 1)
      const warmStarsMat = new THREE.PointsMaterial({
        color: '#e2eeff',
        size: 2.8,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        fog: false,
      })
      const warmStars = new THREE.Points(starsGeo, warmStarsMat)
      gpuWarmObjects(gl, [warmMoon, warmHalo, warmStars], [albedo, bump, moonAssets.haloTex])
      warmStarsMat.dispose()
    }, 600)
    return () => {
      cancel()
      moonAssets.mat.dispose()
      moonAssets.haloTex.dispose()
      moonAssets.haloMat.dispose()
      moonAssets.geo.dispose()
    }
  }, [gl, moonAssets, moonTex, starsGeo])

  useFrame((state) => {
    if (!active) return
    if (starsMatRef.current) {
      starsMatRef.current.opacity = 0.78 + Math.sin(state.clock.elapsedTime * 1.8) * 0.18
    }
  })

  return (
    <group visible={active}>
      <points geometry={starsGeo} frustumCulled={false}>
        <pointsMaterial
          ref={starsMatRef}
          color="#e2eeff"
          size={2.8}
          sizeAttenuation
          transparent
          opacity={0.9}
          depthWrite={false}
          fog={false}
        />
      </points>
      {/* Luna hiperrealista fija en el cielo mundial (NASA LROC + relieve de crateres + corona atmosferica) */}
      {moonAssets && (
        <group position={[-135, 165, -210]}>
          <mesh geometry={moonAssets.geo} material={moonAssets.mat} rotation={[0.12, -1.42, 0.08]} />
          <sprite material={moonAssets.haloMat} scale={[88, 88, 1]} />
        </group>
      )}
    </group>
  )
}

function MatrixRainEffect({ active }: { active: boolean }) {
  const accumRef = useRef(0)

  const state = useMemo(() => {
    // 768x768 ofrece la misma nitidez en los cilindros con 44% menos relleno de pixeles
    // y el sembrado inicial corre por bloques asincronos para evitar tirones en /matrix.
    const size = 768
    const fontSize = 14
    const cols = Math.floor(size / fontSize)
    const rows = size / fontSize
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, size, size)

    const drops = Array.from({ length: cols }, (_, i) => Math.floor(rand(i * 4.7 + 31) * rows))
    const speeds = Array.from({ length: cols }, (_, i) => 0.65 + rand(i * 9.3 + 32) * 1.2)
    const lastChars = Array.from({ length: cols }, () => '0')

    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.minFilter = THREE.LinearFilter
    texture.magFilter = THREE.LinearFilter

    // Sembrado rapido minimo de 6 pasos para arranque instantaneo; el resto se calienta en background
    ctx.font = `bold ${fontSize}px monospace`
    ctx.textBaseline = 'top'
    for (let step = 0; step < 6; step++) {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = 'rgba(0,0,0,0.12)'
      ctx.fillRect(0, 0, size, size)
      ctx.globalCompositeOperation = 'source-over'
      for (let c = 0; c < cols; c++) {
        const yPx = (Math.floor(drops[c]) % Math.floor(rows)) * fontSize
        ctx.fillStyle = '#00ff41'
        ctx.fillText(lastChars[c], c * fontSize, (yPx - fontSize + size) % size)
        const ch = MATRIX_CHARS[Math.floor(Math.random() * MATRIX_CHARS.length)]
        lastChars[c] = ch
        ctx.fillStyle = '#dcffe6'
        ctx.fillText(ch, c * fontSize, yPx)
        drops[c] += speeds[c]
        if (yPx > size - fontSize && Math.random() > 0.9) drops[c] = 0
      }
    }
    texture.needsUpdate = true

    const matNear = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    })
    const matMid = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    })
    const matFar = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    })

    const scaleUv = (g: THREE.CylinderGeometry, rx: number, ry: number) => {
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry)
      }
      uv.needsUpdate = true
      return g
    }

    const cylNear = scaleUv(new THREE.CylinderGeometry(52, 52, 140, 28, 1, true), 2, 2)
    const cylMid = scaleUv(new THREE.CylinderGeometry(112, 112, 170, 32, 1, true), 4, 2)
    const cylFar = scaleUv(new THREE.CylinderGeometry(190, 190, 210, 36, 1, true), 7, 3)

    return {
      size,
      fontSize,
      cols,
      rows: Math.floor(rows),
      ctx,
      drops,
      speeds,
      lastChars,
      texture,
      matNear,
      matMid,
      matFar,
      cylNear,
      cylMid,
      cylFar,
    }
  }, [])

  const { gl } = useThree()
  // Calentamiento asincrono en tandas cortas + pre-compilacion GPU invisible 1x1
  useEffect(() => {
    let cancelled = false
    let rafId = 0
    let remaining = 22
    let gpuWarmed = false
    const warmChunk = () => {
      if (cancelled || remaining <= 0) return
      const { size, fontSize, cols, rows, ctx, drops, speeds, lastChars, texture } = state
      const batch = Math.min(4, remaining)
      ctx.font = `bold ${fontSize}px monospace`
      ctx.textBaseline = 'top'
      for (let s = 0; s < batch; s++) {
        ctx.globalCompositeOperation = 'destination-out'
        ctx.fillStyle = 'rgba(0,0,0,0.11)'
        ctx.fillRect(0, 0, size, size)
        ctx.globalCompositeOperation = 'source-over'
        for (let c = 0; c < cols; c++) {
          const yPx = (Math.floor(drops[c]) % rows) * fontSize
          ctx.fillStyle = '#00ff41'
          ctx.fillText(lastChars[c], c * fontSize, (yPx - fontSize + size) % size)
          const ch = MATRIX_CHARS[Math.floor(Math.random() * MATRIX_CHARS.length)]
          lastChars[c] = ch
          ctx.fillStyle = '#dcffe6'
          ctx.fillText(ch, c * fontSize, yPx)
          drops[c] += speeds[c]
          if (yPx > size - fontSize && Math.random() > 0.9) drops[c] = 0
        }
      }
      remaining -= batch
      texture.needsUpdate = true
      if (!gpuWarmed && remaining <= 10) {
        gpuWarmed = true
        const wNear = new THREE.Mesh(state.cylNear, state.matNear)
        const wMid = new THREE.Mesh(state.cylMid, state.matMid)
        const wFar = new THREE.Mesh(state.cylFar, state.matFar)
        wNear.scale.setScalar(0.04)
        wMid.scale.setScalar(0.025)
        wFar.scale.setScalar(0.015)
        gpuWarmObjects(gl, [wNear, wMid, wFar], [state.texture])
      }
      if (remaining > 0) rafId = window.requestAnimationFrame(warmChunk)
    }
    rafId = window.requestAnimationFrame(warmChunk)
    return () => {
      cancelled = true
      window.cancelAnimationFrame(rafId)
      state.texture.dispose()
      state.matNear.dispose()
      state.matMid.dispose()
      state.matFar.dispose()
      state.cylNear.dispose()
      state.cylMid.dispose()
      state.cylFar.dispose()
    }
  }, [gl, state])

  useFrame((_, rawDt) => {
    if (!active) return
    const dt = Math.min(rawDt, 0.05)

    accumRef.current += dt
    if (accumRef.current < 0.066) return
    accumRef.current = 0

    const { size, fontSize, cols, rows, ctx, drops, speeds, lastChars, texture } = state

    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)'
    ctx.fillRect(0, 0, size, size)

    ctx.globalCompositeOperation = 'source-over'
    ctx.font = `bold ${fontSize}px monospace`
    ctx.textBaseline = 'top'

    for (let c = 0; c < cols; c++) {
      const yIdx = drops[c] % rows
      const yPx = Math.floor(yIdx) * fontSize
      const prevY = (Math.floor(yIdx - 1 + rows) % rows) * fontSize

      const trailChar =
        Math.random() > 0.7 ? MATRIX_CHARS[Math.floor(Math.random() * MATRIX_CHARS.length)] : lastChars[c]
      ctx.fillStyle = Math.random() > 0.85 ? '#4ade80' : '#00e639'
      ctx.fillText(trailChar, c * fontSize, prevY)

      if (Math.random() > 0.72) {
        const mutY = Math.floor(Math.random() * rows) * fontSize
        const mutChar = MATRIX_CHARS[Math.floor(Math.random() * MATRIX_CHARS.length)]
        ctx.fillStyle = '#00c933'
        ctx.fillText(mutChar, c * fontSize, mutY)
      }

      const ch = MATRIX_CHARS[Math.floor(Math.random() * MATRIX_CHARS.length)]
      lastChars[c] = ch
      ctx.fillStyle = '#ecfff0'
      ctx.fillText(ch, c * fontSize, yPx)

      drops[c] += speeds[c]
      if (yIdx > rows - 1 && Math.random() > 0.86) {
        drops[c] = 0
        speeds[c] = 0.6 + Math.random() * 1.2
      }
    }

    texture.needsUpdate = true
  })

  return (
    <group visible={active}>
      <mesh geometry={state.cylNear} material={state.matNear} position={[0, 58, 38]} frustumCulled={false} />
      <mesh
        geometry={state.cylMid}
        material={state.matMid}
        position={[0, 70, 66]}
        rotation={[0, 1.1, 0]}
        frustumCulled={false}
      />
      <mesh
        geometry={state.cylFar}
        material={state.matFar}
        position={[0, 82, 42]}
        rotation={[0, 2.3, 0]}
        frustumCulled={false}
      />
    </group>
  )
}

export function WeatherSystem({
  engine,
  mode,
  daySky,
  hemiRef,
  dirLightRef,
}: {
  engine: GameEngine
  mode: WeatherMode
  daySky: THREE.Texture
  hemiRef: React.RefObject<THREE.HemisphereLight | null>
  dirLightRef: React.RefObject<THREE.DirectionalLight | null>
}) {
  const { scene } = useThree()

  // Pre-calentar cada clima UNA sola vez en segundo plano (idle) y reutilizar con visible={...}
  // Asi /rain, /snow, /matrix, /night y /day cambian en < 1ms sin congelamientos.
  const [seenModes, setSeenModes] = useState<Record<string, boolean>>(() => ({
    rain: mode === 'rain',
    snow: mode === 'snow',
    matrix: mode === 'matrix',
    night: mode === 'night',
  }))

  useEffect(() => {
    if (mode !== 'day' && !seenModes[mode]) {
      setSeenModes((prev) => ({ ...prev, [mode]: true }))
    }
  }, [mode, seenModes])

  useEffect(() => {
    // Primero precalentamos 'night' (texturas NASA LROC + shader lunar) para eliminar tirones al mirar la luna
    const order = ['night', 'rain', 'snow', 'matrix'] as const
    let idx = 0
    let cancelIdle: (() => void) | null = null
    let timer = 0

    const warmNext = () => {
      if (idx >= order.length) return
      const key = order[idx++]
      cancelIdle = runWhenIdle(() => {
        setSeenModes((prev) => (prev[key] ? prev : { ...prev, [key]: true }))
        timer = window.setTimeout(warmNext, 320)
      }, 1000)
    }

    timer = window.setTimeout(warmNext, 850)
    return () => {
      window.clearTimeout(timer)
      if (cancelIdle) cancelIdle()
    }
  }, [])

  const colorTargets = useMemo(
    () => ({
      rainBg: new THREE.Color('#4a5f75'),
      snowBg: new THREE.Color('#b4cde0'),
      matrixBg: new THREE.Color('#020a04'),
      nightBg: new THREE.Color('#050c1d'),
      dayFog: new THREE.Color('#c8e6f3'),
      rainFog: new THREE.Color('#5a7086'),
      snowFog: new THREE.Color('#c8dce9'),
      matrixFog: new THREE.Color('#031508'),
      nightFog: new THREE.Color('#0b1730'),
    }),
    [],
  )

  useEffect(() => {
    const hemi = hemiRef.current
    const dl = dirLightRef.current

    // CRITICO: mantener SIEMPRE scene.environment = daySky y ajustar solo environmentIntensity.
    // Cambiar scene.environment entre textura y null obliga a Three.js a recompilar TODOS los shaders
    // de la escena, provocando un congelamiento de varios segundos en /matrix y /night.
    if (scene.environment !== daySky) {
      scene.environment = daySky
    }

    const applyFog = (color: THREE.Color, near: number, far: number) => {
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(color)
        scene.fog.near = near
        scene.fog.far = far
      } else {
        scene.fog = new THREE.Fog(color.clone(), near, far)
      }
    }

    if (mode === 'day') {
      scene.background = daySky
      scene.environmentIntensity = 0.9
      applyFog(colorTargets.dayFog, 165, 520)
      if (hemi) {
        hemi.color.set('#eaf6ff')
        hemi.groundColor.set('#7d8f74')
        hemi.intensity = 0.72
      }
      if (dl) {
        dl.color.set('#fff2d8')
        dl.intensity = 2.15
      }
      return
    }

    if (mode === 'rain') {
      scene.background = colorTargets.rainBg
      scene.environmentIntensity = 0.35
      applyFog(colorTargets.rainFog, 65, 290)
      if (hemi) {
        hemi.color.set('#9ab4cc')
        hemi.groundColor.set('#44535c')
        hemi.intensity = 0.56
      }
      if (dl) {
        dl.color.set('#cfe2f5')
        dl.intensity = 0.95
      }
      return
    }

    if (mode === 'snow') {
      scene.background = colorTargets.snowBg
      scene.environmentIntensity = 0.65
      applyFog(colorTargets.snowFog, 70, 300)
      if (hemi) {
        hemi.color.set('#f0f7ff')
        hemi.groundColor.set('#9cb2c4')
        hemi.intensity = 0.82
      }
      if (dl) {
        dl.color.set('#eef6ff')
        dl.intensity = 1.35
      }
      return
    }

    if (mode === 'matrix') {
      scene.background = colorTargets.matrixBg
      scene.environmentIntensity = 0.08
      applyFog(colorTargets.matrixFog, 55, 260)
      if (hemi) {
        hemi.color.set('#4ade80')
        hemi.groundColor.set('#052e16')
        hemi.intensity = 0.55
      }
      if (dl) {
        dl.color.set('#86efac')
        dl.intensity = 1.15
      }
      return
    }

    // night
    scene.background = colorTargets.nightBg
    scene.environmentIntensity = 0.06
    applyFog(colorTargets.nightFog, 80, 320)
    if (hemi) {
      hemi.color.set('#385794')
      hemi.groundColor.set('#0f1b33')
      hemi.intensity = 0.42
    }
    if (dl) {
      dl.color.set('#a8c7ff')
      dl.intensity = 0.85
    }
  }, [mode, scene, daySky, hemiRef, dirLightRef, colorTargets])

  return (
    <>
      {seenModes.rain && <RainEffect engine={engine} active={mode === 'rain'} />}
      {seenModes.snow && <SnowEffect engine={engine} active={mode === 'snow'} />}
      {seenModes.matrix && <MatrixRainEffect active={mode === 'matrix'} />}
      {seenModes.night && <NightSky active={mode === 'night'} />}
    </>
  )
}
