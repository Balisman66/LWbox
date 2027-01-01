// Catalogo de animaciones y bailes inspirados en Mixamo (mixamo.com).
// Todo se evalua de forma procedural multi-articulacion para funcionar a 60 FPS
// de manera identica en Emo R6, Emo Girl R6, Bacon Hair, Bacon Girl y Minecraft.

export type AnimId =
  | 'bad-golf'
  | 'hip-hop'
  | 'salsa'
  | 'breakdance'
  | 'macarena'
  | 'floss'
  | 'robot'
  | 'wave'
  | 'victory'
  | 'shrug'
  | 'disco'
  | 'shuffle'

export type AnimCategory = 'Mixamo' | 'Baile' | 'Emote'

export interface AnimationDef {
  id: AnimId
  name: string
  short: string
  category: AnimCategory
  /** true = se repite en bucle; false = una sola ejecucion (auto-regresa a idle al acabar) */
  loop: boolean
  /** duracion del ciclo en segundos */
  duration: number
  /** color de acento suave para el selector circular iOS */
  accent: string
  /** si usa el palo de golf 3D */
  prop?: 'golf-club'
}

export const ANIMATIONS: AnimationDef[] = [
  {
    id: 'bad-golf',
    name: 'Bad Golf',
    short: 'Bad Golf',
    category: 'Mixamo',
    loop: true,
    duration: 4.8,
    accent: '#ef4444',
    prop: 'golf-club',
  },
  {
    id: 'hip-hop',
    name: 'Hip Hop',
    short: 'Hip Hop',
    category: 'Baile',
    loop: true,
    duration: 2.0,
    accent: '#8b5cf6',
  },
  {
    id: 'salsa',
    name: 'Salsa',
    short: 'Salsa',
    category: 'Baile',
    loop: true,
    duration: 1.8,
    accent: '#f97316',
  },
  {
    id: 'breakdance',
    name: 'Breakdance',
    short: 'Break',
    category: 'Baile',
    loop: true,
    duration: 2.4,
    accent: '#06b6d4',
  },
  {
    id: 'macarena',
    name: 'Macarena',
    short: 'Macarena',
    category: 'Baile',
    loop: true,
    duration: 4.0,
    accent: '#ec4899',
  },
  {
    id: 'floss',
    name: 'Floss',
    short: 'Floss',
    category: 'Baile',
    loop: true,
    duration: 0.72,
    accent: '#10b981',
  },
  {
    id: 'robot',
    name: 'Robot',
    short: 'Robot',
    category: 'Baile',
    loop: true,
    duration: 2.4,
    accent: '#6366f1',
  },
  {
    id: 'disco',
    name: 'Disco',
    short: 'Disco',
    category: 'Baile',
    loop: true,
    duration: 1.6,
    accent: '#eab308',
  },
  {
    id: 'shuffle',
    name: 'Shuffle',
    short: 'Shuffle',
    category: 'Baile',
    loop: true,
    duration: 1.1,
    accent: '#0ea5e9',
  },
  {
    id: 'victory',
    name: 'Victoria',
    short: 'Victoria',
    category: 'Emote',
    loop: true,
    duration: 1.5,
    accent: '#22c55e',
  },
  {
    id: 'wave',
    name: 'Saludo',
    short: 'Saludo',
    category: 'Emote',
    loop: true,
    duration: 1.8,
    accent: '#3b82f6',
  },
  {
    id: 'shrug',
    name: 'No sé',
    short: 'No sé',
    category: 'Emote',
    loop: true,
    duration: 2.2,
    accent: '#64748b',
  },
]

export function animationById(id: AnimId | null): AnimationDef | null {
  if (!id) return null
  return ANIMATIONS.find((a) => a.id === id) ?? null
}

export interface AnimPose {
  hipL: number
  hipR: number
  hipLz: number
  hipRz: number
  kneeL: number
  kneeR: number
  armLx: number
  armRx: number
  armLz: number
  armRz: number
  elbL: number
  elbR: number
  lean: number
  sway: number
  twist: number
  headX: number
  headY: number
  headZ: number
  bob: number
}

