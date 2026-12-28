'use client'

import { useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

export const SPAWN_PAD_URL = '/roblox/models/spawn-plate.glb'
export const HOUSE_URL = '/roblox/models/classic-house.glb'

// La placa SpawnLocation mide 12x12x1.02: se hunde en la baseplate para que la cara superior
// quede a y = 0.16, exactamente donde esta el collider invisible definido en world.lua.
const SPAWN_PAD_Y = 0.16 - 1.02
const SPAWN_PAD_XZ = 10

const HOUSE_POSITION: [number, number, number] = [-26, 0, 24]
const HOUSE_ROTATION = Math.PI / 2
const HOUSE_SCALE = 0.36

export function SpawnPad() {
  const gltf = useLoader(GLTFLoader, SPAWN_PAD_URL)
  const model = useMemo(() => {
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = false
      mesh.receiveShadow = true
      const mat = mesh.material as THREE.MeshStandardMaterial
      if (mat && !mat.transparent) mat.envMapIntensity = 0.55
    })
    return gltf.scene
  }, [gltf])

  return <primitive object={model} position={[0, SPAWN_PAD_Y, SPAWN_PAD_XZ]} />
}

export function ClassicHouse() {
  const gltf = useLoader(GLTFLoader, HOUSE_URL)
  const model = useMemo(() => {
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const mat = mesh.material as THREE.MeshStandardMaterial
      mat.roughness = 0.78
      mat.envMapIntensity = 0.65
      mat.needsUpdate = true
    })
    return gltf.scene
  }, [gltf])

  return (
    <primitive
      object={model}
      position={HOUSE_POSITION}
      rotation={[0, HOUSE_ROTATION, 0]}
      scale={HOUSE_SCALE}
    />
  )
}
