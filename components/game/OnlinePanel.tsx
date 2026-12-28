'use client'

import { LogOut, Pencil, Users, X } from 'lucide-react'
import { useState } from 'react'
import { characterById } from '@/lib/game/characters'
import type { RemotePlayer } from '@/lib/firebase/presence'
import { VerifiedBadge } from './OverheadTag'

export function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.3A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.57.38-2.3V6.6H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.4l4.01-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4.01 3.1c.94-2.84 3.59-4.95 6.71-4.95z"
      />
    </svg>
  )
}

export function OnlinePlayersBadge({
  online,
  joining,
  players,
  currentUid,
  onJoinOnline,
  onChangeUsername,
  onSignOut,
}: {
  online: boolean
  joining: boolean
  players: RemotePlayer[]
  currentUid: string | null
  onJoinOnline: () => void
  onChangeUsername: () => void
  onSignOut: () => void
}) {
  const [open, setOpen] = useState(false)

  if (!online) {
    return (
      <div className="pointer-events-auto absolute left-3 top-20 z-20 sm:left-4 sm:top-24 short:left-2 short:top-14">
        <button
          type="button"
          onClick={onJoinOnline}
          disabled={joining}
          className="inline-flex items-center gap-2 rounded-2xl border-2 border-ink/15 border-b-4 bg-paper/95 px-3 py-2 font-display text-xs font-extrabold text-ink shadow-lg backdrop-blur-sm transition hover:brightness-105 active:translate-y-0.5 active:border-b-2 disabled:opacity-70 sm:text-sm short:px-2.5 short:py-1.5 short:text-[11px]"
        >
          <GoogleIcon className="h-4 w-4 shrink-0" />
          <span>{joining ? 'Conectando…' : 'Jugar Online'}</span>
        </button>
      </div>
    )
  }

  return (
    <div className="pointer-events-auto absolute left-3 top-20 z-20 flex flex-col items-start gap-2 sm:left-4 sm:top-24 short:left-2 short:top-14">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 rounded-2xl border-2 border-ink/10 bg-paper/95 px-3 py-1.5 font-display text-xs font-extrabold text-ink shadow-lg backdrop-blur-sm transition hover:bg-paper sm:text-sm short:px-2.5 short:py-1 short:text-[11px]"
        aria-expanded={open}
      >
        <span className="h-2.5 w-2.5 rounded-full bg-green shadow-[0_0_0_3px_rgba(63,191,111,0.25)]" aria-hidden />
        <Users className="h-4 w-4 text-ink/60 short:h-3.5 short:w-3.5" aria-hidden />
        <span>{players.length} online</span>
      </button>

      {open && (
        <aside className="w-64 rounded-2xl border-2 border-ink/10 bg-paper/95 p-3 shadow-2xl backdrop-blur-sm sm:w-72">
          <div className="flex items-center justify-between gap-2 pb-2">
            <p className="font-display text-sm font-extrabold text-ink">Jugadores Online</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 text-ink/50 transition hover:bg-ink/5 hover:text-ink"
              aria-label="Cerrar lista de jugadores"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {players.length === 0 ? (
              <li className="rounded-xl bg-sky/10 px-3 py-2 text-xs font-semibold text-ink/60">
                Sincronizando jugadores…
              </li>
            ) : (
              players.map((p) => {
                const isMe = p.uid === currentUid
                const avatarSrc = p.photoUrl || characterById(p.character).portrait
                return (
                  <li
                    key={p.uid}
                    className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 ${
                      isMe ? 'bg-gold/25 ring-1 ring-ink/10' : 'bg-sky/10'
                    }`}
                  >
                    <img
                      src={avatarSrc}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 shrink-0 rounded-lg border border-ink/10 bg-[#1a1a22] object-cover object-top"
                    />
                    <div className="min-w-0 flex-1 leading-tight">
                      <p className="flex items-center gap-1 font-display text-xs font-extrabold text-ink">
                        <span className="truncate">{p.displayName}</span>
                        {p.isAdmin && <VerifiedBadge className="h-3.5 w-3.5" />}
                        {isMe && <span className="shrink-0 text-[10px] font-bold text-ink/50">(tú)</span>}
                      </p>
                      <p className="truncate text-[10px] font-bold text-ink/55">
                        {p.isAdmin ? `Admin · ${p.zone}` : p.zone}
                      </p>
                    </div>
                    <span className="shrink-0 font-display text-xs font-extrabold text-ink/80">
                      {p.coins}
                    </span>
                  </li>
                )
              })
            )}
          </ul>

          <div className="mt-2.5 flex gap-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onChangeUsername()
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-ink/10 bg-sky/15 px-3 py-2 text-xs font-extrabold text-ink/80 transition hover:bg-sky/25"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden />
              Usuario
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onSignOut()
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-ink/10 bg-ink/5 px-3 py-2 text-xs font-extrabold text-ink/75 transition hover:bg-red/10 hover:text-red"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden />
              Salir
            </button>
          </div>
        </aside>
      )}
    </div>
  )
}
