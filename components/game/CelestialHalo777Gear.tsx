'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// Timing real extraido de los 151 frames ANMF del archivo halo_b5ae41ec.webp (total 6342 ms),
// muestreado uniformemente en 36 frames (6x6) dentro de public/roblox/items/halo-777-atlas.png
const ATLAS_URL = '/roblox/items/halo-777-atlas.png'
const ATLAS_COLS = 6
const ATLAS_ROWS = 6
const FRAME_COUNT = 36
const TOTAL_LOOP_SEC = 6.342

function frameIndexAtTime(tSec: number): number {
  const norm = (((tSec % TOTAL_LOOP_SEC) + TOTAL_LOOP_SEC) % TOTAL_LOOP_SEC) / TOTAL_LOOP_SEC
  return Math.min(FRAME_COUNT - 1, Math.floor(norm * FRAME_COUNT))
}

// Textura nitida para el emblema principal "777" celestial en amarillo dorado brillante
function create777Texture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.clearRect(0, 0, c.width, c.height)

  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '900 182px "Arial Black", Impact, system-ui, sans-serif'

  // Resplandor celestial amarillo-oro
  g.shadowColor = 'rgba(255, 224, 51, 0.98)'
  g.shadowBlur = 28
  g.fillStyle = '#ca8a04'
  g.fillText('777', 256, 134)

  // Doble contorno luminoso ambar -> blanco celestial
  g.shadowBlur = 0
  g.lineJoin = 'round'
  g.lineWidth = 14
  g.strokeStyle = '#f59e0b'
  g.strokeText('777', 256, 134)

  g.lineWidth = 5
  g.strokeStyle = '#fefce8'
  g.strokeText('777', 256, 134)

  // Relleno degradado celestial blanco-sol -> amarillo vivo -> oro divino
  const grad = g.createLinearGradient(0, 48, 0, 218)
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(0.24, '#fef08a')
  grad.addColorStop(0.58, '#facc15')
  grad.addColorStop(0.88, '#eab308')
  grad.addColorStop(1, '#a16207')
  g.fillStyle = grad
  g.fillText('777', 256, 134)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

// Textura para los tres digitos "7" que orbitan alrededor del halo celestial
function createSingleSevenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 160
  c.height = 160
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.clearRect(0, 0, c.width, c.height)

  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '900 122px "Arial Black", Impact, system-ui, sans-serif'

  g.shadowColor = 'rgba(255, 224, 60, 0.96)'
  g.shadowBlur = 18
  g.fillStyle = '#facc15'
  g.fillText('7', 80, 84)

  g.shadowBlur = 0
  g.lineWidth = 6
  g.strokeStyle = '#fefce8'
  g.strokeText('7', 80, 84)

  const grad = g.createLinearGradient(0, 24, 0, 140)
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(0.45, '#fde047')
  grad.addColorStop(1, '#ca8a04')
  g.fillStyle = grad
  g.fillText('7', 80, 84)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

// Anillo runico celestial horizontal dorado-blanco que gira junto al halo
function createCelestialRingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.clearRect(0, 0, 512, 512)
  g.translate(256, 256)

  g.shadowColor = 'rgba(255, 232, 92, 0.92)'
  g.shadowBlur = 18
  g.strokeStyle = '#fde047'
  g.lineWidth = 7
  g.beginPath()
  g.arc(0, 0, 212, 0, Math.PI * 2)
  g.stroke()

  g.shadowBlur = 0
  g.strokeStyle = '#fefce8'
  g.lineWidth = 3
  g.beginPath()
  g.arc(0, 0, 184, 0, Math.PI * 2)
  g.stroke()

  // Rayos y marcas celestiales alrededor del halo
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    g.save()
    g.rotate(a)
    g.strokeStyle = i % 3 === 0 ? '#ffffff' : '#facc15'
    g.lineWidth = i % 3 === 0 ? 5 : 3
    g.beginPath()
    g.moveTo(186, 0)
    g.lineTo(208, 0)
    g.stroke()

    if (i % 3 === 0) {
      g.fillStyle = '#fef08a'
      g.beginPath()
      g.moveTo(220, 0)
      g.lineTo(238, -6)
      g.lineTo(238, 6)
      g.closePath()
      g.fill()
    }
    g.restore()
  }

  // Tres pequenios glifos "7" espaciados en el aro celestial
  g.font = '900 28px "Arial Black", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#fef9c3'
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    g.save()
    g.rotate(a)
    g.translate(160, 0)
    g.rotate(Math.PI / 2)
    g.fillText('7', 0, 0)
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

