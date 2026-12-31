'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// Timing real extraido de los 27 frames ANMF del archivo redhorn.webp original (total 1176 ms)
const ATLAS_URL = '/roblox/items/redhorn-v2-atlas.png'
const ATLAS_COLS = 6
const ATLAS_ROWS = 5
const FRAME_COUNT = 27
const FRAME_DURATIONS_MS = [
  42, 42, 42, 42, 42, 42, 42, 42, 42, 42, 42, 42, 42, 42, 42, 42, 42, 42, 42,
  84, 42, 42, 42, 42, 42, 42, 42,
]
const FRAME_CUMULATIVE_MS: number[] = []
let totalMs = 0
for (let i = 0; i < FRAME_COUNT; i++) {
  totalMs += FRAME_DURATIONS_MS[i]
  FRAME_CUMULATIVE_MS.push(totalMs)
}
const TOTAL_LOOP_SEC = totalMs / 1000

function frameIndexAtTime(tSec: number): number {
  const ms = ((tSec % TOTAL_LOOP_SEC) + TOTAL_LOOP_SEC) % TOTAL_LOOP_SEC * 1000
  for (let i = 0; i < FRAME_COUNT; i++) {
    if (ms < FRAME_CUMULATIVE_MS[i]) return i
  }
  return FRAME_COUNT - 1
}

// Textura nitida para el emblema principal "666" con borde carmesi-magenta de alto contraste
function create666V2Texture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.clearRect(0, 0, c.width, c.height)

  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '900 182px "Arial Black", Impact, system-ui, sans-serif'

  // Resplandor externo carmesi-rubi
  g.shadowColor = 'rgba(255, 18, 68, 0.98)'
  g.shadowBlur = 28
  g.fillStyle = '#8b0024'
  g.fillText('666', 256, 134)

  // Doble contorno plasma
  g.shadowBlur = 0
  g.lineJoin = 'round'
  g.lineWidth = 14
  g.strokeStyle = '#ff1744'
  g.strokeText('666', 256, 134)

  g.lineWidth = 5
  g.strokeStyle = '#ffd166'
  g.strokeText('666', 256, 134)

  // Relleno metalico-volcanico oscuro -> rojo vivo -> magenta electrico
  const grad = g.createLinearGradient(0, 48, 0, 218)
  grad.addColorStop(0, '#fff0b3')
  grad.addColorStop(0.22, '#ff3355')
  grad.addColorStop(0.55, '#d90429')
  grad.addColorStop(0.85, '#6a041f')
  grad.addColorStop(1, '#2b020c')
  g.fillStyle = grad
  g.fillText('666', 256, 134)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

// Textura para los tres digitos "6" que orbitan alrededor del halo demoniaco
function createSingleSixTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 160
  c.height = 160
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.clearRect(0, 0, c.width, c.height)

  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '900 122px "Arial Black", Impact, system-ui, sans-serif'

  g.shadowColor = 'rgba(255, 40, 80, 0.95)'
  g.shadowBlur = 18
  g.fillStyle = '#ff1f4b'
  g.fillText('6', 80, 84)

  g.shadowBlur = 0
  g.lineWidth = 6
  g.strokeStyle = '#ffe082'
  g.strokeText('6', 80, 84)

  const grad = g.createLinearGradient(0, 24, 0, 140)
  grad.addColorStop(0, '#fff5cc')
  grad.addColorStop(0.45, '#ff2e55')
  grad.addColorStop(1, '#8c0020')
  g.fillStyle = grad
  g.fillText('6', 80, 84)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

// Anillo runico horizontal carmesi que gira entre los cuernos y el 666
function createRuneRingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.clearRect(0, 0, 512, 512)
  g.translate(256, 256)

  // Halo doble externo/interno
  g.shadowColor = 'rgba(255, 25, 65, 0.9)'
  g.shadowBlur = 16
  g.strokeStyle = '#ff2a55'
  g.lineWidth = 7
  g.beginPath()
  g.arc(0, 0, 212, 0, Math.PI * 2)
  g.stroke()

  g.shadowBlur = 0
  g.strokeStyle = '#ffb703'
  g.lineWidth = 3
  g.beginPath()
  g.arc(0, 0, 184, 0, Math.PI * 2)
  g.stroke()

  // Segmentos de runas y marcas alrededor del halo
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    g.save()
    g.rotate(a)
    g.strokeStyle = i % 3 === 0 ? '#ffe599' : '#ff335c'
    g.lineWidth = i % 3 === 0 ? 5 : 3
    g.beginPath()
    g.moveTo(186, 0)
    g.lineTo(208, 0)
    g.stroke()

    if (i % 3 === 0) {
      g.fillStyle = '#ff4d6d'
      g.beginPath()
      g.moveTo(222, 0)
      g.lineTo(234, -6)
      g.lineTo(234, 6)
      g.closePath()
      g.fill()
    }
    g.restore()
  }

  // Tres pequenios glifos "6" espaciados en el aro
  g.font = '900 28px "Arial Black", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#ffd166'
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    g.save()
    g.rotate(a)
    g.translate(160, 0)
    g.rotate(Math.PI / 2)
    g.fillText('6', 0, 0)
    g.restore()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

