'use client'

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react'
import {
  Bot,
  Disc3,
  ExternalLink,
  Flag,
  Footprints,
  Hand,
  HelpCircle,
  Music,
  Play,
  Sparkles,
  Square,
  Trophy,
  Wind,
  X,
  Zap,
} from 'lucide-react'
import { ANIMATIONS, type AnimId, type AnimationDef } from '@/lib/game/animations'
import { playSfx } from '@/lib/game/sfx'

function AnimIcon({ id, className }: { id: AnimId; className?: string }) {
  const cls = className ?? 'h-4 w-4'
  switch (id) {
    case 'bad-golf':
      return <Flag className={cls} aria-hidden />
    case 'hip-hop':
      return <Music className={cls} aria-hidden />
    case 'salsa':
      return <Sparkles className={cls} aria-hidden />
    case 'breakdance':
      return <Zap className={cls} aria-hidden />
    case 'macarena':
      return <Hand className={cls} aria-hidden />
    case 'floss':
      return <Wind className={cls} aria-hidden />
    case 'robot':
      return <Bot className={cls} aria-hidden />
    case 'disco':
      return <Disc3 className={cls} aria-hidden />
    case 'shuffle':
      return <Footprints className={cls} aria-hidden />
    case 'victory':
      return <Trophy className={cls} aria-hidden />
    case 'wave':
      return <Hand className={cls} aria-hidden />
    case 'shrug':
      return <HelpCircle className={cls} aria-hidden />
  }
}

const COUNT = ANIMATIONS.length
const STEP_RAD = (Math.PI * 2) / COUNT
const STEP_DEG = 360 / COUNT

function normalizeIndex(angleRad: number): number {
  const raw = Math.round(-angleRad / STEP_RAD)
  return ((raw % COUNT) + COUNT) % COUNT
}

function shortestDeltaAngle(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return d
}

