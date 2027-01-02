import type { LuaPlayerHandle, LuaWorld } from '@/lib/lua/runtime'
import type { AnimId } from './animations'
import type { PartDef } from './types'

// Numeros clasicos del estilo Roblox: 1 stud = 1 unidad
export const GRAVITY = 196.2
export const WALK_SPEED = 16
export const JUMP_POWER = 50
export const PLAYER_HALF = { x: 1, y: 2.5, z: 1 }
const MAX_FALL_SPEED = 320
// iman de monedas: al acercarse, los Robux vuelan hacia el jugador
const MAGNET_RADIUS = 8.5
const MAGNET_ACCEL = 130
const MAGNET_MAX_SPEED = 62
const MAGNET_PICKUP = 1.5
const COIN_BOB = 0.26
// altura maxima de escalon que el personaje sube caminando (placa de spawn: 0.16)
const STEP_UP = 0.4

// Camara estilo Roblox: valores reales del modulo de camara (StarterPlayer / BaseCamera)
// CameraMinZoomDistance = 0.5, CameraMaxZoomDistance = 128, distancia inicial 12.5,
// umbral de primera persona = 1.0 stud y curvatura de zoom 0.5 por muesca de rueda.
export const ZOOM_MIN = 0.5
export const ZOOM_MAX = 128
export const ZOOM_DEFAULT = 12.5
export const ZOOM_FIRST_PERSON = 1.0
const ZOOM_CURVATURE = 0.34
export const PITCH_MIN = -0.35
export const PITCH_MAX = 1.25

export interface InputState {
  forward: boolean
  back: boolean
  left: boolean
  right: boolean
  jump: boolean
  flyDown: boolean
  joyX: number
  joyY: number
}

export interface RuntimePart {
  def: PartDef
  pos: { x: number; y: number; z: number }
  delta: { x: number; y: number; z: number }
  spin: number
  collected: boolean
  collectedAt: number
  attract: boolean
  attractSpeed: number
  inside: boolean
  padCooldown: number
}

export interface GameSnapshot {
  coins: number
  totalCoins: number
  time: number
  checkpoint: number
  zone: string
  deaths: number
  started: boolean
  won: boolean
  activeAnim: AnimId | null
}

export interface GameEvents {
  onMessage?: (text: string) => void
  onDeath?: () => void
  onWin?: (title: string, subtitle: string) => void
  onSfx?: (name: string) => void
  onCoinCollected?: (amount: number) => void
}

interface Box {
  minX: number
  maxX: number
  minY: number
  maxY: number
  minZ: number
  maxZ: number
}

