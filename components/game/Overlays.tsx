'use client'

import { Play, RotateCcw, Shield, Smartphone, Trophy } from 'lucide-react'
import type { CSSProperties } from 'react'
import { fmtTime } from './Hud'
import { GoogleIcon } from './OnlinePanel'
import type { GameEngine } from '@/lib/game/engine'

const ROBLOX_LOGO = '/roblox/roblox-logo.png'

export function Toast({ text }: { text: string }) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-20 z-30 flex justify-center px-4 sm:top-24 short:top-14"
      role="status"
      aria-live="polite"
    >
      <span className="toast-pop rounded-2xl border-2 border-ink/10 bg-paper px-4 py-2 text-center font-display text-sm font-bold text-ink shadow-xl sm:text-base">
        {text}
      </span>
    </div>
  )
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-sky/15 px-3 py-1.5 text-xs font-bold text-ink/70 short:px-2.5 short:py-1 short:text-[10px]">
      {children}
    </span>
  )
}

function PlayButton({ onPlay, className }: { onPlay: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onPlay}
      className={`items-center justify-center gap-2.5 rounded-2xl border-b-[6px] border-ink/25 bg-gold px-8 py-4 font-display text-2xl font-extrabold text-ink shadow-lg transition hover:brightness-105 active:translate-y-0.5 active:border-b-2 ${className ?? ''}`}
    >
      <Play className="h-6 w-6 fill-current short:h-5 short:w-5" aria-hidden />
      JUGAR
    </button>
  )
}

function PlayOnlineButton({
  onPlayOnline,
  joining,
  signedInName,
  className,
}: {
  onPlayOnline: () => void
  joining: boolean
  signedInName?: string | null
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onPlayOnline}
      disabled={joining}
      className={`items-center justify-center gap-2.5 rounded-2xl border-2 border-ink/15 border-b-[5px] bg-paper px-5 py-3 font-display text-sm font-extrabold text-ink shadow-md transition hover:bg-sky/10 active:translate-y-0.5 active:border-b-2 disabled:opacity-70 sm:text-base ${className ?? ''}`}
    >
      <GoogleIcon className="h-5 w-5 shrink-0" />
      <span className="truncate">
        {joining
          ? 'Conectando con Google…'
          : signedInName
            ? `ONLINE · ${signedInName}`
            : 'JUGAR ONLINE CON GOOGLE'}
      </span>
    </button>
  )
}

