'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// Textura suave para bocanadas de humo realistas que se expanden y desvanecen
function createSmokePuffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.clearRect(0, 0, 128, 128)

  // Varios lobulos radiales superpuestos para un aspecto organico y vaporoso
  const blobs = [
    { x: 64, y: 64, r: 54, a: 0.48 },
    { x: 46, y: 58, r: 38, a: 0.34 },
    { x: 82, y: 60, r: 36, a: 0.32 },
    { x: 62, y: 44, r: 34, a: 0.28 },
    { x: 68, y: 80, r: 32, a: 0.26 },
  ]
  for (const b of blobs) {
    const grad = g.createRadialGradient(b.x, b.y, 2, b.x, b.y, b.r)
    grad.addColorStop(0, `rgba(232, 236, 242, ${b.a})`)
    grad.addColorStop(0.45, `rgba(206, 212, 222, ${b.a * 0.58})`)
    grad.addColorStop(1, 'rgba(180, 188, 202, 0)')
    g.fillStyle = grad
    g.beginPath()
    g.arc(b.x, b.y, b.r, 0, Math.PI * 2)
    g.fill()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

// Textura de filtro naranja clasico con motas de corcho sutiles
function createFilterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 64
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.fillStyle = '#d47422'
  g.fillRect(0, 0, 128, 64)

  // Motas oscuras y claras tipo corcho real
  for (let i = 0; i < 140; i++) {
    const x = (i * 53) % 128
    const y = (i * 29) % 64
    const w = 2 + (i % 4)
    const h = 1 + ((i * 7) % 3)
    g.fillStyle = i % 2 === 0 ? 'rgba(155, 72, 16, 0.35)' : 'rgba(245, 182, 110, 0.28)'
    g.fillRect(x, y, w, h)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.needsUpdate = true
  return tex
}

// Textura de papel blanco fino con ligeras lineas de cigarro clasico
function createPaperTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.fillStyle = '#f5f2eb'
  g.fillRect(0, 0, 128, 128)

  g.strokeStyle = 'rgba(205, 198, 186, 0.42)'
  g.lineWidth = 1.5
  for (let y = 6; y < 128; y += 10) {
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(128, y)
    g.stroke()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

// Halo radial naranja para el brillo incandescente de la brasa
function createEmberGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const g = c.getContext('2d') as CanvasRenderingContext2D
  const grad = g.createRadialGradient(32, 32, 1, 32, 32, 30)
  grad.addColorStop(0, 'rgba(255, 220, 120, 1)')
  grad.addColorStop(0.35, 'rgba(255, 95, 20, 0.72)')
  grad.addColorStop(1, 'rgba(255, 40, 0, 0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  const tex = new THREE.CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

const SMOKE_COUNT = 18

interface SmokeSeed {
  offset: number
  speed: number
  swayAmp: number
  swayFreq: number
  driftX: number
  driftZ: number
  baseScale: number
  growScale: number
  phase: number
}

// Posicion de la punta encendida en el espacio del grupo de la cabeza
// (cigarro anclado en la comisura [0.22, -0.26, 0.69] con inclinacion diagonal bad boy)
const MOUTH_ANCHOR: [number, number, number] = [0.22, -0.26, 0.69]
const CIG_ROT: [number, number, number] = [0.22, 0.38, 0]
const CIG_LEN = 0.94

function computeTipLocal(): [number, number, number] {
  const dir = new THREE.Vector3(0, 0, CIG_LEN).applyEuler(new THREE.Euler(CIG_ROT[0], CIG_ROT[1], CIG_ROT[2]))
  return [MOUTH_ANCHOR[0] + dir.x, MOUTH_ANCHOR[1] + dir.y, MOUTH_ANCHOR[2] + dir.z]
}
const TIP_POS = computeTipLocal()

export function BadBoyCigaretteGear() {
  const emberMatRef = useRef<THREE.MeshStandardMaterial>(null)
  const glowSpriteRef = useRef<THREE.Sprite>(null)
  const smokeRefs = useRef<(THREE.Sprite | null)[]>([])
  const phaseOffset = useMemo(() => Math.random() * Math.PI * 2, [])

  const assets = useMemo(() => {
    const filterTex = createFilterTexture()
    const paperTex = createPaperTexture()
    const smokeTex = createSmokePuffTexture()
    const glowTex = createEmberGlowTexture()

    // Geometrias compartidas para un cigarro fino y estilizado
    const filterGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.29, 14)
    const bandGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.022, 14)
    const paperGeo = new THREE.CylinderGeometry(0.043, 0.043, 0.56, 14)
    const ashGeo = new THREE.CylinderGeometry(0.041, 0.043, 0.085, 14)
    const emberGeo = new THREE.SphereGeometry(0.041, 10, 10)

    const filterMat = new THREE.MeshStandardMaterial({
      map: filterTex,
      roughness: 0.78,
      metalness: 0.02,
    })
    const bandMat = new THREE.MeshStandardMaterial({
      color: '#e6b86a',
      roughness: 0.45,
      metalness: 0.35,
    })
    const paperMat = new THREE.MeshStandardMaterial({
      map: paperTex,
      roughness: 0.85,
      metalness: 0.0,
    })
    const ashMat = new THREE.MeshStandardMaterial({
      color: '#6e6966',
      roughness: 0.96,
      metalness: 0.0,
    })
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#ff6e24',
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })

    // Un SpriteMaterial por particula para que cada bocanada se desvanezca independientemente
    const smokeMats = Array.from({ length: SMOKE_COUNT }, () =>
      new THREE.SpriteMaterial({
        map: smokeTex,
        color: '#e7ebf2',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    )

    const seeds: SmokeSeed[] = Array.from({ length: SMOKE_COUNT }, (_, i) => ({
      offset: i / SMOKE_COUNT,
      speed: 0.32 + ((i * 17) % 7) * 0.018,
      swayAmp: 0.08 + ((i * 23) % 10) * 0.014,
      swayFreq: 2.1 + ((i * 13) % 7) * 0.25,
      driftX: 0.22 + (((i * 31) % 11) / 10) * 0.28,
      driftZ: (((i * 19) % 11) / 10 - 0.3) * 0.22,
      baseScale: 0.1 + ((i * 7) % 5) * 0.012,
      growScale: 0.56 + ((i * 11) % 7) * 0.055,
      phase: i * 1.13,
    }))

    return {
      filterTex,
      paperTex,
      smokeTex,
      glowTex,
      filterGeo,
      bandGeo,
      paperGeo,
      ashGeo,
      emberGeo,
      filterMat,
      bandMat,
      paperMat,
      ashMat,
      glowMat,
      smokeMats,
      seeds,
    }
  }, [])

  useEffect(() => {
    return () => {
      assets.filterTex.dispose()
      assets.paperTex.dispose()
      assets.smokeTex.dispose()
      assets.glowTex.dispose()
      assets.filterGeo.dispose()
      assets.bandGeo.dispose()
      assets.paperGeo.dispose()
      assets.ashGeo.dispose()
      assets.emberGeo.dispose()
      assets.filterMat.dispose()
      assets.bandMat.dispose()
      assets.paperMat.dispose()
      assets.ashMat.dispose()
      assets.glowMat.dispose()
      for (const m of assets.smokeMats) m.dispose()
    }
  }, [assets])

  useFrame((state) => {
    const t = state.clock.elapsedTime + phaseOffset

    // Pulso de la brasa encendida como si estuviera dando una calada suave
    const inhale = 0.5 + 0.5 * Math.sin(t * 2.1)
    const flicker = 0.9 + 0.1 * Math.sin(t * 17.3)
    if (emberMatRef.current) {
      emberMatRef.current.emissiveIntensity = (1.35 + inhale * 1.75) * flicker
    }
    if (glowSpriteRef.current) {
      const gs = 0.16 + inhale * 0.09
      glowSpriteRef.current.scale.set(gs, gs, 1)
      assets.glowMat.opacity = (0.55 + inhale * 0.42) * flicker
    }

    // Humo subiendo y esparciendose suavemente desde la punta del cigarro
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const sp = smokeRefs.current[i]
      if (!sp) continue
      const s = assets.seeds[i]
      const life = (t * s.speed + s.offset) % 1.0
      const spread = life * life

      sp.position.set(
        TIP_POS[0] + spread * s.driftX + Math.sin(t * s.swayFreq + s.phase) * s.swayAmp * (0.3 + life),
        TIP_POS[1] + life * 1.38,
        TIP_POS[2] + spread * s.driftZ + Math.cos(t * s.swayFreq * 0.8 + s.phase) * s.swayAmp * 0.65 * life,
      )

      const sc = s.baseScale + Math.pow(life, 0.85) * s.growScale
      sp.scale.set(sc, sc, 1)

      // Fade-in rapido en la punta y dispersion suave al subir
      const fadeIn = Math.min(1, life * 6.5)
      const fadeOut = Math.pow(1 - life, 1.35)
      assets.smokeMats[i].opacity = fadeIn * fadeOut * (0.44 + inhale * 0.12)
    }
  })

  return (
    <group>
      {/* Cigarro fino en diagonal en la comisura de la boca (estilo bad boy) */}
      <group position={MOUTH_ANCHOR} rotation={CIG_ROT}>
        {/* Filtro naranja/corcho por detras (hacia la boca) */}
        <mesh
          geometry={assets.filterGeo}
          material={assets.filterMat}
          position={[0, 0, 0.145]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
        />
        {/* Aro dorado sutil entre el filtro naranja y el papel blanco */}
        <mesh
          geometry={assets.bandGeo}
          material={assets.bandMat}
          position={[0, 0, 0.295]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        {/* Cuerpo blanco fino */}
        <mesh
          geometry={assets.paperGeo}
          material={assets.paperMat}
          position={[0, 0, 0.58]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
        />
        {/* Ceniza en la punta */}
        <mesh
          geometry={assets.ashGeo}
          material={assets.ashMat}
          position={[0, 0, 0.895]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        {/* Brasa naranja-roja pulsante */}
        <mesh geometry={assets.emberGeo} position={[0, 0, 0.935]} scale={[0.96, 0.96, 0.65]}>
          <meshStandardMaterial
            ref={emberMatRef}
            color="#ff5511"
            emissive="#ff3800"
            emissiveIntensity={2.0}
            roughness={0.5}
          />
        </mesh>
      </group>

      {/* Halo de calor en la punta encendida */}
      <sprite ref={glowSpriteRef} material={assets.glowMat} position={TIP_POS} scale={[0.2, 0.2, 1]} />

      {/* Humo ("smoking") esparciendose hacia arriba desde la punta */}
      {assets.seeds.map((_, i) => (
        <sprite
          key={i}
          ref={(el) => {
            smokeRefs.current[i] = el
          }}
          material={assets.smokeMats[i]}
          position={TIP_POS}
        />
      ))}
    </group>
  )
}
