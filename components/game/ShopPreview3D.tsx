'use client'

import { Canvas, useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { EmoKit } from '@/lib/game/emo'
import type { EquippedGear } from '@/lib/shop/catalog'
import { getPantsMaterials, getShirtMaterials } from '@/lib/shop/textures'
import { BackpackGear, HeadGear, HeldWeapon, NecklaceGear, ShoeGear, WingsGear, WristGear } from './AvatarGear'
import { AuraEffect } from './AuraEffects'
import { PreviewTrailEffect } from './TrailEffects'

const PREVIEW_GEO = {
  torso: new THREE.BoxGeometry(2, 2, 1),
  head: new THREE.BoxGeometry(1.35, 1.25, 1.35),
  limb: new THREE.BoxGeometry(1, 1, 1),
  unit: new THREE.BoxGeometry(1, 1, 1),
}

function Mannequin({
  equipped,
  emoKit,
  yawRef,
}: {
  equipped: EquippedGear
  emoKit: EmoKit | null
  yawRef: React.MutableRefObject<number>
}) {
  const groupRef = useRef<THREE.Group>(null)

  const shirtMats = useMemo(() => getShirtMaterials(equipped.shirt), [equipped.shirt])
  const pantsMats = useMemo(() => getPantsMaterials(equipped.pants), [equipped.pants])

  const fallbackMats = useMemo(
    () => ({
      torso: new THREE.MeshStandardMaterial({ color: '#1c1f28', roughness: 0.72 }),
      leg: new THREE.MeshStandardMaterial({ color: '#15171d', roughness: 0.78 }),
      skin: new THREE.MeshStandardMaterial({ color: '#e6d2cb', roughness: 0.55 }),
      hair: new THREE.MeshStandardMaterial({ color: '#0e0d14', roughness: 0.45 }),
      purple: new THREE.MeshStandardMaterial({ color: '#7a48e0', roughness: 0.35 }),
      eye: new THREE.MeshStandardMaterial({ color: '#111116', roughness: 0.3 }),
    }),
    [],
  )

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    if (!groupRef.current) return
    yawRef.current += dt * 0.42
    groupRef.current.rotation.y = yawRef.current
  })

  const hideDefaultHair = Boolean(equipped.head || equipped.mask === 'mask-black-balaclava' || equipped.helmet)
  const hideDefaultFace = Boolean(equipped.head || equipped.mask === 'mask-black-balaclava')

  const torsoMat = shirtMats?.torso ?? emoKit?.torso ?? fallbackMats.torso
  const armUMat = shirtMats?.armU ?? emoKit?.armU ?? fallbackMats.torso
  const armLMat = shirtMats?.armL ?? emoKit?.armL ?? fallbackMats.torso
  const legUMat = pantsMats?.legU ?? emoKit?.legU ?? fallbackMats.leg
  const legLMat = pantsMats?.legL ?? emoKit?.legL ?? fallbackMats.leg

  const hasWeapon = Boolean(equipped.weapon)

  return (
    <group ref={groupRef} position={[0, -2.55, 0]}>
      {/* Torso */}
      <group position={[0, 3, 0]}>
        <mesh geometry={PREVIEW_GEO.torso} material={torsoMat} castShadow receiveShadow />
        <WingsGear id={equipped.wings} />
        <BackpackGear id={equipped.backpack} />
        <NecklaceGear id={equipped.necklace} />
      </group>

      {/* Head */}
      <group position={[0, 4.62, 0]}>
        {!equipped.head && (
          <mesh geometry={PREVIEW_GEO.head} material={emoKit?.head ?? fallbackMats.skin} castShadow />
        )}
        {!hideDefaultFace && !emoKit && (
          <>
            <mesh geometry={PREVIEW_GEO.unit} material={fallbackMats.eye} position={[-0.26, 0.08, 0.69]} scale={[0.16, 0.22, 0.04]} />
            <mesh geometry={PREVIEW_GEO.unit} material={fallbackMats.eye} position={[0.26, 0.08, 0.69]} scale={[0.16, 0.22, 0.04]} />
          </>
        )}
        {!hideDefaultHair && (
          <>
            <mesh geometry={PREVIEW_GEO.unit} material={emoKit?.hair ?? fallbackMats.hair} position={[0, 0.48, -0.02]} scale={[1.46, 0.48, 1.46]} castShadow />
            <mesh geometry={PREVIEW_GEO.unit} material={emoKit?.hair ?? fallbackMats.hair} position={[0, 0.02, -0.62]} scale={[1.44, 1.05, 0.32]} />
            <mesh geometry={PREVIEW_GEO.unit} material={emoKit?.hairStreak ?? fallbackMats.purple} position={[0.28, 0.24, 0.7]} rotation={[0, 0, -0.45]} scale={[0.14, 0.72, 0.14]} />
          </>
        )}
        <HeadGear
          headId={equipped.head}
          capId={equipped.cap}
          maskId={equipped.mask}
          helmetId={equipped.helmet}
        />
      </group>

      {/* Left Arm */}
      <group position={[-1.5, 4, 0]}>
        <mesh geometry={PREVIEW_GEO.limb} material={armUMat} position={[0, -0.5, 0]} castShadow />
        <group position={[0, -1, 0]}>
          <mesh geometry={PREVIEW_GEO.limb} material={armLMat} position={[0, -0.5, 0]} castShadow />
          <group position={[0, -0.5, 0]}>
            <WristGear id={equipped.bracelets} />
          </group>
        </group>
      </group>

      {/* Right Arm (aims forward when holding weapon) */}
      <group position={[1.5, 4, 0]} rotation={[hasWeapon ? -1.42 : 0, 0, 0]}>
        <mesh geometry={PREVIEW_GEO.limb} material={armUMat} position={[0, -0.5, 0]} castShadow />
        <group position={[0, -1, 0]}>
          <mesh geometry={PREVIEW_GEO.limb} material={armLMat} position={[0, -0.5, 0]} castShadow />
          <group position={[0, -0.5, 0]}>
            <WristGear id={equipped.bracelets} />
            {equipped.weapon && (
              <group rotation={[1.42, 0, 0]}>
                <HeldWeapon id={equipped.weapon} />
              </group>
            )}
          </group>
        </group>
      </group>

      {/* Legs & Shoes */}
      <group position={[-0.5, 2, 0]}>
        <mesh geometry={PREVIEW_GEO.limb} material={legUMat} position={[0, -0.5, 0]} castShadow />
        <group position={[0, -1.5, 0]}>
          <mesh geometry={PREVIEW_GEO.limb} material={legLMat} castShadow />
          <ShoeGear id={equipped.shoes} />
        </group>
      </group>
      <group position={[0.5, 2, 0]}>
        <mesh geometry={PREVIEW_GEO.limb} material={legUMat} position={[0, -0.5, 0]} castShadow />
        <group position={[0, -1.5, 0]}>
          <mesh geometry={PREVIEW_GEO.limb} material={legLMat} castShadow />
          <ShoeGear id={equipped.shoes} />
        </group>
      </group>

      <AuraEffect id={equipped.aura} />
      <PreviewTrailEffect id={equipped.trail} />
      {/* Pedestal disc */}
      <mesh position={[0, -0.14, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[2.55, 32]} />
        <meshStandardMaterial color="#1f2937" roughness={0.55} metalness={0.25} />
      </mesh>
    </group>
  )
}

