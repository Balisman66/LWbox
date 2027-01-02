'use client'

import { Canvas, useLoader } from '@react-three/fiber'
import { startTransition, useCallback, useEffect, useRef, useState } from 'react'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { GameEngine } from '@/lib/game/engine'
import { runLuaWorld } from '@/lib/lua/runtime'
import { createTextureBundle, type TextureBundle } from '@/lib/game/textures'
import { loadAppleAsset, type AppleAsset } from '@/lib/game/apple'
import { playSfx, unlockAudio } from '@/lib/game/sfx'
import { clearRegenerableCachesOnLaunch, runWhenIdle } from '@/lib/game/cacheCleanup'
import { prewarmRuntimeWorker } from '@/lib/game/runtimeWorker'
import { characterById, type CharacterId } from '@/lib/game/characters'
import {
  getShopItem,
  ROBUX_KILL_BOUNTY,
  ROBUX_WIN_BONUS,
  sameEquippedGear,
  type EquippedGear,
  type ShopItem,
} from '@/lib/shop/catalog'
import { Scene, type ShotHitResult } from './Scene'
import { Hud } from './Hud'
import { CharacterMenu, CharacterMenuButton } from './CharacterMenu'
import { HOUSE_URL, SPAWN_PAD_URL } from './ClassicScenery'
import { BOY_URL, GIRL_URL } from './ClassicAvatar'
import { TouchControls } from './TouchControls'
import { LoadingOverlay, MenuOverlay, RotateOverlay, Toast, WinOverlay } from './Overlays'
import { useFirebaseAuth } from './FirebaseProvider'
import { OnlinePlayersBadge } from './OnlinePanel'
import { UsernameModal } from './UsernameModal'
import { ShopModal } from './ShopModal'
import { CombatOverlay } from './CombatOverlay'
import { AdminMenu } from './AdminMenu'
import { ChatPanel } from './ChatPanel'
import { AlertBanner } from './AlertBanner'
import { parseWeatherCommandAlert, WEATHER_ALERT_PREFIX, type WeatherMode } from './WeatherSystem'
import {
  applyExpGain,
  EXP_PER_APPLE,
  EXP_PER_KILL,
  EXP_PER_WIN,
  expNeededForLevel,
  fetchAllPlayersForAdmin,
  getPlayerProfile,
  HEARTBEAT_INTERVAL_MS,
  isAdminUser,
  joinOnlineWorld,
  leaveOnlineWorld,
  MAX_LEVEL,
  sanitizeDisplayName,
  sanitizePhotoUrl,
  savePlayerUsername,
  signInWithGoogleForOnline,
  signOutOnline,
  subscribeOnlinePlayers,
  suggestUsername,
  SYNC_INTERVAL_MS,
  syncPlayerPresence,
  updatePlayerInvisible,
  type PlayerProfileRecord,
  type PlayerSyncState,
  type RemotePlayer,
} from '@/lib/firebase/presence'
import {
  adminGrantRobux,
  claimKillBounty,
  earnRobux,
  loadOrCreateWallet,
  purchaseShopItem,
  reportDeathToKiller,
  saveEquippedGear,
  sendCombatHit,
  subscribeIncomingHits,
  subscribeMyKills,
  subscribeWallet,
  syncCombatStats,
  type WalletData,
} from '@/lib/firebase/economy'
import { auth } from '@/lib/firebase/client'
import { FirestoreTimeoutError, formatFriendlyOnlineError } from '@/lib/firebase/errors'
import {
  adminDropRobuxRain,
  adminGrantItemToPlayer,
  adminGrantRobuxToPlayer,
  adminSendAction,
  adminToggleCommandMode,
  adminUpdatePlayerLevelDirect,
  BUBBLE_DURATION_MS,
  deleteChatMessage,
  pickRandomFarSpot,
  sendChatMessage,
  sendExpulseCommand,
  sendServerAlert,
  subscribeAdminActions,
  subscribeChatMessages,
  subscribeRobuxDrops,
  subscribeServerAlerts,
  syncPlayerLevel,
  type ChatMessageRecord,
  type RobuxDropRecord,
  type ServerAlertRecord,
} from '@/lib/firebase/adminChat'
import {
  deleteMinecraftSkin,
  loadMinecraftSkin,
  renderMinecraftPortraitDataUrl,
  replaceMinecraftSkin,
  validateAndNormalizeMinecraftSkinFile,
} from '@/lib/firebase/minecraftSkin'
import {
  adminSaveWorldSettings,
  DEFAULT_WORLD_SETTINGS,
  subscribeWorldSettings,
  type GraffitiWallTheme,
  type HousesTheme,
  type TerrainTheme,
  type TreesTheme,
  type WorldSettings,
} from '@/lib/firebase/worldSettings'
import type { User } from 'firebase/auth'

type Phase = 'loading' | 'ready' | 'error'

const DOUBLE_TAP_MS = 320
const DOUBLE_TAP_DIST = 40
const DRAG_SLOP = 12

