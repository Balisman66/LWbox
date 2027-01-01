'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export type AuraId = 'aura-vortex-arcana' | 'aura-infernal-flame'

interface AuraPalette {
  innerColor: string
  midColor: string
  outerColor: string
  coreColor: string
  ringColor: string
  sparkA: string
  sparkB: string
  twist: number
  speed: number
  turbulence: number
}

const AURA_CONFIGS: Record<AuraId, AuraPalette> = {
  'aura-vortex-arcana': {
    innerColor: '#4c1d95',
    midColor: '#9333ea',
    outerColor: '#22d3ee',
    coreColor: '#f0f9ff',
    ringColor: '#38bdf8',
    sparkA: '#22d3ee',
    sparkB: '#c084fc',
    twist: 3.4,
    speed: 2.3,
    turbulence: 1.0,
  },
  'aura-infernal-flame': {
    innerColor: '#450a0a',
    midColor: '#ea580c',
    outerColor: '#dc2626',
    coreColor: '#fef08a',
    ringColor: '#fb923c',
    sparkA: '#facc15',
    sparkB: '#ef4444',
    twist: 4.1,
    speed: 2.9,
    turbulence: 1.35,
  },
}

const NOISE_GLSL = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.05 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}
`

const VORTEX_VERT = /* glsl */ `
uniform float uTime;
uniform float uTwist;
uniform float uSpeed;
uniform float uDir;
uniform float uFlare;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewPos;
varying float vHeight;

void main() {
  vUv = uv;
  vHeight = uv.y;

  vec3 pos = position;
  float angle = atan(pos.z, pos.x);
  float r = length(pos.xz);

  // Tornado flare: slightly tighter at waist, wider at shoulders/top
  float hourglass = 0.86 + 0.34 * smoothstep(0.0, 1.0, uv.y) - 0.14 * sin(uv.y * 3.14159);
  float spiralWave = sin(uv.y * 12.0 - uTime * uSpeed * 2.1 + angle * 3.0 * uDir);
  float breathe = 0.07 * sin(uTime * 3.2 + uv.y * 5.0);
  r = r * (hourglass + uFlare * (spiralWave * 0.065 + breathe));

  float tw = angle + uv.y * uTwist * uDir + uTime * uSpeed * 0.65 * uDir;
  pos.x = cos(tw) * r;
  pos.z = sin(tw) * r;

  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  vViewPos = -mvPos.xyz;
  vNormalW = normalize(normalMatrix * normalize(vec3(pos.x, 0.18, pos.z)));
  gl_Position = projectionMatrix * mvPos;
}
`

const VORTEX_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSpeed;
uniform float uDir;
uniform float uTurb;
uniform float uAlpha;
uniform float uTwist;
uniform vec3 uColorInner;
uniform vec3 uColorMid;
uniform vec3 uColorOuter;
uniform vec3 uColorCore;

varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewPos;
varying float vHeight;

${NOISE_GLSL}

void main() {
  // Seamless circumferential U wrapping using sin/cos spiral coordinates
  float tau = 6.2831853;
  float theta = vUv.x * tau;
  float helix = theta * 2.0 - vHeight * (uTwist * 2.4) * uDir - uTime * uSpeed * 1.45 * uDir;

  vec2 nc1 = vec2(cos(theta) * 1.8 + sin(theta) * 0.6, vHeight * 4.2 - uTime * uSpeed * 0.95) * uTurb;
  vec2 nc2 = vec2(sin(theta * 2.0 - uTime * 0.8) * 1.4, vHeight * 6.5 - uTime * uSpeed * 1.55) * uTurb;

  float n = fbm(nc1 + vec2(0.0, fbm(nc2) * 0.85));
  float bands = 0.5 + 0.5 * sin(helix + n * 4.8);
  float ribbons = pow(clamp(bands, 0.0, 1.0), 1.85);

  float wisps = smoothstep(0.28, 0.88, n * 0.72 + ribbons * 0.58);

  // Soft vertical envelope so vortex hugs player feet -> crown cleanly
  float botFade = smoothstep(0.0, 0.18, vHeight);
  float topFade = 1.0 - smoothstep(0.68, 1.0, vHeight);
  float env = botFade * topFade;

  // Fresnel rim intensifies outer silhouette edge
  vec3 V = normalize(vViewPos);
  vec3 N = normalize(vNormalW);
  float ndv = abs(dot(N, V));
  float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 1.9);

  float energy = wisps * env * (0.55 + 0.95 * fresnel);
  if (energy < 0.025) discard;

  vec3 col = mix(uColorInner, uColorMid, smoothstep(0.1, 0.52, energy + ribbons * 0.25));
  col = mix(col, uColorOuter, smoothstep(0.45, 0.85, ribbons * 0.7 + fresnel * 0.45));
  col = mix(col, uColorCore, smoothstep(0.76, 1.18, ribbons * n * 1.6 + fresnel * 0.35));

  float alpha = clamp(energy * uAlpha, 0.0, 0.92);
  gl_FragColor = vec4(col * (1.15 + fresnel * 0.45), alpha);
}
`