export function MenuOverlay({
  isTouch,
  faceUrl,
  totalCoins,
  onPlay,
  onPlayOnline,
  onlineJoining = false,
  onlineError = null,
  signedInName = null,
  isAdmin = false,
  onOpenAdmin,
}: {
  isTouch: boolean
  faceUrl: string
  totalCoins: number
  onPlay: () => void
  onPlayOnline: () => void
  onlineJoining?: boolean
  onlineError?: string | null
  signedInName?: string | null
  isAdmin?: boolean
  onOpenAdmin?: () => void
}) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-sky-deep/45 p-4 backdrop-blur-[3px] short:p-2">
      <section className="my-auto w-full max-w-xl rounded-[28px] border-4 border-paper/80 bg-paper p-5 text-center shadow-2xl sm:p-7 short:max-w-4xl short:p-4 short:text-left">
        <div className="short:grid short:grid-cols-[minmax(200px,236px)_1fr] short:items-center short:gap-6">
          <div>
            <div className="relative mx-auto h-20 w-20 sm:h-24 sm:w-24 short:mx-0 short:h-16 short:w-16">
              <img
                src={ROBLOX_LOGO}
                alt="Roblox"
                className="h-full w-full rounded-[22px] shadow-lg ring-2 ring-ink/5"
              />
              <img
                src={faceUrl}
                alt=""
                className="absolute -bottom-2 -right-2 h-9 w-9 rounded-xl border-2 border-paper bg-[#1a1a22] object-cover object-top shadow-md short:h-9 short:w-9"
              />
            </div>
            <p className="mt-3 text-[11px] font-extrabold uppercase tracking-[0.28em] text-ink/45 short:mt-3 short:text-[10px]">
              Obby 3D · edición Lua
            </p>
            <h1
              className="mt-1 font-display text-4xl font-extrabold leading-[0.95] tracking-tight sm:text-5xl short:text-[34px]"
              aria-label="Legal World"
            >
              <span aria-hidden>
                <span className="text-red">L</span>
                <span className="text-[#e59b00]">E</span>
                <span className="text-green">G</span>
                <span className="text-blue">A</span>
                <span className="text-purple">L</span>
              </span>
              <br />
              <span className="tracking-[0.08em] text-ink">WORLD</span>
            </h1>
            <PlayButton onPlay={onPlay} className="mt-4 hidden w-full short:inline-flex short:w-auto short:px-7 short:py-2.5 short:text-xl" />
            <PlayOnlineButton
              onPlayOnline={onPlayOnline}
              joining={onlineJoining}
              signedInName={signedInName}
              className="mt-2 hidden w-full short:inline-flex short:px-4 short:py-2 short:text-xs"
            />
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="mt-2 hidden w-full items-center justify-center gap-2 rounded-2xl border-2 border-sky-400/50 border-b-[4px] bg-slate-950 px-4 py-2 font-display text-xs font-extrabold text-sky-300 shadow-md transition hover:bg-slate-900 short:inline-flex"
              >
                <Shield className="h-4 w-4" aria-hidden />
                Admin Panel
              </button>
            )}
          </div>

          <div className="mt-4 short:mt-0">
            <p className="mx-auto max-w-md text-sm font-semibold leading-relaxed text-ink/60 sm:text-base short:mx-0 short:max-w-none short:text-[13px] short:leading-snug">
              Sales de la casa clásica sobre la placa de spawn, cruzas las piedras, esquivas la lava y las cuchillas y
              alcanzas la copa. Elige tu personaje con el logo de Roblox a la derecha.
            </p>

            <div className="mt-3 flex flex-wrap justify-center gap-2 short:mt-2 short:justify-start short:gap-1.5">
              <Chip>Mundo 3D</Chip>
              <Chip>Online con Google</Chip>
              <Chip>Lógica en Lua</Chip>
              <Chip>4 personajes</Chip>
              <Chip>{totalCoins} manzanas</Chip>
            </div>

            <div
              className={`mt-4 grid gap-2 rounded-2xl bg-sky/10 p-4 text-left text-[13px] font-semibold text-ink/70 short:mt-2 short:gap-x-4 short:gap-y-1 short:p-2.5 short:text-[11px] ${
                isTouch ? 'grid-cols-1 short:grid-cols-2' : 'grid-cols-2'
              }`}
            >
              {isTouch ? (
                <>
                  <p><span className="font-extrabold text-ink">Moverse:</span> joystick izquierdo</p>
                  <p><span className="font-extrabold text-ink">Saltar:</span> botón SALTAR</p>
                  <p><span className="font-extrabold text-ink">Piezas:</span> botón PIEZAS</p>
                  <p><span className="font-extrabold text-ink">Cámara:</span> arrastra la pantalla</p>
                  <p><span className="font-extrabold text-ink">Zoom:</span> pinza o doble toque</p>
                  <p><span className="font-extrabold text-ink">Horizontal:</span> gira el teléfono</p>
                </>
              ) : (
                <>
                  <p><span className="font-extrabold text-ink">Moverse:</span> <kbd className="kbd">WASD</kbd> o flechas</p>
                  <p><span className="font-extrabold text-ink">Saltar:</span> <kbd className="kbd">Espacio</kbd></p>
                  <p><span className="font-extrabold text-ink">Piezas:</span> <kbd className="kbd">B</kbd> desprender</p>
                  <p><span className="font-extrabold text-ink">Cámara:</span> arrastra con el ratón</p>
                  <p><span className="font-extrabold text-ink">Zoom:</span> rueda · <kbd className="kbd">I</kbd>/<kbd className="kbd">O</kbd></p>
                  <p><span className="font-extrabold text-ink">Reiniciar:</span> <kbd className="kbd">R</kbd></p>
                </>
              )}
            </div>

            <PlayButton onPlay={onPlay} className="mt-4 flex w-full short:hidden" />
            <PlayOnlineButton
              onPlayOnline={onPlayOnline}
              joining={onlineJoining}
              signedInName={signedInName}
              className="mt-2.5 flex w-full short:hidden"
            />
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-sky-400/50 border-b-[5px] bg-slate-950 px-5 py-2.5 font-display text-sm font-extrabold text-sky-300 shadow-md transition hover:bg-slate-900 active:translate-y-0.5 active:border-b-2 short:hidden"
              >
                <Shield className="h-4 w-4" aria-hidden />
                Admin Panel
              </button>
            )}
            {onlineError && (
              <p className="mt-2 rounded-xl bg-red/10 px-3 py-2 text-xs font-bold text-red" role="alert">
                {onlineError}
              </p>
            )}

            <p className="mt-2 text-[11px] leading-snug text-ink/45 short:mt-2 short:text-[10px]">
              Recreación estilo Roblox con motor 3D, física y VM Lua propios. Cielo 360 real convertido a panorama sin
              costuras, casa clásica y placa de spawn originales, Bacon Hair y Bacon Hair Girl con sus modelos y
              texturas, más un avatar emo con ropa dibujada a medida. Los tres personajes se desprenden en piezas como
              en Roblox. Proyecto fan sin afiliación con Roblox Corp.
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}

