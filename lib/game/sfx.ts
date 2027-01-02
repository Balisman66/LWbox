// Efectos de sonido sintetizados con Web Audio (sin archivos externos)
// Recuperacion automatica ante estados suspended, interrupted o closed (iOS Safari / movil / escritorio).
let ctx: AudioContext | null = null
let silentUnlocked = false
let listenersInstalled = false

function setPlaybackAudioSession() {
  try {
    const nav = navigator as unknown as { audioSession?: { type?: string } }
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback'
    }
  } catch {
    // No soportado en todos los navegadores
  }
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (ctx && ctx.state === 'closed') {
    ctx = null
    silentUnlocked = false
  }
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    try {
      ctx = new Ctor()
    } catch {
      return null
    }
  }
  return ctx
}

function kickSilentBuffer(ac: AudioContext) {
  if (silentUnlocked) return
  try {
    const buf = ac.createBuffer(1, 1, ac.sampleRate || 22050)
    const src = ac.createBufferSource()
    src.buffer = buf
    src.connect(ac.destination)
    src.start(0)
    silentUnlocked = true
  } catch {
    // Intentar nuevamente en el siguiente gesto del usuario
  }
}

function ensureAudio(): AudioContext | null {
  installAutoUnlockListeners()
  setPlaybackAudioSession()
  const ac = getContext()
  if (!ac) return null
  if (ac.state === 'suspended' || (ac.state as string) === 'interrupted') {
    try {
      void ac.resume().then(() => kickSilentBuffer(ac)).catch(() => {})
    } catch {
      // Silenciar rechazo fuera de gesto
    }
  } else if (ac.state === 'running') {
    kickSilentBuffer(ac)
  }
  return ac
}

function installAutoUnlockListeners() {
  if (listenersInstalled || typeof window === 'undefined') return
  listenersInstalled = true

  const wake = () => {
    setPlaybackAudioSession()
    const ac = getContext()
    if (!ac) return
    if (ac.state === 'suspended' || (ac.state as string) === 'interrupted') {
      try {
        void ac.resume().then(() => kickSilentBuffer(ac)).catch(() => {})
      } catch {}
    } else if (ac.state === 'running') {
      kickSilentBuffer(ac)
    }
  }

  window.addEventListener('pointerdown', wake, { passive: true, capture: true })
  window.addEventListener('touchstart', wake, { passive: true, capture: true })
  window.addEventListener('touchend', wake, { passive: true, capture: true })
  window.addEventListener('keydown', wake, { passive: true, capture: true })
  window.addEventListener('focus', wake, { passive: true })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) wake()
  })
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number, endFreq?: number) {
  const ac = ensureAudio()
  if (!ac || ac.state === 'closed') return

  const play = () => {
    try {
      const t0 = ac.currentTime + start
      const osc = ac.createOscillator()
      const amp = ac.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, t0)
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + dur)
      amp.gain.setValueAtTime(0.0001, t0)
      amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012)
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
      osc.connect(amp).connect(ac.destination)
      osc.start(t0)
      osc.stop(t0 + dur + 0.03)
    } catch {
      // Nunca interrumpir el juego si Web Audio falla momentaneamente
    }
  }

  if (ac.state === 'running') {
    play()
  } else {
    void ac
      .resume()
      .then(() => {
        kickSilentBuffer(ac)
        if (ac.state === 'running') play()
      })
      .catch(() => {})
  }
}

export function unlockAudio() {
  ensureAudio()
}

export function playSfx(name: string) {
  switch (name) {
    case 'jump':
      tone(300, 0, 0.16, 'triangle', 0.16, 560)
      break
    case 'coin':
      tone(988, 0, 0.07, 'square', 0.07)
      tone(1319, 0.07, 0.12, 'square', 0.07)
      break
    case 'magnet':
      tone(360, 0, 0.16, 'sine', 0.07, 1180)
      break
    case 'pad':
      tone(180, 0, 0.3, 'sawtooth', 0.12, 920)
      break
    case 'cp':
      tone(523, 0, 0.12, 'triangle', 0.14)
      tone(659, 0.1, 0.12, 'triangle', 0.14)
      tone(784, 0.2, 0.2, 'triangle', 0.14)
      break
    case 'die':
      tone(420, 0, 0.32, 'sawtooth', 0.11, 90)
      break
    case 'break':
      tone(240, 0, 0.09, 'square', 0.1, 90)
      tone(170, 0.06, 0.14, 'triangle', 0.12, 60)
      tone(520, 0.02, 0.06, 'square', 0.05, 180)
      break
    case 'land':
      tone(130, 0, 0.09, 'sine', 0.12, 60)
      break
    case 'win':
      tone(523, 0, 0.16, 'triangle', 0.16)
      tone(659, 0.14, 0.16, 'triangle', 0.16)
      tone(784, 0.28, 0.16, 'triangle', 0.16)
      tone(1047, 0.42, 0.45, 'triangle', 0.18)
      break
    case 'pistol':
      tone(220, 0, 0.08, 'sawtooth', 0.16, 55)
      tone(880, 0, 0.04, 'square', 0.06, 200)
      break
    case 'smg':
      tone(280, 0, 0.055, 'sawtooth', 0.12, 85)
      tone(980, 0, 0.03, 'square', 0.05, 320)
      break
    case 'rifle':
      tone(165, 0, 0.11, 'sawtooth', 0.19, 42)
      tone(620, 0, 0.05, 'square', 0.07, 140)
      break
    case 'laser':
      tone(1180, 0, 0.16, 'sine', 0.14, 180)
      tone(880, 0.01, 0.12, 'triangle', 0.08, 220)
      break
    case 'hitmarker':
      tone(1850, 0, 0.04, 'triangle', 0.12, 1200)
      break
    case 'headshot':
      tone(2200, 0, 0.05, 'square', 0.11, 1500)
      tone(1400, 0.04, 0.08, 'triangle', 0.12, 2400)
      break
    case 'kill':
      tone(660, 0, 0.09, 'triangle', 0.14)
      tone(990, 0.08, 0.16, 'triangle', 0.16)
      break
    case 'reload':
      tone(420, 0, 0.06, 'square', 0.06, 520)
      tone(640, 0.16, 0.07, 'square', 0.07, 820)
      break
    case 'buy':
      tone(784, 0, 0.08, 'triangle', 0.14)
      tone(1047, 0.07, 0.14, 'triangle', 0.15)
      tone(1319, 0.14, 0.2, 'triangle', 0.14)
      break
    case 'equip':
      tone(520, 0, 0.06, 'sine', 0.1, 760)
      break
    case 'wheel':
      tone(980, 0, 0.025, 'triangle', 0.045, 760)
      break
    case 'emote':
      tone(560, 0, 0.06, 'sine', 0.08, 840)
      break
    case 'splash':
      tone(240, 0, 0.14, 'sine', 0.045, 520)
      tone(520, 0.04, 0.18, 'triangle', 0.025, 190)
      break
    case 'chat-send':
      // Sonido tipo burbuja de envio iOS (swoosh + pop suave ascendente)
      tone(420, 0, 0.09, 'sine', 0.11, 1120)
      tone(880, 0.018, 0.075, 'sine', 0.055, 1740)
      tone(1160, 0.042, 0.065, 'triangle', 0.028, 1520)
      break
    default:
      break
  }
}
