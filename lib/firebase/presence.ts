'use client'

import { signInWithPopup, signOut, type User } from 'firebase/auth'
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore'
import type { CharacterId } from '@/lib/game/characters'
import { sanitizeEquippedGear, type EquippedGear } from '@/lib/shop/catalog'
import { auth, db, googleProvider } from './client'
import { handleFirestoreError, OperationType, withFirestoreTimeout } from './errors'

export const PLAYERS_COLLECTION = 'players'
export const ONLINE_PLAYER_LIMIT = 25
export const STALE_PLAYER_MS = 90_000
export const SYNC_INTERVAL_MS = 1_200
export const HEARTBEAT_INTERVAL_MS = 25_000

export const ADMIN_EMAIL = 'azulferry8@gmail.com'
export const USERNAME_MIN = 3
export const USERNAME_MAX = 20
export const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/
export const EXP_PER_KILL = 50
export const EXP_PER_WIN = 100
export const EXP_PER_APPLE = 15
export const MAX_LEVEL = 999

export function expNeededForLevel(level: number): number {
  const safe = Math.max(1, Math.floor(level))
  return safe * 100
}

export function applyExpGain(
  currentLevel: number,
  currentExp: number,
  gain: number,
): { level: number; exp: number; leveledUp: boolean; levelsGained: number } {
  let level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(currentLevel)))
  let exp = Math.max(0, Math.floor(currentExp)) + Math.max(0, Math.floor(gain))
  let levelsGained = 0
  while (level < MAX_LEVEL && exp >= expNeededForLevel(level)) {
    exp -= expNeededForLevel(level)
    level += 1
    levelsGained += 1
  }
  if (level >= MAX_LEVEL) {
    exp = 0
  }
  return { level, exp, leveledUp: levelsGained > 0, levelsGained }
}

const UID_PATTERN = /^[a-zA-Z0-9_\-]+$/
const VALID_CHARACTERS: readonly CharacterId[] = ['emo', 'emo-girl', 'boy', 'girl', 'minecraft']

export interface PlayerSyncState {
  displayName: string
  usernameSet: boolean
  isAdmin: boolean
  character: CharacterId
  photoUrl: string
  equipped: EquippedGear
  hp: number
  kills: number
  deaths: number
  level: number
  exp: number
  trophies: number
  x: number
  y: number
  z: number
  facing: number
  speed: number
  grounded: boolean
  coins: number
  checkpoint: number
  zone: string
  invisible?: boolean
}

export interface RemotePlayer {
  uid: string
  displayName: string
  usernameSet: boolean
  isAdmin: boolean
  character: CharacterId
  photoUrl: string
  equipped: EquippedGear
  hp: number
  kills: number
  deaths: number
  level: number
  exp: number
  trophies: number
  x: number
  y: number
  z: number
  facing: number
  speed: number
  grounded: boolean
  coins: number
  checkpoint: number
  zone: string
  commandsEnabled: boolean
  invisible: boolean
  online: boolean
  updatedAtMs: number
}

export interface PlayerProfileRecord {
  displayName: string
  usernameSet: boolean
  isAdmin: boolean
  equipped: EquippedGear
  character: CharacterId
  kills: number
  deaths: number
  level: number
  exp: number
  trophies: number
  commandsEnabled: boolean
  invisible: boolean
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min
  return Math.min(max, Math.max(min, val))
}

function round2(val: number): number {
  return Math.round(val * 100) / 100
}

function normalizeAngle(rad: number): number {
  if (!Number.isFinite(rad)) return 0
  let a = rad % (Math.PI * 2)
  if (a > Math.PI) a -= Math.PI * 2
  if (a < -Math.PI) a += Math.PI * 2
  return Math.round(a * 1000) / 1000
}

export function isAdminUser(user: User | null | undefined): boolean {
  return Boolean(user?.emailVerified && user.email === ADMIN_EMAIL)
}

export function validateUsername(raw: string): string | null {
  const value = raw.trim()
  if (value.length < USERNAME_MIN) {
    return `Debe tener al menos ${USERNAME_MIN} caracteres.`
  }
  if (value.length > USERNAME_MAX) {
    return `Máximo ${USERNAME_MAX} caracteres.`
  }
  if (!USERNAME_REGEX.test(value)) {
    return 'Usa solo letras, números y guión bajo (_).'
  }
  return null
}

