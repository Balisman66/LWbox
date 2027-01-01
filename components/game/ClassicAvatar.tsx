'use client'

import { useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { PLAYER_HALF, WALK_SPEED, type GameEngine } from '@/lib/game/engine'
import { evaluateAnimationPose, evaluateSitPose } from '@/lib/game/animations'
import type { EquippedGear } from '@/lib/shop/catalog'
import { BackpackGear, HeadGear, HeldWeapon, NecklaceGear, WingsGear } from './AvatarGear'
import { useClassicBreak, type BreakPiece, type BuiltBreak } from './ClassicBreak'
import { MinecraftAvatar } from './MinecraftAvatar'

export const GIRL_URL = '/roblox/models/bacon-girl.glb'
export const BOY_URL = '/roblox/models/bacon-boy/scene.gltf'

type ClassicKind = 'boy' | 'girl' | 'minecraft'

function prepareModel(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    // la animacion y el giro del avatar mueven el modelo: evita que desaparezca por el frustum
    mesh.frustumCulled = false
  })
  return root
}

export function ClassicAvatar({
  engine,
  kind,
  equipped = {},
  minecraftSkinUrl = null,
}: {
  engine: GameEngine
  kind: ClassicKind
  equipped?: EquippedGear
  minecraftSkinUrl?: string | null
}) {
  if (kind === 'minecraft') {
    return <MinecraftAvatar engine={engine} equipped={equipped} skinUrl={minecraftSkinUrl} />
  }
  return kind === 'girl' ? <GirlAvatar engine={engine} equipped={equipped} /> : <BoyAvatar engine={engine} equipped={equipped} />
}

