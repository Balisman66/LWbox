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
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { sanitizeEquippedGear, type EquippedGear } from '@/lib/shop/catalog'
import { db } from './client'
import { handleFirestoreError, OperationType, withFirestoreTimeout } from './errors'
import { isAdminUser, PLAYERS_COLLECTION, sanitizeDisplayName } from './presence'

export const WALLETS_COLLECTION = 'wallets'
export const COMBAT_HITS_COLLECTION = 'combatHits'
export const COMBAT_KILLS_COLLECTION = 'combatKills'

const UID_PATTERN = /^[a-zA-Z0-9_\-]+$/
const STALE_EVENT_MS = 12_000

function assertValidUid(uid: string) {
  if (!uid || uid.length > 128 || !UID_PATTERN.test(uid)) {
    throw new Error('Invalid UID format.')
  }
}

export interface WalletData {
  uid: string
  robux: number
  purchasedItems: string[]
}

export interface CombatHitEvent {
  id: string
  attackerUid: string
  attackerName: string
  targetUid: string
  weaponId: string
  damage: number
  headshot: boolean
  createdAtMs: number
}

export interface CombatKillEvent {
  id: string
  killerUid: string
  victimUid: string
  victimName: string
  weaponId: string
  claimed: boolean
  createdAtMs: number
}

/* ============================= WALLET & INVENTORY ============================= */

export async function loadOrCreateWallet(user: User): Promise<WalletData> {
  const uid = user.uid
  assertValidUid(uid)
  const path = `${WALLETS_COLLECTION}/${uid}`
  const ref = doc(db, WALLETS_COLLECTION, uid)

  let snap
  try {
    snap = await withFirestoreTimeout(getDoc(ref), 9000)
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path)
  }

  if (snap.exists()) {
    const d = snap.data()
    return {
      uid,
      robux: typeof d.robux === 'number' ? Math.max(0, Math.floor(d.robux)) : 0,
      purchasedItems: Array.isArray(d.purchasedItems)
        ? d.purchasedItems.filter((x): x is string => typeof x === 'string' && x.length >= 1 && x.length <= 40)
        : [],
    }
  }

  // Strictly initialize at 0 Robux and empty purchased inventory
  try {
    await withFirestoreTimeout(
      setDoc(ref, {
        uid,
        robux: 0,
        purchasedItems: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      9000,
    )
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path)
  }

  return { uid, robux: 0, purchasedItems: [] }
}

export function subscribeWallet(
  uid: string,
  onWallet: (wallet: WalletData) => void,
  onError: (err: unknown) => void,
): () => void {
  assertValidUid(uid)
  const path = `${WALLETS_COLLECTION}/${uid}`
  const ref = doc(db, WALLETS_COLLECTION, uid)
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return
      const d = snap.data()
      onWallet({
        uid,
        robux: typeof d.robux === 'number' ? Math.max(0, Math.floor(d.robux)) : 0,
        purchasedItems: Array.isArray(d.purchasedItems)
          ? d.purchasedItems.filter((x): x is string => typeof x === 'string' && x.length >= 1 && x.length <= 40)
          : [],
      })
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path)
      } catch (wrapped) {
        onError(wrapped)
      }
    },
  )
}