export function suggestUsername(raw: string | null | undefined): string {
  const cleaned = (raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, USERNAME_MAX)
  if (cleaned.length >= USERNAME_MIN && USERNAME_REGEX.test(cleaned)) {
    return cleaned
  }
  return 'LegalPlayer'
}

export function sanitizeDisplayName(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim()
  if (
    trimmed.length >= USERNAME_MIN &&
    trimmed.length <= USERNAME_MAX &&
    USERNAME_REGEX.test(trimmed)
  ) {
    return trimmed
  }
  return suggestUsername(raw)
}

export function sanitizePhotoUrl(raw: string | null | undefined): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (trimmed.length > 512) return ''
  if (!trimmed.startsWith('https://')) return ''
  return trimmed
}

export function sanitizeCharacter(raw: unknown): CharacterId {
  return typeof raw === 'string' && (VALID_CHARACTERS as readonly string[]).includes(raw)
    ? (raw as CharacterId)
    : 'emo'
}

function sanitizeZone(raw: string | null | undefined): string {
  const cleaned = (raw ?? '').trim().slice(0, 40)
  return cleaned.length >= 1 ? cleaned : 'Baseplate'
}

function sanitizePayload(state: PlayerSyncState, verifiedAdmin: boolean) {
  return {
    displayName: sanitizeDisplayName(state.displayName),
    usernameSet: Boolean(state.usernameSet),
    isAdmin: verifiedAdmin,
    character: sanitizeCharacter(state.character),
    photoUrl: sanitizePhotoUrl(state.photoUrl),
    equipped: sanitizeEquippedGear(state.equipped),
    hp: Math.round(clamp(state.hp, 0, 100)),
    kills: Math.round(clamp(state.kills, 0, 100_000)),
    deaths: Math.round(clamp(state.deaths, 0, 100_000)),
    level: Math.round(clamp(state.level, 1, MAX_LEVEL)),
    exp: Math.round(clamp(state.exp, 0, 999_999)),
    trophies: Math.round(clamp(state.trophies, 0, 100_000)),
    x: round2(clamp(state.x, -500, 500)),
    y: round2(clamp(state.y, -100, 300)),
    z: round2(clamp(state.z, -500, 500)),
    facing: normalizeAngle(state.facing),
    speed: round2(clamp(state.speed, 0, 200)),
    grounded: Boolean(state.grounded),
    coins: Math.round(clamp(state.coins, 0, 1000)),
    checkpoint: Math.round(clamp(state.checkpoint, 0, 10)),
    zone: sanitizeZone(state.zone),
    invisible: Boolean(state.invisible),
  }
}

function assertValidUid(uid: string) {
  if (!uid || uid.length > 128 || !UID_PATTERN.test(uid)) {
    throw new Error('Invalid player UID format.')
  }
}

export async function signInWithGoogleForOnline(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider)
  return cred.user
}

export async function signOutOnline(): Promise<void> {
  const uid = auth.currentUser?.uid
  if (uid && auth.currentUser?.emailVerified) {
    try {
      await leaveOnlineWorld(uid)
    } catch {
      // Proceed with sign-out even if presence cleanup fails
    }
  }
  await signOut(auth)
}

export async function getPlayerProfile(uid: string): Promise<PlayerProfileRecord | null> {
  assertValidUid(uid)
  const path = `${PLAYERS_COLLECTION}/${uid}`
  const ref = doc(db, PLAYERS_COLLECTION, uid)
  try {
    const snap = await withFirestoreTimeout(getDoc(ref), 9000)
    if (!snap.exists()) return null
    const d = snap.data()
    return {
      displayName: sanitizeDisplayName(typeof d.displayName === 'string' ? d.displayName : undefined),
      usernameSet: Boolean(d.usernameSet),
      isAdmin: Boolean(d.isAdmin),
      equipped: sanitizeEquippedGear(d.equipped),
      character: sanitizeCharacter(d.character),
      kills: typeof d.kills === 'number' ? Math.max(0, Math.floor(d.kills)) : 0,
      deaths: typeof d.deaths === 'number' ? Math.max(0, Math.floor(d.deaths)) : 0,
      level: typeof d.level === 'number' ? Math.max(1, Math.min(MAX_LEVEL, Math.floor(d.level))) : 1,
      exp: typeof d.exp === 'number' ? Math.max(0, Math.floor(d.exp)) : 0,
      trophies: typeof d.trophies === 'number' ? Math.max(0, Math.floor(d.trophies)) : 0,
      commandsEnabled: Boolean(d.isAdmin) || Boolean(d.commandsEnabled),
      invisible: Boolean(d.invisible),
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path)
  }
}

