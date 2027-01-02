export type PartShape = 'box' | 'sphere' | 'cyl' | 'cone' | 'coin'
export type PartMaterial = 'plastic' | 'neon' | 'metal' | 'glass'

export interface MoveDef {
  dx: number
  dy: number
  dz: number
  dist: number
  speed: number
  phase: number
}

export interface PartDef {
  id: number
  name: string
  x: number
  y: number
  z: number
  sx: number
  sy: number
  sz: number
  color: string
  shape: PartShape
  material: PartMaterial
  collide: boolean
  kill: boolean
  coin: boolean
  win: boolean
  padVy: number
  boost: number
  boostDur: number
  move: MoveDef | null
  spin: number
  rotY?: number
  transparency: number
  studs: boolean
  texture: string
}
