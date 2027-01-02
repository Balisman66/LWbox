'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  CloudRain,
  Compass,
  Gift,
  Home,
  Mountain,
  Paintbrush,
  RefreshCw,
  Shield,
  Skull,
  Sparkles,
  Terminal,
  Trees as TreesIcon,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import { SHOP_CATALOG, type ShopItem } from '@/lib/shop/catalog'
import type { RemotePlayer } from '@/lib/firebase/presence'
import type {
  GraffitiWallTheme,
  HousesTheme,
  TerrainTheme,
  TreesTheme,
  WorldSettings,
} from '@/lib/firebase/worldSettings'
import { VerifiedBadge } from './OverheadTag'

export function AdminMenu({
  currentUid,
  onlinePlayers,
  allPlayers,
  loadingPlayers,
  busy,
  onRefreshPlayers,
  onClose,
  onGiveRobux,
  onDropRobux,
  onDropRandomCoin,
  onGiveItem,
  onGiveLevel,
  onToggleCommands,
  onKillPlayer,
  worldSettings,
  onSetWorldTheme,
}: {
  currentUid: string
  onlinePlayers: RemotePlayer[]
  allPlayers: RemotePlayer[]
  loadingPlayers: boolean
  busy: boolean
  onRefreshPlayers: () => void
  onClose: () => void
  onGiveRobux: (target: RemotePlayer, amount: number) => void
  onDropRobux: (target: RemotePlayer, count: number, valuePerCoin: number) => void
  onDropRandomCoin: (target: RemotePlayer, valuePerCoin: number) => void
  onGiveItem: (target: RemotePlayer, item: ShopItem) => void
  onGiveLevel: (target: RemotePlayer, deltaLevels: number) => void
  onToggleCommands: (target: RemotePlayer, enabled: boolean) => void
  onKillPlayer: (target: RemotePlayer) => void
  worldSettings: WorldSettings
  onSetWorldTheme: (next: {
    terrain: TerrainTheme
    trees: TreesTheme
    houses: HousesTheme
    graffitiWall: GraffitiWallTheme
  }) => void
}) {
  // Merge live onlinePlayers over fetched directory so HP/zone/level stay fresh
  const mergedPlayers = useMemo(() => {
    const map = new Map<string, RemotePlayer>()
    for (const p of allPlayers) {
      map.set(p.uid, { ...p })
    }
    for (const p of onlinePlayers) {
      map.set(p.uid, { ...p, online: true })
    }
    const list = Array.from(map.values())
    list.sort((a, b) => {
      if (a.uid === currentUid) return -1
      if (b.uid === currentUid) return 1
      if (a.online !== b.online) return a.online ? -1 : 1
      if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1
      return a.displayName.localeCompare(b.displayName)
    })
    return list
  }, [allPlayers, onlinePlayers, currentUid])

  const [selectedUid, setSelectedUid] = useState<string>(currentUid)
  const [customRobux, setCustomRobux] = useState('500')
  const [dropValue, setDropValue] = useState('25')
  const [customLevels, setCustomLevels] = useState('1')
  const [itemSearch, setItemSearch] = useState('')
  const [selectedItemId, setSelectedItemId] = useState(SHOP_CATALOG[0]?.id ?? '')

  useEffect(() => {
    if (!mergedPlayers.some((p) => p.uid === selectedUid) && mergedPlayers[0]) {
      setSelectedUid(mergedPlayers[0].uid)
    }
  }, [mergedPlayers, selectedUid])

  const selectedPlayer = mergedPlayers.find((p) => p.uid === selectedUid) ?? null
  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase()
    if (!q) return SHOP_CATALOG
    return SHOP_CATALOG.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q),
    )
  }, [itemSearch])

  const selectedItem = SHOP_CATALOG.find((i) => i.id === selectedItemId) ?? filteredItems[0] ?? null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Control Panel"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-2 border-sky-400/50 bg-[#0d1424] text-white shadow-2xl">
        {/* Header */}
        <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-sky-950/90 via-[#10192d] to-indigo-950/90 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40">
              <Shield className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <h2 className="flex items-center gap-1.5 font-display text-lg font-extrabold tracking-tight sm:text-xl">
                Admin Panel
                <VerifiedBadge className="h-5 w-5" />
              </h2>
              <p className="text-[11px] font-bold text-sky-200/80">
                Immortal Owner Mode · Control players, Robux, items &amp; levels
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshPlayers}
              disabled={loadingPlayers}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-extrabold text-white/90 transition hover:bg-white/15 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingPlayers ? 'animate-spin' : ''}`} aria-hidden />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Admin Panel"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/80 transition hover:bg-white/20"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[270px_1fr]">
          {/* Left: Players List */}
          <aside className="flex min-h-[160px] max-h-[220px] flex-col border-b border-white/10 bg-[#0a101d] md:max-h-none md:border-b-0 md:border-r">
            <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 text-[11px] font-extrabold uppercase tracking-wider text-white/60">
              <span className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-sky-400" aria-hidden />
                Players ({mergedPlayers.length})
              </span>
              <span className="text-emerald-400">
                {mergedPlayers.filter((p) => p.online).length} online
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {loadingPlayers && mergedPlayers.length === 0 ? (
                <p className="p-3 text-center text-xs font-bold text-white/50">Loading players…</p>
              ) : mergedPlayers.length === 0 ? (
                <p className="p-3 text-center text-xs font-bold text-white/50">No players found yet.</p>
              ) : (
                mergedPlayers.map((p) => {
                  const isSelected = p.uid === selectedUid
                  const isSelf = p.uid === currentUid
                  return (
                    <button
                      key={p.uid}
                      type="button"
                      onClick={() => setSelectedUid(p.uid)}
                      className={`flex w-full items-center gap-2.5 rounded-2xl border px-2.5 py-2 text-left transition ${
                        isSelected
                          ? 'border-sky-400 bg-sky-500/20 shadow-md'
                          : 'border-white/5 bg-white/[0.03] hover:bg-white/[0.08]'
                      }`}
                    >
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          p.online ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-500'
                        }`}
                        title={p.online ? 'Online' : 'Offline'}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1 truncate font-display text-sm font-bold text-white">
                          <span className="truncate">{p.displayName}</span>
                          {p.isAdmin && <VerifiedBadge className="h-3.5 w-3.5" />}
                          {!p.isAdmin && p.commandsEnabled && (
                            <span className="rounded bg-cyan-500/25 px-1 py-0.5 text-[9px] font-extrabold text-cyan-200">
                              CMD
                            </span>
                          )}
                          {isSelf && (
                            <span className="rounded bg-amber-400/20 px-1 py-0.5 text-[9px] font-extrabold text-amber-300">
                              YOU
                            </span>
                          )}
                        </p>
                        <p className="truncate text-[10px] font-bold text-white/50">
                          Lv. {p.level ?? 1} · {p.online ? p.zone : 'Offline'} · {p.isAdmin ? 'IMMORTAL' : `HP ${Math.round(p.hp)}`}
                        </p>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </aside>

          {/* Right: Action Controls */}
          <section className="overflow-y-auto p-4 space-y-4">
            {/* Global Permanent World Theme Controls (Terrain & Trees) */}
            <div className="rounded-2xl border border-pink-400/40 bg-gradient-to-br from-pink-500/[0.12] via-emerald-500/[0.06] to-slate-900/40 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-1.5 font-display text-sm font-extrabold text-pink-200">
                    <Sparkles className="h-4 w-4 text-pink-300" aria-hidden />
                    Mundo Permanente (Terreno, Árboles, Casas &amp; Graffitis)
                  </h3>
                  <p className="mt-0.5 text-[11px] font-semibold text-white/65">
                    Guarda cambios globales en Firestore para todos los jugadores al instante o regresa al estilo default.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={
                    busy ||
                    (worldSettings.terrain === 'default' &&
                      worldSettings.trees === 'default' &&
                      worldSettings.houses === 'default' &&
                      worldSettings.graffitiWall === 'default')
                  }
                  onClick={() =>
                    onSetWorldTheme({
                      terrain: 'default',
                      trees: 'default',
                      houses: 'default',
                      graffitiWall: 'default',
                    })
                  }
                  className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-extrabold text-white/90 transition hover:bg-white/20 disabled:opacity-40"
                >
                  Restaurar Default
                </button>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-emerald-300">
                    <Mountain className="h-3.5 w-3.5" aria-hidden />
                    Terreno
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onSetWorldTheme({
                          terrain: 'default',
                          trees: worldSettings.trees,
                          houses: worldSettings.houses,
                          graffitiWall: worldSettings.graffitiWall,
                        })
                      }
                      className={`rounded-lg px-2 py-2 text-xs font-extrabold transition ${
                        worldSettings.terrain === 'default'
                          ? 'bg-emerald-500 text-slate-950 shadow'
                          : 'bg-white/5 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      Default Studs
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onSetWorldTheme({
                          terrain: 'organic',
                          trees: worldSettings.trees,
                          houses: worldSettings.houses,
                          graffitiWall: worldSettings.graffitiWall,
                        })
                      }
                      className={`rounded-lg px-2 py-2 text-xs font-extrabold transition ${
                        worldSettings.terrain === 'organic'
                          ? 'bg-emerald-400 text-slate-950 shadow-[0_0_12px_rgba(52,211,153,0.45)]'
                          : 'bg-white/5 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      Orgánico Vivo
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-pink-300">
                    <TreesIcon className="h-3.5 w-3.5" aria-hidden />
                    Árboles
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onSetWorldTheme({
                          terrain: worldSettings.terrain,
                          trees: 'default',
                          houses: worldSettings.houses,
                          graffitiWall: worldSettings.graffitiWall,
                        })
                      }
                      className={`rounded-lg px-2 py-2 text-xs font-extrabold transition ${
                        worldSettings.trees === 'default'
                          ? 'bg-pink-400 text-slate-950 shadow'
                          : 'bg-white/5 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      Default Verdes
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onSetWorldTheme({
                          terrain: worldSettings.terrain,
                          trees: 'sakura',
                          houses: worldSettings.houses,
                          graffitiWall: worldSettings.graffitiWall,
                        })
                      }
                      className={`rounded-lg px-2 py-2 text-xs font-extrabold transition ${
                        worldSettings.trees === 'sakura'
                          ? 'bg-gradient-to-r from-pink-300 to-rose-400 text-slate-950 shadow-[0_0_12px_rgba(244,114,182,0.55)]'
                          : 'bg-white/5 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      Sakura Místico
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-rose-300">
                    <Home className="h-3.5 w-3.5" aria-hidden />
                    Casas
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onSetWorldTheme({
                          terrain: worldSettings.terrain,
                          trees: worldSettings.trees,
                          houses: 'default',
                          graffitiWall: worldSettings.graffitiWall,
                        })
                      }
                      className={`rounded-lg px-2 py-2 text-xs font-extrabold transition ${
                        worldSettings.houses === 'default'
                          ? 'bg-amber-400 text-slate-950 shadow'
                          : 'bg-white/5 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      Default Clásica
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onSetWorldTheme({
                          terrain: worldSettings.terrain,
                          trees: worldSettings.trees,
                          houses: 'mushroom',
                          graffitiWall: worldSettings.graffitiWall,
                        })
                      }
                      className={`rounded-lg px-2 py-2 text-xs font-extrabold transition ${
                        worldSettings.houses === 'mushroom'
                          ? 'bg-gradient-to-r from-rose-400 to-orange-400 text-slate-950 shadow-[0_0_12px_rgba(251,113,133,0.55)]'
                          : 'bg-white/5 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      HongoFantasy
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-red-300">
                    <Paintbrush className="h-3.5 w-3.5" aria-hidden />
                    Muro Graffitis
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onSetWorldTheme({
                          terrain: worldSettings.terrain,
                          trees: worldSettings.trees,
                          houses: worldSettings.houses,
                          graffitiWall: 'default',
                        })
                      }
                      className={`rounded-lg px-2 py-2 text-xs font-extrabold transition ${
                        worldSettings.graffitiWall === 'default'
                          ? 'bg-stone-300 text-slate-950 shadow'
                          : 'bg-white/5 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      Limpio
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onSetWorldTheme({
                          terrain: worldSettings.terrain,
                          trees: worldSettings.trees,
                          houses: worldSettings.houses,
                          graffitiWall: 'deathcore',
                        })
                      }
                      className={`rounded-lg px-2 py-2 text-xs font-extrabold transition ${
                        worldSettings.graffitiWall === 'deathcore'
                          ? 'bg-gradient-to-r from-red-500 to-rose-700 text-white shadow-[0_0_12px_rgba(239,68,68,0.55)]'
                          : 'bg-white/5 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      Deathcore
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {!selectedPlayer ? (
              <div className="flex h-full items-center justify-center text-sm font-bold text-white/50">
                Select a player from the list.
              </div>
            ) : (
              <>
                {/* Selected Player Banner */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-display text-xl font-extrabold">{selectedPlayer.displayName}</span>
                      {selectedPlayer.isAdmin && <VerifiedBadge className="h-5 w-5" />}
                      <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 text-xs font-extrabold text-amber-300">
                        Lv. {selectedPlayer.level ?? 1}
                      </span>
                      {selectedPlayer.isAdmin && (
                        <span className="rounded-lg bg-sky-500/25 px-2 py-0.5 text-[11px] font-extrabold text-sky-200">
                          ∞ IMMORTAL
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs font-semibold text-white/55">
                      Trophies: {selectedPlayer.trophies ?? 0} · Kills: {selectedPlayer.kills} · Deaths: {selectedPlayer.deaths} · Apples: {selectedPlayer.coins} · Zone: {selectedPlayer.zone}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                      selectedPlayer.online
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-600/30 text-slate-300'
                    }`}
                  >
                    {selectedPlayer.online ? 'ONLINE IN ROOM' : 'OFFLINE'}
                  </span>
                </div>

                {/* Drop Robux Sky Rain */}
                <div className="rounded-2xl border border-yellow-400/40 bg-gradient-to-br from-yellow-500/[0.12] to-amber-500/[0.04] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 font-display text-sm font-extrabold text-yellow-300">
                      <CloudRain className="h-4 w-4" aria-hidden />
                      Drop Robux (Sky Rain)
                    </h3>
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-yellow-100/80">
                      <span>Value / coin:</span>
                      <input
                        type="number"
                        min={5}
                        max={100}
                        value={dropValue}
                        onChange={(e) => setDropValue(e.target.value)}
                        className="w-16 rounded-lg border border-yellow-400/30 bg-slate-950/75 px-2 py-1 text-xs font-extrabold text-yellow-200 outline-none focus:border-yellow-300"
                      />
                      <span>R$</span>
                    </label>
                  </div>
                  <p className="mt-1 text-[11px] font-semibold text-white/60">
                    Rains spinning Robux coins from the sky right onto {selectedPlayer.displayName}&apos;s head and all around them.
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {[5, 12, 25].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const val = Math.max(1, Math.min(100, Math.round(Number(dropValue) || 25)))
                          onDropRobux(selectedPlayer, cnt, val)
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-yellow-400 to-amber-400 px-3.5 py-2 font-display text-xs font-extrabold text-slate-950 shadow transition hover:brightness-110 active:scale-95 disabled:opacity-50"
                      >
                        <img src="/roblox/robux.png" alt="" className="h-4 w-4" />
                        Drop {cnt} Coins
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const val = Math.max(1, Math.min(100, Math.round(Number(dropValue) || 25)))
                        onDropRandomCoin(selectedPlayer, val)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-yellow-300/60 bg-slate-950/75 px-3.5 py-2 font-display text-xs font-extrabold text-yellow-200 shadow transition hover:bg-yellow-500/20 active:scale-95"
                    >
                      <Compass className="h-4 w-4 text-yellow-300" aria-hidden />
                      Drop 1 Random Coin (14–28 ft)
                    </button>
                  </div>
                </div>

                {/* Give Robux */}
                <div className="rounded-2xl border border-amber-400/25 bg-amber-500/[0.06] p-3.5">
                  <h3 className="flex items-center gap-1.5 font-display text-sm font-extrabold text-amber-300">
                    <img src="/roblox/robux.png" alt="Robux" className="h-4 w-4" />
                    Give Robux
                  </h3>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {[100, 500, 1000, 5000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        disabled={busy}
                        onClick={() => onGiveRobux(selectedPlayer, amt)}
                        className="rounded-xl bg-amber-400 px-3 py-1.5 font-display text-xs font-extrabold text-slate-950 shadow transition hover:bg-amber-300 active:scale-95 disabled:opacity-50"
                      >
                        +{amt.toLocaleString()} R$
                      </button>
                    ))}
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={customRobux}
                      onChange={(e) => setCustomRobux(e.target.value)}
                      className="w-32 rounded-xl border border-white/15 bg-slate-950/70 px-3 py-1.5 text-sm font-bold text-white outline-none focus:border-amber-400"
                      placeholder="Amount"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const n = Math.max(1, Math.min(100000, Math.round(Number(customRobux) || 0)))
                        if (n > 0) onGiveRobux(selectedPlayer, n)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/20 px-3 py-1.5 text-xs font-extrabold text-amber-200 transition hover:bg-amber-400/35 disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden />
                      Send Custom R$
                    </button>
                  </div>
                </div>

                {/* Give Level */}
                <div className="rounded-2xl border border-violet-400/25 bg-violet-500/[0.06] p-3.5">
                  <h3 className="flex items-center gap-1.5 font-display text-sm font-extrabold text-violet-300">
                    <TrendingUp className="h-4 w-4" aria-hidden />
                    Give Level
                  </h3>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {[1, 5, 10, 25].map((lv) => (
                      <button
                        key={lv}
                        type="button"
                        disabled={busy}
                        onClick={() => onGiveLevel(selectedPlayer, lv)}
                        className="rounded-xl bg-violet-500 px-3 py-1.5 font-display text-xs font-extrabold text-white shadow transition hover:bg-violet-400 active:scale-95 disabled:opacity-50"
                      >
                        +{lv} Lv
                      </button>
                    ))}
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={customLevels}
                      onChange={(e) => setCustomLevels(e.target.value)}
                      className="w-24 rounded-xl border border-white/15 bg-slate-950/70 px-3 py-1.5 text-sm font-bold text-white outline-none focus:border-violet-400"
                      placeholder="+Lv"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const lv = Math.max(1, Math.min(100, Math.round(Number(customLevels) || 1)))
                        onGiveLevel(selectedPlayer, lv)
                      }}
                      className="rounded-xl border border-violet-300/40 bg-violet-500/25 px-3 py-1.5 text-xs font-extrabold text-violet-100 transition hover:bg-violet-500/40 disabled:opacity-50"
                    >
                      Grant Levels
                    </button>
                  </div>
                </div>

                {/* Give Shop Item */}
                <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.06] p-3.5">
                  <h3 className="flex items-center gap-1.5 font-display text-sm font-extrabold text-emerald-300">
                    <Gift className="h-4 w-4" aria-hidden />
                    Give Item (Free Grant)
                  </h3>
                  <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                      placeholder="Search item (e.g. Balaclava, Blaster, Wings)..."
                      className="flex-1 rounded-xl border border-white/15 bg-slate-950/70 px-3 py-1.5 text-xs font-bold text-white placeholder:text-white/35 outline-none focus:border-emerald-400"
                    />
                    <select
                      value={selectedItem?.id ?? ''}
                      onChange={(e) => setSelectedItemId(e.target.value)}
                      className="flex-1 rounded-xl border border-white/15 bg-slate-950/90 px-3 py-1.5 text-xs font-bold text-white outline-none focus:border-emerald-400"
                    >
                      {filteredItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} ({item.category} · {item.price} R$)
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={busy || !selectedItem}
                    onClick={() => selectedItem && onGiveItem(selectedPlayer, selectedItem)}
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 font-display text-xs font-extrabold text-slate-950 shadow transition hover:bg-emerald-400 active:scale-95 disabled:opacity-50"
                  >
                    <Gift className="h-3.5 w-3.5" aria-hidden />
                    Give {selectedItem ? selectedItem.name : 'Item'}
                  </button>
                </div>

                {/* Chat Command Mode */}
                <div className="rounded-2xl border border-cyan-400/35 bg-cyan-500/[0.07] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-1.5 font-display text-sm font-extrabold text-cyan-300">
                        <Terminal className="h-4 w-4" aria-hidden />
                        Command Mode (/fly, /invisible, /expulse, /alert, /rain, /snow, /matrix, /night, /day)
                      </h3>
                      <p className="mt-0.5 text-[11px] font-semibold text-white/60">
                        {selectedPlayer.isAdmin
                          ? 'The Owner account always has command mode enabled.'
                          : selectedPlayer.commandsEnabled
                            ? `${selectedPlayer.displayName} can currently run chat commands.`
                            : `Disabled by default. Enable to grant ${selectedPlayer.displayName} chat commands.`}
                      </p>
                    </div>
                    {selectedPlayer.isAdmin ? (
                      <span className="rounded-xl border border-cyan-400/40 bg-cyan-500/20 px-3 py-1.5 text-[11px] font-extrabold uppercase text-cyan-200">
                        Always ON
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onToggleCommands(selectedPlayer, !selectedPlayer.commandsEnabled)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-display text-xs font-extrabold uppercase shadow transition active:scale-95 disabled:opacity-50 ${
                          selectedPlayer.commandsEnabled
                            ? 'bg-slate-700 text-white hover:bg-slate-600'
                            : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                        }`}
                      >
                        <Terminal className="h-3.5 w-3.5" aria-hidden />
                        {selectedPlayer.commandsEnabled ? 'Disable Commands' : 'Enable Commands'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Kill Player */}
                <div className="rounded-2xl border border-rose-400/25 bg-rose-500/[0.06] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-1.5 font-display text-sm font-extrabold text-rose-300">
                        <Skull className="h-4 w-4" aria-hidden />
                        Kill Player
                      </h3>
                      <p className="mt-0.5 text-[11px] font-semibold text-white/55">
                        {selectedPlayer.isAdmin
                          ? 'The Admin account is immortal and cannot be eliminated.'
                          : 'Instantly eliminates this player and forces respawn.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy || selectedPlayer.isAdmin}
                      onClick={() => onKillPlayer(selectedPlayer)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 font-display text-xs font-extrabold uppercase text-white shadow transition hover:bg-rose-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Skull className="h-3.5 w-3.5" aria-hidden />
                      Eliminate
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