export default function GameClient() {
  const [phase, setPhase] = useState<Phase>('loading')
  const [errorMsg, setErrorMsg] = useState('')
  const [textures, setTextures] = useState<TextureBundle | null>(null)
  const [appleAsset, setAppleAsset] = useState<AppleAsset | null>(null)
  const [started, setStarted] = useState(false)
  const [win, setWin] = useState<{ title: string; subtitle: string } | null>(null)
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null)
  const [flash, setFlash] = useState(0)
  const [isTouch, setIsTouch] = useState(false)
  const [isPortrait, setIsPortrait] = useState(false)
  const [character, setCharacter] = useState<CharacterId>('emo')
  const [charMenu, setCharMenu] = useState(false)
  const [customMcSkin, setCustomMcSkin] = useState<{
    dataUrl: string
    portraitUrl: string
    fileName: string
  } | null>(null)
  const [mcSkinBusy, setMcSkinBusy] = useState(false)
  const [mcSkinError, setMcSkinError] = useState<string | null>(null)
  const [onlineMode, setOnlineMode] = useState(false)
  const [onlineJoining, setOnlineJoining] = useState(false)
  const [onlineError, setOnlineError] = useState<string | null>(null)
  const [onlinePlayers, setOnlinePlayers] = useState<RemotePlayer[]>([])
  const [customUsername, setCustomUsername] = useState<string | null>(null)
  const [usernameModal, setUsernameModal] = useState<{ open: boolean; canCancel: boolean; initial: string }>({
    open: false,
    canCancel: false,
    initial: 'LegalPlayer',
  })
  const [usernameSaving, setUsernameSaving] = useState(false)
  const [usernameError, setUsernameError] = useState<string | null>(null)

  // Shop, Robux Economy & Custom Outfit state
  const [shopOpen, setShopOpen] = useState(false)
  const [robux, setRobux] = useState(0)
  const [purchasedItems, setPurchasedItems] = useState<string[]>([])
  const [equipped, setEquipped] = useState<EquippedGear>({})
  const [busyItemId, setBusyItemId] = useState<string | null>(null)

  // PvP Combat state
  const [hp, setHp] = useState(100)
  const [kills, setKills] = useState(0)
  const [deaths, setDeaths] = useState(0)
  const [level, setLevel] = useState(1)
  const [exp, setExp] = useState(0)
  const [trophies, setTrophies] = useState(0)
  const [ammo, setAmmo] = useState(12)
  const [reloading, setReloading] = useState(false)
  const [shotNonce, setShotNonce] = useState(0)
  const [hitmarker, setHitmarker] = useState<'none' | 'body' | 'head'>('none')
  const [damageFlash, setDamageFlash] = useState(0)

  // Admin Menu & Robux Rain state
  const [adminOpen, setAdminOpen] = useState(false)
  const [adminPlayers, setAdminPlayers] = useState<RemotePlayer[]>([])
  const [adminLoading, setAdminLoading] = useState(false)
  const [adminBusy, setAdminBusy] = useState(false)
  const [robuxDrops, setRobuxDrops] = useState<RobuxDropRecord[]>([])

  // Roblox-style Chat & Speech Bubbles state
  const [chatOpen, setChatOpen] = useState(false)
  const [chatMessages, setChatMessages] = useState<ChatMessageRecord[]>([])
  const [chatUnread, setChatUnread] = useState(0)
  const [chatBubbles, setChatBubbles] = useState<Record<string, string>>({})

  // Command Mode, Fly, Invisible & Global Alert Banner state
  const [commandsEnabled, setCommandsEnabled] = useState(false)
  const [flying, setFlying] = useState(false)
  const [invisible, setInvisible] = useState(false)
  const [weather, setWeather] = useState<WeatherMode>('day')
  const [worldSettings, setWorldSettings] = useState<WorldSettings>(DEFAULT_WORLD_SETTINGS)
  const [activeAlert, setActiveAlert] = useState<ServerAlertRecord | null>(null)

  const weatherRef = useRef<WeatherMode>('day')
  const worldSettingsRef = useRef<WorldSettings>(DEFAULT_WORLD_SETTINGS)
  worldSettingsRef.current = worldSettings
  const dropSeqRef = useRef(0)

  const pendingJoinUserRef = useRef<User | null>(null)
  const loadedOnlineCacheRef = useRef<{
    uid: string
    wallet: WalletData
    profile: PlayerProfileRecord | null
  } | null>(null)
  const { user, authReady } = useFirebaseAuth()
  const engineRef = useRef<GameEngine | null>(null)
  const toastId = useRef(0)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number } | null>(null)
  const tap = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null)
  const charMenuRef = useRef(false)
  const shopOpenRef = useRef(false)
  const adminOpenRef = useRef(false)
  const chatOpenRef = useRef(false)
  const chatFocusedRef = useRef(false)
  const lastSeenChatIdRef = useRef<string | null>(null)
  const usernameModalOpenRef = useRef(false)
  const customUsernameRef = useRef<string | null>(null)
  const characterRef = useRef<CharacterId>('emo')
  const equippedRef = useRef<EquippedGear>({})
  const robuxRef = useRef(0)
  const hpRef = useRef(100)
  const killsRef = useRef(0)
  const deathsRef = useRef(0)
  const levelRef = useRef(1)
  const expRef = useRef(0)
  const trophiesRef = useRef(0)
  const seenDropToastIdsRef = useRef<Set<string>>(new Set())
  const ammoRef = useRef(12)
  const reloadingRef = useRef(false)
  const lastShotAtRef = useRef(0)
  const reloadTimerRef = useRef<number | null>(null)
  const userRef = useRef<User | null>(null)
  const onlineModeRef = useRef(false)
  const onlinePlayersRef = useRef<RemotePlayer[]>([])
  const commandsEnabledRef = useRef(false)
  const flyingRef = useRef(false)
  const invisibleRef = useRef(false)
  const seenAlertIdsRef = useRef<Set<string>>(new Set())
  const alertTimerRef = useRef<number | null>(null)
  const lastSyncedRef = useRef<{ state: PlayerSyncState; at: number } | null>(null)
  const syncInFlightRef = useRef(false)

  useEffect(() => {
    clearRegenerableCachesOnLaunch()
    unlockAudio()
    const cancelWarmWorker = runWhenIdle(() => {
      prewarmRuntimeWorker()
    }, 900)
    const blockSelect = (e: Event) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return
      e.preventDefault()
    }
    const blockContext = (e: Event) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      e.preventDefault()
    }
    document.addEventListener('selectstart', blockSelect, { capture: true })
    document.addEventListener('contextmenu', blockContext, { capture: true })
    return () => {
      cancelWarmWorker()
      document.removeEventListener('selectstart', blockSelect, { capture: true })
      document.removeEventListener('contextmenu', blockContext, { capture: true })
    }
  }, [])

  useEffect(() => { characterRef.current = character }, [character])
  useEffect(() => { charMenuRef.current = charMenu }, [charMenu])
  useEffect(() => { shopOpenRef.current = shopOpen }, [shopOpen])
  useEffect(() => { adminOpenRef.current = adminOpen }, [adminOpen])
  useEffect(() => { chatOpenRef.current = chatOpen }, [chatOpen])
  useEffect(() => { usernameModalOpenRef.current = usernameModal.open }, [usernameModal.open])
  useEffect(() => { customUsernameRef.current = customUsername }, [customUsername])
  useEffect(() => { equippedRef.current = equipped }, [equipped])
  useEffect(() => { robuxRef.current = robux }, [robux])
  useEffect(() => { hpRef.current = hp }, [hp])
  useEffect(() => { killsRef.current = kills }, [kills])
  useEffect(() => { deathsRef.current = deaths }, [deaths])
  useEffect(() => { levelRef.current = level }, [level])
  useEffect(() => { expRef.current = exp }, [exp])
  useEffect(() => { trophiesRef.current = trophies }, [trophies])
  useEffect(() => { ammoRef.current = ammo }, [ammo])
  useEffect(() => { reloadingRef.current = reloading }, [reloading])
  useEffect(() => { userRef.current = user }, [user])
  useEffect(() => { onlineModeRef.current = onlineMode }, [onlineMode])
  useEffect(() => { onlinePlayersRef.current = onlinePlayers }, [onlinePlayers])
  useEffect(() => { commandsEnabledRef.current = commandsEnabled }, [commandsEnabled])
  useEffect(() => { flyingRef.current = flying }, [flying])
  useEffect(() => { invisibleRef.current = invisible }, [invisible])
  useEffect(() => { weatherRef.current = weather }, [weather])

  // Keep engine immortality strictly synced with verified Admin status
  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.immortal = isAdminUser(user)
    }
    if (isAdminUser(user)) {
      setHp(100)
      hpRef.current = 100
      setCommandsEnabled(true)
      commandsEnabledRef.current = true
    } else if (!user) {
      setCommandsEnabled(false)
      commandsEnabledRef.current = false
    }
  }, [user, phase])

  // Keep ammo magazine in sync when switching weapons
  const activeWeapon = getShopItem(equipped.weapon)
  useEffect(() => {
    if (reloadTimerRef.current) {
      window.clearTimeout(reloadTimerRef.current)
      reloadTimerRef.current = null
    }
    setReloading(false)
    reloadingRef.current = false
    const mag = activeWeapon?.weapon?.magSize ?? 0
    setAmmo(mag)
    ammoRef.current = mag
  }, [activeWeapon?.id, activeWeapon?.weapon?.magSize])

  // Mobile landscape check
  useEffect(() => {
    const mq = window.matchMedia('(orientation: portrait)')
    const update = () => setIsPortrait(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  // Preload classic GLTF models once ready
  useEffect(() => {
    if (phase !== 'ready') return
    for (const url of [HOUSE_URL, SPAWN_PAD_URL, GIRL_URL, BOY_URL]) useLoader.preload(GLTFLoader, url)
  }, [phase])

  // Restore saved Robux wallet & outfit automatically when Google user is already signed in
  useEffect(() => {
    if (!authReady || !user?.emailVerified) {
      loadedOnlineCacheRef.current = null
      return
    }
    let active = true

    ;(async () => {
      try {
        const [wallet, profile] = await Promise.all([
          loadOrCreateWallet(user),
          getPlayerProfile(user.uid),
        ])
        if (!active) return
        loadedOnlineCacheRef.current = { uid: user.uid, wallet, profile }
        setRobux(wallet.robux)
        setPurchasedItems(wallet.purchasedItems)
        if (profile) {
          setEquipped(profile.equipped)
          setCharacter(profile.character)
          setKills(profile.kills)
          setDeaths(profile.deaths)
          setLevel(profile.level)
          levelRef.current = profile.level
          setExp(profile.exp)
          expRef.current = profile.exp
          setTrophies(profile.trophies)
          trophiesRef.current = profile.trophies
          const allowCmd = isAdminUser(user) || profile.commandsEnabled
          setCommandsEnabled(allowCmd)
          commandsEnabledRef.current = allowCmd
          setInvisible(profile.invisible)
          invisibleRef.current = profile.invisible
          if (engineRef.current) engineRef.current.invisible = profile.invisible
          if (profile.usernameSet) {
            setCustomUsername(profile.displayName)
            customUsernameRef.current = profile.displayName
          }
        }
      } catch {
        // Handled when user actively signs in / interacts with shop
      }
    })()

    const unsubWallet = subscribeWallet(
      user.uid,
      (w) => {
        if (!active) return
        setRobux(w.robux)
        setPurchasedItems(w.purchasedItems)
      },
      () => {},
    )

    return () => {
      active = false
      unsubWallet()
    }
  }, [authReady, user])

  // Restore saved custom Minecraft skin from Firebase when verified Google user is signed in
  useEffect(() => {
    if (!authReady) return
    if (!user?.emailVerified) {
      setCustomMcSkin(null)
      setMcSkinError(null)
      return
    }
    let active = true
    ;(async () => {
      try {
        const record = await loadMinecraftSkin(user.uid)
        if (!active) return
        if (!record) {
          setCustomMcSkin(null)
          return
        }
        const portraitUrl = await renderMinecraftPortraitDataUrl(record.skinDataUrl)
        if (!active) return
        setCustomMcSkin({
          dataUrl: record.skinDataUrl,
          portraitUrl,
          fileName: record.fileName,
        })
      } catch {
        // Keep default Minecraft skin if rules are not deployed or transient read fails
      }
    })()
    return () => {
      active = false
    }
  }, [authReady, user])

  const gainExp = useCallback(async (amount: number, label?: string) => {
    if (amount <= 0) return
    const res = applyExpGain(levelRef.current, expRef.current, amount)
    levelRef.current = res.level
    expRef.current = res.exp
    setLevel(res.level)
    setExp(res.exp)
    if (res.leveledUp) {
      playSfx('win')
      setToast({
        text: `Level Up! Lv. ${res.level}${label ? ` · ${label}` : ''}`,
        id: ++toastId.current,
      })
    } else if (label) {
      setToast({ text: `${label} (+${amount} EXP)`, id: ++toastId.current })
    }
    const u = userRef.current
    if (u?.emailVerified && onlineModeRef.current) {
      try {
        await syncPlayerLevel(u, res.level, res.exp)
      } catch {
        // Keep local progress and sync on next heartbeat
      }
    }
  }, [])

  const awardRobux = useCallback(async (amount: number, reason?: string) => {
    const u = userRef.current
    if (!u?.emailVerified || amount <= 0) return
    try {
      await earnRobux(u, amount)
      if (reason) {
        setToast({ text: `${reason} (+${amount} R$)`, id: ++toastId.current })
      }
    } catch {
      // Ignore transient earn write errors
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const engine = new GameEngine()
    engine.immortal = isAdminUser(userRef.current)
    engineRef.current = engine
    engine.events = {
      onMessage: (text) => setToast({ text, id: ++toastId.current }),
      onDeath: () => {
        setFlash((n) => n + 1)
        setHp(100)
        hpRef.current = 100
        setToast({ text: '¡Ups! Vuelves al último checkpoint', id: ++toastId.current })
      },
      onWin: (title, subtitle) => {
        const nextTrophies = trophiesRef.current + 1
        trophiesRef.current = nextTrophies
        setTrophies(nextTrophies)
        try {
          window.localStorage.setItem('legal_world_trophies', String(nextTrophies))
        } catch {
          // ignore storage errors
        }
        setWin({ title, subtitle })
        void awardRobux(ROBUX_WIN_BONUS, 'Victory Bonus')
        void gainExp(EXP_PER_WIN, `Trophy #${nextTrophies}`)
        const u = userRef.current
        if (u?.emailVerified && onlineModeRef.current) {
          void syncPlayerLevel(u, levelRef.current, expRef.current, nextTrophies).catch(() => {})
        }
      },
      onSfx: (name) => playSfx(name),
      onCoinCollected: (n) => {
        void gainExp(n * EXP_PER_APPLE)
      },
    }
    setIsTouch(window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0)
    try {
      const savedLocalTrophies = Number(window.localStorage.getItem('legal_world_trophies') ?? '0')
      if (Number.isFinite(savedLocalTrophies) && savedLocalTrophies > 0) {
        trophiesRef.current = Math.floor(savedLocalTrophies)
        setTrophies(Math.floor(savedLocalTrophies))
      }
    } catch {
      // ignore storage errors
    }

    ;(async () => {
      try {
        setTextures(createTextureBundle())
        void loadAppleAsset()
          .then((asset) => {
            if (!cancelled) setAppleAsset(asset)
          })
          .catch(() => {})
        const sources = await Promise.all(
          ['/lua/world.lua', '/lua/game.lua'].map(async (url) => {
            const res = await fetch(url, { cache: 'no-store' })
            if (!res.ok) throw new Error(`No se pudo cargar ${url}`)
            return { name: url, code: await res.text() }
          }),
        )
        const world = await runLuaWorld(sources, () => engine.makeLuaPlayer())
        if (cancelled) {
          world.dispose()
          return
        }
        engine.setWorld(world)
        ;(window as unknown as { __legalEngine?: GameEngine }).__legalEngine = engine
        setPhase('ready')
      } catch (err) {
        if (cancelled) return
        setErrorMsg(err instanceof Error ? err.message : String(err))
        setPhase('error')
      }
    })()

    return () => {
      cancelled = true
      engineRef.current?.world?.dispose()
    }
  }, [awardRobux, gainExp])

  const buildSyncState = useCallback(
    (
      engine: GameEngine,
      activeUser: User,
      charId: CharacterId,
      usernameOverride?: string | null,
      usernameConfirmed?: boolean,
      equippedOverride?: EquippedGear,
    ): PlayerSyncState => {
      const chosen = usernameOverride ?? customUsernameRef.current
      return {
        displayName: sanitizeDisplayName(
          chosen ?? activeUser.displayName ?? activeUser.email?.split('@')[0],
        ),
        usernameSet: usernameConfirmed ?? Boolean(chosen),
        isAdmin: isAdminUser(activeUser),
        character: charId,
        photoUrl: sanitizePhotoUrl(activeUser.photoURL),
        equipped: equippedOverride ?? equippedRef.current,
        hp: isAdminUser(activeUser) ? 100 : hpRef.current,
        kills: killsRef.current,
        deaths: deathsRef.current,
        level: levelRef.current,
        exp: expRef.current,
        trophies: trophiesRef.current,
        x: engine.pos.x,
        y: engine.pos.y,
        z: engine.pos.z,
        facing: engine.facing,
        speed: Math.hypot(engine.vel.x, engine.vel.z),
        grounded: engine.grounded,
        coins: engine.coins,
        checkpoint: engine.checkpoint,
        zone: engine.zone(),
        invisible: invisibleRef.current,
      }
    },
    [],
  )

  const reloadWeapon = useCallback(() => {
    const w = getShopItem(equippedRef.current.weapon)
    if (!w?.weapon || reloadingRef.current) return
    if (ammoRef.current >= w.weapon.magSize) return
    setReloading(true)
    reloadingRef.current = true
    playSfx('reload')
    if (reloadTimerRef.current) window.clearTimeout(reloadTimerRef.current)
    reloadTimerRef.current = window.setTimeout(() => {
      setAmmo(w.weapon!.magSize)
      ammoRef.current = w.weapon!.magSize
      setReloading(false)
      reloadingRef.current = false
      reloadTimerRef.current = null
    }, w.weapon.reloadSec * 1000)
  }, [])

  const triggerShoot = useCallback(() => {
    const w = getShopItem(equippedRef.current.weapon)
    if (
      !w?.weapon ||
      reloadingRef.current ||
      charMenuRef.current ||
      shopOpenRef.current ||
      adminOpenRef.current ||
      chatFocusedRef.current ||
      usernameModalOpenRef.current
    ) return
    const now = performance.now()
    if (now - lastShotAtRef.current < w.weapon.fireRateMs) return
    if (ammoRef.current <= 0) {
      reloadWeapon()
      return
    }
    lastShotAtRef.current = now
    const nextAmmo = ammoRef.current - 1
    ammoRef.current = nextAmmo
    setAmmo(nextAmmo)
    unlockAudio()
    playSfx(w.weapon.sfx)
    setShotNonce((n) => n + 1)
    if (nextAmmo <= 0) {
      reloadWeapon()
    }
  }, [reloadWeapon])

  const handleShotResult = useCallback((res: ShotHitResult) => {
    if (!res.hitUid || res.damage <= 0) return
    setHitmarker(res.headshot ? 'head' : 'body')
    playSfx(res.headshot ? 'headshot' : 'hitmarker')
    window.setTimeout(() => setHitmarker('none'), 140)

    const u = userRef.current
    if (!onlineModeRef.current || !u?.emailVerified) return
    const myName = sanitizeDisplayName(
      customUsernameRef.current ?? u.displayName ?? u.email?.split('@')[0],
    )
    void sendCombatHit({
      attackerUid: u.uid,
      attackerName: myName,
      targetUid: res.hitUid,
      weaponId: res.weaponId,
      damage: res.damage,
      headshot: res.headshot,
    }).catch(() => {})
  }, [])

  // Subscribe to online players, incoming PvP hits, kill bounties, and sync presence
  const activeUid = onlineMode && user?.emailVerified ? user.uid : null
  useEffect(() => {
    if (!authReady || !activeUid || !user) {
      setOnlinePlayers([])
      return
    }
    const engine = engineRef.current
    if (!engine) return

    let active = true
    const unsubPlayers = subscribeOnlinePlayers(
      (players) => {
        if (!active) return
        setOnlinePlayers(players)
        const me = players.find((p) => p.uid === activeUid)
        if (me) {
          const allowed = isAdminUser(user) || me.commandsEnabled
          if (allowed !== commandsEnabledRef.current) {
            commandsEnabledRef.current = allowed
            setCommandsEnabled(allowed)
            if (allowed) {
              setToast({ text: 'Command Mode enabled by Admin!', id: ++toastId.current })
            } else {
              setToast({ text: 'Command Mode disabled by Admin.', id: ++toastId.current })
              if (flyingRef.current) {
                flyingRef.current = false
                setFlying(false)
                if (engineRef.current) engineRef.current.flying = false
              }
              if (invisibleRef.current) {
                invisibleRef.current = false
                setInvisible(false)
                if (engineRef.current) engineRef.current.invisible = false
                void updatePlayerInvisible(user, false).catch(() => {})
              }
            }
          }
        }
      },
      (err) => {
        if (!active) return
        const msg = err instanceof Error ? err.message : String(err)
        if (msg.includes('Quota exceeded')) {
          setToast({ text: 'Cuota diaria de Firestore alcanzada. Modo local activo.', id: ++toastId.current })
          setOnlineMode(false)
        } else {
          setToast({ text: 'Error al sincronizar jugadores online', id: ++toastId.current })
        }
      },
    )

    // Listen for shots landing on US (Admin is IMMORTAL!)
    const unsubHits = subscribeIncomingHits(
      activeUid,
      (hit) => {
        if (!active || !engineRef.current) return
        if (isAdminUser(user)) {
          setHp(100)
          hpRef.current = 100
          setToast({
            text: `Blocked shot from ${hit.attackerName} (IMMORTAL)`,
            id: ++toastId.current,
          })
          return
        }
        setDamageFlash((n) => n + 1)
        const nextHp = Math.max(0, hpRef.current - hit.damage)
        hpRef.current = nextHp
        setHp(nextHp)
        if (nextHp <= 0) {
          const nextDeaths = deathsRef.current + 1
          deathsRef.current = nextDeaths
          setDeaths(nextDeaths)
          const myName = sanitizeDisplayName(
            customUsernameRef.current ?? user.displayName ?? user.email?.split('@')[0],
          )
          void reportDeathToKiller({
            killerUid: hit.attackerUid,
            victimUid: activeUid,
            victimName: myName,
            weaponId: hit.weaponId,
          }).catch(() => {})
          engineRef.current.applyCombatKill(true)
          setFlash((n) => n + 1)
          setHp(100)
          hpRef.current = 100
          setToast({
            text: hit.headshot
              ? `Eliminated by ${hit.attackerName} (HEADSHOT!)`
              : `Eliminated by ${hit.attackerName}!`,
            id: ++toastId.current,
          })
          void syncCombatStats(user, 100, killsRef.current, nextDeaths).catch(() => {})
        } else {
          setToast({
            text: `-${hit.damage} HP from ${hit.attackerName}${hit.headshot ? ' (HEADSHOT)' : ''}`,
            id: ++toastId.current,
          })
          void syncCombatStats(user, nextHp, killsRef.current, deathsRef.current).catch(() => {})
        }
      },
      () => {},
    )

    // Listen for live admin actions targeting US (kill / grant_level)
    const unsubAdminActions = subscribeAdminActions(
      activeUid,
      (action) => {
        if (!active || !engineRef.current) return
        if (action.type === 'kill') {
          if (isAdminUser(user)) {
            setToast({ text: 'Admin is Immortal!', id: ++toastId.current })
            return
          }
          const nextDeaths = deathsRef.current + 1
          deathsRef.current = nextDeaths
          setDeaths(nextDeaths)
          engineRef.current.applyCombatKill(true)
          setFlash((n) => n + 1)
          setHp(100)
          hpRef.current = 100
          setToast({ text: 'Eliminated by Admin!', id: ++toastId.current })
          void syncCombatStats(user, 100, killsRef.current, nextDeaths).catch(() => {})
        } else if (action.type === 'grant_level') {
          const addLv = Math.max(1, action.amount || 1)
          const nextLv = Math.min(MAX_LEVEL, levelRef.current + addLv)
          levelRef.current = nextLv
          setLevel(nextLv)
          playSfx('win')
          setToast({
            text: `Admin granted +${addLv} Level! (Lv. ${nextLv})`,
            id: ++toastId.current,
          })
          void syncPlayerLevel(user, nextLv, expRef.current).catch(() => {})
        } else if (action.type === 'expulse') {
          if (isAdminUser(user)) {
            setToast({ text: 'Admin cannot be expulsed!', id: ++toastId.current })
            return
          }
          setFlying(false)
          flyingRef.current = false
          setInvisible(false)
          invisibleRef.current = false
          if (engineRef.current) {
            engineRef.current.flying = false
            engineRef.current.invisible = false
            engineRef.current.resetInput()
          }
          setOnlineMode(false)
          setStarted(false)
          setAdminOpen(false)
          setShopOpen(false)
          setCharMenu(false)
          setChatOpen(false)
          void leaveOnlineWorld(activeUid).catch(() => {})
          setToast({ text: 'You were expulsed from the room.', id: ++toastId.current })
        }
      },
      () => {},
    )

    // Listen for confirmed eliminations so WE earn kill bounty + kill count + EXP
    const unsubKills = subscribeMyKills(
      activeUid,
      (kill) => {
        if (!active) return
        void (async () => {
          try {
            await claimKillBounty(kill.id)
            const nextKills = killsRef.current + 1
            killsRef.current = nextKills
            setKills(nextKills)
            playSfx('kill')
            await earnRobux(user, ROBUX_KILL_BOUNTY)
            await syncCombatStats(user, hpRef.current, nextKills, deathsRef.current)
            void gainExp(EXP_PER_KILL, `Eliminated ${kill.victimName} (+${ROBUX_KILL_BOUNTY} R$)`)
          } catch {
            // Already claimed or network blip
          }
        })()
      },
      () => {},
    )

    const pushSync = async (force = false) => {
      if (!active || syncInFlightRef.current) return
      const current = buildSyncState(engine, user, characterRef.current)
      const prev = lastSyncedRef.current
      const now = Date.now()

      if (!force && prev) {
        const dist = Math.hypot(current.x - prev.state.x, current.y - prev.state.y, current.z - prev.state.z)
        const dFacing = Math.abs(Math.atan2(Math.sin(current.facing - prev.state.facing), Math.cos(current.facing - prev.state.facing)))
        const sameMeta =
          current.displayName === prev.state.displayName &&
          current.isAdmin === prev.state.isAdmin &&
          current.character === prev.state.character &&
          sameEquippedGear(current.equipped, prev.state.equipped) &&
          current.hp === prev.state.hp &&
          current.kills === prev.state.kills &&
          current.deaths === prev.state.deaths &&
          current.level === prev.state.level &&
          current.exp === prev.state.exp &&
          current.trophies === prev.state.trophies &&
          current.coins === prev.state.coins &&
          current.checkpoint === prev.state.checkpoint &&
          current.zone === prev.state.zone &&
          current.grounded === prev.state.grounded &&
          Boolean(current.invisible) === Boolean(prev.state.invisible)
        if (dist < 0.35 && dFacing < 0.15 && sameMeta && now - prev.at < HEARTBEAT_INTERVAL_MS) {
          return
        }
      }

      syncInFlightRef.current = true
      try {
        await syncPlayerPresence(user, current)
        lastSyncedRef.current = { state: current, at: now }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (msg.includes('Quota exceeded')) {
          setToast({ text: 'Cuota diaria de Firestore alcanzada. Modo local activo.', id: ++toastId.current })
          setOnlineMode(false)
        }
      } finally {
        syncInFlightRef.current = false
      }
    }

    const intervalId = window.setInterval(() => {
      void pushSync(false)
    }, SYNC_INTERVAL_MS)

    const handlePageHide = () => {
      void leaveOnlineWorld(activeUid).catch(() => {})
    }
    window.addEventListener('pagehide', handlePageHide)

    return () => {
      active = false
      window.clearInterval(intervalId)
      window.removeEventListener('pagehide', handlePageHide)
      unsubPlayers()
      unsubHits()
      unsubAdminActions()
      unsubKills()
      void leaveOnlineWorld(activeUid).catch(() => {})
    }
  }, [authReady, activeUid, user, buildSyncState, gainExp])

  // Subscribe to Roblox-style room chat messages & keep 7s floating head bubbles synced
  useEffect(() => {
    if (!authReady || !user?.emailVerified) {
      setChatMessages([])
      setChatBubbles({})
      return
    }
    let latestMsgs: ChatMessageRecord[] = []
    const refreshBubbles = () => {
      const now = Date.now()
      const next: Record<string, string> = {}
      for (const m of latestMsgs) {
        if (now - m.createdAtMs <= BUBBLE_DURATION_MS) {
          next[m.uid] = m.text
        }
      }
      setChatBubbles((prev) => {
        const prevKeys = Object.keys(prev)
        const nextKeys = Object.keys(next)
        if (
          prevKeys.length === nextKeys.length &&
          nextKeys.every((k) => prev[k] === next[k])
        ) {
          return prev
        }
        return next
      })
    }

    const unsubChat = subscribeChatMessages(
      (msgs) => {
        latestMsgs = msgs
        setChatMessages(msgs)
        const newest = msgs[msgs.length - 1]
        if (newest && newest.id !== lastSeenChatIdRef.current) {
          const hadPrev = lastSeenChatIdRef.current !== null
          lastSeenChatIdRef.current = newest.id
          if (hadPrev && !chatOpenRef.current && newest.uid !== user.uid) {
            setChatUnread((c) => c + 1)
          }
        }
        refreshBubbles()
      },
      () => {},
    )

    const bubbleTimer = window.setInterval(refreshBubbles, 700)
    return () => {
      unsubChat()
      window.clearInterval(bubbleTimer)
    }
  }, [authReady, user])

  // Subscribe to Admin-triggered Robux sky rain drops
  useEffect(() => {
    if (!authReady || !user?.emailVerified) {
      setRobuxDrops([])
      return
    }
    const unsubDrops = subscribeRobuxDrops(
      (drops) => {
        setRobuxDrops(drops)
        for (const d of drops) {
          if (!seenDropToastIdsRef.current.has(d.id)) {
            seenDropToastIdsRef.current.add(d.id)
            setToast({
              text:
                d.count === 1
                  ? '1 Robux coin dropped far away! Go find it!'
                  : `Robux Rain! ${d.count} coins falling on ${d.targetName}!`,
              id: ++toastId.current,
            })
          }
        }
      },
      () => {},
    )
    return () => unsubDrops()
  }, [authReady, user])

  // Subscribe to permanent global world theme settings (Terrain & Trees)
  useEffect(() => {
    if (!authReady || !user?.emailVerified) {
      return
    }
    const unsubWorld = subscribeWorldSettings(
      (settings) => {
        startTransition(() => {
          setWorldSettings((prev) =>
            prev.terrain === settings.terrain &&
            prev.trees === settings.trees &&
            prev.houses === settings.houses
              ? prev
              : settings,
          )
        })
      },
      () => {},
    )
    return () => unsubWorld()
  }, [authReady, user])

  // Subscribe to global traveling marquee alerts (/alert message)
  useEffect(() => {
    if (!authReady || !user?.emailVerified) {
      setActiveAlert(null)
      return
    }
    const unsubAlerts = subscribeServerAlerts(
      (alerts) => {
        const newest = alerts[0]
        if (!newest) return
        if (seenAlertIdsRef.current.has(newest.id)) return
        seenAlertIdsRef.current.add(newest.id)

        const weatherMode = parseWeatherCommandAlert(newest.message)
        if (weatherMode) {
          if (newest.isAdmin) {
            if (weatherRef.current !== weatherMode) {
              weatherRef.current = weatherMode
              startTransition(() => {
                setWeather(weatherMode)
              })
            }
            const labelMap: Record<WeatherMode, string> = {
              day: 'Clima: Día (normal)',
              rain: 'Clima: Lluvia',
              snow: 'Clima: Nieve',
              matrix: 'Clima: Matrix',
              night: 'Clima: Noche',
            }
            setToast({ text: labelMap[weatherMode], id: ++toastId.current })
          }
          return
        }

        setActiveAlert(newest)
        playSfx('cp')
        if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current)
        alertTimerRef.current = window.setTimeout(() => {
          setActiveAlert((cur) => (cur?.id === newest.id ? null : cur))
          alertTimerRef.current = null
        }, 13_500)
      },
      () => {},
    )
    return () => {
      unsubAlerts()
      if (alertTimerRef.current) {
        window.clearTimeout(alertTimerRef.current)
        alertTimerRef.current = null
      }
    }
  }, [authReady, user])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 2300)
    return () => window.clearTimeout(id)
  }, [toast])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current
      if (e.code === 'Escape') {
        setAdminOpen(false)
        setShopOpen(false)
        setCharMenu(false)
        return
      }
      if (
        !engine ||
        charMenuRef.current ||
        shopOpenRef.current ||
        adminOpenRef.current ||
        chatFocusedRef.current ||
        usernameModalOpenRef.current
      ) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return
      }
      if (target && target.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) {
        return
      }
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          engine.input.forward = true
          e.preventDefault()
          break
        case 'KeyS':
        case 'ArrowDown':
          engine.input.back = true
          e.preventDefault()
          break
        case 'KeyA':
        case 'ArrowLeft':
          engine.input.left = true
          e.preventDefault()
          break
        case 'KeyD':
        case 'ArrowRight':
          engine.input.right = true
          e.preventDefault()
          break
        case 'Space':
          engine.input.jump = true
          e.preventDefault()
          break
        case 'ShiftLeft':
        case 'ShiftRight':
        case 'KeyC':
          engine.input.flyDown = true
          break
        case 'KeyR':
          engine.forceRespawn()
          break
        case 'KeyF':
        case 'KeyE':
          triggerShoot()
          break
        case 'KeyQ':
          reloadWeapon()
          break
        case 'KeyB':
        case 'KeyX':
          if (!e.repeat) engine.breakApart()
          break
        case 'KeyI':
          engine.zoom(-1)
          break
        case 'KeyO':
          engine.zoom(1)
          break
        default:
          break
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current
      if (!engine) return
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          engine.input.forward = false
          break
        case 'KeyS':
        case 'ArrowDown':
          engine.input.back = false
          break
        case 'KeyA':
        case 'ArrowLeft':
          engine.input.left = false
          break
        case 'KeyD':
        case 'ArrowRight':
          engine.input.right = false
          break
        case 'Space':
          engine.input.jump = false
          break
        case 'ShiftLeft':
        case 'ShiftRight':
        case 'KeyC':
          engine.input.flyDown = false
          break
        default:
          break
      }
    }
    const onBlur = () => engineRef.current?.resetInput()
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [triggerShoot, reloadWeapon])

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    unlockAudio()
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // ignore capture failure on synthetic pointers
    }
    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values())
      pinch.current = { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }
      drag.current = null
      tap.current = null
      return
    }
    if (pointers.current.size === 1) {
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
      tap.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
    }
  }, [])

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const p = pointers.current.get(e.pointerId)
    if (!p) return
    p.x = e.clientX
    p.y = e.clientY

    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = Array.from(pointers.current.values())
      const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
      engineRef.current?.pinch(pinch.current.dist / dist)
      pinch.current.dist = dist
      return
    }

    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    d.x = e.clientX
    d.y = e.clientY
    if (tap.current && tap.current.id === e.pointerId && Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) > DRAG_SLOP) {
      tap.current.moved = true
    }
    engineRef.current?.orbit(dx, dy)
  }, [])

  const onPointerEnd = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      pointers.current.delete(e.pointerId)
      if (pointers.current.size < 2) pinch.current = null
      if (drag.current?.id === e.pointerId) drag.current = null

      // Short left-click with a weapon equipped shoots!
      if (
        e.type === 'pointerup' &&
        e.pointerType === 'mouse' &&
        e.button === 0 &&
        tap.current &&
        tap.current.id === e.pointerId &&
        !tap.current.moved &&
        equippedRef.current.weapon
      ) {
        triggerShoot()
      }

      if (e.type === 'pointerup' && e.pointerType !== 'mouse' && tap.current && tap.current.id === e.pointerId && !tap.current.moved) {
        const now = performance.now()
        const prev = lastTap.current
        if (prev && now - prev.t <= DOUBLE_TAP_MS && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) <= DOUBLE_TAP_DIST) {
          engineRef.current?.toggleZoom()
          lastTap.current = null
        } else {
          lastTap.current = { t: now, x: e.clientX, y: e.clientY }
        }
      }
      if (tap.current && tap.current.id === e.pointerId) tap.current = null
    },
    [triggerShoot],
  )

  const onWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1)
    engineRef.current?.zoom(px / 100)
  }, [])

  const play = useCallback(() => {
    const engine = engineRef.current
    if (!engine) return
    unlockAudio()
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    engine.start()
    setStarted(true)
  }, [])

  const enterOnlineWorld = useCallback(
    async (
      signedInUser: User,
      chosenName: string,
      prefetched?: { wallet?: WalletData; profile?: PlayerProfileRecord | null },
    ) => {
      const engine = engineRef.current
      if (!engine) return

      const cached =
        loadedOnlineCacheRef.current?.uid === signedInUser.uid
          ? loadedOnlineCacheRef.current
          : null

      let wallet = prefetched?.wallet ?? cached?.wallet
      let profile =
        prefetched && 'profile' in prefetched
          ? (prefetched.profile ?? null)
          : cached?.profile

      if (!wallet || profile === undefined) {
        const [loadedWallet, loadedProfile] = await Promise.all([
          wallet ? Promise.resolve(wallet) : loadOrCreateWallet(signedInUser),
          profile !== undefined ? Promise.resolve(profile) : getPlayerProfile(signedInUser.uid),
        ])
        wallet = loadedWallet
        profile = loadedProfile
      }

      loadedOnlineCacheRef.current = { uid: signedInUser.uid, wallet, profile }
      setRobux(wallet.robux)
      setPurchasedItems(wallet.purchasedItems)
      const savedEquipped = profile?.equipped ?? equippedRef.current
      const savedChar = profile?.character ?? characterRef.current
      setEquipped(savedEquipped)
      equippedRef.current = savedEquipped
      setCharacter(savedChar)
      characterRef.current = savedChar
      if (profile) {
        setKills(profile.kills)
        killsRef.current = profile.kills
        setDeaths(profile.deaths)
        deathsRef.current = profile.deaths
        setLevel(profile.level)
        levelRef.current = profile.level
        setExp(profile.exp)
        expRef.current = profile.exp
        const bestTrophies = Math.max(profile.trophies, trophiesRef.current)
        setTrophies(bestTrophies)
        trophiesRef.current = bestTrophies
        const allowCmd = isAdminUser(signedInUser) || profile.commandsEnabled
        setCommandsEnabled(allowCmd)
        commandsEnabledRef.current = allowCmd
        setInvisible(profile.invisible)
        invisibleRef.current = profile.invisible
        engine.invisible = profile.invisible
      }

      const initial = buildSyncState(engine, signedInUser, savedChar, chosenName, true, savedEquipped)
      let joinedSlow = false
      try {
        await joinOnlineWorld(signedInUser, initial, { knownExists: Boolean(profile) })
      } catch (err) {
        const raw = err instanceof Error ? err.message : ''
        if (err instanceof FirestoreTimeoutError || raw.toLowerCase().includes('tiempo de espera')) {
          joinedSlow = true
        } else {
          throw err
        }
      }
      customUsernameRef.current = initial.displayName
      setCustomUsername(initial.displayName)
      lastSyncedRef.current = joinedSlow ? null : { state: initial, at: Date.now() }
      setOnlineMode(true)
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      engine.start()
      setStarted(true)
      setToast({
        text: joinedSlow
          ? `Entraste como ${initial.displayName} (sincronizando…)`
          : isAdminUser(signedInUser)
            ? `¡Admin ${initial.displayName} verificado!`
            : `¡Online como ${initial.displayName}!`,
        id: ++toastId.current,
      })
    },
    [buildSyncState],
  )

  const playOnline = useCallback(async () => {
    const engine = engineRef.current
    if (!engine || onlineJoining) return
    unlockAudio()
    setOnlineError(null)
    setOnlineJoining(true)

    try {
      const signedInUser = user?.emailVerified
        ? user
        : auth.currentUser?.emailVerified
          ? auth.currentUser
          : await signInWithGoogleForOnline()
      if (!signedInUser.emailVerified) {
        throw new Error('Tu cuenta de Google debe tener el correo verificado.')
      }

      const cached =
        loadedOnlineCacheRef.current?.uid === signedInUser.uid
          ? loadedOnlineCacheRef.current
          : null

      const [existingProfile, existingWallet] = cached
        ? [cached.profile, cached.wallet]
        : await Promise.all([
            getPlayerProfile(signedInUser.uid),
            loadOrCreateWallet(signedInUser),
          ])

      loadedOnlineCacheRef.current = {
        uid: signedInUser.uid,
        wallet: existingWallet,
        profile: existingProfile,
      }

      if (existingProfile?.usernameSet) {
        await enterOnlineWorld(signedInUser, existingProfile.displayName, {
          profile: existingProfile,
          wallet: existingWallet,
        })
        return
      }

      pendingJoinUserRef.current = signedInUser
      engine.resetInput()
      const suggested =
        existingProfile?.displayName ||
        suggestUsername(signedInUser.displayName ?? signedInUser.email?.split('@')[0])
      setUsernameError(null)
      setUsernameModal({ open: true, canCancel: false, initial: suggested })
    } catch (err) {
      setOnlineError(formatFriendlyOnlineError(err))
    } finally {
      setOnlineJoining(false)
    }
  }, [onlineJoining, user, enterOnlineWorld])

  const openChangeUsername = useCallback(() => {
    engineRef.current?.resetInput()
    setUsernameError(null)
    const fallback =
      customUsernameRef.current ??
      suggestUsername(user?.displayName ?? user?.email?.split('@')[0])
    setUsernameModal({ open: true, canCancel: true, initial: fallback })
  }, [user])

  const handleSubmitUsername = useCallback(
    async (chosen: string) => {
      const targetUser = pendingJoinUserRef.current ?? user
      if (!targetUser || usernameSaving) return
      setUsernameSaving(true)
      setUsernameError(null)

      try {
        if (pendingJoinUserRef.current || !onlineMode) {
          await enterOnlineWorld(targetUser, chosen)
          pendingJoinUserRef.current = null
        } else {
          const saved = await savePlayerUsername(targetUser, chosen)
          customUsernameRef.current = saved
          setCustomUsername(saved)
          if (lastSyncedRef.current) {
            lastSyncedRef.current = {
              state: { ...lastSyncedRef.current.state, displayName: saved, usernameSet: true },
              at: Date.now(),
            }
          }
          setToast({ text: `Usuario actualizado: ${saved}`, id: ++toastId.current })
        }
        setUsernameModal((prev) => ({ ...prev, open: false }))
      } catch (err) {
        setUsernameError(err instanceof Error ? err.message : 'No se pudo guardar el usuario.')
      } finally {
        setUsernameSaving(false)
      }
    },
    [user, usernameSaving, onlineMode, enterOnlineWorld],
  )

  const handleSignOutOnline = useCallback(async () => {
    setOnlineMode(false)
    setOnlinePlayers([])
    setCustomUsername(null)
    customUsernameRef.current = null
    pendingJoinUserRef.current = null
    loadedOnlineCacheRef.current = null
    lastSyncedRef.current = null
    setRobux(0)
    setPurchasedItems([])
    setEquipped({})
    equippedRef.current = {}
    setHp(100)
    hpRef.current = 100
    setFlying(false)
    flyingRef.current = false
    setInvisible(false)
    invisibleRef.current = false
    setCommandsEnabled(false)
    commandsEnabledRef.current = false
    setCustomMcSkin(null)
    setMcSkinError(null)
    if (engineRef.current) {
      engineRef.current.flying = false
      engineRef.current.invisible = false
    }
    try {
      await signOutOnline()
      setToast({ text: 'Saliste del modo online', id: ++toastId.current })
    } catch {
      setToast({ text: 'No se pudo cerrar sesión', id: ++toastId.current })
    }
  }, [])

  // Shop actions
  const handleBuyItem = useCallback(
    async (item: ShopItem) => {
      const u = userRef.current
      if (!u?.emailVerified) {
        setShopOpen(false)
        void playOnline()
        return
      }
      if (purchasedItems.includes(item.id) || busyItemId) return
      if (robuxRef.current < item.price) {
        setToast({ text: `Need ${item.price - robuxRef.current} more Robux!`, id: ++toastId.current })
        return
      }
      setBusyItemId(item.id)
      try {
        await purchaseShopItem(u, robuxRef.current, item.id, item.price)
        playSfx('buy')
        setToast({ text: `Purchased ${item.name}!`, id: ++toastId.current })
      } catch (err) {
        setToast({
          text: err instanceof Error ? err.message : 'Purchase failed.',
          id: ++toastId.current,
        })
      } finally {
        setBusyItemId(null)
      }
    },
    [purchasedItems, busyItemId, playOnline],
  )

  const handleToggleEquip = useCallback(
    async (item: ShopItem) => {
      const next: EquippedGear = { ...equippedRef.current }
      if (next[item.slot] === item.id) {
        delete next[item.slot]
      } else {
        next[item.slot] = item.id
      }
      setEquipped(next)
      equippedRef.current = next
      playSfx('equip')

      const u = userRef.current
      if (u?.emailVerified && onlineModeRef.current) {
        try {
          await saveEquippedGear(u, next)
        } catch {
          setToast({ text: 'Could not save outfit to cloud.', id: ++toastId.current })
        }
      }
    },
    [],
  )

  const handleUnequipAll = useCallback(async () => {
    setEquipped({})
    equippedRef.current = {}
    playSfx('equip')
    const u = userRef.current
    if (u?.emailVerified && onlineModeRef.current) {
      try {
        await saveEquippedGear(u, {})
      } catch {
        // ignore
      }
    }
  }, [])

  const handleAdminGrant = useCallback(async (amount: number) => {
    const u = userRef.current
    if (!u || !isAdminUser(u)) return
    setBusyItemId('admin-grant')
    try {
      await adminGrantRobux(u, u.uid, amount)
      playSfx('buy')
      setToast({ text: `Admin granted +${amount} Robux!`, id: ++toastId.current })
    } catch (err) {
      setToast({
        text: err instanceof Error ? err.message : 'Grant failed.',
        id: ++toastId.current,
      })
    } finally {
      setBusyItemId(null)
    }
  }, [])

  const refreshAdminPlayers = useCallback(async () => {
    const u = userRef.current
    if (!u || !isAdminUser(u)) return
    setAdminLoading(true)
    try {
      const list = await fetchAllPlayersForAdmin(u)
      setAdminPlayers(list)
    } catch {
      setToast({ text: 'Could not load players list.', id: ++toastId.current })
    } finally {
      setAdminLoading(false)
    }
  }, [])

  const openAdmin = useCallback(() => {
    engineRef.current?.resetInput()
    setCharMenu(false)
    setShopOpen(false)
    setAdminOpen(true)
    void refreshAdminPlayers()
  }, [refreshAdminPlayers])

  const handleAdminGiveRobux = useCallback(async (target: RemotePlayer, amount: number) => {
    const u = userRef.current
    if (!u || !isAdminUser(u)) return
    setAdminBusy(true)
    try {
      await adminGrantRobuxToPlayer(u, target.uid, amount)
      playSfx('buy')
      setToast({
        text: `Gave +${amount.toLocaleString()} R$ to ${target.displayName}!`,
        id: ++toastId.current,
      })
    } catch (err) {
      setToast({ text: err instanceof Error ? err.message : 'Failed to give Robux.', id: ++toastId.current })
    } finally {
      setAdminBusy(false)
    }
  }, [])

  const handleAdminDropRobux = useCallback(
    async (target: RemotePlayer, count: number, valuePerCoin: number) => {
      const u = userRef.current
      const engine = engineRef.current
      if (!u || !isAdminUser(u)) return
      setAdminBusy(true)
      try {
        const isSelf = target.uid === u.uid
        const x = isSelf && engine ? engine.pos.x : target.x
        const y = isSelf && engine ? engine.pos.y : target.y
        const z = isSelf && engine ? engine.pos.z : target.z
        await adminDropRobuxRain({
          adminUser: u,
          targetUid: target.uid,
          targetName: target.displayName,
          x,
          y,
          z,
          count,
          valuePerCoin,
        })
        playSfx('win')
        setToast({
          text: `Dropped ${count} Robux coins over ${target.displayName}!`,
          id: ++toastId.current,
        })
      } catch (err) {
        setToast({
          text: err instanceof Error ? err.message : 'Failed to drop Robux rain.',
          id: ++toastId.current,
        })
      } finally {
        setAdminBusy(false)
      }
    },
    [],
  )

  const handleAdminDropRandomCoin = useCallback(
    async (target: RemotePlayer, valuePerCoin: number) => {
      const u = userRef.current
      const engine = engineRef.current
      if (!u || !isAdminUser(u)) return
      try {
        const isSelf = target.uid === u.uid
        const px = isSelf && engine ? engine.pos.x : target.x
        const py = isSelf && engine ? engine.pos.y : target.y
        const pz = isSelf && engine ? engine.pos.z : target.z
        // Rotate around the target on every tap so rapid clicks scatter coins in different positions
        const seq = ++dropSeqRef.current
        const preferredAngle = seq * 2.39996 + Math.random() * 0.45
        const spot = pickRandomFarSpot(px, py, pz, preferredAngle)
        await adminDropRobuxRain({
          adminUser: u,
          targetUid: target.uid,
          targetName: target.displayName,
          x: spot.x,
          y: spot.y,
          z: spot.z,
          count: 1,
          valuePerCoin,
        })
        playSfx('win')
        const dropDist = Math.round(Math.hypot(spot.x - px, spot.z - pz))
        setToast({
          text: `Dropped 1 coin (~${dropDist} ft · ${spot.zone})!`,
          id: ++toastId.current,
        })
      } catch (err) {
        setToast({
          text: err instanceof Error ? err.message : 'Failed to drop random coin.',
          id: ++toastId.current,
        })
      }
    },
    [],
  )

  const handleAdminToggleCommands = useCallback(
    async (target: RemotePlayer, enabled: boolean) => {
      const u = userRef.current
      if (!u || !isAdminUser(u) || target.isAdmin) return
      setAdminBusy(true)
      try {
        await adminToggleCommandMode(u, target.uid, enabled)
        setAdminPlayers((prev) =>
          prev.map((p) => (p.uid === target.uid ? { ...p, commandsEnabled: enabled } : p)),
        )
        setToast({
          text: enabled
            ? `Command Mode ENABLED for ${target.displayName}!`
            : `Command Mode disabled for ${target.displayName}.`,
          id: ++toastId.current,
        })
      } catch (err) {
        setToast({
          text: err instanceof Error ? err.message : 'Failed to update command mode.',
          id: ++toastId.current,
        })
      } finally {
        setAdminBusy(false)
      }
    },
    [],
  )

  const handleCollectRobuxDrop = useCallback(
    (value: number) => {
      playSfx('coin')
      void awardRobux(value, 'Robux Rain')
    },
    [awardRobux],
  )

  const handleAdminGiveItem = useCallback(async (target: RemotePlayer, item: ShopItem) => {
    const u = userRef.current
    if (!u || !isAdminUser(u)) return
    setAdminBusy(true)
    try {
      await adminGrantItemToPlayer(u, target.uid, item.id)
      playSfx('equip')
      setToast({
        text: `Gave "${item.name}" to ${target.displayName}!`,
        id: ++toastId.current,
      })
    } catch (err) {
      setToast({ text: err instanceof Error ? err.message : 'Failed to give item.', id: ++toastId.current })
    } finally {
      setAdminBusy(false)
    }
  }, [])

  const handleAdminGiveLevel = useCallback(async (target: RemotePlayer, deltaLevels: number) => {
    const u = userRef.current
    if (!u || !isAdminUser(u)) return
    setAdminBusy(true)
    try {
      if (target.uid === u.uid) {
        const nextLv = Math.min(MAX_LEVEL, levelRef.current + deltaLevels)
        levelRef.current = nextLv
        setLevel(nextLv)
        await adminUpdatePlayerLevelDirect(u, u.uid, nextLv, expRef.current)
        playSfx('win')
        setToast({ text: `You are now Lv. ${nextLv}!`, id: ++toastId.current })
      } else {
        const nextLv = Math.min(MAX_LEVEL, (target.level ?? 1) + deltaLevels)
        await adminUpdatePlayerLevelDirect(u, target.uid, nextLv, target.exp ?? 0)
        if (target.online) {
          await adminSendAction(u, target.uid, 'grant_level', deltaLevels)
        }
        setAdminPlayers((prev) =>
          prev.map((p) => (p.uid === target.uid ? { ...p, level: nextLv } : p)),
        )
        playSfx('win')
        setToast({
          text: `Granted +${deltaLevels} Lv to ${target.displayName} (Lv. ${nextLv})!`,
          id: ++toastId.current,
        })
      }
    } catch (err) {
      setToast({ text: err instanceof Error ? err.message : 'Failed to grant level.', id: ++toastId.current })
    } finally {
      setAdminBusy(false)
    }
  }, [])

  const handleAdminKillPlayer = useCallback(async (target: RemotePlayer) => {
    const u = userRef.current
    if (!u || !isAdminUser(u)) return
    if (target.isAdmin) {
      setToast({ text: 'Admin is Immortal!', id: ++toastId.current })
      return
    }
    setAdminBusy(true)
    try {
      await adminSendAction(u, target.uid, 'kill', 0)
      playSfx('kill')
      setToast({ text: `Eliminated ${target.displayName}!`, id: ++toastId.current })
    } catch (err) {
      setToast({ text: err instanceof Error ? err.message : 'Kill action failed.', id: ++toastId.current })
    } finally {
      setAdminBusy(false)
    }
  }, [])

  const handleAdminSetWorldTheme = useCallback(
    async (next: {
      terrain: TerrainTheme
      trees: TreesTheme
      houses: HousesTheme
      graffitiWall: GraffitiWallTheme
    }) => {
      const u = userRef.current
      if (!u || !isAdminUser(u)) return
      setAdminBusy(true)
      const currentOpacity = worldSettingsRef.current.chatOpacity
      startTransition(() => {
        setWorldSettings((prev) =>
          prev.terrain === next.terrain &&
          prev.trees === next.trees &&
          prev.houses === next.houses &&
          prev.graffitiWall === next.graffitiWall
            ? prev
            : {
                ...prev,
                terrain: next.terrain,
                trees: next.trees,
                houses: next.houses,
                graffitiWall: next.graffitiWall,
              },
        )
      })
      try {
        await adminSaveWorldSettings(u, { ...next, chatOpacity: currentOpacity })
        playSfx('win')
        const tLabel = next.terrain === 'organic' ? 'Orgánico Vivo' : 'Default'
        const trLabel = next.trees === 'sakura' ? 'Sakura Místico' : 'Default'
        const hLabel = next.houses === 'mushroom' ? 'HongoFantasy' : 'Default'
        const gLabel = next.graffitiWall === 'deathcore' ? 'Deathcore' : 'Limpio'
        setToast({
          text: `Mundo guardado: Terreno ${tLabel} · Árboles ${trLabel} · Casas ${hLabel} · Muro ${gLabel}`,
          id: ++toastId.current,
        })
      } catch (err) {
        setToast({
          text:
            err instanceof Error
              ? `Vista local activa, pero faltan permisos/reglas en Firestore: ${err.message}`
              : 'Vista local activa, error al guardar en Firestore.',
          id: ++toastId.current,
        })
      } finally {
        setAdminBusy(false)
      }
    },
    [],
  )

  const handleAdminSaveChatOpacity = useCallback(async (opacity: number) => {
    const u = userRef.current
    if (!u || !isAdminUser(u)) return
    const current = worldSettingsRef.current
    setWorldSettings((prev) => ({ ...prev, chatOpacity: opacity }))
    try {
      await adminSaveWorldSettings(u, {
        terrain: current.terrain,
        trees: current.trees,
        houses: current.houses,
        graffitiWall: current.graffitiWall,
        chatOpacity: opacity,
      })
      setToast({
        text: `Densidad del chat guardada: ${Math.round(opacity * 100)}%`,
        id: ++toastId.current,
      })
    } catch {
      setToast({
        text: 'Vista local aplicada, pero faltan permisos/reglas en Firestore para guardar.',
        id: ++toastId.current,
      })
    }
  }, [])

  const handleToggleChat = useCallback(() => {
    startTransition(() => {
      setChatOpen((prev) => {
        const next = !prev
        if (next) setChatUnread(0)
        return next
      })
    })
  }, [])

  const handleChatFocusChange = useCallback((focused: boolean) => {
    chatFocusedRef.current = focused
    if (focused) engineRef.current?.resetInput()
  }, [])

  const handleSendChat = useCallback(async (text: string) => {
    const u = userRef.current
    if (!u?.emailVerified) return
    const trimmed = text.trim()
    const myName = sanitizeDisplayName(
      customUsernameRef.current ?? u.displayName ?? u.email?.split('@')[0],
    )

    if (trimmed.startsWith('/')) {
      const canRun = isAdminUser(u) || commandsEnabledRef.current
      if (!canRun) {
        setToast({
          text: 'Command mode is disabled for your account.',
          id: ++toastId.current,
        })
        return
      }
      const spaceIdx = trimmed.indexOf(' ')
      const cmd = (spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx)).toLowerCase()
      const arg = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx + 1).trim()

      if (cmd === '/fly') {
        const next = !flyingRef.current
        flyingRef.current = next
        setFlying(next)
        if (engineRef.current) {
          engineRef.current.flying = next
          engineRef.current.vel.y = 0
        }
        playSfx(next ? 'pad' : 'equip')
        setToast({
          text: next ? 'Fly Mode: ON (Space ↑ · Shift/C ↓)' : 'Fly Mode: OFF',
          id: ++toastId.current,
        })
        return
      }

      if (cmd === '/invisible') {
        const next = !invisibleRef.current
        invisibleRef.current = next
        setInvisible(next)
        if (engineRef.current) engineRef.current.invisible = next
        playSfx('equip')
        setToast({
          text: next ? 'Invisible Mode: ON' : 'Invisible Mode: OFF',
          id: ++toastId.current,
        })
        if (onlineModeRef.current) {
          void updatePlayerInvisible(u, next).catch(() => {})
        }
        return
      }

      if (cmd === '/expulse') {
        const handle = arg.replace(/^@/, '').trim().toLowerCase()
        if (!handle) {
          setToast({ text: 'Usage: /expulse @username', id: ++toastId.current })
          return
        }
        const candidates = onlinePlayersRef.current.filter((p) => p.uid !== u.uid)
        const target =
          candidates.find((p) => p.displayName.toLowerCase() === handle) ??
          candidates.find((p) => p.displayName.toLowerCase().startsWith(handle))
        if (!target) {
          setToast({ text: `Player @${handle} not found online.`, id: ++toastId.current })
          return
        }
        if (target.isAdmin) {
          setToast({ text: 'Cannot expulse the Admin!', id: ++toastId.current })
          return
        }
        try {
          await sendExpulseCommand(u, target.uid)
          playSfx('kill')
          setToast({ text: `Expulsed @${target.displayName}!`, id: ++toastId.current })
        } catch (err) {
          setToast({
            text: err instanceof Error ? err.message : 'Expulse command failed.',
            id: ++toastId.current,
          })
        }
        return
      }

      if (cmd === '/alert') {
        if (!arg) {
          setToast({ text: 'Usage: /alert your message', id: ++toastId.current })
          return
        }
        try {
          await sendServerAlert(u, myName, arg)
          setToast({ text: 'Alert broadcast sent!', id: ++toastId.current })
        } catch (err) {
          setToast({
            text: err instanceof Error ? err.message : 'Failed to send alert.',
            id: ++toastId.current,
          })
        }
        return
      }

      if (cmd === '/rain' || cmd === '/snow' || cmd === '/matrix' || cmd === '/night' || cmd === '/day') {
        if (!isAdminUser(u)) {
          setToast({ text: 'Solo el Admin puede cambiar el clima.', id: ++toastId.current })
          return
        }
        const requested = cmd.slice(1) as WeatherMode
        const next: WeatherMode = requested === 'day' ? 'day' : weatherRef.current === requested ? 'day' : requested
        weatherRef.current = next
        startTransition(() => {
          setWeather(next)
        })
        const labelMap: Record<WeatherMode, string> = {
          day: 'Clima: Día (normal)',
          rain: 'Clima: Lluvia',
          snow: 'Clima: Nieve',
          matrix: 'Clima: Matrix',
          night: 'Clima: Noche',
        }
        setToast({ text: labelMap[next], id: ++toastId.current })
        playSfx('cp')
        try {
          await sendServerAlert(u, myName, `${WEATHER_ALERT_PREFIX}${next}`)
        } catch {
          // Keep weather active locally even if broadcast fails transiently
        }
        return
      }

      setToast({
        text: 'Commands: /fly · /invisible · /expulse @player · /alert msg · /rain · /snow · /matrix · /night · /day',
        id: ++toastId.current,
      })
      return
    }

    try {
      await sendChatMessage(u, myName, levelRef.current, trimmed)
    } catch (err) {
      setToast({ text: err instanceof Error ? err.message : 'Message failed.', id: ++toastId.current })
    }
  }, [])

  const handleDeleteChat = useCallback(async (messageId: string) => {
    const u = userRef.current
    if (!u || !isAdminUser(u)) return
    try {
      await deleteChatMessage(u, messageId)
    } catch {
      // ignore
    }
  }, [])

  const openShop = useCallback(() => {
    engineRef.current?.resetInput()
    setCharMenu(false)
    setAdminOpen(false)
    setShopOpen(true)
  }, [])

  const openCharacterMenu = useCallback(() => {
    engineRef.current?.resetInput()
    setShopOpen(false)
    setAdminOpen(false)
    setMcSkinError(null)
    setCharMenu(true)
  }, [])

  const closeCharacterMenu = useCallback(() => {
    setMcSkinError(null)
    setCharMenu(false)
  }, [])
  const selectCharacter = useCallback((id: CharacterId) => setCharacter(id), [])

  const handleImportMinecraftSkin = useCallback(async (file: File) => {
    const u = userRef.current
    if (!u?.emailVerified) {
      setMcSkinError('Inicia sesión con tu cuenta de Google para importar y guardar tu skin.')
      return
    }
    setMcSkinBusy(true)
    setMcSkinError(null)
    try {
      const normalized = await validateAndNormalizeMinecraftSkinFile(file)
      await replaceMinecraftSkin(u, normalized.dataUrl, normalized.fileName)
      setCustomMcSkin({
        dataUrl: normalized.dataUrl,
        portraitUrl: normalized.portraitUrl,
        fileName: normalized.fileName,
      })
      setCharacter('minecraft')
      characterRef.current = 'minecraft'
      playSfx('equip')
      setToast({ text: 'Skin de Minecraft guardada en Firebase', id: ++toastId.current })
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'No se pudo importar la skin.'
      const friendly = rawMsg.includes('permission-denied') || rawMsg.includes('Missing or insufficient permissions')
        ? 'Permiso denegado en Firebase. Publica las nuevas reglas de Firestore.'
        : rawMsg
      setMcSkinError(friendly)
    } finally {
      setMcSkinBusy(false)
    }
  }, [])

  const handleDeleteMinecraftSkin = useCallback(async () => {
    const u = userRef.current
    if (!u?.emailVerified) {
      setMcSkinError('Inicia sesión con tu cuenta de Google para borrar tu skin.')
      return
    }
    setMcSkinBusy(true)
    setMcSkinError(null)
    try {
      await deleteMinecraftSkin(u)
      setCustomMcSkin(null)
      playSfx('equip')
      setToast({ text: 'Skin borrada. Se restauró la skin default', id: ++toastId.current })
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'No se pudo borrar la skin.'
      const friendly = rawMsg.includes('permission-denied') || rawMsg.includes('Missing or insufficient permissions')
        ? 'Permiso denegado en Firebase. Publica las nuevas reglas de Firestore.'
        : rawMsg
      setMcSkinError(friendly)
    } finally {
      setMcSkinBusy(false)
    }
  }, [])

  const engine = engineRef.current
  const fallbackPortrait =
    character === 'emo'
      ? (textures?.faceUrl ?? '')
      : character === 'emo-girl'
        ? (textures?.emoGirl.faceUrl ?? '')
        : character === 'minecraft' && customMcSkin?.portraitUrl
          ? customMcSkin.portraitUrl
          : characterById(character).portrait
  const googlePhoto = onlineMode && user ? sanitizePhotoUrl(user.photoURL) : ''
  const portrait = googlePhoto || fallbackPortrait
  const verifiedAdmin = isAdminUser(user)
  const localIsAdmin = Boolean(onlineMode && verifiedAdmin)
  const hudPlayerName =
    onlineMode && user
      ? sanitizeDisplayName(customUsername ?? user.displayName ?? user.email?.split('@')[0])
      : 'LegalPlayer'
  const overheadName = onlineMode && user ? hudPlayerName : ''
  const otherPlayers = activeUid ? onlinePlayers.filter((p) => p.uid !== activeUid) : []
  const localBubble = activeUid ? chatBubbles[activeUid] : undefined

  return (
    <main
      className="fixed inset-0 select-none overflow-hidden bg-sky"
      style={{ touchAction: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
      onContextMenu={(e) => {
        const target = e.target as HTMLElement | null
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
        e.preventDefault()
      }}
    >
      {phase === 'ready' && textures && engine && (
        <div
          className="absolute inset-0 cursor-grab select-none touch-none active:cursor-grabbing"
          style={{ touchAction: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onContextMenu={(e) => e.preventDefault()}
          onWheel={onWheel}
        >
          <Canvas
            shadows
            dpr={[1, 1.75]}
            gl={{ antialias: true, powerPreference: 'high-performance' }}
            camera={{ fov: 70, near: 0.3, far: 800, position: [0, 16, 38] }}
          >
            <Scene
              engine={engine}
              textures={textures}
              apple={appleAsset}
              character={character}
              minecraftSkinUrl={customMcSkin?.dataUrl ?? null}
              equipped={equipped}
              remotePlayers={otherPlayers}
              localName={overheadName}
              localIsAdmin={localIsAdmin}
              localLevel={level}
              localInvisible={invisible}
              localBubble={localBubble}
              chatBubbles={chatBubbles}
              robuxDrops={robuxDrops}
              onCollectRobuxDrop={handleCollectRobuxDrop}
              shotNonce={shotNonce}
              onShotResult={handleShotResult}
              weather={weather}
              terrainTheme={worldSettings.terrain}
              treesTheme={worldSettings.trees}
              housesTheme={worldSettings.houses}
              graffitiWallTheme={worldSettings.graffitiWall}
            />
          </Canvas>
        </div>
      )}

      {flash > 0 && <div key={flash} aria-hidden className="death-flash pointer-events-none absolute inset-0 z-20" />}

      {phase === 'ready' && engine && started && !win && (
        <Hud
          engine={engine}
          faceUrl={portrait}
          isTouch={isTouch}
          playerName={hudPlayerName}
          isAdmin={localIsAdmin || verifiedAdmin}
          robux={robux}
          level={level}
          exp={exp}
          expNeeded={expNeededForLevel(level)}
          trophies={trophies}
          immortal={verifiedAdmin}
          onOpenShop={openShop}
          onOpenAdmin={verifiedAdmin ? openAdmin : undefined}
        />
      )}

      {phase === 'ready' && engine && started && !win && (
        <ChatPanel
          open={chatOpen}
          onToggle={handleToggleChat}
          messages={chatMessages}
          isSignedIn={Boolean(user?.emailVerified)}
          isAdmin={verifiedAdmin}
          canUseCommands={verifiedAdmin || commandsEnabled}
          chatOpacity={worldSettings.chatOpacity}
          onSaveChatOpacity={verifiedAdmin ? handleAdminSaveChatOpacity : undefined}
          unreadCount={chatUnread}
          onSendMessage={handleSendChat}
          onDeleteMessage={(id) => void handleDeleteChat(id)}
          onFocusChange={handleChatFocusChange}
          onRequestSignIn={() => void playOnline()}
        />
      )}

      {phase === 'ready' && engine && started && !win && (
        <CombatOverlay
          weapon={activeWeapon}
          hp={verifiedAdmin ? 100 : hp}
          ammo={ammo}
          reloading={reloading}
          kills={kills}
          deaths={deaths}
          hitmarker={hitmarker}
          damageFlash={damageFlash}
          isTouch={isTouch}
          immortal={verifiedAdmin}
          onShoot={triggerShoot}
          onReload={reloadWeapon}
        />
      )}

      {phase === 'ready' && engine && started && !win && (
        <OnlinePlayersBadge
          online={Boolean(activeUid)}
          joining={onlineJoining}
          players={onlinePlayers}
          currentUid={activeUid}
          onJoinOnline={() => void playOnline()}
          onChangeUsername={openChangeUsername}
          onSignOut={() => void handleSignOutOnline()}
        />
      )}

      <AlertBanner alert={activeAlert} />

      {(flying || invisible) && started && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 sm:bottom-16">
          {flying && (
            <span className="rounded-full border border-sky-300/60 bg-sky-950/85 px-3 py-1 font-display text-[11px] font-extrabold uppercase tracking-wider text-sky-200 shadow-lg backdrop-blur-sm">
              FLY ON · Space ↑ · Shift/C ↓
            </span>
          )}
          {invisible && (
            <span className="rounded-full border border-cyan-300/60 bg-cyan-950/85 px-3 py-1 font-display text-[11px] font-extrabold uppercase tracking-wider text-cyan-200 shadow-lg backdrop-blur-sm">
              INVISIBLE
            </span>
          )}
        </div>
      )}

      {toast && <Toast key={toast.id} text={toast.text} />}

      {phase === 'ready' && engine && started && !win && isTouch && <TouchControls engine={engine} />}

      {phase === 'ready' && engine && !started && (
        <MenuOverlay
          isTouch={isTouch}
          faceUrl={portrait}
          totalCoins={engine.totalCoins}
          onPlay={play}
          onPlayOnline={() => void playOnline()}
          onlineJoining={onlineJoining}
          onlineError={onlineError}
          signedInName={customUsername ?? user?.displayName ?? null}
          isAdmin={verifiedAdmin}
          onOpenAdmin={verifiedAdmin ? openAdmin : undefined}
        />
      )}

      {phase === 'ready' && engine && started && !win && !charMenu && !shopOpen && !adminOpen && (
        <CharacterMenuButton open={charMenu} onOpen={openCharacterMenu} />
      )}

      {phase === 'ready' && engine && charMenu && (
        <CharacterMenu
          character={character}
          onSelect={selectCharacter}
          onClose={closeCharacterMenu}
          customSkinPortrait={customMcSkin?.portraitUrl ?? null}
          hasCustomSkin={Boolean(customMcSkin)}
          skinBusy={mcSkinBusy}
          skinError={mcSkinError}
          skinSignedIn={Boolean(user?.emailVerified)}
          onImportMinecraftSkin={(file) => void handleImportMinecraftSkin(file)}
          onDeleteMinecraftSkin={() => void handleDeleteMinecraftSkin()}
          onRequestSignIn={() => {
            setCharMenu(false)
            void playOnline()
          }}
        />
      )}

      {phase === 'ready' && shopOpen && (
        <ShopModal
          robux={robux}
          purchasedItems={purchasedItems}
          equipped={equipped}
          emoKit={textures?.emo ?? null}
          isSignedIn={Boolean(user?.emailVerified)}
          isAdmin={verifiedAdmin}
          busyItemId={busyItemId}
          onClose={() => setShopOpen(false)}
          onBuy={(item) => void handleBuyItem(item)}
          onToggleEquip={(item) => void handleToggleEquip(item)}
          onUnequipAll={() => void handleUnequipAll()}
          onRequestSignIn={() => {
            setShopOpen(false)
            void playOnline()
          }}
          onAdminGrant={(amt) => void handleAdminGrant(amt)}
        />
      )}

      {adminOpen && verifiedAdmin && user && (
        <AdminMenu
          currentUid={user.uid}
          onlinePlayers={onlinePlayers}
          allPlayers={adminPlayers}
          loadingPlayers={adminLoading}
          busy={adminBusy}
          onRefreshPlayers={() => void refreshAdminPlayers()}
          onClose={() => setAdminOpen(false)}
          onGiveRobux={(target, amt) => void handleAdminGiveRobux(target, amt)}
          onDropRobux={(target, cnt, val) => void handleAdminDropRobux(target, cnt, val)}
          onDropRandomCoin={(target, val) => void handleAdminDropRandomCoin(target, val)}
          onGiveItem={(target, item) => void handleAdminGiveItem(target, item)}
          onGiveLevel={(target, lv) => void handleAdminGiveLevel(target, lv)}
          onToggleCommands={(target, enabled) => void handleAdminToggleCommands(target, enabled)}
          onKillPlayer={(target) => void handleAdminKillPlayer(target)}
          worldSettings={worldSettings}
          onSetWorldTheme={(next) => void handleAdminSetWorldTheme(next)}
        />
      )}

      {usernameModal.open && (
        <UsernameModal
          initialValue={usernameModal.initial}
          isAdmin={isAdminUser(pendingJoinUserRef.current ?? user)}
          saving={usernameSaving}
          error={usernameError}
          canCancel={usernameModal.canCancel}
          onSubmit={(name) => void handleSubmitUsername(name)}
          onCancel={() => setUsernameModal((prev) => ({ ...prev, open: false }))}
        />
      )}

      {win && engine && (
        <WinOverlay
          title={win.title}
          subtitle={win.subtitle}
          engine={engine}
          trophies={trophies}
          onPlayAgain={() => {
            engine.restartRun()
            setWin(null)
            setHp(100)
            hpRef.current = 100
            setToast({ text: '¡Nueva vuelta! De vuelta al inicio del parkour', id: ++toastId.current })
          }}
        />
      )}

      {(phase === 'loading' || phase === 'error') && <LoadingOverlay error={phase === 'error' ? errorMsg : null} />}

      {isTouch && isPortrait && <RotateOverlay />}
    </main>
  )
}