// Reproduce el sprite sheet de los 36 frames reales de halo_b5ae41ec.webp con proteccion anti-bleeding
const ATLAS_HALO_FRAG = /* glsl */ `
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

    vec2 localUv = clamp(vUv, vec2(0.004, 0.01), vec2(0.996, 0.99));
    vec2 uv = vec2(
      (col + localUv.x) / uCols,
      (rowFromBottom + localUv.y) / uRows
    );

    vec4 tex = texture2D(uAtlas, uv);
    if (tex.a < 0.06) discard;

    // Resplandor celestial suave preservando los destellos blancos animados originales
    float shimmer = 0.98 + 0.1 * sin(uTime * 4.2 + vUv.x * 6.0);
    vec3 colOut = tex.rgb * uTint * shimmer;
    float sparkle = smoothstep(0.82, 0.99, tex.b);
    colOut += vec3(0.32, 0.28, 0.12) * sparkle * uTint;

    gl_FragColor = vec4(colOut, tex.a);
  }
`

// Shader celestial para el "777": onda radial de luz dorada-blanca desde el centro + destello prismatico
const CELESTIAL_777_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uWave;
  uniform float uShine;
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

    // Leve refraccion angelical durante los picos de energia
    float ca = 0.005 + 0.012 * uShine;
    vec4 base = texture2D(uMap, uv);
    float rCh = texture2D(uMap, uv + vec2(ca, 0.0)).r;
    float bCh = texture2D(uMap, uv - vec2(ca, 0.0)).b;
    if (base.a < 0.04) discard;

    // Onda radial divina desde el centro hacia afuera
    vec2 centered = (vUv - vec2(0.5, 0.5)) * vec2(1.0, 1.65);
    float dist = length(centered);
    float n = noise(vUv * 10.0 + vec2(uTime * 2.4, -uTime * 1.8));
    float ringField = dist + (n - 0.5) * 0.14;

    float edge = 0.14;
    float alphaKeep = smoothstep(uWave - edge * 0.35, uWave + edge, ringField);
    if (alphaKeep <= 0.01) discard;

    // Borde dorado solar -> blanco celestial radiante
    float lightEdge = 1.0 - smoothstep(uWave, uWave + edge * 1.45, ringField);
    vec3 glowCol = mix(vec3(1.0, 0.84, 0.18), vec3(1.0, 1.0, 0.92), smoothstep(0.25, 0.92, lightEdge));

    vec3 rgb = vec3(rCh, base.g, bCh);
    float pulse = 1.06 + 0.2 * sin(uTime * 6.8);
    vec3 finalCol = mix(rgb * pulse, glowCol * 1.6, lightEdge * 0.92);

    // Barrido diagonal de brillo dorado cuando el 777 esta integro
    float sweep = smoothstep(0.84, 1.0, sin((uv.x + uv.y * 0.35) * 14.0 - uTime * 5.2));
    finalCol += vec3(0.42, 0.36, 0.08) * sweep * 0.35;

    gl_FragColor = vec4(finalCol, base.a * alphaKeep);
  }
