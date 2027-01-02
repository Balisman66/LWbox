'use client'

import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { EquippedGear } from '@/lib/shop/catalog'
import { CollarEnigmaGear } from './CollarEnigmaGear'
import { WingsEtherealGear } from './WingsEtherealGear'
import { BloodGlyphGear } from './BloodGlyphGear'
import { RedHorns666Gear } from './RedHorns666Gear'
import { RedHorns666V2Gear } from './RedHorns666V2Gear'
import { CelestialHalo777Gear } from './CelestialHalo777Gear'
import { BadBoyCigaretteGear } from './BadBoyCigaretteGear'

// Shared primitive geometries (reused across local avatar, remote players, and shop preview)
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cone: new THREE.ConeGeometry(0.5, 1, 6),
  torus: new THREE.TorusGeometry(0.5, 0.12, 8, 18),
  halfTorus: new THREE.TorusGeometry(0.5, 0.1, 8, 16, Math.PI),
  sphere: new THREE.SphereGeometry(0.5, 12, 10),
}

function mat(
  color: string,
  opts: { roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number; transparent?: boolean; opacity?: number } = {},
) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.55,
    metalness: opts.metalness ?? 0.08,
    emissive: opts.emissive ?? '#000000',
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  })
}

/* ============================= WINGS (animated) ============================= */

export function WingsGear({ id }: { id?: string }) {
  if (id === 'wings-ethereal') {
    return <WingsEtherealGear />
  }
  return <ProceduralWingsGear id={id} />
}

function ProceduralWingsGear({ id }: { id?: string }) {
  const leftRef = useRef<THREE.Group>(null)
  const rightRef = useRef<THREE.Group>(null)

  const mats = useMemo(() => {
    if (id === 'wings-fallen-angel') {
      return {
        primary: mat('#12131a', { roughness: 0.72 }),
        secondary: mat('#252738', { roughness: 0.55 }),
        accent: mat('#6366f1', { emissive: '#312e81', emissiveIntensity: 0.35, roughness: 0.35 }),
      }
    }
    if (id === 'wings-bat-demon') {
      return {
        primary: mat('#1a0f1f', { roughness: 0.65 }),
        secondary: mat('#4c1d95', { roughness: 0.48, transparent: true, opacity: 0.92 }),
        accent: mat('#e11d48', { emissive: '#9f1239', emissiveIntensity: 0.3, roughness: 0.35 }),
      }
    }
    return {
      primary: mat('#0f172a', { metalness: 0.65, roughness: 0.25 }),
      secondary: mat('#22d3ee', { emissive: '#06b6d4', emissiveIntensity: 0.95, transparent: true, opacity: 0.85, roughness: 0.15 }),
      accent: mat('#a855f7', { emissive: '#9333ea', emissiveIntensity: 0.85, roughness: 0.2 }),
    }
  }, [id])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    // 0 -> swept all the way back behind torso (-1.15 rad), 1 -> swept forward to shoulder line (+0.12 rad)
    const wave = (Math.sin(t * 3.1) + 1) * 0.5
    const leftAngle = -1.15 + wave * 1.27
    if (leftRef.current) leftRef.current.rotation.y = leftAngle
    if (rightRef.current) rightRef.current.rotation.y = -leftAngle
  })

  if (!id) return null

  const renderSide = (dir: 1 | -1) => {
    if (id === 'wings-cyber-neon') {
      return (
        <group>
          <mesh geometry={G.box} material={mats.primary} position={[dir * 0.35, 0.25, 0]} scale={[0.7, 0.18, 0.14]} rotation={[0, 0, dir * 0.3]} castShadow />
          {[0, 1, 2, 3].map((i) => (
            <group key={i} position={[dir * (0.65 + i * 0.44), 0.55 - i * 0.22, -0.05]} rotation={[0, 0, dir * (0.35 - i * 0.24)]}>
              <mesh geometry={G.box} material={i % 2 === 0 ? mats.secondary : mats.accent} scale={[1.15 - i * 0.12, 0.2, 0.06]} />
              <mesh geometry={G.box} material={mats.primary} position={[-dir * 0.45, 0, 0]} scale={[0.25, 0.26, 0.1]} />
            </group>
          ))}
        </group>
      )
    }

    if (id === 'wings-bat-demon') {
      return (
        <group>
          {/* Upper bone spine */}
          <mesh geometry={G.box} material={mats.accent} position={[dir * 0.72, 0.68, 0]} rotation={[0, 0, dir * 0.55]} scale={[1.55, 0.16, 0.14]} castShadow />
          <mesh geometry={G.box} material={mats.accent} position={[dir * 1.75, 0.62, 0]} rotation={[0, 0, -dir * 0.42]} scale={[1.15, 0.13, 0.12]} castShadow />
          {/* Membrane panels */}
          <mesh geometry={G.box} material={mats.secondary} position={[dir * 0.85, 0.18, -0.03]} rotation={[0, 0, dir * 0.18]} scale={[1.25, 1.05, 0.05]} castShadow />
          <mesh geometry={G.box} material={mats.primary} position={[dir * 1.65, -0.05, -0.04]} rotation={[0, 0, -dir * 0.22]} scale={[1.05, 1.12, 0.05]} castShadow />
          {/* Wing claw tip */}
          <mesh geometry={G.cone} material={mats.accent} position={[dir * 1.32, 1.12, 0]} rotation={[0, 0, -dir * 0.3]} scale={[0.18, 0.4, 0.18]} />
        </group>
      )
    }

    // wings-fallen-angel (layered feathers)
    return (
      <group>
        <mesh geometry={G.box} material={mats.secondary} position={[dir * 0.45, 0.5, 0]} rotation={[0, 0, dir * 0.52]} scale={[0.95, 0.22, 0.14]} castShadow />
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh
            key={i}
            geometry={G.box}
            material={i === 0 ? mats.accent : i % 2 === 0 ? mats.primary : mats.secondary}
            position={[dir * (0.65 + i * 0.38), 0.72 - i * 0.28, -0.02 * i]}
            rotation={[0, 0, dir * (0.38 - i * 0.19)]}
            scale={[1.45 - i * 0.12, 0.36 - i * 0.03, 0.09]}
            castShadow
          />
        ))}
      </group>
    )
  }

  return (
    <group position={[0, 0.36, -0.78]}>
      {/* Central harness mount clear of the back */}
      <mesh geometry={G.box} material={mats.primary} scale={[0.56, 0.48, 0.22]} castShadow />
      <group ref={leftRef} position={[-0.28, 0.1, -0.14]}>
        <group position={[-0.08, 0, 0]}>{renderSide(-1)}</group>
      </group>
      <group ref={rightRef} position={[0.28, 0.1, -0.14]}>
        <group position={[0.08, 0, 0]}>{renderSide(1)}</group>
      </group>
    </group>
  )
}