const CONFETTI_COLORS = ['#e8453c', '#ffcc33', '#3fbf6f', '#2e8be6', '#8f5bd6']

export function WinOverlay({
  title,
  subtitle,
  engine,
  trophies = 1,
  onPlayAgain,
}: {
  title: string
  subtitle: string
  engine: GameEngine
  trophies?: number
  onPlayAgain: () => void
}) {
  const snap = engine.snapshot()
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center overflow-hidden bg-ink/45 p-4 backdrop-blur-sm short:p-2">
      {Array.from({ length: 18 }).map((_, i) => (
        <span
          key={i}
          aria-hidden
          className="confetti-piece pointer-events-none absolute -top-4 h-3 w-1.5 rounded-sm"
          style={
            {
              left: `${4 + ((i * 53) % 92)}%`,
              background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
              animationDelay: `${(i % 6) * 0.14}s`,
              '--cx': `${((i % 5) - 2) * 34}px`,
              '--cr': `${i % 2 ? 460 : -420}deg`,
            } as CSSProperties
          }
        />
      ))}
      <section className="relative w-full max-w-md rounded-[28px] border-4 border-paper/80 bg-paper p-7 text-center shadow-2xl short:max-w-2xl short:grid short:grid-cols-[1fr_1.05fr] short:items-center short:gap-5 short:p-4 short:text-left">
        <div>
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-ink/10 bg-gold shadow-inner short:h-14 short:w-14">
            <Trophy className="h-10 w-10 text-ink short:h-7 short:w-7" aria-hidden />
          </div>
          <h2 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-ink short:mt-2 short:text-3xl">{title}</h2>
          <p className="mt-1 font-semibold text-ink/60 short:text-sm">{subtitle}</p>
        </div>

        <div>
          <div className="mt-5 grid grid-cols-4 gap-2 text-center short:mt-0">
            <div className="rounded-2xl bg-amber-400/20 px-2 py-3 short:py-2">
              <p className="font-display text-xl font-extrabold text-amber-700">{trophies}</p>
              <p className="text-[10px] font-bold uppercase tracking-wide text-ink/50">Trofeos</p>
            </div>
            <div className="rounded-2xl bg-sky/10 px-2 py-3 short:py-2">
              <p className="font-display text-xl font-extrabold text-ink">{snap.coins}</p>
              <p className="text-[10px] font-bold uppercase tracking-wide text-ink/45">Manzanas</p>
            </div>
            <div className="rounded-2xl bg-sky/10 px-2 py-3 short:py-2">
              <p className="font-display text-xl font-extrabold tabular-nums text-ink">{fmtTime(snap.time)}</p>
              <p className="text-[10px] font-bold uppercase tracking-wide text-ink/45">Tiempo</p>
            </div>
            <div className="rounded-2xl bg-sky/10 px-2 py-3 short:py-2">
              <p className="font-display text-xl font-extrabold text-ink">{snap.deaths}</p>
              <p className="text-[10px] font-bold uppercase tracking-wide text-ink/45">Caídas</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onPlayAgain}
            className="mt-6 inline-flex w-full items-center justify-center gap-2.5 rounded-2xl border-b-[6px] border-ink/25 bg-gold px-8 py-4 font-display text-xl font-extrabold text-ink shadow-lg transition hover:brightness-105 active:translate-y-0.5 active:border-b-2 short:mt-3 short:py-2.5 short:text-lg"
          >
            <RotateCcw className="h-5 w-5" aria-hidden />
            JUGAR DE NUEVO
          </button>
        </div>
      </section>
    </div>
  )
}