const COMMON_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// Reproduce el sprite sheet de los 27 frames reales de redhorn.webp con proteccion anti-bleeding
const ATLAS_HORN_FRAG = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uFrame;
  uniform float uCols;
  uniform float uRows;
  uniform float uTint;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    float col = mod(uFrame, uCols);
    float rowFromTop = floor(uFrame / uCols);
    float rowFromBottom = (uRows - 1.0) - rowFromTop;

    vec2 localUv = clamp(vUv, vec2(0.004, 0.008), vec2(0.996, 0.992));
    vec2 uv = vec2(
      (col + localUv.x) / uCols,
      (rowFromBottom + localUv.y) / uRows
    );

    vec4 tex = texture2D(uAtlas, uv);
    if (tex.a < 0.06) discard;

    // Resalte sutil carmesi-dorado en el pulso sin alterar la animacion original del webp
    float shimmer = 0.96 + 0.1 * sin(uTime * 4.5 + vUv.y * 5.0);
    vec3 colOut = tex.rgb * uTint * shimmer;
    // Potenciar ligeramente las zonas doradas incandescentes del webp original
    float heat = smoothstep(0.55, 0.95, tex.g);
    colOut += vec3(0.45, 0.22, 0.02) * heat * uTint;

    gl_FragColor = vec4(colOut, tex.a);
  }
`

// Shader V2 para el "666": onda de plasma RADIAL desde el centro hacia afuera + glitch cromatico electrico
// (completamente distinto a la desintegracion vertical de fuego del V1)
const PLASMA_666_V2_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uWave;
  uniform float uGlitch;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 uv = vUv;

    // Desplazamiento horizontal electrico por bandas cuando uGlitch se activa
    float rowBand = floor(uv.y * 16.0);
    float bandRand = hash(vec2(rowBand, floor(uTime * 18.0)));
    float shift = (bandRand - 0.5) * 0.075 * uGlitch * step(0.58, bandRand);
    uv.x += shift;

    // Separacion cromatica sutil en los picos de energia
    float ca = 0.008 + 0.018 * uGlitch;
    vec4 base = texture2D(uMap, uv);
    float rCh = texture2D(uMap, uv + vec2(ca, 0.0)).r;
    float bCh = texture2D(uMap, uv - vec2(ca, 0.0)).b;
    if (base.a < 0.04) discard;

    // Distancia radial desde el centro (0..~0.75) con ruido electrico
    vec2 centered = (vUv - vec2(0.5, 0.5)) * vec2(1.0, 1.65);
    float dist = length(centered);
    float n = noise(vUv * 12.0 + vec2(uTime * 3.0, -uTime * 2.2));
    float ringField = dist + (n - 0.5) * 0.16;

    // Onda expansiva de desintegracion de plasma (desaparece en el centro y se propaga hacia los lados)
    float edge = 0.13;
    float alphaKeep = smoothstep(uWave - edge * 0.35, uWave + edge, ringField);
    if (alphaKeep <= 0.01) discard;

    // Borde plasma magenta -> rojo laser -> blanco-dorado incandescente
    float plasmaEdge = 1.0 - smoothstep(uWave, uWave + edge * 1.4, ringField);
    vec3 plasmaCol = mix(vec3(1.0, 0.08, 0.42), vec3(1.0, 0.94, 0.55), smoothstep(0.28, 0.92, plasmaEdge));

    vec3 rgb = vec3(rCh, base.g, bCh);
    float pulse = 1.05 + 0.22 * sin(uTime * 7.5);
    vec3 finalCol = mix(rgb * pulse, plasmaCol * 1.65, plasmaEdge * 0.95);

    // Anillo sutil brillante de escaneo cuando el numero esta integro
    float scan = smoothstep(0.85, 1.0, sin(uv.x * 16.0 - uTime * 6.0));
    finalCol += vec3(0.55, 0.08, 0.2) * scan * 0.28;

    gl_FragColor = vec4(finalCol, base.a * alphaKeep);
  }
`

const HELIX_COUNT = 22

