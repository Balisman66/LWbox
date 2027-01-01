'use client'

import { useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import * as THREE from 'three'
import { PLAYER_HALF, WALK_SPEED, type GameEngine } from '@/lib/game/engine'
import { evaluateAnimationPose, evaluateSitPose } from '@/lib/game/animations'
import type { EmoKit } from '@/lib/game/emo'
import type { EquippedGear } from '@/lib/shop/catalog'
import { getPantsMaterials, getShirtMaterials, type OutfitMaterialSet } from '@/lib/shop/textures'
import { BackpackGear, HeadGear, HeldWeapon, NecklaceGear, ShoeGear, WingsGear, WristGear } from './AvatarGear'

type PieceId = 'torso' | 'head' | 'armUL' | 'armUR' | 'armLL' | 'armLR' | 'legUL' | 'legUR' | 'legLL' | 'legLR'

const PIECE_IDS: PieceId[] = ['torso', 'head', 'armUL', 'armUR', 'armLL', 'armLR', 'legUL', 'legUR', 'legLL', 'legLR']

// semi-extents de cada pieza para la fisica del suelo al desprenderse
const PIECE_HALF: Record<PieceId, [number, number, number]> = {
  torso: [1.05, 1.0, 0.62],
  head: [0.74, 0.95, 0.72],
  armUL: [0.5, 0.5, 0.5],
  armUR: [0.5, 0.5, 0.5],
  armLL: [0.54, 0.54, 0.54],
  armLR: [0.54, 0.54, 0.54],
  legUL: [0.5, 0.5, 0.5],
  legUR: [0.5, 0.5, 0.5],
  legLL: [0.54, 0.56, 0.58],
  legLR: [0.54, 0.56, 0.58],
}

const GEO = {
  unit: new THREE.BoxGeometry(1, 1, 1),
  torso: new THREE.BoxGeometry(2, 2, 1),
  head: new THREE.BoxGeometry(1.35, 1.25, 1.35),
  sole: new THREE.BoxGeometry(1.06, 0.14, 1.1),
  toe: new THREE.BoxGeometry(0.92, 0.18, 0.16),
  hood: new THREE.BoxGeometry(1.52, 0.56, 0.44),
  hoodIn: new THREE.BoxGeometry(1.3, 0.42, 0.3),
  cord: new THREE.CylinderGeometry(0.032, 0.032, 0.5, 6),
  aglet: new THREE.BoxGeometry(0.075, 0.1, 0.075),
  link: new THREE.BoxGeometry(0.11, 0.1, 0.055),
  lock: new THREE.BoxGeometry(0.17, 0.2, 0.08),
  shackle: new THREE.TorusGeometry(0.062, 0.02, 6, 12, Math.PI),
  band: new THREE.BoxGeometry(1.07, 0.15, 1.07),
  stud: new THREE.ConeGeometry(0.055, 0.1, 4),
  clubShaft: new THREE.CylinderGeometry(0.04, 0.048, 3.2, 8),
  clubGrip: new THREE.CylinderGeometry(0.062, 0.056, 0.72, 8),
  clubHead: new THREE.BoxGeometry(0.22, 0.28, 0.62),
}

const MAT_GOLF = {
  shaft: new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.2 }),
  grip: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 }),
  head: new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.95, roughness: 0.16 }),
}

type V3 = [number, number, number]

function Strand({
  m,
  p,
  r,
  s,
}: {
  m: THREE.Material
  p: V3
  r?: V3
  s: V3
}) {
  return <mesh geometry={GEO.unit} material={m} position={p} rotation={r} scale={s} castShadow />
}

