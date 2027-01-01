'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { PLAYER_HALF, WALK_SPEED, type GameEngine } from '@/lib/game/engine'
import { evaluateAnimationPose, evaluateSitPose } from '@/lib/game/animations'
import type { EquippedGear } from '@/lib/shop/catalog'
import { BackpackGear, HeadGear, HeldWeapon, NecklaceGear, WingsGear } from './AvatarGear'
import { useClassicBreak, type BreakPiece, type BuiltBreak } from './ClassicBreak'
import { normalizeMinecraftSkinToCanvas } from '@/lib/game/minecraftSkinFix'

export const MINECRAFT_SKIN_URL = '/roblox/characters/minecraft-skin.png'

// Escala de 1 pixel de Minecraft (32 px de altura total = ~5.38 studs, igual que un avatar R6)
const PX = 0.168
const SKIN_SIZE = 64
// Ligera inflacion de la capa exterior (sombrero, chaqueta, mangas, pantalones)
const OVERLAY_PAD = 0.5

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

function setFaceUv(
  uv: THREE.BufferAttribute,
  faceIndex: number,
  rect: Rect,
  flipV = false,
) {
  const u0 = rect.x / SKIN_SIZE
  const u1 = (rect.x + rect.w) / SKIN_SIZE
  const vTop = 1 - rect.y / SKIN_SIZE
  const vBot = 1 - (rect.y + rect.h) / SKIN_SIZE
  const va = flipV ? vBot : vTop
  const vb = flipV ? vTop : vBot
  const base = faceIndex * 4
  uv.setXY(base + 0, u0, va)
  uv.setXY(base + 1, u1, va)
  uv.setXY(base + 2, u0, vb)
  uv.setXY(base + 3, u1, vb)
}

/**
 * Crea una caja con el mapeo UV exacto de skins modernas 64x64 de Minecraft (modelo clasico Steve 4px).
 * Orden de caras en THREE.BoxGeometry: 0:+X(izq), 1:-X(der), 2:+Y(arriba), 3:-Y(abajo), 4:+Z(frente), 5:-Z(atras)
 */
function createMinecraftBoxGeometry(
  w: number,
  h: number,
  d: number,
  u: number,
  v: number,
  inflatePx = 0,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(
    (w + inflatePx) * PX,
    (h + inflatePx) * PX,
    (d + inflatePx) * PX,
  )
  const uv = geo.attributes.uv as THREE.BufferAttribute

  // left (+X)
  setFaceUv(uv, 0, { x: u + d + w, y: v + d, w: d, h })
  // right (-X)
  setFaceUv(uv, 1, { x: u, y: v + d, w: d, h })
  // top (+Y)
  setFaceUv(uv, 2, { x: u + d, y: v, w, h: d })
  // bottom (-Y)
  setFaceUv(uv, 3, { x: u + d + w, y: v, w, h: d }, true)
  // front (+Z)
  setFaceUv(uv, 4, { x: u + d, y: v + d, w, h })
  // back (-Z)
  setFaceUv(uv, 5, { x: u + d + w + d, y: v + d, w, h })

  uv.needsUpdate = true
  return geo
}

function makeMinecraftRigParts(skinTex: THREE.Texture) {
  skinTex.magFilter = THREE.NearestFilter
  skinTex.minFilter = THREE.NearestFilter
  skinTex.generateMipmaps = false
  skinTex.colorSpace = THREE.SRGBColorSpace
  skinTex.needsUpdate = true

  const baseMat = new THREE.MeshStandardMaterial({
    map: skinTex,
    roughness: 0.72,
    metalness: 0.02,
    transparent: false,
    alphaTest: 0,
    side: THREE.FrontSide,
    envMapIntensity: 0.55,
  })
  const overlayMat = new THREE.MeshStandardMaterial({
    map: skinTex,
    transparent: false,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.02,
    depthWrite: true,
    envMapIntensity: 0.55,
  })

  return {
    baseMat,
    overlayMat,
    // Geometrias base (escala clasica 8x8x8, 8x12x4, 4x12x4)
    headGeo: createMinecraftBoxGeometry(8, 8, 8, 0, 0),
    headLayerGeo: createMinecraftBoxGeometry(8, 8, 8, 32, 0, OVERLAY_PAD),
    bodyGeo: createMinecraftBoxGeometry(8, 12, 4, 16, 16),
    bodyLayerGeo: createMinecraftBoxGeometry(8, 12, 4, 16, 32, OVERLAY_PAD * 0.6),
    armRGeo: createMinecraftBoxGeometry(4, 12, 4, 40, 16),
    armRLayerGeo: createMinecraftBoxGeometry(4, 12, 4, 40, 32, OVERLAY_PAD * 0.6),
    armLGeo: createMinecraftBoxGeometry(4, 12, 4, 32, 48),
    armLLayerGeo: createMinecraftBoxGeometry(4, 12, 4, 48, 48, OVERLAY_PAD * 0.6),
    legRGeo: createMinecraftBoxGeometry(4, 12, 4, 0, 16),
    legRLayerGeo: createMinecraftBoxGeometry(4, 12, 4, 0, 32, OVERLAY_PAD * 0.6),
    legLGeo: createMinecraftBoxGeometry(4, 12, 4, 16, 48),
    legLLayerGeo: createMinecraftBoxGeometry(4, 12, 4, 0, 48, OVERLAY_PAD * 0.6),
  }
}

