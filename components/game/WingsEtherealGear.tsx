'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

const WINGS_ETHEREAL_URL = '/roblox/models/wings-evil-ethereal.glb'

interface CachedWingsAsset {
  scene: THREE.Group
  pulseClip: THREE.AnimationClip | null
}

let cachedPromise: Promise<CachedWingsAsset> | null = null
let cachedAsset: CachedWingsAsset | null = null

function loadWingsAsset(): Promise<CachedWingsAsset> {
  if (cachedAsset) return Promise.resolve(cachedAsset)
  if (cachedPromise) return cachedPromise
  const loader = new GLTFLoader()
  cachedPromise = new Promise<CachedWingsAsset>((resolve, reject) => {
    loader.load(
      WINGS_ETHEREAL_URL,
      (gltf: GLTF) => {
        const src =
          gltf.animations?.find((c) => c.name === 'ethereal_pulse') ??
          gltf.animations?.find((c) => c.name === 'idle_hover') ??
          null
        // Strip root wing transform tracks so symmetric flapping is driven cleanly on the back harness
        const pulseClip = src
          ? new THREE.AnimationClip(
              'ethereal_wings_fx',
              src.duration,
              src.tracks.filter(
                (t) => !/^(LeftWing|RightWing|WingsRoot)\.(position|quaternion)$/.test(t.name),
              ),
            )
          : null
        const asset: CachedWingsAsset = { scene: gltf.scene, pulseClip }
        cachedAsset = asset
        resolve(asset)
      },
      undefined,
      (err) => {
        cachedPromise = null
        reject(err)
      },
    )
  })
  return cachedPromise
}

// Shared lightweight back harness mount
const HARNESS_GEO = new THREE.BoxGeometry(0.62, 0.56, 0.18)
const CORE_GEO = new THREE.OctahedronGeometry(0.18, 0)
const HARNESS_MAT = new THREE.MeshStandardMaterial({
  color: '#32384b',
  metalness: 0.78,
  roughness: 0.3,
})
const HARNESS_CORE_MAT = new THREE.MeshStandardMaterial({
  color: '#38bdf8',
  emissive: '#06b6d4',
  emissiveIntensity: 2.0,
  metalness: 0.35,
  roughness: 0.15,
})

function optimizeWingSide(side: THREE.Object3D, matCache: Map<THREE.Material, THREE.Material>, outMats: THREE.Material[]) {
  side.position.set(0, 0, 0)
  side.rotation.set(0, 0, 0)
  side.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    const name = mesh.name || mesh.parent?.name || ''
    const isMembrane = name.includes('Panel_')
    const isCore = name.includes('Core') || name.includes('Aura')
    const isSpark = name.includes('Spark_')

    mesh.castShadow = !isCore && !isSpark && !isMembrane
    mesh.receiveShadow = false
    mesh.frustumCulled = false

    const srcMat = mesh.material
    if (srcMat instanceof THREE.MeshStandardMaterial) {
      let opt = matCache.get(srcMat)
      if (!opt) {
        const cloned = srcMat.clone()
        if (isMembrane || srcMat.name === 'Wing_Membrane_Ethereal') {
          cloned.color.set('#5a0b22')
          cloned.emissive.set('#9f1239')
          cloned.emissiveIntensity = 1.45
          cloned.transparent = true
          cloned.opacity = 0.8
          cloned.side = THREE.DoubleSide
          cloned.depthWrite = false
          cloned.metalness = 0.45
          cloned.roughness = 0.28
        } else if (isCore || srcMat.name === 'Wing_Core_Glow') {
          cloned.emissiveIntensity = 2.6
          cloned.metalness = 0.4
          cloned.roughness = 0.12
        } else if (isSpark || srcMat.name === 'Wing_Spark_Glow') {
          cloned.emissiveIntensity = 2.0
          cloned.metalness = 0.2
          cloned.roughness = 0.18
        } else {
          // Dark chrome skeletal bones
          cloned.color.set('#3a4154')
          cloned.metalness = 0.78
          cloned.roughness = 0.28
        }
        opt = cloned
        matCache.set(srcMat, opt)
        outMats.push(opt)
      }
      mesh.material = opt
    }
  })
}