/* ============================= BACKPACKS ============================= */

export function BackpackGear({ id }: { id?: string }) {
  const mats = useMemo(() => {
    if (id === 'backpack-tactical') {
      return {
        body: mat('#364134', { roughness: 0.78 }),
        trim: mat('#1c1f1c', { roughness: 0.65 }),
        metal: mat('#9ca3af', { metalness: 0.85, roughness: 0.25 }),
      }
    }
    if (id === 'backpack-coffin') {
      return {
        body: mat('#141319', { roughness: 0.52 }),
        trim: mat('#d1d5db', { metalness: 0.85, roughness: 0.22 }),
        metal: mat('#a855f7', { emissive: '#6b21a8', emissiveIntensity: 0.35, roughness: 0.3 }),
      }
    }
    return {
      body: mat('#1e1b2e', { roughness: 0.62 }),
      trim: mat('#a855f7', { roughness: 0.35 }),
      metal: mat('#22d3ee', { emissive: '#0891b2', emissiveIntensity: 0.55, roughness: 0.2 }),
    }
  }, [id])

  if (!id) return null

  if (id === 'backpack-coffin') {
    return (
      <group position={[0, 0.05, -0.78]}>
        <mesh geometry={G.box} material={mats.body} position={[0, 0.28, 0]} scale={[1.18, 0.68, 0.5]} castShadow />
        <mesh geometry={G.box} material={mats.body} position={[0, -0.35, 0]} scale={[0.92, 0.72, 0.48]} castShadow />
        <mesh geometry={G.box} material={mats.body} position={[0, 0.72, 0]} scale={[0.76, 0.26, 0.48]} castShadow />
        {/* Silver cross */}
        <mesh geometry={G.box} material={mats.trim} position={[0, 0.08, -0.27]} scale={[0.14, 0.92, 0.06]} />
        <mesh geometry={G.box} material={mats.trim} position={[0, 0.24, -0.27]} scale={[0.56, 0.14, 0.06]} />
        {/* Corner studs */}
        {[-0.45, 0.45].map((x) => (
          <mesh key={x} geometry={G.sphere} material={mats.metal} position={[x, 0.42, -0.26]} scale={0.12} />
        ))}
      </group>
    )
  }

  if (id === 'backpack-skate') {
    return (
      <group position={[0, 0.02, -0.74]}>
        <mesh geometry={G.box} material={mats.body} scale={[1.28, 1.38, 0.44]} castShadow />
        <mesh geometry={G.box} material={mats.trim} position={[0, -0.36, -0.24]} scale={[1.05, 0.46, 0.14]} castShadow />
        {/* Strapped skateboard deck angled across pack */}
        <group position={[0.04, 0.04, -0.38]} rotation={[0, 0, -0.28]}>
          <mesh geometry={G.box} material={mats.body} scale={[0.62, 2.35, 0.09]} castShadow />
          <mesh geometry={G.box} material={mats.trim} scale={[0.52, 0.48, 0.11]} />
          <mesh geometry={G.box} material={mats.metal} position={[0, 0.65, 0]} scale={[0.52, 0.2, 0.11]} />
          <mesh geometry={G.box} material={mats.metal} position={[0, -0.65, 0]} scale={[0.52, 0.2, 0.11]} />
          {/* Wheels */}
          {[-0.22, 0.22].map((wx) =>
            [-0.78, 0.78].map((wy) => (
              <mesh key={`${wx}-${wy}`} geometry={G.cyl} material={mats.metal} position={[wx, wy, -0.14]} rotation={[0, 0, Math.PI / 2]} scale={[0.16, 0.11, 0.16]} />
            )),
          )}
        </group>
      </group>
    )
  }

  // backpack-tactical
  return (
    <group position={[0, 0.04, -0.82]}>
      <mesh geometry={G.box} material={mats.body} scale={[1.42, 1.48, 0.62]} castShadow />
      <mesh geometry={G.box} material={mats.trim} position={[0, 0.56, -0.04]} scale={[1.46, 0.34, 0.66]} castShadow />
      <mesh geometry={G.box} material={mats.body} position={[0, -0.24, -0.38]} scale={[1.18, 0.74, 0.28]} castShadow />
      {[-0.42, 0.42].map((x) => (
        <group key={x}>
          <mesh geometry={G.box} material={mats.trim} position={[x, 0.18, -0.36]} scale={[0.16, 1.15, 0.08]} />
          <mesh geometry={G.box} material={mats.metal} position={[x, 0.38, -0.4]} scale={[0.2, 0.14, 0.06]} />
        </group>
      ))}
      <mesh geometry={G.box} material={mats.trim} position={[-0.8, -0.1, 0]} scale={[0.26, 0.78, 0.42]} castShadow />
      <mesh geometry={G.box} material={mats.trim} position={[0.8, -0.1, 0]} scale={[0.26, 0.78, 0.42]} castShadow />
    </group>
  )
}

