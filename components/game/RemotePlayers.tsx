'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { CharacterId } from '@/lib/game/characters'
import { PLAYER_HALF } from '@/lib/game/engine'
import type { RemotePlayer } from '@/lib/firebase/presence'
import { getPantsMaterials, getShirtMaterials } from '@/lib/shop/textures'
import { BackpackGear, HeadGear, HeldWeapon, NecklaceGear, ShoeGear, WingsGear, WristGear } from './AvatarGear'
import { OverheadTag } from './OverheadTag'
import { AuraEffect } from './AuraEffects'
import { RemoteTrailEffect, type TrailPose } from './TrailEffects'

function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

interface SharedGeos {
  leg: THREE.BoxGeometry
  legHalf: THREE.BoxGeometry
  torso: THREE.BoxGeometry
  arm: THREE.BoxGeometry
  armHalf: THREE.BoxGeometry
  head: THREE.BoxGeometry
  hairCap: THREE.BoxGeometry
  hairSide: THREE.BoxGeometry
  hairBackLong: THREE.BoxGeometry
  hairFrontLong: THREE.BoxGeometry
  hairStreak: THREE.BoxGeometry
  cuff: THREE.BoxGeometry
  eye: THREE.BoxGeometry
  mouth: THREE.BoxGeometry
  hpBg: THREE.PlaneGeometry
  hpFill: THREE.PlaneGeometry
}

interface SkinPalette {
  skin: THREE.MeshStandardMaterial
  torso: THREE.MeshStandardMaterial
  arm: THREE.MeshStandardMaterial
  leg: THREE.MeshStandardMaterial
  hair: THREE.MeshStandardMaterial
  accent: THREE.MeshStandardMaterial
  eye: THREE.MeshStandardMaterial
}

