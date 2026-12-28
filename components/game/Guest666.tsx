'use client'

import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GameEngine } from '@/lib/game/engine'

// Guest 666: la leyenda clasica de Roblox (piel negra, ojos rojos brillantes).
// Vigila desde la esquina de la plataforma final y sigue al jugador con la mirada.
export const GUEST_HOME = { x: -7.5, y: 12, z: -244.5 }
const WATCH_RADIUS = 48

function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

export function Guest666({ engine }: { engine: GameEngine }) {
  const root = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const armL = useRef<THREE.Group>(null)
  const armR = useRef<THREE.Group>(null)
  const glow = useRef<THREE.PointLight>(null)
  const state = useRef({ yaw: 0, wake: 0, greeted: false })

  const parts = useMemo(() => {
    const black = new THREE.MeshStandardMaterial({ color: '#08080c', roughness: 0.4, metalness: 0.2, envMapIntensity: 0.25 })
    const eye = new THREE.MeshStandardMaterial({
      color: '#ff2020',
      emissive: '#ff1d1d',
      emissiveIntensity: 4,
      roughness: 0.4,
      toneMapped: false,
    })
    return {
      legGeo: new THREE.BoxGeometry(1, 2, 1),
      torsoGeo: new THREE.BoxGeometry(2, 2, 1),
      armGeo: new THREE.BoxGeometry(1, 2, 1),
      headGeo: new THREE.BoxGeometry(1.35, 1.25, 1.35),
      eyeGeo: new THREE.BoxGeometry(0.3, 0.34, 0.06),
      black,
      eye,
    }
  }, [])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const r = root.current
    if (!r) return
    const clock = engine.clock
    const dx = engine.pos.x - GUEST_HOME.x
    const dz = engine.pos.z - GUEST_HOME.z
    const dist = Math.hypot(dx, dz)
    const st = state.current
    const near = dist < WATCH_RADIUS && engine.started && !engine.won

    st.wake += ((near ? 1 : 0) - st.wake) * (1 - Math.exp(-dt * 2.4))
    if (near) st.yaw = lerpAngle(st.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 3.2))

    r.rotation.y = st.yaw
    r.position.set(GUEST_HOME.x, GUEST_HOME.y + Math.sin(clock * 1.5) * 0.1 * st.wake, GUEST_HOME.z)
    if (body.current) body.current.position.y = Math.sin(clock * 1.7) * 0.03
    const raise = (0.85 + Math.sin(clock * 2.1) * 0.07) * st.wake
    if (armL.current) {
      armL.current.rotation.z = -0.06 - raise
      armL.current.rotation.x = Math.sin(clock * 1.4) * 0.1 * st.wake
    }
    if (armR.current) {
      armR.current.rotation.z = 0.06 + raise
      armR.current.rotation.x = -Math.sin(clock * 1.4) * 0.1 * st.wake
    }
    if (head.current) head.current.rotation.z = Math.sin(clock * 0.9) * 0.14 * st.wake
    if (glow.current) glow.current.intensity = st.wake * (16 + Math.sin(clock * 7.5) * 6)

    if (near && !st.greeted && dist < 26) {
      st.greeted = true
      engine.events.onMessage?.('Guest 666 te observa desde la plataforma final...')
    }
  })

  return (
    <group ref={root} position={[GUEST_HOME.x, GUEST_HOME.y, GUEST_HOME.z]}>
      <group ref={body}>
        <group position={[-0.5, 2, 0]}>
          <mesh geometry={parts.legGeo} material={parts.black} position={[0, -1, 0]} castShadow />
        </group>
        <group position={[0.5, 2, 0]}>
          <mesh geometry={parts.legGeo} material={parts.black} position={[0, -1, 0]} castShadow />
        </group>
        <mesh geometry={parts.torsoGeo} material={parts.black} position={[0, 3, 0]} castShadow />
        <group ref={armL} position={[-1.5, 4, 0]}>
          <mesh geometry={parts.armGeo} material={parts.black} position={[0, -1, 0]} castShadow />
        </group>
        <group ref={armR} position={[1.5, 4, 0]}>
          <mesh geometry={parts.armGeo} material={parts.black} position={[0, -1, 0]} castShadow />
        </group>
        <group ref={head} position={[0, 4.625, 0]}>
          <mesh geometry={parts.headGeo} material={parts.black} castShadow />
          <mesh geometry={parts.eyeGeo} material={parts.eye} position={[-0.3, 0.1, 0.69]} rotation={[0, 0, 0.36]} />
          <mesh geometry={parts.eyeGeo} material={parts.eye} position={[0.3, 0.1, 0.69]} rotation={[0, 0, -0.36]} />
        </group>
      </group>
      <pointLight ref={glow} position={[0, 4.8, 1.3]} color="#ff2a2a" intensity={0} distance={20} decay={2} />
    </group>
  )
}
