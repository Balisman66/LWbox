import * as THREE from 'three'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'

export const APPLE_OBJ_URL = '/models/apple/apple.obj'
export const APPLE_TEX_URL = '/models/apple/Handle1Tex.png'

export interface AppleAsset {
  geometry: THREE.BufferGeometry
  material: THREE.MeshPhysicalMaterial
}

let cachedPromise: Promise<AppleAsset> | null = null

/**
 * Carga, centra y normaliza el modelo 3D apple.obj con su textura Handle1Tex.png.
 * Se comparte una sola geometría y material entre todas las manzanas flotantes.
 */
export function loadAppleAsset(): Promise<AppleAsset> {
  if (cachedPromise) return cachedPromise

  cachedPromise = (async () => {
    const objLoader = new OBJLoader()
    const texLoader = new THREE.TextureLoader()

    const [obj, texture] = await Promise.all([
      objLoader.loadAsync(APPLE_OBJ_URL),
      texLoader.loadAsync(APPLE_TEX_URL),
    ])

    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    texture.needsUpdate = true

    let foundGeo: THREE.BufferGeometry | null = null
    obj.traverse((child) => {
      if (!foundGeo && child instanceof THREE.Mesh && child.geometry) {
        foundGeo = child.geometry.clone()
      }
    })

    if (!foundGeo) {
      throw new Error('No mesh geometry found in apple.obj')
    }

    const geometry = foundGeo as THREE.BufferGeometry
    geometry.computeBoundingBox()
    const box = geometry.boundingBox
    if (box) {
      const center = new THREE.Vector3()
      const size = new THREE.Vector3()
      box.getCenter(center)
      box.getSize(size)
      geometry.translate(-center.x, -center.y, -center.z)
      const maxDim = Math.max(size.x, size.y, size.z, 0.001)
      const scale = 1 / maxDim
      geometry.scale(scale, scale, scale)
    }
    geometry.computeVertexNormals()

    const material = new THREE.MeshPhysicalMaterial({
      map: texture,
      roughness: 0.28,
      metalness: 0.05,
      clearcoat: 0.65,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.15,
    })

    return { geometry, material }
  })().catch((err) => {
    cachedPromise = null
    throw err
  })

  return cachedPromise
}