/* ============================= NECKLACES ============================= */

export function NecklaceGear({ id }: { id?: string }) {
  const mats = useMemo(() => {
    if (id === 'necklace-spiked-choker') {
      return {
        band: mat('#111216', { roughness: 0.48 }),
        metal: mat('#e2e8f0', { metalness: 0.92, roughness: 0.18 }),
        accent: mat('#be123c', { roughness: 0.32 }),
      }
    }
    if (id === 'necklace-gothic-cross') {
      return {
        band: mat('#94a3b8', { metalness: 0.9, roughness: 0.22 }),
        metal: mat('#1e1b2e', { metalness: 0.72, roughness: 0.28 }),
        accent: mat('#e2e8f0', { metalness: 0.92, roughness: 0.16 }),
      }
    }
    return {
      band: mat('#cbd5e1', { metalness: 0.92, roughness: 0.18 }),
      metal: mat('#e2e8f0', { metalness: 0.95, roughness: 0.15 }),
      accent: mat('#475569', { metalness: 0.85, roughness: 0.25 }),
    }
  }, [id])

  if (!id) return null

  if (id === 'necklace-enigma') {
    return <CollarEnigmaGear variant="ethereal" />
  }

  if (id === 'necklace-enigma-puzzle') {
    return <CollarEnigmaGear variant="puzzle" />
  }

  if (id === 'necklace-spiked-choker') {
    return (
      <group position={[0, 1.01, 0]}>
        <mesh geometry={G.cyl} material={mats.band} scale={[1.38, 0.18, 1.18]} />
        <mesh geometry={G.torus} material={mats.metal} position={[0, -0.04, 0.62]} scale={[0.22, 0.22, 0.22]} />
        {[-0.45, -0.22, 0.22, 0.45].map((x) => (
          <mesh key={x} geometry={G.cone} material={mats.metal} position={[x, 0, 0.6]} rotation={[Math.PI / 2, 0, 0]} scale={[0.1, 0.2, 0.1]} />
        ))}
      </group>
    )
  }

  return (
    <group position={[0, 0.78, 0.56]}>
      {/* Draped chain curve */}
      {[-3, -2, -1, 0, 1, 2, 3].map((i) => (
        <mesh
          key={i}
          geometry={G.box}
          material={mats.band}
          position={[i * 0.16, 0.04 + (i / 3) * (i / 3) * 0.26, 0]}
          rotation={[0, 0, i * 0.34]}
          scale={[0.18, 0.09, 0.07]}
          castShadow
        />
      ))}
      {id === 'necklace-gothic-cross' ? (
        <group position={[0, -0.18, 0.05]}>
          <mesh geometry={G.box} material={mats.accent} scale={[0.16, 0.52, 0.08]} castShadow />
          <mesh geometry={G.box} material={mats.accent} position={[0, 0.08, 0]} scale={[0.38, 0.14, 0.08]} castShadow />
          <mesh geometry={G.box} material={mats.metal} position={[0, 0, 0.04]} scale={[0.08, 0.38, 0.04]} />
        </group>
      ) : (
        <group position={[0, -0.15, 0.05]}>
          <mesh geometry={G.halfTorus} material={mats.metal} position={[0, 0.14, 0]} scale={[0.2, 0.2, 0.2]} />
          <mesh geometry={G.box} material={mats.metal} scale={[0.3, 0.32, 0.12]} castShadow />
          <mesh geometry={G.box} material={mats.accent} position={[0, -0.02, 0.065]} scale={[0.07, 0.11, 0.02]} />
        </group>
      )}
    </group>
  )
}

/* ============================= BRACELETS ============================= */

