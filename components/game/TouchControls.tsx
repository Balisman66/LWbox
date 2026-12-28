'use client'

import { useRef, useState } from 'react'
import type { GameEngine } from '@/lib/game/engine'

export function TouchControls({ engine }: { engine: GameEngine }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const activeId = useRef<number | null>(null)
  const baseRef = useRef<HTMLDivElement>(null)

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = baseRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    let dx = clientX - cx
    let dy = clientY - cy
    const max = r.width * 0.36
    const len = Math.hypot(dx, dy)
    if (len > max) {
      dx = (dx / len) * max
      dy = (dy / len) * max
    }
    setKnob({ x: dx, y: dy })
    const nx = dx / max
    const ny = dy / max
    const dead = 0.14
    engine.input.joyX = Math.abs(nx) < dead ? 0 : nx
    engine.input.joyY = Math.abs(ny) < dead ? 0 : -ny
  }

  const release = (e: React.PointerEvent) => {
    if (activeId.current !== e.pointerId) return
    activeId.current = null
    setKnob({ x: 0, y: 0 })
    engine.input.joyX = 0
    engine.input.joyY = 0
  }

  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between p-5 sm:p-7 short:p-3"
    >
      <div
        ref={baseRef}
        role="group"
        aria-label="Joystick de movimiento"
        className="pointer-events-auto relative h-32 w-32 rounded-full border-2 border-paper/40 bg-ink/25 shadow-inner backdrop-blur-sm touch-none short:h-28 short:w-28"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          activeId.current = e.pointerId
          e.currentTarget.setPointerCapture(e.pointerId)
          updateFromPointer(e.clientX, e.clientY)
        }}
        onPointerMove={(e) => {
          if (activeId.current === e.pointerId) updateFromPointer(e.clientX, e.clientY)
        }}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <span className="pointer-events-none absolute inset-3 rounded-full border border-paper/25" aria-hidden />
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 h-14 w-14 rounded-full border-2 border-paper/70 bg-paper/90 shadow-lg short:h-12 short:w-12"
          style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
        />
      </div>

      <div className="pointer-events-auto flex flex-col items-center gap-3 short:gap-2">
        <button
          type="button"
          aria-label="Desprender piezas"
          className="flex h-12 w-24 touch-none select-none items-center justify-center rounded-2xl border-2 border-paper/50 border-b-4 bg-purple font-display text-xs font-extrabold text-paper shadow-xl active:translate-y-0.5 active:border-b-2 short:h-9 short:w-20 short:text-[10px]"
          onPointerDown={(e) => {
            e.preventDefault()
            engine.breakApart()
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          PIEZAS
        </button>
        <button
          type="button"
          aria-label="Saltar"
          className="flex h-20 w-20 touch-none select-none items-center justify-center rounded-full border-2 border-paper/60 border-b-4 bg-gold font-display text-sm font-extrabold text-ink shadow-xl active:translate-y-0.5 active:border-b-2 short:h-16 short:w-16 short:text-xs"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            engine.input.jump = true
          }}
          onPointerUp={() => { engine.input.jump = false }}
          onPointerCancel={() => { engine.input.jump = false }}
          onContextMenu={(e) => e.preventDefault()}
        >
          SALTAR
        </button>
      </div>
    </div>
  )
}
