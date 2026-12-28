'use client'

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import type { GameEngine } from '@/lib/game/engine'

/** Pieza desprendida lista para simular. El espacio local es el del avatar (origen en los pies). */
export interface BreakPiece {
  /** Nodo del escombro: su origen es el centro de la pieza. */
  object: THREE.Object3D
  half: THREE.Vector3
  pos: THREE.Vector3
  quat: THREE.Quaternion
  targetPos: THREE.Vector3
  targetQuat: THREE.Quaternion
  /** Recalcula el destino desde la pose viva del personaje durante el rearmado. */
  syncTarget?: () => void
}

export interface BuiltBreak {
  pieces: BreakPiece[]
  dispose?: () => void
}

interface PieceSim extends BreakPiece {
  vel: THREE.Vector3
  ang: THREE.Vector3
  rest: boolean
}

interface ClassicBreakOptions {
  engine: GameEngine
  rootRef: RefObject<THREE.Group | null>
  debrisRef: RefObject<THREE.Group | null>
  /** Se llama justo al desprender; devuelve las piezas ya capturadas del modelo actual. */
  build: (root: THREE.Group) => BuiltBreak | null
}

// Misma fisica que las piezas del avatar emo (gravedad, rebote y frenado en el suelo)
const PIECE_GRAVITY = 78
const REASSEMBLE_TIME = 0.6
const BREAK_CENTER: [number, number, number] = [0, 2.6, 0]

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

/**
 * Desprender piezas ("break joints") para los personajes clasicos.
 * Copia el comportamiento del avatar emo: las piezas salen disparadas, caen al suelo y
 * vuelan de vuelta a su sitio cuando termina el desprendimiento o al reaparecer.
 */
export function useClassicBreak({ engine, rootRef, debrisRef, build }: ClassicBreakOptions) {
  const brokenRef = useRef(false)
  const S = useRef({
    mode: 'attached' as 'attached' | 'falling' | 'reassemble',
    t: 0,
    delay: 0,
    sims: [] as PieceSim[],
    dispose: undefined as (() => void) | undefined,
    prevNonce: engine.detachNonce,
    prevDeaths: engine.deaths,
  }).current

  const tmp = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      v: new THREE.Vector3(),
    }),
    [],
  )

  const clear = () => {
    const debrisRoot = debrisRef.current
    for (const s of S.sims) debrisRoot?.remove(s.object)
    S.sims = []
    S.dispose?.()
    S.dispose = undefined
    if (debrisRoot) debrisRoot.visible = false
  }

  const startBreak = () => {
    const root = rootRef.current
    const debrisRoot = debrisRef.current
    if (!root || !debrisRoot) return
    root.updateWorldMatrix(true, true)
    const built = build(root)
    if (!built || built.pieces.length === 0) return
    clear()
    S.dispose = built.dispose
    debrisRoot.visible = true
    const [cx, cy, cz] = BREAK_CENTER
    S.sims = built.pieces.map((p) => {
      let hx = p.pos.x - cx
      let hz = p.pos.z - cz
      const len = Math.hypot(hx, hz)
      if (len < 0.25) {
        const a = Math.random() * Math.PI * 2
        hx = Math.cos(a)
        hz = Math.sin(a)
      } else {
        hx /= len
        hz /= len
      }
      const out = 2.6 + Math.random() * 3.4
      p.object.position.copy(p.pos)
      p.object.quaternion.copy(p.quat)
      p.object.scale.setScalar(1)
      debrisRoot.add(p.object)
      return {
        ...p,
        vel: new THREE.Vector3(hx * out, 6.2 + Math.random() * 4.6, hz * out - 1.4),
        ang: new THREE.Vector3((Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11),
        rest: false,
      }
    })
    S.mode = 'falling'
    S.t = 0
    brokenRef.current = true
  }

  const startRespawn = () => {
    for (const s of S.sims) {
      const a = Math.random() * Math.PI * 2
      const r = 1.3 + Math.random() * 2.6
      tmp.v.set(Math.cos(a), 0.15, Math.sin(a)).normalize()
      s.quat.setFromAxisAngle(tmp.v, Math.PI / 2 + (Math.random() - 0.5) * 0.7)
      s.pos.set(Math.cos(a) * r, s.half.y + 0.03, Math.sin(a) * r)
      s.vel.set(0, 0, 0)
      s.ang.set(0, 0, 0)
      s.rest = true
      s.object.position.copy(s.pos)
      s.object.quaternion.copy(s.quat)
    }
    S.mode = 'reassemble'
    S.t = 0
    S.delay = 0.14
  }

  useEffect(() => {
    return () => {
      S.dispose?.()
      S.dispose = undefined
      S.sims = []
    }
  }, [S])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const root = rootRef.current
    const debrisRoot = debrisRef.current
    if (!root || !debrisRoot) return

    if (engine.detachNonce !== S.prevNonce) {
      S.prevNonce = engine.detachNonce
      if (S.mode === 'attached') startBreak()
    }
    if (engine.deaths !== S.prevDeaths) {
      S.prevDeaths = engine.deaths
      if (S.mode !== 'attached') startRespawn()
    }
    if (S.mode === 'attached') return

    const floor = engine.detachedFloor

    if (S.mode === 'falling') {
      S.t += dt
      for (const s of S.sims) {
        if (!s.rest) {
          s.vel.y -= PIECE_GRAVITY * dt
          s.pos.addScaledVector(s.vel, dt)
          const w = s.ang.length()
          if (w > 1e-4) {
            tmp.q.setFromAxisAngle(tmp.v.copy(s.ang).multiplyScalar(1 / w), w * dt)
            s.quat.premultiply(tmp.q).normalize()
          }
          tmp.m.makeRotationFromQuaternion(s.quat)
          const e = tmp.m.elements
          const ext = Math.abs(e[1]) * s.half.x + Math.abs(e[5]) * s.half.y + Math.abs(e[9]) * s.half.z
          const minY = floor + ext + 0.01
          if (s.pos.y <= minY) {
            s.pos.y = minY
            if (s.vel.y < 0) {
              const impact = -s.vel.y
              s.vel.y = impact > 6.5 ? impact * 0.36 : 0
              s.vel.x *= 0.7
              s.vel.z *= 0.7
              s.ang.multiplyScalar(0.7)
              if (impact <= 6.5 && Math.hypot(s.vel.x, s.vel.z) < 0.5 && s.ang.length() < 1.2) s.rest = true
            }
            s.vel.x *= 1 - 2.6 * dt
            s.vel.z *= 1 - 2.6 * dt
            s.ang.multiplyScalar(1 - 3.2 * dt)
          }
        }
        s.object.position.copy(s.pos)
        s.object.quaternion.copy(s.quat)
      }
      if (!engine.detached) {
        S.mode = 'reassemble'
        S.t = 0
        S.delay = 0.05
      }
      return
    }

    // rearmado: las piezas vuelan de vuelta a su sitio
    S.t += dt
    const alpha = clamp((S.t - S.delay) / REASSEMBLE_TIME, 0, 1)
    const kk = alpha * alpha * (3 - 2 * alpha)
    for (const s of S.sims) {
      s.syncTarget?.()
      s.object.position.lerpVectors(s.pos, s.targetPos, kk)
      s.object.quaternion.slerpQuaternions(s.quat, s.targetQuat, kk)
      s.object.scale.setScalar(1 + Math.sin(Math.PI * alpha) * 0.07)
    }
    if (alpha >= 1) {
      for (const s of S.sims) s.object.scale.setScalar(1)
      clear()
      S.mode = 'attached'
      S.t = 0
      brokenRef.current = false
    }
  })

  return brokenRef
}