export function ShopPreview3D({
  equipped,
  emoKit,
}: {
  equipped: EquippedGear
  emoKit: EmoKit | null
}) {
  const yawRef = useRef(0.35)
  const dragXRef = useRef<number | null>(null)

  return (
    <div
      className="relative h-full w-full cursor-grab overflow-hidden rounded-2xl border-2 border-white/10 bg-[#121622] active:cursor-grabbing"
      onPointerDown={(e) => {
        dragXRef.current = e.clientX
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (dragXRef.current === null) return
        const dx = e.clientX - dragXRef.current
        dragXRef.current = e.clientX
        yawRef.current += dx * 0.015
      }}
      onPointerUp={() => {
        dragXRef.current = null
      }}
      onPointerCancel={() => {
        dragXRef.current = null
      }}
    >
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ fov: 36, position: [0, 1.4, 11.2] }}
        gl={{ antialias: true }}
      >
        <color attach="background" args={['#141926']} />
        <hemisphereLight args={['#dbeafe', '#1e293b', 0.9]} />
        <directionalLight position={[6, 10, 8]} intensity={1.9} color="#fff7ed" castShadow />
        <directionalLight position={[-6, 4, -6]} intensity={0.85} color="#818cf8" />
        <Mannequin equipped={equipped} emoKit={emoKit} yawRef={yawRef} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white/75">
        Drag to spin
      </div>
    </div>
  )
}
