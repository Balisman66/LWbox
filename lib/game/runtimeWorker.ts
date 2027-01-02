'use client'

import type { ChatMessageRecord } from '@/lib/firebase/adminChat'

/**
 * Shared persistent inline Blob Web Worker for off-main-thread UI & spawn work:
 * 1) Drop Robux (Sky Rain) coin spawn trajectories (Transferable Float32Array)
 * 2) Chat message formatting/indexing for zero-freeze first open
 *
 * Inline Blob URL is 100% compatible with both Next.js dev server and static
 * export builds (NEXT_EXPORT=1 / iOS WKWebView).
 */

export interface PreparedChatRow {
  id: string
  displayName: string
  levelLabel: string
  isAdmin: boolean
  text: string
}

interface RawChatItem {
  id: string
  displayName: string
  level: number
  isAdmin: boolean
  text: string
}

interface RobuxSpawnRequest {
  type: 'robux-spawns'
  reqId: number
  dropId: string
  x: number
  y: number
  z: number
  count: number
  valuePerCoin: number
}

interface ChatPrepareRequest {
  type: 'chat-prepare'
  reqId: number
  messages: RawChatItem[]
}

export const ROBUX_SPAWN_STRIDE = 9 // [x, startY, z, groundY, vy, angle, phase, isSingle, value]

function workerScriptMain() {
  function deterministicRand(seed: number): number {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123
    return x - Math.floor(x)
  }

  self.onmessage = function (ev: MessageEvent<RobuxSpawnRequest | ChatPrepareRequest>) {
    const msg = ev.data
    if (!msg) return

    if (msg.type === 'robux-spawns') {
      const count = Math.max(1, Math.min(30, Math.round(msg.count)))
      const isSingleRandom = count === 1
      let seedBase = 0
      for (let s = 0; s < msg.dropId.length; s++) {
        seedBase += msg.dropId.charCodeAt(s)
      }
      const value = Math.max(1, Math.min(100, Math.round(msg.valuePerCoin)))
      const out = new Float32Array(count * 9)
      const COIN_RADIUS_MAX = 11.5

      for (let i = 0; i < count; i++) {
        const r1 = deterministicRand(seedBase + i * 3.17)
        const r2 = deterministicRand(seedBase + i * 7.73)
        const r3 = deterministicRand(seedBase + i * 13.31)
        const angle = r1 * Math.PI * 2
        const radius = isSingleRandom || i < 2 ? 0 : Math.sqrt(r2) * COIN_RADIUS_MAX

        const ox = msg.x + Math.cos(angle) * radius
        const oz = msg.z + Math.sin(angle) * radius
        const startY = isSingleRandom ? msg.y + 24 : msg.y + 18 + i * 0.45 + r3 * 14
        const groundY = isSingleRandom ? msg.y + 1.8 : msg.y - 0.4
        const vy = -2 - r3 * 6
        const phase = r2 * Math.PI * 2

        const base = i * 9
        out[base + 0] = ox
        out[base + 1] = startY
        out[base + 2] = oz
        out[base + 3] = groundY
        out[base + 4] = vy
        out[base + 5] = angle
        out[base + 6] = phase
        out[base + 7] = isSingleRandom ? 1 : 0
        out[base + 8] = value
      }

      ;(self as unknown as Worker).postMessage(
        { type: 'robux-spawns-done', reqId: msg.reqId, count, buffer: out },
        [out.buffer],
      )
      return
    }

    if (msg.type === 'chat-prepare') {
      const list = msg.messages
      const rows: PreparedChatRow[] = new Array(list.length)
      for (let i = 0; i < list.length; i++) {
        const m = list[i]
        rows[i] = {
          id: m.id,
          displayName: String(m.displayName || 'Player').trim().slice(0, 28),
          levelLabel: `Lv.${Math.max(1, Math.floor(Number(m.level) || 1))}`,
          isAdmin: Boolean(m.isAdmin),
          text: String(m.text || ''),
        }
      }
      ;(self as unknown as Worker).postMessage({
        type: 'chat-prepare-done',
        reqId: msg.reqId,
        rows,
      })
    }
  }
}

let sharedWorker: Worker | null = null
let workerFailed = false
let nextReqId = 1
const pending = new Map<number, (data: unknown) => void>()

function getWorker(): Worker | null {
  if (workerFailed || typeof window === 'undefined' || typeof Worker === 'undefined' || typeof Blob === 'undefined') {
    return null
  }
  if (sharedWorker) return sharedWorker
  try {
    const body = workerScriptMain.toString()
    const inner = body.slice(body.indexOf('{') + 1, body.lastIndexOf('}'))
    const blob = new Blob([inner], { type: 'application/javascript' })
    const url = URL.createObjectURL(blob)
    const worker = new Worker(url)
    URL.revokeObjectURL(url)
    worker.onmessage = (ev: MessageEvent<{ reqId: number }>) => {
      const cb = pending.get(ev.data?.reqId)
      if (cb) {
        pending.delete(ev.data.reqId)
        cb(ev.data)
      }
    }
    worker.onerror = () => {
      workerFailed = true
      sharedWorker = null
      pending.forEach((cb) => cb(null))
      pending.clear()
    }
    sharedWorker = worker
    return worker
  } catch {
    workerFailed = true
    return null
  }
}

