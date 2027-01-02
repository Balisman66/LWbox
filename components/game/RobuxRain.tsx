'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { GameEngine } from '@/lib/game/engine'
import type { TextureBundle } from '@/lib/game/textures'
import type { RobuxDropRecord } from '@/lib/firebase/adminChat'
import { computeRobuxDropSpawns, ROBUX_SPAWN_STRIDE } from '@/lib/game/runtimeWorker'
import { runWhenIdle } from '@/lib/game/cacheCleanup'

interface RainCoin {
  id: string
  x: number
  y: number
  z: number
  vy: number
  rotY: number
  rotZ: number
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

const MAX_POOL_COINS = 120
const MAX_POOL_BEACONS = 16
const RAIN_GRAVITY = 44
const MAGNET_RADIUS = 10.5
const SINGLE_MAGNET_RADIUS = 5.5
const MAGNET_ACCEL = 135
const MAGNET_MAX_SPEED = 64
const MAGNET_PICKUP = 1.9
const COIN_LIFETIME = 28
const SINGLE_DROP_LIFETIME = 90

function buildCoinCapsGeometry(): THREE.BufferGeometry {
  const front = new THREE.CircleGeometry(0.5, 40)
  front.translate(0, 0, 0.5)
  const back = new THREE.CircleGeometry(0.5, 40)
  back.rotateY(Math.PI)
  back.translate(0, 0, -0.5)
  const merged = mergeGeometries([front, back], false)
  front.dispose()
  back.dispose()
  if (merged) {
    merged.computeBoundingSphere()
    return merged
  }
  return new THREE.CircleGeometry(0.5, 40)
}

/**
 * Lluvia de monedas Robux activada únicamente por el Admin (Drop Robux / Sky Rain).
 * Usa pool InstancedMesh (3 draw calls en total) + Web Worker multihilo + precalentamiento GPU 1x1
 * para que la primera activación jamás trabe el juego.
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
  const { gl, camera, scene } = useThree()
  const edgeRef = useRef<THREE.InstancedMesh>(null)
  const faceRef = useRef<THREE.InstancedMesh>(null)
  const beaconRef = useRef<THREE.InstancedMesh>(null)
  const seenDropIdsRef = useRef<Set<string>>(new Set())
  const coinsRef = useRef<RainCoin[]>([])
  const onCollectRef = useRef(onCollect)
  onCollectRef.current = onCollect
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const shared = useMemo(() => {
    const edgeGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 40, 1, true)
    edgeGeo.rotateX(Math.PI / 2)
    const faceGeo = buildCoinCapsGeometry()

    const edgeMat = new THREE.MeshStandardMaterial({
      color: '#e2a514',
      emissive: '#6e4600',
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.75,
      envMapIntensity: 1.1,
    })
    const faceMat = new THREE.MeshStandardMaterial({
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

    return { edgeGeo, faceGeo, edgeMat, faceMat, beaconGeo, beaconMat }
  }, [textures.robux])

  // Pre-compila shaders y sube textura Robux a la GPU en idle con target 1x1 invisible
  useEffect(() => {
    const cancel = runWhenIdle(() => {
      try {
        if (textures.robux) gl.initTexture(textures.robux)
        const rt = new THREE.WebGLRenderTarget(1, 1)
        const warmScene = new THREE.Scene()
        warmScene.environment = scene.environment
        const hemi = new THREE.HemisphereLight('#ffffff', '#444444', 1)
        const dir = new THREE.DirectionalLight('#ffffff', 1.2)
        dir.position.set(2, 4, 3)
        warmScene.add(hemi, dir)

        const warmCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
        warmCam.position.set(0, 0, 6)
        warmCam.lookAt(0, 0, 0)

        const wEdge = new THREE.InstancedMesh(shared.edgeGeo, shared.edgeMat, 1)
        const wFace = new THREE.InstancedMesh(shared.faceGeo, shared.faceMat, 1)
        const wBeacon = new THREE.InstancedMesh(shared.beaconGeo, shared.beaconMat, 1)
        wEdge.setMatrixAt(0, new THREE.Matrix4())
        wFace.setMatrixAt(0, new THREE.Matrix4())
        wBeacon.setMatrixAt(0, new THREE.Matrix4())
        wEdge.instanceMatrix.needsUpdate = true
        wFace.instanceMatrix.needsUpdate = true
        wBeacon.instanceMatrix.needsUpdate = true
        warmScene.add(wEdge, wFace, wBeacon)

        const prevTarget = gl.getRenderTarget()
        const prevAutoClear = gl.autoClear
        try {
          gl.compile(warmScene, warmCam)
          gl.setRenderTarget(rt)
          gl.autoClear = true
          gl.render(warmScene, warmCam)
        } finally {
          gl.setRenderTarget(prevTarget)
          gl.autoClear = prevAutoClear
          rt.dispose()
          wEdge.dispose()
          wFace.dispose()
          wBeacon.dispose()
        }
      } catch {
        // Fallback harmlessly if context lost
      }
    }, 1200)

    return () => {
      cancel()
      coinsRef.current = []
      shared.edgeGeo.dispose()
      shared.faceGeo.dispose()
      shared.edgeMat.dispose()
      shared.faceMat.dispose()
      shared.beaconGeo.dispose()
      shared.beaconMat.dispose()
    }
  }, [gl, camera, scene, shared, textures.robux])

  // Calcula spawns de Drop Robux en Web Worker multihilo sin congelar la escena
  useEffect(() => {
    let cancelled = false

    for (const drop of drops) {
      if (seenDropIdsRef.current.has(drop.id)) continue
      seenDropIdsRef.current.add(drop.id)

      const count = Math.max(1, Math.min(30, Math.round(drop.count)))
      void computeRobuxDropSpawns(drop.id, drop.x, drop.y, drop.z, count, drop.valuePerCoin).then(
        (buf) => {
          if (cancelled) return
          const spawnCount = Math.floor(buf.length / ROBUX_SPAWN_STRIDE)
          for (let i = 0; i < spawnCount; i++) {
            if (coinsRef.current.length >= MAX_POOL_COINS) {
              coinsRef.current.shift()
            }
            const o = i * ROBUX_SPAWN_STRIDE
            const isSingle = buf[o + 7] > 0.5
            coinsRef.current.push({
              id: `${drop.id}_${i}`,
              x: buf[o + 0],
              y: buf[o + 1],
              z: buf[o + 2],
              groundY: buf[o + 3],
              vy: buf[o + 4],
              rotY: buf[o + 5],
              rotZ: 0,
              phase: buf[o + 6],
              isSingle,
              value: buf[o + 8],
              bornAt: engine.clock,
              lifetime: isSingle ? SINGLE_DROP_LIFETIME : COIN_LIFETIME,
              bounced: false,
              attract: false,
              attractSpeed: 0,
              collected: false,
              collectedAt: -1,
            })
          }
        },
      )
    }

    return () => {
      cancelled = true
    }
  }, [drops, engine])

  useFrame((_, rawDt) => {
    const edgeMesh = edgeRef.current
    const faceMesh = faceRef.current
    const beaconMesh = beaconRef.current
    if (!edgeMesh || !faceMesh || !beaconMesh) return

    const coins = coinsRef.current
    if (coins.length === 0) {
      if (edgeMesh.count !== 0) {
        edgeMesh.count = 0
        faceMesh.count = 0
        beaconMesh.count = 0
      }
      return
    }

    const dt = Math.min(Math.max(rawDt, 0), 0.05)
    const px = engine.pos.x
    const py = engine.pos.y
    const pz = engine.pos.z
    const clock = engine.clock
    const keep: RainCoin[] = []
    let coinIdx = 0
    let beaconIdx = 0

    for (let i = 0; i < coins.length; i++) {
      const c = coins[i]
      const age = clock - c.bornAt

      if (c.collected) {
        const t = clock - c.collectedAt
        if (t < 0.2) {
          const k = Math.max(0.02, 1 - t / 0.2)
          c.rotY += dt * 28
          if (coinIdx < MAX_POOL_COINS) {
            dummy.position.set(c.x, c.y, c.z)
            dummy.rotation.set(0, c.rotY, c.rotZ)
            dummy.scale.set(2.4 * k, 2.4 * k, 0.42 * k)
            dummy.updateMatrix()
            edgeMesh.setMatrixAt(coinIdx, dummy.matrix)
            faceMesh.setMatrixAt(coinIdx, dummy.matrix)
            coinIdx++
          }
          keep.push(c)
        }
        continue
      }

      if (age > c.lifetime) continue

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

      const visible = age > c.lifetime - 3 ? Math.floor(clock * 10) % 2 === 0 : true
      c.rotY += dt * (c.attract ? 26 : 3.2)
      c.rotZ = c.attract ? Math.sin(clock * 32 + c.phase) * 0.16 : 0

      if (visible && coinIdx < MAX_POOL_COINS) {
        dummy.position.set(c.x, c.y, c.z)
        dummy.rotation.set(0, c.rotY, c.rotZ)
        dummy.scale.set(2.4, 2.4, 0.42)
        dummy.updateMatrix()
        edgeMesh.setMatrixAt(coinIdx, dummy.matrix)
        faceMesh.setMatrixAt(coinIdx, dummy.matrix)
        coinIdx++
      }

      if (visible && c.isSingle && !c.attract && beaconIdx < MAX_POOL_BEACONS) {
        dummy.position.set(c.x, c.groundY + 19, c.z)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        beaconMesh.setMatrixAt(beaconIdx, dummy.matrix)
        beaconIdx++
      }

      keep.push(c)
    }

    coinsRef.current = keep
    edgeMesh.count = coinIdx
    faceMesh.count = coinIdx
    beaconMesh.count = beaconIdx
    edgeMesh.instanceMatrix.needsUpdate = true
    faceMesh.instanceMatrix.needsUpdate = true
    beaconMesh.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      <instancedMesh
        ref={edgeRef}
        args={[shared.edgeGeo, shared.edgeMat, MAX_POOL_COINS]}
        count={0}
        frustumCulled={false}
      />
      <instancedMesh
        ref={faceRef}
        args={[shared.faceGeo, shared.faceMat, MAX_POOL_COINS]}
        count={0}
        frustumCulled={false}
      />
      <instancedMesh
        ref={beaconRef}
        args={[shared.beaconGeo, shared.beaconMat, MAX_POOL_BEACONS]}
        count={0}
        frustumCulled={false}
      />
    </group>
  )
}
