'use client'

import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { db } from './client'
import { handleFirestoreError, OperationType } from './errors'
import {
  isAdminUser,
  MAX_LEVEL,
  PLAYERS_COLLECTION,
  sanitizeDisplayName,
} from './presence'
import { WALLETS_COLLECTION } from './economy'

export const ADMIN_ACTIONS_COLLECTION = 'adminActions'
export const CHAT_MESSAGES_COLLECTION = 'chatMessages'
export const ROBUX_DROPS_COLLECTION = 'robuxDrops'
export const SERVER_ALERTS_COLLECTION = 'serverAlerts'
export const CHAT_HISTORY_LIMIT = 40
export const CHAT_MAX_LENGTH = 140
export const ALERT_MAX_LENGTH = 140
export const ALERT_MAX_AGE_MS = 18_000
export const BUBBLE_DURATION_MS = 7_000
export const ROBUX_DROP_MAX_AGE_MS = 95_000

const UID_PATTERN = /^[a-zA-Z0-9_\-]+$/

function assertValidUid(uid: string) {
  if (!uid || uid.length > 128 || !UID_PATTERN.test(uid)) {
    throw new Error('Invalid UID format.')
  }
}

export type AdminActionType = 'kill' | 'grant_level' | 'expulse'

export interface AdminActionEvent {
  id: string
  targetUid: string
  issuedBy: string
  type: AdminActionType
  amount: number
  createdAtMs: number
}

export interface ServerAlertRecord {
  id: string
  uid: string
  displayName: string
  isAdmin: boolean
  message: string
  createdAtMs: number
}

export interface RandomDropSpot {
  x: number
  y: number
  z: number
  zone: string
}

const HOUSE_CENTERS: readonly [number, number][] = [
  [-26, 24],
  [84, 32],
  [-92, 72],
  [-66, 140],
  [18, 146],
  [92, 120],
]

function isInsideAnyHouse(x: number, z: number, pad = 11.5): boolean {
  return HOUSE_CENTERS.some(([hx, hz]) => Math.abs(x - hx) <= pad && Math.abs(z - hz) <= pad)
}

const SAFE_DROP_ZONES: readonly {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  groundY: number
  zone: string
}[] = [
  { minX: -124, maxX: 124, minZ: -38, maxZ: 168, groundY: 0.4, zone: 'Baseplate' },
  { minX: -4, maxX: 4, minZ: -63, maxZ: -55, groundY: 6.4, zone: 'Lava Start' },
  { minX: -2.2, maxX: 2.2, minZ: -80.5, maxZ: -76.5, groundY: 6.0, zone: 'Lava Island' },
  { minX: -4.5, maxX: 4.5, minZ: -100, maxZ: -92, groundY: 6.4, zone: 'Checkpoint 1' },
  { minX: -4, maxX: 4, minZ: -140, maxZ: -105, groundY: 6.4, zone: 'Blades Bridge' },
  { minX: -5, maxX: 5, minZ: -152, maxZ: -144, groundY: 6.4, zone: 'Checkpoint 2' },
  { minX: -2.5, maxX: 2.5, minZ: -168, maxZ: -162, groundY: 12.4, zone: 'Boost Platform' },
  { minX: -2.5, maxX: 2.5, minZ: -183, maxZ: -177, groundY: 19.4, zone: 'High Tower' },
  { minX: -5, maxX: 5, minZ: -198, maxZ: -190, groundY: 12.4, zone: 'Checkpoint 3' },
  { minX: -1.6, maxX: 1.6, minZ: -225, maxZ: -203, groundY: 12.4, zone: 'Final Bridge' },
  { minX: -8, maxX: 8, minZ: -244, maxZ: -232, groundY: 12.4, zone: 'Trophy Plaza' },
]

const NEAR_DROP_MIN_DIST = 14
const NEAR_DROP_MAX_DIST = 28

