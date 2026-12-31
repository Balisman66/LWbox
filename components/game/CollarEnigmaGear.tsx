'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

export type CollarEnigmaVariant = 'ethereal' | 'puzzle'

const VARIANT_URL: Record<CollarEnigmaVariant, string> = {
  ethereal: '/roblox/models/collar-enigma.glb',
  puzzle: '/roblox/models/collar-enigma-puzzle.glb',
}

// Clips that run cleanly together against the player's chest without torso clipping
const ETHEREAL_CLIPS = ['idle_sway', 'clasp_open_close', 'ethereal_legendary'] as const

interface CachedCollarAsset {
  scene: THREE.Group
  animations: THREE.AnimationClip[]
}

const cachedPromises = new Map<CollarEnigmaVariant, Promise<CachedCollarAsset>>()
const cachedAssets = new Map<CollarEnigmaVariant, CachedCollarAsset>()

function loadCollarAsset(variant: CollarEnigmaVariant): Promise<CachedCollarAsset> {
  const ready = cachedAssets.get(variant)
  if (ready) return Promise.resolve(ready)
  const inflight = cachedPromises.get(variant)
  if (inflight) return inflight
  const loader = new GLTFLoader()
  const promise = new Promise<CachedCollarAsset>((resolve, reject) => {
    loader.load(
      VARIANT_URL[variant],
      (gltf: GLTF) => {
        const asset: CachedCollarAsset = {
          scene: gltf.scene,
          animations: gltf.animations ?? [],
        }
        cachedAssets.set(variant, asset)
        resolve(asset)
      },
      undefined,
      (err) => {
        cachedPromises.delete(variant)
        reject(err)
      },
    )
  })
  cachedPromises.set(variant, promise)
  return promise
}

// Back shoulder/neck strap connecting the GLB chain ends (x = +/-0.888, y = 1.005, z = 0.575)
const BACK_STRAP_GEO = (() => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.885, 1.005, 0.572),
    new THREE.Vector3(-0.92, 1.015, 0.24),
    new THREE.Vector3(-0.88, 1.015, -0.34),
    new THREE.Vector3(-0.56, 1.015, -0.52),
    new THREE.Vector3(0, 1.015, -0.54),
    new THREE.Vector3(0.56, 1.015, -0.52),
    new THREE.Vector3(0.88, 1.015, -0.34),
    new THREE.Vector3(0.92, 1.015, 0.24),
    new THREE.Vector3(0.885, 1.005, 0.572),
  ])
  return new THREE.TubeGeometry(curve, 28, 0.032, 6, false)
})()

const BACK_STRAP_MAT = new THREE.MeshStandardMaterial({
  color: '#343a4d',
  metalness: 0.78,
  roughness: 0.3,
})

function optimizeInstance(root: THREE.Group, variant: CollarEnigmaVariant): THREE.Material[] {
  const clonedMaterials: THREE.Material[] = []
  const matCache = new Map<THREE.Material, THREE.Material>()

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return

    const name = mesh.name || mesh.parent?.name || ''
    const isFx =
      name.includes('Aura_Ring') ||
      name.includes('Spark_') ||
      name.includes('Ethereal_Gem') ||
      name.includes('Evil_Gem')
    mesh.castShadow = !isFx
    mesh.receiveShadow = false
    mesh.frustumCulled = false

    const srcMat = mesh.material
    if (srcMat instanceof THREE.MeshStandardMaterial) {
      let opt = matCache.get(srcMat)
      if (!opt) {
        const cloned = srcMat.clone()
        const isEmissive =
          cloned.emissive.r > 0 || cloned.emissive.g > 0 || cloned.emissive.b > 0

        if (variant === 'puzzle') {
          if (isEmissive || name.includes('Evil_Gem')) {
            cloned.emissiveIntensity = 2.2
            cloned.roughness = 0.12
            cloned.metalness = 0.3
          } else if (name.includes('Glyph_')) {
            // Bright brushed silver for the puzzle glyph pieces
            cloned.color.set('#cfd6e3')
            cloned.metalness = 0.85
            cloned.roughness = 0.2
          } else {
            // Lift ultra-dark PBR chrome chain/bail
            cloned.color.set('#343a4d')
            cloned.metalness = 0.78
            cloned.roughness = 0.3
          }
        } else {
          if (!isEmissive) {
            cloned.color.set('#343a4d')
            cloned.metalness = 0.78
            cloned.roughness = 0.3
          } else if (name.includes('Ethereal_Gem')) {
            cloned.emissiveIntensity = 2.6
            cloned.roughness = 0.1
            cloned.metalness = 0.4
          } else if (name.includes('Aura_Ring') || name.includes('Spark_')) {
            cloned.emissiveIntensity = 2.0
            cloned.roughness = 0.12
            cloned.metalness = 0.35
          } else {
            cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity, 1.35)
            cloned.metalness = 0.82
            cloned.roughness = 0.18
          }
        }

        opt = cloned
        matCache.set(srcMat, opt)
        clonedMaterials.push(opt)
      }
      mesh.material = opt
    }
  })

  return clonedMaterials
}

