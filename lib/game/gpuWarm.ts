'use client'

import * as THREE from 'three'
import { yieldToFrame } from './cacheCleanup'

export interface WarmGroupOptions {
  /** Extra textures referenced inside custom shaders (e.g., onBeforeCompile uniforms) */
  extraTextures?: (THREE.Texture | null | undefined)[]
  /** Abort check if the component unmounts mid-warm */
  isCancelled?: () => boolean
  /** Yield between individual texture uploads and draw calls (default true) */
  stagger?: boolean
  /** When true, also prime a tiny 1x1 offscreen light-matched draw to force Metal/ANGLE PSO & VBO upload */
  offscreenDraw?: boolean
}

function collectGroupResources(
  root: THREE.Object3D,
  extraTextures?: (THREE.Texture | null | undefined)[],
): {
  textures: THREE.Texture[]
  meshes: (THREE.Mesh | THREE.Sprite | THREE.Points)[]
} {
  const texSet = new Set<THREE.Texture>()
  const meshes: (THREE.Mesh | THREE.Sprite | THREE.Points)[] = []

  if (extraTextures) {
    for (const t of extraTextures) {
      if (t) texSet.add(t)
    }
  }

  root.traverse((obj) => {
    const anyObj = obj as THREE.Mesh
    if (anyObj.isMesh || (obj as THREE.Sprite).isSprite || (obj as THREE.Points).isPoints) {
      meshes.push(anyObj)
      const mats = Array.isArray(anyObj.material) ? anyObj.material : [anyObj.material]
      for (const m of mats) {
        if (!m) continue
        const rec = m as unknown as Record<string, unknown>
        for (const key of [
          'map',
          'normalMap',
          'bumpMap',
          'roughnessMap',
          'metalnessMap',
          'emissiveMap',
          'alphaMap',
          'aoMap',
          'envMap',
        ]) {
          const tex = rec[key]
          if (tex instanceof THREE.Texture) texSet.add(tex)
        }
      }
    }
  })

  return { textures: Array.from(texSet), meshes }
}

/**
 * Finds primary directional & hemisphere lights in the live scene so the 1x1
 * offscreen warm render produces the exact same WebGL/Metal shader permutation.
 */
function cloneLightsForWarmScene(realScene: THREE.Scene, warmScene: THREE.Scene): void {
  warmScene.environment = realScene.environment
  warmScene.environmentIntensity = realScene.environmentIntensity
  if (realScene.fog) warmScene.fog = realScene.fog.clone()

  realScene.traverse((obj) => {
    if (obj instanceof THREE.HemisphereLight) {
      warmScene.add(new THREE.HemisphereLight(obj.color.clone(), obj.groundColor.clone(), obj.intensity))
    } else if (obj instanceof THREE.AmbientLight) {
      warmScene.add(new THREE.AmbientLight(obj.color.clone(), obj.intensity))
    } else if (obj instanceof THREE.DirectionalLight) {
      const dl = new THREE.DirectionalLight(obj.color.clone(), obj.intensity)
      dl.position.copy(obj.position)
      // Match castShadow define flag so the lit shader permutation compiles identically
      dl.castShadow = obj.castShadow
      if (obj.castShadow) {
        dl.shadow.mapSize.set(64, 64)
        dl.shadow.bias = obj.shadow.bias
      }
      warmScene.add(dl)
    }
  })
}

let warmQueue: Promise<void> = Promise.resolve()

/**
 * Progressively pre-warms textures, real-scene GLSL shaders (via compileAsync
 * with targetScene = realScene), and VBO/PSO uploads in a 1x1 offscreen target.
 *
 * Serialized via a module queue and restores gl.shadowMap.autoUpdate synchronously
 * around every offscreen draw so player and apple shadows never freeze.
 */
export function warmGroupProgressive(
  gl: THREE.WebGLRenderer,
  realScene: THREE.Scene,
  camera: THREE.Camera,
  root: THREE.Object3D,
  opts: WarmGroupOptions = {},
): Promise<void> {
  const run = async () => {
    await warmGroupProgressiveInternal(gl, realScene, camera, root, opts)
  }
  const next = warmQueue.then(run, run)
  warmQueue = next.catch(() => {})
  return next
}

