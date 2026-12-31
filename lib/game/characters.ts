export type CharacterId = 'emo' | 'emo-girl' | 'boy' | 'girl' | 'minecraft'

export interface CharacterDef {
  id: CharacterId
  name: string
  tag: string
  blurb: string
  portrait: string
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'emo',
    name: 'Emo R6',
    tag: 'Original',
    blurb: 'Avatar emo con piezas desprendibles (tecla B).',
    portrait: '/roblox/characters/emo.jpg',
  },
  {
    id: 'emo-girl',
    name: 'Emo Girl R6',
    tag: 'Mujer emo',
    blurb: 'Avatar mujer emo R6 con pelo largo, outfit gótico y piezas desprendibles (tecla B).',
    portrait: '/roblox/characters/emo-girl.jpg',
  },
  {
    id: 'boy',
    name: 'Bacon Hair',
    tag: 'Hombre clásico',
    blurb: 'Modelo y textura originales del clásico Bacon Hair de Roblox. Al desprender, se parte en cabeza, pelo, torso, brazos y piernas.',
    portrait: '/roblox/characters/boy.jpg',
  },
  {
    id: 'girl',
    name: 'Bacon Hair Girl',
    tag: 'Mujer clásica',
    blurb: 'Modelo y textura originales de la clásica Bacon Hair Girl de Roblox. Al desprender, se parte en cabeza, torso, brazos y piernas.',
    portrait: '/roblox/characters/girl.jpg',
  },
  {
    id: 'minecraft',
    name: 'Minecraft',
    tag: 'Clásico 64×64',
    blurb: 'Modelo clásico de Minecraft con tu skin 64×64, capa exterior 3D y animación auténtica de caminar y saltar.',
    portrait: '/roblox/characters/minecraft.png',
  },
]

export function characterById(id: CharacterId): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0]
}