export async function purchaseShopItem(
  user: User,
  currentRobux: number,
  itemId: string,
  price: number,
): Promise<void> {
  const uid = user.uid
  assertValidUid(uid)
  const nextRobux = Math.floor(currentRobux - price)
  if (nextRobux < 0 || price <= 0) {
    throw new Error('Not enough Robux.')
  }
  const path = `${WALLETS_COLLECTION}/${uid}`
  const ref = doc(db, WALLETS_COLLECTION, uid)
  try {
    await updateDoc(ref, {
      robux: nextRobux,
      purchasedItems: arrayUnion(itemId),
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

export async function earnRobux(user: User, amount: number): Promise<void> {
  const uid = user.uid
  assertValidUid(uid)
  const delta = Math.max(1, Math.min(100, Math.round(amount)))
  const path = `${WALLETS_COLLECTION}/${uid}`
  const ref = doc(db, WALLETS_COLLECTION, uid)
  try {
    await updateDoc(ref, {
      robux: increment(delta),
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

export async function adminGrantRobux(adminUser: User, targetUid: string, amount: number): Promise<void> {
  if (!isAdminUser(adminUser)) throw new Error('Admin access required.')
  assertValidUid(targetUid)
  const delta = Math.max(1, Math.min(100_000, Math.round(amount)))
  const path = `${WALLETS_COLLECTION}/${targetUid}`
  const ref = doc(db, WALLETS_COLLECTION, targetUid)
  try {
    await updateDoc(ref, {
      robux: increment(delta),
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

export async function saveEquippedGear(user: User, equipped: EquippedGear): Promise<void> {
  const uid = user.uid
  assertValidUid(uid)
  const path = `${PLAYERS_COLLECTION}/${uid}`
  const ref = doc(db, PLAYERS_COLLECTION, uid)
  try {
    await updateDoc(ref, {
      equipped: sanitizeEquippedGear(equipped),
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

export async function syncCombatStats(
  user: User,
  hp: number,
  kills: number,
  deaths: number,
): Promise<void> {
  const uid = user.uid
  assertValidUid(uid)
  const path = `${PLAYERS_COLLECTION}/${uid}`
  const ref = doc(db, PLAYERS_COLLECTION, uid)
  try {
    await updateDoc(ref, {
      hp: Math.max(0, Math.min(100, Math.round(hp))),
      kills: Math.max(0, Math.min(100_000, Math.round(kills))),
      deaths: Math.max(0, Math.min(100_000, Math.round(deaths))),
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

/* ============================= PVP COMBAT ============================= */

export async function sendCombatHit(params: {
  attackerUid: string
  attackerName: string
  targetUid: string
  weaponId: string
  damage: number
  headshot: boolean
}): Promise<void> {
  assertValidUid(params.attackerUid)
  assertValidUid(params.targetUid)
  if (params.attackerUid === params.targetUid) return
  try {
    await addDoc(collection(db, COMBAT_HITS_COLLECTION), {
      attackerUid: params.attackerUid,
      attackerName: sanitizeDisplayName(params.attackerName),
      targetUid: params.targetUid,
      weaponId: params.weaponId.slice(0, 40),
      damage: Math.max(1, Math.min(100, Math.round(params.damage))),
      headshot: Boolean(params.headshot),
      createdAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, COMBAT_HITS_COLLECTION)
  }
}

export function subscribeIncomingHits(
  myUid: string,
  onHit: (hit: CombatHitEvent) => void,
  onError: (err: unknown) => void,
): () => void {
  assertValidUid(myUid)
  const q = query(
    collection(db, COMBAT_HITS_COLLECTION),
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
        if (now - createdAtMs > STALE_EVENT_MS) {
          void deleteDoc(doc(db, COMBAT_HITS_COLLECTION, change.doc.id)).catch(() => {})
          continue
        }
        onHit({
          id: change.doc.id,
          attackerUid: String(d.attackerUid ?? ''),
          attackerName: sanitizeDisplayName(typeof d.attackerName === 'string' ? d.attackerName : undefined),
          targetUid: myUid,
          weaponId: String(d.weaponId ?? ''),
          damage: typeof d.damage === 'number' ? d.damage : 0,
          headshot: Boolean(d.headshot),
          createdAtMs,
        })
        void deleteDoc(doc(db, COMBAT_HITS_COLLECTION, change.doc.id)).catch(() => {})
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COMBAT_HITS_COLLECTION)
      } catch (wrapped) {
        onError(wrapped)
      }
    },
  )
}

export async function reportDeathToKiller(params: {
  killerUid: string
  victimUid: string
  victimName: string
  weaponId: string
}): Promise<void> {
  assertValidUid(params.killerUid)
  assertValidUid(params.victimUid)
  if (params.killerUid === params.victimUid) return
  try {
    await addDoc(collection(db, COMBAT_KILLS_COLLECTION), {
      killerUid: params.killerUid,
      victimUid: params.victimUid,
      victimName: sanitizeDisplayName(params.victimName),
      weaponId: params.weaponId.slice(0, 40),
      claimed: false,
      createdAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, COMBAT_KILLS_COLLECTION)
  }
}

export function subscribeMyKills(
  myUid: string,
  onKill: (kill: CombatKillEvent) => void,
  onError: (err: unknown) => void,
): () => void {
  assertValidUid(myUid)
  const q = query(
    collection(db, COMBAT_KILLS_COLLECTION),
    where('killerUid', '==', myUid),
    limit(15),
  )
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now()
      for (const change of snap.docChanges()) {
        if (change.type !== 'added') continue
        const d = change.doc.data()
        if (d.claimed) continue
        const ts = d.createdAt as Timestamp | null | undefined
        const createdAtMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : now
        if (now - createdAtMs > 60_000) continue
        onKill({
          id: change.doc.id,
          killerUid: myUid,
          victimUid: String(d.victimUid ?? ''),
          victimName: sanitizeDisplayName(typeof d.victimName === 'string' ? d.victimName : undefined),
          weaponId: String(d.weaponId ?? ''),
          claimed: false,
          createdAtMs,
        })
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COMBAT_KILLS_COLLECTION)
      } catch (wrapped) {
        onError(wrapped)
      }
    },
  )
}

export async function claimKillBounty(killId: string): Promise<void> {
  assertValidUid(killId)
  const path = `${COMBAT_KILLS_COLLECTION}/${killId}`
  try {
    await updateDoc(doc(db, COMBAT_KILLS_COLLECTION, killId), {
      claimed: true,
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}