function RemoteAvatar({
  player,
  chatText,
  geos,
  palettes,
  hpBgMat,
  hpGreenMat,
  hpRedMat,
}: {
  player: RemotePlayer
  chatText?: string
  geos: SharedGeos
  palettes: Record<CharacterId, SkinPalette>
  hpBgMat: THREE.MeshBasicMaterial
  hpGreenMat: THREE.MeshBasicMaterial
  hpRedMat: THREE.MeshBasicMaterial
}) {
  const root = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const armL = useRef<THREE.Group>(null)
  const armR = useRef<THREE.Group>(null)
  const legL = useRef<THREE.Group>(null)
  const legR = useRef<THREE.Group>(null)

  const targetRef = useRef(player)
  targetRef.current = player

  const trailPoseRef = useRef<TrailPose>({
    x: player.x,
    y: player.y - PLAYER_HALF.y,
    z: player.z,
    facing: player.facing,
    moving: false,
    grounded: true,
  })
  const state = useRef({
    x: player.x,
    y: player.y - PLAYER_HALF.y,
    z: player.z,
    facing: player.facing,
    phase: Math.random() * Math.PI * 2,
    swing: 0,
  })

  const eq = player.equipped ?? {}
  const shirtMats = useMemo(() => getShirtMaterials(eq.shirt), [eq.shirt])
  const pantsMats = useMemo(() => getPantsMaterials(eq.pants), [eq.pants])
  const pal = palettes[player.character] ?? palettes.emo
  const hideHair = Boolean(eq.head || eq.helmet || eq.mask === 'mask-black-balaclava')
  const hasWeapon = Boolean(eq.weapon)

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const g = root.current
    if (!g) return

    const t = targetRef.current
    const s = state.current
    const ty = t.y - PLAYER_HALF.y
    const distSq = (t.x - s.x) ** 2 + (ty - s.y) ** 2 + (t.z - s.z) ** 2

    if (distSq > 900) {
      s.x = t.x
      s.y = ty
      s.z = t.z
      s.facing = t.facing
    } else {
      const k = 1 - Math.exp(-dt * 7.5)
      s.x += (t.x - s.x) * k
      s.y += (ty - s.y) * k
      s.z += (t.z - s.z) * k
      s.facing = lerpAngle(s.facing, t.facing, 1 - Math.exp(-dt * 10))
    }

    g.position.set(s.x, s.y, s.z)
    g.rotation.y = s.facing

    const moving = t.speed > 0.8 && t.grounded
    const tp = trailPoseRef.current
    tp.x = s.x
    tp.y = s.y
    tp.z = s.z
    tp.facing = s.facing
    tp.moving = moving
    tp.grounded = t.grounded
    const targetSwing = moving ? 1 : 0
    s.swing += (targetSwing - s.swing) * (1 - Math.exp(-dt * 10))
    if (moving) s.phase += dt * Math.min(18, Math.max(6, t.speed * 0.6))
    else s.phase += dt * 1.8

    const wave = Math.sin(s.phase) * 0.72 * s.swing
    if (legL.current) legL.current.rotation.x = wave
    if (legR.current) legR.current.rotation.x = -wave
    if (armL.current) {
      armL.current.rotation.x = t.grounded ? -wave * 0.85 : -0.45
      armL.current.rotation.z = t.grounded ? -0.06 : -0.35
    }
    if (armR.current) {
      if (t.equipped?.weapon) {
        armR.current.rotation.x = -1.45
        armR.current.rotation.z = 0.04
      } else {
        armR.current.rotation.x = t.grounded ? wave * 0.85 : -0.45
        armR.current.rotation.z = t.grounded ? 0.06 : 0.35
      }
    }
    if (body.current) {
      body.current.position.y = moving
        ? Math.abs(Math.sin(s.phase)) * 0.08
        : Math.sin(s.phase) * 0.03
    }
  })

  const hpRatio = Math.max(0, Math.min(1, (player.hp ?? 100) / 100))

  return (
    <>
      <group ref={root} position={[player.x, player.y - PLAYER_HALF.y, player.z]}>
      <group ref={body}>
        {/* Legs & Pants & Shoes */}
        <group ref={legL} position={[-0.5, 2, 0]}>
          <mesh geometry={geos.legHalf} material={pantsMats?.legU ?? pal.leg} position={[0, -0.5, 0]} castShadow receiveShadow />
          <group position={[0, -1.5, 0]}>
            <mesh geometry={geos.legHalf} material={pantsMats?.legL ?? pal.leg} castShadow receiveShadow />
            <ShoeGear id={eq.shoes} />
          </group>
        </group>
        <group ref={legR} position={[0.5, 2, 0]}>
          <mesh geometry={geos.legHalf} material={pantsMats?.legU ?? pal.leg} position={[0, -0.5, 0]} castShadow receiveShadow />
          <group position={[0, -1.5, 0]}>
            <mesh geometry={geos.legHalf} material={pantsMats?.legL ?? pal.leg} castShadow receiveShadow />
            <ShoeGear id={eq.shoes} />
          </group>
        </group>

        {/* Torso + Shirt + Wings + Backpack + Necklace */}
        <group position={[0, 3, 0]}>
          <mesh geometry={geos.torso} material={shirtMats?.torso ?? pal.torso} castShadow receiveShadow />
          <WingsGear id={eq.wings} />
          <BackpackGear id={eq.backpack} />
          <NecklaceGear id={eq.necklace} />
        </group>

        {/* Left Arm */}
        <group ref={armL} position={[-1.5, 4, 0]}>
          <mesh geometry={geos.armHalf} material={shirtMats?.armU ?? pal.arm} position={[0, -0.5, 0]} castShadow receiveShadow />
          <group position={[0, -1.5, 0]}>
            <mesh geometry={geos.armHalf} material={shirtMats?.armL ?? pal.arm} castShadow receiveShadow />
            {!eq.bracelets && <mesh geometry={geos.cuff} material={pal.accent} position={[0, -0.28, 0]} />}
            <WristGear id={eq.bracelets} />
          </group>
        </group>

        {/* Right Arm + Weapon */}
        <group ref={armR} position={[1.5, 4, 0]}>
          <mesh geometry={geos.armHalf} material={shirtMats?.armU ?? pal.arm} position={[0, -0.5, 0]} castShadow receiveShadow />
          <group position={[0, -1.5, 0]}>
            <mesh geometry={geos.armHalf} material={shirtMats?.armL ?? pal.arm} castShadow receiveShadow />
            {!eq.bracelets && <mesh geometry={geos.cuff} material={pal.accent} position={[0, -0.28, 0]} />}
            <WristGear id={eq.bracelets} />
            {hasWeapon && (
              <group rotation={[1.45, 0, 0]}>
                <HeldWeapon id={eq.weapon} />
              </group>
            )}
          </group>
        </group>

        {/* Head + Custom Head / Mask / Balaclava / Cap / Helmet */}
        <group position={[0, 4.62, 0]}>
          {!eq.head && <mesh geometry={geos.head} material={pal.skin} castShadow receiveShadow />}
          {!hideHair && (
            <>
              <mesh geometry={geos.hairCap} material={pal.hair} position={[0, 0.56, -0.04]} castShadow />
              <mesh geometry={geos.hairSide} material={pal.hair} position={[-0.63, 0.08, -0.15]} castShadow />
              <mesh geometry={geos.hairSide} material={pal.hair} position={[0.63, 0.08, -0.15]} castShadow />
              {player.character === 'emo-girl' && (
                <>
                  <mesh geometry={geos.hairBackLong} material={pal.hair} position={[0, -0.42, -0.7]} castShadow />
                  <mesh geometry={geos.hairFrontLong} material={pal.hair} position={[-0.66, -0.66, 0.58]} castShadow />
                  <mesh geometry={geos.hairFrontLong} material={pal.hair} position={[0.66, -0.66, 0.58]} castShadow />
                  <mesh geometry={geos.hairStreak} material={pal.accent} position={[0.34, 0.2, 0.68]} rotation={[0, 0, -0.32]} />
                </>
              )}
            </>
          )}
          {!eq.head && eq.mask !== 'mask-black-balaclava' && (
            <>
              <mesh geometry={geos.eye} material={pal.eye} position={[-0.24, 0.08, 0.66]} />
              <mesh geometry={geos.eye} material={pal.eye} position={[0.24, 0.08, 0.66]} />
              <mesh geometry={geos.mouth} material={pal.eye} position={[0, -0.22, 0.66]} />
            </>
          )}
          <HeadGear
            headId={eq.head}
            capId={eq.cap}
            maskId={eq.mask}
            helmetId={eq.helmet}
          />
        </group>
      </group>

      {/* Health bar when damaged */}
      {hpRatio < 1 && (
        <group position={[0, 5.75, 0]}>
          <mesh geometry={geos.hpBg} material={hpBgMat} />
          <mesh
            geometry={geos.hpFill}
            material={hpRatio > 0.45 ? hpGreenMat : hpRedMat}
            position={[-(1 - hpRatio) * 1.15, 0, 0.01]}
            scale={[Math.max(0.01, hpRatio), 1, 1]}
          />
        </group>
      )}

      <OverheadTag
        name={player.displayName}
        isAdmin={player.isAdmin}
        level={player.level ?? 1}
        chatText={chatText}
        y={6.35}
      />
        <AuraEffect id={eq.aura} />
      </group>
      <RemoteTrailEffect id={eq.trail} getPose={() => trailPoseRef.current} />
    </>
  )
}

