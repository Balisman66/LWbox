'use client'

import { Megaphone } from 'lucide-react'
import type { ServerAlertRecord } from '@/lib/firebase/adminChat'
import { VerifiedBadge } from './OverheadTag'

export function AlertBanner({ alert }: { alert: ServerAlertRecord | null }) {
  if (!alert) return null

  return (
    <div
      key={alert.id}
      role="status"
      aria-live="assertive"
      className="pointer-events-none fixed inset-x-0 top-0 z-40 overflow-hidden border-b-4 border-amber-300 bg-gradient-to-r from-rose-700/95 via-amber-500/95 to-rose-700/95 py-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.45)] backdrop-blur-sm sm:py-3"
    >
      <div className="alert-marquee inline-flex whitespace-nowrap items-center gap-3 px-4 font-display text-lg font-extrabold tracking-wide text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] sm:text-2xl md:text-3xl">
        <Megaphone className="h-6 w-6 shrink-0 text-yellow-200 sm:h-7 sm:w-7" aria-hidden />
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/55 px-3 py-0.5 text-sm font-extrabold uppercase tracking-wider text-amber-200 sm:text-base">
          {alert.displayName}
          {alert.isAdmin && <VerifiedBadge className="h-4 w-4 sm:h-5 sm:w-5" />}
        </span>
        <span className="text-yellow-100">:</span>
        <span>{alert.message}</span>
      </div>
    </div>
  )
}