type RigParts = ReturnType<typeof makeMinecraftRigParts>

function buildMinecraftBreak(debrisRoot: THREE.Group, parts: RigParts): BuiltBreak {
  const pieces: BreakPiece[] = []
  const disposables: THREE.Object3D[] = []

  const addLimb = (
    baseGeo: THREE.BufferGeometry,
    layerGeo: THREE.BufferGeometry,
    localPos: [number, number, number],
    halfSize: [number, number, number],
  ) => {
    const holder = new THREE.Group()
    holder.position.set(localPos[0], localPos[1], localPos[2])
    const baseMesh = new THREE.Mesh(baseGeo, parts.baseMat)
    baseMesh.castShadow = true
    baseMesh.receiveShadow = true
    const layerMesh = new THREE.Mesh(layerGeo, parts.overlayMat)
    layerMesh.castShadow = true
    holder.add(baseMesh, layerMesh)
    debrisRoot.add(holder)
    disposables.push(holder)

    const p = new THREE.Vector3(localPos[0], localPos[1], localPos[2])
    const q = new THREE.Quaternion()
    pieces.push({
      object: holder,
      half: new THREE.Vector3(halfSize[0], halfSize[1], halfSize[2]),
      pos: p.clone(),
      quat: q.clone(),
      targetPos: p.clone(),
      targetQuat: q.clone(),
    })
  }

  addLimb(parts.headGeo, parts.headLayerGeo, [0, 28 * PX, 0], [4 * PX, 4 * PX, 4 * PX])
  addLimb(parts.bodyGeo, parts.bodyLayerGeo, [0, 18 * PX, 0], [4 * PX, 6 * PX, 2 * PX])
  addLimb(parts.armRGeo, parts.armRLayerGeo, [-6 * PX, 18 * PX, 0], [2 * PX, 6 * PX, 2 * PX])
  addLimb(parts.armLGeo, parts.armLLayerGeo, [6 * PX, 18 * PX, 0], [2 * PX, 6 * PX, 2 * PX])
  addLimb(parts.legRGeo, parts.legRLayerGeo, [-2 * PX, 6 * PX, 0], [2 * PX, 6 * PX, 2 * PX])
  addLimb(parts.legLGeo, parts.legLLayerGeo, [2 * PX, 6 * PX, 0], [2 * PX, 6 * PX, 2 * PX])

  return {
    pieces,
    dispose: () => {
      for (const obj of disposables) debrisRoot.remove(obj)
    },
  }
}

