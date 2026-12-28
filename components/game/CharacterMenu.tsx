'use client'

import { Check, Loader2, Trash2, Upload, X } from 'lucide-react'
import { useEffect, useRef, type ChangeEvent } from 'react'
import { CHARACTERS, characterById, type CharacterId } from '@/lib/game/characters'

// Boton flotante a la derecha con el logo de Roblox: abre el menu de personajes
export function CharacterMenuButton({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label="Abrir menú de characters clásicos elegibles"
      className="absolute right-2 top-1/2 z-40 flex -translate-y-1/2 flex-col items-center gap-1 rounded-2xl border-2 border-ink/10 bg-paper/95 p-1.5 shadow-xl backdrop-blur transition hover:-translate-x-0.5 hover:border-ink/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue sm:right-4 short:p-1"
    >
      <img src="/roblox/roblox-logo.png" alt="" className="h-11 w-11 rounded-xl shadow-sm sm:h-12 sm:w-12 short:h-9 short:w-9" />
      <span className="text-[9px] font-extrabold uppercase leading-none tracking-[0.12em] text-ink/55">
        Characters
      </span>
    </button>
  )
}

export function CharacterMenu({
  character,
  onSelect,
  onClose,
  customSkinPortrait = null,
  hasCustomSkin = false,
  skinBusy = false,
  skinError = null,
  skinSignedIn = false,
  onImportMinecraftSkin,
  onDeleteMinecraftSkin,
  onRequestSignIn,
}: {
  character: CharacterId
  onSelect: (id: CharacterId) => void
  onClose: () => void
  customSkinPortrait?: string | null
  hasCustomSkin?: boolean
  skinBusy?: boolean
  skinError?: string | null
  skinSignedIn?: boolean
  onImportMinecraftSkin?: (file: File) => void
  onDeleteMinecraftSkin?: () => void
  onRequestSignIn?: () => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const current = characterById(character)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    closeRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const handleImportClick = () => {
    if (skinBusy) return
    if (!skinSignedIn) {
      onRequestSignIn?.()
      return
    }
    fileInputRef.current?.click()
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    onImportMinecraftSkin?.(file)
  }

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/55 p-3 backdrop-blur-sm sm:p-6 short:p-2"
      role="dialog"
      aria-modal="true"
      aria-labelledby="characters-title"
      onClick={onClose}
    >
      <section
        className="relative my-auto w-full max-w-2xl rounded-[28px] border-4 border-paper/80 bg-paper p-4 pt-6 shadow-2xl sm:p-7 short:max-w-3xl short:p-3 short:pt-4"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Cerrar menú de characters"
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border-2 border-ink/10 bg-sky/10 text-ink/60 transition hover:bg-sky/20 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue short:right-2 short:top-2 short:h-8 short:w-8"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>

        <header className="px-9 text-center short:px-8">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.28em] text-ink/45 short:text-[10px]">Elige tu avatar</p>
          <h2
            id="characters-title"
            className="mt-1 text-balance font-display text-[24px] font-extrabold uppercase leading-[0.95] tracking-tight text-ink sm:text-[34px] short:text-[22px]"
          >
            Characters clásicos elegibles
          </h2>
        </header>

        {skinError && (
          <p
            role="alert"
            className="mt-2 rounded-xl border border-red/30 bg-red/10 px-3 py-1.5 text-center text-[11px] font-bold text-red short:mt-1.5 short:py-1 short:text-[10px]"
          >
            {skinError}
          </p>
        )}

        <ul className="mt-4 grid grid-cols-2 items-end gap-2 sm:grid-cols-4 sm:gap-3 short:mt-2 short:grid-cols-4 short:gap-2.5">
          {CHARACTERS.map((c) => {
            const active = c.id === character
            const isMinecraft = c.id === 'minecraft'
            const portrait = isMinecraft && customSkinPortrait ? customSkinPortrait : c.portrait
            return (
              <li key={c.id} className="flex flex-col gap-1.5 short:gap-1">
                {isMinecraft && (
                  <div className="flex flex-col gap-1">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                    <button
                      type="button"
                      disabled={skinBusy}
                      onClick={handleImportClick}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border-b-[3px] border-ink/25 bg-green px-2 py-1.5 text-[10px] font-extrabold uppercase leading-none tracking-wide text-paper shadow-sm transition hover:brightness-105 active:translate-y-px active:border-b disabled:opacity-60 short:py-1 short:text-[9px]"
                    >
                      {skinBusy ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
                      ) : (
                        <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      )}
                      <span>Import skin MC</span>
                    </button>
                    <button
                      type="button"
                      disabled={skinBusy || !hasCustomSkin}
                      onClick={onDeleteMinecraftSkin}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-xl border-b-[3px] border-ink/25 bg-red px-2 py-1.5 text-[10px] font-extrabold uppercase leading-none tracking-wide text-paper shadow-sm transition hover:brightness-105 active:translate-y-px active:border-b disabled:cursor-not-allowed disabled:opacity-45 short:py-1 short:text-[9px]"
                    >
                      <Trash2 className="h-3 w-3 shrink-0" aria-hidden />
                      <span>Borrar skin</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onSelect(c.id)}
                  aria-pressed={active}
                  className={`flex h-full w-full flex-col rounded-2xl border-[3px] p-1.5 pb-2 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue sm:p-2 ${
                    active
                      ? 'border-blue bg-blue/10 shadow-inner'
                      : 'border-ink/10 bg-sky/5 hover:-translate-y-0.5 hover:border-ink/25 hover:shadow-md'
                  }`}
                >
                  <span className="relative block aspect-[4/5] w-full overflow-hidden rounded-xl bg-[#e4e7ec] short:aspect-[5/4] short:max-h-24">
                    <img
                      src={portrait}
                      alt={`${c.name}: ${c.blurb}`}
                      className={`h-full w-full object-contain object-bottom ${isMinecraft ? '[image-rendering:pixelated]' : ''}`}
                    />
                    {active && (
                      <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-blue text-paper shadow-md">
                        <Check className="h-4 w-4" aria-hidden />
                      </span>
                    )}
                    {isMinecraft && hasCustomSkin && (
                      <span className="absolute left-1.5 top-1.5 rounded-md bg-green px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wider text-paper shadow-sm">
                        Custom
                      </span>
                    )}
                  </span>
                  <span className="mt-2 block font-display text-[13px] font-extrabold leading-tight text-ink sm:text-base short:mt-1 short:text-sm">
                    {c.name}
                  </span>
                  <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wide text-ink/45 sm:text-[11px] short:text-[9px]">
                    {c.tag}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        <div className="mt-5 flex flex-col items-center gap-2 short:mt-2 short:gap-1">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex w-full max-w-xs items-center justify-center rounded-2xl border-b-[6px] border-ink/25 bg-gold px-6 py-3 font-display text-lg font-extrabold text-ink shadow-lg transition hover:brightness-105 active:translate-y-0.5 active:border-b-2 short:max-w-sm short:py-2 short:text-base"
          >
            VOLVER AL JUEGO
          </button>
          <p className="min-h-8 max-w-md text-center text-[11px] font-semibold leading-snug text-ink/50 short:min-h-0 short:max-w-lg short:text-[10px]">
            {current.blurb}
          </p>
        </div>
      </section>
    </div>
  )
}