function partBox(part: RuntimePart, inflate: number): Box {
  const hx = part.def.sx / 2 + inflate
  const hy = part.def.sy / 2 + inflate
  const hz = part.def.sz / 2 + inflate
  return {
    minX: part.pos.x - hx,
    maxX: part.pos.x + hx,
    minY: part.pos.y - hy,
    maxY: part.pos.y + hy,
    minZ: part.pos.z - hz,
    maxZ: part.pos.z + hz,
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

export class GameEngine {
  world: LuaWorld | null = null
  parts: RuntimePart[] = []
  totalCoins = 0
  input: InputState = { forward: false, back: false, left: false, right: false, jump: false, flyDown: false, joyX: 0, joyY: 0 }
  events: GameEvents = {}

  pos = { x: 0, y: 2.65, z: 10 }
  vel = { x: 0, y: 0, z: 0 }
  grounded = false
  groundPart: RuntimePart | null = null
  facing = Math.PI
  private targetFacing = Math.PI

  yaw = 0
  pitch = 0.34
  dist = ZOOM_DEFAULT
  targetDist = ZOOM_DEFAULT
  firstPerson = false

  clock = 0
  time = 0
  started = false
  won = false
  // desprender piezas como en Roblox ("break joints")
  detached = false
  detachNonce = 0
  detachedFloor = 0
  private detachTimer = 0
  private detachDuration = 2.35
  coins = 0
  deaths = 0
  checkpoint = 0
  respawn = { x: 0, y: 0, z: 10 }
  immortal = false
  flying = false
  invisible = false
  activeAnim: AnimId | null = null
  animTime = 0
  animNonce = 0
  sitting = false
  sitAnchor = { x: 0, y: 0, z: 0, facing: 0 }
  private boostMult = 1
  private boostUntil = 0

  setWorld(world: LuaWorld) {
    this.world = world
    this.parts = world.parts.map((def) => ({
      def,
      pos: { x: def.x, y: def.y, z: def.z },
      delta: { x: 0, y: 0, z: 0 },
      spin: 0,
      collected: false,
      collectedAt: -1,
      attract: false,
      attractSpeed: 0,
      inside: false,
      padCooldown: 0,
    }))
    this.totalCoins = this.parts.filter((p) => p.def.coin).length
    this.respawn = { x: world.spawn.x, y: world.spawn.y, z: world.spawn.z }
    this.pos = { x: world.spawn.x, y: world.spawn.y + PLAYER_HALF.y + 0.06, z: world.spawn.z }
    this.facing = Math.PI
    this.targetFacing = Math.PI
  }

  start() {
    if (this.started || !this.world) return
    this.started = true
    this.time = 0
    // el recorrido sale hacia -Z: orientar camara y avatar al empezar
    this.yaw = 0
    this.facing = Math.PI
    this.targetFacing = Math.PI
    this.world.start()
  }

  orbit(dx: number, dy: number) {
    this.yaw -= dx * 0.0052
    this.pitch = Math.min(PITCH_MAX, Math.max(PITCH_MIN, this.pitch + dy * 0.0042))
  }

  /** Rueda del raton: cada muesca escala la distancia con la curvatura del zoom de Roblox (+ aleja, - acerca). */
  zoom(steps: number) {
    if (!Number.isFinite(steps) || steps === 0) return
    this.setTargetDist(this.targetDist * Math.exp(Math.max(-3, Math.min(3, steps)) * ZOOM_CURVATURE))
  }

  /** Pinza tactil: separar los dedos acerca la camara; juntarlos la aleja. */
  pinch(scale: number) {
    if (!Number.isFinite(scale) || scale <= 0) return
    this.setTargetDist(this.targetDist * scale)
  }

  /** Doble toque en movil: alterna primera persona (0.5) y distancia por defecto (12.5), como Roblox. */
  toggleZoom() {
    this.setTargetDist(this.targetDist < ZOOM_FIRST_PERSON + 0.5 ? ZOOM_DEFAULT : ZOOM_MIN)
  }

  private setTargetDist(d: number) {
    this.targetDist = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, d))
  }

  resetInput() {
    this.input.forward = false
    this.input.back = false
    this.input.left = false
    this.input.right = false
    this.input.jump = false
    this.input.flyDown = false
    this.input.joyX = 0
    this.input.joyY = 0
  }

  rescueToRespawn() {
    this.detached = false
    this.detachTimer = 0
    this.sitting = false
    this.pos = { x: this.respawn.x, y: this.respawn.y + PLAYER_HALF.y + 0.06, z: this.respawn.z }
    this.vel = { x: 0, y: 0, z: 0 }
    this.grounded = false
    this.groundPart = null
  }

  forceRespawn() {
    if (!this.started || this.won) return
    if (this.immortal) {
      this.rescueToRespawn()
      return
    }
    this.die()
  }

  restartRun() {
    if (!this.world) return
    this.won = false
    this.started = true
    this.time = 0
    this.coins = 0
    this.deaths = 0
    this.checkpoint = 0
    this.detached = false
    this.detachTimer = 0
    this.activeAnim = null
    this.animTime = 0
    this.sitting = false
    this.boostMult = 1
    this.boostUntil = 0
    this.respawn = { x: this.world.spawn.x, y: this.world.spawn.y, z: this.world.spawn.z }
    this.pos = { x: this.world.spawn.x, y: this.world.spawn.y + PLAYER_HALF.y + 0.06, z: this.world.spawn.z }
    this.vel = { x: 0, y: 0, z: 0 }
    this.grounded = false
    this.groundPart = null
    this.yaw = 0
    this.facing = Math.PI
    this.targetFacing = Math.PI
    this.resetInput()
    for (const part of this.parts) {
      part.collected = false
      part.collectedAt = -1
      part.attract = false
      part.attractSpeed = 0
      part.inside = false
      part.padCooldown = 0
      part.pos.x = part.def.x
      part.pos.y = part.def.y
      part.pos.z = part.def.z
    }
    this.world.start()
  }

  applyCombatKill(silentToast = false) {
    if (!this.started || this.won || this.immortal) return
    this.deaths += 1
    this.rescueToRespawn()
    this.events.onSfx?.('die')
    if (!silentToast) this.events.onDeath?.()
  }

  breakApart() {
    if (!this.started || this.won || this.detached) return
    this.activeAnim = null
    this.sitting = false
    this.detached = true
    this.detachNonce += 1
    this.detachTimer = this.detachDuration
    this.detachedFloor = this.grounded ? 0 : -1.6
    this.vel.x = 0
    this.vel.z = 0
    this.events.onSfx?.('break')
  }

  playAnim(id: AnimId) {
    this.sitting = false
    this.activeAnim = id
    this.animTime = 0
    this.animNonce += 1
    this.events.onSfx?.('emote')
  }

  stopAnim() {
    this.activeAnim = null
    this.animTime = 0
  }

  sitOn(x: number, y: number, z: number, facing: number) {
    if (!this.started || this.won || this.detached) return
    this.flying = false
    this.activeAnim = null
    this.animTime = 0
    this.sitting = true
    this.sitAnchor = { x, y, z, facing }
    this.pos.x = x
    this.pos.y = y
    this.pos.z = z
    this.vel.x = 0
    this.vel.y = 0
    this.vel.z = 0
    this.grounded = true
    this.groundPart = null
    this.facing = facing
    this.targetFacing = facing
    this.events.onSfx?.('emote')
  }

  standUp() {
    if (!this.sitting) return
    this.sitting = false
    this.animTime = 0
    // Paso suave al frente del banco para no quedar dentro de la madera
    this.pos.x = this.sitAnchor.x + Math.sin(this.sitAnchor.facing) * 2.15
    this.pos.z = this.sitAnchor.z + Math.cos(this.sitAnchor.facing) * 2.15
    this.pos.y = PLAYER_HALF.y + 0.08
    this.vel.x = 0
    this.vel.y = 0
    this.vel.z = 0
    this.grounded = true
    this.groundPart = null
  }

  makeLuaPlayer(): LuaPlayerHandle {
    return {
      coins: this.coins,
      time: this.time,
      checkpoint: this.checkpoint,
      total: this.totalCoins,
      x: this.pos.x,
      y: this.pos.y,
      z: this.pos.z,
      addCoins: (n) => {
        const delta = Math.round(n)
        this.coins = Math.max(0, this.coins + delta)
        if (delta > 0) this.events.onCoinCollected?.(delta)
      },
      say: (text) => {
        this.events.onMessage?.(String(text))
      },
      setRespawn: (x, y, z, index) => {
        this.respawn = { x, y, z }
        const idx = Math.round(index || 0)
        if (idx > this.checkpoint) {
          this.checkpoint = idx
          this.events.onSfx?.('cp')
        }
      },
      boost: (mult, dur) => {
        this.boostMult = Math.max(1, mult)
        this.boostUntil = this.clock + Math.max(0, dur)
      },
      win: (title, subtitle) => {
        if (this.won) return
        this.won = true
        this.events.onSfx?.('win')
        this.events.onWin?.(title || 'LO LOGRASTE', subtitle || '')
      },
    }
  }

  private overlaps(b: Box, extra: number): boolean {
    const px = PLAYER_HALF.x + extra
    const py = PLAYER_HALF.y + extra
    const pz = PLAYER_HALF.z + extra
    return (
      this.pos.x - px < b.maxX &&
      this.pos.x + px > b.minX &&
      this.pos.y - py < b.maxY &&
      this.pos.y + py > b.minY &&
      this.pos.z - pz < b.maxZ &&
      this.pos.z + pz > b.minZ
    )
  }

  private overlapsPart(part: RuntimePart, extra: number): boolean {
    const rotY = part.def.rotY ?? 0
    if (Math.abs(rotY) < 1e-4) return this.overlaps(partBox(part, extra), 0)
    const hy = part.def.sy / 2 + extra
    const py = PLAYER_HALF.y
    if (this.pos.y - py >= part.pos.y + hy || this.pos.y + py <= part.pos.y - hy) return false
    const hx = part.def.sx / 2 + extra
    const hz = part.def.sz / 2 + extra
    const c = Math.cos(rotY)
    const s = Math.sin(rotY)
    const dx = this.pos.x - part.pos.x
    const dz = this.pos.z - part.pos.z
    // Inverse of Three.js rotation.y = rotY
    const lx = dx * c - dz * s
    const lz = dx * s + dz * c
    const cx = Math.max(-hx, Math.min(hx, lx))
    const cz = Math.max(-hz, Math.min(hz, lz))
    const ex = lx - cx
    const ez = lz - cz
    const r = PLAYER_HALF.x
    return ex * ex + ez * ez < r * r
  }

  private resolveRotatedHorizontal(part: RuntimePart): void {
    const rotY = part.def.rotY ?? 0
    if (Math.abs(rotY) < 1e-4) return
    const hy = part.def.sy / 2
    const minY = part.pos.y - hy
    const maxY = part.pos.y + hy
    const feet = this.pos.y - PLAYER_HALF.y
    if (feet >= maxY - 0.05 || this.pos.y + PLAYER_HALF.y <= minY) return
    const hx = part.def.sx / 2
    const hz = part.def.sz / 2
    const c = Math.cos(rotY)
    const s = Math.sin(rotY)
    const dx = this.pos.x - part.pos.x
    const dz = this.pos.z - part.pos.z
    const lx = dx * c - dz * s
    const lz = dx * s + dz * c
    const cx = Math.max(-hx, Math.min(hx, lx))
    const cz = Math.max(-hz, Math.min(hz, lz))
    const ex = lx - cx
    const ez = lz - cz
    const r = PLAYER_HALF.x
    const distSq = ex * ex + ez * ez
    if (distSq >= r * r) return

    if (maxY - feet <= STEP_UP && this.vel.y <= 0.5) {
      this.pos.y = maxY + PLAYER_HALF.y + 0.002
      this.vel.y = 0
      this.grounded = true
      this.groundPart = part
      return
    }

    let pushLocalX = 0
    let pushLocalZ = 0
    if (distSq > 1e-6) {
      const dist = Math.sqrt(distSq)
      const pen = r - dist
      pushLocalX = (ex / dist) * pen
      pushLocalZ = (ez / dist) * pen
    } else {
      // Center is inside the box: push out toward nearest face
      const penX = hx - Math.abs(lx)
      const penZ = hz - Math.abs(lz)
      if (penX < penZ) pushLocalX = (lx >= 0 ? 1 : -1) * (penX + r)
      else pushLocalZ = (lz >= 0 ? 1 : -1) * (penZ + r)
    }
    this.pos.x += pushLocalX * c + pushLocalZ * s
    this.pos.z += -pushLocalX * s + pushLocalZ * c
  }

  private die() {
    this.deaths += 1
    this.detached = false
    this.detachTimer = 0
    this.activeAnim = null
    this.animTime = 0
    this.sitting = false
    this.pos = { x: this.respawn.x, y: this.respawn.y + PLAYER_HALF.y + 0.06, z: this.respawn.z }
    this.vel = { x: 0, y: 0, z: 0 }
    this.grounded = false
    this.groundPart = null
    for (const part of this.parts) {
      part.inside = false
      if (part.def.coin && !part.collected) {
        part.attract = false
        part.attractSpeed = 0
        part.pos.x = part.def.x
        part.pos.y = part.def.y
        part.pos.z = part.def.z
      }
    }
    this.events.onSfx?.('die')
    this.events.onDeath?.()
  }

  update(rawDt: number) {
    const dt = Math.min(Math.max(rawDt, 0), 0.05)
    this.clock += dt

    // zoom suavizado: la camara persigue la distancia objetivo y entra en primera persona bajo 1 stud
    this.dist += (this.targetDist - this.dist) * (1 - Math.exp(-dt * 14))
    if (Math.abs(this.targetDist - this.dist) < 0.003) this.dist = this.targetDist
    this.firstPerson = this.dist < ZOOM_FIRST_PERSON

    for (const part of this.parts) {
      if (part.padCooldown > 0) part.padCooldown = Math.max(0, part.padCooldown - dt)
      const def = part.def
      if (def.move) {
        const s = Math.sin(this.clock * def.move.speed + def.move.phase) * def.move.dist
        const nx = def.x + def.move.dx * s
        const ny = def.y + def.move.dy * s
        const nz = def.z + def.move.dz * s
        part.delta.x = nx - part.pos.x
        part.delta.y = ny - part.pos.y
        part.delta.z = nz - part.pos.z
        part.pos.x = nx
        part.pos.y = ny
        part.pos.z = nz
      }
      if (def.spin) part.spin += def.spin * dt
      if (def.coin && !part.collected && !part.attract) {
        part.pos.x = def.x
        part.pos.z = def.z
        part.pos.y = def.y + Math.sin(this.clock * 2.4 + def.id * 0.7) * COIN_BOB
      }
    }

    if (!this.started) {
      this.yaw += dt * 0.06
      return
    }
    if (this.won) return
    if (this.detached) {
      this.detachTimer -= dt
      if (this.detachTimer <= 0) this.detached = false
      return
    }
    this.time += dt

    // ---- movimiento horizontal relativo a la camara --------------------
    const speedMult = this.clock < this.boostUntil ? this.boostMult : 1
    const speed = WALK_SPEED * speedMult * (this.flying ? 2.2 : 1)
    let ix = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0) + this.input.joyX
    let iz = (this.input.forward ? 1 : 0) - (this.input.back ? 1 : 0) + this.input.joyY
    const mag = Math.hypot(ix, iz)
    if (mag > 1) {
      ix /= mag
      iz /= mag
    }
    const sinY = Math.sin(this.yaw)
    const cosY = Math.cos(this.yaw)
    const moveX = -sinY * iz + cosY * ix
    const moveZ = -cosY * iz - sinY * ix
    if (this.sitting) {
      if (mag > 0.18 || this.input.jump || this.input.flyDown) {
        this.standUp()
      } else {
        this.pos.x = this.sitAnchor.x
        this.pos.y = this.sitAnchor.y
        this.pos.z = this.sitAnchor.z
        this.vel.x = 0
        this.vel.y = 0
        this.vel.z = 0
        this.grounded = true
        this.groundPart = null
        this.facing = this.sitAnchor.facing
        this.targetFacing = this.sitAnchor.facing
        this.animTime += dt
        this.world?.tick(dt)
        return
      }
    }
    this.vel.x = moveX * speed
    this.vel.z = moveZ * speed
    if (mag > 0.05) this.targetFacing = Math.atan2(moveX, moveZ)
    if (this.activeAnim) {
      if (mag > 0.1 || this.input.jump || this.input.flyDown) {
        this.activeAnim = null
        this.animTime = 0
      } else {
        this.animTime += dt
      }
    }
    this.facing = lerpAngle(this.facing, this.targetFacing, 1 - Math.exp(-dt * 14))

    // arrastre de plataformas moviles
    if (!this.flying && this.grounded && this.groundPart) {
      this.pos.x += this.groundPart.delta.x
      this.pos.y += this.groundPart.delta.y
      this.pos.z += this.groundPart.delta.z
    }

    // ---- vuelo o salto y gravedad --------------------------------------
    if (this.flying) {
      const vertical = (this.input.jump ? 1 : 0) - (this.input.flyDown ? 1 : 0)
      this.vel.y = vertical * 32
      this.grounded = false
      this.groundPart = null
    } else {
      if (this.input.jump && this.grounded) {
        this.vel.y = JUMP_POWER
        this.grounded = false
        this.groundPart = null
        this.events.onSfx?.('jump')
      }
      this.vel.y = Math.max(this.vel.y - GRAVITY * dt, -MAX_FALL_SPEED)
    }

    const prevBottom = this.pos.y - PLAYER_HALF.y
    const prevTop = this.pos.y + PLAYER_HALF.y
    this.pos.y += this.vel.y * dt
    this.grounded = false
    this.groundPart = null
    for (const part of this.parts) {
      if (!part.def.collide || part.def.coin) continue
      const b = partBox(part, 0)
      if (!this.overlapsPart(part, 0)) continue
      if (this.vel.y <= 0 && prevBottom >= b.maxY - 0.75) {
        this.pos.y = b.maxY + PLAYER_HALF.y
        this.vel.y = 0
        this.grounded = true
        this.groundPart = part
      } else if (this.vel.y > 0 && prevTop <= b.minY + 0.75) {
        this.pos.y = b.minY - PLAYER_HALF.y
        this.vel.y = 0
      }
    }

    // ---- colision lateral eje X ----------------------------------------
    this.pos.x += this.vel.x * dt
    for (const part of this.parts) {
      if (!part.def.collide || part.def.coin || (part.def.rotY && Math.abs(part.def.rotY) >= 1e-4)) continue
      const b = partBox(part, 0)
      if (!this.overlaps(b, 0)) continue
      const feet = this.pos.y - PLAYER_HALF.y
      if (feet >= b.maxY - 0.05) continue
      // escalones bajos (como la placa de spawn): se sube a ellos en vez de quedar bloqueado
      if (b.maxY - feet <= STEP_UP && this.vel.y <= 0.5) {
        this.pos.y = b.maxY + PLAYER_HALF.y + 0.002
        this.vel.y = 0
        this.grounded = true
        this.groundPart = part
        continue
      }
      if (this.vel.x > 0) this.pos.x = b.minX - PLAYER_HALF.x
      else if (this.vel.x < 0) this.pos.x = b.maxX + PLAYER_HALF.x
      else this.pos.x = this.pos.x - b.minX < b.maxX - this.pos.x ? b.minX - PLAYER_HALF.x : b.maxX + PLAYER_HALF.x
    }

    // ---- colision lateral eje Z ----------------------------------------
    this.pos.z += this.vel.z * dt
    for (const part of this.parts) {
      if (!part.def.collide || part.def.coin || (part.def.rotY && Math.abs(part.def.rotY) >= 1e-4)) continue
      const b = partBox(part, 0)
      if (!this.overlaps(b, 0)) continue
      const feet = this.pos.y - PLAYER_HALF.y
      if (feet >= b.maxY - 0.05) continue
      if (b.maxY - feet <= STEP_UP && this.vel.y <= 0.5) {
        this.pos.y = b.maxY + PLAYER_HALF.y + 0.002
        this.vel.y = 0
        this.grounded = true
        this.groundPart = part
        continue
      }
      if (this.vel.z > 0) this.pos.z = b.minZ - PLAYER_HALF.z
      else if (this.vel.z < 0) this.pos.z = b.maxZ + PLAYER_HALF.z
      else this.pos.z = this.pos.z - b.minZ < b.maxZ - this.pos.z ? b.minZ - PLAYER_HALF.z : b.maxZ + PLAYER_HALF.z
    }

    // ---- colision lateral para partes rotadas (escalera y baldosa roja) ----
    for (const part of this.parts) {
      if (!part.def.collide || part.def.coin || !(part.def.rotY && Math.abs(part.def.rotY) >= 1e-4)) continue
      this.resolveRotatedHorizontal(part)
    }

    // ---- contactos: monedas, kills, pads, checkpoints, trofeo ----------
    let died = false
    for (const part of this.parts) {
      const def = part.def
      if (def.coin) {
        if (part.collected) continue
        const dx = this.pos.x - part.pos.x
        const dy = this.pos.y - part.pos.y
        const dz = this.pos.z - part.pos.z
        const dist = Math.hypot(dx, dy, dz)
        if (!part.attract && dist < MAGNET_RADIUS) {
          part.attract = true
          part.attractSpeed = 8
          this.events.onSfx?.('magnet')
        }
        if (part.attract && dist > 0.001) {
          part.attractSpeed = Math.min(part.attractSpeed + MAGNET_ACCEL * dt, MAGNET_MAX_SPEED)
          const step = Math.min(dist, part.attractSpeed * dt)
          part.pos.x += (dx / dist) * step
          part.pos.y += (dy / dist) * step
          part.pos.z += (dz / dist) * step
          if (dist < MAGNET_PICKUP) {
            part.collected = true
            part.collectedAt = this.clock
            this.events.onSfx?.('coin')
            this.world?.touch(def.name || 'coin')
          }
        }
        continue
      }
      if (def.kill) {
        if (this.overlaps(partBox(part, -0.15), 0)) {
          died = true
          break
        }
        continue
      }
      const isPad = def.padVy > 0 || def.boost > 0
      const b = partBox(part, isPad ? 0.2 : 0.15)
      const over = this.overlaps(b, 0)
      if (isPad && over && part.padCooldown <= 0 && this.vel.y <= 0.1) {
        if (def.padVy > 0) {
          this.vel.y = def.padVy
          this.grounded = false
          this.groundPart = null
        }
        if (def.boost > 0) {
          this.boostMult = def.boost
          this.boostUntil = this.clock + def.boostDur
        }
        part.padCooldown = 0.3
        this.events.onSfx?.('pad')
      }
      if (def.name) {
        if (over && !part.inside) this.world?.touch(def.name)
        part.inside = over
      }
    }
    if (died) {
      if (!this.immortal) {
        this.die()
        return
      }
    }
    if (this.flying) {
      if (this.pos.y < -15) this.pos.y = -15
      if (this.pos.y > 220) this.pos.y = 220
    } else if (this.pos.y < -25) {
      if (this.immortal) {
        this.rescueToRespawn()
      } else {
        this.die()
      }
      return
    }

    this.world?.tick(dt)
  }

  zone(): string {
    const z = this.pos.z
    if (z > -60) return 'Baseplate'
    if (z > -102) return '1 · Cruza la lava'
    if (z > -154) return '2 · Cuchillas'
    if (z > -202) return '3 · Impulso'
    if (z > -228) return '4 · Puente final'
    return 'Copa LEGAL'
  }

  snapshot(): GameSnapshot {
    return {
      coins: this.coins,
      totalCoins: this.totalCoins,
      time: this.time,
      checkpoint: this.checkpoint,
      zone: this.zone(),
      deaths: this.deaths,
      started: this.started,
      won: this.won,
      activeAnim: this.activeAnim,
    }
  }
}
