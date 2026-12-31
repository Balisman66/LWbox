'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// Dibuja un par de cuernos demoniacos rojos estilizados en canvas transparente de alta resolucion
// para renderizarlos como un accesorio "2D tridimensional" identico de frente y de atras.
function createRedHornsTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.clearRect(0, 0, c.width, c.height)

  const drawHorn = (dir: -1 | 1) => {
    g.save()
    g.translate(256, 224)
    g.scale(dir, 1)

    // Resplandor rojo suave externo
    g.shadowColor = 'rgba(255, 42, 42, 0.85)'
    g.shadowBlur = 18

    // Silueta curva del cuerno
    const hornPath = () => {
      g.beginPath()
      g.moveTo(46, 12)
      g.bezierCurveTo(64, -36, 98, -76, 152, -104)
      g.bezierCurveTo(186, -122, 206, -158, 212, -206)
      g.bezierCurveTo(184, -172, 162, -148, 128, -138)
      g.bezierCurveTo(86, -126, 46, -98, 18, -56)
      g.bezierCurveTo(28, -28, 34, -4, 46, 12)
      g.closePath()
    }

    // Gradiente magma carmesi -> rojo vivo -> punta incandescente
    const grad = g.createLinearGradient(26, 12, 208, -202)
    grad.addColorStop(0, '#2a0409')
    grad.addColorStop(0.22, '#6f0915')
    grad.addColorStop(0.55, '#d91424')
    grad.addColorStop(0.84, '#ff2e2e')
    grad.addColorStop(1, '#ff9c33')

    hornPath()
    g.fillStyle = grad
    g.fill()

    // Borde brillante definido
    g.shadowBlur = 0
    g.lineWidth = 4
    g.strokeStyle = 'rgba(255, 110, 82, 0.72)'
    g.stroke()

    // Estrias / anillos brillantes dentro del cuerno
    g.save()
    hornPath()
    g.clip()
    g.strokeStyle = 'rgba(25, 2, 6, 0.55)'
    g.lineWidth = 7
    for (let i = 0; i < 6; i++) {
      const t = i / 5
      const x = 36 + t * 145
      const y = -8 - t * 155
      g.beginPath()
      g.moveTo(x - 28, y - 22)
      g.quadraticCurveTo(x + 8, y + 4, x + 28, y + 32)
      g.stroke()
    }

    // Vena central de fuego
    const vein = g.createLinearGradient(44, -18, 204, -196)
    vein.addColorStop(0, 'rgba(255, 45, 45, 0.25)')
    vein.addColorStop(0.55, 'rgba(255, 86, 48, 0.85)')
    vein.addColorStop(1, 'rgba(255, 232, 130, 0.98)')
    g.strokeStyle = vein
    g.lineWidth = 7
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(46, -24)
    g.bezierCurveTo(78, -74, 128, -110, 200, -186)
    g.stroke()

    // Especular lateral nitido
    g.strokeStyle = 'rgba(255, 210, 200, 0.45)'
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(62, -2)
    g.bezierCurveTo(88, -46, 130, -82, 184, -122)
    g.stroke()
    g.restore()

    // Pequeña pua secundaria lateral
    g.shadowColor = 'rgba(255, 40, 40, 0.6)'
    g.shadowBlur = 10
    const spGrad = g.createLinearGradient(88, -88, 132, -172)
    spGrad.addColorStop(0, '#5c0712')
    spGrad.addColorStop(0.7, '#e61c2b')
    spGrad.addColorStop(1, '#ff7838')
    g.fillStyle = spGrad
    g.beginPath()
    g.moveTo(96, -114)
    g.quadraticCurveTo(106, -148, 118, -172)
    g.quadraticCurveTo(124, -142, 126, -124)
    g.closePath()
    g.fill()

    g.restore()
  }

  drawHorn(-1)
  drawHorn(1)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

// Dibuja el numero "666" rojo intenso en canvas transparente
function create666Texture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.clearRect(0, 0, c.width, c.height)

  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '900 178px "Arial Black", Impact, system-ui, sans-serif'

  // Sombra / aura roja ardiente
  g.shadowColor = 'rgba(255, 22, 22, 0.95)'
  g.shadowBlur = 26
  g.fillStyle = '#9b0000'
  g.fillText('666', 256, 134)

  // Contorno rojo brillante
  g.shadowBlur = 0
  g.lineWidth = 10
  g.strokeStyle = '#ff2b2b'
  g.lineJoin = 'round'
  g.strokeText('666', 256, 134)

  // Relleno degradado de fuego carmesi
  const grad = g.createLinearGradient(0, 52, 0, 212)
  grad.addColorStop(0, '#ff4d4d')
  grad.addColorStop(0.42, '#ef1111')
  grad.addColorStop(0.78, '#b3000a')
  grad.addColorStop(1, '#5e0006')
  g.fillStyle = grad
  g.fillText('666', 256, 134)

  // Brillo fino en el borde superior
  g.fillStyle = 'rgba(255, 195, 120, 0.4)'
  g.font = '900 178px "Arial Black", Impact, system-ui, sans-serif'
  g.save()
  g.beginPath()
  g.rect(0, 0, 512, 118)
  g.clip()
  g.fillText('666', 256, 134)
  g.restore()

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

