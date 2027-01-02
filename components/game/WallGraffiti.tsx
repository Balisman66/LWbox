'use client'

import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { yieldToFrame } from '@/lib/game/cacheCleanup'
import { computeGraffitiLayout, type GraffitiInstance } from '@/lib/game/graffitiWorker'
import { warmGroupProgressive } from '@/lib/game/gpuWarm'

export interface DeathcoreGraffitiAsset {
  id: string
  url: string
  stripCheckerboard?: boolean
  sprayHalo?: boolean
}

export const DEATHCORE_GRAFFITI_ASSETS: readonly DeathcoreGraffitiAsset[] = [
  { id: 'acrania', url: '/assets/grafitty-core/deathcore/acrania.png', sprayHalo: true },
  { id: 'chelsea-grin', url: '/assets/grafitty-core/deathcore/chelsea-grin.png' },
  { id: 'despised-icon', url: '/assets/grafitty-core/deathcore/despised-icon.png' },
  { id: 'distant', url: '/assets/grafitty-core/deathcore/distant.png' },
  { id: 'dying-in-regret', url: '/assets/grafitty-core/deathcore/dying-in-regret.png' },
  { id: 'infant-annihilator', url: '/assets/grafitty-core/deathcore/infant-annihilator.png' },
  {
    id: 'job-for-a-cowboy',
    url: '/assets/grafitty-core/deathcore/job-for-a-cowboy.png',
    stripCheckerboard: true,
    sprayHalo: true,
  },
  { id: 'oceano', url: '/assets/grafitty-core/deathcore/oceano.png' },
  { id: 'shadow-of-intent', url: '/assets/grafitty-core/deathcore/shadow-of-intent.png' },
  { id: 'signs-of-the-swarm', url: '/assets/grafitty-core/deathcore/signs-of-the-swarm.png' },
  { id: 'stillbirth', url: '/assets/grafitty-core/deathcore/stillbirth.png' },
  { id: 'thy-art-is-murder', url: '/assets/grafitty-core/deathcore/thy-art-is-murder.png' },
  { id: 'whitechapel', url: '/assets/grafitty-core/deathcore/whitechapel.png' },
]

const MAX_TEX_DIM = 512
const MAX_LOGO_HEIGHT = 4.95

interface BuiltLogoBatch {
  mesh: THREE.InstancedMesh
  material: THREE.MeshStandardMaterial
  texture: THREE.CanvasTexture
}

function loadImageAsync(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = (err) => reject(err)
    img.src = url
  })
}

function buildGraffitiTexture(
  img: HTMLImageElement,
  asset: DeathcoreGraffitiAsset,
  maxAniso: number,
): { texture: THREE.CanvasTexture; aspect: number } {
  const natW = Math.max(1, img.naturalWidth || img.width)
  const natH = Math.max(1, img.naturalHeight || img.height)
  const aspect = natW / natH

  const pad = asset.sprayHalo ? 18 : 2
  const innerMax = MAX_TEX_DIM - pad * 2
  let drawW = innerMax
  let drawH = drawW / aspect
  if (drawH > innerMax) {
    drawH = innerMax
    drawW = drawH * aspect
  }
  const cw = Math.max(16, Math.round(drawW + pad * 2))
  const ch = Math.max(16, Math.round(drawH + pad * 2))

  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')!

  let source: CanvasImageSource = img
  if (asset.stripCheckerboard) {
    const tmp = document.createElement('canvas')
    tmp.width = Math.max(1, Math.round(drawW))
    tmp.height = Math.max(1, Math.round(drawH))
    const tctx = tmp.getContext('2d')!
    tctx.drawImage(img, 0, 0, tmp.width, tmp.height)
    try {
      const id = tctx.getImageData(0, 0, tmp.width, tmp.height)
      const d = id.data
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 8) continue
        const r = d[i]
        const g = d[i + 1]
        const b = d[i + 2]
        const mx = Math.max(r, g, b)
        const mn = Math.min(r, g, b)
        if (mx > 175 && mx - mn < 26) {
          d[i + 3] = 0
        }
      }
      tctx.putImageData(id, 0, 0)
    } catch {
      // Safe fallback if canvas readback fails
    }
    source = tmp
  }

  if (asset.sprayHalo) {
    ctx.save()
    ctx.shadowColor = 'rgba(244, 236, 224, 0.72)'
    ctx.shadowBlur = 10
    ctx.drawImage(source, pad, pad, drawW, drawH)
    ctx.shadowBlur = 4
    ctx.drawImage(source, pad, pad, drawW, drawH)
    ctx.restore()
  }

  ctx.drawImage(source, pad, pad, drawW, drawH)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = maxAniso
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true

  return { texture, aspect: cw / ch }
}

