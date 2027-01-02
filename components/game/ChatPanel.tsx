'use client'

import { memo, useEffect, useRef, useState } from 'react'
import { Check, MessageSquare, Send, Trash2, Wrench, X } from 'lucide-react'
import type { ChatMessageRecord } from '@/lib/firebase/adminChat'
import {
  DEFAULT_CHAT_OPACITY,
  MAX_CHAT_OPACITY,
  MIN_CHAT_OPACITY,
  sanitizeChatOpacity,
} from '@/lib/firebase/worldSettings'
import { prepareChatRowsOffThread, type PreparedChatRow } from '@/lib/game/runtimeWorker'
import { playSfx, unlockAudio } from '@/lib/game/sfx'
import { VerifiedBadge } from './OverheadTag'

const OPACITY_PRESETS: { label: string; value: number }[] = [
  { label: 'Suave', value: 0.45 },
  { label: 'Normal', value: 0.62 },
  { label: 'Fuerte', value: 0.82 },
  { label: 'Negro', value: 0.95 },
]

function ChatPanelInner({
  open,
  onToggle,
  messages,
  isSignedIn,
  isAdmin,
  canUseCommands = false,
  chatOpacity = DEFAULT_CHAT_OPACITY,
  onSaveChatOpacity,
  onSendMessage,
  onDeleteMessage,
  onFocusChange,
  onRequestSignIn,
  unreadCount = 0,
}: {
  open: boolean
  onToggle: () => void
  messages: ChatMessageRecord[]
  isSignedIn: boolean
  isAdmin: boolean
  canUseCommands?: boolean
  chatOpacity?: number
  onSaveChatOpacity?: (opacity: number) => Promise<void>
  onSendMessage: (text: string) => Promise<void>
  onDeleteMessage?: (id: string) => void
  onFocusChange: (focused: boolean) => void
  onRequestSignIn: () => void
  unreadCount?: number
}) {
  const [draft, setDraft] = useState('')
  const [rows, setRows] = useState<PreparedChatRow[]>([])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [previewOpacity, setPreviewOpacity] = useState<number | null>(null)
  const [savingOpacity, setSavingOpacity] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const lastSendAtRef = useRef(0)

  const committedOpacity = sanitizeChatOpacity(chatOpacity)
  const activeOpacity = previewOpacity ?? committedOpacity
  const hasOpacityChanges =
    previewOpacity !== null && Math.abs(previewOpacity - committedOpacity) >= 0.01

  // Prepara las filas del chat en Web Worker multihilo sin bloquear el render al abrir
  useEffect(() => {
    let cancelled = false
    void prepareChatRowsOffThread(messages).then((prepared) => {
      if (!cancelled) setRows(prepared)
    })
    return () => {
      cancelled = true
    }
  }, [messages])

  useEffect(() => {
    if (!open || rows.length === 0) return
    // Wait until after the opening transform starts so first-open frame 0 has zero layout reflow
    const timer = window.setTimeout(() => {
      const el = listRef.current
      if (el && el.scrollHeight > el.clientHeight) {
        el.scrollTop = el.scrollHeight
      }
    }, 160)
    return () => window.clearTimeout(timer)
  }, [open, rows.length])

  useEffect(() => {
    if (!open) {
      onFocusChange(false)
      setSettingsOpen(false)
      setPreviewOpacity(null)
    }
  }, [open, onFocusChange])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = draft.trim()
    if (!clean) return
    const now = performance.now()
    if (now - lastSendAtRef.current < 100) return
    lastSendAtRef.current = now

    // Limpiar el input de forma instantanea (antes del round-trip de Firestore)
    setDraft('')
    if (!clean.startsWith('/')) {
      unlockAudio()
      playSfx('chat-send')
    }
    void onSendMessage(clean)
    inputRef.current?.focus()
  }

  const handleSaveOpacity = async (target?: number) => {
    if (!isAdmin || !onSaveChatOpacity || savingOpacity) return
    const next = sanitizeChatOpacity(target ?? activeOpacity)
    setPreviewOpacity(next)
    setSavingOpacity(true)
    try {
      await onSaveChatOpacity(next)
      unlockAudio()
      playSfx('equip')
      setPreviewOpacity(null)
    } finally {
      setSavingOpacity(false)
    }
  }

  return (
    <div className="pointer-events-none fixed left-3 top-[74px] z-20 flex flex-col items-start gap-2 sm:left-4 sm:top-[82px]">
      <button
        type="button"
        onClick={onToggle}
        className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-2 border-paper/20 bg-slate-950/65 px-3 py-1.5 font-display text-xs font-extrabold text-white shadow-lg backdrop-blur-sm transition hover:bg-slate-900/80"
      >
        <MessageSquare className="h-3.5 w-3.5 text-sky-300" aria-hidden />
        Chat
        {!open && unreadCount > 0 && (
          <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white">
            {Math.min(99, unreadCount)}
          </span>
        )}
      </button>

      {/* Pre-montado en capa GPU aislada con desenfoque iOS suave (solo anima opacity/transform) */}
      <div className="relative">
        <section
          aria-label="In-game chat"
          aria-hidden={!open}
          style={{ backgroundColor: `rgba(2, 6, 23, ${activeOpacity.toFixed(2)})` }}
          className={`flex w-[275px] origin-top-left transform-gpu flex-col overflow-hidden rounded-2xl border border-white/20 text-white shadow-[0_18px_48px_rgba(2,6,23,0.52),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md transition-[opacity,transform] duration-150 will-change-[transform,opacity] [contain:layout_paint_style] sm:w-[320px] ${
            open
              ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
              : 'pointer-events-none -translate-y-1.5 scale-[0.97] opacity-0'
          }`}
        >
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-white/70">
              Room Chat
            </span>
            <div className="flex items-center gap-1">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setSettingsOpen((prev) => !prev)}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-label="Chat settings"
                  aria-expanded={settingsOpen}
                  tabIndex={open ? 0 : -1}
                  title="Ajustes del chat (Admin)"
                  className={`rounded-lg p-1 transition ${
                    settingsOpen
                      ? 'bg-sky-500/30 text-sky-200 ring-1 ring-sky-400/50'
                      : 'text-white/60 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" aria-hidden />
                </button>
              )}
              <button
                type="button"
                onClick={onToggle}
                aria-label="Close chat"
                tabIndex={open ? 0 : -1}
                className="rounded-lg p-0.5 text-white/60 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          </div>

          <div
            ref={listRef}
            className="flex max-h-44 min-h-[120px] flex-col gap-1.5 overflow-y-auto px-3 py-2 text-xs sm:max-h-52"
          >
            {rows.length === 0 ? (
              <p className="py-6 text-center text-[11px] font-semibold text-white/45">
                No messages yet. Say hi!
              </p>
            ) : (
              rows.map((m) => (
                <div key={m.id} className="group flex items-start justify-between gap-1.5 leading-snug">
                  <p className="min-w-0 break-words">
                    <span className="mr-1 rounded bg-white/10 px-1 py-0.5 text-[9px] font-extrabold text-amber-300">
                      {m.levelLabel}
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 font-extrabold ${
                        m.isAdmin ? 'text-sky-300' : 'text-emerald-300'
                      }`}
                    >
                      {m.displayName}
                      {m.isAdmin && <VerifiedBadge className="inline h-3 w-3" />}
                    </span>
                    <span className="mx-1 text-white/40">:</span>
                    <span className="font-semibold text-white/95">{m.text}</span>
                  </p>
                  {isAdmin && onDeleteMessage && (
                    <button
                      type="button"
                      onClick={() => onDeleteMessage(m.id)}
                      aria-label="Delete message"
                      tabIndex={open ? 0 : -1}
                      className="shrink-0 text-rose-400 opacity-0 transition hover:text-rose-300 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          {isSignedIn ? (
            <div className="border-t border-white/10">
              {canUseCommands && (
                <div className="flex flex-wrap gap-1 border-b border-white/5 bg-cyan-950/45 px-2.5 py-1 text-[10px] font-bold text-cyan-200/90">
                  <span>/fly</span>
                  <span className="text-white/25">·</span>
                  <span>/invisible</span>
                  <span className="text-white/25">·</span>
                  <span>/expulse @user</span>
                  <span className="text-white/25">·</span>
                  <span>/alert msg</span>
                  <span className="text-white/25">·</span>
                  <span>/rain</span>
                  <span className="text-white/25">·</span>
                  <span>/snow</span>
                  <span className="text-white/25">·</span>
                  <span>/matrix</span>
                  <span className="text-white/25">·</span>
                  <span>/night</span>
                  <span className="text-white/25">·</span>
                  <span>/day</span>
                </div>
              )}
              <form onSubmit={submit} className="flex items-center gap-1.5 p-2">
                <input
                  ref={inputRef}
                  type="text"
                  maxLength={140}
                  value={draft}
                  tabIndex={open ? 0 : -1}
                  onChange={(e) => setDraft(e.target.value)}
                  onFocus={() => onFocusChange(true)}
                  onBlur={() => onFocusChange(false)}
                  placeholder={canUseCommands ? 'Message or /command…' : 'Type message…'}
                  className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white outline-none placeholder:text-white/40 focus:border-sky-400"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  aria-label="Send message"
                  tabIndex={open ? 0 : -1}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-white transition hover:bg-sky-400 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden />
                </button>
              </form>
            </div>
          ) : (
            <div className="border-t border-white/10 p-2 text-center">
              <button
                type="button"
                onClick={onRequestSignIn}
                tabIndex={open ? 0 : -1}
                className="w-full rounded-xl bg-sky-500/25 px-3 py-1.5 text-[11px] font-extrabold text-sky-200 transition hover:bg-sky-500/40"
              >
                Sign in with Google to chat
              </button>
            </div>
          )}
        </section>

        {/* Menú flotante settings-chat exclusivo de Admin */}
        {open && isAdmin && settingsOpen && (
          <div
            role="dialog"
            aria-label="Settings chat"
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto absolute left-0 top-9 z-30 w-[260px] rounded-2xl border border-white/20 bg-slate-950/92 p-3 text-white shadow-[0_18px_48px_rgba(2,6,23,0.72)] backdrop-blur-md sm:left-auto sm:right-2"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="inline-flex items-center gap-1.5 font-display text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                <Wrench className="h-3 w-3" aria-hidden />
                Settings Chat
              </span>
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false)
                  setPreviewOpacity(null)
                }}
                aria-label="Close chat settings"
                className="rounded-lg p-0.5 text-white/60 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>

            <div className="mt-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-white/80">Densidad color negro</span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-sky-300">
                  {Math.round(activeOpacity * 100)}%
                </span>
              </div>

              <input
                type="range"
                min={Math.round(MIN_CHAT_OPACITY * 100)}
                max={Math.round(MAX_CHAT_OPACITY * 100)}
                step={1}
                value={Math.round(activeOpacity * 100)}
                onChange={(e) => setPreviewOpacity(Number(e.target.value) / 100)}
                aria-label="Densidad color negro del chat"
                className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/20 accent-sky-400"
              />

              <div className="mt-2.5 grid grid-cols-4 gap-1">
                {OPACITY_PRESETS.map((preset) => {
                  const selected = Math.abs(activeOpacity - preset.value) < 0.025
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={savingOpacity}
                      onClick={() => void handleSaveOpacity(preset.value)}
                      className={`rounded-lg border px-1 py-1 text-[10px] font-extrabold transition ${
                        selected
                          ? 'border-sky-400/70 bg-sky-500/30 text-sky-200'
                          : 'border-white/10 bg-white/5 text-white/70 hover:bg-white/15 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                disabled={savingOpacity || !hasOpacityChanges}
                onClick={() => void handleSaveOpacity()}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3 py-1.5 font-display text-[11px] font-extrabold text-white shadow transition hover:bg-sky-400 disabled:opacity-45"
              >
                <Check className="h-3.5 w-3.5" aria-hidden />
                {savingOpacity ? 'Guardando…' : hasOpacityChanges ? 'Guardar para todos' : 'Guardado'}
              </button>
              <p className="mt-1.5 text-center text-[10px] font-medium text-white/45">
                Se guarda en Firestore para todos los jugadores.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export const ChatPanel = memo(ChatPanelInner)
