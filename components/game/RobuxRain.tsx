'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GameEngine } from '@/lib/game/engine'
import type { TextureBundle } from '@/lib/game/textures'
import type { RobuxDropRecord } from '@/lib/firebase/adminChat'

interface RainCoin {
  id: string
  mesh: THREE.Mesh
  beacon?: THREE.Mesh
  x: number
  y: number
  z: number
  vy: number
  groundY: number
  bounced: boolean
  isSingle: boolean
  value: number
  bornAt: number
  lifetime: number
  phase: number
  attract: boolean
  attractSpeed: number
  collected: boolean
  collectedAt: number
}

const COIN_RADIUS_MAX = 11.5
const RAIN_GRAVITY = 44
const MAGNET_RADIUS = 10.5
const SINGLE_MAGNET_RADIUS = 5.5
const MAGNET_ACCEL = 135
const MAGNET_MAX_SPEED = 64
const MAGNET_PICKUP = 1.9
const COIN_LIFETIME = 28
const SINGLE_DROP_LIFETIME = 90

function deterministicRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123
  return x - Math.floor(x)
}

/**
 * Lluvia de monedas Robux activada únicamente por el Admin (Drop Robux).
 * Conserva la geometría, textura y animación giratoria clásica de la moneda Robux.
 */
export function RobuxRain({
  engine,
  textures,
  drops,
  onCollect,
}: {
  engine: GameEngine
  textures: TextureBundle
  drops: RobuxDropRecord[]
  onCollect: (value: number) => void
}) {
  const groupRef = useRef<THREE.Group>(null)
  const seenDropIdsRef = useRef<Set<string>>(new Set())
  const coinsRef = useRef<RainCoin[]>([])
  const onCollectRef = useRef(onCollect)
  onCollectRef.current = onCollect

  const shared = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 40)
    geo.rotateX(Math.PI / 2)

    const edge = new THREE.MeshStandardMaterial({
      color: '#e2a514',
      emissive: '#6e4600',
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.75,
      envMapIntensity: 1.1,
    })
    const face = new THREE.MeshStandardMaterial({
      map: textures.robux,
      emissive: '#ffffff',
      emissiveMap: textures.robux,
      emissiveIntensity: 0.24,
      roughness: 0.3,
      metalness: 0.35,
      envMapIntensity: 0.9,
      alphaTest: 0.5,
    })

    const beaconGeo = new THREE.CylinderGeometry(0.18, 0.55, 42, 12, 1, true)
    const beaconMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    })

    return { geo, mats: [edge, face, face] as THREE.Material[], edge, face, beaconGeo, beaconMat }
  }, [textures.robux])

  useEffect(() => {
    const group = groupRef.current
    return () => {
      for (const c of coinsRef.current) {
        group?.remove(c.mesh)
        if (c.beacon) group?.remove(c.beacon)
      }
      coinsRef.current = []
      shared.geo.dispose()
      shared.edge.dispose()
      shared.face.dispose()
      shared.beaconGeo.dispose()
      shared.beaconMat.dispose()
    }
  }, [shared])

  useEffect(() => {
    const group = groupRef.current
    if (!group) return

    for (const drop of drops) {
      if (seenDropIdsRef.current.has(drop.id)) continue
      seenDropIdsRef.current.add(drop.id)

      const count = Math.max(1, Math.min(30, Math.round(drop.count)))
      const seedBase = drop.id.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0)

      const isSingleRandom = count === 1

      for (let i = 0; i < count; i++) {
        const r1 = deterministicRand(seedBase + i * 3.17)
        const r2 = deterministicRand(seedBase + i * 7.73)
        const r3 = deterministicRand(seedBase + i * 13.31)

        // Multi-coin Sky Rain keeps its original behavior (first 2 coins drop right on head, rest in 0..11.5 ring).
        // Single random coin drops exactly at the chosen far-away spot.
        const angle = r1 * Math.PI * 2
        const radius = isSingleRandom || i < 2 ? 0 : Math.sqrt(r2) * COIN_RADIUS_MAX

        const x = drop.x + Math.cos(angle) * radius
        const z = drop.z + Math.sin(angle) * radius
        const startY = isSingleRandom ? drop.y + 24 : drop.y + 18 + i * 0.45 + r3 * 14
        const groundY = isSingleRandom ? drop.y + 1.8 : drop.y - 0.4

        const mesh = new THREE.Mesh(shared.geo, shared.mats)
        mesh.position.set(x, startY, z)
        mesh.scale.set(2.4, 2.4, 0.42)
        mesh.rotation.y = r1 * Math.PI * 2
        mesh.castShadow = false
        mesh.receiveShadow = false
        group.add(mesh)

        let beacon: THREE.Mesh | undefined
        if (isSingleRandom) {
          beacon = new THREE.Mesh(shared.beaconGeo, shared.beaconMat)
          beacon.position.set(x, groundY + 19, z)
          group.add(beacon)
        }

        coinsRef.current.push({
          id: `${drop.id}_${i}`,
          mesh,
          beacon,
          x,
          y: startY,
          z,
          vy: -2 - r3 * 6,
          groundY,
          bounced: false,
          isSingle: isSingleRandom,
          value: Math.max(1, Math.min(100, Math.round(drop.valuePerCoin))),
          bornAt: engine.clock,
          lifetime: isSingleRandom ? SINGLE_DROP_LIFETIME : COIN_LIFETIME,
          phase: r2 * Math.PI * 2,
          attract: false,
          attractSpeed: 0,
          collected: false,
          collectedAt: -1,
        })
      }
    }
  }, [drops, engine, shared])

  useFrame((_, rawDt) => {
    const dt = Math.min(Math.max(rawDt, 0), 0.05)
    const group = groupRef.current
    if (!group || coinsRef.current.length === 0) return

    const px = engine.pos.x
    const py = engine.pos.y
    const pz = engine.pos.z
    const clock = engine.clock
    const keep: RainCoin[] = []

    for (const c of coinsRef.current) {
      const age = clock - c.bornAt

      if (c.collected) {
        const t = clock - c.collectedAt
        if (t < 0.2) {
          const k = Math.max(0.02, 1 - t / 0.2)
          c.mesh.scale.set(2.4 * k, 2.4 * k, 0.42 * k)
          c.mesh.rotation.y += dt * 28
          keep.push(c)
        } else {
          group.remove(c.mesh)
          if (c.beacon) group.remove(c.beacon)
        }
        continue
      }

      if (age > c.lifetime) {
        group.remove(c.mesh)
        if (c.beacon) group.remove(c.beacon)
        continue
      }

      if (c.attract) {
        const dx = px - c.x
        const dy = py - c.y
        const dz = pz - c.z
        const dist = Math.hypot(dx, dy, dz)
        if (dist < MAGNET_PICKUP) {
          c.collected = true
          c.collectedAt = clock
          onCollectRef.current(c.value)
          keep.push(c)
          continue
        }
        if (dist > 0.001) {
          c.attractSpeed = Math.min(c.attractSpeed + MAGNET_ACCEL * dt, MAGNET_MAX_SPEED)
          const step = Math.min(dist, c.attractSpeed * dt)
          c.x += (dx / dist) * step
          c.y += (dy / dist) * step
          c.z += (dz / dist) * step
        }
      } else {
        // Sky rain fall with gentle single bounce then levitation
        if (c.y > c.groundY || c.vy > 0) {
          c.vy -= RAIN_GRAVITY * dt
          c.y += c.vy * dt
          if (c.y <= c.groundY) {
            c.y = c.groundY
            if (!c.bounced && Math.abs(c.vy) > 6) {
              c.vy = -c.vy * 0.35
              c.bounced = true
            } else {
              c.vy = 0
              c.bounced = true
            }
          }
        } else {
          c.y = c.groundY + Math.sin(clock * 2.4 + c.phase) * 0.26
        }

        const dist = Math.hypot(px - c.x, py - c.y, pz - c.z)
        if (engine.started) {
          if (c.isSingle) {
            if (c.bounced && dist < SINGLE_MAGNET_RADIUS && c.y <= c.groundY + 4.5) {
              c.attract = true
              c.attractSpeed = 10
            }
          } else if (dist < MAGNET_RADIUS && c.y <= c.groundY + 14) {
            c.attract = true
            c.attractSpeed = 10
          }
        }
      }

      c.mesh.position.set(c.x, c.y, c.z)
      // Fade gentle blink in last 3 seconds before despawn
      const visible = age > c.lifetime - 3 ? Math.floor(clock * 10) % 2 === 0 : true
      c.mesh.visible = visible
      if (c.beacon) {
        c.beacon.visible = visible && !c.attract
        c.beacon.position.set(c.x, c.groundY + 19, c.z)
      }
      c.mesh.rotation.y += dt * (c.attract ? 26 : 3.2)
      c.mesh.rotation.z = c.attract ? Math.sin(clock * 32 + c.phase) * 0.16 : 0
      keep.push(c)
    }

    coinsRef.current = keep
  })

  return <group ref={groupRef} />
}