/**
 * Eagerly spawns the lightweight shared runtime worker once during idle time so
 * the very first Chat open or Drop Robux action incurs zero worker boot latency.
 */
export function prewarmRuntimeWorker(): void {
  getWorker()
}

function fallbackRobuxSpawns(
  dropId: string,
  x: number,
  y: number,
  z: number,
  count: number,
  valuePerCoin: number,
): Float32Array {
  const safeCount = Math.max(1, Math.min(30, Math.round(count)))
  const isSingleRandom = safeCount === 1
  let seedBase = 0
  for (let s = 0; s < dropId.length; s++) seedBase += dropId.charCodeAt(s)
  const val = Math.max(1, Math.min(100, Math.round(valuePerCoin)))
  const out = new Float32Array(safeCount * ROBUX_SPAWN_STRIDE)
  const det = (seed: number) => {
    const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453123
    return v - Math.floor(v)
  }
  for (let i = 0; i < safeCount; i++) {
    const r1 = det(seedBase + i * 3.17)
    const r2 = det(seedBase + i * 7.73)
    const r3 = det(seedBase + i * 13.31)
    const angle = r1 * Math.PI * 2
    const radius = isSingleRandom || i < 2 ? 0 : Math.sqrt(r2) * 11.5
    const base = i * ROBUX_SPAWN_STRIDE
    out[base + 0] = x + Math.cos(angle) * radius
    out[base + 1] = isSingleRandom ? y + 24 : y + 18 + i * 0.45 + r3 * 14
    out[base + 2] = z + Math.sin(angle) * radius
    out[base + 3] = isSingleRandom ? y + 1.8 : y - 0.4
    out[base + 4] = -2 - r3 * 6
    out[base + 5] = angle
    out[base + 6] = r2 * Math.PI * 2
    out[base + 7] = isSingleRandom ? 1 : 0
    out[base + 8] = val
  }
  return out
}

export function computeRobuxDropSpawns(
  dropId: string,
  x: number,
  y: number,
  z: number,
  count: number,
  valuePerCoin: number,
): Promise<Float32Array> {
  const worker = getWorker()
  if (!worker) {
    return Promise.resolve(fallbackRobuxSpawns(dropId, x, y, z, count, valuePerCoin))
  }
  const reqId = nextReqId++
  return new Promise<Float32Array>((resolve) => {
    pending.set(reqId, (res) => {
      const payload = res as { buffer?: Float32Array } | null
      if (payload?.buffer instanceof Float32Array) {
        resolve(payload.buffer)
      } else {
        resolve(fallbackRobuxSpawns(dropId, x, y, z, count, valuePerCoin))
      }
    })
    worker.postMessage({
      type: 'robux-spawns',
      reqId,
      dropId,
      x,
      y,
      z,
      count,
      valuePerCoin,
    } satisfies RobuxSpawnRequest)
  })
}

export function prepareChatRowsSync(messages: ChatMessageRecord[]): PreparedChatRow[] {
  const rows: PreparedChatRow[] = new Array(messages.length)
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]
    rows[i] = {
      id: m.id,
      displayName: String(m.displayName || 'Player').trim().slice(0, 28),
      levelLabel: `Lv.${Math.max(1, Math.floor(Number(m.level) || 1))}`,
      isAdmin: Boolean(m.isAdmin),
      text: String(m.text || ''),
    }
  }
  return rows
}

export function prepareChatRowsOffThread(messages: ChatMessageRecord[]): Promise<PreparedChatRow[]> {
  const worker = getWorker()
  if (!worker || messages.length === 0) {
    return Promise.resolve(prepareChatRowsSync(messages))
  }
  const reqId = nextReqId++
  const raw: RawChatItem[] = messages.map((m) => ({
    id: m.id,
    displayName: m.displayName,
    level: m.level,
    isAdmin: m.isAdmin,
    text: m.text,
  }))
  return new Promise<PreparedChatRow[]>((resolve) => {
    pending.set(reqId, (res) => {
      const payload = res as { rows?: PreparedChatRow[] } | null
      if (Array.isArray(payload?.rows)) {
        resolve(payload.rows)
      } else {
        resolve(prepareChatRowsSync(messages))
      }
    })
    worker.postMessage({ type: 'chat-prepare', reqId, messages: raw } satisfies ChatPrepareRequest)
  })
}
