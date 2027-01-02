'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { PLAYER_HALF, type GameEngine, type RuntimePart } from '@/lib/game/engine'
import type { TextureBundle } from '@/lib/game/textures'
import type { CharacterId } from '@/lib/game/characters'
import type { AppleAsset } from '@/lib/game/apple'
import type { RobuxDropRecord } from '@/lib/firebase/adminChat'
import { APPLE_WORLD_SCALE, PartMesh } from './PartMesh'
import { RobuxRain } from './RobuxRain'
import { Avatar, type AvatarHandle } from './Avatar'
import { ClassicAvatar } from './ClassicAvatar'
import { ClassicHouse, SpawnPad } from './ClassicScenery'
import { BaseplateWall } from './BaseplateWall'
import { WallGraffiti } from './WallGraffiti'
import { ParkourStairs } from './ParkourStairs'
import { MushroomHouses } from './MushroomHouses'
import { Guest666 } from './Guest666'
import { LocalOverheadTag } from './OverheadTag'
import { RemotePlayers } from './RemotePlayers'
import { Trees } from './Trees'
import { WorldEnvironment } from './WorldEnvironment'
import type { GraffitiWallTheme, HousesTheme, TerrainTheme, TreesTheme } from '@/lib/firebase/worldSettings'
import type { RemotePlayer } from '@/lib/firebase/presence'
import { getShopItem, type EquippedGear } from '@/lib/shop/catalog'
import { WeatherSystem, type WeatherMode } from './WeatherSystem'
import { AuraEffect } from './AuraEffects'
import { LocalTrailEffect } from './TrailEffects'

export interface ShotHitResult {
  hitUid: string | null
  hitName: string | null
  weaponId: string
  damage: number
  headshot: boolean
  endPoint: [number, number, number]
}

interface Props {
  engine: GameEngine
  textures: TextureBundle
  apple?: AppleAsset | null
  character: CharacterId
  minecraftSkinUrl?: string | null
  equipped: EquippedGear
  remotePlayers?: RemotePlayer[]
  localName?: string
  localIsAdmin?: boolean
  localLevel?: number
  localInvisible?: boolean
  localBubble?: string
  chatBubbles?: Record<string, string>
  robuxDrops?: RobuxDropRecord[]
  onCollectRobuxDrop?: (value: number) => void
  shotNonce?: number
  onShotResult?: (result: ShotHitResult) => void
  weather?: WeatherMode
  terrainTheme?: TerrainTheme
  treesTheme?: TreesTheme
  housesTheme?: HousesTheme
  graffitiWallTheme?: GraffitiWallTheme
}

// Altura del punto de mira respecto al centro del jugador: la camara de Roblox sigue la cabeza, no el torso
const CAMERA_FOCUS_Y = 1.62

// Si hay un bloque entre la cabeza y la camara, el zoom de Roblox la acerca para no atravesarlo.
function cameraDistanceLimit(
  parts: readonly RuntimePart[],
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
): number {
  let limit = maxDist
  for (const part of parts) {
    const def = part.def
    if (!def.collide || def.coin) continue
    const hx = def.sx / 2
    const hy = def.sy / 2
    const hz = def.sz / 2
    let tmin = 0
    let tmax = limit

    if (Math.abs(dx) < 1e-6) {
      if (ox < part.pos.x - hx || ox > part.pos.x + hx) continue
    } else {
      let a = (part.pos.x - hx - ox) / dx
      let b = (part.pos.x + hx - ox) / dx
      if (a > b) [a, b] = [b, a]
      if (a > tmin) tmin = a
      if (b < tmax) tmax = b
      if (tmin > tmax) continue
    }

    if (Math.abs(dy) < 1e-6) {
      if (oy < part.pos.y - hy || oy > part.pos.y + hy) continue
    } else {
      let a = (part.pos.y - hy - oy) / dy
      let b = (part.pos.y + hy - oy) / dy
      if (a > b) [a, b] = [b, a]
      if (a > tmin) tmin = a
      if (b < tmax) tmax = b
      if (tmin > tmax) continue
    }

    if (Math.abs(dz) < 1e-6) {
      if (oz < part.pos.z - hz || oz > part.pos.z + hz) continue
    } else {
      let a = (part.pos.z - hz - oz) / dz
      let b = (part.pos.z + hz - oz) / dz
      if (a > b) [a, b] = [b, a]
      if (a > tmin) tmin = a
      if (b < tmax) tmax = b
      if (tmin > tmax) continue
    }

    if (tmin < limit) limit = tmin
  }
  return limit
}

