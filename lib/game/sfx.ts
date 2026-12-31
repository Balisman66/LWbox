// Efectos de sonido sintetizados con Web Audio (sin archivos externos)
let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    try {
      ctx = new Ctor()
    } catch {
      return null
    }
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number, endFreq?: number) {
  const ac = audio()
  if (!ac) return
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
}

export function unlockAudio() {
  audio()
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
    default:
      break
  }
}