export function MinecraftAvatar({
  engine,
  equipped = {},
  skinUrl = null,
}: {
  engine: GameEngine
  equipped?: EquippedGear
  skinUrl?: string | null
}) {
  const defaultSkinTex = useLoader(THREE.TextureLoader, MINECRAFT_SKIN_URL)
  const parts = useMemo(() => makeMinecraftRigParts(defaultSkinTex), [defaultSkinTex])

  useEffect(() => {
    const applyTexture = (tex: THREE.Texture) => {
      tex.magFilter = THREE.NearestFilter
      tex.minFilter = THREE.NearestFilter
      tex.generateMipmaps = false
      tex.colorSpace = THREE.SRGBColorSpace
      tex.needsUpdate = true
      parts.baseMat.map = tex
      parts.baseMat.needsUpdate = true
      parts.overlayMat.map = tex
      parts.overlayMat.needsUpdate = true
    }

    if (!skinUrl) {
      applyTexture(defaultSkinTex)
      return
    }

    let cancelled = false
    let loadedTex: THREE.Texture | null = null
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      if (cancelled) return
      const fixedCanvas = normalizeMinecraftSkinToCanvas(img)
      const tex = new THREE.CanvasTexture(fixedCanvas)
      loadedTex = tex
      applyTexture(tex)
    }
    img.onerror = () => {
      if (!cancelled) applyTexture(defaultSkinTex)
    }
    img.src = skinUrl

    return () => {
      cancelled = true
      if (loadedTex) {
        applyTexture(defaultSkinTex)
        loadedTex.dispose()
      }
    }
  }, [skinUrl, parts, defaultSkinTex])

  const root = useRef<THREE.Group>(null)
  const rig = useRef<THREE.Group>(null)
  const debris = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const armR = useRef<THREE.Group>(null)
  const armL = useRef<THREE.Group>(null)
  const legR = useRef<THREE.Group>(null)
  const legL = useRef<THREE.Group>(null)

  const brokenRef = useClassicBreak({
    engine,
    rootRef: root,
    debrisRef: debris,
    build: (r) => buildMinecraftBreak(r, parts),
  })

  const S = useRef({
    limbSwing: 0,
    swingAmt: 0,
    idleT: Math.random() * 4,
    lookT: 2,
    lookY: 0,
    lookX: 0,
    headY: 0,
    headX: 0,
    dip: 0,
    dipVel: 0,
    prevGrounded: true,
    prevVy: 0,
  }).current

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const g = root.current
    const r = rig.current
    if (!g || !r) return

    g.position.set(engine.pos.x, engine.pos.y - PLAYER_HALF.y, engine.pos.z)
    g.rotation.y = engine.facing
    r.visible = !brokenRef.current && !engine.firstPerson && !engine.invisible

    const grounded = engine.grounded
    const speed = Math.hypot(engine.vel.x, engine.vel.z)
    const vy = engine.vel.y

    if (grounded && !S.prevGrounded) {
      const power = Math.min(1.4, Math.max(0, (-S.prevVy - 15) / 46))
      if (power > 0.05) {
        S.dipVel += 2.2 + power * 6.5
        if (power > 0.4) engine.events.onSfx?.('land')
      }
    }
    S.prevGrounded = grounded
    S.prevVy = vy

    S.dipVel += (-170 * S.dip - 13.5 * S.dipVel) * dt
    S.dip = Math.max(0, S.dip + S.dipVel * dt)
    if (S.dip > 0.9) {
      S.dip = 0.9
      if (S.dipVel > 0) S.dipVel = 0
    }

    // Animacion clasica de Minecraft:
    // - Caminar/correr: pendulo opuesto rigido en piernas y brazos (sin torsion extra)
    // - Idle: ligero balanceo de respiracion en brazos + mirada ocasional de la cabeza
    // - Salto/caida: brazos ligeramente levantados y piernas en paso
    const targetAmt = grounded ? Math.min(1, speed / WALK_SPEED) : 0.72
    const kAmt = 1 - Math.exp(-dt * 12)
    S.swingAmt += (targetAmt - S.swingAmt) * kAmt
    S.limbSwing += dt * (grounded ? speed * 0.68 : 2.6)

    const sw = S.limbSwing
    const amt = S.swingAmt
    S.idleT += dt
    const idleZ = Math.cos(S.idleT * 1.45) * 0.05 + 0.05
    const idleX = Math.sin(S.idleT * 1.1) * 0.045

    let armRx = 0
    let armLx = 0
    let legRx = 0
    let legLx = 0
    let armRz = idleZ
    let armLz = -idleZ
    let bob = 0

    if (grounded && speed <= 0.6) {
      armRx = idleX
      armLx = -idleX
      legRx = 0
      legLx = 0
      S.lookT -= dt
      if (S.lookT <= 0) {
        S.lookT = 2.4 + Math.random() * 3.2
        S.lookY = (Math.random() - 0.5) * 0.85
        S.lookX = (Math.random() - 0.5) * 0.16
      }
    } else if (grounded) {
      // Formula clasica de swing de Minecraft (pierna izquierda/derecha y brazo opuesto)
      legRx = Math.cos(sw) * 1.05 * amt
      legLx = -Math.cos(sw) * 1.05 * amt
      armRx = -Math.cos(sw) * 0.88 * amt + idleX * 0.4
      armLx = Math.cos(sw) * 0.88 * amt - idleX * 0.4
      bob = Math.abs(Math.sin(sw)) * 0.06 * amt
      S.lookY = 0
      S.lookX = -0.04 * amt
    } else if (vy > 0) {
      armRx = -0.55
      armLx = -0.55
      armRz = 0.22
      armLz = -0.22
      legRx = 0.42
      legLx = -0.28
      S.lookY = 0
      S.lookX = -0.08
    } else {
      armRx = -0.25 + Math.sin(engine.clock * 9) * 0.06
      armLx = -0.25 - Math.sin(engine.clock * 9) * 0.06
      armRz = 0.42
      armLz = -0.42
      legRx = -0.22
      legLx = 0.34
      S.lookY = 0
      S.lookX = 0.1
    }

    let rigLean = 0
    let rigSway = 0
    let rigTwist = 0
    if (engine.sitting || engine.activeAnim) {
      const pose = engine.sitting
        ? evaluateSitPose(engine.animTime)
        : evaluateAnimationPose(engine.activeAnim!, engine.animTime)
      armRx = pose.armRx
      armLx = pose.armLx
      armRz = pose.armRz
      armLz = pose.armLz
      legRx = -pose.hipR
      legLx = -pose.hipL
      S.lookY = pose.headY
      S.lookX = pose.headX
      rigLean = pose.lean
      rigSway = pose.sway
      rigTwist = pose.twist
      bob = pose.bob
    }

    const kh = 1 - Math.exp(-dt * 12)
    S.headY += (S.lookY - S.headY) * kh
    S.headX += (S.lookX - S.headX) * kh

    const sq = Math.min(0.16, S.dip * 0.22)
    r.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5)
    r.position.y = bob
    r.rotation.order = 'YXZ'
    r.rotation.set(rigLean, rigTwist, rigSway)

    if (head.current) {
      head.current.rotation.y = S.headY
      head.current.rotation.x = S.headX
    }
    if (armR.current) armR.current.rotation.set(armRx, 0, -armRz)
    if (armL.current) armL.current.rotation.set(armLx, 0, -armLz)
    if (legR.current) legR.current.rotation.x = legRx
    if (legL.current) legL.current.rotation.x = legLx
  })

  return (
    <group ref={root}>
      <group ref={rig}>
        {/* Cabeza (pivote en el cuello y = 24px) */}
        <group ref={head} position={[0, 24 * PX, 0]}>
          <mesh geometry={parts.headGeo} material={parts.baseMat} position={[0, 4 * PX, 0]} castShadow receiveShadow />
          <mesh geometry={parts.headLayerGeo} material={parts.overlayMat} position={[0, 4 * PX, 0]} castShadow />
          <group position={[0, 4 * PX, 0]}>
            <HeadGear
              headId={equipped.head}
              capId={equipped.cap}
              maskId={equipped.mask}
              helmetId={equipped.helmet}
            />
          </group>
        </group>

        {/* Torso (y = 12..24px) */}
        <mesh geometry={parts.bodyGeo} material={parts.baseMat} position={[0, 18 * PX, 0]} castShadow receiveShadow />
        <mesh geometry={parts.bodyLayerGeo} material={parts.overlayMat} position={[0, 18 * PX, 0]} castShadow />
        <group position={[0, 18 * PX, 0]}>
          <WingsGear id={equipped.wings} />
          <BackpackGear id={equipped.backpack} />
          <NecklaceGear id={equipped.necklace} />
        </group>

        {/* Brazo derecho (-X, pivote en el hombro y = 22px) */}
        <group ref={armR} position={[-6 * PX, 22 * PX, 0]}>
          <mesh geometry={parts.armRGeo} material={parts.baseMat} position={[0, -4 * PX, 0]} castShadow receiveShadow />
          <mesh geometry={parts.armRLayerGeo} material={parts.overlayMat} position={[0, -4 * PX, 0]} castShadow />
        </group>

        {/* Brazo izquierdo (+X, pivote en el hombro y = 22px) */}
        <group ref={armL} position={[6 * PX, 22 * PX, 0]}>
          <mesh geometry={parts.armLGeo} material={parts.baseMat} position={[0, -4 * PX, 0]} castShadow receiveShadow />
          <mesh geometry={parts.armLLayerGeo} material={parts.overlayMat} position={[0, -4 * PX, 0]} castShadow />
          {equipped.weapon && (
            <group position={[0.15, -1.0, 0.45]}>
              <HeldWeapon id={equipped.weapon} />
            </group>
          )}
        </group>

        {/* Pierna derecha (-X, pivote en la cadera y = 12px) */}
        <group ref={legR} position={[-2 * PX, 12 * PX, 0]}>
          <mesh geometry={parts.legRGeo} material={parts.baseMat} position={[0, -6 * PX, 0]} castShadow receiveShadow />
          <mesh geometry={parts.legRLayerGeo} material={parts.overlayMat} position={[0, -6 * PX, 0]} castShadow />
        </group>

        {/* Pierna izquierda (+X, pivote en la cadera y = 12px) */}
        <group ref={legL} position={[2 * PX, 12 * PX, 0]}>
          <mesh geometry={parts.legLGeo} material={parts.baseMat} position={[0, -6 * PX, 0]} castShadow receiveShadow />
          <mesh geometry={parts.legLLayerGeo} material={parts.overlayMat} position={[0, -6 * PX, 0]} castShadow />
        </group>
      </group>
      <group ref={debris} />
    </group>
  )
}
