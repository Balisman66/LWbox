'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { GameEngine } from '@/lib/game/engine'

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

function RainEffect({ engine, active }: { engine: GameEngine; active: boolean }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const drops = useMemo(() => {
    const arr: { ox: number; y: number; oz: number; speed: number; len: number }[] = []
    for (let i = 0; i < RAIN_COUNT; i++) {
      arr.push({
        ox: (rand(i * 3.1 + 1) - 0.5) * 92,
        y: rand(i * 7.3 + 2) * 56,
        oz: (rand(i * 11.7 + 3) - 0.5) * 92,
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

  useEffect(() => {
    return () => {
      geo.dispose()
      mat.dispose()
    }
  }, [geo, mat])

  useFrame((_, rawDt) => {
    if (!active) return
    const dt = Math.min(rawDt, 0.05)
    const mesh = meshRef.current
    if (!mesh) return
    const px = engine.pos.x
    const py = engine.pos.y
    const pz = engine.pos.z
    const baseY = Math.max(-4, py - 10)

    for (let i = 0; i < RAIN_COUNT; i++) {
      const d = drops[i]
      d.y -= d.speed * dt
      if (d.y < -8) d.y += 64
      dummy.position.set(px + d.ox, baseY + d.y, pz + d.oz)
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
      ox: number
      y: number
      oz: number
      speed: number
      size: number
      phase: number
      sway: number
    }[] = []
    for (let i = 0; i < SNOW_COUNT; i++) {
      arr.push({
        ox: (rand(i * 4.3 + 11) - 0.5) * 90,
        y: rand(i * 8.1 + 12) * 52,
        oz: (rand(i * 12.9 + 13) - 0.5) * 90,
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

  useEffect(() => {
    return () => {
      geo.dispose()
      mat.dispose()
    }
  }, [geo, mat])

  useFrame((_, rawDt) => {
    if (!active) return
    const dt = Math.min(rawDt, 0.05)
    const mesh = meshRef.current
    if (!mesh) return
    const px = engine.pos.x
    const py = engine.pos.y
    const pz = engine.pos.z
    const clock = engine.clock
    const baseY = Math.max(-4, py - 8)

    for (let i = 0; i < SNOW_COUNT; i++) {
      const f = flakes[i]
      f.y -= f.speed * dt
      if (f.y < -6) f.y += 58
      const wx = Math.sin(clock * 1.15 + f.phase) * f.sway
      const wz = Math.cos(clock * 0.85 + f.phase * 1.3) * f.sway
      dummy.position.set(px + f.ox + wx, baseY + f.y, pz + f.oz + wz)
      dummy.rotation.set(clock * 0.7 + f.phase, clock * 0.9, 0)
      dummy.scale.setScalar(f.size)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={meshRef} args={[geo, mat, SNOW_COUNT]} frustumCulled={false} visible={active} />
}

function NightSky({ engine, active }: { engine: GameEngine; active: boolean }) {
  const groupRef = useRef<THREE.Group>(null)
  const starsMatRef = useRef<THREE.PointsMaterial>(null)

  const starsGeo = useMemo(() => {
    const positions = new Float32Array(STAR_COUNT * 3)
    for (let i = 0; i < STAR_COUNT; i++) {
      const theta = rand(i * 5.1 + 21) * Math.PI * 2
      const phi = Math.acos(0.12 + rand(i * 7.9 + 22) * 0.88)
      const r = 210 + rand(i * 3.3 + 23) * 80
      positions[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.cos(phi)
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return geo
  }, [])

  useEffect(() => {
    return () => {
      starsGeo.dispose()
    }
  }, [starsGeo])

  useFrame((state) => {
    if (!active) return
    if (groupRef.current) {
      groupRef.current.position.set(engine.pos.x, Math.max(0, engine.pos.y * 0.15), engine.pos.z)
    }
    if (starsMatRef.current) {
      starsMatRef.current.opacity = 0.78 + Math.sin(state.clock.elapsedTime * 1.8) * 0.18
    }
  })

  return (
    <group ref={groupRef} visible={active}>
      <points geometry={starsGeo} frustumCulled={false}>
        <pointsMaterial
          ref={starsMatRef}
          color="#e2eeff"
          size={2.2}
          sizeAttenuation
          transparent
          opacity={0.9}
          depthWrite={false}
        />
      </points>
      {/* Glowing full moon */}
      <mesh position={[-95, 132, -165]}>
        <sphereGeometry args={[14, 20, 20]} />
        <meshBasicMaterial color="#f5f8ff" fog={false} />
      </mesh>
      <mesh position={[-95, 132, -165]}>
        <sphereGeometry args={[21, 16, 16]} />
        <meshBasicMaterial color="#9ec5ff" transparent opacity={0.14} depthWrite={false} fog={false} />
      </mesh>
    </group>
  )
}

function MatrixRainEffect({ engine, active }: { engine: GameEngine; active: boolean }) {
  const groupRef = useRef<THREE.Group>(null)
  const accumRef = useRef(0)

  const state = useMemo(() => {
    // 512x512 en lugar de 1024x1024: 4x mas rapido en CPU y subida GPU en movil/iOS
    const size = 512
    const fontSize = 14
    const cols = Math.floor(size / fontSize)
    const rows = size / fontSize
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, size, size)

    const drops = Array.from({ length: cols }, (_, i) => Math.floor(rand(i * 4.7 + 31) * rows))
    const speeds = Array.from({ length: cols }, (_, i) => 0.65 + rand(i * 9.3 + 32) * 1.15)
    const lastChars = Array.from({ length: cols }, () => '0')

    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.minFilter = THREE.LinearFilter
    texture.magFilter = THREE.LinearFilter

    // Pre-siembra rapida para arrancar vivo desde el frame 1 sin trabar
    ctx.font = `bold ${fontSize}px monospace`
    ctx.textBaseline = 'top'
    for (let step = 0; step < 18; step++) {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = 'rgba(0,0,0,0.11)'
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

    const cylNear = new THREE.CylinderGeometry(24, 24, 72, 24, 1, true)
    const cylMid = new THREE.CylinderGeometry(52, 52, 108, 28, 1, true)
    const cylFar = new THREE.CylinderGeometry(108, 108, 165, 32, 1, true)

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

  useEffect(() => {
    return () => {
      state.texture.dispose()
      state.matNear.dispose()
      state.matMid.dispose()
      state.matFar.dispose()
      state.cylNear.dispose()
      state.cylMid.dispose()
      state.cylFar.dispose()
    }
  }, [state])

  useFrame((_, rawDt) => {
    if (!active) return
    const dt = Math.min(rawDt, 0.05)
    if (groupRef.current) {
      groupRef.current.position.set(engine.pos.x, engine.pos.y + 12, engine.pos.z)
    }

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
    <group ref={groupRef} visible={active}>
      <mesh geometry={state.cylNear} material={state.matNear} frustumCulled={false} />
      <mesh geometry={state.cylMid} material={state.matMid} rotation={[0, 1.1, 0]} frustumCulled={false} />
      <mesh geometry={state.cylFar} material={state.matFar} rotation={[0, 2.3, 0]} frustumCulled={false} />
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

  // Montar perezosamente cada efecto una sola vez y reutilizarlo con visible={...}
  // Evita recomputar buffers y texturas canvas cada vez que el jugador cambia de clima.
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
      {seenModes.matrix && <MatrixRainEffect engine={engine} active={mode === 'matrix'} />}
      {seenModes.night && <NightSky engine={engine} active={mode === 'night'} />}
    </>
  )
}
