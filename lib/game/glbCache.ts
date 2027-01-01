import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

const gltfCache = new Map<string, GLTF>()
const gltfPromises = new Map<string, Promise<GLTF>>()

const texCache = new Map<string, THREE.Texture>()
const texPromises = new Map<string, Promise<THREE.Texture>>()

let sharedGltfLoader: GLTFLoader | null = null
let sharedTexLoader: THREE.TextureLoader | null = null

function getGltfLoader(): GLTFLoader {
  if (!sharedGltfLoader) sharedGltfLoader = new GLTFLoader()
  return sharedGltfLoader
}

function getTexLoader(): THREE.TextureLoader {
  if (!sharedTexLoader) sharedTexLoader = new THREE.TextureLoader()
  return sharedTexLoader
}

/**
 * Carga y cachea un modelo GLB una sola vez de forma asincrona,
 * sin usar Suspense ni bloquear el arbol de React Three Fiber al cambiar temas.
 */
export function loadCachedGLTF(url: string): Promise<GLTF> {
  const cached = gltfCache.get(url)
  if (cached) return Promise.resolve(cached)
  const pending = gltfPromises.get(url)
  if (pending) return pending

  const promise = new Promise<GLTF>((resolve, reject) => {
    getGltfLoader().load(
      url,
      (gltf) => {
        gltfCache.set(url, gltf)
        gltfPromises.delete(url)
        resolve(gltf)
      },
      undefined,
      (err) => {
        gltfPromises.delete(url)
        reject(err)
      },
    )
  })
  gltfPromises.set(url, promise)
  return promise
}

export function getCachedGLTF(url: string): GLTF | null {
  return gltfCache.get(url) ?? null
}

/**
 * Carga y cachea una textura una sola vez sin suspender el render 3D.
 */
export function loadCachedTexture(url: string): Promise<THREE.Texture> {
  const cached = texCache.get(url)
  if (cached) return Promise.resolve(cached)
  const pending = texPromises.get(url)
  if (pending) return pending

  const promise = new Promise<THREE.Texture>((resolve, reject) => {
    getTexLoader().load(
      url,
      (tex) => {
        texCache.set(url, tex)
        texPromises.delete(url)
        resolve(tex)
      },
      undefined,
      (err) => {
        texPromises.delete(url)
        reject(err)
      },
    )
  })
  texPromises.set(url, promise)
  return promise
}

export function getCachedTexture(url: string): THREE.Texture | null {
  return texCache.get(url) ?? null
}
