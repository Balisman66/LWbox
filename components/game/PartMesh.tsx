'use client'

import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { AppleAsset } from '@/lib/game/apple'
import type { PartDef } from '@/lib/game/types'
import type { TextureBundle } from '@/lib/game/textures'

export const APPLE_WORLD_SCALE = 2.05

interface Props {
  def: PartDef
  textures: TextureBundle
  apple?: AppleAsset | null
  hideBaseplate?: boolean
  register: (id: number, node: THREE.Object3D | null) => void
}

function buildGeometry(def: PartDef): THREE.BufferGeometry {
  switch (def.shape) {
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 20, 14)
    case 'cyl':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 28)
    case 'cone':
      return new THREE.ConeGeometry(0.5, 1, 24)
    case 'coin':
      return new THREE.SphereGeometry(0.48, 16, 12)
    default: {
      const g = new THREE.BoxGeometry(def.sx, def.sy, def.sz)
      if (def.studs && !def.texture) {
        // Escala las UV por cara para que cada stud mida 1 unidad (tile de 4x4 studs)
        const uv = g.attributes.uv as THREE.BufferAttribute
        const dims: [number, number][] = [
          [def.sz, def.sy],
          [def.sz, def.sy],
          [def.sx, def.sz],
          [def.sx, def.sz],
          [def.sx, def.sy],
          [def.sx, def.sy],
        ]
        for (let face = 0; face < 6; face++) {
          for (let v = 0; v < 4; v++) {
            const i = face * 4 + v
            uv.setXY(i, (uv.getX(i) * dims[face][0]) / 4, (uv.getY(i) * dims[face][1]) / 4)
          }
        }
        uv.needsUpdate = true
      }
      return g
    }
  }
}

function buildMaterial(def: PartDef, textures: TextureBundle): THREE.Material | THREE.Material[] {
  if (def.coin) {
    // Fallback shiny red apple material if OBJ hasn't finished loading
    return new THREE.MeshPhysicalMaterial({
      color: '#dc2626',
      roughness: 0.28,
      metalness: 0.05,
      clearcoat: 0.65,
      clearcoatRoughness: 0.14,
    })
  }

  let map: THREE.Texture | null = null
  if (def.texture === 'spawn') map = textures.spawn
  else if (def.texture === 'checkpoint') map = textures.checkpoint
  else if (def.studs && def.shape === 'box') map = textures.studs

  const color = def.texture ? '#ffffff' : def.color
  let mat: THREE.MeshStandardMaterial
  if (def.material === 'neon') {
    // barniz brillante sobre el neón: la lava y los pads reflejan el cielo
    mat = new THREE.MeshPhysicalMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.85,
      roughness: 0.32,
      metalness: 0,
      map,
      clearcoat: 0.6,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.9,
    })
  } else if (def.material === 'metal') {
    mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.1,
      roughness: 0.2,
      metalness: 0.92,
      map,
      envMapIntensity: 1.7,
    })
  } else if (def.material === 'glass') {
    mat = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.04,
      metalness: 0,
      transparent: true,
      opacity: 0.42,
      envMapIntensity: 1.9,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
    })
  } else {
    // plástico clásico con barniz: refleja el cielo 360 como en Roblox
    mat = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.44,
      metalness: 0,
      map,
      clearcoat: 0.32,
      clearcoatRoughness: 0.26,
      envMapIntensity: 1.05,
    })
  }
  if (def.transparency < 1) {
    mat.transparent = true
    mat.opacity = def.transparency
  }
  return mat
}

function PartMeshInner({ def, textures, apple, hideBaseplate = false, register }: Props) {
  const isBaseplate = def.sx >= 240 && def.sz >= 200 && def.sy <= 3 && def.y <= 0
  const mesh = useMemo(() => {
    if (def.coin && apple) {
      const m = new THREE.Mesh(apple.geometry, apple.material)
      m.position.set(def.x, def.y, def.z)
      m.scale.setScalar(APPLE_WORLD_SCALE)
      m.castShadow = true
      m.receiveShadow = false
      return m
    }
    const m = new THREE.Mesh(buildGeometry(def), buildMaterial(def, textures))
    m.position.set(def.x, def.y, def.z)
    if (def.rotY) m.rotation.y = def.rotY
    if (def.coin) m.scale.setScalar(APPLE_WORLD_SCALE)
    else if (def.shape !== 'box') m.scale.set(def.sx, def.sy, def.sz)
    // partes con transparencia 0: solo collider invisible (placa de spawn y casa clasica)
    if (def.transparency <= 0) m.visible = false
    m.castShadow = !def.coin && def.shape !== 'sphere'
    m.receiveShadow = def.collide && !def.coin
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apple])

  useEffect(() => {
    if (isBaseplate && def.transparency > 0) {
      mesh.visible = !hideBaseplate
    }
  }, [mesh, isBaseplate, hideBaseplate, def.transparency])

  return <primitive object={mesh} ref={(node: THREE.Object3D | null) => register(def.id, node)} />
}

export const PartMesh = memo(PartMeshInner)
