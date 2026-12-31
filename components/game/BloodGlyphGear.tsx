'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

const BLOOD_GLYPH_URL = '/roblox/models/blood-glyph-ethereal.glb'

interface CachedBloodAsset {
  scene: THREE.Group
  clips: THREE.AnimationClip[]
}

let cachedPromise: Promise<CachedBloodAsset> | null = null
let cachedAsset: CachedBloodAsset | null = null

function loadBloodAsset(): Promise<CachedBloodAsset> {
  if (cachedAsset) return Promise.resolve(cachedAsset)
  if (cachedPromise) return cachedPromise
  const loader = new GLTFLoader()
  cachedPromise = new Promise<CachedBloodAsset>((resolve, reject) => {
    loader.load(
      BLOOD_GLYPH_URL,
      (gltf: GLTF) => {
        const clips: THREE.AnimationClip[] = []
        for (const c of gltf.animations ?? []) {
          if (c.name === 'blood_pulse') {
            // Avoid overlapping Blood_Gem.scale with ethereal_legendary
            const tracks = c.tracks.filter((t) => !/^Blood_Gem\.scale$/.test(t.name))
            if (tracks.length > 0) clips.push(new THREE.AnimationClip(c.name, c.duration, tracks))
          } else {
            clips.push(c)
          }
        }
        const asset: CachedBloodAsset = { scene: gltf.scene, clips }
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

function optimizeInstance(root: THREE.Group): THREE.Material[] {
  const clonedMaterials: THREE.Material[] = []
  const matCache = new Map<THREE.Material, THREE.Material>()

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    const name = mesh.name || mesh.parent?.name || ''
    mesh.castShadow = false
    mesh.receiveShadow = false
    mesh.frustumCulled = false

    const srcMat = mesh.material
    if (srcMat instanceof THREE.MeshStandardMaterial) {
      let opt = matCache.get(srcMat)
      if (!opt) {
        const cloned = srcMat.clone()
        if (srcMat.name === 'Blood_Liquid_Metal' || name.includes('Blood_Glyph')) {
          cloned.color.set('#8f0b1e')
          cloned.emissive.set('#5c0512')
          cloned.emissiveIntensity = 1.25
          cloned.metalness = 0.55
          cloned.roughness = 0.16
        } else if (srcMat.name === 'Blood_Core_Glow' || name.includes('Blood_Gem') || name.includes('Blood_Drop')) {
          cloned.emissiveIntensity = 2.6
          cloned.metalness = 0.35
          cloned.roughness = 0.1
        } else {
          // Ethereal_Glow (Aura_Ring + Spark_0..4)
          cloned.emissiveIntensity = 2.1
          cloned.metalness = 0.35
          cloned.roughness = 0.12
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

export function BloodGlyphGear() {
  const [asset, setAsset] = useState<CachedBloodAsset | null>(() => cachedAsset)
  const floatRef = useRef<THREE.Group>(null)
  const mixerRef = useRef<THREE.AnimationMixer | null>(null)
  const phaseOffset = useMemo(() => Math.random() * Math.PI * 2, [])

  useEffect(() => {
    if (asset) return
    let cancelled = false
    loadBloodAsset()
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
    const clone = asset.scene.clone(true)
    const materials = optimizeInstance(clone)
    return { clone, materials, clips: asset.clips }
  }, [asset])

  useEffect(() => {
    if (!instance) return
    const mixer = new THREE.AnimationMixer(instance.clone)
    mixerRef.current = mixer
    for (const clip of instance.clips) {
      const action = mixer.clipAction(clip)
      action.setLoop(THREE.LoopRepeat, Infinity)
      action.play()
    }
    return () => {
      mixer.stopAllAction()
      mixer.uncacheRoot(instance.clone)
      mixerRef.current = null
      for (const m of instance.materials) m.dispose()
    }
  }, [instance])

  useFrame((state, rawDt) => {
    if (mixerRef.current) mixerRef.current.update(Math.min(rawDt, 0.05))
    if (floatRef.current) {
      floatRef.current.position.y = 1.24 + Math.sin(state.clock.elapsedTime * 2.1 + phaseOffset) * 0.08
    }
  })

  if (!instance) return null

  return (
    <group ref={floatRef} position={[0, 1.24, 0]} scale={0.46}>
      <primitive object={instance.clone} />
    </group>
  )
}