export function WristGear({ id }: { id?: string }) {
  const mats = useMemo(() => {
    if (id === 'bracelet-neon-rave') {
      return {
        a: mat('#a855f7', { emissive: '#9333ea', emissiveIntensity: 0.75, roughness: 0.25 }),
        b: mat('#22d3ee', { emissive: '#06b6d4', emissiveIntensity: 0.75, roughness: 0.25 }),
        c: mat('#f43f5e', { emissive: '#e11d48', emissiveIntensity: 0.75, roughness: 0.25 }),
      }
    }
    if (id === 'bracelet-chrome-chains') {
      return {
        a: mat('#cbd5e1', { metalness: 0.94, roughness: 0.16 }),
        b: mat('#94a3b8', { metalness: 0.9, roughness: 0.24 }),
        c: mat('#f8fafc', { metalness: 0.95, roughness: 0.12 }),
      }
    }
    return {
      a: mat('#141418', { roughness: 0.5 }),
      b: mat('#e2e8f0', { metalness: 0.92, roughness: 0.18 }),
      c: mat('#27272a', { roughness: 0.45 }),
    }
  }, [id])

  if (!id) return null

  if (id === 'bracelet-neon-rave') {
    return (
      <group position={[0, -0.14, 0]}>
        <mesh geometry={G.box} material={mats.a} position={[0, 0.12, 0]} scale={[1.1, 0.1, 1.1]} />
        <mesh geometry={G.box} material={mats.b} position={[0, 0, 0]} scale={[1.12, 0.1, 1.12]} />
        <mesh geometry={G.box} material={mats.c} position={[0, -0.12, 0]} scale={[1.1, 0.1, 1.1]} />
      </group>
    )
  }

  if (id === 'bracelet-chrome-chains') {
    return (
      <group position={[0, -0.15, 0]}>
        <mesh geometry={G.torus} material={mats.a} position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.12, 1.12, 1.05]} />
        <mesh geometry={G.torus} material={mats.b} position={[0, -0.08, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.12, 1.12, 1.05]} />
      </group>
    )
  }

  // bracelet-spike-cuffs
  return (
    <group position={[0, -0.15, 0]}>
      <mesh geometry={G.box} material={mats.a} scale={[1.12, 0.24, 1.12]} castShadow />
      {[-0.36, 0, 0.36].map((x) => (
        <group key={x}>
          <mesh geometry={G.cone} material={mats.b} position={[x, 0, 0.62]} rotation={[Math.PI / 2, 0, 0]} scale={[0.14, 0.22, 0.14]} />
          <mesh geometry={G.cone} material={mats.b} position={[x, 0, -0.62]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.14, 0.22, 0.14]} />
        </group>
      ))}
    </group>
  )
}

/* ============================= SHOES ============================= */

export function ShoeGear({ id }: { id?: string }) {
  const mats = useMemo(() => {
    if (id === 'shoes-crimson-skate') {
      return {
        upper: mat('#991b1b', { roughness: 0.58 }),
        sole: mat('#f8fafc', { roughness: 0.45 }),
        accent: mat('#111827', { roughness: 0.55 }),
      }
    }
    if (id === 'shoes-combat-boots') {
      return {
        upper: mat('#111216', { roughness: 0.42 }),
        sole: mat('#18181b', { roughness: 0.72 }),
        accent: mat('#cbd5e1', { metalness: 0.9, roughness: 0.2 }),
      }
    }
    return {
      upper: mat('#14151a', { roughness: 0.62 }),
      sole: mat('#f8fafc', { roughness: 0.42 }),
      accent: mat('#e2e8f0', { roughness: 0.5 }),
    }
  }, [id])

  if (!id) return null

  if (id === 'shoes-combat-boots') {
    return (
      <group>
        <mesh geometry={G.box} material={mats.upper} position={[0, -0.22, 0.04]} scale={[1.1, 0.52, 1.16]} castShadow />
        <mesh geometry={G.box} material={mats.sole} position={[0, -0.49, 0.06]} scale={[1.16, 0.24, 1.24]} castShadow />
        <mesh geometry={G.box} material={mats.accent} position={[0, -0.06, 0.58]} scale={[0.38, 0.09, 0.08]} />
        <mesh geometry={G.box} material={mats.accent} position={[0, -0.24, 0.58]} scale={[0.38, 0.09, 0.08]} />
      </group>
    )
  }

  return (
    <group>
      <mesh geometry={G.box} material={mats.upper} position={[0, -0.32, 0.04]} scale={[1.08, 0.34, 1.14]} castShadow />
      <mesh geometry={G.box} material={mats.sole} position={[0, -0.45, 0.05]} scale={[1.12, 0.16, 1.2]} castShadow />
      <mesh geometry={G.box} material={mats.sole} position={[0, -0.36, 0.57]} scale={[0.96, 0.22, 0.16]} castShadow />
      <mesh geometry={G.box} material={mats.accent} position={[0, -0.2, 0.52]} scale={[0.52, 0.08, 0.06]} />
    </group>
  )
}

/* ============================= HEADS / MASKS (BALACLAVA) / CAPS / HELMETS ============================= */

