'use client'

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'

// Debe coincidir exactamente con los 6 escalones y la baldosa roja en public/lua/world.lua
const RED_X = -5.2
const RED_Z = -7.8
const PARKOUR_ROT_Y = -0.65
const RED_HALF_Z = 3.25
const STAIR_GAP = 0.55
const STAIR_W = 4.6
const STAIR_STEPS = 6
const STAIR_TOP_Y = 1.7
const STAIR_DEPTH = 0.64
const STAIR_START_Z = RED_HALF_Z + STAIR_GAP + STAIR_STEPS * STAIR_DEPTH
const RISE = STAIR_TOP_Y / STAIR_STEPS

function createWoodAndStoneTextures(maxAniso: number) {
  // Warm weathered oak/cedar wood planks
  const wc = document.createElement('canvas')
  wc.width = 256
  wc.height = 256
  const wctx = wc.getContext('2d')!
  wctx.fillStyle = '#8b5a34'
  wctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 6; i++) {
    const y0 = i * (256 / 6)
    const h = 256 / 6
    const shade = 0.88 + ((i * 37) % 19) * 0.014
    wctx.fillStyle = `rgb(${Math.round(145 * shade)},${Math.round(96 * shade)},${Math.round(58 * shade)})`
    wctx.fillRect(0, y0 + 1, 256, h - 2)
    wctx.fillStyle = 'rgba(42,24,10,0.45)'
    wctx.fillRect(0, y0, 256, 1.5)
    for (let g = 0; g < 18; g++) {
      wctx.fillStyle = g % 2 === 0 ? 'rgba(60,34,16,0.16)' : 'rgba(205,158,108,0.12)'
      const gy = y0 + 2 + ((g * 13 + i * 7) % (h - 4))
      wctx.fillRect(0, gy, 256, 1.2)
    }
  }
  const woodMap = new THREE.CanvasTexture(wc)
  woodMap.colorSpace = THREE.SRGBColorSpace
  woodMap.wrapS = THREE.RepeatWrapping
  woodMap.wrapT = THREE.RepeatWrapping
  woodMap.anisotropy = maxAniso
  woodMap.needsUpdate = true

  // Stone/slate riser texture
  const sc = document.createElement('canvas')
  sc.width = 256
  sc.height = 256
  const sctx = sc.getContext('2d')!
  sctx.fillStyle = '#6c7075'
  sctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2600; i++) {
    const x = ((i * 73) % 256)
    const y = ((i * 151) % 256)
    const v = 86 + ((i * 29) % 58)
    sctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.35)`
    sctx.fillRect(x, y, 3, 2)
  }
  const stoneMap = new THREE.CanvasTexture(sc)
  stoneMap.colorSpace = THREE.SRGBColorSpace
  stoneMap.wrapS = THREE.RepeatWrapping
  stoneMap.wrapT = THREE.RepeatWrapping
  stoneMap.anisotropy = maxAniso
  stoneMap.needsUpdate = true

  return { woodMap, stoneMap }
}

export function ParkourStairs() {
  const { gl } = useThree()
  const maxAniso = useMemo(() => Math.min(8, gl.capabilities.getMaxAnisotropy()), [gl])

  const assets = useMemo(() => {
    const { woodMap, stoneMap } = createWoodAndStoneTextures(maxAniso)
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodMap,
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.6,
    })
    const railMat = new THREE.MeshStandardMaterial({
      map: woodMap,
      color: '#d9c3a5',
      roughness: 0.62,
      metalness: 0.05,
      envMapIntensity: 0.65,
    })
    const stoneMat = new THREE.MeshStandardMaterial({
      map: stoneMap,
      roughness: 0.9,
      metalness: 0.04,
      envMapIntensity: 0.4,
    })
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d6b064',
      roughness: 0.3,
      metalness: 0.85,
      envMapIntensity: 1.2,
    })

    const treadGeo = new THREE.BoxGeometry(STAIR_W + 0.16, 0.11, STAIR_DEPTH + 0.08)
    const stringerLen = Math.hypot(STAIR_TOP_Y, STAIR_STEPS * STAIR_DEPTH) + 0.12
    const stringerAngle = Math.atan2(STAIR_TOP_Y, STAIR_STEPS * STAIR_DEPTH)
    const stringerGeo = new THREE.BoxGeometry(0.26, 0.42, stringerLen)
    const railGeo = new THREE.BoxGeometry(0.18, 0.14, stringerLen + 0.06)
    const postGeo = new THREE.BoxGeometry(0.22, 1.9, 0.22)
    const midPostGeo = new THREE.BoxGeometry(0.15, 1.75, 0.15)
    const capGeo = new THREE.BoxGeometry(0.3, 0.1, 0.3)
    const landingPadGeo = new THREE.BoxGeometry(STAIR_W + 0.8, 0.16, 0.48)

    return {
      woodMap,
      stoneMap,
      woodMat,
      railMat,
      stoneMat,
      brassMat,
      treadGeo,
      stringerGeo,
      railGeo,
      postGeo,
      midPostGeo,
      capGeo,
      landingPadGeo,
      stringerAngle,
    }
  }, [maxAniso])

  useEffect(() => {
    return () => {
      assets.woodMap.dispose()
      assets.stoneMap.dispose()
      assets.woodMat.dispose()
      assets.railMat.dispose()
      assets.stoneMat.dispose()
      assets.brassMat.dispose()
      assets.treadGeo.dispose()
      assets.stringerGeo.dispose()
      assets.railGeo.dispose()
      assets.postGeo.dispose()
      assets.midPostGeo.dispose()
      assets.capGeo.dispose()
      assets.landingPadGeo.dispose()
    }
  }, [assets])

  const endZ = STAIR_START_Z - STAIR_STEPS * STAIR_DEPTH
  const midZ = (STAIR_START_Z + endZ) * 0.5
  const midY = STAIR_TOP_Y * 0.5
  const railOffsetX = STAIR_W * 0.5 + 0.14

  return (
    <group name="parkour-entrance-stairs" position={[RED_X, 0, RED_Z]} rotation={[0, PARKOUR_ROT_Y, 0]}>
      {/* Grounded stone welcome threshold at bottom of stairs */}
      <mesh
        geometry={assets.landingPadGeo}
        material={assets.stoneMat}
        position={[0, -0.02, STAIR_START_Z + 0.24]}
        receiveShadow
      />

      {/* 6 solid stone riser bodies + overhanging timber treads */}
      {Array.from({ length: STAIR_STEPS }).map((_, s) => {
        const topY = (s + 1) * RISE
        const cz = STAIR_START_Z - (s + 0.5) * STAIR_DEPTH
        return (
          <group key={s}>
            <mesh
              position={[0, (topY - 0.05) * 0.5, cz]}
              material={assets.stoneMat}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[STAIR_W, topY + 0.05, STAIR_DEPTH + 0.04]} />
            </mesh>
            <mesh
              geometry={assets.treadGeo}
              material={assets.woodMat}
              position={[0, topY - 0.04, cz + 0.03]}
              castShadow
              receiveShadow
            />
          </group>
        )
      })}

      {/* Sloped timber stringers, vertical posts with brass finials & handrails */}
      {([-1, 1] as const).map((side) => {
        const sx = side * railOffsetX
        return (
          <group key={side} position={[sx, 0, 0]}>
            <mesh
              geometry={assets.stringerGeo}
              material={assets.stoneMat}
              position={[0, midY - 0.08, midZ]}
              rotation={[assets.stringerAngle, 0, 0]}
              castShadow
              receiveShadow
            />
            {/* Bottom newel post */}
            <mesh geometry={assets.postGeo} material={assets.railMat} position={[0, 0.9, STAIR_START_Z + 0.05]} castShadow receiveShadow />
            <mesh geometry={assets.capGeo} material={assets.brassMat} position={[0, 1.88, STAIR_START_Z + 0.05]} />
            {/* Mid baluster post */}
            <mesh geometry={assets.midPostGeo} material={assets.railMat} position={[0, midY + 0.88, midZ]} castShadow />
            {/* Top newel post flush against parkour platform 1 */}
            <mesh geometry={assets.postGeo} material={assets.railMat} position={[0, STAIR_TOP_Y + 0.85, endZ + 0.06]} castShadow receiveShadow />
            <mesh geometry={assets.capGeo} material={assets.brassMat} position={[0, STAIR_TOP_Y + 1.83, endZ + 0.06]} />
            {/* Angled handrail */}
            <mesh
              geometry={assets.railGeo}
              material={assets.railMat}
              position={[0, midY + 1.72, midZ + 0.02]}
              rotation={[assets.stringerAngle, 0, 0]}
              castShadow
            />
          </group>
        )
      })}
    </group>
  )
}
