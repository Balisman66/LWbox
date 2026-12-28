'use client'

import { Crosshair, RotateCw, Skull, Target } from 'lucide-react'
import type { ShopItem } from '@/lib/shop/catalog'

export function CombatOverlay({
  weapon,
  hp,
  ammo,
  reloading,
  kills,
  deaths,
  hitmarker,
  damageFlash,
  isTouch,
  immortal = false,
  onShoot,
  onReload,
}: {
  weapon: ShopItem | undefined
  hp: number
  ammo: number
  reloading: boolean
  kills: number
  deaths: number
  hitmarker: 'none' | 'body' | 'head'
  damageFlash: number
  isTouch: boolean
  immortal?: boolean
  onShoot: () => void
  onReload: () => void
}) {
  const showCombatHud = Boolean(weapon) || hp < 100 || kills > 0 || immortal

  return (
    <>
      {/* Hit damage screen vignette */}
      {damageFlash > 0 && (
        <div
          key={damageFlash}
          aria-hidden
          className="pointer-events-none fixed inset-0 z-20 border-[10px] border-rose-500/70 bg-rose-600/20"
        />
      )}

      {/* Center crosshair when holding a weapon */}
      {weapon && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
          <div className="relative h-6 w-6">
            <span className="absolute left-1/2 top-0 h-2 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_4px_#000]" />
            <span className="absolute bottom-0 left-1/2 h-2 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_4px_#000]" />
            <span className="absolute left-0 top-1/2 h-0.5 w-2 -translate-y-1/2 bg-white shadow-[0_0_4px_#000]" />
            <span className="absolute right-0 top-1/2 h-0.5 w-2 -translate-y-1/2 bg-white shadow-[0_0_4px_#000]" />
            <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-400" />
            {hitmarker !== 'none' && (
              <div
                className={`absolute inset-0 scale-125 ${
                  hitmarker === 'head' ? 'text-rose-400' : 'text-white'
                }`}
              >
                <span className="absolute left-1/2 top-1/2 h-5 w-0.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-current" />
                <span className="absolute left-1/2 top-1/2 h-5 w-0.5 -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-current" />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Health & Weapon HUD */}
      {showCombatHud && (
        <div className="pointer-events-none fixed bottom-16 right-3 z-20 flex flex-col items-end gap-2 sm:bottom-16 sm:right-4">
          {/* K/D pill */}
          {kills > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#121622]/90 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-lg">
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <Target className="h-3.5 w-3.5" aria-hidden />
                {kills}
              </span>
              <span className="h-3 w-px bg-white/15" aria-hidden />
              <span className="inline-flex items-center gap-1 text-rose-300">
                <Skull className="h-3.5 w-3.5" aria-hidden />
                {deaths}
              </span>
            </div>
          )}

          {/* HP bar */}
          <div
            className={`w-44 overflow-hidden rounded-xl border p-1.5 shadow-xl ${
              immortal
                ? 'border-sky-400/60 bg-[#0d192b]/95'
                : 'border-white/15 bg-[#121622]/92'
            }`}
          >
            <div className="mb-1 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wide text-white/80">
              <span>{immortal ? 'ADMIN' : 'HP'}</span>
              <span className={immortal ? 'text-sky-300' : ''}>
                {immortal ? '∞ IMMORTAL' : `${Math.max(0, Math.round(hp))}/100`}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full transition-all duration-150 ${
                  immortal
                    ? 'bg-gradient-to-r from-sky-400 via-cyan-300 to-sky-500'
                    : hp > 50
                      ? 'bg-emerald-400'
                      : hp > 25
                        ? 'bg-amber-400'
                        : 'bg-rose-500'
                }`}
                style={{ width: immortal ? '100%' : `${Math.max(0, Math.min(100, hp))}%` }}
              />
            </div>
          </div>

          {/* Equipped Weapon card */}
          {weapon && weapon.weapon && (
            <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-white/20 bg-[#121622]/95 px-3 py-2 text-white shadow-xl">
              <div className="min-w-[82px]">
                <p className="truncate font-display text-xs font-extrabold">{weapon.name}</p>
                <p className="text-[11px] font-bold text-amber-300">
                  {reloading ? 'Reloading…' : `${ammo} / ${weapon.weapon.magSize}`}
                </p>
              </div>
              <button
                type="button"
                onClick={onReload}
                disabled={reloading}
                aria-label="Reload weapon"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white/80 transition hover:bg-white/20 disabled:opacity-40"
              >
                <RotateCw className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={onShoot}
                disabled={reloading}
                className={`inline-flex items-center gap-1 rounded-xl bg-rose-500 px-3 py-2 font-display text-xs font-extrabold uppercase text-white shadow transition hover:bg-rose-400 active:scale-95 disabled:opacity-50 ${
                  isTouch ? 'px-4 py-2.5 text-sm' : ''
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" aria-hidden />
                Fire
              </button>
            </div>
          )}
        </div>
      )}
    </>
  )
}