export function AnimationWheel({
  activeAnim,
  onSelect,
  onStop,
  onClose,
}: {
  activeAnim: AnimId | null
  onSelect: (id: AnimId) => void
  onStop: () => void
  onClose: () => void
}) {
  const initialIndex = Math.max(
    0,
    activeAnim ? ANIMATIONS.findIndex((a) => a.id === activeAnim) : 0,
  )

  const wheelRef = useRef<HTMLDivElement>(null)
  const angleRef = useRef(-initialIndex * STEP_RAD)
  const targetAngleRef = useRef<number | null>(null)
  const velRef = useRef(0)
  const dragRef = useRef<{
    active: boolean
    pointerId: number
    lastAngle: number
    lastTime: number
    moved: boolean
  }>({ active: false, pointerId: -1, lastAngle: 0, lastTime: 0, moved: false })

  const [renderAngle, setRenderAngle] = useState(angleRef.current)
  const [selectedIndex, setSelectedIndex] = useState(initialIndex)
  const selectedIndexRef = useRef(initialIndex)
  const rafRef = useRef<number | null>(null)

  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect

  const selectSlot = useCallback((idx: number, triggerPlay: boolean) => {
    if (idx === selectedIndexRef.current && !triggerPlay) return
    const changed = idx !== selectedIndexRef.current
    selectedIndexRef.current = idx
    setSelectedIndex(idx)
    if (changed) playSfx('wheel')
    if (triggerPlay && (changed || !activeAnim)) {
      onSelectRef.current(ANIMATIONS[idx].id)
    }
  }, [activeAnim])

  // Auto-seleccionar el item que cae bajo la muesca superior (12 en punto)
  const syncIndexFromAngle = useCallback((ang: number, triggerPlay: boolean) => {
    const idx = normalizeIndex(ang)
    if (idx !== selectedIndexRef.current) {
      selectedIndexRef.current = idx
      setSelectedIndex(idx)
      playSfx('wheel')
      if (triggerPlay) {
        onSelectRef.current(ANIMATIONS[idx].id)
      }
    }
  }, [])

  // Bucle de fisica suave: inercia iOS + encaje magnetico al indice mas cercano
  useEffect(() => {
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      let dirty = false

      if (!dragRef.current.active) {
        if (targetAngleRef.current !== null) {
          const diff = targetAngleRef.current - angleRef.current
          if (Math.abs(diff) < 0.002) {
            angleRef.current = targetAngleRef.current
            targetAngleRef.current = null
          } else {
            angleRef.current += diff * (1 - Math.exp(-dt * 12))
          }
          syncIndexFromAngle(angleRef.current, true)
          dirty = true
        } else if (Math.abs(velRef.current) > 0.04) {
          angleRef.current += velRef.current * dt
          velRef.current *= Math.exp(-dt * 5.2)
          syncIndexFromAngle(angleRef.current, true)
          dirty = true
        } else {
          const snapIdx = Math.round(-angleRef.current / STEP_RAD)
          const snapAngle = -snapIdx * STEP_RAD
          const diff = snapAngle - angleRef.current
          if (Math.abs(diff) > 0.0015) {
            angleRef.current += diff * (1 - Math.exp(-dt * 14))
            syncIndexFromAngle(angleRef.current, true)
            dirty = true
          } else if (Math.abs(diff) > 0) {
            angleRef.current = snapAngle
            syncIndexFromAngle(angleRef.current, true)
            dirty = true
          }
        }
      }

      if (dirty) setRenderAngle(angleRef.current)
      rafRef.current = window.requestAnimationFrame(tick)
    }
    rafRef.current = window.requestAnimationFrame(tick)
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current)
    }
  }, [syncIndexFromAngle])

  // Atajos de teclado: flechas giran el dial, espacio/enter alterna reproducir/detener, Escape cierra
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        velRef.current = 0
        const nextAngle = -(Math.round(-angleRef.current / STEP_RAD) + 1) * STEP_RAD
        targetAngleRef.current = nextAngle
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        velRef.current = 0
        const nextAngle = -(Math.round(-angleRef.current / STEP_RAD) - 1) * STEP_RAD
        targetAngleRef.current = nextAngle
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const getPointerAngle = (clientX: number, clientY: number) => {
    const el = wheelRef.current
    if (!el) return 0
    const r = el.getBoundingClientRect()
    return Math.atan2(clientY - (r.top + r.height / 2), clientX - (r.left + r.width / 2))
  }

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation()
    targetAngleRef.current = null
    velRef.current = 0
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      lastAngle: getPointerAngle(e.clientX, e.clientY),
      lastTime: performance.now(),
      moved: false,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation()
    const d = dragRef.current
    if (!d.active || d.pointerId !== e.pointerId) return
    const now = performance.now()
    const ang = getPointerAngle(e.clientX, e.clientY)
    const delta = shortestDeltaAngle(d.lastAngle, ang)
    const dt = Math.max(0.004, (now - d.lastTime) / 1000)
    if (Math.abs(delta) > 0.004) d.moved = true
    angleRef.current += delta
    velRef.current = velRef.current * 0.35 + (delta / dt) * 0.65
    d.lastAngle = ang
    d.lastTime = now
    syncIndexFromAngle(angleRef.current, true)
    setRenderAngle(angleRef.current)
  }

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation()
    const d = dragRef.current
    if (d.pointerId !== e.pointerId) return
    d.active = false
    d.pointerId = -1
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    // Si fue toque corto sin giro, mantener suavemente el indice actual
    if (!d.moved) {
      velRef.current = 0
    } else {
      velRef.current = Math.max(-14, Math.min(14, velRef.current))
    }
  }

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    e.stopPropagation()
    targetAngleRef.current = null
    velRef.current = 0
    const dir = Math.sign(e.deltaY || e.deltaX)
    if (dir === 0) return
    angleRef.current -= dir * STEP_RAD * 0.72
    velRef.current = -dir * 1.4
    syncIndexFromAngle(angleRef.current, true)
    setRenderAngle(angleRef.current)
  }

  const spinToItem = (idx: number) => {
    const current = angleRef.current
    const targetMod = -idx * STEP_RAD
    const diff = shortestDeltaAngle(current, targetMod)
    velRef.current = 0
    targetAngleRef.current = current + diff
    selectSlot(idx, true)
  }

  const currentAnim: AnimationDef = ANIMATIONS[selectedIndex] ?? ANIMATIONS[0]
  const isPlayingCurrent = activeAnim === currentAnim.id
  const angleDeg = (renderAngle * 180) / Math.PI

  // 24 muescas radiales estilo selector iOS / corona de reloj
  const ticks = Array.from({ length: 24 }, (_, i) => i * 15)

  return (
    <div
      className="pointer-events-auto relative z-30 mt-1.5 flex flex-col items-center gap-2 short:mt-1 short:gap-1"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      role="dialog"
      aria-label="Selector circular de animaciones Mixamo"
    >
      {/* Dial circular estilo cristal esmerilado iOS */}
      <div
        ref={wheelRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className="relative flex h-[272px] w-[272px] touch-none select-none items-center justify-center rounded-full border border-white/80 bg-white/75 shadow-[0_22px_55px_rgba(15,23,42,0.28),inset_0_1px_1px_rgba(255,255,255,0.95)] backdrop-blur-2xl sm:h-[296px] sm:w-[296px] short:h-[220px] short:w-[220px]"
      >
        {/* Anillo interior decorativo y muescas tipo iOS */}
        <div className="pointer-events-none absolute inset-3 rounded-full border border-slate-900/8 bg-gradient-to-b from-white/55 to-slate-100/35" />
        <div className="pointer-events-none absolute inset-1.5 rounded-full">
          {ticks.map((deg) => (
            <span
              key={deg}
              className="absolute inset-0 flex justify-center"
              style={{ transform: `rotate(${deg + angleDeg * 0.4}deg)` }}
            >
              <span
                className={`mt-0.5 rounded-full ${
                  deg % 30 === 0 ? 'h-2 w-[2px] bg-slate-900/20' : 'h-1 w-[1px] bg-slate-900/12'
                }`}
              />
            </span>
          ))}
        </div>

        {/* Muesca superior fija (12 en punto): lente autoselectora iOS */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-2.5 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center"
        >
          <span
            className="h-2.5 w-2.5 rounded-full border-2 border-white shadow-md transition-colors duration-200"
            style={{ backgroundColor: currentAnim.accent }}
          />
          <span className="mt-0.5 h-1.5 w-[2px] rounded-full bg-slate-900/35" />
        </div>

        {/* Anillo de iconos de animacion (gira con el dedo o la rueda) */}
        <div className="absolute inset-0">
          {ANIMATIONS.map((anim, idx) => {
            const thetaDeg = idx * STEP_DEG + angleDeg
            const thetaRad = (thetaDeg * Math.PI) / 180
            // 1 = arriba (12 en punto), -1 = abajo (6 en punto)
            const focus = (Math.cos(thetaRad) + 1) / 2
            const isSelected = idx === selectedIndex
            const isPlaying = activeAnim === anim.id
            const scale = isSelected ? 1.18 : 0.78 + focus * 0.22
            const opacity = isSelected ? 1 : 0.48 + focus * 0.44

            // Radio en % del diametro (funciona en cualquier tamano responsive)
            const rx = Math.sin(thetaRad) * 38.5
            const ry = -Math.cos(thetaRad) * 38.5

            return (
              <button
                key={anim.id}
                type="button"
                title={`${anim.name} (${anim.category})`}
                onPointerDown={(e) => {
                  // Permitir arrastrar desde cualquier boton sin bloquear el gesto del dial
                  if (Math.abs(velRef.current) > 0.3) e.stopPropagation()
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  if (dragRef.current.moved) return
                  spinToItem(idx)
                }}
                aria-pressed={isPlaying}
                className={`absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border shadow-md transition-[background-color,border-color,color,box-shadow] duration-150 short:h-9 short:w-9 ${
                  isSelected
                    ? 'z-10 border-white text-white shadow-lg ring-2 ring-white/90'
                    : isPlaying
                      ? 'border-sky-400/80 bg-white text-slate-900'
                      : 'border-white/90 bg-white/90 text-slate-700 hover:bg-white'
                }`}
                style={{
                  left: `${50 + rx}%`,
                  top: `${50 + ry}%`,
                  transform: `translate(-50%, -50%) scale(${scale.toFixed(3)})`,
                  opacity,
                  backgroundColor: isSelected ? anim.accent : undefined,
                }}
              >
                <AnimIcon id={anim.id} className="h-4 w-4 short:h-3.5 short:w-3.5" />
              </button>
            )
          })}
        </div>

        {/* Nucleo central iOS: nombre seleccionado + Play/Stop */}
        <div className="relative z-10 flex h-[112px] w-[112px] flex-col items-center justify-center rounded-full border border-white/90 bg-white/95 p-2 text-center shadow-[0_10px_28px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,1)] sm:h-[122px] sm:w-[122px] short:h-[92px] short:w-[92px]">
          <span
            className="text-[9px] font-extrabold uppercase tracking-[0.14em] short:text-[8px]"
            style={{ color: currentAnim.accent }}
          >
            {currentAnim.category}
          </span>
          <span className="mt-0.5 line-clamp-1 font-display text-[14px] font-extrabold leading-tight text-slate-900 sm:text-[15px] short:text-[11px]">
            {currentAnim.name}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              if (isPlayingCurrent) {
                onStop()
              } else {
                onSelect(currentAnim.id)
              }
            }}
            className={`mt-2 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-sm transition active:scale-95 short:mt-1 short:px-2 short:py-0.5 short:text-[9px] ${
              isPlayingCurrent ? 'bg-slate-900 hover:bg-slate-800' : 'hover:brightness-105'
            }`}
            style={isPlayingCurrent ? undefined : { backgroundColor: currentAnim.accent }}
          >
            {isPlayingCurrent ? (
              <>
                <Square className="h-2.5 w-2.5 fill-current" aria-hidden />
                Stop
              </>
            ) : (
              <>
                <Play className="h-2.5 w-2.5 fill-current" aria-hidden />
                Play
              </>
            )}
          </button>
        </div>

        {/* Boton cerrar discreto arriba-derecha del dial */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onClose()
          }}
          aria-label="Cerrar selector de animaciones"
          className="absolute -right-1 -top-1 z-20 flex h-7 w-7 items-center justify-center rounded-full border border-white/90 bg-white/95 text-slate-500 shadow-md transition hover:scale-105 hover:text-slate-900 short:h-6 short:w-6"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>

      {/* Etiqueta minimalista estilo iOS con enlace directo a Mixamo */}
      <div className="flex items-center gap-2 rounded-full border border-white/80 bg-white/80 px-3 py-1 text-[10px] font-bold text-slate-700 shadow-md backdrop-blur-xl short:py-0.5 short:text-[9px]">
        <span className="text-slate-500">Gira para elegir</span>
        <span className="h-3 w-px bg-slate-900/15" aria-hidden />
        <a
          href="https://www.mixamo.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-extrabold text-sky-600 transition hover:text-sky-700"
        >
          Mixamo
          <ExternalLink className="h-2.5 w-2.5" aria-hidden />
        </a>
      </div>
    </div>
  )
}