export async function joinOnlineWorld(
  user: User,
  state: PlayerSyncState,
  opts?: { knownExists?: boolean },
): Promise<void> {
  const uid = user.uid
  assertValidUid(uid)
  const path = `${PLAYERS_COLLECTION}/${uid}`
  const ref = doc(db, PLAYERS_COLLECTION, uid)
  const payload = sanitizePayload(state, isAdminUser(user))

  let exists = opts?.knownExists
  if (exists === undefined) {
    try {
      const snap = await withFirestoreTimeout(getDoc(ref), 7000)
      exists = snap.exists()
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path)
    }
  }

  if (exists) {
    try {
      await withFirestoreTimeout(
        updateDoc(ref, {
          ...payload,
          online: true,
          updatedAt: serverTimestamp(),
        }),
        7000,
      )
      return
    } catch (error) {
      const code = (error as { code?: string })?.code
      if (code !== 'not-found') {
        handleFirestoreError(error, OperationType.UPDATE, path)
      }
      // Document was deleted between profile read and join; fall through to create it
    }
  }

  try {
    await withFirestoreTimeout(
      setDoc(ref, {
        uid,
        ...payload,
        commandsEnabled: isAdminUser(user),
        online: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      7000,
    )
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path)
  }
}

export async function updatePlayerInvisible(user: User, invisible: boolean): Promise<void> {
  const uid = user.uid
  assertValidUid(uid)
  const path = `${PLAYERS_COLLECTION}/${uid}`
  const ref = doc(db, PLAYERS_COLLECTION, uid)
  try {
    await updateDoc(ref, {
      invisible: Boolean(invisible),
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

export async function savePlayerUsername(user: User, rawUsername: string): Promise<string> {
  const validationError = validateUsername(rawUsername)
  if (validationError) throw new Error(validationError)
  const clean = rawUsername.trim()
  const uid = user.uid
  assertValidUid(uid)
  const path = `${PLAYERS_COLLECTION}/${uid}`
  const ref = doc(db, PLAYERS_COLLECTION, uid)

  try {
    await updateDoc(ref, {
      displayName: clean,
      usernameSet: true,
      isAdmin: isAdminUser(user),
      updatedAt: serverTimestamp(),
    })
    return clean
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

export async function syncPlayerPresence(user: User, state: PlayerSyncState): Promise<void> {
  const uid = user.uid
  assertValidUid(uid)
  const path = `${PLAYERS_COLLECTION}/${uid}`
  const ref = doc(db, PLAYERS_COLLECTION, uid)
  const payload = sanitizePayload(state, isAdminUser(user))

  try {
    await updateDoc(ref, {
      ...payload,
      online: true,
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

export async function leaveOnlineWorld(uid: string): Promise<void> {
  assertValidUid(uid)
  const path = `${PLAYERS_COLLECTION}/${uid}`
  const ref = doc(db, PLAYERS_COLLECTION, uid)
  try {
    await updateDoc(ref, {
      online: false,
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

export function subscribeOnlinePlayers(
  onPlayers: (players: RemotePlayer[]) => void,
  onError: (err: unknown) => void,
): () => void {
  const q = query(
    collection(db, PLAYERS_COLLECTION),
    where('online', '==', true),
    limit(ONLINE_PLAYER_LIMIT),
  )

  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now()
      const list: RemotePlayer[] = []
      for (const docSnap of snapshot.docs) {
        const d = docSnap.data()
        const ts = d.updatedAt as Timestamp | null | undefined
        const updatedAtMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : now
        if (now - updatedAtMs > STALE_PLAYER_MS) continue
        list.push({
          uid: typeof d.uid === 'string' ? d.uid : docSnap.id,
          displayName: sanitizeDisplayName(typeof d.displayName === 'string' ? d.displayName : undefined),
          usernameSet: Boolean(d.usernameSet),
          isAdmin: Boolean(d.isAdmin),
          character: sanitizeCharacter(d.character),
          photoUrl: sanitizePhotoUrl(typeof d.photoUrl === 'string' ? d.photoUrl : undefined),
          equipped: sanitizeEquippedGear(d.equipped),
          hp: typeof d.hp === 'number' ? clamp(d.hp, 0, 100) : 100,
          kills: typeof d.kills === 'number' ? Math.max(0, Math.floor(d.kills)) : 0,
          deaths: typeof d.deaths === 'number' ? Math.max(0, Math.floor(d.deaths)) : 0,
          level: typeof d.level === 'number' ? Math.max(1, Math.min(MAX_LEVEL, Math.floor(d.level))) : 1,
          exp: typeof d.exp === 'number' ? Math.max(0, Math.floor(d.exp)) : 0,
          trophies: typeof d.trophies === 'number' ? Math.max(0, Math.floor(d.trophies)) : 0,
          x: typeof d.x === 'number' ? d.x : 0,
          y: typeof d.y === 'number' ? d.y : 2.65,
          z: typeof d.z === 'number' ? d.z : 10,
          facing: typeof d.facing === 'number' ? d.facing : Math.PI,
          speed: typeof d.speed === 'number' ? d.speed : 0,
          grounded: Boolean(d.grounded),
          coins: typeof d.coins === 'number' ? d.coins : 0,
          checkpoint: typeof d.checkpoint === 'number' ? d.checkpoint : 0,
          zone: sanitizeZone(typeof d.zone === 'string' ? d.zone : undefined),
          commandsEnabled: Boolean(d.isAdmin) || Boolean(d.commandsEnabled),
          invisible: Boolean(d.invisible),
          online: Boolean(d.online),
          updatedAtMs,
        })
      }
      list.sort((a, b) => {
        if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1
        return a.displayName.localeCompare(b.displayName)
      })
      onPlayers(list)
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, PLAYERS_COLLECTION)
      } catch (wrapped) {
        onError(wrapped)
      }
    },
  )
}

export async function fetchAllPlayersForAdmin(adminUser: User): Promise<RemotePlayer[]> {
  if (!isAdminUser(adminUser)) throw new Error('Admin access required.')
  const q = query(collection(db, PLAYERS_COLLECTION), limit(50))
  try {
    const snapshot = await getDocs(q)
    const now = Date.now()
    const list: RemotePlayer[] = snapshot.docs.map((docSnap) => {
      const d = docSnap.data()
      const ts = d.updatedAt as Timestamp | null | undefined
      const updatedAtMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0
      const isOnline = Boolean(d.online) && now - updatedAtMs <= STALE_PLAYER_MS
      return {
        uid: typeof d.uid === 'string' ? d.uid : docSnap.id,
        displayName: sanitizeDisplayName(typeof d.displayName === 'string' ? d.displayName : undefined),
        usernameSet: Boolean(d.usernameSet),
        isAdmin: Boolean(d.isAdmin),
        character: sanitizeCharacter(d.character),
        photoUrl: sanitizePhotoUrl(typeof d.photoUrl === 'string' ? d.photoUrl : undefined),
        equipped: sanitizeEquippedGear(d.equipped),
        hp: typeof d.hp === 'number' ? clamp(d.hp, 0, 100) : 100,
        kills: typeof d.kills === 'number' ? Math.max(0, Math.floor(d.kills)) : 0,
        deaths: typeof d.deaths === 'number' ? Math.max(0, Math.floor(d.deaths)) : 0,
        level: typeof d.level === 'number' ? Math.max(1, Math.min(MAX_LEVEL, Math.floor(d.level))) : 1,
        exp: typeof d.exp === 'number' ? Math.max(0, Math.floor(d.exp)) : 0,
        trophies: typeof d.trophies === 'number' ? Math.max(0, Math.floor(d.trophies)) : 0,
        x: typeof d.x === 'number' ? d.x : 0,
        y: typeof d.y === 'number' ? d.y : 2.65,
        z: typeof d.z === 'number' ? d.z : 10,
        facing: typeof d.facing === 'number' ? d.facing : Math.PI,
        speed: typeof d.speed === 'number' ? d.speed : 0,
        grounded: Boolean(d.grounded),
        coins: typeof d.coins === 'number' ? d.coins : 0,
        checkpoint: typeof d.checkpoint === 'number' ? d.checkpoint : 0,
        zone: sanitizeZone(typeof d.zone === 'string' ? d.zone : undefined),
        commandsEnabled: Boolean(d.isAdmin) || Boolean(d.commandsEnabled),
        invisible: Boolean(d.invisible),
        online: isOnline,
        updatedAtMs,
      }
    })
    list.sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1
      if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1
      return a.displayName.localeCompare(b.displayName)
    })
    return list
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PLAYERS_COLLECTION)
  }
}