async function warmGroupProgressiveInternal(
  gl: THREE.WebGLRenderer,
  realScene: THREE.Scene,
  camera: THREE.Camera,
  root: THREE.Object3D,
  opts: WarmGroupOptions = {},
): Promise<void> {
  const { extraTextures, isCancelled = () => false, stagger = true, offscreenDraw = true } = opts
  const { textures, meshes } = collectGroupResources(root, extraTextures)

  // 1) Upload textures & generate mipmaps one per frame so no single frame stalls
  for (let i = 0; i < textures.length; i++) {
    if (isCancelled()) return
    try {
      gl.initTexture(textures[i])
    } catch {
      // Safe no-op on restricted/lost contexts
    }
    if (stagger) await yieldToFrame()
  }

  if (isCancelled()) return

  // 2) Compile all material shaders against the REAL scene (lights, shadows, fog, envMap, USE_INSTANCING).
  //    Uses KHR_parallel_shader_compile via compileAsync when supported so JS stays unblocked.
  try {
    const anyGl = gl as THREE.WebGLRenderer & {
      compileAsync?: (scene: THREE.Object3D, cam: THREE.Camera, targetScene?: THREE.Scene | null) => Promise<THREE.Object3D>
    }
    if (typeof anyGl.compileAsync === 'function') {
      await anyGl.compileAsync(root, camera, realScene)
    } else {
      gl.compile(root, camera, realScene)
    }
  } catch {
    try {
      gl.compile(root, camera, realScene)
    } catch {
      // Ignore context loss quirks
    }
  }

  if (!offscreenDraw || isCancelled() || meshes.length === 0) return

  // 3) Force Metal / ANGLE / WebGL2 drivers to finalize PSO & upload VBO/IBO attributes
  //    inside a tiny 1x1 offscreen render target (zero visible pixels on screen).
  let rt: THREE.WebGLRenderTarget | null = null
  const warmScene = new THREE.Scene()

  try {
    rt = new THREE.WebGLRenderTarget(1, 1)
    const warmCam = new THREE.PerspectiveCamera(45, 1, 0.1, 200)
    warmCam.position.set(0, 2, 12)
    warmCam.lookAt(0, 0, 0)

    cloneLightsForWarmScene(realScene, warmScene)

    // Group meshes by material so we draw at most one tiny frame per unique material
    const seenMat = new Set<string>()
    const probes: THREE.Object3D[] = []
    for (const m of meshes) {
      const mat = Array.isArray(m.material) ? m.material[0] : m.material
      if (!mat) continue
      const inst = (m as THREE.InstancedMesh).isInstancedMesh ? 'inst' : 'mesh'
      const key = `${mat.uuid}:${inst}:${m.castShadow ? 1 : 0}:${m.receiveShadow ? 1 : 0}`
      if (seenMat.has(key)) continue
      seenMat.add(key)

      if ((m as THREE.InstancedMesh).isInstancedMesh) {
        const src = m as THREE.InstancedMesh
        const probe = new THREE.InstancedMesh(src.geometry, src.material, 1)
        probe.instanceMatrix = src.instanceMatrix
        probe.count = Math.min(1, src.count)
        probe.frustumCulled = false
        probe.castShadow = src.castShadow
        probe.receiveShadow = src.receiveShadow
        probes.push(probe)
      } else if ((m as THREE.Mesh).isMesh) {
        const src = m as THREE.Mesh
        const probe = new THREE.Mesh(src.geometry, src.material)
        probe.frustumCulled = false
        probe.castShadow = src.castShadow
        probe.receiveShadow = src.receiveShadow
        probes.push(probe)
      }
    }

    // Stagger 1x1 offscreen PSO draw calls (max 2 materials per frame).
    // CRITICAL: Keep gl.shadowMap.autoUpdate = false strictly synchronous around gl.render
    // (never across an await) so live shadow maps for players and apples keep updating.
    for (let i = 0; i < probes.length; i += 2) {
      if (isCancelled()) break
      const batch = probes.slice(i, i + 2)
      const batchTarget = gl.getRenderTarget()
      const batchAutoClear = gl.autoClear
      gl.shadowMap.autoUpdate = false
      try {
        for (const p of batch) warmScene.add(p)
        gl.setRenderTarget(rt)
        gl.autoClear = true
        gl.render(warmScene, warmCam)
      } finally {
        for (const p of batch) warmScene.remove(p)
        gl.setRenderTarget(batchTarget)
        gl.autoClear = batchAutoClear
        if (gl.shadowMap.enabled) {
          gl.shadowMap.autoUpdate = true
          gl.shadowMap.needsUpdate = true
        }
      }
      if (stagger && i + 2 < probes.length) await yieldToFrame()
    }
  } catch {
    // Safe fallback if driver rejects offscreen draw
  } finally {
    warmScene.traverse((obj) => {
      if (obj instanceof THREE.DirectionalLight && obj.shadow.map) {
        obj.shadow.map.dispose()
      }
    })
    if (gl.shadowMap.enabled) {
      gl.shadowMap.autoUpdate = true
      gl.shadowMap.needsUpdate = true
    }
    rt?.dispose()
  }
}
