import type { PartDef, PartMaterial, PartShape } from '@/lib/game/types'

export interface LuaPlayerHandle {
  coins: number
  time: number
  checkpoint: number
  total: number
  x: number
  y: number
  z: number
  addCoins: (n: number) => void
  say: (text: string) => void
  setRespawn: (x: number, y: number, z: number, index: number) => void
  boost: (mult: number, dur: number) => void
  win: (title: string, subtitle: string) => void
}

export interface LuaWorld {
  parts: PartDef[]
  spawn: { x: number; y: number; z: number }
  touch: (name: string) => void
  tick: (dt: number) => void
  start: () => void
  dispose: () => void
}

export interface LuaSource {
  name: string
  code: string
}

const SHAPES: PartShape[] = ['box', 'sphere', 'cyl', 'cone', 'coin']
const MATERIALS: PartMaterial[] = ['plastic', 'neon', 'metal', 'glass']

export async function runLuaWorld(sources: LuaSource[], getPlayer: () => LuaPlayerHandle): Promise<LuaWorld> {
  // Copia vendorizada y parcheada de fengari (lib/lua/vendor): su lualib.js
  // original arrastra loslib.js (fs/child_process) y no se empaqueta en el navegador.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pick = (m: unknown) => ((m as { default?: unknown }).default ?? m) as Record<string, any>
  const lua = pick(await import('@/lib/lua/vendor/lua.js'))
  const lauxlib = pick(await import('@/lib/lua/vendor/lauxlib.js'))
  const defs = pick(await import('@/lib/lua/vendor/defs.js'))
  const baseLib = pick(await import('@/lib/lua/vendor/lbaselib.js'))
  const mathLib = pick(await import('@/lib/lua/vendor/lmathlib.js'))
  const stringLib = pick(await import('@/lib/lua/vendor/lstrlib.js'))
  const tableLib = pick(await import('@/lib/lua/vendor/ltablib.js'))
  const utf8Lib = pick(await import('@/lib/lua/vendor/lutf8lib.js'))
  const to_luastring = defs.to_luastring as (s: string) => Uint8Array

  const L = lauxlib.luaL_newstate()
  const openLib = (name: string, openf: unknown) => {
    lauxlib.luaL_requiref(L, to_luastring(name), openf, 1)
    lua.lua_pop(L, 1)
  }
  openLib('_G', baseLib.luaopen_base)
  openLib('string', stringLib.luaopen_string)
  openLib('table', tableLib.luaopen_table)
  openLib('math', mathLib.luaopen_math)
  openLib('utf8', utf8Lib.luaopen_utf8)

  const parts: PartDef[] = []
  const spawn = { x: 0, y: 0, z: 10 }
  const handlers = new Map<string, number[]>()
  const tickRefs: number[] = []
  const startRefs: number[] = []
  let disposed = false

  const k = (s: string) => to_luastring(s)

  const readString = (idx: number, key: string): string | undefined => {
    lua.lua_getfield(L, idx, k(key))
    const value = lua.lua_type(L, -1) === lua.LUA_TSTRING ? (lua.lua_tojsstring(L, -1) as string) : undefined
    lua.lua_pop(L, 1)
    return value
  }
  const readNumber = (idx: number, key: string, fallback: number): number => {
    lua.lua_getfield(L, idx, k(key))
    const value = lua.lua_type(L, -1) === lua.LUA_TNUMBER ? (lua.lua_tonumber(L, -1) as number) : fallback
    lua.lua_pop(L, 1)
    return value
  }
  const readBool = (idx: number, key: string, fallback: boolean): boolean => {
    lua.lua_getfield(L, idx, k(key))
    const isNil = lua.lua_type(L, -1) === lua.LUA_TNIL
    const value = isNil ? fallback : Boolean(lua.lua_toboolean(L, -1))
    lua.lua_pop(L, 1)
    return value
  }
  const argString = (idx: number): string => {
    const t = lua.lua_type(L, idx)
    if (t === lua.LUA_TSTRING) return lua.lua_tojsstring(L, idx) as string
    if (t === lua.LUA_TNUMBER) return String(lua.lua_tonumber(L, idx))
    return ''
  }
  const argNumber = (idx: number, fallback = 0): number => {
    return lua.lua_type(L, idx) === lua.LUA_TNUMBER ? (lua.lua_tonumber(L, idx) as number) : fallback
  }

  // ---- API del host expuesta a Lua -------------------------------------
  lua.lua_pushcfunction(L, () => {
    const shapeRaw = readString(1, 'shape')
    const materialRaw = readString(1, 'material')
    const def: PartDef = {
      id: parts.length,
      name: readString(1, 'name') ?? '',
      x: readNumber(1, 'x', 0),
      y: readNumber(1, 'y', 0),
      z: readNumber(1, 'z', 0),
      sx: readNumber(1, 'sx', 1),
      sy: readNumber(1, 'sy', 1),
      sz: readNumber(1, 'sz', 1),
      color: readString(1, 'color') ?? '#9aa5b1',
      shape: SHAPES.includes(shapeRaw as PartShape) ? (shapeRaw as PartShape) : 'box',
      material: MATERIALS.includes(materialRaw as PartMaterial) ? (materialRaw as PartMaterial) : 'plastic',
      collide: readBool(1, 'collide', true),
      kill: readBool(1, 'kill', false),
      coin: readBool(1, 'coin', false),
      win: readBool(1, 'win', false),
      padVy: 0,
      boost: 0,
      boostDur: 0,
      move: null,
      spin: readNumber(1, 'spin', 0),
      rotY: readNumber(1, 'rotY', 0),
      transparency: readNumber(1, 'transparency', 1),
      studs: readBool(1, 'studs', true),
      texture: readString(1, 'texture') ?? '',
    }
    lua.lua_getfield(L, 1, k('pad'))
    if (lua.lua_type(L, -1) === lua.LUA_TTABLE) {
      def.padVy = readNumber(-1, 'vy', 0)
      def.boost = readNumber(-1, 'boost', 0)
      def.boostDur = readNumber(-1, 'dur', 0)
    }
    lua.lua_pop(L, 1)
    lua.lua_getfield(L, 1, k('move'))
    if (lua.lua_type(L, -1) === lua.LUA_TTABLE) {
      const axis = readString(-1, 'axis') ?? 'x'
      def.move = {
        dx: axis === 'x' ? 1 : 0,
        dy: axis === 'y' ? 1 : 0,
        dz: axis === 'z' ? 1 : 0,
        dist: readNumber(-1, 'dist', 6),
        speed: readNumber(-1, 'speed', 1),
        phase: readNumber(-1, 'phase', 0),
      }
    }
    lua.lua_pop(L, 1)
    if (def.coin || def.shape === 'coin') {
      def.coin = true
      def.collide = false
    }
    parts.push(def)
    return 0
  })
  lua.lua_setglobal(L, k('part'))

  lua.lua_pushcfunction(L, () => {
    spawn.x = argNumber(1, spawn.x)
    spawn.y = argNumber(2, spawn.y)
    spawn.z = argNumber(3, spawn.z)
    return 0
  })
  lua.lua_setglobal(L, k('spawn'))

  lua.lua_pushcfunction(L, () => {
    const name = argString(1)
    lua.lua_pushvalue(L, 2)
    const ref = lauxlib.luaL_ref(L, lua.LUA_REGISTRYINDEX)
    const list = handlers.get(name)
    if (list) list.push(ref)
    else handlers.set(name, [ref])
    return 0
  })
  lua.lua_setglobal(L, k('onTouch'))

  lua.lua_pushcfunction(L, () => {
    lua.lua_pushvalue(L, 1)
    tickRefs.push(lauxlib.luaL_ref(L, lua.LUA_REGISTRYINDEX))
    return 0
  })
  lua.lua_setglobal(L, k('onTick'))

  lua.lua_pushcfunction(L, () => {
    lua.lua_pushvalue(L, 1)
    startRefs.push(lauxlib.luaL_ref(L, lua.LUA_REGISTRYINDEX))
    return 0
  })
  lua.lua_setglobal(L, k('onStart'))

  // ---- carga de los scripts --------------------------------------------
  for (const source of sources) {
    const buffer = to_luastring(source.code)
    const loaded = lauxlib.luaL_loadbuffer(L, buffer, buffer.length, to_luastring('@' + source.name))
    if (loaded !== lua.LUA_OK) {
      const message = lua.lua_tojsstring(L, -1)
      lua.lua_pop(L, 1)
      throw new Error(`Error de sintaxis en ${source.name}: ${message}`)
    }
    const ran = lua.lua_pcall(L, 0, 0, 0)
    if (ran !== lua.LUA_OK) {
      const message = lua.lua_tojsstring(L, -1)
      lua.lua_pop(L, 1)
      throw new Error(`Error en ${source.name}: ${message}`)
    }
  }

  // ---- utilidades de llamada -------------------------------------------
  const pushPlayer = () => {
    const p = getPlayer()
    lua.lua_createtable(L, 0, 13)
    const setNumber = (name: string, value: number) => {
      lua.lua_pushstring(L, k(name))
      lua.lua_pushnumber(L, value)
      lua.lua_settable(L, -3)
    }
    const setFn = (name: string, fn: () => void) => {
      lua.lua_pushstring(L, k(name))
      lua.lua_pushcfunction(L, () => {
        fn()
        return 0
      })
      lua.lua_settable(L, -3)
    }
    setNumber('coins', p.coins)
    setNumber('time', p.time)
    setNumber('checkpoint', p.checkpoint)
    setNumber('total', p.total)
    setNumber('x', p.x)
    setNumber('y', p.y)
    setNumber('z', p.z)
    setFn('addCoins', () => p.addCoins(argNumber(1, 0)))
    setFn('say', () => p.say(argString(1)))
    setFn('setRespawn', () => p.setRespawn(argNumber(1), argNumber(2), argNumber(3), argNumber(4)))
    setFn('boost', () => p.boost(argNumber(1, 1), argNumber(2, 0)))
    setFn('win', () => p.win(argString(1), argString(2)))
  }

  const callRef = (ref: number, pushArgs: () => number) => {
    if (disposed || ref === lua.LUA_NOREF) return
    lua.lua_rawgeti(L, lua.LUA_REGISTRYINDEX, ref)
    if (lua.lua_type(L, -1) !== lua.LUA_TFUNCTION) {
      lua.lua_pop(L, 1)
      return
    }
    const argc = pushArgs()
    const status = lua.lua_pcall(L, argc, 0, 0)
    if (status !== lua.LUA_OK) {
      console.error('[lua] error en callback:', lua.lua_tojsstring(L, -1))
      lua.lua_pop(L, 1)
    }
  }

  return {
    parts,
    spawn,
    touch(name: string) {
      const list = handlers.get(name)
      if (!list) return
      for (const ref of list) callRef(ref, () => (pushPlayer(), 1))
    },
    tick(dt: number) {
      for (const ref of tickRefs) {
        callRef(ref, () => (pushPlayer(), lua.lua_pushnumber(L, dt), 2))
      }
    },
    start() {
      for (const ref of startRefs) callRef(ref, () => (pushPlayer(), 1))
    },
    dispose() {
      if (disposed) return
      disposed = true
      try {
        lua.lua_close(L)
      } catch {
        // estado ya cerrado
      }
    },
  }
}