interface PuzzleSeqState {
  phase: 'open' | 'close' | 'laugh'
  timer: number
  durations: { open: number; close: number; laugh: number }
  actions: {
    open: THREE.AnimationAction | null
    close: THREE.AnimationAction | null
    laugh: THREE.AnimationAction | null
  }
}

export function CollarEnigmaGear({ variant = 'ethereal' }: { variant?: CollarEnigmaVariant }) {
  const [asset, setAsset] = useState<CachedCollarAsset | null>(() => cachedAssets.get(variant) ?? null)
  const mixerRef = useRef<THREE.AnimationMixer | null>(null)
  const seqRef = useRef<PuzzleSeqState | null>(null)

  useEffect(() => {
    const ready = cachedAssets.get(variant) ?? null
    setAsset(ready)
    if (ready) return
    let cancelled = false
    loadCollarAsset(variant)
      .then((loaded) => {
        if (!cancelled) setAsset(loaded)
      })
      .catch(() => {
        // Silently ignore transient fetch failures
      })
    return () => {
      cancelled = true
    }
  }, [variant])

  const instance = useMemo(() => {
    if (!asset) return null
    const clone = asset.scene.clone(true)
    const materials = optimizeInstance(clone, variant)
    return { clone, materials, animations: asset.animations }
  }, [asset, variant])

  useEffect(() => {
    if (!instance) return
    const mixer = new THREE.AnimationMixer(instance.clone)
    mixerRef.current = mixer
    seqRef.current = null

    if (variant === 'ethereal') {
      const clipSet = new Set<string>(ETHEREAL_CLIPS)
      for (const clip of instance.animations) {
        if (!clipSet.has(clip.name)) continue
        const action = mixer.clipAction(clip)
        action.setLoop(THREE.LoopRepeat, Infinity)
        action.play()
      }
    } else {
      const findAction = (name: string) => {
        const clip = instance.animations.find((c) => c.name === name)
        if (!clip || clip.tracks.length === 0) return { action: null, dur: 1 }
        const action = mixer.clipAction(clip)
        action.setLoop(THREE.LoopOnce, 1)
        action.clampWhenFinished = true
        return { action, dur: clip.duration }
      }
      const open = findAction('puzzle_open')
      const close = findAction('puzzle_close')
      const laugh = findAction('evil_laugh')
      seqRef.current = {
        phase: 'open',
        timer: 0,
        durations: { open: open.dur, close: close.dur, laugh: laugh.dur },
        actions: { open: open.action, close: close.action, laugh: laugh.action },
      }
      open.action?.reset().play()
    }

    return () => {
      mixer.stopAllAction()
      mixer.uncacheRoot(instance.clone)
      mixerRef.current = null
      seqRef.current = null
      for (const m of instance.materials) m.dispose()
    }
  }, [instance, variant])

  useFrame((_, rawDt) => {
    const mixer = mixerRef.current
    if (!mixer) return
    const dt = Math.min(rawDt, 0.05)
    mixer.update(dt)

    const seq = seqRef.current
    if (!seq) return
    seq.timer += dt
    if (seq.phase === 'open' && seq.timer >= seq.durations.open + 0.65) {
      seq.phase = 'close'
      seq.timer = 0
      seq.actions.open?.stop()
      seq.actions.close?.reset().play()
    } else if (seq.phase === 'close' && seq.timer >= seq.durations.close + 0.2) {
      seq.phase = 'laugh'
      seq.timer = 0
      seq.actions.close?.stop()
      seq.actions.laugh?.reset().play()
    } else if (seq.phase === 'laugh' && seq.timer >= seq.durations.laugh + 0.9) {
      seq.phase = 'open'
      seq.timer = 0
      seq.actions.laugh?.stop()
      seq.actions.open?.reset().play()
    }
  })

  if (!instance) return null

  return (
    <group>
      {/* Back neck chain completing the collar around the shoulders */}
      <mesh geometry={BACK_STRAP_GEO} material={BACK_STRAP_MAT} />
      {/* Animated GLB pendant positioned flush at the collarbone and chest */}
      <group position={[0, 0.65, variant === 'puzzle' ? 0.59 : 0.575]} scale={0.37}>
        <primitive object={instance.clone} />
      </group>
    </group>
  )
}
