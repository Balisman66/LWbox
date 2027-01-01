'use client'

import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { db } from './client'
import { handleFirestoreError, OperationType } from './errors'
import { isAdminUser } from './presence'

export const WORLD_SETTINGS_COLLECTION = 'worldSettings'
export const WORLD_SETTINGS_DOC_ID = 'global'

export type TerrainTheme = 'default' | 'organic'
export type TreesTheme = 'default' | 'sakura'

export const VALID_TERRAIN_THEMES: readonly TerrainTheme[] = ['default', 'organic']
export const VALID_TREES_THEMES: readonly TreesTheme[] = ['default', 'sakura']

export interface WorldSettings {
  terrain: TerrainTheme
  trees: TreesTheme
  updatedBy?: string
  updatedAtMs?: number
}

export const DEFAULT_WORLD_SETTINGS: WorldSettings = {
  terrain: 'default',
  trees: 'default',
}

function sanitizeTerrain(raw: unknown): TerrainTheme {
  return raw === 'organic' ? 'organic' : 'default'
}

function sanitizeTrees(raw: unknown): TreesTheme {
  return raw === 'sakura' ? 'sakura' : 'default'
}

export function subscribeWorldSettings(
  onUpdate: (settings: WorldSettings) => void,
  onError?: (err: unknown) => void,
): () => void {
  const ref = doc(db, WORLD_SETTINGS_COLLECTION, WORLD_SETTINGS_DOC_ID)
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate({ ...DEFAULT_WORLD_SETTINGS })
        return
      }
      const d = snap.data() as Record<string, unknown>
      const ts = d.updatedAt as Timestamp | undefined
      onUpdate({
        terrain: sanitizeTerrain(d.terrain),
        trees: sanitizeTrees(d.trees),
        updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
        updatedAtMs: ts?.toMillis ? ts.toMillis() : undefined,
      })
    },
    (err) => {
      onError?.(err)
      handleFirestoreError(err, OperationType.GET, `${WORLD_SETTINGS_COLLECTION}/${WORLD_SETTINGS_DOC_ID}`)
    },
  )
}

export async function adminSaveWorldSettings(
  adminUser: User,
  next: { terrain: TerrainTheme; trees: TreesTheme },
): Promise<void> {
  if (!isAdminUser(adminUser)) throw new Error('Admin access required.')
  const terrain = sanitizeTerrain(next.terrain)
  const trees = sanitizeTrees(next.trees)
  const ref = doc(db, WORLD_SETTINGS_COLLECTION, WORLD_SETTINGS_DOC_ID)
  try {
    await setDoc(ref, {
      terrain,
      trees,
      updatedBy: adminUser.uid,
      updatedAt: serverTimestamp(),
    })
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${WORLD_SETTINGS_COLLECTION}/${WORLD_SETTINGS_DOC_ID}`)
    throw err
  }
}