`

const HELIX_COUNT = 22

// 5 capas Z para relieve "2D tridimensional" identico de frente y de atras
const LAYERS = [
  { z: -0.056, tint: 1.0 },
  { z: -0.028, tint: 0.78 },
  { z: 0, tint: 0.64 },
  { z: 0.028, tint: 0.78 },
  { z: 0.056, tint: 1.0 },
]

// Aspect ratio real del halo_b5ae41ec.webp: 250 / 90 = 2.778
const PLANE_HALO = new THREE.PlaneGeometry(2.58, 0.93)
const PLANE_777 = new THREE.PlaneGeometry(1.62, 0.81)
const PLANE_SINGLE_SEVEN = new THREE.PlaneGeometry(0.42, 0.42)
const PLANE_CELESTIAL_RING = new THREE.PlaneGeometry(2.12, 2.12)
const SPARK_GEO = new THREE.OctahedronGeometry(0.052, 0)

export function CelestialHalo777Gear() {
  const groupRef = useRef<THREE.Group>(null)
  const sevenRef = useRef<THREE.Group>(null)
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

    const sevenTex = create777Texture()
    const singleSevenTex = createSingleSevenTexture()
    const ringTex = createCelestialRingTexture()

    const haloMats = LAYERS.map(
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
          fragmentShader: ATLAS_HALO_FRAG,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
    )

    const sevenMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: sevenTex },
        uTime: { value: 0 },
        uWave: { value: -0.3 },
        uShine: { value: 0 },
      },
      vertexShader: COMMON_VERT,
      fragmentShader: CELESTIAL_777_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    })

    const singleSevenMat = new THREE.MeshBasicMaterial({
      map: singleSevenTex,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    })

    const ringMat = new THREE.MeshBasicMaterial({
      map: ringTex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })

    const sparkGold = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })

    const sparkWhite = new THREE.MeshBasicMaterial({
      color: '#fefce8',
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })

    return {
      atlasTex,
      sevenTex,
      singleSevenTex,
      ringTex,
      haloMats,
      sevenMat,
      singleSevenMat,
      ringMat,
      sparkGold,
      sparkWhite,
    }
  }, [])

  useEffect(() => {
    return () => {
      assets.atlasTex.dispose()
      assets.sevenTex.dispose()
      assets.singleSevenTex.dispose()
      assets.ringTex.dispose()
      for (const m of assets.haloMats) m.dispose()
      assets.sevenMat.dispose()
      assets.singleSevenMat.dispose()
      assets.ringMat.dispose()
      assets.sparkGold.dispose()
      assets.sparkWhite.dispose()
    }
  }, [assets])

  useFrame((state) => {
    const t = state.clock.elapsedTime + phaseOffset

    // Frame animado real extraido de halo_b5ae41ec.webp (loop 6.342 s)
    const frameIdx = frameIndexAtTime(t)
    for (const m of assets.haloMats) {
      m.uniforms.uFrame.value = frameIdx
      m.uniforms.uTime.value = t
    }

    // Ciclo celestial (4.2s): 777 nitido -> pulso solar -> onda radial de luz -> re-aparicion radiante
    const cy = t % 4.2
    let wave = -0.3
    let shine = 0
    let scalePunch = 1
    if (cy < 1.35) {
      wave = -0.3
      shine = cy > 1.0 ? (cy - 1.0) / 0.35 : 0.1 * Math.sin(t * 2.0) ** 8
      scalePunch = 1 + shine * 0.06
    } else if (cy < 3.05) {
      const k = (cy - 1.35) / 1.7
      wave = -0.1 + k * 1.15
      shine = (1 - k) * 0.9 + 0.2 * Math.abs(Math.sin(t * 16.0))
      scalePunch = 1 + Math.sin(k * Math.PI) * 0.14
    } else if (cy < 3.45) {
      wave = 1.2
      shine = 0.25
      scalePunch = 0.92
    } else {
      const k = (cy - 3.45) / 0.75
      wave = 1.15 - k * 1.45
      shine = (1 - k) * 0.7
      scalePunch = 0.92 + k * 0.08 + Math.sin(k * Math.PI) * 0.12
    }

    assets.sevenMat.uniforms.uTime.value = t
    assets.sevenMat.uniforms.uWave.value = wave
    assets.sevenMat.uniforms.uShine.value = Math.max(0, shine)

    if (groupRef.current) {
      groupRef.current.position.y = 0.7 + Math.sin(t * 2.3) * 0.032
    }

    if (sevenRef.current) {
      sevenRef.current.position.y = 0.88 + Math.sin(t * 3.1) * 0.045
      sevenRef.current.scale.setScalar(scalePunch)
    }

    if (ringRef.current) {
      ringRef.current.rotation.z = t * 1.25
      const ringPulse = 0.92 + 0.11 * Math.sin(t * 3.8)
      ringRef.current.scale.setScalar(ringPulse)
    }

    if (orbitRef.current) {
      orbitRef.current.rotation.y = t * 1.25
      orbitRef.current.rotation.z = Math.sin(t * 1.6) * 0.09
    }

    // Doble helice ascendente de chispas doradas y blancas celestiales
    for (let i = 0; i < HELIX_COUNT; i++) {
      const mesh = sparksRef.current[i]
      if (!mesh) continue
      const strand = i % 2
      const idx = Math.floor(i / 2) / (HELIX_COUNT / 2)
      const life = (t * 0.5 + idx) % 1.0
      const angle = life * Math.PI * 3.2 + strand * Math.PI + t * 1.4
      const radius = 0.8 + Math.sin(life * Math.PI) * 0.28
      mesh.position.set(
        Math.cos(angle) * radius,
        0.12 + life * 1.45,
        Math.sin(angle) * radius * 0.55,
      )
      mesh.rotation.set(t * 2.8 + i, t * 2.2, 0)
      const s = 0.42 + Math.sin(life * Math.PI) * 0.85
      mesh.scale.setScalar(Math.max(0.001, s))
    }
  })

  return (
    <group ref={groupRef} position={[0, 0.7, 0]}>
      {/* Halo celestial animado real (halo_b5ae41ec.webp) en 2D tridimensional identico de frente y atras */}
      {LAYERS.map((layer, idx) => (
        <mesh
          key={idx}
          geometry={PLANE_HALO}
          material={assets.haloMats[idx]}
          position={[0, 0.12, layer.z]}
        />
      ))}

      {/* Anillo runico celestial horizontal giratorio */}
      <mesh
        ref={ringRef}
        geometry={PLANE_CELESTIAL_RING}
        material={assets.ringMat}
        position={[0, 0.54, 0]}
        rotation={[-Math.PI / 2 + 0.12, 0, 0]}
      />

      {/* Emblema central "777" amarillo celestial con onda de luz radial (legible adelante y atras) */}
      <group ref={sevenRef} position={[0, 0.88, 0]}>
        <mesh geometry={PLANE_777} material={assets.sevenMat} position={[0, 0, 0.03]} />
        <mesh
          geometry={PLANE_777}
          material={assets.sevenMat}
          position={[0, 0, -0.03]}
          rotation={[0, Math.PI, 0]}
        />
      </group>

      {/* Tres digitos "7" orbitando alrededor de la corona celestial */}
      <group ref={orbitRef} position={[0, 0.78, 0]}>
        {[0, 1, 2].map((i) => {
          const ang = (i / 3) * Math.PI * 2
          const r = 1.18
          return (
            <group
              key={i}
              position={[Math.cos(ang) * r, Math.sin(ang * 2) * 0.08, Math.sin(ang) * r * 0.72]}
              rotation={[0, -ang + Math.PI / 2, 0]}
            >
              <mesh geometry={PLANE_SINGLE_SEVEN} material={assets.singleSevenMat} position={[0, 0, 0.015]} />
              <mesh
                geometry={PLANE_SINGLE_SEVEN}
                material={assets.singleSevenMat}
                position={[0, 0, -0.015]}
                rotation={[0, Math.PI, 0]}
              />
            </group>
          )
        })}
      </group>

      {/* Doble helice ascendente de chispas doradas y blancas */}
      {Array.from({ length: HELIX_COUNT }).map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            sparksRef.current[i] = el
          }}
          geometry={SPARK_GEO}
          material={i % 2 === 0 ? assets.sparkGold : assets.sparkWhite}
        />
      ))}
    </group>
  )
}