function ClassicEquippedOverlay({ equipped }: { equipped: EquippedGear }) {
  return (
    <group>
      <group position={[0, 3.05, 0]}>
        <WingsGear id={equipped.wings} />
        <BackpackGear id={equipped.backpack} />
        <NecklaceGear id={equipped.necklace} />
      </group>
      <group position={[0, 4.55, 0]}>
        <HeadGear
          headId={equipped.head}
          capId={equipped.cap}
          maskId={equipped.mask}
          helmetId={equipped.helmet}
        />
      </group>
      {equipped.weapon && (
        <group position={[1.4, 2.75, 0.45]}>
          <HeldWeapon id={equipped.weapon} />
        </group>
      )}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Mujer clásica (Bacon Hair Girl): malla original en piezas separadas */
/* ------------------------------------------------------------------ */

function GirlAvatar({ engine, equipped }: { engine: GameEngine; equipped: EquippedGear }) {
  const gltf = useLoader(GLTFLoader, GIRL_URL)
  const model = useMemo(() => prepareModel(gltf.scene), [gltf])
  const nodes = useMemo(() => {
    const armL = model.getObjectByName('armL')
    const armR = model.getObjectByName('armR')
    if (armL) armL.rotation.order = 'ZXY'
    if (armR) armR.rotation.order = 'ZXY'
    return {
      head: model.getObjectByName('head'),
      armL,
      armR,
      legL: model.getObjectByName('legL'),
      legR: model.getObjectByName('legR'),
    }
  }, [model])

  const root = useRef<THREE.Group>(null)
  const rig = useRef<THREE.Group>(null)
  const debris = useRef<THREE.Group>(null)
  const brokenRef = useClassicBreak({
    engine,
    rootRef: root,
    debrisRef: debris,
    build: (r) => buildGirlBreak(r, model),
  })

  const S = useRef({
    phase: 0,
    idleT: Math.random() * 4,
    lookT: 2,
    lookY: 0,
    lookX: 0,
    legL: 0,
    legR: 0,
    armLx: 0,
    armRx: 0,
    armLz: -0.06,
    armRz: 0.06,
    lean: 0,
    sway: 0,
    twist: 0,
    headX: 0,
    headY: 0,
    headZ: 0,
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
    // el cuerpo solo se ve entero y con la camara fuera de la primera persona
    r.visible = !brokenRef.current && !engine.firstPerson && !engine.invisible

    const grounded = engine.grounded
    const speed = Math.hypot(engine.vel.x, engine.vel.z)
    const vy = engine.vel.y

    // aterrizaje: amortigua con un pequeno aplastado
    if (grounded && !S.prevGrounded) {
      const power = Math.min(1.4, Math.max(0, (-S.prevVy - 15) / 46))
      if (power > 0.05) {
        S.dipVel += 2.2 + power * 7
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

    let tLegL = 0
    let tLegR = 0
    let tArmLx = 0
    let tArmRx = 0
    let tArmLz = -0.06
    let tArmRz = 0.06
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
      S.idleT += dt
      const t = S.idleT
      headRate = 3.6
      bob = Math.sin(t * 1.7) * 0.02
      tSway = Math.sin(t * 0.85) * 0.03
      tLean = 0.02 + Math.sin(t * 1.7) * 0.012
      tTwist = Math.sin(t * 0.85) * 0.04
      tArmLx = Math.sin(t * 1.7) * 0.06 + Math.sin(t * 0.6 + 0.8) * 0.04
      tArmRx = Math.sin(t * 1.7 + 0.9) * 0.06 + Math.sin(t * 0.6 + 2.2) * 0.04
      tArmLz = -0.07 - Math.sin(t * 0.85) * 0.025
      tArmRz = 0.07 - Math.sin(t * 0.85) * 0.025
      S.lookT -= dt
      if (S.lookT <= 0) {
        S.lookT = 2.4 + Math.random() * 3.4
        S.lookY = (Math.random() - 0.5) * 1.05
        S.lookX = (Math.random() - 0.5) * 0.18
      }
      tHeadY = S.lookY
      tHeadX = S.lookX + Math.sin(t * 1.7) * 0.02
      tHeadZ = Math.sin(t * 0.85 + 0.6) * 0.04
    } else if (grounded) {
      S.phase += dt * speed * 0.62
      S.lookT = 0
      const ph = S.phase
      const run = Math.min(1, speed / WALK_SPEED)
      const c = Math.cos(ph)
      const s = Math.sin(ph)
      tLegL = 0.78 * run * c
      tLegR = -0.78 * run * c
      tArmLx = 0.62 * run * c
      tArmRx = -0.62 * run * c
      tArmLz = -0.1
      tArmRz = 0.1
      tLean = 0.09 * run + 0.02
      tTwist = s * 0.08 * run
      tSway = c * 0.03 * run
      bob = 0.02 + Math.abs(s) * 0.05 * run
      tHeadX = -0.04 * run
      tHeadY = -tTwist * 0.7
      tHeadZ = -tSway * 0.6
    } else if (vy > 0) {
      // salto propio de la clasica: rodillas recogidas y brazos atras, el hombro no se despega
      S.lookT = 0
      tArmLx = -0.38
      tArmRx = -0.38
      tArmLz = -0.3
      tArmRz = 0.3
      tLegL = 0.45
      tLegR = 0.2
      tLean = 0.06
      tHeadX = -0.07
    } else {
      // caida: brazos algo abiertos con aleteo suave, sin girar la articulacion como el emo
      S.lookT = 0
      const fl = Math.sin(engine.clock * 11) * 0.06
      tArmLx = -0.15 + fl
      tArmRx = -0.15 - fl
      tArmLz = -0.55 - fl * 0.6
      tArmRz = 0.55 - fl * 0.6
      tLegL = 0.24
      tLegR = 0.36
      tLean = -0.04
      tHeadX = 0.08
    }

    if (engine.sitting || engine.activeAnim) {
      const pose = engine.sitting
        ? evaluateSitPose(engine.animTime)
        : evaluateAnimationPose(engine.activeAnim!, engine.animTime)
      tLegL = pose.hipL
      tLegR = pose.hipR
      tArmLx = pose.armLx
      tArmRx = pose.armRx
      tArmLz = pose.armLz
      tArmRz = pose.armRz
      tLean = pose.lean
      tSway = pose.sway
      tTwist = pose.twist
      tHeadX = pose.headX
      tHeadY = pose.headY
      tHeadZ = pose.headZ
      bob = pose.bob
      headRate = 14
    }

    const k = 1 - Math.exp(-dt * 13)
    S.legL += (tLegL - S.legL) * k
    S.legR += (tLegR - S.legR) * k
    S.armLx += (tArmLx - S.armLx) * k
    S.armRx += (tArmRx - S.armRx) * k
    S.armLz += (tArmLz - S.armLz) * k
    S.armRz += (tArmRz - S.armRz) * k
    S.lean += (tLean - S.lean) * k
    S.sway += (tSway - S.sway) * k
    S.twist += (tTwist - S.twist) * k
    const kh = 1 - Math.exp(-dt * headRate)
    S.headX += (tHeadX - S.headX) * kh
    S.headY += (tHeadY - S.headY) * kh
    S.headZ += (tHeadZ - S.headZ) * kh

    const sq = Math.min(0.18, S.dip * 0.25)
    r.scale.set(1 + sq * 0.55, 1 - sq, 1 + sq * 0.55)
    r.position.y = bob
    r.rotation.order = 'YXZ'
    r.rotation.set(S.lean, S.twist, S.sway)

    if (nodes.legL) nodes.legL.rotation.x = -S.legL
    if (nodes.legR) nodes.legR.rotation.x = -S.legR
    if (nodes.armL) nodes.armL.rotation.set(S.armLx, 0, S.armLz)
    if (nodes.armR) nodes.armR.rotation.set(S.armRx, 0, S.armRz)
    if (nodes.head) nodes.head.rotation.set(S.headX, S.headY, S.headZ)
  })

  return (
    <group ref={root}>
      <group ref={rig}>
        {/* el modelo original mira hacia -Z: se gira media vuelta para caminar de frente al avanzar */}
        <group rotation={[0, Math.PI, 0]}>
          <primitive object={model} />
        </group>
        <ClassicEquippedOverlay equipped={equipped} />
      </group>
      <group ref={debris} visible={false} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Hombre clásico (Bacon Hair): modelo riggeado + animacion original  */
/* ------------------------------------------------------------------ */

// Caja envolvente real de una malla con skin: aplica el hueso de cada vertice muestreado
function measureSkinned(root: THREE.Object3D) {
  const box = new THREE.Box3()
  const v = new THREE.Vector3()
  root.updateMatrixWorld(true)
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh
    if (!(mesh as THREE.Mesh).isMesh) return
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined
    if (!pos) return
    const step = Math.max(1, Math.floor(pos.count / 600))
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i)
      if (mesh.isSkinnedMesh) mesh.applyBoneTransform(i, v)
      v.applyMatrix4(mesh.matrixWorld)
      box.expandByPoint(v)
    }
  })
  return box
}

interface BoySetup {
  inner: THREE.Group
  mixer: THREE.AnimationMixer
  action: THREE.AnimationAction | null
}

// El modelo cargado es unico: se prepara una sola vez y se reutiliza entre montajes
const boySetups = new WeakMap<THREE.Group, BoySetup>()

function createBoySetup(gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] }): BoySetup {
  const model = prepareModel(gltf.scene)
  const box = measureSkinned(model)
  const height = Math.max(1e-4, box.max.y - box.min.y)
  const scale = 5.25 / height
  const center = new THREE.Vector3()
  box.getCenter(center)

  // centra el modelo (pies en y=0) y lo escala a la altura del avatar del juego
  model.position.set(-center.x, -box.min.y, -center.z)
  const inner = new THREE.Group()
  inner.add(model)
  inner.scale.setScalar(scale)

  // El clip original trae una pista de posicion de la cadera en otro espacio (desplaza el cuerpo
  // varios studs). Se conserva el ciclo de rotaciones y el vaiven vertical se hace por codigo.
  const source = gltf.animations[0]
  const tracks = source ? source.tracks.filter((t) => !/Hips_01\.position$/.test(t.name)) : []
  const clip = source ? new THREE.AnimationClip('classic-walk', source.duration, tracks) : null
  const mixer = new THREE.AnimationMixer(model)
  const action = clip ? mixer.clipAction(clip) : null
  if (action) {
    action.play()
    action.setEffectiveWeight(0)
  }
  return { inner, mixer, action }
}

