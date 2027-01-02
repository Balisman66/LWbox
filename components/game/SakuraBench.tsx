'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { PLAYER_HALF, type GameEngine } from '@/lib/game/engine'
import { runWhenIdle } from '@/lib/game/cacheCleanup'
import { warmGroupProgressive } from '@/lib/game/gpuWarm'

// Banco estilo Tokyo en madera blanca amarillenta envejecida (hinoki / pino claro),
// ubicado en el claro bajo la sombra del Sakura original sin bloquear el tronco ni el farol.
export const SAKURA_BENCH_POS: [number, number, number] = [21.6, 0.01, 13.8]
export const SAKURA_BENCH_ROT_Y = -0.68
export const SAKURA_BENCH_SEAT_Y = 1.52
export const SAKURA_BENCH_CLEAR_R = 4.2

function seededRng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function createTokyoWoodTextures(): {
  map: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
} {
  const W = 512
  const H = 512
  const r = seededRng(88421)

  const colCanvas = document.createElement('canvas')
  colCanvas.width = W
  colCanvas.height = H
  const cctx = colCanvas.getContext('2d') as CanvasRenderingContext2D

  const bmpCanvas = document.createElement('canvas')
  bmpCanvas.width = W
  bmpCanvas.height = H
  const bctx = bmpCanvas.getContext('2d') as CanvasRenderingContext2D

  const rghCanvas = document.createElement('canvas')
  rghCanvas.width = W
  rghCanvas.height = H
  const rctx = rghCanvas.getContext('2d') as CanvasRenderingContext2D

  // Base de madera blanca estilo Tokyo con patina calida amarillenta
  const baseGrad = cctx.createLinearGradient(0, 0, 0, H)
  baseGrad.addColorStop(0, '#eee5c8')
  baseGrad.addColorStop(0.28, '#e6d8b3')
  baseGrad.addColorStop(0.55, '#ece0bf')
  baseGrad.addColorStop(0.82, '#e1d1a8')
  baseGrad.addColorStop(1, '#e8dbb9')
  cctx.fillStyle = baseGrad
  cctx.fillRect(0, 0, W, H)

  bctx.fillStyle = '#808080'
  bctx.fillRect(0, 0, W, H)

  rctx.fillStyle = '#c2c2c2' // ~0.76 roughness base
  rctx.fillRect(0, 0, W, H)

  // Vetas longitudinales finas con ligeras ondas organicas
  for (let i = 0; i < 420; i++) {
    const y0 = r() * H
    const amp = 1.2 + r() * 4.8
    const freq = 0.006 + r() * 0.012
    const phase = r() * Math.PI * 2
    const dark = r() < 0.62
    const alpha = dark ? 0.06 + r() * 0.14 : 0.05 + r() * 0.10
    const lw = 0.7 + r() * 2.2

    cctx.strokeStyle = dark
      ? `rgba(148, 121, 74, ${alpha.toFixed(3)})`
      : `rgba(255, 250, 232, ${alpha.toFixed(3)})`
    cctx.lineWidth = lw
    cctx.beginPath()

    bctx.strokeStyle = dark
      ? `rgba(72, 72, 72, ${(alpha * 1.6).toFixed(3)})`
      : `rgba(190, 190, 190, ${(alpha * 1.2).toFixed(3)})`
    bctx.lineWidth = lw
    bctx.beginPath()

    rctx.strokeStyle = dark
      ? `rgba(225, 225, 225, ${(alpha * 1.4).toFixed(3)})`
      : `rgba(170, 170, 170, ${(alpha * 1.2).toFixed(3)})`
    rctx.lineWidth = lw
    rctx.beginPath()

    for (let x = 0; x <= W; x += 16) {
      const y = y0 + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.3 + phase * 1.7) * (amp * 0.25)
      if (x === 0) {
        cctx.moveTo(x, y)
        bctx.moveTo(x, y)
        rctx.moveTo(x, y)
      } else {
        cctx.lineTo(x, y)
        bctx.lineTo(x, y)
        rctx.lineTo(x, y)
      }
    }
    cctx.stroke()
    bctx.stroke()
    rctx.stroke()
  }

  // Nudos naturales sutiles del pino/hinoki
  for (let k = 0; k < 5; k++) {
    const kx = 50 + r() * (W - 100)
    const ky = 40 + r() * (H - 80)
    const rx = 14 + r() * 18
    const ry = 5 + r() * 7
    const knotGrad = cctx.createRadialGradient(kx, ky, 1, kx, ky, rx)
    knotGrad.addColorStop(0, 'rgba(130, 102, 60, 0.42)')
    knotGrad.addColorStop(0.5, 'rgba(164, 136, 86, 0.22)')
    knotGrad.addColorStop(1, 'rgba(164, 136, 86, 0)')
    cctx.save()
    cctx.translate(kx, ky)
    cctx.scale(1, ry / rx)
    cctx.fillStyle = knotGrad
    cctx.beginPath()
    cctx.arc(0, 0, rx, 0, Math.PI * 2)
    cctx.fill()
    cctx.restore()

    bctx.save()
    bctx.translate(kx, ky)
    bctx.scale(1, ry / rx)
    bctx.strokeStyle = 'rgba(55, 55, 55, 0.35)'
    bctx.lineWidth = 1.6
    bctx.beginPath()
    bctx.arc(0, 0, rx * 0.65, 0, Math.PI * 2)
    bctx.stroke()
    bctx.restore()
  }

  // Poro fino y micro-fisuras de intemperie
  for (let s = 0; s < 160; s++) {
    const x = r() * W
    const y = r() * H
    const len = 10 + r() * 34
    cctx.fillStyle = `rgba(116, 94, 58, ${(0.05 + r() * 0.08).toFixed(3)})`
    cctx.fillRect(x, y, len, 1)
    bctx.fillStyle = 'rgba(42, 42, 42, 0.28)'
    bctx.fillRect(x, y, len, 1)
  }

  // Oscurecimiento tenue en bordes superior/inferior (aspecto envejecido Tokyo)
  const edgeTop = cctx.createLinearGradient(0, 0, 0, 28)
  edgeTop.addColorStop(0, 'rgba(128, 108, 72, 0.26)')
  edgeTop.addColorStop(1, 'rgba(128, 108, 72, 0)')
  cctx.fillStyle = edgeTop
  cctx.fillRect(0, 0, W, 28)

  const edgeBot = cctx.createLinearGradient(0, H - 28, 0, H)
  edgeBot.addColorStop(0, 'rgba(128, 108, 72, 0)')
  edgeBot.addColorStop(1, 'rgba(128, 108, 72, 0.24)')
  cctx.fillStyle = edgeBot
  cctx.fillRect(0, H - 28, W, 28)

  const makeTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.anisotropy = 4
    tex.needsUpdate = true
    return tex
  }

  return {
    map: makeTex(colCanvas, true),
    bumpMap: makeTex(bmpCanvas, false),
    roughnessMap: makeTex(rghCanvas, false),
  }
}

