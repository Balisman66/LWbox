'use client'

import { useEffect, useRef, useState } from 'react'
import { MessageSquare, Send, Trash2, X } from 'lucide-react'
import type { ChatMessageRecord } from '@/lib/firebase/adminChat'
import { VerifiedBadge } from './OverheadTag'

export function ChatPanel({
  open,
  onToggle,
  messages,
  isSignedIn,
  isAdmin,
  canUseCommands = false,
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
  onSendMessage: (text: string) => Promise<void>
  onDeleteMessage?: (id: string) => void
  onFocusChange: (focused: boolean) => void
  onRequestSignIn: () => void
  unreadCount?: number
}) {
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [open, messages.length])

  useEffect(() => {
    if (!open) onFocusChange(false)
  }, [open, onFocusChange])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = draft.trim()
    if (!clean || sending) return
    setSending(true)
    try {
      await onSendMessage(clean)
      setDraft('')
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  return (
    <div className="pointer-events-none fixed left-3 top-[74px] z-20 flex flex-col items-start gap-2 sm:left-4 sm:top-[82px]">
      <button
        type="button"
        onClick={onToggle}
        className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-2 border-paper/20 bg-slate-950/80 px-3 py-1.5 font-display text-xs font-extrabold text-white shadow-lg backdrop-blur-sm transition hover:bg-slate-900"
      >
        <MessageSquare className="h-3.5 w-3.5 text-sky-300" aria-hidden />
        Chat
        {!open && unreadCount > 0 && (
          <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white">
            {Math.min(99, unreadCount)}
          </span>
        )}
      </button>

      {open && (
        <section
          className="pointer-events-auto flex w-[275px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950/78 text-white shadow-2xl backdrop-blur-md sm:w-[320px]"
          aria-label="In-game chat"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-white/70">
              Room Chat
            </span>
            <button
              type="button"
              onClick={onToggle}
              aria-label="Close chat"
              className="rounded-lg p-0.5 text-white/60 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>

          <div
            ref={listRef}
            className="flex max-h-44 min-h-[120px] flex-col gap-1.5 overflow-y-auto px-3 py-2 text-xs sm:max-h-52"
          >
            {messages.length === 0 ? (
              <p className="py-6 text-center text-[11px] font-semibold text-white/45">
                No messages yet. Say hi!
              </p>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="group flex items-start justify-between gap-1.5 leading-snug">
                  <p className="min-w-0 break-words">
                    <span className="mr-1 rounded bg-white/10 px-1 py-0.5 text-[9px] font-extrabold text-amber-300">
                      Lv.{m.level}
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
                      className="shrink-0 opacity-0 transition group-hover:opacity-100 text-rose-400 hover:text-rose-300"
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
                <div className="flex flex-wrap gap-1 border-b border-white/5 bg-cyan-950/35 px-2.5 py-1 text-[10px] font-bold text-cyan-200/90">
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
              <form onSubmit={(e) => void submit(e)} className="flex items-center gap-1.5 p-2">
                <input
                  ref={inputRef}
                  type="text"
                  maxLength={140}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onFocus={() => onFocusChange(true)}
                  onBlur={() => onFocusChange(false)}
                  placeholder={canUseCommands ? 'Message or /command…' : 'Type message…'}
                  className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white placeholder:text-white/40 outline-none focus:border-sky-400"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  aria-label="Send message"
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
                className="w-full rounded-xl bg-sky-500/25 px-3 py-1.5 text-[11px] font-extrabold text-sky-200 transition hover:bg-sky-500/40"
              >
                Sign in with Google to chat
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