const TAU = Math.PI * 2
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (v: number) => {
  const x = clamp01(v)
  return x * x * (3 - 2 * x)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const snapStep = (phase: number, steps: number) => {
  const s = phase * steps
  const i = Math.floor(s)
  const f = s - i
  // pausa mecanica seguida de salto rapido
  return (i + smooth(Math.min(1, f * 3.2))) / steps
}

export function evaluateAnimationPose(id: AnimId, t: number): AnimPose {
  const p: AnimPose = {
    hipL: 0,
    hipR: 0,
    hipLz: 0,
    hipRz: 0,
    kneeL: 0.06,
    kneeR: 0.06,
    armLx: 0,
    armRx: 0,
    armLz: -0.08,
    armRz: 0.08,
    elbL: -0.2,
    elbR: -0.2,
    lean: 0,
    sway: 0,
    twist: 0,
    headX: 0,
    headY: 0,
    headZ: 0,
    bob: 0,
  }

  switch (id) {
    case 'bad-golf': {
      // 0..1.0: postura golf y agarre
      // 1.0..2.0: backswing lento hacia atras
      // 2.0..2.45: swing violento fallido (slice!)
      // 2.45..3.5: sigue la bola con la mirada en shock y manos a la cabeza
      // 3.5..4.8: rabia/frustracion negando con la cabeza
      const cy = t % 4.8
      if (cy < 1.0) {
        const k = smooth(cy / 0.5)
        p.lean = lerp(0.05, 0.36, k)
        p.kneeL = lerp(0.08, 0.34, k)
        p.kneeR = lerp(0.08, 0.34, k)
        p.hipL = lerp(0, 0.18, k)
        p.hipR = lerp(0, 0.18, k)
        p.armLx = -0.95 * k
        p.armRx = -0.95 * k
        p.armLz = 0.22 * k
        p.armRz = -0.22 * k
        p.elbL = -0.35
        p.elbR = -0.35
        p.headX = 0.38 * k
        p.bob = -0.09 * k
      } else if (cy < 2.0) {
        const k = smooth((cy - 1.0) / 0.95)
        p.lean = 0.36
        p.twist = lerp(0, -0.78, k)
        p.sway = -0.08 * k
        p.kneeL = 0.38
        p.kneeR = 0.22
        p.hipL = 0.22
        p.hipR = 0.1
        p.armLx = lerp(-0.95, -1.65, k)
        p.armRx = lerp(-0.95, -1.78, k)
        p.armLz = lerp(0.22, -0.58, k)
        p.armRz = lerp(-0.22, 0.12, k)
        p.elbL = lerp(-0.35, -0.15, k)
        p.elbR = lerp(-0.35, -0.95, k)
        p.headX = 0.34
        p.headY = 0.55 * k
        p.bob = -0.1
      } else if (cy < 2.48) {
        const k = smooth((cy - 2.0) / 0.32)
        p.lean = lerp(0.36, 0.1, k)
        p.twist = lerp(-0.78, 0.95, k)
        p.sway = lerp(-0.08, 0.14, k)
        p.kneeL = lerp(0.38, 0.12, k)
        p.kneeR = lerp(0.22, 0.55, k)
        p.hipL = 0.1
        p.hipR = 0.26
        p.armLx = lerp(-1.65, -2.05, k)
        p.armRx = lerp(-1.78, -2.15, k)
        p.armLz = lerp(-0.58, 0.65, k)
        p.armRz = lerp(0.12, 0.85, k)
        p.elbL = -0.65
        p.elbR = -0.45
        p.headX = lerp(0.34, -0.22, k)
        p.headY = lerp(0.55, -0.65, k)
        p.bob = lerp(-0.1, 0.04, k)
      } else if (cy < 3.5) {
        // manos arriba en incredulidad mirando hacia donde volo la bola
        const k = smooth((cy - 2.48) / 0.4)
        const wobble = Math.sin((cy - 2.48) * 9) * 0.06
        p.lean = lerp(0.1, -0.14, k)
        p.twist = lerp(0.95, 0.2, k)
        p.sway = wobble
        p.armLx = lerp(-2.05, -2.55, k) + wobble
        p.armRx = lerp(-2.15, -2.55, k) - wobble
        p.armLz = lerp(0.65, -0.58, k)
        p.armRz = lerp(0.85, 0.58, k)
        p.elbL = lerp(-0.65, -1.35, k)
        p.elbR = lerp(-0.45, -1.35, k)
        p.headX = -0.18
        p.headY = lerp(-0.65, 0.15, k) + Math.sin((cy - 2.48) * 7) * 0.2
        p.kneeL = 0.2
        p.kneeR = 0.2
        p.bob = -0.05
      } else {
        // frustracion: hombros caidos, negando con la cabeza y sacudiendo el brazo
        const ft = cy - 3.5
        const shake = Math.sin(ft * 14) * 0.36
        const bounce = Math.abs(Math.sin(ft * 8)) * 0.07
        p.lean = 0.28 + Math.sin(ft * 8) * 0.06
        p.sway = Math.sin(ft * 5) * 0.09
        p.twist = Math.sin(ft * 4) * 0.14
        p.armLx = -1.1 + Math.sin(ft * 10) * 0.18
        p.armRx = -0.6 + Math.sin(ft * 10) * 0.28
        p.armLz = -0.62
        p.armRz = 0.75
        p.elbL = -1.45
        p.elbR = -0.75
        p.headX = 0.25
        p.headY = shake
        p.headZ = shake * 0.28
        p.kneeL = 0.26
        p.kneeR = 0.26
        p.bob = -0.08 + bounce
      }
      return p
    }

    case 'hip-hop': {
      const w = t * Math.PI * 2
      const groove = Math.sin(w)
      const beat = Math.abs(Math.sin(w))
      const half = Math.sin(w * 0.5)
      p.bob = -0.12 * beat
      p.lean = 0.14 + Math.sin(w * 2) * 0.06
      p.sway = groove * 0.14
      p.twist = half * 0.34
      p.kneeL = 0.22 + beat * 0.24
      p.kneeR = 0.22 + (1 - beat) * 0.18
      p.hipL = Math.max(0, groove) * 0.36
      p.hipR = Math.max(0, -groove) * 0.36
      p.hipLz = -0.08
      p.hipRz = 0.08
      p.armLx = -1.1 + Math.sin(w + 0.6) * 0.75
      p.armRx = -1.1 - Math.sin(w + 0.6) * 0.75
      p.armLz = -0.42 - half * 0.28
      p.armRz = 0.42 - half * 0.28
      p.elbL = -1.1 + groove * 0.45
      p.elbR = -1.1 - groove * 0.45
      p.headX = 0.12 + beat * 0.16
      p.headY = -half * 0.26
      p.headZ = groove * 0.14
      return p
    }

    case 'salsa': {
      const w = (t / 1.8) * TAU
      const s = Math.sin(w)
      const c = Math.cos(w)
      const double = Math.sin(w * 2)
      p.bob = Math.abs(s) * 0.08
      p.sway = s * 0.2
      p.twist = c * 0.38
      p.lean = 0.06 + Math.sin(w * 2) * 0.04
      p.hipL = s * 0.46
      p.hipR = -s * 0.46
      p.kneeL = 0.12 + Math.max(0, -s) * 0.42
      p.kneeR = 0.12 + Math.max(0, s) * 0.42
      p.hipLz = -0.06 - s * 0.08
      p.hipRz = 0.06 - s * 0.08
      p.armLx = -0.95 + c * 0.38
      p.armRx = -0.95 - c * 0.38
      p.armLz = -0.58 + double * 0.18
      p.armRz = 0.58 + double * 0.18
      p.elbL = -1.2 + s * 0.28
      p.elbR = -1.2 - s * 0.28
      p.headY = -c * 0.22
      p.headZ = -s * 0.12
      return p
    }

    case 'breakdance': {
      const cy = t % 2.4
      if (cy < 1.2) {
        // toprock energico
        const w = cy * TAU * 2
        const s = Math.sin(w)
        p.bob = Math.abs(s) * 0.16
        p.twist = s * 0.48
        p.lean = -0.08 + Math.cos(w) * 0.1
        p.hipL = s * 0.68
        p.hipR = -s * 0.68
        p.hipLz = s * 0.24
        p.hipRz = s * 0.24
        p.kneeL = Math.max(0, s) * 0.72
        p.kneeR = Math.max(0, -s) * 0.72
        p.armLx = -0.75 - Math.cos(w) * 0.6
        p.armRx = -0.75 + Math.cos(w) * 0.6
        p.armLz = -0.85
        p.armRz = 0.85
        p.elbL = -0.7
        p.elbR = -0.7
        p.headY = -s * 0.35
      } else {
        // freeze / flare drop
        const k = smooth((cy - 1.2) / 0.22) * (1 - smooth((cy - 2.18) / 0.22))
        const spin = Math.sin((cy - 1.2) * Math.PI * 3) * 0.24
        p.bob = lerp(0, -0.58, k)
        p.lean = lerp(0, 0.58, k)
        p.sway = lerp(0, 0.48 + spin * 0.4, k)
        p.twist = lerp(0, 0.95 + spin, k)
        p.hipL = lerp(0, 1.05, k)
        p.hipR = lerp(0, -0.45, k)
        p.hipLz = lerp(0, -0.55, k)
        p.hipRz = lerp(0, 0.65, k)
        p.kneeL = lerp(0.1, 1.25, k)
        p.kneeR = lerp(0.1, 0.35, k)
        p.armLx = lerp(-0.5, -2.25, k)
        p.armRx = lerp(-0.5, -0.15, k)
        p.armLz = lerp(-0.6, -1.35, k)
        p.armRz = lerp(0.6, 1.65, k)
        p.elbL = -0.4
        p.elbR = -0.2
        p.headZ = -0.42 * k
        p.headY = -0.5 * k
      }
      return p
    }

    case 'macarena': {
      // 8 pasos clasicos de la Macarena en bucle de 4s
      const cy = (t % 4.0) / 0.5
      const idx = Math.floor(cy)
      const f = smooth(Math.min(1, (cy - idx) * 2.5))
      const hipWiggle = Math.sin(t * TAU * 2) * 0.14
      p.sway = hipWiggle
      p.bob = -Math.abs(hipWiggle) * 0.25
      p.kneeL = 0.08 + Math.max(0, hipWiggle) * 0.6
      p.kneeR = 0.08 + Math.max(0, -hipWiggle) * 0.6
      p.hipLz = -hipWiggle * 0.6
      p.hipRz = -hipWiggle * 0.6
      if (idx === 0) {
        p.armRx = lerp(-0.2, -1.5, f)
        p.armLx = -0.2
      } else if (idx === 1) {
        p.armRx = -1.5
        p.armLx = lerp(-0.2, -1.5, f)
      } else if (idx === 2) {
        p.armRx = -1.5
        p.armLx = -1.5
        p.elbR = lerp(-0.2, -0.45, f)
      } else if (idx === 3) {
        p.armRx = -1.5
        p.armLx = -1.5
        p.elbR = -0.45
        p.elbL = lerp(-0.2, -0.45, f)
      } else if (idx === 4) {
        p.armRx = lerp(-1.5, -1.15, f)
        p.armRz = lerp(0.1, -0.65, f)
        p.elbR = -1.3
        p.armLx = -1.5
      } else if (idx === 5) {
        p.armRx = -1.15
        p.armRz = -0.65
        p.elbR = -1.3
        p.armLx = lerp(-1.5, -1.15, f)
        p.armLz = lerp(-0.1, 0.65, f)
        p.elbL = -1.3
      } else if (idx === 6) {
        p.armRx = lerp(-1.15, -2.5, f)
        p.armRz = lerp(-0.65, 0.35, f)
        p.elbR = -1.6
        p.armLx = lerp(-1.15, -2.5, f)
        p.armLz = lerp(0.65, -0.35, f)
        p.elbL = -1.6
      } else {
        // manos en la cadera + meneo
        p.armRx = -0.35
        p.armLx = -0.35
        p.armRz = 0.62
        p.armLz = -0.62
        p.elbR = -1.15
        p.elbL = -1.15
        p.twist = Math.sin(cy * Math.PI * 2) * 0.45
        p.sway = Math.sin(cy * Math.PI * 2) * 0.25
        p.bob = Math.abs(Math.sin(cy * Math.PI)) * 0.14
      }
      return p
    }

    case 'floss': {
      const w = (t / 0.72) * TAU
      const s = Math.sin(w)
      const back = Math.cos(w) > 0 ? 0.32 : -0.32
      p.sway = -s * 0.24
      p.twist = s * 0.22
      p.bob = -Math.abs(s) * 0.08
      p.hipLz = s * 0.24
      p.hipRz = s * 0.24
      p.kneeL = 0.1 + Math.abs(s) * 0.16
      p.kneeR = 0.1 + Math.abs(s) * 0.16
      p.armLx = -0.35 + back
      p.armRx = -0.35 - back
      p.armLz = s * 0.92 - 0.15
      p.armRz = s * 0.92 + 0.15
      p.elbL = -0.18
      p.elbR = -0.18
      p.headZ = s * 0.12
      p.headY = -s * 0.14
      return p
    }

    case 'robot': {
      const st = snapStep((t % 2.4) / 2.4, 8)
      const a = st * TAU
      const q = Math.round(st * 8) % 4
      p.armLx = q === 0 ? -1.5 : q === 1 ? -1.5 : q === 2 ? -0.4 : -2.2
      p.armRx = q === 0 ? -0.4 : q === 1 ? -2.1 : q === 2 ? -1.5 : -0.2
      p.armLz = q === 1 ? -0.8 : -0.15
      p.armRz = q === 2 ? 0.8 : 0.15
      p.elbL = q === 0 || q === 2 ? -1.5 : -0.25
      p.elbR = q === 1 || q === 3 ? -1.5 : -0.25
      p.twist = Math.sin(a) * 0.42
      p.headY = Math.cos(a) * 0.52
      p.headZ = (q % 2 ? 1 : -1) * 0.16
      p.kneeL = q === 0 ? 0.25 : 0.04
      p.kneeR = q === 2 ? 0.25 : 0.04
      p.bob = (q % 2 ? -0.06 : 0.02)
      return p
    }

    case 'disco': {
      const w = (t / 1.6) * TAU
      const s = Math.sin(w)
      const beat = Math.abs(Math.sin(w * 2))
      const rightUp = s >= 0
      p.bob = -0.12 * beat
      p.sway = s * 0.18
      p.twist = s * 0.35
      p.lean = -0.06
      p.kneeL = 0.1 + beat * 0.28
      p.kneeR = 0.1 + beat * 0.28
      if (rightUp) {
        p.armRx = -2.45
        p.armRz = 0.65
        p.elbR = -0.15
        p.armLx = -0.55
        p.armLz = -0.55
        p.elbL = -1.1
        p.headY = -0.26
        p.headX = -0.18
      } else {
        p.armLx = -2.45
        p.armLz = -0.65
        p.elbL = -0.15
        p.armRx = -0.55
        p.armRz = 0.55
        p.elbR = -1.1
        p.headY = 0.26
        p.headX = -0.18
      }
      return p
    }

    case 'shuffle': {
      const w = (t / 1.1) * TAU * 2
      const s = Math.sin(w)
      const c = Math.cos(w)
      p.bob = Math.abs(s) * 0.14
      p.lean = 0.16
      p.twist = c * 0.28
      p.sway = s * 0.1
      p.hipL = s * 0.85
      p.hipR = -s * 0.85
      p.kneeL = Math.max(0, -c) * 0.95 + 0.1
      p.kneeR = Math.max(0, c) * 0.95 + 0.1
      p.armLx = -0.85 - s * 0.58
      p.armRx = -0.85 + s * 0.58
      p.armLz = -0.28
      p.armRz = 0.28
      p.elbL = -1.25
      p.elbR = -1.25
      p.headX = -0.08
      return p
    }

    case 'victory': {
      const w = (t / 1.5) * TAU * 2
      const hop = Math.abs(Math.sin(w * 0.5))
      const pump = Math.sin(w)
      p.bob = hop * 0.28
      p.lean = -0.12
      p.armLx = -2.65 + pump * 0.22
      p.armRx = -2.65 - pump * 0.22
      p.armLz = -0.45 - Math.abs(pump) * 0.15
      p.armRz = 0.45 + Math.abs(pump) * 0.15
      p.elbL = -0.55 - pump * 0.35
      p.elbR = -0.55 + pump * 0.35
      p.kneeL = hop * 0.35
      p.kneeR = hop * 0.35
      p.hipL = hop * 0.18
      p.hipR = hop * 0.18
      p.headX = -0.2
      return p
    }

    case 'wave': {
      const w = t * 7.5
      p.sway = Math.sin(t * 2.4) * 0.08
      p.lean = 0.04
      p.armRx = -2.55
      p.armRz = 0.72 + Math.sin(w) * 0.42
      p.elbR = -0.35 - Math.abs(Math.sin(w)) * 0.25
      p.armLx = Math.sin(t * 2.4) * 0.12
      p.armLz = -0.22
      p.elbL = -0.35
      p.headZ = -0.12 + Math.sin(t * 2.4) * 0.08
      p.headY = Math.sin(t * 2.4) * 0.14
      return p
    }

    case 'shrug': {
      const w = Math.sin(t * 3.0)
      const lift = smooth((w + 1) * 0.5)
      p.lean = -0.05
      p.sway = Math.sin(t * 1.6) * 0.06
      p.armLx = -0.85 * lift - 0.18
      p.armRx = -0.85 * lift - 0.18
      p.armLz = -0.58 - lift * 0.45
      p.armRz = 0.58 + lift * 0.45
      p.elbL = -1.15 * lift - 0.2
      p.elbR = -1.15 * lift - 0.2
      p.headZ = 0.24 * Math.sin(t * 1.6)
      p.headX = -0.06
      return p
    }
  }
}

/** Pose relajada sentada para bancos interactivos (funciona en R6, Classic y Minecraft) */
export function evaluateSitPose(t: number): AnimPose {
  const breath = Math.sin(t * 1.45)
  const glance = Math.sin(t * 0.42)
  const tilt = Math.sin(t * 0.27 + 1.1)
  return {
    // Muslos horizontales hacia +Z y rodillas dobladas hacia abajo
    hipL: 1.48,
    hipR: 1.46,
    hipLz: 0,
    hipRz: 0,
    kneeL: 1.42,
    kneeR: 1.4,
    // Brazos relajados apoyados en los muslos
    armLx: -0.78 + breath * 0.02,
    armRx: -0.76 + breath * 0.02,
    armLz: -0.18,
    armRz: 0.18,
    elbL: -0.74,
    elbR: -0.72,
    lean: -0.06 + breath * 0.015,
    sway: tilt * 0.018,
    twist: glance * 0.025,
    // Mirada serena hacia la pradera y los petalos
    headX: -0.05 + breath * 0.025,
    headY: glance * 0.28,
    headZ: tilt * 0.05,
    bob: 0.02 + breath * 0.014,
  }
}