export function RemotePlayers({
  players,
  bubbles = {},
}: {
  players: RemotePlayer[]
  bubbles?: Record<string, string>
}) {
  const geos = useMemo<SharedGeos>(
    () => ({
      leg: new THREE.BoxGeometry(1, 2, 1),
      legHalf: new THREE.BoxGeometry(1, 1, 1),
      torso: new THREE.BoxGeometry(2, 2, 1),
      arm: new THREE.BoxGeometry(1, 2, 1),
      armHalf: new THREE.BoxGeometry(1, 1, 1),
      head: new THREE.BoxGeometry(1.3, 1.24, 1.3),
      hairCap: new THREE.BoxGeometry(1.42, 0.42, 1.42),
      hairSide: new THREE.BoxGeometry(0.18, 0.9, 1.12),
      hairBackLong: new THREE.BoxGeometry(1.48, 1.85, 0.32),
      hairFrontLong: new THREE.BoxGeometry(0.24, 1.28, 0.3),
      hairStreak: new THREE.BoxGeometry(0.14, 0.85, 0.12),
      cuff: new THREE.BoxGeometry(1.03, 0.24, 1.03),
      eye: new THREE.BoxGeometry(0.16, 0.2, 0.04),
      mouth: new THREE.BoxGeometry(0.36, 0.08, 0.04),
      hpBg: new THREE.PlaneGeometry(2.4, 0.28),
      hpFill: new THREE.PlaneGeometry(2.3, 0.2),
    }),
    [],
  )

  const hpMats = useMemo(
    () => ({
      bg: new THREE.MeshBasicMaterial({ color: '#0f172a', side: THREE.DoubleSide }),
      green: new THREE.MeshBasicMaterial({ color: '#22c55e', side: THREE.DoubleSide }),
      red: new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide }),
    }),
    [],
  )

  const palettes = useMemo<Record<CharacterId, SkinPalette>>(() => {
    const std = (color: string, roughness = 0.58) =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.06 })
    return {
      emo: {
        skin: std('#edeae6', 0.5),
        torso: std('#1c1f28', 0.65),
        arm: std('#1c1f28', 0.65),
        leg: std('#15171d', 0.7),
        hair: std('#111216', 0.45),
        accent: std('#8f5bd6', 0.45),
        eye: std('#111114', 0.3),
      },
      'emo-girl': {
        skin: std('#f1dcd6', 0.5),
        torso: std('#171520', 0.65),
        arm: std('#171520', 0.65),
        leg: std('#12101a', 0.7),
        hair: std('#0c0b13', 0.38),
        accent: std('#c046e8', 0.4),
        eye: std('#16101d', 0.3),
      },
      boy: {
        skin: std('#f1d1b3', 0.52),
        torso: std('#354459', 0.6),
        arm: std('#6c7888', 0.6),
        leg: std('#293640', 0.65),
        hair: std('#7c4a26', 0.52),
        accent: std('#f1d1b3', 0.52),
        eye: std('#1b1b1f', 0.3),
      },
      girl: {
        skin: std('#f3d4ba', 0.52),
        torso: std('#4d4054', 0.6),
        arm: std('#7b6c84', 0.6),
        leg: std('#315078', 0.65),
        hair: std('#693c1f', 0.52),
        accent: std('#f3d4ba', 0.52),
        eye: std('#1b1b1f', 0.3),
      },
      minecraft: {
        skin: std('#e4b082', 0.72),
        torso: std('#f4f4f6', 0.72),
        arm: std('#141418', 0.72),
        leg: std('#121216', 0.75),
        hair: std('#6f5236', 0.72),
        accent: std('#24d8ff', 0.45),
        eye: std('#24d8ff', 0.3),
      },
    }
  }, [])

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose())
      Object.values(hpMats).forEach((m) => m.dispose())
      Object.values(palettes).forEach((p) => {
        Object.values(p).forEach((m) => m.dispose())
      })
    }
  }, [geos, hpMats, palettes])

  const visiblePlayers = players.filter((p) => !p.invisible)
  if (visiblePlayers.length === 0) return null

  return (
    <>
      {visiblePlayers.map((p) => (
        <RemoteAvatar
          key={p.uid}
          player={p}
          chatText={bubbles[p.uid]}
          geos={geos}
          palettes={palettes}
          hpBgMat={hpMats.bg}
          hpGreenMat={hpMats.green}
          hpRedMat={hpMats.red}
        />
      ))}
    </>
  )
}