function BoyAvatar({ engine, equipped }: { engine: GameEngine; equipped: EquippedGear }) {
  const gltf = useLoader(GLTFLoader, BOY_URL)
  const setup = useMemo(() => {
    const cached = boySetups.get(gltf.scene)
    if (cached) return cached
    const created = createBoySetup(gltf)
    boySetups.set(gltf.scene, created)
    return created
  }, [gltf])

  const root = useRef<THREE.Group>(null)
  const rig = useRef<THREE.Group>(null)
  const debris = useRef<THREE.Group>(null)
  const brokenRef = useClassicBreak({
    engine,
    rootRef: root,
    debrisRef: debris,
    build: (r) => buildBoyBreak(r, setup.inner),
  })

  const S = useRef({
    walk: 0,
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
    const broken = brokenRef.current
    r.visible = !broken && !engine.firstPerson && !engine.invisible

    let bob = 0
    // mientras las piezas estan desprendidas la animacion se congela en la ultima pose
    if (!broken) {
      const grounded = engine.grounded
      const speed = Math.hypot(engine.vel.x, engine.vel.z)
      const vy = engine.vel.y

      if (grounded && !S.prevGrounded) {
        const power = Math.min(1.4, Math.max(0, (-S.prevVy - 15) / 46))
        if (power > 0.05) {
          S.dipVel += 2.2 + power * 7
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

      const moving = grounded && speed > 0.6 && !engine.detached
      S.walk += ((moving ? 1 : 0) - S.walk) * (1 - Math.exp(-dt * 9))

      if (setup.action) {
        setup.action.setEffectiveWeight(S.walk)
        if (moving) {
          setup.action.paused = false
          setup.action.timeScale = Math.min(1.35, Math.max(0.55, speed / WALK_SPEED)) * 1.15
        } else if (S.walk < 0.02) {
          setup.action.paused = true
        }
      }
      setup.mixer.update(dt)
      if (moving && setup.action) bob = Math.abs(Math.sin(setup.action.time * 9)) * 0.07
    }

    const sq = Math.min(0.18, S.dip * 0.25)
    r.scale.set(1 + sq * 0.55, 1 - sq, 1 + sq * 0.55)
    if ((engine.sitting || engine.activeAnim) && !broken) {
      const pose = engine.sitting
        ? evaluateSitPose(engine.animTime)
        : evaluateAnimationPose(engine.activeAnim!, engine.animTime)
      r.position.y = pose.bob
      r.rotation.order = 'YXZ'
      r.rotation.set(pose.lean, pose.twist, pose.sway)
    } else {
      r.position.y = bob
      r.rotation.set(0, 0, 0)
    }
  })

  return (
    <group ref={root}>
      <group ref={rig}>
        <primitive object={setup.inner} />
        <ClassicEquippedOverlay equipped={equipped} />
      </group>
      <group ref={debris} visible={false} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Piezas desprendibles: ambos clasicos se rompen en sus partes reales */
/* ------------------------------------------------------------------ */

const GIRL_PARTS = ['head', 'torso', 'armL', 'armR', 'legL', 'legR'] as const

// La clasica ya trae mallas rigidas separadas (cabeza, torso, brazos y piernas): se clonan tal cual
function buildGirlBreak(root: THREE.Group, model: THREE.Object3D): BuiltBreak | null {
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const local = new THREE.Matrix4()
  const p = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const sc = new THREE.Vector3()
  const pieces: BreakPiece[] = []

  for (const name of GIRL_PARTS) {
    const node = model.getObjectByName(name) as THREE.Mesh | undefined
    if (!node || !node.isMesh || !node.geometry) continue
    const geo = node.geometry
    if (!geo.boundingBox) geo.computeBoundingBox()
    const box = geo.boundingBox
    if (!box) continue
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())

    local.multiplyMatrices(inv, node.matrixWorld)
    local.decompose(p, q, sc)
    const pos = center.clone().applyMatrix4(local)
    const quat = q.clone()
    const targetPos = pos.clone()
    const targetQuat = quat.clone()

    const debrisNode = new THREE.Group()
    const mesh = new THREE.Mesh(geo, node.material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.scale.copy(sc)
    mesh.position.copy(center).multiplyScalar(-1).multiply(sc)
    debrisNode.add(mesh)

    pieces.push({
      object: debrisNode,
      half: size.clone().multiply(sc).multiplyScalar(0.5),
      pos,
      quat,
      targetPos,
      targetQuat,
      syncTarget: () => {
        root.updateWorldMatrix(true, true)
        inv.copy(root.matrixWorld).invert()
        local.multiplyMatrices(inv, node.matrixWorld)
        local.decompose(p, q, sc)
        targetPos.copy(center).applyMatrix4(local)
        targetQuat.copy(q)
      },
    })
  }
  return pieces.length > 0 ? { pieces } : null
}

// El clasico es una malla con skin: se hornea cada parte (cabeza, pelo, torso, brazos, piernas)
// en la pose actual para soltarla como pieza rigida con la misma textura
function buildBoyBreak(root: THREE.Group, model: THREE.Object3D): BuiltBreak | null {
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const meshes: THREE.SkinnedMesh[] = []
  model.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh)
  })

  const pieces: BreakPiece[] = []
  const baked: THREE.BufferGeometry[] = []
  const v = new THREE.Vector3()

  for (const mesh of meshes) {
    const src = mesh.geometry
    const posAttr = src.getAttribute('position') as THREE.BufferAttribute | undefined
    if (!posAttr) continue
    const arr = new Float32Array(posAttr.count * 3)
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i)
      mesh.applyBoneTransform(i, v)
      v.applyMatrix4(mesh.matrixWorld).applyMatrix4(inv)
      arr[i * 3] = v.x
      arr[i * 3 + 1] = v.y
      arr[i * 3 + 2] = v.z
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    const uv = src.getAttribute('uv')
    if (uv) geo.setAttribute('uv', uv)
    if (src.index) geo.setIndex(src.index)
    geo.computeVertexNormals()
    geo.computeBoundingBox()
    baked.push(geo)

    const box = geo.boundingBox
    if (!box) continue
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())

    const debrisNode = new THREE.Group()
    const bakedMesh = new THREE.Mesh(geo, mesh.material)
    bakedMesh.position.copy(center).negate()
    bakedMesh.castShadow = true
    bakedMesh.receiveShadow = true
    bakedMesh.frustumCulled = false
    debrisNode.add(bakedMesh)

    pieces.push({
      object: debrisNode,
      half: size.clone().multiplyScalar(0.5),
      pos: center.clone(),
      quat: new THREE.Quaternion(),
      targetPos: center.clone(),
      targetQuat: new THREE.Quaternion(),
    })
  }

  if (pieces.length === 0) {
    for (const geo of baked) geo.dispose()
    return null
  }
  return {
    pieces,
    dispose: () => {
      for (const geo of baked) geo.dispose()
    },
  }
}