export function HeadGear({
  headId,
  capId,
  maskId,
  helmetId,
}: {
  headId?: string
  capId?: string
  maskId?: string
  helmetId?: string
}) {
  const mats = useMemo(
    () => ({
      black: mat('#0e0f13', { roughness: 0.78 }),
      knit: mat('#15161b', { roughness: 0.88 }),
      darkSteel: mat('#27272a', { metalness: 0.72, roughness: 0.28 }),
      chrome: mat('#e2e8f0', { metalness: 0.94, roughness: 0.18 }),
      white: mat('#f8fafc', { roughness: 0.35 }),
      purpleGlow: mat('#a855f7', { emissive: '#9333ea', emissiveIntensity: 1.4, roughness: 0.2 }),
      cyanGlow: mat('#22d3ee', { emissive: '#06b6d4', emissiveIntensity: 1.35, roughness: 0.15 }),
      greenGlow: mat('#22c55e', { emissive: '#16a34a', emissiveIntensity: 1.5, roughness: 0.18 }),
      crimson: mat('#dc2626', { roughness: 0.38 }),
      crimsonDark: mat('#7f1d1d', { roughness: 0.52 }),
      amberGlass: mat('#f59e0b', { emissive: '#b45309', emissiveIntensity: 0.45, metalness: 0.3, roughness: 0.15, transparent: true, opacity: 0.85 }),
      olive: mat('#434d3d', { roughness: 0.68 }),
      oliveDark: mat('#1f241d', { roughness: 0.55 }),
      tan: mat('#8d7a5e', { roughness: 0.65 }),
      visorDark: mat('#0f172a', { metalness: 0.8, roughness: 0.14, transparent: true, opacity: 0.78 }),
      bone: mat('#e7e5e4', { roughness: 0.58 }),
      whiteGlow: mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 1.4, roughness: 0.2 }),
    }),
    [],
  )

  return (
    <group>
      {/* ---- HEAD REPLACEMENTS ---- */}
      {headId === 'head-dominus-shadow' && (
        <group>
          <mesh geometry={G.box} material={mats.black} scale={[1.56, 1.46, 1.56]} castShadow />
          <mesh geometry={G.box} material={mats.black} position={[0, 0.25, 0.12]} scale={[1.64, 1.05, 1.5]} castShadow />
          {/* Crown trim */}
          {[-0.52, -0.26, 0, 0.26, 0.52].map((x, i) => (
            <mesh key={x} geometry={G.cone} material={mats.purpleGlow} position={[x, 0.88 + (i === 2 ? 0.12 : 0), 0.1]} scale={[0.24, i === 2 ? 0.48 : 0.34, 0.24]} />
          ))}
          {/* Glowing violet eyes */}
          <mesh geometry={G.box} material={mats.purpleGlow} position={[-0.28, 0.06, 0.8]} scale={[0.28, 0.14, 0.06]} />
          <mesh geometry={G.box} material={mats.purpleGlow} position={[0.28, 0.06, 0.8]} scale={[0.28, 0.14, 0.06]} />
        </group>
      )}
      {headId === 'head-neon-skeleton' && (
        <group>
          <mesh geometry={G.box} material={mats.bone} position={[0, 0.08, 0]} scale={[1.4, 1.18, 1.38]} castShadow />
          <mesh geometry={G.box} material={mats.bone} position={[0, -0.42, 0.18]} scale={[0.92, 0.38, 0.92]} castShadow />
          <mesh geometry={G.box} material={mats.black} position={[-0.3, 0.12, 0.68]} scale={[0.32, 0.28, 0.1]} />
          <mesh geometry={G.box} material={mats.black} position={[0.3, 0.12, 0.68]} scale={[0.32, 0.28, 0.1]} />
          <mesh geometry={G.sphere} material={mats.cyanGlow} position={[-0.3, 0.12, 0.72]} scale={0.14} />
          <mesh geometry={G.sphere} material={mats.cyanGlow} position={[0.3, 0.12, 0.72]} scale={0.14} />
          <mesh geometry={G.box} material={mats.black} position={[0, -0.14, 0.69]} scale={[0.16, 0.2, 0.08]} />
        </group>
      )}
      {headId === 'head-cyber-visor' && (
        <group>
          <mesh geometry={G.box} material={mats.darkSteel} scale={[1.44, 1.34, 1.44]} castShadow />
          <mesh geometry={G.box} material={mats.black} position={[0, 0.1, 0.72]} scale={[1.28, 0.44, 0.12]} />
          <mesh geometry={G.box} material={mats.cyanGlow} position={[-0.3, 0.1, 0.78]} scale={[0.38, 0.12, 0.05]} />
          <mesh geometry={G.box} material={mats.cyanGlow} position={[0.3, 0.1, 0.78]} scale={[0.38, 0.12, 0.05]} />
          <mesh geometry={G.box} material={mats.purpleGlow} position={[-0.75, 0.1, 0]} scale={[0.08, 0.46, 0.46]} />
          <mesh geometry={G.box} material={mats.purpleGlow} position={[0.75, 0.1, 0]} scale={[0.08, 0.46, 0.46]} />
        </group>
      )}
      {headId === 'head-classic-void' && (
        <group>
          <mesh geometry={G.box} material={mats.black} scale={[1.42, 1.32, 1.42]} castShadow />
          <mesh geometry={G.box} material={mats.whiteGlow} position={[-0.28, 0.08, 0.72]} rotation={[0, 0, -0.18]} scale={[0.34, 0.12, 0.05]} />
          <mesh geometry={G.box} material={mats.whiteGlow} position={[0.28, 0.08, 0.72]} rotation={[0, 0, 0.18]} scale={[0.34, 0.12, 0.05]} />
        </group>
      )}

      {/* ---- MASKS (INCLUDING BLACK BALACLAVA) ---- */}
      {maskId === 'mask-black-balaclava' && (
        <group>
          {/* Full matte-black knit hood wrapping the head */}
          <mesh geometry={G.box} material={mats.knit} position={[0, 0.02, -0.02]} scale={[1.46, 1.36, 1.46]} castShadow />
          {/* Lower mouth/jaw panel forward so eyes peek through the slit */}
          <mesh geometry={G.box} material={mats.black} position={[0, -0.32, 0.28]} scale={[1.42, 0.68, 1.0]} castShadow />
          {/* Forehead brow knit panel */}
          <mesh geometry={G.box} material={mats.black} position={[0, 0.46, 0.28]} scale={[1.42, 0.48, 1.0]} castShadow />
          {/* Eye opening frame trim (subtle seam) */}
          <mesh geometry={G.box} material={mats.darkSteel} position={[0, 0.18, 0.76]} scale={[0.98, 0.05, 0.04]} />
          <mesh geometry={G.box} material={mats.darkSteel} position={[0, -0.02, 0.76]} scale={[0.98, 0.05, 0.04]} />
          {/* Exposed realistic eyes peering out of the black balaclava */}
          <mesh geometry={G.box} material={mats.white} position={[-0.26, 0.08, 0.73]} scale={[0.24, 0.14, 0.04]} />
          <mesh geometry={G.box} material={mats.white} position={[0.26, 0.08, 0.73]} scale={[0.24, 0.14, 0.04]} />
          <mesh geometry={G.box} material={mats.black} position={[-0.26, 0.08, 0.755]} scale={[0.1, 0.1, 0.03]} />
          <mesh geometry={G.box} material={mats.black} position={[0.26, 0.08, 0.755]} scale={[0.1, 0.1, 0.03]} />
          {/* Neck gaiter collar */}
          <mesh geometry={G.cyl} material={mats.knit} position={[0, -0.68, 0]} scale={[1.38, 0.28, 1.38]} castShadow />
        </group>
      )}
      {maskId === 'mask-oni-cyber' && (
        <group position={[0, -0.22, 0.72]}>
          <mesh geometry={G.box} material={mats.black} scale={[1.28, 0.62, 0.22]} castShadow />
          <mesh geometry={G.box} material={mats.crimson} position={[0, 0.06, 0.1]} scale={[1.08, 0.18, 0.08]} />
          {/* Sharp fangs */}
          <mesh geometry={G.cone} material={mats.white} position={[-0.3, 0.08, 0.14]} scale={[0.16, 0.34, 0.14]} />
          <mesh geometry={G.cone} material={mats.white} position={[0.3, 0.08, 0.14]} scale={[0.16, 0.34, 0.14]} />
          {/* Side horns */}
          <mesh geometry={G.cone} material={mats.crimson} position={[-0.68, 0.2, -0.18]} rotation={[0.2, 0, 0.6]} scale={[0.16, 0.42, 0.16]} />
          <mesh geometry={G.cone} material={mats.crimson} position={[0.68, 0.2, -0.18]} rotation={[0.2, 0, -0.6]} scale={[0.16, 0.42, 0.16]} />
        </group>
      )}
      {maskId === 'mask-ghost-gaiter' && (
        <group position={[0, -0.28, 0.04]}>
          <mesh geometry={G.box} material={mats.black} scale={[1.42, 0.66, 1.42]} castShadow />
          {[-0.36, -0.18, 0, 0.18, 0.36].map((x) => (
            <mesh key={x} geometry={G.box} material={mats.white} position={[x, -0.02, 0.72]} scale={[0.11, 0.3, 0.04]} />
          ))}
          <mesh geometry={G.box} material={mats.white} position={[0, 0.14, 0.72]} scale={[0.2, 0.16, 0.04]} />
        </group>
      )}
      {maskId === 'mask-viper-gas' && (
        <group>
          <mesh geometry={G.box} material={mats.darkSteel} position={[0, -0.2, 0.66]} scale={[1.24, 0.74, 0.32]} castShadow />
          {/* Amber lenses */}
          <mesh geometry={G.cyl} material={mats.amberGlass} position={[-0.3, 0.08, 0.76]} rotation={[Math.PI / 2, 0, 0]} scale={[0.38, 0.18, 0.38]} />
          <mesh geometry={G.cyl} material={mats.amberGlass} position={[0.3, 0.08, 0.76]} rotation={[Math.PI / 2, 0, 0]} scale={[0.38, 0.18, 0.38]} />
          {/* Dual filter canisters */}
          <mesh geometry={G.cyl} material={mats.black} position={[-0.44, -0.34, 0.86]} rotation={[Math.PI / 2, 0, -0.35]} scale={[0.34, 0.36, 0.34]} castShadow />
          <mesh geometry={G.cyl} material={mats.black} position={[0.44, -0.34, 0.86]} rotation={[Math.PI / 2, 0, 0.35]} scale={[0.34, 0.36, 0.34]} castShadow />
        </group>
      )}
      {maskId === 'mask-badboy-cigarette' && <BadBoyCigaretteGear />}

      {/* ---- CAPS ---- */}
      {capId === 'cap-obsidian-snapback' && (
        <group position={[0, 0.62, 0]}>
          <mesh geometry={G.box} material={mats.black} scale={[1.52, 0.54, 1.52]} castShadow />
          <mesh geometry={G.box} material={mats.black} position={[0, -0.18, 0.94]} scale={[1.48, 0.12, 0.78]} castShadow />
          <mesh geometry={G.box} material={mats.chrome} position={[0, 0.02, 0.78]} scale={[0.1, 0.3, 0.05]} />
          <mesh geometry={G.box} material={mats.chrome} position={[0, 0.08, 0.78]} scale={[0.26, 0.09, 0.05]} />
        </group>
      )}
      {capId === 'cap-studded-beanie' && (
        <group position={[0, 0.56, -0.04]}>
          <mesh geometry={G.box} material={mats.darkSteel} scale={[1.54, 0.66, 1.54]} castShadow />
          <mesh geometry={G.box} material={mats.black} position={[0, -0.18, 0]} scale={[1.6, 0.28, 1.6]} castShadow />
          {[-0.48, -0.16, 0.16, 0.48].map((x) => (
            <mesh key={x} geometry={G.cone} material={mats.chrome} position={[x, -0.18, 0.82]} rotation={[Math.PI / 2, 0, 0]} scale={[0.14, 0.2, 0.14]} />
          ))}
        </group>
      )}
      {capId === 'cap-crimson-street' && (
        <group position={[0, 0.62, 0]}>
          <mesh geometry={G.box} material={mats.crimsonDark} scale={[1.52, 0.52, 1.52]} castShadow />
          <mesh geometry={G.box} material={mats.black} position={[0, -0.18, 0.94]} scale={[1.46, 0.12, 0.78]} castShadow />
          <mesh geometry={G.box} material={mats.crimson} position={[0, 0.28, 0]} scale={[0.24, 0.12, 0.24]} />
        </group>
      )}
      {capId === 'cap-blood-glyph' && <BloodGlyphGear />}
      {capId === 'cap-red-horns-666' && <RedHorns666Gear />}
      {capId === 'cap-red-horns-666-v2' && <RedHorns666V2Gear />}
      {capId === 'cap-celestial-halo-777' && <CelestialHalo777Gear />}

      {/* ---- MILITARY HELMETS ---- */}
      {helmetId === 'helmet-tactical-fast' && (
        <group position={[0, 0.52, -0.04]}>
          <mesh geometry={G.box} material={mats.olive} scale={[1.64, 0.76, 1.66]} castShadow />
          <mesh geometry={G.box} material={mats.olive} position={[0, -0.18, -0.3]} scale={[1.7, 0.66, 1.1]} castShadow />
          {/* Side accessory rails */}
          <mesh geometry={G.box} material={mats.oliveDark} position={[-0.86, -0.1, 0.12]} scale={[0.1, 0.24, 0.86]} />
          <mesh geometry={G.box} material={mats.oliveDark} position={[0.86, -0.1, 0.12]} scale={[0.1, 0.24, 0.86]} />
          {/* NVG front mount */}
          <mesh geometry={G.box} material={mats.oliveDark} position={[0, 0.04, 0.86]} scale={[0.38, 0.34, 0.14]} />
        </group>
      )}
      {helmetId === 'helmet-night-ops' && (
        <group position={[0, 0.52, -0.04]}>
          <mesh geometry={G.box} material={mats.black} scale={[1.66, 0.78, 1.68]} castShadow />
          <mesh geometry={G.box} material={mats.black} position={[0, -0.2, -0.28]} scale={[1.72, 0.68, 1.1]} castShadow />
          {/* Dual NVG goggle rig */}
          <mesh geometry={G.box} material={mats.darkSteel} position={[0, -0.02, 0.88]} scale={[0.92, 0.32, 0.28]} castShadow />
          <mesh geometry={G.cyl} material={mats.darkSteel} position={[-0.26, -0.12, 1.04]} rotation={[Math.PI / 2, 0, 0]} scale={[0.32, 0.42, 0.32]} castShadow />
          <mesh geometry={G.cyl} material={mats.darkSteel} position={[0.26, -0.12, 1.04]} rotation={[Math.PI / 2, 0, 0]} scale={[0.32, 0.42, 0.32]} castShadow />
          <mesh geometry={G.cyl} material={mats.greenGlow} position={[-0.26, -0.12, 1.24]} rotation={[Math.PI / 2, 0, 0]} scale={[0.22, 0.06, 0.22]} />
          <mesh geometry={G.cyl} material={mats.greenGlow} position={[0.26, -0.12, 1.24]} rotation={[Math.PI / 2, 0, 0]} scale={[0.22, 0.06, 0.22]} />
        </group>
      )}
      {helmetId === 'helmet-desert-spec' && (
        <group position={[0, 0.52, -0.04]}>
          <mesh geometry={G.box} material={mats.tan} scale={[1.64, 0.78, 1.66]} castShadow />
          <mesh geometry={G.box} material={mats.tan} position={[0, -0.18, -0.28]} scale={[1.7, 0.66, 1.1]} castShadow />
          {/* Tinted tactical visor */}
          <mesh geometry={G.box} material={mats.visorDark} position={[0, -0.34, 0.86]} scale={[1.44, 0.44, 0.14]} />
          {/* Headset comms mic */}
          <mesh geometry={G.box} material={mats.darkSteel} position={[0.88, -0.25, 0.04]} scale={[0.14, 0.44, 0.42]} />
          <mesh geometry={G.box} material={mats.darkSteel} position={[0.56, -0.58, 0.62]} rotation={[0, -0.45, 0]} scale={[0.72, 0.08, 0.08]} />
        </group>
      )}
    </group>
  )
}