const HORN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// Shader animado para los cuernos: pulso de energia carmesi y lenguas sutiles de calor
const HORN_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uTint;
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
    // Ligera ondulacion de llama en las puntas altas
    float tip = smoothstep(0.35, 0.95, uv.y);
    uv.x += sin(uv.y * 10.0 - uTime * 5.2) * 0.008 * tip;

    vec4 tex = texture2D(uMap, uv);
    if (tex.a < 0.04) discard;

    float n = noise(uv * vec2(7.0, 5.0) - vec2(0.0, uTime * 2.4));
    float pulse = 0.88 + 0.24 * sin(uTime * 3.6 + uv.y * 3.2);
    vec3 glow = mix(vec3(0.95, 0.08, 0.12), vec3(1.0, 0.52, 0.14), smoothstep(0.42, 0.95, uv.y * 0.8 + n * 0.35));
    vec3 col = tex.rgb * uTint * pulse + glow * (0.28 * n * tip + 0.12 * pulse);

    gl_FragColor = vec4(col, tex.a);
  }
`

// Shader de desintegracion por fuego para el numero "666"
const FIRE_666_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uDissolve;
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
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    // Distorsion de calor al quemarse
    float n = fbm(uv * vec2(6.5, 4.8) - vec2(0.0, uTime * 2.1));
    uv.x += (n - 0.5) * 0.025 * smoothstep(0.15, 0.9, uDissolve);

    vec4 tex = texture2D(uMap, uv);
    if (tex.a < 0.04) discard;

    // Barrido de desintegracion por fuego de abajo hacia arriba
    float mask = uv.y * 0.65 + n * 0.65;
    float edgeWidth = 0.14;
    float burn = smoothstep(uDissolve, uDissolve + edgeWidth, mask);
    if (burn <= 0.01) discard;

    // Borde incandescente: amarillo-blanco -> naranja -> rojo carbonizado
    float ember = 1.0 - smoothstep(uDissolve + 0.02, uDissolve + edgeWidth * 1.45, mask);
    vec3 fireColor = mix(vec3(1.0, 0.22, 0.04), vec3(1.0, 0.92, 0.35), smoothstep(0.25, 0.9, ember));
    vec3 baseCol = tex.rgb * (1.1 + 0.25 * sin(uTime * 6.0));
    vec3 finalCol = mix(baseCol, fireColor * 1.55, ember * 0.95);

    gl_FragColor = vec4(finalCol, tex.a * burn);
  }
`

const EMBER_COUNT = 26

interface EmberSeed {
  x: number
  y: number
  z: number
  speed: number
  phase: number
  size: number
  drift: number
}

const PLANE_HORNS = new THREE.PlaneGeometry(2.35, 1.18)
const PLANE_666 = new THREE.PlaneGeometry(1.55, 0.78)
const EMBER_GEO = new THREE.SphereGeometry(0.045, 6, 6)

// Capas Z para efecto "2D tridimensional" identico desde adelante y desde atras
const LAYERS = [
  { z: -0.056, tint: 1.0 },
  { z: -0.028, tint: 0.72 },
  { z: 0, tint: 0.58 },
  { z: 0.028, tint: 0.72 },
  { z: 0.056, tint: 1.0 },
]