// Iniciador del juego: el logo de Roblox en grande mientras carga el mundo
export function LoadingOverlay({ error }: { error: string | null }) {
  if (error) {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-b from-sky to-sky-deep p-4">
        <div className="w-full max-w-sm rounded-3xl border-4 border-paper/60 bg-paper p-6 text-center shadow-2xl">
          <img src={ROBLOX_LOGO} alt="" className="mx-auto mb-3 h-14 w-14 rounded-2xl shadow-md" />
          <p className="font-display text-xl font-extrabold text-ink">No se pudo iniciar el mundo</p>
          <p className="mt-2 break-words text-sm font-semibold text-ink/60">{error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-xl border-b-4 border-ink/25 bg-gold px-5 py-2.5 font-display font-extrabold text-ink"
          >
            Reintentar
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center overflow-hidden bg-gradient-to-b from-sky to-sky-deep p-6">
      <div className="flex flex-col items-center text-center short:flex-row short:gap-8 short:text-left">
        <img
          src={ROBLOX_LOGO}
          alt="Roblox"
          className="loading-logo h-40 w-40 rounded-[32px] shadow-2xl ring-4 ring-paper/70 sm:h-56 sm:w-56 short:h-32 short:w-32 short:rounded-[24px] short:ring-2"
        />
        <div>
          <p
            className="mt-7 font-display text-5xl font-extrabold tracking-tight drop-shadow-[0_3px_0_rgba(27,37,54,0.3)] sm:text-6xl short:mt-0 short:text-4xl"
            aria-label="Legal World"
          >
            <span className="text-gold">LEGAL</span> <span className="text-paper">WORLD</span>
          </p>
          <div className="mt-5 flex items-center justify-center gap-3 short:mt-3 short:justify-start">
            <span className="h-7 w-7 shrink-0 animate-spin rounded-full border-4 border-paper/30 border-t-paper short:h-6 short:w-6" aria-hidden />
            <p className="text-sm font-bold text-paper/90 sm:text-base">Cargando mundo 3D y scripts Lua…</p>
          </div>
        </div>
      </div>
    </div>
  )
}

// Aviso para telefonos en vertical: el juego esta pensado para horizontal, como Roblox
export function RotateOverlay() {
  return (
    <div
      className="absolute inset-0 z-[70] flex flex-col items-center justify-center gap-4 bg-ink/90 p-6 text-center backdrop-blur-md"
      role="alertdialog"
      aria-label="Gira tu dispositivo para jugar en horizontal"
    >
      <Smartphone className="rotate-hint h-16 w-16 text-gold" aria-hidden />
      <p className="font-display text-2xl font-extrabold text-paper">Gira tu teléfono</p>
      <p className="max-w-xs text-sm font-semibold leading-relaxed text-paper/70">
        Legal World se juega en horizontal, igual que Roblox. Pon el dispositivo de lado para ver el mundo y los
        controles completos.
      </p>
    </div>
  )
}
