'use client'

let cleanupRan = false

/**
 * Keys that represent strictly regenerable client caches or temporary UI/media scratch data.
 * Explicitly NEVER touches Firebase Auth persistence, IndexedDB (firebaseLocalStorageDb),
 * player profile/username, wallet/trophies, custom Minecraft skin, or game settings.
 */
const REGENERABLE_KEY_PATTERN = /^(lwbox:(cache|tmp|temp|glb_cache|weather_cache)|__lwbox_tmp|glb_cache|weather_cache)/i

/**
 * Protected cache names/keys that must always be preserved across launches.
 */
const PROTECTED_PATTERN = /(firebase|auth|identity|token|user|session_user|skin|trophy|trophies|wallet|settings|pref)/i

/**
 * Clears only regenerable runtime caches once per app launch so fresh sessions start clean
 * without signing the user out or deleting persisted player data.
 */
export function clearRegenerableCachesOnLaunch(): void {
  if (cleanupRan || typeof window === 'undefined') return
  cleanupRan = true

  // 1. Purge only regenerable CacheStorage entries (never touch auth/firebase caches)
  try {
    if ('caches' in window && window.caches?.keys) {
      void window.caches
        .keys()
        .then((names) =>
          Promise.all(
            names
              .filter((name) => !PROTECTED_PATTERN.test(name))
              .map((name) => window.caches.delete(name)),
          ),
        )
        .catch(() => {})
    }
  } catch {
    // Ignore storage access restrictions (e.g. private browsing)
  }

  // 2. Purge only explicitly regenerable/temporary sessionStorage entries
  try {
    const ss = window.sessionStorage
    const toRemove: string[] = []
    for (let i = 0; i < ss.length; i++) {
      const key = ss.key(i)
      if (!key) continue
      if (REGENERABLE_KEY_PATTERN.test(key) && !PROTECTED_PATTERN.test(key)) {
        toRemove.push(key)
      }
    }
    for (const key of toRemove) ss.removeItem(key)
  } catch {
    // Ignore
  }

  // 3. Purge only explicitly regenerable/temporary localStorage entries
  try {
    const ls = window.localStorage
    const toRemove: string[] = []
    for (let i = 0; i < ls.length; i++) {
      const key = ls.key(i)
      if (!key) continue
      if (REGENERABLE_KEY_PATTERN.test(key) && !PROTECTED_PATTERN.test(key)) {
        toRemove.push(key)
      }
    }
    for (const key of toRemove) ls.removeItem(key)
  } catch {
    // Ignore
  }
}

/**
 * Yields execution back to the browser event loop / next frame so heavy procedural
 * asset assembly runs incrementally without freezing input or rendering.
 */
export function yieldToFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => resolve())
    } else {
      setTimeout(resolve, 0)
    }
  })
}

/**
 * Schedules non-urgent background work during idle browser slices.
 */
export function runWhenIdle(cb: () => void, timeoutMs = 1500): () => void {
  if (typeof window === 'undefined') return () => {}
  const w = window as Window & {
    requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number
    cancelIdleCallback?: (id: number) => void
  }
  if (typeof w.requestIdleCallback === 'function') {
    const id = w.requestIdleCallback(cb, { timeout: timeoutMs })
    return () => {
      if (typeof w.cancelIdleCallback === 'function') w.cancelIdleCallback(id)
    }
  }
  const timer = window.setTimeout(cb, Math.min(timeoutMs, 600))
  return () => window.clearTimeout(timer)
}