export function pickRandomFarSpot(
  px: number,
  py: number,
  pz: number,
  preferredAngle?: number,
): RandomDropSpot {
  const sameLevelZones = SAFE_DROP_ZONES.filter((z) => Math.abs(z.groundY - py) <= 8)

  // Try ring samples 14 to 28 studs around the target player on the same safe level (outside magnet range)
  const candidates: RandomDropSpot[] = []
  for (let i = 0; i < 64; i++) {
    const angle =
      preferredAngle !== undefined && i < 20
        ? preferredAngle + (Math.random() - 0.5) * 0.9
        : Math.random() * Math.PI * 2
    const dist = NEAR_DROP_MIN_DIST + Math.random() * (NEAR_DROP_MAX_DIST - NEAR_DROP_MIN_DIST)
    const x = Math.round((px + Math.cos(angle) * dist) * 10) / 10
    const rz = Math.round((pz + Math.sin(angle) * dist) * 10) / 10
    if (isInsideAnyHouse(x, rz)) continue

    const match = sameLevelZones.find((z) => x >= z.minX && x <= z.maxX && rz >= z.minZ && rz <= z.maxZ)
    if (match) {
      candidates.push({ x, y: match.groundY, z: rz, zone: match.zone })
    }
  }
  if (candidates.length > 0) {
    return candidates[Math.floor(Math.random() * candidates.length)]
  }

  // Fallback for narrow bridges/platforms: stay within 14-28 studs inside the nearest safe zone
  const nearestZone = [...(sameLevelZones.length ? sameLevelZones : SAFE_DROP_ZONES)].sort((a, b) => {
    const ax = Math.max(a.minX, Math.min(a.maxX, px))
    const az = Math.max(a.minZ, Math.min(a.maxZ, pz))
    const bx = Math.max(b.minX, Math.min(b.maxX, px))
    const bz = Math.max(b.minZ, Math.min(b.maxZ, pz))
    return Math.hypot(ax - px, az - pz) - Math.hypot(bx - px, bz - pz)
  })[0]

  if (nearestZone) {
    for (let i = 0; i < 36; i++) {
      const rx = nearestZone.minX + Math.random() * (nearestZone.maxX - nearestZone.minX)
      const rz = nearestZone.minZ + Math.random() * (nearestZone.maxZ - nearestZone.minZ)
      const d = Math.hypot(rx - px, rz - pz)
      if (d >= NEAR_DROP_MIN_DIST && d <= NEAR_DROP_MAX_DIST && !isInsideAnyHouse(rx, rz)) {
        return {
          x: Math.round(rx * 10) / 10,
          y: nearestZone.groundY,
          z: Math.round(rz * 10) / 10,
          zone: nearestZone.zone,
        }
      }
    }
  }

  // Final guarantee: 16 studs away from player, outside house colliders
  const safeAngle = preferredAngle ?? Math.random() * Math.PI * 2
  const fx = Math.round(Math.max(-124, Math.min(124, px + Math.cos(safeAngle) * 16)) * 10) / 10
  const fz = Math.round(Math.max(-38, Math.min(168, pz + Math.sin(safeAngle) * 16)) * 10) / 10
  if (!isInsideAnyHouse(fx, fz)) {
    return { x: fx, y: Math.max(0.4, py - 2.2), z: fz, zone: 'Nearby' }
  }
  return { x: Math.round((px + 16) * 10) / 10, y: Math.max(0.4, py - 2.2), z: Math.round(pz * 10) / 10, zone: 'Nearby' }
}

export interface ChatMessageRecord {
  id: string
  uid: string
  displayName: string
  isAdmin: boolean
  level: number
  text: string
  createdAtMs: number
}

export interface RobuxDropRecord {
  id: string
  targetUid: string
  targetName: string
  issuedBy: string
  x: number
  y: number
  z: number
  count: number
  valuePerCoin: number
  createdAtMs: number
}

/* ============================= ADMIN TOOLS ============================= */

export async function adminGrantRobuxToPlayer(
  adminUser: User,
  targetUid: string,
  amount: number,
): Promise<void> {
  if (!isAdminUser(adminUser)) throw new Error('Admin access required.')
  assertValidUid(targetUid)
  const delta = Math.max(1, Math.min(100_000, Math.round(amount)))
  const path = `${WALLETS_COLLECTION}/${targetUid}`
  const ref = doc(db, WALLETS_COLLECTION, targetUid)

  let exists = false
  try {
    const snap = await getDoc(ref)
    exists = snap.exists()
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path)
  }

  if (exists) {
    try {
      await updateDoc(ref, {
        robux: increment(delta),
        updatedAt: serverTimestamp(),
      })
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path)
    }
    return
  }

  try {
    await setDoc(ref, {
      uid: targetUid,
      robux: delta,
      purchasedItems: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path)
  }
}