export function SakuraBench({ active, engine }: { active: boolean; engine?: GameEngine }) {
  const { gl, scene, camera } = useThree()
  const [hovered, setHovered] = useState(false)
  const groupRef = useRef<THREE.Group>(null)
  const warmedRef = useRef(false)

  const assets = useMemo(() => {
    const wood = createTokyoWoodTextures()
    const woodMat = new THREE.MeshStandardMaterial({
      map: wood.map,
      bumpMap: wood.bumpMap,
      bumpScale: 0.032,
      roughnessMap: wood.roughnessMap,
      roughness: 0.88,
      metalness: 0.02,
      color: '#fbf6e6',
      envMapIntensity: 0.42,
    })

    // Variante ligeramente mas amarillenta para las patas y travesanos inferiores
    const frameMat = new THREE.MeshStandardMaterial({
      map: wood.map,
      bumpMap: wood.bumpMap,
      bumpScale: 0.036,
      roughnessMap: wood.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
      color: '#e8dcc0',
      envMapIntensity: 0.36,
    })

    // Herrajes discretos de bronce envejecido estilo parque de Tokio
    const boltMat = new THREE.MeshStandardMaterial({
      color: '#463f36',
      roughness: 0.46,
      metalness: 0.68,
    })

    // Sombra de contacto suave bajo el banco
    const aoCanvas = document.createElement('canvas')
    aoCanvas.width = 128
    aoCanvas.height = 64
    const ctx = aoCanvas.getContext('2d') as CanvasRenderingContext2D
    const g = ctx.createRadialGradient(64, 32, 6, 64, 32, 58)
    g.addColorStop(0, 'rgba(20, 26, 16, 0.38)')
    g.addColorStop(0.65, 'rgba(20, 26, 16, 0.16)')
    g.addColorStop(1, 'rgba(20, 26, 16, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 64)
    const aoTex = new THREE.CanvasTexture(aoCanvas)
    aoTex.colorSpace = THREE.SRGBColorSpace
    const aoMat = new THREE.MeshBasicMaterial({
      map: aoTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })

    const geometries = {
      seatPlank: new THREE.BoxGeometry(5.36, 0.14, 0.33),
      frontLip: new THREE.CylinderGeometry(0.07, 0.07, 5.36, 10),
      backPlank: new THREE.BoxGeometry(5.36, 0.32, 0.13),
      backTopRail: new THREE.BoxGeometry(5.42, 0.16, 0.17),
      legPost: new THREE.BoxGeometry(0.22, 1.48, 0.24),
      backPost: new THREE.BoxGeometry(0.22, 2.02, 0.22),
      seatRail: new THREE.BoxGeometry(0.22, 0.20, 1.98),
      armRest: new THREE.BoxGeometry(0.28, 0.12, 1.88),
      armPost: new THREE.BoxGeometry(0.18, 0.72, 0.18),
      stretcher: new THREE.BoxGeometry(4.78, 0.16, 0.16),
      centerRib: new THREE.BoxGeometry(0.20, 0.18, 1.86),
      footPad: new THREE.BoxGeometry(0.28, 0.09, 0.32),
      bolt: new THREE.CylinderGeometry(0.036, 0.036, 0.05, 8),
      aoPlane: new THREE.PlaneGeometry(6.4, 3.0),
      hitBox: new THREE.BoxGeometry(5.8, 3.6, 2.7),
    }

    return { wood, woodMat, frameMat, boltMat, aoTex, aoMat, geometries }
  }, [])

  useEffect(() => {
    return () => {
      assets.wood.map.dispose()
      assets.wood.bumpMap.dispose()
      assets.wood.roughnessMap.dispose()
      assets.woodMat.dispose()
      assets.frameMat.dispose()
      assets.boltMat.dispose()
      assets.aoTex.dispose()
      assets.aoMat.dispose()
      Object.values(assets.geometries).forEach((g) => g.dispose())
    }
  }, [assets])

  useEffect(() => {
    if (!groupRef.current || warmedRef.current) return
    warmedRef.current = true
    let cancelled = false
    const root = groupRef.current
    const cancelWarm = runWhenIdle(() => {
      if (cancelled) return
      void warmGroupProgressive(gl, scene, camera, root, {
        isCancelled: () => cancelled,
      })
    }, 90)
    return () => {
      cancelled = true
      cancelWarm()
    }
  }, [assets, gl, scene, camera])

  useEffect(() => {
    if (!hovered) return
    const prev = document.body.style.cursor
    document.body.style.cursor = 'pointer'
    return () => {
      document.body.style.cursor = prev
    }
  }, [hovered])

  useEffect(() => {
    if (!active && hovered) setHovered(false)
  }, [active, hovered])

  // Realce calido sutil al pasar el cursor (cero UI molesta)
  useEffect(() => {
    assets.woodMat.emissive.set(hovered ? '#473612' : '#000000')
    assets.woodMat.emissiveIntensity = hovered ? 0.35 : 0
  }, [hovered, assets])

  const handleTap = (e: ThreeEvent<MouseEvent>) => {
    if (!active || !engine || e.delta > 10) return
    e.stopPropagation()
    if (engine.sitting) {
      engine.standUp()
      return
    }
    // Elegir el lado izquierdo o derecho del banco segun donde toco el jugador
    const g = groupRef.current
    let localX = 0
    if (g) {
      const localPt = g.worldToLocal(e.point.clone())
      localX = localPt.x < -0.15 ? -1.15 : localPt.x > 0.15 ? 1.15 : 0
    }
    const sin = Math.sin(SAKURA_BENCH_ROT_Y)
    const cos = Math.cos(SAKURA_BENCH_ROT_Y)
    const localZ = 0.22
    const wx = SAKURA_BENCH_POS[0] + localX * cos + localZ * sin
    const wz = SAKURA_BENCH_POS[2] + -localX * sin + localZ * cos
    const wy = SAKURA_BENCH_POS[1] + PLAYER_HALF.y + 0.03
    engine.sitOn(wx, wy, wz, SAKURA_BENCH_ROT_Y)
  }

  const legXs = [-2.22, 2.22]
  const seatZs = [-0.72, -0.35, 0.02, 0.39, 0.76]

  return (
    <group
      ref={groupRef}
      position={SAKURA_BENCH_POS}
      rotation={[0, SAKURA_BENCH_ROT_Y, 0]}
      visible={active}
    >
      {/* Sombra de contacto natural en la base */}
      <mesh
        geometry={assets.geometries.aoPlane}
        material={assets.aoMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.022, -0.05]}
      />

      {/* 5 tablones del asiento con ligero frente redondeado */}
      {seatZs.map((z, i) => (
        <mesh
          key={`seat-${i}`}
          geometry={assets.geometries.seatPlank}
          material={assets.woodMat}
          position={[0, SAKURA_BENCH_SEAT_Y - 0.07, z]}
          castShadow
          receiveShadow
        />
      ))}
      <mesh
        geometry={assets.geometries.frontLip}
        material={assets.woodMat}
        rotation={[0, 0, Math.PI / 2]}
        position={[0, SAKURA_BENCH_SEAT_Y - 0.07, 0.92]}
        castShadow
        receiveShadow
      />

      {/* Respaldo ligeramente reclinado (3 tablones + remate superior estilo Tokyo) */}
      <group position={[0, SAKURA_BENCH_SEAT_Y - 0.02, -0.86]} rotation={[-0.22, 0, 0]}>
        {[0.46, 0.86, 1.26].map((by, i) => (
          <mesh
            key={`back-${i}`}
            geometry={assets.geometries.backPlank}
            material={assets.woodMat}
            position={[0, by, 0]}
            castShadow
            receiveShadow
          />
        ))}
        <mesh
          geometry={assets.geometries.backTopRail}
          material={assets.woodMat}
          position={[0, 1.50, 0.01]}
          castShadow
          receiveShadow
        />
        {/* Pernos de bronce discretos */}
        {legXs.map((lx) =>
          [0.46, 0.86, 1.26].map((by) => (
            <mesh
              key={`bb-${lx}-${by}`}
              geometry={assets.geometries.bolt}
              material={assets.boltMat}
              rotation={[Math.PI / 2, 0, 0]}
              position={[lx, by, 0.072]}
            />
          )),
        )}
      </group>

      {/* Estructura lateral izquierda/derecha con reposabrazos clasicos */}
      {legXs.map((lx) => (
        <group key={`leg-${lx}`} position={[lx, 0, 0]}>
          {/* Pata delantera */}
          <mesh
            geometry={assets.geometries.legPost}
            material={assets.frameMat}
            position={[0, 0.74, 0.70]}
            castShadow
            receiveShadow
          />
          {/* Pata trasera */}
          <mesh
            geometry={assets.geometries.legPost}
            material={assets.frameMat}
            position={[0, 0.74, -0.78]}
            castShadow
            receiveShadow
          />
          {/* Montante trasero inclinado para el respaldo */}
          <mesh
            geometry={assets.geometries.backPost}
            material={assets.frameMat}
            position={[0, 2.18, -1.04]}
            rotation={[-0.22, 0, 0]}
            castShadow
            receiveShadow
          />
          {/* Larguero lateral bajo los tablones */}
          <mesh
            geometry={assets.geometries.seatRail}
            material={assets.frameMat}
            position={[0, SAKURA_BENCH_SEAT_Y - 0.22, -0.04]}
            castShadow
            receiveShadow
          />
          {/* Reposabrazos */}
          <mesh
            geometry={assets.geometries.armPost}
            material={assets.frameMat}
            position={[0, SAKURA_BENCH_SEAT_Y + 0.34, 0.70]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={assets.geometries.armRest}
            material={assets.woodMat}
            position={[0, SAKURA_BENCH_SEAT_Y + 0.70, -0.06]}
            castShadow
            receiveShadow
          />
          {/* Tacos de apoyo planos */}
          <mesh
            geometry={assets.geometries.footPad}
            material={assets.frameMat}
            position={[0, 0.045, 0.70]}
            receiveShadow
          />
          <mesh
            geometry={assets.geometries.footPad}
            material={assets.frameMat}
            position={[0, 0.045, -0.78]}
            receiveShadow
          />
        </group>
      ))}

      {/* Costilla central de refuerzo y travesanos */}
      <mesh
        geometry={assets.geometries.centerRib}
        material={assets.frameMat}
        position={[0, SAKURA_BENCH_SEAT_Y - 0.22, -0.04]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={assets.geometries.stretcher}
        material={assets.frameMat}
        position={[0, 0.56, -0.78]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={assets.geometries.stretcher}
        material={assets.frameMat}
        position={[0, 0.56, 0.52]}
        castShadow
        receiveShadow
      />

      {/* Pernos en los tablones del asiento */}
      {legXs.map((lx) =>
        [-0.72, 0.02, 0.76].map((sz) => (
          <mesh
            key={`sb-${lx}-${sz}`}
            geometry={assets.geometries.bolt}
            material={assets.boltMat}
            position={[lx, SAKURA_BENCH_SEAT_Y + 0.005, sz]}
          />
        )),
      )}

      {/* Hitbox invisible ligeramente mas amplio para tocar comodamente en movil y escritorio */}
      <mesh
        geometry={assets.geometries.hitBox}
        position={[0, 1.55, -0.05]}
        onClick={handleTap}
        onPointerOver={(e) => {
          if (!active) return
          e.stopPropagation()
          setHovered(true)
        }}
        onPointerOut={() => setHovered(false)}
      >
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  )
}