export function WingsEtherealGear() {
  const [asset, setAsset] = useState<CachedWingsAsset | null>(() => cachedAsset)
  const rootRef = useRef<THREE.Group>(null)
  const leftPivotRef = useRef<THREE.Group>(null)
  const rightPivotRef = useRef<THREE.Group>(null)
  const mixerRef = useRef<THREE.AnimationMixer | null>(null)
  const phaseOffset = useMemo(() => Math.random() * Math.PI * 2, [])

  useEffect(() => {
    if (asset) return
    let cancelled = false
    loadWingsAsset()
      .then((loaded) => {
        if (!cancelled) setAsset(loaded)
      })
      .catch(() => {
        // Silently ignore transient fetch failures
      })
    return () => {
      cancelled = true
    }
  }, [asset])

  const instance = useMemo(() => {
    if (!asset) return null
    const clonedScene = asset.scene.clone(true)
    const leftWing = clonedScene.getObjectByName('LeftWing')
    const rightWing = clonedScene.getObjectByName('RightWing')
    if (!leftWing || !rightWing) return null

    const matCache = new Map<THREE.Material, THREE.Material>()
    const materials: THREE.Material[] = []
    optimizeWingSide(leftWing, matCache, materials)
    optimizeWingSide(rightWing, matCache, materials)

    return { leftWing, rightWing, materials, pulseClip: asset.pulseClip }
  }, [asset])

  useEffect(() => {
    const root = rootRef.current
    if (!instance || !root || !instance.pulseClip) return

    const mixer = new THREE.AnimationMixer(root)
    mixerRef.current = mixer
    const action = mixer.clipAction(instance.pulseClip)
    action.setLoop(THREE.LoopRepeat, Infinity)
    action.play()

    return () => {
      mixer.stopAllAction()
      mixer.uncacheRoot(root)
      mixerRef.current = null
      for (const m of instance.materials) m.dispose()
    }
  }, [instance])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    if (mixerRef.current) mixerRef.current.update(dt)

    const t = state.clock.elapsedTime + phaseOffset
    if (rootRef.current) {
      rootRef.current.position.y = 0.36 + Math.sin(t * 1.65) * 0.05
    }
    const wave = (Math.sin(t * 2.5) + 1) * 0.5
    // Sweeps symmetrically from swept back (-0.95 rad) to open wing stance (-0.12 rad)
    const leftAngleY = -0.95 + wave * 0.83
    const tiltZ = Math.sin(t * 2.5 + 0.45) * 0.06
    if (leftPivotRef.current) leftPivotRef.current.rotation.set(0, leftAngleY, tiltZ)
    if (rightPivotRef.current) rightPivotRef.current.rotation.set(0, -leftAngleY, -tiltZ)
  })

  if (!instance) return null

  return (
    <group ref={rootRef} position={[0, 0.36, -0.62]}>
      {/* Central back spine mount */}
      <mesh geometry={HARNESS_GEO} material={HARNESS_MAT} castShadow />
      <mesh geometry={CORE_GEO} material={HARNESS_CORE_MAT} position={[0, 0, -0.13]} />

      {/* Mirrored GLB wing pivots driven by symmetric flap + GLB core/aura/spark pulse */}
      <group ref={leftPivotRef} position={[-0.28, 0.06, -0.08]}>
        <group scale={2.05}>
          <primitive object={instance.leftWing} />
        </group>
      </group>
      <group ref={rightPivotRef} position={[0.28, 0.06, -0.08]}>
        <group scale={2.05}>
          <primitive object={instance.rightWing} />
        </group>
      </group>
    </group>
  )
}
