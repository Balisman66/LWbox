declare module 'fengari' {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export const lua: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export const lauxlib: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export const lualib: any
  export function to_luastring(s: string): Uint8Array
  export function to_jsstring(s: Uint8Array): string
}

// Modulos internos de fengari usados en lib/lua/runtime.ts (sin tipos propios)
declare module 'fengari/src/*' {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mod: any
  export default mod
}