const DISC_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const DISC_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSpeed;
uniform vec3 uColorInner;
uniform vec3 uColorOuter;
uniform vec3 uColorCore;

varying vec2 vUv;

${NOISE_GLSL}

void main() {
  float r = length(vUv);
  if (r > 1.0) discard;

  float a = atan(vUv.y, vUv.x);
  // Logarithmic vortex spiral arms
  float spiral = 0.5 + 0.5 * sin(a * 4.0 + r * 11.0 - uTime * uSpeed * 2.4);
  float n = fbm(vec2(cos(a) * r * 3.0, sin(a) * r * 3.0) + uTime * 0.4);
  float pulse = 0.65 + 0.35 * sin(r * 14.0 - uTime * uSpeed * 3.1);

  float ring = smoothstep(0.18, 0.48, r) * (1.0 - smoothstep(0.68, 1.0, r));
  float outerRim = smoothstep(0.74, 0.86, r) * (1.0 - smoothstep(0.86, 0.98, r));
  float intensity = (pow(spiral, 1.65) * ring * (0.65 + 0.55 * n) + outerRim * pulse * 0.72);

  if (intensity < 0.03) discard;

  vec3 col = mix(uColorInner, uColorOuter, smoothstep(0.15, 0.68, intensity));
  col = mix(col, uColorCore, smoothstep(0.72, 1.05, intensity));

  gl_FragColor = vec4(col * 1.25, clamp(intensity * 0.88, 0.0, 0.9));
}
`

const RING_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const RING_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSpeed;
uniform float uPhase;
uniform vec3 uColorA;
uniform vec3 uColorB;

varying vec2 vUv;

void main() {
  float dash = 0.5 + 0.5 * sin(vUv.x * 18.849556 - uTime * uSpeed * 3.2 + uPhase);
  float sharp = pow(dash, 2.2);
  float pulse = 0.55 + 0.45 * sin(vUv.x * 6.283185 + uTime * 2.5 + uPhase);
  float alpha = clamp((0.28 + 0.72 * sharp) * pulse, 0.0, 0.95);
  vec3 col = mix(uColorA, uColorB, sharp);
  gl_FragColor = vec4(col * 1.4, alpha);
}
`

const SPARK_COUNT = 52

interface SparkSeed {
  angle: number
  speed: number
  radius: number
  heightOffset: number
  riseSpeed: number
  scale: number
  phase: number
  isAlt: boolean
}

function makeSeeds(): SparkSeed[] {
  const out: SparkSeed[] = []
  for (let i = 0; i < SPARK_COUNT; i++) {
    const s = (i * 9301 + 49297) % 233280
    const r1 = s / 233280
    const r2 = ((i * 4231 + 17293) % 233280) / 233280
    const r3 = ((i * 6899 + 31337) % 233280) / 233280
    out.push({
      angle: r1 * Math.PI * 2,
      speed: 2.2 + r2 * 2.4,
      radius: 1.05 + r3 * 1.15,
      heightOffset: (i / SPARK_COUNT),
      riseSpeed: 0.34 + r2 * 0.28,
      scale: 0.08 + r3 * 0.11,
      phase: r1 * 6.283,
      isAlt: i % 2 === 0,
    })
  }
  return out
}