// Contenido de una pieza centrado en su propio origen (se usa igual montado y desprendido)
function PieceBody({
  id,
  kit,
  equipped,
  outfitMats,
  variant = 'boy',
}: {
  id: PieceId
  kit: EmoKit
  equipped: EquippedGear
  outfitMats: OutfitMaterialSet
  variant?: 'boy' | 'girl'
}) {
  const chain = useMemo(() => {
    const links: { p: V3; r: V3 }[] = []
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.125
      const y = 0.74 + 0.22 * (i / 3) * (i / 3)
      links.push({ p: [x, y, 0.535], r: [0, i % 2 ? 0.5 : -0.5, i * 0.36] })
    }
    return links
  }, [])

  if (id === 'torso') {
    const hasCustomShirt = Boolean(equipped.shirt)
    const hasCustomNeck = Boolean(equipped.necklace)
    return (
      <group>
        <mesh geometry={GEO.torso} material={outfitMats.torso ?? kit.torso} castShadow receiveShadow />
        {!hasCustomShirt && (
          <>
            <mesh geometry={GEO.hood} material={kit.hoodie} position={[0, 0.82, -0.58]} rotation={[-0.34, 0, 0]} castShadow />
            <mesh geometry={GEO.hoodIn} material={kit.dark} position={[0, 0.9, -0.56]} rotation={[-0.34, 0, 0]} />
            {[-0.2, 0.2].map((x) => (
              <group key={x}>
                <mesh geometry={GEO.cord} material={kit.sole} position={[x, 0.72, 0.535]} rotation={[0.06, 0, x > 0 ? -0.05 : 0.05]} />
                <mesh geometry={GEO.aglet} material={kit.metal} position={[x * 1.03, 0.44, 0.55]} />
              </group>
            ))}
          </>
        )}
        {!hasCustomNeck &&
          (variant === 'girl' ? (
            <>
              {/* choker gotico con dije plateado */}
              <mesh geometry={GEO.unit} material={kit.dark} position={[0, 0.96, 0.04]} scale={[0.98, 0.14, 0.96]} castShadow />
              <mesh geometry={GEO.shackle} material={kit.metal} position={[0, 0.87, 0.53]} rotation={[Math.PI, 0, 0]} />
              {[-0.3, -0.15, 0.15, 0.3].map((x) => (
                <mesh key={x} geometry={GEO.stud} material={kit.metal} position={[x, 0.96, 0.54]} rotation={[Math.PI / 2, 0, 0]} />
              ))}
            </>
          ) : (
            <>
              {chain.map((l, i) => (
                <mesh key={i} geometry={GEO.link} material={kit.metal} position={l.p} rotation={l.r} castShadow />
              ))}
              <mesh geometry={GEO.lock} material={kit.metal} position={[0, 0.62, 0.56]} castShadow />
              <mesh geometry={GEO.shackle} material={kit.metal} position={[0, 0.715, 0.56]} />
            </>
          ))}
        {variant === 'girl' && !hasCustomShirt && (
          <>
            {/* detalle de cinturon con tachuelas + borde plisado */}
            <mesh geometry={GEO.unit} material={kit.dark} position={[0, -0.82, 0]} scale={[2.06, 0.14, 1.08]} castShadow />
            <mesh geometry={GEO.unit} material={kit.metal} position={[0, -0.82, 0.55]} scale={[0.26, 0.16, 0.06]} />
            <mesh geometry={GEO.unit} material={kit.dark} position={[0, -0.96, 0]} scale={[2.12, 0.18, 1.14]} castShadow />
          </>
        )}
        <WingsGear id={equipped.wings} />
        <BackpackGear id={equipped.backpack} />
        <NecklaceGear id={equipped.necklace} />
      </group>
    )
  }

  if (id === 'head') {
    const hideHair = Boolean(equipped.head || equipped.helmet || equipped.mask === 'mask-black-balaclava')
    return (
      <group>
        {!equipped.head && <mesh geometry={GEO.head} material={kit.head} castShadow receiveShadow />}
        {!hideHair && variant === 'girl' && (
          <>
            {/* pelo largo mujer emo: casquete con volumen, melena trasera, mechones laterales largos, flequillo magenta y horquillas */}
            <mesh geometry={GEO.unit} material={kit.hair} position={[0, 0.45, -0.02]} scale={[1.5, 0.54, 1.5]} castShadow />
            <Strand m={kit.hair} p={[0, 0.64, -0.06]} s={[1.18, 0.24, 1.2]} />
            {/* cortina trasera larga */}
            <mesh geometry={GEO.unit} material={kit.hair} position={[0, -0.45, -0.74]} scale={[1.56, 1.88, 0.34]} castShadow />
            <Strand m={kit.hair} p={[-0.58, -1.28, -0.78]} r={[0.08, 0, 0.08]} s={[0.46, 0.62, 0.28]} />
            <Strand m={kit.hair} p={[0, -1.36, -0.8]} r={[0.08, 0, 0]} s={[0.68, 0.72, 0.28]} />
            <Strand m={kit.hair} p={[0.58, -1.28, -0.78]} r={[0.08, 0, -0.08]} s={[0.46, 0.62, 0.28]} />
            {/* laterales largos enmarcando el rostro */}
            <Strand m={kit.hair} p={[-0.7, -0.1, -0.08]} s={[0.24, 1.12, 1.18]} />
            <Strand m={kit.hair} p={[0.7, -0.1, -0.08]} s={[0.24, 1.12, 1.18]} />
            <Strand m={kit.hair} p={[-0.7, -0.76, 0.62]} r={[0.04, 0, 0.05]} s={[0.28, 1.24, 0.28]} />
            <Strand m={kit.hair} p={[0.7, -0.76, 0.62]} r={[0.04, 0, -0.05]} s={[0.28, 1.24, 0.28]} />
            <Strand m={kit.hair} p={[-0.64, -1.25, 0.66]} r={[0.06, 0, -0.12]} s={[0.24, 0.56, 0.24]} />
            <Strand m={kit.hair} p={[0.64, -1.25, 0.66]} r={[0.06, 0, 0.12]} s={[0.24, 0.56, 0.24]} />
            {/* flequillo largo con mechon magenta-violeta */}
            <Strand m={kit.hair} p={[0.16, 0.36, 0.68]} r={[0, 0, -0.38]} s={[1.08, 0.42, 0.2]} />
            <Strand m={kit.hair} p={[-0.36, 0.4, 0.675]} r={[0, 0, 0.34]} s={[0.84, 0.36, 0.2]} />
            <Strand m={kit.hairStreak} p={[0.36, 0.18, 0.72]} r={[0, 0, -0.34]} s={[0.16, 0.92, 0.14]} />
            <Strand m={kit.hairStreak} p={[0.48, -0.06, 0.7]} r={[0, 0, -0.18]} s={[0.11, 0.76, 0.12]} />
            {/* horquillas / clips oscuros con detalle metalico */}
            <Strand m={kit.metal} p={[-0.5, 0.36, 0.76]} r={[0, 0, 0.42]} s={[0.3, 0.055, 0.06]} />
            <Strand m={kit.metal} p={[-0.54, 0.26, 0.76]} r={[0, 0, 0.26]} s={[0.28, 0.055, 0.06]} />
          </>
        )}
        {!hideHair && variant === 'boy' && (
          <>
            {/* pelo emo: casquete, nuca, patillas y flequillo lateral sobre un ojo */}
            <mesh geometry={GEO.unit} material={kit.hair} position={[0, 0.43, -0.02]} scale={[1.48, 0.52, 1.48]} castShadow />
            <mesh geometry={GEO.unit} material={kit.hair} position={[0, 0.0, -0.63]} scale={[1.46, 1.1, 0.32]} castShadow />
            <Strand m={kit.hair} p={[-0.66, -0.04, -0.15]} s={[0.18, 0.92, 1.1]} />
            <Strand m={kit.hair} p={[0.66, -0.04, -0.15]} s={[0.18, 0.92, 1.1]} />
            <Strand m={kit.hair} p={[0.1, 0.34, 0.665]} r={[0, 0, -0.48]} s={[1.12, 0.44, 0.2]} />
            <Strand m={kit.hair} p={[-0.32, 0.42, 0.66]} r={[0, 0, 0.36]} s={[0.86, 0.34, 0.2]} />
            <Strand m={kit.hair} p={[-0.14, 0.28, 0.7]} r={[0, 0, -0.16]} s={[0.2, 0.56, 0.16]} />
            <Strand m={kit.hairStreak} p={[0.3, 0.22, 0.72]} r={[0, 0, -0.52]} s={[0.13, 0.78, 0.12]} />
            <Strand m={kit.hair} p={[-0.645, -0.16, 0.36]} r={[0, 0, 0.06]} s={[0.15, 0.66, 0.14]} />
            <Strand m={kit.hair} p={[0.645, -0.16, 0.36]} r={[0, 0, -0.06]} s={[0.15, 0.66, 0.14]} />
            <Strand m={kit.hair} p={[0.06, 0.6, -0.16]} r={[-0.1, 0, 0.14]} s={[0.6, 0.26, 0.56]} />
            <Strand m={kit.hair} p={[-0.22, 0.57, 0.1]} r={[0.08, 0, -0.18]} s={[0.66, 0.24, 0.46]} />
            <Strand m={kit.hair} p={[-0.38, -0.52, -0.6]} r={[0.3, 0, 0.12]} s={[0.3, 0.46, 0.22]} />
            <Strand m={kit.hair} p={[0.38, -0.52, -0.6]} r={[0.3, 0, -0.12]} s={[0.3, 0.46, 0.22]} />
          </>
        )}
        <HeadGear
          headId={equipped.head}
          capId={equipped.cap}
          maskId={equipped.mask}
          helmetId={equipped.helmet}
        />
      </group>
    )
  }

  if (id === 'armUL' || id === 'armUR') {
    return <mesh geometry={GEO.unit} material={outfitMats.armU ?? kit.armU} castShadow />
  }

  if (id === 'armLL' || id === 'armLR') {
    return (
      <group>
        <mesh geometry={GEO.unit} material={outfitMats.armL ?? kit.armL} castShadow />
        {!equipped.bracelets && (
          <>
            <mesh geometry={GEO.band} material={kit.band} position={[0, -0.17, 0]} castShadow />
            {[-0.26, 0, 0.26].map((x) => (
              <mesh key={x} geometry={GEO.stud} material={kit.metal} position={[x, -0.17, 0.56]} rotation={[Math.PI / 2, 0, 0]} />
            ))}
            {[-1, 1].map((sx) => (
              <mesh
                key={sx}
                geometry={GEO.stud}
                material={kit.metal}
                position={[sx * 0.56, -0.17, 0]}
                rotation={[0, 0, -sx * (Math.PI / 2)]}
              />
            ))}
          </>
        )}
        <WristGear id={equipped.bracelets} />
        {id === 'armLR' && equipped.weapon && (
          <group rotation={[1.45, 0, 0]}>
            <HeldWeapon id={equipped.weapon} />
          </group>
        )}
      </group>
    )
  }

  if (id === 'legUL' || id === 'legUR') {
    return <mesh geometry={GEO.unit} material={outfitMats.legU ?? kit.legU} castShadow />
  }

  return (
    <group>
      <mesh geometry={GEO.unit} material={outfitMats.legL ?? kit.legL} castShadow receiveShadow />
      {equipped.shoes ? (
        <ShoeGear id={equipped.shoes} />
      ) : (
        <>
          <mesh geometry={GEO.sole} material={kit.sole} position={[0, -0.43, 0.02]} castShadow />
          <mesh geometry={GEO.toe} material={kit.sole} position={[0, -0.37, 0.5]} castShadow />
        </>
      )}
    </group>
  )
}