// 5 capas Z para un autentico look "2D tridimensional" identico de frente y de atras
const LAYERS = [
  { z: -0.062, tint: 1.0 },
  { z: -0.031, tint: 0.72 },
  { z: 0, tint: 0.58 },
  { z: 0.031, tint: 0.72 },
  { z: 0.062, tint: 1.0 },
]

const PLANE_HORNS_V2 = new THREE.PlaneGeometry(2.68, 1.51)
const PLANE_666_V2 = new THREE.PlaneGeometry(1.62, 0.81)
const PLANE_SINGLE_SIX = new THREE.PlaneGeometry(0.42, 0.42)
const PLANE_RUNE_RING = new THREE.PlaneGeometry(2.1, 2.1)
const SPARK_GEO = new THREE.OctahedronGeometry(0.052, 0)

export function RedHorns666V2Gear() {
  const groupRef = useRef<THREE.Group>(null)
  const sixRef = useRef<THREE.Group>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const orbitRef = useRef<THREE.Group>(null)
  const sparksRef = useRef<(THREE.Mesh | null)[]>([])
  const phaseOffset = useMemo(() => Math.random() * Math.PI * 2, [])

  const assets = useMemo(() => {
    const loader = new THREE.TextureLoader()
    const atlasTex = loader.load(ATLAS_URL)
    atlasTex.colorSpace = THREE.SRGBColorSpace
    atlasTex.generateMipmaps = false
    atlasTex.minFilter = THREE.LinearFilter
    atlasTex.magFilter = THREE.LinearFilter
    atlasTex.wrapS = THREE.ClampToEdgeWrapping
    atlasTex.wrapT = THREE.ClampToEdgeWrapping

    const sixTex = create666V2Texture()
    const singleSixTex = createSingleSixTexture()
    const ringTex = createRuneRingTexture()

    const hornMats = LAYERS.map(
      (layer) =>
        new THREE.ShaderMaterial({
          uniforms: {
            uAtlas: { value: atlasTex },
            uFrame: { value: 0 },
            uCols: { value: ATLAS_COLS },
            uRows: { value: ATLAS_ROWS },
            uTint: { value: layer.tint },
            uTime: { value: 0 },
          },
          vertexShader: COMMON_VERT,
          fragmentShader: ATLAS_HORN_FRAG,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
    )

    const sixMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: sixTex },
        uTime: { value: 0 },
        uWave: { value: -0.3 },
        uGlitch: { value: 0 },
      },
      vertexShader: COMMON_VERT,
      fragmentShader: PLASMA_666_V2_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    })

    const singleSixMat = new THREE.MeshBasicMaterial({
      map: singleSixTex,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    })

    const ringMat = new THREE.MeshBasicMaterial({
      map: ringTex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })

    const sparkCrimson = new THREE.MeshBasicMaterial({
      color: '#ff1f5a',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })

    const sparkGold = new THREE.MeshBasicMaterial({
      color: '#ffd166',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })

    return {
      atlasTex,
      sixTex,
      singleSixTex,
      ringTex,
      hornMats,
      sixMat,
      singleSixMat,
      ringMat,
      sparkCrimson,
      sparkGold,
    }
  }, [])

  useEffect(() => {
    return () => {
      assets.atlasTex.dispose()
      assets.sixTex.dispose()
      assets.singleSixTex.dispose()
      assets.ringTex.dispose()
      for (const m of assets.hornMats) m.dispose()
      assets.sixMat.dispose()
      assets.singleSixMat.dispose()
      assets.ringMat.dispose()
      assets.sparkCrimson.dispose()
      assets.sparkGold.dispose()
    }
  }, [assets])

  useFrame((state) => {
    const t = state.clock.elapsedTime + phaseOffset

    // Frame exacto del webp original de cuernos animados (27 frames, loop 1176 ms)
    const frameIdx = frameIndexAtTime(t)
    for (const m of assets.hornMats) {
      m.uniforms.uFrame.value = frameIdx
      m.uniforms.uTime.value = t
    }

    // Ciclo V2 (4.2s): 666 nitido -> glitch electrico -> onda radial de plasma desde el centro -> re-encendido
    const cy = t % 4.2
    let wave = -0.3
    let glitch = 0
    let scalePunch = 1
    if (cy < 1.35) {
      wave = -0.3
      glitch = cy > 1.0 ? (cy - 1.0) / 0.35 : 0.08 * Math.sin(t * 2.0) ** 8
      scalePunch = 1 + glitch * 0.06
    } else if (cy < 3.05) {
      const k = (cy - 1.35) / 1.7
      wave = -0.1 + k * 1.15
      glitch = (1 - k) * 0.95 + 0.2 * Math.abs(Math.sin(t * 22.0))
      scalePunch = 1 + Math.sin(k * Math.PI) * 0.14
    } else if (cy < 3.45) {
      wave = 1.2
      glitch = 0.25
      scalePunch = 0.92
    } else {
      const k = (cy - 3.45) / 0.75
      wave = 1.15 - k * 1.45
      glitch = (1 - k) * 0.7
      scalePunch = 0.92 + k * 0.08 + Math.sin(k * Math.PI) * 0.12
    }

    assets.sixMat.uniforms.uTime.value = t
    assets.sixMat.uniforms.uWave.value = wave
    assets.sixMat.uniforms.uGlitch.value = Math.max(0, glitch)

    if (groupRef.current) {
      groupRef.current.position.y = 0.66 + Math.sin(t * 2.3) * 0.03
    }

    if (sixRef.current) {
      sixRef.current.position.y = 0.96 + Math.sin(t * 3.2) * 0.045
      sixRef.current.scale.setScalar(scalePunch)
    }

    if (ringRef.current) {
      ringRef.current.rotation.z = t * 1.45
      const ringPulse = 0.92 + 0.12 * Math.sin(t * 4.2)
      ringRef.current.scale.setScalar(ringPulse)
    }

    if (orbitRef.current) {
      orbitRef.current.rotation.y = -t * 1.35
      orbitRef.current.rotation.z = Math.sin(t * 1.8) * 0.1
    }

    // Doble helice ascendente de chispas carmesi y oro
    for (let i = 0; i < HELIX_COUNT; i++) {
      const mesh = sparksRef.current[i]
      if (!mesh) continue
      const strand = i % 2
      const idx = Math.floor(i / 2) / (HELIX_COUNT / 2)
      const life = (t * 0.55 + idx) % 1.0
      const angle = life * Math.PI * 3.2 + strand * Math.PI + t * 1.6
      const radius = 0.78 + Math.sin(life * Math.PI) * 0.28
      mesh.position.set(
        Math.cos(angle) * radius,
        0.18 + life * 1.45,
        Math.sin(angle) * radius * 0.55,
      )
      mesh.rotation.set(t * 3 + i, t * 2.4, 0)
      const s = 0.45 + Math.sin(life * Math.PI) * 0.85
      mesh.scale.setScalar(Math.max(0.001, s))
    }
  })

  return (
    <group ref={groupRef} position={[0, 0.66, 0]}>
      {/* Cuernos animados reales (redhorn.webp) en 2D tridimensional identicos de frente y atras */}
      {LAYERS.map((layer, idx) => (
        <mesh
          key={idx}
          geometry={PLANE_HORNS_V2}
          material={assets.hornMats[idx]}
          position={[0, 0.06, layer.z]}
        />
      ))}

      {/* Halo runico horizontal giratorio */}
      <mesh
        ref={ringRef}
        geometry={PLANE_RUNE_RING}
        material={assets.ringMat}
        position={[0, 0.68, 0]}
        rotation={[-Math.PI / 2 + 0.12, 0, 0]}
      />

      {/* Emblema central "666" con onda de plasma radial + glitch cromatico (legible adelante y atras) */}
      <group ref={sixRef} position={[0, 0.96, 0]}>
        <mesh geometry={PLANE_666_V2} material={assets.sixMat} position={[0, 0, 0.03]} />
        <mesh
          geometry={PLANE_666_V2}
          material={assets.sixMat}
          position={[0, 0, -0.03]}
          rotation={[0, Math.PI, 0]}
        />
      </group>

      {/* Tres digitos "6" orbitando alrededor de la corona */}
      <group ref={orbitRef} position={[0, 0.88, 0]}>
        {[0, 1, 2].map((i) => {
          const ang = (i / 3) * Math.PI * 2
          const r = 1.18
          return (
            <group
              key={i}
              position={[Math.cos(ang) * r, Math.sin(ang * 2) * 0.08, Math.sin(ang) * r * 0.72]}
              rotation={[0, -ang + Math.PI / 2, 0]}
            >
              <mesh geometry={PLANE_SINGLE_SIX} material={assets.singleSixMat} position={[0, 0, 0.015]} />
              <mesh
                geometry={PLANE_SINGLE_SIX}
                material={assets.singleSixMat}
                position={[0, 0, -0.015]}
                rotation={[0, Math.PI, 0]}
              />
            </group>
          )
        })}
      </group>

      {/* Doble helice ascendente de chispas carmesi y doradas */}
      {Array.from({ length: HELIX_COUNT }).map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            sparksRef.current[i] = el
          }}
          geometry={SPARK_GEO}
          material={i % 2 === 0 ? assets.sparkCrimson : assets.sparkGold}
        />
      ))}
    </group>
  )
}