function rayHitsBox(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  maxDist: number,
): number | null {
  let tmin = 0
  let tmax = maxDist

  if (Math.abs(dx) < 1e-6) {
    if (ox < minX || ox > maxX) return null
  } else {
    let a = (minX - ox) / dx
    let b = (maxX - ox) / dx
    if (a > b) [a, b] = [b, a]
    if (a > tmin) tmin = a
    if (b < tmax) tmax = b
    if (tmin > tmax) return null
  }

  if (Math.abs(dy) < 1e-6) {
    if (oy < minY || oy > maxY) return null
  } else {
    let a = (minY - oy) / dy
    let b = (maxY - oy) / dy
    if (a > b) [a, b] = [b, a]
    if (a > tmin) tmin = a
    if (b < tmax) tmax = b
    if (tmin > tmax) return null
  }

  if (Math.abs(dz) < 1e-6) {
    if (oz < minZ || oz > maxZ) return null
  } else {
    let a = (minZ - oz) / dz
    let b = (maxZ - oz) / dz
    if (a > b) [a, b] = [b, a]
    if (a > tmin) tmin = a
    if (b < tmax) tmax = b
    if (tmin > tmax) return null
  }

  return tmin >= 0 && tmin <= maxDist ? tmin : null
}

export function Scene({
  engine,
  textures,
  apple = null,
  character,
  minecraftSkinUrl = null,
  equipped,
  remotePlayers = [],
  localName = '',
  localIsAdmin = false,
  localLevel = 1,
  localInvisible = false,
  localBubble,
  chatBubbles = {},
  robuxDrops = [],
  onCollectRobuxDrop,
  shotNonce = 0,
  onShotResult,
  weather = 'day',
  terrainTheme = 'default',
  treesTheme = 'default',
  housesTheme = 'default',
  graffitiWallTheme = 'default',
}: Props) {
  const { camera, scene } = useThree()
  const meshes = useRef(new Map<number, THREE.Object3D>())
  const lastShotNonceRef = useRef(shotNonce)
  const tracerGroupRef = useRef<THREE.Group>(null)
  const remotePlayersRef = useRef(remotePlayers)
  remotePlayersRef.current = remotePlayers
  const ghostRingRef = useRef<THREE.Mesh>(null)
  const equippedRef = useRef(equipped)
  equippedRef.current = equipped
  const onShotResultRef = useRef(onShotResult)
  onShotResultRef.current = onShotResult
  const register = useCallback((id: number, node: THREE.Object3D | null) => {
    if (node) meshes.current.set(id, node)
    else meshes.current.delete(id)
  }, [])

  const avatar = useRef<AvatarHandle>(null)
  const localAuraRef = useRef<THREE.Group>(null)
  const cam = useRef({
    tx: engine.pos.x,
    ty: engine.pos.y + CAMERA_FOCUS_Y,
    tz: engine.pos.z,
    init: false,
  })
  const light = useRef<THREE.DirectionalLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)

  const parts = useMemo(() => engine.parts.map((p) => p.def), [engine])

  // Cielo real de Roblox convertido a panorama equirectangular 360 sin costuras.
  // Se usa como fondo y como entorno: los plasticos, metales y cristales reflejan el cielo.
  const sky = useMemo(() => {
    const tex = new THREE.TextureLoader().load('/roblox/sky_360.jpg')
    tex.mapping = THREE.EquirectangularReflectionMapping
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = THREE.RepeatWrapping
    tex.minFilter = THREE.LinearMipmapLinearFilter
    tex.generateMipmaps = true
    return tex
  }, [])
  useEffect(() => {
    scene.background = sky
    scene.backgroundIntensity = 1
    scene.environment = sky
    scene.environmentIntensity = 0.9
    scene.backgroundRotation = new THREE.Euler(0, 2.2, 0)
    return () => {
      scene.background = null
      scene.environment = null
    }
  }, [scene, sky])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    engine.update(dt)
    const clock = engine.clock

    // piezas dinamicas: plataformas moviles, giros y monedas Robux con iman
    for (const part of engine.parts) {
      const def = part.def
      if (!def.move && !def.spin && !def.coin) continue
      const mesh = meshes.current.get(def.id)
      if (!mesh) continue
      if (def.coin) {
        if (part.collected) {
          const t = clock - part.collectedAt
          if (part.collectedAt >= 0 && t < 0.2) {
            const k = Math.max(0.02, 1 - t / 0.2)
            mesh.visible = true
            mesh.position.set(part.pos.x, part.pos.y, part.pos.z)
            mesh.scale.setScalar(APPLE_WORLD_SCALE * k)
            mesh.rotation.y += dt * 20
          } else {
            mesh.visible = false
          }
        } else {
          mesh.visible = true
          mesh.scale.setScalar(APPLE_WORLD_SCALE)
          mesh.position.set(part.pos.x, part.pos.y, part.pos.z)
          mesh.rotation.y += dt * (part.attract ? 18 : 2.6)
          mesh.rotation.z = part.attract ? Math.sin(clock * 28 + def.id) * 0.14 : Math.sin(clock * 1.8 + def.id) * 0.08
        }
        continue
      }
      if (def.move) mesh.position.set(part.pos.x, part.pos.y, part.pos.z)
      if (def.spin) mesh.rotation.y = part.spin
    }

    // avatar emo: animacion procedural + piezas desprendibles
    avatar.current?.update(dt)
    if (ghostRingRef.current) {
      ghostRingRef.current.position.set(engine.pos.x, engine.pos.y - PLAYER_HALF.y + 0.14, engine.pos.z)
    }
    if (localAuraRef.current) {
      localAuraRef.current.position.set(engine.pos.x, engine.pos.y - PLAYER_HALF.y, engine.pos.z)
    }

    // camara estilo Roblox: sigue la cabeza, el zoom va de la espalda (primera persona) a 128 studs
    const p = engine.pos
    const cm = cam.current
    const ck = cm.init ? 1 - Math.exp(-dt * 10) : 1
    cm.init = true
    cm.tx += (p.x - cm.tx) * ck
    cm.ty += (p.y + CAMERA_FOCUS_Y - cm.ty) * ck
    cm.tz += (p.z - cm.tz) * ck
    const cp = Math.cos(engine.pitch)
    const sp = Math.sin(engine.pitch)
    const dx = Math.sin(engine.yaw) * cp
    const dy = sp
    const dz = Math.cos(engine.yaw) * cp
    let d = engine.dist
    if (!engine.firstPerson) {
      // los bloques entre la cabeza y la camara acercan el zoom en vez de dejarla atravesarlos
      d = Math.min(d, Math.max(0.85, cameraDistanceLimit(engine.parts, cm.tx, cm.ty, cm.tz, dx, dy, dz, d) - 0.35))
    }
    camera.position.set(cm.tx + dx * d, Math.max(cm.ty + dy * d, 0.7), cm.tz + dz * d)
    camera.lookAt(cm.tx, cm.ty, cm.tz)

    // la luz y su sombra siguen al jugador
    const dl = light.current
    if (dl) {
      dl.position.set(p.x + 32, p.y + 62, p.z + 26)
      dl.target.position.set(p.x, p.y, p.z)
      dl.target.updateMatrixWorld()
    }

    // ---- Weapon Firing & Raycast Hit Detection against Remote Players ----
    if (shotNonce !== lastShotNonceRef.current) {
      lastShotNonceRef.current = shotNonce
      const weaponItem = getShopItem(equippedRef.current.weapon)
      if (weaponItem?.weapon) {
        const w = weaponItem.weapon
        const aimDir = new THREE.Vector3()
        camera.getWorldDirection(aimDir)
        const camPos = camera.position.clone()

        // World obstacle clamp distance
        let bestDist = cameraDistanceLimit(
          engine.parts,
          camPos.x,
          camPos.y,
          camPos.z,
          aimDir.x,
          aimDir.y,
          aimDir.z,
          w.range,
        )

        let hitUid: string | null = null
        let hitName: string | null = null
        let headshot = false

        for (const rp of remotePlayersRef.current) {
          if (rp.invisible) continue
          const baseY = rp.y - PLAYER_HALF.y
          // Head hitbox (upper box)
          const headT = rayHitsBox(
            camPos.x,
            camPos.y,
            camPos.z,
            aimDir.x,
            aimDir.y,
            aimDir.z,
            rp.x - 0.95,
            rp.x + 0.95,
            baseY + 3.9,
            baseY + 5.6,
            rp.z - 0.95,
            rp.z + 0.95,
            bestDist,
          )
          if (headT !== null && headT < bestDist) {
            bestDist = headT
            hitUid = rp.uid
            hitName = rp.displayName
            headshot = true
            continue
          }
          // Body hitbox (torso + legs)
          const bodyT = rayHitsBox(
            camPos.x,
            camPos.y,
            camPos.z,
            aimDir.x,
            aimDir.y,
            aimDir.z,
            rp.x - 1.35,
            rp.x + 1.35,
            baseY,
            baseY + 4.0,
            rp.z - 1.35,
            rp.z + 1.35,
            bestDist,
          )
          if (bodyT !== null && bodyT < bestDist) {
            bestDist = bodyT
            hitUid = rp.uid
            hitName = rp.displayName
            headshot = false
          }
        }

        const endVec = camPos.clone().addScaledVector(aimDir, bestDist)
        const muzzle = engine.firstPerson
          ? camPos.clone().addScaledVector(aimDir, 0.9).add(new THREE.Vector3(0, -0.3, 0))
          : new THREE.Vector3(p.x, p.y + 1.15, p.z)

        const damage = hitUid
          ? Math.round(w.damage * (headshot ? w.headshotMult : 1))
          : 0

        // Spawn instant imperatively managed tracer mesh
        if (tracerGroupRef.current) {
          const dir = new THREE.Vector3().subVectors(endVec, muzzle)
          const length = Math.max(0.25, dir.length())
          const mid = new THREE.Vector3().addVectors(muzzle, endVec).multiplyScalar(0.5)
          const quat = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            dir.clone().normalize(),
          )
          const g = new THREE.Group()
          const lineGeo = new THREE.CylinderGeometry(0.065, 0.065, length, 6)
          const lineMat = new THREE.MeshBasicMaterial({ color: w.tracerColor, transparent: true, opacity: 0.95 })
          const line = new THREE.Mesh(lineGeo, lineMat)
          line.position.copy(mid)
          line.quaternion.copy(quat)
          const sparkGeo = new THREE.SphereGeometry(hitUid ? 0.45 : 0.25, 8, 8)
          const sparkMat = new THREE.MeshBasicMaterial({ color: hitUid ? '#fb7185' : w.tracerColor, transparent: true, opacity: 0.95 })
          const spark = new THREE.Mesh(sparkGeo, sparkMat)
          spark.position.copy(endVec)
          g.add(line, spark)
          g.userData = { bornAt: clock, lineGeo, lineMat, sparkGeo, sparkMat }
          tracerGroupRef.current.add(g)
        }

        onShotResultRef.current?.({
          hitUid,
          hitName,
          weaponId: weaponItem.id,
          damage,
          headshot,
          endPoint: [endVec.x, endVec.y, endVec.z],
        })
      }
    }

    // Fade & dispose active tracer beams
    if (tracerGroupRef.current && tracerGroupRef.current.children.length > 0) {
      const children = [...tracerGroupRef.current.children]
      for (const child of children) {
        const age = clock - (child.userData.bornAt ?? 0)
        if (age > 0.14) {
          tracerGroupRef.current.remove(child)
          child.userData.lineGeo?.dispose()
          child.userData.lineMat?.dispose()
          child.userData.sparkGeo?.dispose()
          child.userData.sparkMat?.dispose()
        } else {
          const op = Math.max(0, 1 - age / 0.14)
          if (child.userData.lineMat) child.userData.lineMat.opacity = op
          if (child.userData.sparkMat) child.userData.sparkMat.opacity = op
        }
      }
    }
  })

  return (
    <>
      <fog attach="fog" args={['#c8e6f3', 165, 520]} />
      <hemisphereLight ref={hemi} args={['#eaf6ff', '#7d8f74', 0.72]} />
      <ambientLight intensity={0.14} />
      <directionalLight
        ref={light}
        intensity={2.15}
        color="#fff2d8"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-camera-near={1}
        shadow-camera-far={180}
        shadow-bias={-0.00035}
      />
      {parts.map((def) => (
        <PartMesh
          key={def.id}
          def={def}
          textures={textures}
          apple={apple}
          hideBaseplate={terrainTheme === 'organic'}
          register={register}
        />
      ))}
      <WorldEnvironment engine={engine} terrain={terrainTheme} trees={treesTheme} />
      <RobuxRain
        engine={engine}
        textures={textures}
        drops={robuxDrops}
        onCollect={(value) => onCollectRobuxDrop?.(value)}
      />
      <BaseplateWall />
      <WallGraffiti active={graffitiWallTheme === 'deathcore'} />
      <ParkourStairs />
      <MushroomHouses active={housesTheme === 'mushroom'} />
      <Suspense fallback={null}>
        <SpawnPad />
        <ClassicHouse visible={housesTheme === 'default'} />
        {character !== 'emo' && character !== 'emo-girl' && (
          <ClassicAvatar
            engine={engine}
            kind={character}
            equipped={equipped}
            minecraftSkinUrl={minecraftSkinUrl}
          />
        )}
      </Suspense>
      <Trees theme={treesTheme} />
      {(character === 'emo' || character === 'emo-girl') && (
        <Avatar
          ref={avatar}
          engine={engine}
          kit={character === 'emo-girl' ? textures.emoGirl : textures.emo}
          equipped={equipped}
          variant={character === 'emo-girl' ? 'girl' : 'boy'}
        />
      )}
      <group ref={localAuraRef} visible={!localInvisible}>
        <AuraEffect id={equipped.aura} />
      </group>
      <LocalTrailEffect engine={engine} id={equipped.trail} hidden={localInvisible} />
      {localInvisible && (
        <mesh ref={ghostRingRef} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.95, 1.35, 24]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.45} side={THREE.DoubleSide} />
        </mesh>
      )}
      {localName && !localInvisible && (
        <LocalOverheadTag
          engine={engine}
          name={localName}
          isAdmin={localIsAdmin}
          level={localLevel}
          chatText={localBubble}
        />
      )}
      <RemotePlayers players={remotePlayers} bubbles={chatBubbles} />
      <group ref={tracerGroupRef} />
      <Guest666 engine={engine} />
      <WeatherSystem
        engine={engine}
        mode={weather}
        daySky={sky}
        hemiRef={hemi}
        dirLightRef={light}
      />
    </>
  )
}