export interface AvatarHandle {
  update: (dt: number) => void
}

interface PieceSim {
  pos: THREE.Vector3
  vel: THREE.Vector3
  quat: THREE.Quaternion
  ang: THREE.Vector3
  half: THREE.Vector3
  rest: boolean
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

export function Avatar({
  engine,
  kit,
  equipped = {},
  variant = 'boy',
  ref,
}: {
  engine: GameEngine
  kit: EmoKit
  equipped?: EquippedGear
  variant?: 'boy' | 'girl'
  ref?: Ref<AvatarHandle>
}) {
  const equippedRef = useRef(equipped)
  equippedRef.current = equipped
  const outfitMats = useMemo<OutfitMaterialSet>(() => {
    const s = getShirtMaterials(equipped.shirt)
    const p = getPantsMaterials(equipped.pants)
    return { ...s, ...p }
  }, [equipped.shirt, equipped.pants])

  const R = useRef({
    root: null as THREE.Group | null,
    pelvis: null as THREE.Group | null,
    head: null as THREE.Group | null,
    shL: null as THREE.Group | null,
    elL: null as THREE.Group | null,
    shR: null as THREE.Group | null,
    elR: null as THREE.Group | null,
    hipL: null as THREE.Group | null,
    knL: null as THREE.Group | null,
    hipR: null as THREE.Group | null,
    knR: null as THREE.Group | null,
    debrisRoot: null as THREE.Group | null,
    golfClub: null as THREE.Group | null,
    attached: {} as Partial<Record<PieceId, THREE.Group | null>>,
    debris: {} as Partial<Record<PieceId, THREE.Group | null>>,
  }).current

  const S = useRef({
    phase: 0,
    idleT: Math.random() * 4,
    hipL: 0,
    hipR: 0,
    hipLz: 0,
    hipRz: 0,
    kneeL: 0.05,
    kneeR: 0.05,
    armLx: 0,
    armRx: 0,
    armLz: -0.1,
    armRz: 0.1,
    elbL: -0.22,
    elbR: -0.22,
    lean: 0,
    sway: 0,
    twist: 0,
    headX: 0,
    headY: 0,
    headZ: 0,
    drop: 0,
    dropVel: 0,
    prevGrounded: true,
    prevVy: 0,
    lookT: 2,
    lookY: 0,
    lookX: 0,
    prevDeaths: engine.deaths,
    prevNonce: engine.detachNonce,
    mode: 'attached' as 'attached' | 'falling' | 'reassemble',
    t: 0,
    delay: 0,
    pieces: {} as Record<PieceId, PieceSim>,
  }).current

  const tmp = useMemo(
    () => ({
      m1: new THREE.Matrix4(),
      m2: new THREE.Matrix4(),
      inv: new THREE.Matrix4(),
      v: new THREE.Vector3(),
      v2: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      q2: new THREE.Quaternion(),
      s: new THREE.Vector3(),
      center: new THREE.Vector3(0, 3, 0),
    }),
    [],
  )

  for (const id of PIECE_IDS) {
    if (!S.pieces[id]) {
      S.pieces[id] = {
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        ang: new THREE.Vector3(),
        half: new THREE.Vector3(...PIECE_HALF[id]),
        rest: false,
      }
    }
  }

  const setAttachedVisible = (v: boolean) => {
    for (const id of PIECE_IDS) {
      const n = R.attached[id]
      if (n) n.visible = v
    }
  }

  const captureAttached = () => {
    const root = R.root
    if (!root) return
    root.updateWorldMatrix(true, true)
    tmp.inv.copy(root.matrixWorld).invert()
    for (const id of PIECE_IDS) {
      const node = R.attached[id]
      const p = S.pieces[id]
      if (!node) continue
      tmp.m2.multiplyMatrices(tmp.inv, node.matrixWorld)
      tmp.m2.decompose(p.pos, p.quat, tmp.s)
    }
  }

  const startBreak = () => {
    const root = R.root
    if (!root || !R.debrisRoot) return
    captureAttached()
    for (const id of PIECE_IDS) {
      const p = S.pieces[id]
      const dx = p.pos.x - tmp.center.x
      const dz = p.pos.z - tmp.center.z
      let hx = dx
      let hz = dz
      const len = Math.hypot(hx, hz)
      if (len < 0.25) {
        const a = Math.random() * Math.PI * 2
        hx = Math.cos(a)
        hz = Math.sin(a)
      } else {
        hx /= len
        hz /= len
      }
      const out = 2.6 + Math.random() * 3.4
      p.vel.set(hx * out, 6.2 + Math.random() * 4.6, hz * out - 1.4)
      p.ang.set((Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11)
      p.rest = false
    }
    R.debrisRoot.visible = true
    setAttachedVisible(false)
    S.mode = 'falling'
    S.t = 0
  }

  const startRespawn = () => {
    const root = R.root
    if (!root || !R.debrisRoot) return
    captureAttached()
    for (const id of PIECE_IDS) {
      const p = S.pieces[id]
      const a = Math.random() * Math.PI * 2
      const r = 1.3 + Math.random() * 2.6
      const axis = tmp.v.set(Math.cos(a), 0.15, Math.sin(a)).normalize()
      p.quat.setFromAxisAngle(axis, Math.PI / 2 + (Math.random() - 0.5) * 0.7)
      p.pos.set(Math.cos(a) * r, p.half.y + 0.03, Math.sin(a) * r)
      p.vel.set(0, 0, 0)
      p.ang.set(0, 0, 0)
      p.rest = true
    }
    R.debrisRoot.visible = true
    setAttachedVisible(false)
    S.mode = 'reassemble'
    S.t = 0
    S.delay = 0.14
  }

  const updatePose = (dt: number) => {
    const root = R.root
    const pelvis = R.pelvis
    const head = R.head
    if (!root || !pelvis || !head) return
    const grounded = engine.grounded
    const speed = Math.hypot(engine.vel.x, engine.vel.z)
    const vy = engine.vel.y
    const clock = engine.clock

    // impacto al aterrizar -> muelle de agachado (rodillas que absorben)
    if (grounded && !S.prevGrounded) {
      const power = Math.min(1.5, Math.max(0, (-S.prevVy - 15) / 46))
      if (power > 0.05) {
        S.dropVel += 2.6 + power * 9.8
        if (power > 0.4) engine.events.onSfx?.('land')
      }
    }
    S.prevGrounded = grounded
    S.prevVy = vy

    const K = 185
    const C = 14.5
    S.dropVel += (-K * S.drop - C * S.dropVel) * dt
    S.drop = Math.max(0, S.drop + S.dropVel * dt)
    if (S.drop > 1.3) {
      S.drop = 1.3
      if (S.dropVel > 0) S.dropVel = 0
    }
    // drop = 2(1 - cos a): con las rodillas dobladas el pie sigue en el suelo
    const a = Math.acos(clamp(1 - S.drop / 2, -1, 1))
    const stagger = Math.min(1, S.drop / 0.55)

    let tHipL = 0
    let tHipR = 0
    let tKneeL = 0.05
    let tKneeR = 0.05
    let tHipLz = 0
    let tHipRz = 0
    let tArmLx = 0
    let tArmRx = 0
    let tArmLz = -0.09
    let tArmRz = 0.09
    let tElbL = -0.22
    let tElbR = -0.22
    let tLean = 0
    let tSway = 0
    let tTwist = 0
    let tHeadX = 0
    let tHeadY = 0
    let tHeadZ = 0
    let bob = 0
    let headRate = 12

    const idle = grounded && speed <= 0.6

    if (idle) {
      // idle estilo Roblox: respira, balancea el peso, brazos colgando, mira alrededor
      S.idleT += dt
      const t = S.idleT
      headRate = 3.4
      bob = Math.sin(t * 1.7) * 0.02
      tSway = Math.sin(t * 0.85) * 0.035
      tLean = 0.025 + Math.sin(t * 1.7) * 0.012
      tTwist = Math.sin(t * 0.85) * 0.045
      tArmLx = Math.sin(t * 1.7) * 0.07 + Math.sin(t * 0.6 + 0.8) * 0.05
      tArmRx = Math.sin(t * 1.7 + 0.9) * 0.07 + Math.sin(t * 0.6 + 2.2) * 0.05
      tArmLz = -0.1 - Math.sin(t * 0.85) * 0.03
      tArmRz = 0.1 - Math.sin(t * 0.85) * 0.03
      tElbL = -0.24 + Math.sin(t * 1.7 + 0.5) * 0.05
      tElbR = -0.24 + Math.sin(t * 1.7 + 1.4) * 0.05
      tHipLz = -tSway * 1.4
      tHipRz = -tSway * 1.4
      tKneeL = 0.05 + Math.abs(tSway) * 0.5
      tKneeR = 0.05 + Math.abs(tSway) * 0.5
      S.lookT -= dt
      if (S.lookT <= 0) {
        S.lookT = 2.2 + Math.random() * 3.4
        S.lookY = (Math.random() - 0.5) * 1.15
        S.lookX = (Math.random() - 0.5) * 0.2
      }
      tHeadY = S.lookY
      tHeadX = S.lookX + Math.sin(t * 1.7) * 0.025
      tHeadZ = Math.sin(t * 0.85 + 0.6) * 0.045
    } else if (grounded) {
      // caminar: zancada con rodilla que se dobla al avanzar y brazos en contrafase
      S.phase += dt * speed * 0.6
      S.lookT = 0
      const ph = S.phase
      const run = Math.min(1, speed / WALK_SPEED)
      const A = 0.8 * run
      const B = 0.64 * run
      const c = Math.cos(ph)
      const s = Math.sin(ph)
      tHipL = A * c
      tHipR = -A * c
      tKneeL = 0.08 + 1.2 * run * Math.max(0, -s)
      tKneeR = 0.08 + 1.2 * run * Math.max(0, s)
      tArmLx = B * c
      tArmRx = -B * c
      tArmLz = -0.12
      tArmRz = 0.12
      tElbL = -(0.3 + 0.36 * Math.max(0, -c))
      tElbR = -(0.3 + 0.36 * Math.max(0, c))
      tLean = 0.1 * run + 0.02
      tTwist = s * 0.09 * run
      tSway = c * 0.035 * run
      bob = 0.02 - Math.abs(s) * 0.075 * run
      tHeadX = -0.05 * run
      tHeadY = -tTwist * 0.7
      tHeadZ = -tSway * 0.6
    } else {
      // en el aire: subir con rodillas recogidas / caer con brazos arriba
      S.lookT = 0
      if (vy > 0) {
        tArmLx = -0.25
        tArmRx = -0.25
        tArmLz = -2.35
        tArmRz = 2.35
        tElbL = -0.45
        tElbR = -0.45
        tHipL = 0.55
        tHipR = 0.28
        tKneeL = 0.95
        tKneeR = 0.65
        tLean = 0.08
        tHeadX = -0.08
      } else {
        const fl = Math.sin(clock * 11) * 0.08
        tArmLx = 0.15 + fl
        tArmRx = 0.15 - fl
        tArmLz = -2.0 - fl
        tArmRz = 2.0 - fl
        tElbL = -0.3
        tElbR = -0.3
        tHipL = 0.3
        tHipR = 0.5
        tKneeL = 0.55
        tKneeR = 0.8
        tLean = -0.05
        tHeadX = 0.1
        tHeadZ = fl * 0.6
      }
    }

    // pose de aterrizaje "skater": cuerpo girado, rodillas al frente y brazos abiertos
    if (stagger > 0.001) {
      tLean += 0.26 * stagger
      tTwist += 0.3 * stagger
      tSway += 0.06 * stagger
      tArmLz -= 0.75 * stagger
      tArmRz += 0.75 * stagger
      tArmLx += 0.35 * stagger
      tArmRx += 0.2 * stagger
      tElbL -= 0.35 * stagger
      tElbR -= 0.35 * stagger
      tHipL += 0.24 * stagger
      tHipR -= 0.16 * stagger
      tHeadX -= 0.16 * stagger
      tHeadY -= 0.16 * stagger
    }

    // Raise right arm forward when holding a weapon (unless playing an emote/dance or sitting)
    if (equippedRef.current.weapon && !engine.activeAnim && !engine.sitting) {
      tArmRx = -1.45
      tArmRz = 0.04
      tElbR = -0.05
    }

    if (engine.sitting || engine.activeAnim) {
      const pose = engine.sitting
        ? evaluateSitPose(engine.animTime)
        : evaluateAnimationPose(engine.activeAnim!, engine.animTime)
      tHipL = pose.hipL
      tHipR = pose.hipR
      tHipLz = pose.hipLz
      tHipRz = pose.hipRz
      tKneeL = pose.kneeL
      tKneeR = pose.kneeR
      tArmLx = pose.armLx
      tArmRx = pose.armRx
      tArmLz = pose.armLz
      tArmRz = pose.armRz
      tElbL = pose.elbL
      tElbR = pose.elbR
      tLean = pose.lean
      tSway = pose.sway
      tTwist = pose.twist
      tHeadX = pose.headX
      tHeadY = pose.headY
      tHeadZ = pose.headZ
      bob = pose.bob
      headRate = 14
    }

    if (R.golfClub) {
      R.golfClub.visible = engine.activeAnim === 'bad-golf' && S.mode === 'attached'
    }

    const k = 1 - Math.exp(-dt * 13)
    S.hipL += (tHipL - S.hipL) * k
    S.hipR += (tHipR - S.hipR) * k
    S.hipLz += (tHipLz - S.hipLz) * k
    S.hipRz += (tHipRz - S.hipRz) * k
    S.kneeL += (tKneeL - S.kneeL) * k
    S.kneeR += (tKneeR - S.kneeR) * k
    S.armLx += (tArmLx - S.armLx) * k
    S.armRx += (tArmRx - S.armRx) * k
    S.armLz += (tArmLz - S.armLz) * k
    S.armRz += (tArmRz - S.armRz) * k
    S.elbL += (tElbL - S.elbL) * k
    S.elbR += (tElbR - S.elbR) * k
    S.lean += (tLean - S.lean) * k
    S.sway += (tSway - S.sway) * k
    S.twist += (tTwist - S.twist) * k
    const kh = 1 - Math.exp(-dt * headRate)
    S.headX += (tHeadX - S.headX) * kh
    S.headY += (tHeadY - S.headY) * kh
    S.headZ += (tHeadZ - S.headZ) * kh

    pelvis.position.y = 2 - S.drop + bob
    pelvis.rotation.set(S.lean, S.twist, S.sway, 'YXZ')
    if (R.hipL) R.hipL.rotation.set(-a - S.hipL, 0, S.hipLz - 0.05)
    if (R.hipR) R.hipR.rotation.set(-a - S.hipR, 0, S.hipRz + 0.05)
    if (R.knL) R.knL.rotation.x = Math.min(2.55, 2 * a + S.kneeL)
    if (R.knR) R.knR.rotation.x = Math.min(2.55, 2 * a + S.kneeR)
    if (R.shL) {
      R.shL.rotation.order = 'ZXY'
      R.shL.rotation.set(S.armLx, 0, S.armLz)
    }
    if (R.shR) {
      R.shR.rotation.order = 'ZXY'
      R.shR.rotation.set(S.armRx, 0, S.armRz)
    }
    if (R.elL) R.elL.rotation.x = S.elbL
    if (R.elR) R.elR.rotation.x = S.elbR
    head.rotation.set(S.headX, S.headY, S.headZ)
  }

  const update = (dt: number) => {
    const root = R.root
    if (!root) return
    const p = engine.pos
    root.position.set(p.x, p.y - PLAYER_HALF.y, p.z)
    root.rotation.y = engine.facing
    // en primera persona el cuerpo no se ve, pero las piezas desprendidas siguen a la vista
    if (R.pelvis) R.pelvis.visible = !engine.firstPerson && !engine.invisible

    // disparadores externos
    if (engine.detachNonce !== S.prevNonce) {
      S.prevNonce = engine.detachNonce
      if (S.mode === 'attached') startBreak()
    }
    if (engine.deaths !== S.prevDeaths) {
      S.prevDeaths = engine.deaths
      S.drop = 0
      S.dropVel = 0
      S.prevGrounded = engine.grounded
      S.prevVy = 0
      startRespawn()
    }

    if (S.mode === 'attached') {
      updatePose(dt)
      return
    }

    const floor = engine.detachedFloor

    if (S.mode === 'falling') {
      S.t += dt
      for (const id of PIECE_IDS) {
        const pc = S.pieces[id]
        if (!pc.rest) {
          pc.vel.y -= 78 * dt
          pc.pos.addScaledVector(pc.vel, dt)
          const w = pc.ang.length()
          if (w > 1e-4) {
            tmp.q.setFromAxisAngle(tmp.v.copy(pc.ang).multiplyScalar(1 / w), w * dt)
            pc.quat.premultiply(tmp.q).normalize()
          }
          tmp.m1.makeRotationFromQuaternion(pc.quat)
          const e = tmp.m1.elements
          const ext = Math.abs(e[1]) * pc.half.x + Math.abs(e[5]) * pc.half.y + Math.abs(e[9]) * pc.half.z
          const minY = floor + ext + 0.01
          if (pc.pos.y <= minY) {
            pc.pos.y = minY
            if (pc.vel.y < 0) {
              const impact = -pc.vel.y
              pc.vel.y = impact > 6.5 ? impact * 0.36 : 0
              pc.vel.x *= 0.7
              pc.vel.z *= 0.7
              pc.ang.multiplyScalar(0.7)
              if (impact <= 6.5 && Math.hypot(pc.vel.x, pc.vel.z) < 0.5 && pc.ang.length() < 1.2) pc.rest = true
            }
            pc.vel.x *= 1 - 2.6 * dt
            pc.vel.z *= 1 - 2.6 * dt
            pc.ang.multiplyScalar(1 - 3.2 * dt)
          }
        }
        const node = R.debris[id]
        if (node) {
          node.position.copy(pc.pos)
          node.quaternion.copy(pc.quat)
        }
      }
      if (!engine.detached) {
        S.mode = 'reassemble'
        S.t = 0
        S.delay = 0.05
      }
      return
    }

    // reensamblado: las piezas vuelan de vuelta a su sitio
    S.t += dt
    const T = 0.6
    const alpha = clamp((S.t - S.delay) / T, 0, 1)
    const kk = alpha * alpha * (3 - 2 * alpha)
    root.updateWorldMatrix(true, true)
    tmp.inv.copy(root.matrixWorld).invert()
    for (const id of PIECE_IDS) {
      const node = R.debris[id]
      const att = R.attached[id]
      const pc = S.pieces[id]
      if (!node || !att) continue
      tmp.m2.multiplyMatrices(tmp.inv, att.matrixWorld)
      tmp.m2.decompose(tmp.v2, tmp.q2, tmp.s)
      node.position.lerpVectors(pc.pos, tmp.v2, kk)
      node.quaternion.slerpQuaternions(pc.quat, tmp.q2, kk)
      node.scale.setScalar(1 + Math.sin(Math.PI * alpha) * 0.07)
    }
    if (alpha >= 1) {
      for (const id of PIECE_IDS) {
        const node = R.debris[id]
        if (node) node.scale.setScalar(1)
      }
      if (R.debrisRoot) R.debrisRoot.visible = false
      setAttachedVisible(true)
      S.mode = 'attached'
      S.t = 0
      S.drop = 0
      S.dropVel = 0
      S.prevGrounded = engine.grounded
      S.prevVy = 0
    }
  }

  useImperativeHandle(ref, () => ({ update }), [engine, kit])

  return (
    <group ref={(g) => { R.root = g }}>
      <group ref={(g) => { R.pelvis = g }} position={[0, 2, 0]}>
        <group ref={(g) => { R.attached.torso = g }} position={[0, 1, 0]}>
          <PieceBody id="torso" kit={kit} equipped={equipped} outfitMats={outfitMats} variant={variant} />
        </group>
        <group ref={(g) => { R.head = g }} position={[0, 2.5, 0]}>
          <group ref={(g) => { R.attached.head = g }} position={[0, 0.125, 0]}>
            <PieceBody id="head" kit={kit} equipped={equipped} outfitMats={outfitMats} variant={variant} />
          </group>
        </group>

        <group ref={(g) => { R.shL = g }} position={[-1.5, 2, 0]}>
          <group ref={(g) => { R.attached.armUL = g }} position={[0, -0.5, 0]}>
            <PieceBody id="armUL" kit={kit} equipped={equipped} outfitMats={outfitMats} variant={variant} />
          </group>
          <group ref={(g) => { R.elL = g }} position={[0, -1, 0]}>
            <group ref={(g) => { R.attached.armLL = g }} position={[0, -0.5, 0]}>
              <PieceBody id="armLL" kit={kit} equipped={equipped} outfitMats={outfitMats} variant={variant} />
            </group>
          </group>
        </group>
        <group ref={(g) => { R.shR = g }} position={[1.5, 2, 0]}>
          <group ref={(g) => { R.attached.armUR = g }} position={[0, -0.5, 0]}>
            <PieceBody id="armUR" kit={kit} equipped={equipped} outfitMats={outfitMats} variant={variant} />
          </group>
          <group ref={(g) => { R.elR = g }} position={[0, -1, 0]}>
            <group ref={(g) => { R.attached.armLR = g }} position={[0, -0.5, 0]}>
              <PieceBody id="armLR" kit={kit} equipped={equipped} outfitMats={outfitMats} variant={variant} />
              <group ref={(g) => { R.golfClub = g }} visible={false} position={[0, -0.35, 0.35]} rotation={[0.9, 0, 0.1]}>
                <mesh geometry={GEO.clubGrip} material={MAT_GOLF.grip} position={[0, -0.1, 0]} castShadow />
                <mesh geometry={GEO.clubShaft} material={MAT_GOLF.shaft} position={[0, -1.65, 0]} castShadow />
                <mesh geometry={GEO.clubHead} material={MAT_GOLF.head} position={[0, -3.22, 0.22]} rotation={[0.2, 0, 0]} castShadow />
              </group>
            </group>
          </group>
        </group>

        <group ref={(g) => { R.hipL = g }} position={[-0.5, 0, 0]}>
          <group ref={(g) => { R.attached.legUL = g }} position={[0, -0.5, 0]}>
            <PieceBody id="legUL" kit={kit} equipped={equipped} outfitMats={outfitMats} variant={variant} />
          </group>
          <group ref={(g) => { R.knL = g }} position={[0, -1, 0]}>
            <group ref={(g) => { R.attached.legLL = g }} position={[0, -0.5, 0]}>
              <PieceBody id="legLL" kit={kit} equipped={equipped} outfitMats={outfitMats} variant={variant} />
            </group>
          </group>
        </group>
        <group ref={(g) => { R.hipR = g }} position={[0.5, 0, 0]}>
          <group ref={(g) => { R.attached.legUR = g }} position={[0, -0.5, 0]}>
            <PieceBody id="legUR" kit={kit} equipped={equipped} outfitMats={outfitMats} variant={variant} />
          </group>
          <group ref={(g) => { R.knR = g }} position={[0, -1, 0]}>
            <group ref={(g) => { R.attached.legLR = g }} position={[0, -0.5, 0]}>
              <PieceBody id="legLR" kit={kit} equipped={equipped} outfitMats={outfitMats} variant={variant} />
            </group>
          </group>
        </group>
      </group>

      <group ref={(g) => { R.debrisRoot = g }} visible={false}>
        {PIECE_IDS.map((id) => (
          <group key={id} ref={(g) => { R.debris[id] = g }}>
            <PieceBody id={id} kit={kit} equipped={equipped} outfitMats={outfitMats} variant={variant} />
          </group>
        ))}
      </group>
    </group>
  )
}