export async function adminGrantItemToPlayer(
  adminUser: User,
  targetUid: string,
  itemId: string,
): Promise<void> {
  if (!isAdminUser(adminUser)) throw new Error('Admin access required.')
  assertValidUid(targetUid)
  const cleanItemId = itemId.trim().slice(0, 40)
  if (!cleanItemId || !UID_PATTERN.test(cleanItemId)) {
    throw new Error('Invalid item ID.')
  }
  const path = `${WALLETS_COLLECTION}/${targetUid}`
  const ref = doc(db, WALLETS_COLLECTION, targetUid)

  let exists = false
  try {
    const snap = await getDoc(ref)
    exists = snap.exists()
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path)
  }

  if (exists) {
    try {
      await updateDoc(ref, {
        purchasedItems: arrayUnion(cleanItemId),
        updatedAt: serverTimestamp(),
      })
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path)
    }
    return
  }

  try {
    await setDoc(ref, {
      uid: targetUid,
      robux: 0,
      purchasedItems: [cleanItemId],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path)
  }
}

export async function adminUpdatePlayerLevelDirect(
  adminUser: User,
  targetUid: string,
  nextLevel: number,
  nextExp = 0,
): Promise<void> {
  if (!isAdminUser(adminUser)) throw new Error('Admin access required.')
  assertValidUid(targetUid)
  const safeLevel = Math.max(1, Math.min(MAX_LEVEL, Math.round(nextLevel)))
  const safeExp = Math.max(0, Math.min(999_999, Math.round(nextExp)))
  const path = `${PLAYERS_COLLECTION}/${targetUid}`
  const ref = doc(db, PLAYERS_COLLECTION, targetUid)
  try {
    await updateDoc(ref, {
      level: safeLevel,
      exp: safeExp,
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

export async function adminToggleCommandMode(
  adminUser: User,
  targetUid: string,
  enabled: boolean,
): Promise<void> {
  if (!isAdminUser(adminUser)) throw new Error('Admin access required.')
  assertValidUid(targetUid)
  const path = `${PLAYERS_COLLECTION}/${targetUid}`
  const ref = doc(db, PLAYERS_COLLECTION, targetUid)
  try {
    await updateDoc(ref, {
      commandsEnabled: Boolean(enabled),
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

export async function adminSendAction(
  adminUser: User,
  targetUid: string,
  type: AdminActionType,
  amount = 0,
): Promise<void> {
  if (!isAdminUser(adminUser)) throw new Error('Admin access required.')
  assertValidUid(targetUid)
  const safeAmount = Math.max(0, Math.min(100, Math.round(amount)))
  try {
    await addDoc(collection(db, ADMIN_ACTIONS_COLLECTION), {
      targetUid,
      issuedBy: adminUser.uid,
      type,
      amount: safeAmount,
      createdAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ADMIN_ACTIONS_COLLECTION)
  }
}

export async function sendExpulseCommand(
  callerUser: User,
  targetUid: string,
): Promise<void> {
  if (!callerUser.emailVerified) throw new Error('Verified account required.')
  assertValidUid(targetUid)
  try {
    await addDoc(collection(db, ADMIN_ACTIONS_COLLECTION), {
      targetUid,
      issuedBy: callerUser.uid,
      type: 'expulse',
      amount: 0,
      createdAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ADMIN_ACTIONS_COLLECTION)
  }
}

export function subscribeAdminActions(
  myUid: string,
  onAction: (action: AdminActionEvent) => void,
  onError: (err: unknown) => void,
): () => void {
  assertValidUid(myUid)
  const q = query(
    collection(db, ADMIN_ACTIONS_COLLECTION),
    where('targetUid', '==', myUid),
    limit(15),
  )

  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now()
      for (const change of snap.docChanges()) {
        if (change.type !== 'added') continue
        const d = change.doc.data()
        const ts = d.createdAt as Timestamp | null | undefined
        const createdAtMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : now
        if (now - createdAtMs > 60_000) {
          void deleteDoc(doc(db, ADMIN_ACTIONS_COLLECTION, change.doc.id)).catch(() => {})
          continue
        }
        const actionType: AdminActionType =
          d.type === 'kill' ? 'kill' : d.type === 'expulse' ? 'expulse' : 'grant_level'
        onAction({
          id: change.doc.id,
          targetUid: myUid,
          issuedBy: String(d.issuedBy ?? ''),
          type: actionType,
          amount: typeof d.amount === 'number' ? d.amount : 0,
          createdAtMs,
        })
        void deleteDoc(doc(db, ADMIN_ACTIONS_COLLECTION, change.doc.id)).catch(() => {})
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, ADMIN_ACTIONS_COLLECTION)
      } catch (wrapped) {
        onError(wrapped)
      }
    },
  )
}

/* ============================= LEVEL SYNC ============================= */

export async function syncPlayerLevel(
  user: User,
  level: number,
  exp: number,
  trophies?: number,
): Promise<void> {
  assertValidUid(user.uid)
  const safeLevel = Math.max(1, Math.min(MAX_LEVEL, Math.round(level)))
  const safeExp = Math.max(0, Math.min(999_999, Math.round(exp)))
  const path = `${PLAYERS_COLLECTION}/${user.uid}`
  const ref = doc(db, PLAYERS_COLLECTION, user.uid)
  const payload: {
    level: number
    exp: number
    updatedAt: ReturnType<typeof serverTimestamp>
    trophies?: number
  } = {
    level: safeLevel,
    exp: safeExp,
    updatedAt: serverTimestamp(),
  }
  if (typeof trophies === 'number') {
    payload.trophies = Math.max(0, Math.min(100_000, Math.round(trophies)))
  }
  try {
    await updateDoc(ref, payload)
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

/* ============================= ADMIN ROBUX DROP RAIN ============================= */

export async function adminDropRobuxRain(params: {
  adminUser: User
  targetUid: string
  targetName: string
  x: number
  y: number
  z: number
  count: number
  valuePerCoin: number
}): Promise<void> {
  if (!isAdminUser(params.adminUser)) throw new Error('Admin access required.')
  assertValidUid(params.targetUid)
  const clamped = (n: number, min: number, max: number) =>
    Math.round(Math.max(min, Math.min(max, Number.isFinite(n) ? n : 0)) * 100) / 100

  try {
    await addDoc(collection(db, ROBUX_DROPS_COLLECTION), {
      targetUid: params.targetUid,
      targetName: sanitizeDisplayName(params.targetName),
      issuedBy: params.adminUser.uid,
      x: clamped(params.x, -500, 500),
      y: clamped(params.y, -100, 300),
      z: clamped(params.z, -500, 500),
      count: Math.max(1, Math.min(30, Math.round(params.count))),
      valuePerCoin: Math.max(1, Math.min(100, Math.round(params.valuePerCoin))),
      createdAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ROBUX_DROPS_COLLECTION)
  }
}

export function subscribeRobuxDrops(
  onDrops: (drops: RobuxDropRecord[]) => void,
  onError: (err: unknown) => void,
): () => void {
  const q = query(
    collection(db, ROBUX_DROPS_COLLECTION),
    orderBy('createdAt', 'desc'),
    limit(20),
  )

  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now()
      const fresh: RobuxDropRecord[] = []
      for (const docSnap of snap.docs) {
        const d = docSnap.data()
        const ts = d.createdAt as Timestamp | null | undefined
        const createdAtMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : now
        if (now - createdAtMs > ROBUX_DROP_MAX_AGE_MS) continue
        fresh.push({
          id: docSnap.id,
          targetUid: String(d.targetUid ?? ''),
          targetName: sanitizeDisplayName(typeof d.targetName === 'string' ? d.targetName : undefined),
          issuedBy: String(d.issuedBy ?? ''),
          x: typeof d.x === 'number' ? d.x : 0,
          y: typeof d.y === 'number' ? d.y : 2.65,
          z: typeof d.z === 'number' ? d.z : 10,
          count: typeof d.count === 'number' ? Math.max(1, Math.min(30, Math.round(d.count))) : 10,
          valuePerCoin: typeof d.valuePerCoin === 'number' ? Math.max(1, Math.min(100, Math.round(d.valuePerCoin))) : 25,
          createdAtMs,
        })
      }
      onDrops(fresh)
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, ROBUX_DROPS_COLLECTION)
      } catch (wrapped) {
        onError(wrapped)
      }
    },
  )
}

/* ============================= ROBLOX CHAT ============================= */

export async function sendChatMessage(
  user: User,
  displayName: string,
  level: number,
  rawText: string,
): Promise<void> {
  if (!user.emailVerified) {
    throw new Error('Verified Google account required to chat.')
  }
  const text = rawText.trim().slice(0, CHAT_MAX_LENGTH)
  if (!text) return
  try {
    await addDoc(collection(db, CHAT_MESSAGES_COLLECTION), {
      uid: user.uid,
      displayName: sanitizeDisplayName(displayName),
      isAdmin: isAdminUser(user),
      level: Math.max(1, Math.min(MAX_LEVEL, Math.round(level))),
      text,
      createdAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, CHAT_MESSAGES_COLLECTION)
  }
}

export function subscribeChatMessages(
  onMessages: (messages: ChatMessageRecord[]) => void,
  onError: (err: unknown) => void,
): () => void {
  const q = query(
    collection(db, CHAT_MESSAGES_COLLECTION),
    orderBy('createdAt', 'desc'),
    limit(CHAT_HISTORY_LIMIT),
  )

  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now()
      const list: ChatMessageRecord[] = snap.docs.map((docSnap) => {
        const d = docSnap.data()
        const ts = d.createdAt as Timestamp | null | undefined
        const createdAtMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : now
        return {
          id: docSnap.id,
          uid: String(d.uid ?? ''),
          displayName: sanitizeDisplayName(typeof d.displayName === 'string' ? d.displayName : undefined),
          isAdmin: Boolean(d.isAdmin),
          level: typeof d.level === 'number' ? Math.max(1, Math.min(MAX_LEVEL, Math.floor(d.level))) : 1,
          text: typeof d.text === 'string' ? d.text.slice(0, CHAT_MAX_LENGTH) : '',
          createdAtMs,
        }
      })
      list.reverse()
      onMessages(list)
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, CHAT_MESSAGES_COLLECTION)
      } catch (wrapped) {
        onError(wrapped)
      }
    },
  )
}

export async function deleteChatMessage(adminUser: User, messageId: string): Promise<void> {
  if (!isAdminUser(adminUser)) throw new Error('Admin access required.')
  assertValidUid(messageId)
  const path = `${CHAT_MESSAGES_COLLECTION}/${messageId}`
  try {
    await deleteDoc(doc(db, CHAT_MESSAGES_COLLECTION, messageId))
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path)
  }
}

/* ============================= GLOBAL SERVER ALERTS ============================= */

export async function sendServerAlert(
  user: User,
  displayName: string,
  rawMessage: string,
): Promise<void> {
  if (!user.emailVerified) {
    throw new Error('Verified account required.')
  }
  const message = rawMessage.trim().slice(0, ALERT_MAX_LENGTH)
  if (!message) throw new Error('Alert message cannot be empty.')
  try {
    await addDoc(collection(db, SERVER_ALERTS_COLLECTION), {
      uid: user.uid,
      displayName: sanitizeDisplayName(displayName),
      isAdmin: isAdminUser(user),
      message,
      createdAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, SERVER_ALERTS_COLLECTION)
  }
}

export function subscribeServerAlerts(
  onAlerts: (alerts: ServerAlertRecord[]) => void,
  onError: (err: unknown) => void,
): () => void {
  const q = query(
    collection(db, SERVER_ALERTS_COLLECTION),
    orderBy('createdAt', 'desc'),
    limit(5),
  )

  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now()
      const fresh: ServerAlertRecord[] = []
      for (const docSnap of snap.docs) {
        const d = docSnap.data()
        const ts = d.createdAt as Timestamp | null | undefined
        const createdAtMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : now
        if (now - createdAtMs > ALERT_MAX_AGE_MS) continue
        fresh.push({
          id: docSnap.id,
          uid: String(d.uid ?? ''),
          displayName: sanitizeDisplayName(typeof d.displayName === 'string' ? d.displayName : undefined),
          isAdmin: Boolean(d.isAdmin),
          message: typeof d.message === 'string' ? d.message.slice(0, ALERT_MAX_LENGTH) : '',
          createdAtMs,
        })
      }
      onAlerts(fresh)
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, SERVER_ALERTS_COLLECTION)
      } catch (wrapped) {
        onError(wrapped)
      }
    },
  )
}
