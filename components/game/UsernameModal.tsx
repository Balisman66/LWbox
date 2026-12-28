'use client'

import { Check } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  USERNAME_MAX,
  USERNAME_MIN,
  validateUsername,
} from '@/lib/firebase/presence'
import { VerifiedBadge } from './OverheadTag'

export function UsernameModal({
  initialValue,
  isAdmin,
  saving,
  error,
  canCancel = false,
  onSubmit,
  onCancel,
}: {
  initialValue: string
  isAdmin: boolean
  saving: boolean
  error: string | null
  canCancel?: boolean
  onSubmit: (username: string) => void
  onCancel?: () => void
}) {
  const [value, setValue] = useState(initialValue)
  const [localError, setLocalError] = useState<string | null>(null)

  const trimmed = value.trim()
  const previewName = trimmed || 'TuUsuario'
  const liveErr = localError || error

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const validation = validateUsername(value)
    if (validation) {
      setLocalError(validation)
      return
    }
    setLocalError(null)
    onSubmit(trimmed)
  }

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-ink/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="username-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-[28px] border-4 border-paper/80 bg-paper p-6 text-center shadow-2xl"
      >
        <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-ink/45">
          Perfil Online
        </p>
        <h2
          id="username-modal-title"
          className="mt-1 font-display text-2xl font-extrabold text-ink"
        >
          Elige tu usuario
        </h2>
        <p className="mt-1 text-xs font-semibold text-ink/60">
          Aparecerá sobre tu cabeza como en Roblox.
        </p>

        {/* Vista previa estilo etiqueta sobre la cabeza */}
        <div className="mt-4 flex flex-col items-center justify-center rounded-2xl bg-gradient-to-b from-sky to-sky-deep px-4 py-4 shadow-inner">
          <div className="flex items-center justify-center gap-1.5">
            <span
              className="font-display text-xl font-extrabold text-white"
              style={{
                textShadow:
                  '0 2px 6px rgba(0,0,0,0.6), -1px -1px 0 #101826, 1px -1px 0 #101826, -1px 1px 0 #101826, 1px 1px 0 #101826',
              }}
            >
              {previewName}
            </span>
            {isAdmin && <VerifiedBadge className="h-5 w-5 drop-shadow" />}
          </div>
          {isAdmin && (
            <span
              className="mt-0.5 font-display text-xs font-extrabold tracking-wide text-[#5CC2FF]"
              style={{
                textShadow:
                  '0 1px 4px rgba(0,0,0,0.65), -1px -1px 0 #0e1726, 1px -1px 0 #0e1726, -1px 1px 0 #0e1726, 1px 1px 0 #0e1726',
              }}
            >
              Admin
            </span>
          )}
        </div>

        <div className="mt-4 text-left">
          <label htmlFor="roblox-username" className="text-xs font-extrabold text-ink/70">
            Nombre de usuario ({USERNAME_MIN}–{USERNAME_MAX} caracteres)
          </label>
          <input
            id="roblox-username"
            type="text"
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              if (localError) setLocalError(null)
            }}
            maxLength={USERNAME_MAX}
            autoFocus
            autoComplete="nickname"
            placeholder="Ej: LegalPlayer_01"
            className="mt-1.5 w-full rounded-xl border-2 border-ink/15 bg-sky/10 px-3.5 py-2.5 font-display text-base font-bold text-ink outline-none transition focus:border-blue focus:bg-paper"
          />
          <p className="mt-1 text-[11px] font-semibold text-ink/50">
            Solo letras, números y guión bajo (_).
          </p>
        </div>

        {liveErr && (
          <p className="mt-2 rounded-xl bg-red/10 px-3 py-2 text-xs font-bold text-red" role="alert">
            {liveErr}
          </p>
        )}

        <div className="mt-4 flex gap-2">
          {canCancel && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="flex-1 rounded-2xl border-2 border-ink/10 bg-ink/5 px-4 py-3 font-display text-sm font-extrabold text-ink/75 transition hover:bg-ink/10 disabled:opacity-60"
            >
              Cancelar
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border-b-[5px] border-ink/25 bg-gold px-4 py-3 font-display text-sm font-extrabold text-ink shadow-md transition hover:brightness-105 active:translate-y-0.5 active:border-b-2 disabled:opacity-60"
          >
            <Check className="h-4 w-4" aria-hidden />
            {saving ? 'Guardando…' : canCancel ? 'Guardar' : 'Entrar al mundo'}
          </button>
        </div>
      </form>
    </div>
  )
}