export function RedHorns666Gear() {
  const groupRef = useRef<THREE.Group>(null)
  const sixRef = useRef<THREE.Group>(null)
  const embersRef = useRef<(THREE.Mesh | null)[]>([])
  const phaseOffset = useMemo(() => Math.random() * Math.PI * 2, [])

  const assets = useMemo(() => {
    const hornTex = createRedHornsTexture()
    const sixTex = create666Texture()

    const hornMats = LAYERS.map(
      (layer) =>
        new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: hornTex },
            uTime: { value: 0 },
            uTint: { value: layer.tint },
          },
          vertexShader: HORN_VERT,
          fragmentShader: HORN_FRAG,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
    )

    const sixMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: sixTex },
        uTime: { value: 0 },
        uDissolve: { value: -0.2 },
      },
      vertexShader: HORN_VERT,
      fragmentShader: FIRE_666_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.NormalBlending,
    })

    const emberHot = new THREE.MeshBasicMaterial({
      color: '#ffaa33',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const emberRed = new THREE.MeshBasicMaterial({
      color: '#ff2b1a',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })

    const seeds: EmberSeed[] = Array.from({ length: EMBER_COUNT }, (_, i) => ({
      x: (((i * 73) % 100) / 100 - 0.5) * 1.25,
      y: (((i * 41) % 100) / 100) * 0.9,
      z: (((i * 29) % 100) / 100 - 0.5) * 0.22,
      speed: 0.45 + ((i * 19) % 10) * 0.06,
      phase: i * 1.37,
      size: 0.55 + ((i * 17) % 10) * 0.09,
      drift: 0.06 + ((i * 13) % 10) * 0.014,
    }))

    return { hornTex, sixTex, hornMats, sixMat, emberHot, emberRed, seeds }
  }, [])

  useEffect(() => {
    return () => {
      assets.hornTex.dispose()
      assets.sixTex.dispose()
      for (const m of assets.hornMats) m.dispose()
      assets.sixMat.dispose()
      assets.emberHot.dispose()
      assets.emberRed.dispose()
    }
  }, [assets])

  useFrame((state) => {
    const t = state.clock.elapsedTime + phaseOffset
    for (const m of assets.hornMats) {
      m.uniforms.uTime.value = t
    }
    assets.sixMat.uniforms.uTime.value = t

    // Ciclo de 3.8s: aparece el "666" rojo -> se quema y desintegra por fuego -> vuelve a encenderse
    const cy = t % 3.8
    let dissolve = -0.25
    let rise = 0
    if (cy < 1.05) {
      dissolve = -0.25
      rise = 0
    } else if (cy < 3.15) {
      const k = (cy - 1.05) / 2.1
      dissolve = -0.15 + k * 1.38
      rise = k * 0.24
    } else {
      // pausa breve de ceniza y reaparicion
      const k = (cy - 3.15) / 0.65
      dissolve = 1.25 - k * 1.5
      rise = (1 - k) * 0.08
    }
    assets.sixMat.uniforms.uDissolve.value = dissolve

    if (groupRef.current) {
      groupRef.current.position.y = 0.72 + Math.sin(t * 2.4) * 0.035
    }
    if (sixRef.current) {
      sixRef.current.position.y = 0.86 + rise + Math.sin(t * 3.1) * 0.03
    }

    // Chispas y ascuas ascendiendo desde el 666 ardiente
    const burning = cy >= 0.8 && cy <= 3.35 ? 1 : 0.45
    for (let i = 0; i < EMBER_COUNT; i++) {
      const mesh = embersRef.current[i]
      if (!mesh) continue
      const s = assets.seeds[i]
      const life = ((t * s.speed + s.phase) % 1.0)
      mesh.position.set(
        s.x + Math.sin(t * 4.2 + s.phase) * s.drift,
        0.58 + life * 1.05,
        s.z + Math.cos(t * 3.3 + s.phase) * 0.05,
      )
      const sc = s.size * (1 - life * 0.85) * burning
      mesh.scale.setScalar(Math.max(0.001, sc))
    }
  })

  return (
    <group ref={groupRef} position={[0, 0.72, 0]}>
      {/* Cuernos rojos animados en 2D tridimensional (iguales de adelante y atras) */}
      {LAYERS.map((layer, idx) => (
        <mesh
          key={idx}
          geometry={PLANE_HORNS}
          material={assets.hornMats[idx]}
          position={[0, 0.04, layer.z]}
        />
      ))}

      {/* Numero 666 rojo que se desintegra por fuego sobre los cuernos (legible de frente y atras) */}
      <group ref={sixRef} position={[0, 0.86, 0]}>
        <mesh geometry={PLANE_666} material={assets.sixMat} position={[0, 0, 0.028]} />
        <mesh geometry={PLANE_666} material={assets.sixMat} position={[0, 0, -0.028]} rotation={[0, Math.PI, 0]} />
      </group>

      {/* Ascuas y chispas de fuego flotando */}
      {assets.seeds.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            embersRef.current[i] = el
          }}
          geometry={EMBER_GEO}
          material={i % 2 === 0 ? assets.emberHot : assets.emberRed}
        />
      ))}
    </group>
  )
}