const SPARK_SEEDS = makeSeeds()

export function isAuraId(id: string | undefined | null): id is AuraId {
  return id === 'aura-vortex-arcana' || id === 'aura-infernal-flame'
}

export function AuraEffect({ id }: { id?: string | null }) {
  if (!isAuraId(id)) return null
  return <AuraVortex key={id} id={id} />
}

function AuraVortex({ id }: { id: AuraId }) {
  const cfg = AURA_CONFIGS[id]
  const ringRefs = useRef<(THREE.Mesh | null)[]>([null, null, null])
  const sparksRef = useRef<THREE.InstancedMesh>(null)
  const timeRef = useRef(0)

  const resources = useMemo(() => {
    const innerGeo = new THREE.CylinderGeometry(1.75, 1.08, 5.8, 36, 16, true)
    const outerGeo = new THREE.CylinderGeometry(2.38, 1.38, 6.2, 40, 18, true)
    const discGeo = new THREE.PlaneGeometry(5.2, 5.2, 1, 1)
    const ringGeo = new THREE.TorusGeometry(1.92, 0.065, 10, 48)
    const sparkGeo = new THREE.OctahedronGeometry(1, 0)

    const cInner = new THREE.Color(cfg.innerColor)
    const cMid = new THREE.Color(cfg.midColor)
    const cOuter = new THREE.Color(cfg.outerColor)
    const cCore = new THREE.Color(cfg.coreColor)
    const cRing = new THREE.Color(cfg.ringColor)

    const innerMat = new THREE.ShaderMaterial({
      vertexShader: VORTEX_VERT,
      fragmentShader: VORTEX_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uTwist: { value: cfg.twist },
        uSpeed: { value: cfg.speed },
        uDir: { value: 1.0 },
        uFlare: { value: 1.0 },
        uTurb: { value: cfg.turbulence },
        uAlpha: { value: 0.78 },
        uColorInner: { value: cInner },
        uColorMid: { value: cMid },
        uColorOuter: { value: cOuter },
        uColorCore: { value: cCore },
      },
    })

    const outerMat = new THREE.ShaderMaterial({
      vertexShader: VORTEX_VERT,
      fragmentShader: VORTEX_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uTwist: { value: cfg.twist * 0.82 },
        uSpeed: { value: cfg.speed * 0.82 },
        uDir: { value: -1.0 },
        uFlare: { value: 1.35 },
        uTurb: { value: cfg.turbulence * 0.9 },
        uAlpha: { value: 0.56 },
        uColorInner: { value: cInner },
        uColorMid: { value: cOuter },
        uColorOuter: { value: cMid },
        uColorCore: { value: cCore },
      },
    })

    const discMat = new THREE.ShaderMaterial({
      vertexShader: DISC_VERT,
      fragmentShader: DISC_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: cfg.speed },
        uColorInner: { value: cInner },
        uColorOuter: { value: cOuter },
        uColorCore: { value: cCore },
      },
    })

    const ringMats = [0, 2.1, 4.2].map(
      (phase) =>
        new THREE.ShaderMaterial({
          vertexShader: RING_VERT,
          fragmentShader: RING_FRAG,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uTime: { value: 0 },
            uSpeed: { value: cfg.speed },
            uPhase: { value: phase },
            uColorA: { value: cRing },
            uColorB: { value: cCore },
          },
        }),
    )

    const sparkMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })

    return { innerGeo, outerGeo, discGeo, ringGeo, sparkGeo, innerMat, outerMat, discMat, ringMats, sparkMat }
  }, [cfg])

  useEffect(() => {
    const inst = sparksRef.current
    if (inst) {
      const ca = new THREE.Color(cfg.sparkA)
      const cb = new THREE.Color(cfg.sparkB)
      for (let i = 0; i < SPARK_COUNT; i++) {
        inst.setColorAt(i, SPARK_SEEDS[i].isAlt ? ca : cb)
      }
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true
    }
    return () => {
      resources.innerGeo.dispose()
      resources.outerGeo.dispose()
      resources.discGeo.dispose()
      resources.ringGeo.dispose()
      resources.sparkGeo.dispose()
      resources.innerMat.dispose()
      resources.outerMat.dispose()
      resources.discMat.dispose()
      for (const rm of resources.ringMats) rm.dispose()
      resources.sparkMat.dispose()
    }
  }, [resources, cfg.sparkA, cfg.sparkB])

  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    timeRef.current += dt
    const t = timeRef.current

    resources.innerMat.uniforms.uTime.value = t
    resources.outerMat.uniforms.uTime.value = t
    resources.discMat.uniforms.uTime.value = t
    for (let i = 0; i < 3; i++) {
      resources.ringMats[i].uniforms.uTime.value = t
    }

    const r0 = ringRefs.current[0]
    if (r0) {
      r0.position.y = 0.72 + Math.sin(t * 2.4) * 0.22
      r0.rotation.set(Math.PI * 0.5 + 0.28, t * 1.4, Math.sin(t * 1.1) * 0.2)
      const s = 0.74 + Math.sin(t * 2.8) * 0.05
      r0.scale.set(s, s, s)
    }
    const r1 = ringRefs.current[1]
    if (r1) {
      r1.position.y = 2.65 + Math.cos(t * 2.1 + 1.0) * 0.35
      r1.rotation.set(Math.PI * 0.5 - 0.36, -t * 1.85, Math.cos(t * 1.3) * 0.28)
      const s = 0.94 + Math.cos(t * 2.6) * 0.07
      r1.scale.set(s, s, s)
    }
    const r2 = ringRefs.current[2]
    if (r2) {
      r2.position.y = 4.45 + Math.sin(t * 2.6 + 2.1) * 0.28
      r2.rotation.set(Math.PI * 0.5 + 0.42, t * 2.25, Math.sin(t * 1.7 + 1.2) * 0.3)
      const s = 1.12 + Math.sin(t * 3.1) * 0.08
      r2.scale.set(s, s, s)
    }

    const inst = sparksRef.current
    if (inst) {
      for (let i = 0; i < SPARK_COUNT; i++) {
        const sp = SPARK_SEEDS[i]
        const life = (sp.heightOffset + t * sp.riseSpeed) % 1.0
        const y = 0.15 + life * 6.05
        const r = sp.radius * (0.72 + life * 0.65) + Math.sin(t * 4.0 + sp.phase) * 0.15
        const ang = sp.angle + t * sp.speed + life * 4.2
        const sc = sp.scale * Math.sin(life * Math.PI) * 1.35
        dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r)
        dummy.rotation.set(t * 3.5 + sp.phase, t * 2.8, sp.phase)
        dummy.scale.set(sc * 0.75, sc * 1.55, sc * 0.75)
        dummy.updateMatrix()
        inst.setMatrixAt(i, dummy.matrix)
      }
      inst.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group>
      {/* Inner clockwise swirling energy/fire shell */}
      <mesh position={[0, 2.95, 0]} geometry={resources.innerGeo} material={resources.innerMat} renderOrder={4} />
      {/* Outer counter-rotating shell */}
      <mesh position={[0, 3.1, 0]} geometry={resources.outerGeo} material={resources.outerMat} renderOrder={5} />
      {/* Ground spiral vortex disc */}
      <mesh
        position={[0, 0.09, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={resources.discGeo}
        material={resources.discMat}
        renderOrder={3}
      />
      {/* 3 tilted spinning orbital rings */}
      <mesh ref={(el) => { ringRefs.current[0] = el }} geometry={resources.ringGeo} material={resources.ringMats[0]} renderOrder={6} />
      <mesh ref={(el) => { ringRefs.current[1] = el }} geometry={resources.ringGeo} material={resources.ringMats[1]} renderOrder={6} />
      <mesh ref={(el) => { ringRefs.current[2] = el }} geometry={resources.ringGeo} material={resources.ringMats[2]} renderOrder={6} />
      {/* Rising spiraling shards/embers */}
      <instancedMesh
        ref={sparksRef}
        args={[resources.sparkGeo, resources.sparkMat, SPARK_COUNT]}
        frustumCulled={false}
        renderOrder={7}
      />
    </group>
  )
}