export function WallGraffiti({ active }: { active: boolean }) {
  const { gl, scene, camera } = useThree()
  const groupRef = useRef<THREE.Group>(null)
  const startedRef = useRef(false)
  const builtRef = useRef<BuiltLogoBatch[]>([])
  const sharedGeoRef = useRef<THREE.PlaneGeometry | null>(null)

  useEffect(() => {
    if (!active || startedRef.current) return
    startedRef.current = true
    let cancelled = false

    const maxAniso = Math.min(8, gl.capabilities.getMaxAnisotropy())
    const planeGeo = new THREE.PlaneGeometry(1, 1)
    sharedGeoRef.current = planeGeo

    const build = async () => {
      const layout = await computeGraffitiLayout(DEATHCORE_GRAFFITI_ASSETS.length, 6661337)
      if (cancelled || !groupRef.current) return

      const dummy = new THREE.Object3D()
      const tint = new THREE.Color()
      const built: BuiltLogoBatch[] = []

      for (let i = 0; i < DEATHCORE_GRAFFITI_ASSETS.length; i++) {
        if (cancelled || !groupRef.current) break
        const asset = DEATHCORE_GRAFFITI_ASSETS[i]
        const placements: GraffitiInstance[] = layout.byLogo[i] ?? []
        if (placements.length === 0) continue

        let img: HTMLImageElement
        try {
          img = await loadImageAsync(asset.url)
        } catch {
          continue
        }
        if (cancelled || !groupRef.current) break

        const { texture, aspect } = buildGraffitiTexture(img, asset, maxAniso)

        const material = new THREE.MeshStandardMaterial({
          map: texture,
          transparent: true,
          alphaTest: 0.04,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          roughness: 0.9,
          metalness: 0.0,
          envMapIntensity: 0.35,
          side: THREE.FrontSide,
        })

        const mesh = new THREE.InstancedMesh(planeGeo, material, placements.length)
        mesh.name = `graffiti-${asset.id}`
        mesh.receiveShadow = true
        mesh.castShadow = false
        mesh.frustumCulled = false

        for (let k = 0; k < placements.length; k++) {
          const p = placements[k]
          let w = p.width
          let h = w / aspect
          if (h > MAX_LOGO_HEIGHT) {
            h = MAX_LOGO_HEIGHT
            w = h * aspect
          }
          const halfH = h * 0.5
          const clampedY = Math.max(0.86 + halfH, Math.min(6.62 - halfH, p.y))

          dummy.position.set(p.x, clampedY, p.z)
          dummy.rotation.set(0, p.rotY, p.rotZ)
          dummy.scale.set(w, h, 1)
          dummy.updateMatrix()
          mesh.setMatrixAt(k, dummy.matrix)

          tint.setRGB(p.shade, p.shade * 0.99, p.shade * 0.97)
          mesh.setColorAt(k, tint)
        }
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true

        groupRef.current.add(mesh)
        built.push({ mesh, material, texture })

        await yieldToFrame()
      }

      if (cancelled) {
        for (const b of built) {
          groupRef.current?.remove(b.mesh)
          b.material.dispose()
          b.texture.dispose()
        }
        return
      }

      builtRef.current = built
      if (groupRef.current && built.length > 0) {
        await warmGroupProgressive(gl, scene, camera, groupRef.current, {
          isCancelled: () => cancelled,
          stagger: true,
          offscreenDraw: true,
        })
      }
    }

    void build()

    return () => {
      cancelled = true
    }
  }, [active, gl, scene, camera])

  useEffect(() => {
    return () => {
      for (const b of builtRef.current) {
        b.mesh.parent?.remove(b.mesh)
        b.material.dispose()
        b.texture.dispose()
      }
      builtRef.current = []
      sharedGeoRef.current?.dispose()
      sharedGeoRef.current = null
    }
  }, [])

  return <group ref={groupRef} name="deathcore-wall-graffiti" visible={active} />
}
