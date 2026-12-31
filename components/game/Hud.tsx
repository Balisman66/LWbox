'use client'

import { useEffect, useState } from 'react'
import { Apple, Flag, PersonStanding, Shield, ShoppingBag, Timer, Trophy } from 'lucide-react'
import { animationById, type AnimId } from '@/lib/game/animations'
import type { GameEngine, GameSnapshot } from '@/lib/game/engine'
import { AnimationWheel } from './AnimationWheel'
import { VerifiedBadge } from './OverheadTag'

export function fmtTime(t: number): string {
  const m = Math.floor(t / 60)
  const s = Math.floor(t % 60)
  const d = Math.floor((t * 10) % 10)
  return `${m}:${String(s).padStart(2, '0')}.${d}`
}

export function Hud({
  engine,
  faceUrl,
  isTouch,
  playerName = 'LegalPlayer',
  isAdmin = false,
  robux = 0,
  level = 1,
  exp = 0,
  expNeeded = 100,
  trophies = 0,
  immortal = false,
  onOpenShop,
  onOpenAdmin,
}: {
  engine: GameEngine
  faceUrl: string
  isTouch: boolean
  playerName?: string
  isAdmin?: boolean
  robux?: number
  level?: number
  exp?: number
  expNeeded?: number
  trophies?: number
  immortal?: boolean
  onOpenShop?: () => void
  onOpenAdmin?: () => void
}) {
  const [snap, setSnap] = useState<GameSnapshot>(() => engine.snapshot())
  const [animOpen, setAnimOpen] = useState(false)

  useEffect(() => {
    const id = window.setInterval(() => setSnap(engine.snapshot()), 100)
    return () => window.clearInterval(id)
  }, [engine])

  const expPct = Math.max(0, Math.min(100, Math.round((exp / Math.max(1, expNeeded)) * 100)))
  const activeAnimDef = animationById(snap.activeAnim)

  const handleSelectAnim = (id: AnimId) => {
    engine.playAnim(id)
    setSnap(engine.snapshot())
  }

  const handleStopAnim = () => {
    engine.stopAnim()
    setSnap(engine.snapshot())
  }

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3 sm:p-4 short:p-2">
        <div className="flex items-center gap-2.5 rounded-2xl border-2 border-ink/10 bg-paper/95 px-3 py-2 shadow-lg backdrop-blur-sm short:gap-2 short:px-2 short:py-1.5">
          <img
            src={faceUrl}
            alt={`Avatar de ${playerName}`}
            referrerPolicy="no-referrer"
            className="h-10 w-10 rounded-xl border-2 border-ink/10 bg-[#1a1a22] object-cover object-top short:h-7 short:w-7"
          />
          <div className="min-w-[120px] max-w-[165px] leading-tight sm:max-w-[225px]">
            <p className="flex items-center gap-1 font-display text-sm font-bold text-ink sm:text-base short:text-xs">
              <span className="truncate">{playerName}</span>
              {isAdmin && <VerifiedBadge className="h-4 w-4 short:h-3.5 short:w-3.5" />}
            </p>
            <div className="flex items-center gap-1.5">
              <span className="rounded bg-violet-600 px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-white">
                Lv.{level}
              </span>
              <span className="truncate text-[10px] font-bold text-ink/50 sm:text-[11px] short:text-[9px]">
                {isAdmin ? `Admin · ${snap.zone}` : snap.zone}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-ink/10" title={`EXP ${exp}/${expNeeded}`}>
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all duration-300"
                style={{ width: `${expPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5 short:gap-1">
          <div className="flex items-center gap-2 short:gap-1.5">
            {/* Boton blanco de animaciones Mixamo (a la izquierda de la barra blanca) */}
            <button
              type="button"
              onClick={() => setAnimOpen((v) => !v)}
              aria-haspopup="dialog"
              aria-expanded={animOpen}
              aria-label="Abrir animaciones y bailes Mixamo"
              title={activeAnimDef ? `Animación: ${activeAnimDef.name}` : 'Animaciones y bailes'}
              className={`pointer-events-auto relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 bg-paper/95 text-ink shadow-lg backdrop-blur-sm transition hover:scale-105 active:scale-95 short:h-9 short:w-9 ${
                animOpen || activeAnimDef
                  ? 'border-sky-400 ring-2 ring-sky-400/35'
                  : 'border-ink/10 hover:border-ink/25'
              }`}
            >
              <PersonStanding
                className="h-5 w-5 short:h-4 short:w-4"
                style={activeAnimDef ? { color: activeAnimDef.accent } : undefined}
                aria-hidden
              />
              {activeAnimDef && (
                <span
                  className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full border-2 border-paper shadow-sm"
                  style={{ backgroundColor: activeAnimDef.accent }}
                  aria-hidden
                />
              )}
            </button>

            <div className="flex items-center gap-2.5 rounded-2xl border-2 border-ink/10 bg-paper/95 px-3 py-2 shadow-lg backdrop-blur-sm short:gap-2 short:px-2.5 short:py-1">
              {/* Persistent Robux Wallet Balance */}
              <button
                type="button"
                onClick={onOpenShop}
                title="Open Avatar Shop"
                className="pointer-events-auto flex items-center gap-1.5 rounded-xl bg-amber-400/25 px-2.5 py-0.5 font-display text-sm font-extrabold text-ink transition hover:bg-amber-400/40 sm:text-base short:text-xs"
              >
                <img src="/roblox/robux.png" alt="Robux" className="h-5 w-5 drop-shadow-sm short:h-4 short:w-4" />
                <span className="tabular-nums">{robux.toLocaleString()}</span>
              </button>
              <span className="h-5 w-px bg-ink/10 short:h-4" aria-hidden />
              <span
                className="flex items-center gap-1 font-display text-xs font-bold text-amber-600 sm:text-sm short:text-[11px]"
                title="Trophies won"
              >
                <Trophy className="h-3.5 w-3.5 short:h-3 short:w-3" aria-hidden />
                <span className="tabular-nums">{trophies}</span>
              </span>
              <span className="h-5 w-px bg-ink/10 short:h-4" aria-hidden />
              <span
                className="flex items-center gap-1 font-display text-xs font-bold text-rose-600 sm:text-sm short:text-[11px]"
                title="Apples collected (+15 EXP each)"
              >
                <Apple className="h-3.5 w-3.5 short:h-3 short:w-3" aria-hidden />
                {snap.coins}
                <span className="text-ink/35">/{snap.totalCoins}</span>
              </span>
              <span className="h-5 w-px bg-ink/10 short:h-4" aria-hidden />
              <span className="flex items-center gap-1 font-display text-xs font-bold tabular-nums text-ink sm:text-sm short:text-[11px]">
                <Timer className="h-3.5 w-3.5 text-ink/45 short:h-3 short:w-3" aria-hidden />
                {fmtTime(snap.time)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="pointer-events-auto inline-flex items-center gap-1 rounded-full border-2 border-sky-400/60 border-b-[3px] bg-slate-950 px-3 py-1 font-display text-xs font-extrabold uppercase tracking-wide text-sky-300 shadow transition hover:bg-slate-900 active:translate-y-0.5 short:px-2.5 short:py-0.5 short:text-[10px]"
              >
                <Shield className="h-3.5 w-3.5 short:h-3 short:w-3" aria-hidden />
                Admin
              </button>
            )}
            {onOpenShop && (
              <button
                type="button"
                onClick={onOpenShop}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-2 border-ink/15 border-b-[3px] bg-ink px-3 py-1 font-display text-xs font-extrabold uppercase tracking-wide text-paper shadow transition hover:brightness-125 active:translate-y-0.5 short:px-2.5 short:py-0.5 short:text-[10px]"
              >
                <ShoppingBag className="h-3.5 w-3.5 text-amber-400 short:h-3 short:w-3" aria-hidden />
                Shop
              </button>
            )}
            <div
              className="flex items-center gap-1.5 rounded-full border-2 border-ink/10 bg-paper/95 px-3 py-1.5 shadow backdrop-blur-sm short:px-2 short:py-1"
              aria-label={`Checkpoints: ${snap.checkpoint} de 3`}
            >
              <Flag className="h-3.5 w-3.5 text-ink/45 short:h-3 short:w-3" aria-hidden />
              {[1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`h-2 w-5 rounded-full transition-colors short:h-1.5 short:w-4 ${snap.checkpoint >= i ? 'bg-green' : 'bg-ink/15'}`}
                />
              ))}
            </div>
          </div>

          {immortal && (
            <div className="w-full overflow-hidden rounded-xl border border-sky-400/60 bg-[#0d192b]/95 px-2.5 py-1.5 shadow-xl backdrop-blur-sm short:px-2 short:py-1">
              <div className="mb-1 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wide text-white/80 short:mb-0.5 short:text-[9px]">
                <span>ADMIN</span>
                <span className="text-sky-300">∞ IMMORTAL</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10 short:h-1.5">
                <div className="h-full w-full bg-gradient-to-r from-sky-400 via-cyan-300 to-sky-500" />
              </div>
            </div>
          )}

          {animOpen && (
            <AnimationWheel
              activeAnim={snap.activeAnim}
              onSelect={handleSelectAnim}
              onStop={handleStopAnim}
              onClose={() => setAnimOpen(false)}
            />
          )}
        </div>
      </div>

      {!isTouch && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 hidden justify-center sm:flex short:hidden">
          <div className="flex items-center gap-3 rounded-full border-2 border-paper/20 bg-ink/80 px-4 py-2 text-xs font-bold text-paper/90 shadow-lg backdrop-blur-sm">
            <span><kbd className="kbd">WASD</kbd> moverse</span>
            <span className="h-3.5 w-px bg-paper/20" aria-hidden />
            <span><kbd className="kbd">Espacio</kbd> saltar</span>
            <span className="h-3.5 w-px bg-paper/20" aria-hidden />
            <span><kbd className="kbd">B</kbd> desprender piezas</span>
            <span className="h-3.5 w-px bg-paper/20" aria-hidden />
            <span>Arrastra para girar · rueda para zoom</span>
            <span className="h-3.5 w-px bg-paper/20" aria-hidden />
            <span><kbd className="kbd">R</kbd> reiniciar</span>
          </div>
        </div>
      )}
    </>
  )
}