/* ============================= HELD WEAPONS ============================= */

export function HeldWeapon({ id }: { id?: string }) {
  const mats = useMemo(
    () => ({
      steel: mat('#262932', { metalness: 0.75, roughness: 0.3 }),
      dark: mat('#111318', { metalness: 0.55, roughness: 0.42 }),
      olive: mat('#30382e', { roughness: 0.58 }),
      accent: mat('#94a3b8', { metalness: 0.88, roughness: 0.2 }),
      redDot: mat('#f43f5e', { emissive: '#e11d48', emissiveIntensity: 1.5, roughness: 0.15 }),
      cyan: mat('#22d3ee', { emissive: '#06b6d4', emissiveIntensity: 1.5, roughness: 0.12 }),
      purple: mat('#a855f7', { emissive: '#9333ea', emissiveIntensity: 1.2, roughness: 0.2 }),
      bodyCyber: mat('#16132b', { metalness: 0.65, roughness: 0.25 }),
    }),
    [],
  )

  if (!id) return null

  if (id === 'weapon-shadow-pistol') {
    return (
      <group position={[0.04, -0.45, 0.65]} rotation={[0, 0, 0]}>
        <mesh geometry={G.box} material={mats.dark} position={[0, -0.18, -0.12]} rotation={[0.2, 0, 0]} scale={[0.22, 0.52, 0.28]} castShadow />
        <mesh geometry={G.box} material={mats.steel} position={[0, 0.12, 0.28]} scale={[0.26, 0.28, 1.05]} castShadow />
        <mesh geometry={G.box} material={mats.accent} position={[0, 0.14, 0.92]} scale={[0.14, 0.14, 0.26]} />
      </group>
    )
  }

  if (id === 'weapon-obsidian-smg') {
    return (
      <group position={[0.04, -0.44, 0.85]}>
        <mesh geometry={G.box} material={mats.dark} position={[0, -0.22, -0.1]} rotation={[0.18, 0, 0]} scale={[0.24, 0.54, 0.28]} castShadow />
        <mesh geometry={G.box} material={mats.steel} position={[0, 0.1, 0.34]} scale={[0.32, 0.38, 1.45]} castShadow />
        <mesh geometry={G.box} material={mats.dark} position={[0, -0.32, 0.42]} scale={[0.18, 0.58, 0.24]} castShadow />
        <mesh geometry={G.box} material={mats.dark} position={[0, 0.38, 0.2]} scale={[0.2, 0.22, 0.42]} />
        <mesh geometry={G.box} material={mats.redDot} position={[0, 0.4, 0.04]} scale={[0.08, 0.08, 0.04]} />
        <mesh geometry={G.cyl} material={mats.accent} position={[0, 0.1, 1.24]} rotation={[Math.PI / 2, 0, 0]} scale={[0.16, 0.4, 0.16]} />
      </group>
    )
  }

  if (id === 'weapon-viper-rifle') {
    return (
      <group position={[0.04, -0.42, 0.92]}>
        <mesh geometry={G.box} material={mats.dark} position={[0, -0.2, -0.2]} rotation={[0.2, 0, 0]} scale={[0.24, 0.56, 0.28]} castShadow />
        {/* Stock */}
        <mesh geometry={G.box} material={mats.dark} position={[0, 0.06, -0.68]} scale={[0.24, 0.34, 0.78]} castShadow />
        {/* Receiver */}
        <mesh geometry={G.box} material={mats.olive} position={[0, 0.12, 0.34]} scale={[0.32, 0.4, 1.65]} castShadow />
        {/* Magazine */}
        <mesh geometry={G.box} material={mats.dark} position={[0, -0.34, 0.32]} rotation={[-0.18, 0, 0]} scale={[0.2, 0.68, 0.32]} castShadow />
        {/* Scope */}
        <mesh geometry={G.cyl} material={mats.dark} position={[0, 0.44, 0.24]} rotation={[Math.PI / 2, 0, 0]} scale={[0.22, 0.74, 0.22]} />
        {/* Suppressor */}
        <mesh geometry={G.cyl} material={mats.dark} position={[0, 0.14, 1.65]} rotation={[Math.PI / 2, 0, 0]} scale={[0.2, 0.98, 0.2]} castShadow />
      </group>
    )
  }

  // weapon-neon-blaster
  return (
    <group position={[0.04, -0.42, 0.9]}>
      <mesh geometry={G.box} material={mats.bodyCyber} position={[0, -0.2, -0.18]} rotation={[0.22, 0, 0]} scale={[0.26, 0.54, 0.3]} castShadow />
      <mesh geometry={G.box} material={mats.bodyCyber} position={[0, 0.12, 0.45]} scale={[0.38, 0.46, 1.65]} castShadow />
      <mesh geometry={G.box} material={mats.cyan} position={[0, 0.12, 0.58]} scale={[0.42, 0.14, 1.38]} />
      <mesh geometry={G.box} material={mats.purple} position={[0, 0.38, 0.34]} scale={[0.26, 0.12, 1.1]} />
      <mesh geometry={G.cyl} material={mats.cyan} position={[0, 0.12, 1.5]} rotation={[Math.PI / 2, 0, 0]} scale={[0.24, 0.56, 0.24]} />
    </group>
  )
}

/* ============================= COMPLETE ACCESSORY SET ============================= */

export function AvatarGearSummary({ equipped }: { equipped: EquippedGear }) {
  return (
    <>
      <WingsGear id={equipped.wings} />
      <BackpackGear id={equipped.backpack} />
      <NecklaceGear id={equipped.necklace} />
    </>
  )
}
