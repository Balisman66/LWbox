export type ShopCategory =
  | 'shirts'
  | 'pants'
  | 'shoes'
  | 'wings'
  | 'caps'
  | 'backpacks'
  | 'heads'
  | 'bracelets'
  | 'necklaces'
  | 'masks'
  | 'helmets'
  | 'weapons'
  | 'trails'
  | 'auras'

export type EquipSlot =
  | 'shirt'
  | 'pants'
  | 'shoes'
  | 'wings'
  | 'cap'
  | 'backpack'
  | 'head'
  | 'bracelets'
  | 'necklace'
  | 'mask'
  | 'helmet'
  | 'weapon'
  | 'trail'
  | 'aura'

export type ItemRarity = 'Common' | 'Rare' | 'Epic' | 'Legendary'

export type EquippedGear = Partial<Record<EquipSlot, string>>

export const EQUIP_SLOTS: readonly EquipSlot[] = [
  'shirt',
  'pants',
  'shoes',
  'wings',
  'cap',
  'backpack',
  'head',
  'bracelets',
  'necklace',
  'mask',
  'helmet',
  'weapon',
  'trail',
  'aura',
] as const

export interface WeaponStats {
  damage: number
  fireRateMs: number
  range: number
  headshotMult: number
  magSize: number
  reloadSec: number
  tracerColor: string
  sfx: 'pistol' | 'smg' | 'rifle' | 'laser'
}

export interface ShopItem {
  id: string
  name: string
  category: ShopCategory
  slot: EquipSlot
  price: number
  rarity: ItemRarity
  description: string
  primaryColor: string
  accentColor: string
  secondaryColor?: string
  weapon?: WeaponStats
}

export const SHOP_CATEGORIES: { id: ShopCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'shirts', label: 'Shirts' },
  { id: 'pants', label: 'Pants' },
  { id: 'shoes', label: 'Shoes' },
  { id: 'wings', label: 'Wings' },
  { id: 'caps', label: 'Caps' },
  { id: 'backpacks', label: 'Backpacks' },
  { id: 'heads', label: 'Heads' },
  { id: 'bracelets', label: 'Bracelets' },
  { id: 'necklaces', label: 'Necklaces' },
  { id: 'masks', label: 'Masks' },
  { id: 'helmets', label: 'Helmets' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'trails', label: 'Trail' },
  { id: 'auras', label: 'Aura' },
]

export const RARITY_COLORS: Record<ItemRarity, { badge: string; border: string; glow: string }> = {
  Common: { badge: 'bg-slate-600 text-white', border: 'border-slate-500/40', glow: '#94a3b8' },
  Rare: { badge: 'bg-sky-600 text-white', border: 'border-sky-500/50', glow: '#38bdf8' },
  Epic: { badge: 'bg-purple-600 text-white', border: 'border-purple-500/60', glow: '#a855f7' },
  Legendary: { badge: 'bg-amber-500 text-slate-950', border: 'border-amber-400/70', glow: '#fbbf24' },
}

export const SHOP_CATALOG: readonly ShopItem[] = [
  // ---- 5 DISTINCT EMO SHIRTS ----
  {
    id: 'shirt-broken-heart',
    name: 'Broken Heart Tee',
    category: 'shirts',
    slot: 'shirt',
    price: 45,
    rarity: 'Common',
    description: 'Washed black emo tee with a stitched cracked heart emblem and violet sleeve ribs.',
    primaryColor: '#17171f',
    accentColor: '#9b59ff',
    secondaryColor: '#f1eef7',
  },
  {
    id: 'shirt-bleeding-skull',
    name: 'Bleeding Skull Tee',
    category: 'shirts',
    slot: 'shirt',
    price: 65,
    rarity: 'Rare',
    description: 'Oversized charcoal tee featuring a winged gothic skull with rose-red heart eyes.',
    primaryColor: '#1d1c22',
    accentColor: '#e11d48',
    secondaryColor: '#ece7ef',
  },
  {
    id: 'shirt-shadow-cross',
    name: 'Shadow Cross Tee',
    category: 'shirts',
    slot: 'shirt',
    price: 75,
    rarity: 'Rare',
    description: 'Layered emo long-sleeve with striped charcoal arms and a silver thorn cross crest.',
    primaryColor: '#14151c',
    accentColor: '#cbd5e1',
    secondaryColor: '#475569',
  },
  {
    id: 'shirt-fallen-angel',
    name: 'Fallen Angel Tee',
    category: 'shirts',
    slot: 'shirt',
    price: 95,
    rarity: 'Epic',
    description: 'Dark vintage tee stamped with a barbed-wire halo, torn wings, and crimson lettering.',
    primaryColor: '#121017',
    accentColor: '#be123c',
    secondaryColor: '#f8fafc',
  },
  {
    id: 'shirt-cyber-coffin',
    name: 'Cyber Coffin Tee',
    category: 'shirts',
    slot: 'shirt',
    price: 120,
    rarity: 'Legendary',
    description: 'Neon-trimmed emo streetwear tee with a glowing coffin bat crest and checkered cuffs.',
    primaryColor: '#11121a',
    accentColor: '#22d3ee',
    secondaryColor: '#c084fc',
  },

  // ---- EMO PANTS ----
  {
    id: 'pants-ripped-chain',
    name: 'Ripped Chain Jeans',
    category: 'pants',
    slot: 'pants',
    price: 55,
    rarity: 'Common',
    description: 'Slim obsidian denim with knee rips, contrast stitching, and a silver wallet chain.',
    primaryColor: '#16171f',
    accentColor: '#d1d5db',
    secondaryColor: '#3f3f46',
  },
  {
    id: 'pants-plaid-bondage',
    name: 'Plaid Bondage Pants',
    category: 'pants',
    slot: 'pants',
    price: 85,
    rarity: 'Rare',
    description: 'Crimson tartan punk pants strapped with matte black buckles and steel D-rings.',
    primaryColor: '#26141a',
    accentColor: '#dc2626',
    secondaryColor: '#cbd5e1',
  },
  {
    id: 'pants-checkered-skate',
    name: 'Checkered Skate Jeans',
    category: 'pants',
    slot: 'pants',
    price: 70,
    rarity: 'Rare',
    description: 'Baggy dark slate jeans featuring white-and-black checkerboard side panels.',
    primaryColor: '#1c202a',
    accentColor: '#f8fafc',
    secondaryColor: '#7c3aed',
  },

  // ---- SHOES ----
  {
    id: 'shoes-obsidian-high',
    name: 'Obsidian High-Tops',
    category: 'shoes',
    slot: 'shoes',
    price: 40,
    rarity: 'Common',
    description: 'Classic black canvas high-top sneakers with crisp white rubber toe caps and laces.',
    primaryColor: '#14151a',
    accentColor: '#f8fafc',
    secondaryColor: '#64748b',
  },
  {
    id: 'shoes-crimson-skate',
    name: 'Crimson Punk Kicks',
    category: 'shoes',
    slot: 'shoes',
    price: 65,
    rarity: 'Rare',
    description: 'Chunky skate sneakers in blood red and jet black with thick contrast soles.',
    primaryColor: '#991b1b',
    accentColor: '#f8fafc',
    secondaryColor: '#111827',
  },
  {
    id: 'shoes-combat-boots',
    name: 'Combat Platform Boots',
    category: 'shoes',
    slot: 'shoes',
    price: 110,
    rarity: 'Epic',
    description: 'Tall lug-soled leather platform boots strapped with triple chrome buckles.',
    primaryColor: '#111216',
    accentColor: '#cbd5e1',
    secondaryColor: '#27272a',
  },

  // ---- WINGS ----
  {
    id: 'wings-fallen-angel',
    name: 'Fallen Angel Wings',
    category: 'wings',
    slot: 'wings',
    price: 260,
    rarity: 'Epic',
    description: 'Sweeping layered obsidian feathered wings that gently flap behind your avatar.',
    primaryColor: '#12131a',
    accentColor: '#6366f1',
    secondaryColor: '#2e2f3e',
  },
  {
    id: 'wings-bat-demon',
    name: 'Bat Demon Wings',
    category: 'wings',
    slot: 'wings',
    price: 300,
    rarity: 'Epic',
    description: 'Jagged gothic bat wings lined with crimson ribs and dark violet membrane.',
    primaryColor: '#1a0f1f',
    accentColor: '#e11d48',
    secondaryColor: '#4c1d95',
  },
  {
    id: 'wings-cyber-neon',
    name: 'Cyber Neon Wings',
    category: 'wings',
    slot: 'wings',
    price: 450,
    rarity: 'Legendary',
    description: 'Holographic blade wings pulsing with cyan and electric violet energy.',
    primaryColor: '#0f172a',
    accentColor: '#22d3ee',
    secondaryColor: '#a855f7',
  },
  {
    id: 'wings-ethereal',
    name: 'Alas Ethereal',
    category: 'wings',
    slot: 'wings',
    price: 10000,
    rarity: 'Legendary',
    description: 'Animated skeletal wings with glowing crimson membranes, cyan cores, and orbiting magenta sparks.',
    primaryColor: '#1f2433',
    accentColor: '#39d0ff',
    secondaryColor: '#9f1239',
  },

  // ---- CAPS ----
  {
    id: 'cap-obsidian-snapback',
    name: 'Obsidian Snapback',
    category: 'caps',
    slot: 'cap',
    price: 50,
    rarity: 'Common',
    description: 'Flat-brim black streetwear cap marked with a crisp silver stitched cross.',
    primaryColor: '#141418',
    accentColor: '#e2e8f0',
    secondaryColor: '#27272a',
  },
  {
    id: 'cap-studded-beanie',
    name: 'Studded Emo Beanie',
    category: 'caps',
    slot: 'cap',
    price: 60,
    rarity: 'Rare',
    description: 'Slouchy charcoal knit beanie lined with shiny silver pyramid studs.',
    primaryColor: '#22222b',
    accentColor: '#cbd5e1',
    secondaryColor: '#9333ea',
  },
  {
    id: 'cap-crimson-street',
    name: 'Crimson Street Cap',
    category: 'caps',
    slot: 'cap',
    price: 75,
    rarity: 'Rare',
    description: 'Deep red curved-brim cap accented with a matte black crown and metal clasp.',
    primaryColor: '#7f1d1d',
    accentColor: '#18181b',
    secondaryColor: '#fca5a5',
  },
  {
    id: 'cap-blood-glyph',
    name: 'Blood Glyph',
    category: 'caps',
    slot: 'cap',
    price: 6000,
    rarity: 'Legendary',
    description: 'Floating animated liquid-metal blood glyph spinning above your head with aura ring, sparks, and blood drops.',
    primaryColor: '#7f1d1d',
    accentColor: '#ef4444',
    secondaryColor: '#39d0ff',
  },
  {
    id: 'cap-red-horns-666',
    name: 'Red Horns 666',
    category: 'caps',
    slot: 'cap',
    price: 15000,
    rarity: 'Legendary',
    description: 'Cuernos rojos animados 2D tridimensionales visibles igual de frente y atrás, con el número 666 en rojo desintegrándose por fuego.',
    primaryColor: '#991b1b',
    accentColor: '#ff2e2e',
    secondaryColor: '#ff9c33',
  },
  {
    id: 'cap-red-horns-666-v2',
    name: 'Red Horns 666 V2',
    category: 'caps',
    slot: 'cap',
    price: 20000,
    rarity: 'Legendary',
    description: 'Versión 2 con el webp 2D animado real en relieve tridimensional frente y atrás, halo rúnico giratorio, tres 6 orbitando y 666 con pulso de plasma radial y glitch carmesí.',
    primaryColor: '#8b0024',
    accentColor: '#ff1744',
    secondaryColor: '#ffd166',
  },

  // ---- BACKPACKS ----
  {
    id: 'backpack-tactical',
    name: 'Tactical Recon Pack',
    category: 'backpacks',
    slot: 'backpack',
    price: 115,
    rarity: 'Rare',
    description: 'Rugged olive-and-black assault backpack built with utility pouches and buckle straps.',
    primaryColor: '#364134',
    accentColor: '#1c1f1c',
    secondaryColor: '#9ca3af',
  },
  {
    id: 'backpack-coffin',
    name: 'Coffin Studded Bag',
    category: 'backpacks',
    slot: 'backpack',
    price: 145,
    rarity: 'Epic',
    description: 'Gothic coffin-shaped mini backpack finished with silver cross hardware.',
    primaryColor: '#141319',
    accentColor: '#d1d5db',
    secondaryColor: '#a855f7',
  },
  {
    id: 'backpack-skate',
    name: 'Skate Deck Pack',
    category: 'backpacks',
    slot: 'backpack',
    price: 130,
    rarity: 'Rare',
    description: 'Streetwear pack carrying a strapped checkered skateboard deck and neon wheels.',
    primaryColor: '#1e1b2e',
    accentColor: '#a855f7',
    secondaryColor: '#22d3ee',
  },

  // ---- HEADS ----
  {
    id: 'head-dominus-shadow',
    name: 'Dominus Shadow Head',
    category: 'heads',
    slot: 'head',
    price: 520,
    rarity: 'Legendary',
    description: 'Hooded royal dark cowl with floating crown trim and glowing violet eyes.',
    primaryColor: '#111118',
    accentColor: '#a855f7',
    secondaryColor: '#94a3b8',
  },
  {
    id: 'head-neon-skeleton',
    name: 'Neon Skeleton Head',
    category: 'heads',
    slot: 'head',
    price: 320,
    rarity: 'Epic',
    description: 'Sculpted bone skull head glowing cyan from deep hollow eye sockets.',
    primaryColor: '#e7e5e4',
    accentColor: '#22d3ee',
    secondaryColor: '#1c1917',
  },
  {
    id: 'head-cyber-visor',
    name: 'Cyber Visor Head',
    category: 'heads',
    slot: 'head',
    price: 360,
    rarity: 'Epic',
    description: 'Sleek glossy black cybernetic helmet head with a glowing LED face visor.',
    primaryColor: '#18181f',
    accentColor: '#38bdf8',
    secondaryColor: '#6366f1',
  },
  {
    id: 'head-classic-void',
    name: 'Classic Void Head',
    category: 'heads',
    slot: 'head',
    price: 240,
    rarity: 'Rare',
    description: 'Pitch-black shadow head cut through by razor-sharp glowing white eyes.',
    primaryColor: '#09090b',
    accentColor: '#f8fafc',
    secondaryColor: '#3f3f46',
  },

  // ---- BRACELETS ----
  {
    id: 'bracelet-spike-cuffs',
    name: 'Spike Stud Cuffs',
    category: 'bracelets',
    slot: 'bracelets',
    price: 45,
    rarity: 'Common',
    description: 'Dual matte black leather wrist cuffs studded with sharp chrome spikes.',
    primaryColor: '#141418',
    accentColor: '#e2e8f0',
    secondaryColor: '#3f3f46',
  },
  {
    id: 'bracelet-chrome-chains',
    name: 'Chrome Link Chains',
    category: 'bracelets',
    slot: 'bracelets',
    price: 60,
    rarity: 'Rare',
    description: 'Chunky double-wrapped silver curb chain bracelets worn on both wrists.',
    primaryColor: '#94a3b8',
    accentColor: '#f1f5f9',
    secondaryColor: '#475569',
  },
  {
    id: 'bracelet-neon-rave',
    name: 'Neon Rave Bands',
    category: 'bracelets',
    slot: 'bracelets',
    price: 80,
    rarity: 'Epic',
    description: 'Stacked glowing purple, cyan, and magenta kandi wristbands.',
    primaryColor: '#a855f7',
    accentColor: '#22d3ee',
    secondaryColor: '#f43f5e',
  },

  // ---- NECKLACES ----
  {
    id: 'necklace-padlock-chain',
    name: 'Silver Padlock Chain',
    category: 'necklaces',
    slot: 'necklace',
    price: 55,
    rarity: 'Common',
    description: 'Heavy chrome neck chain supporting an iconic steel emo padlock pendant.',
    primaryColor: '#cbd5e1',
    accentColor: '#f8fafc',
    secondaryColor: '#475569',
  },
  {
    id: 'necklace-gothic-cross',
    name: 'Gothic Cross Chain',
    category: 'necklaces',
    slot: 'necklace',
    price: 80,
    rarity: 'Rare',
    description: 'Silver box chain with a sharp sculpted dark-iron cross medallion.',
    primaryColor: '#94a3b8',
    accentColor: '#1e1b2e',
    secondaryColor: '#e2e8f0',
  },
  {
    id: 'necklace-spiked-choker',
    name: 'Spiked Leather Choker',
    category: 'necklaces',
    slot: 'necklace',
    price: 70,
    rarity: 'Rare',
    description: 'Tight black collar choker rigged with a central steel O-ring and spikes.',
    primaryColor: '#121216',
    accentColor: '#e2e8f0',
    secondaryColor: '#be123c',
  },
  {
    id: 'necklace-enigma',
    name: 'Collar Enigma $6',
    category: 'necklaces',
    slot: 'necklace',
    price: 4000,
    rarity: 'Legendary',
    description: 'Animated $6 legendary collar with moving clasp, ethereal aura ring, and orbiting sparks.',
    primaryColor: '#1b1d26',
    accentColor: '#39d0ff',
    secondaryColor: '#6a4cff',
  },
  {
    id: 'necklace-enigma-puzzle',
    name: 'Collar Enigma Puzzle',
    category: 'necklaces',
    slot: 'necklace',
    price: 3500,
    rarity: 'Legendary',
    description: 'Original animated chrome $6 puzzle collar that opens and closes around a glowing crimson gem.',
    primaryColor: '#1b1d26',
    accentColor: '#ef4444',
    secondaryColor: '#cbd5e1',
  },

  // ---- MASKS (INCLUDING BLACK BALACLAVA) ----
  {
    id: 'mask-black-balaclava',
    name: 'Black Balaclava',
    category: 'masks',
    slot: 'mask',
    price: 85,
    rarity: 'Rare',
    description: 'Full matte-black tactical knit ski mask wrapping the head with a sleek eye cutout.',
    primaryColor: '#0e0f13',
    accentColor: '#27272a',
    secondaryColor: '#3f3f46',
  },
  {
    id: 'mask-oni-cyber',
    name: 'Oni Cyber Mask',
    category: 'masks',
    slot: 'mask',
    price: 150,
    rarity: 'Epic',
    description: 'Fierce black-and-crimson half-face samurai demon mask with metallic fangs.',
    primaryColor: '#18181f',
    accentColor: '#dc2626',
    secondaryColor: '#f8fafc',
  },
  {
    id: 'mask-ghost-gaiter',
    name: 'Ghost Skull Gaiter',
    category: 'masks',
    slot: 'mask',
    price: 110,
    rarity: 'Rare',
    description: 'Stealth black lower-face gaiter printed with menacing white jaw teeth.',
    primaryColor: '#111216',
    accentColor: '#f1f5f9',
    secondaryColor: '#475569',
  },
  {
    id: 'mask-viper-gas',
    name: 'Viper Gas Mask',
    category: 'masks',
    slot: 'mask',
    price: 185,
    rarity: 'Epic',
    description: 'Tactical dual-filter respirator mask with tinted amber optical lenses.',
    primaryColor: '#1e2024',
    accentColor: '#f59e0b',
    secondaryColor: '#52525b',
  },
  {
    id: 'mask-badboy-cigarette',
    name: 'Bad Boy Cigarette',
    category: 'masks',
    slot: 'mask',
    price: 5000,
    rarity: 'Legendary',
    description: 'Cigarro fino clásico en diagonal estilo bad boy con filtro naranja detrás, cuerpo blanco, brasa pulsante y humo real esparciéndose desde la punta.',
    primaryColor: '#f5f2eb',
    accentColor: '#d97724',
    secondaryColor: '#ff4812',
  },

  // ---- MILITARY HELMETS ----
  {
    id: 'helmet-tactical-fast',
    name: 'Tactical FAST Helmet',
    category: 'helmets',
    slot: 'helmet',
    price: 140,
    rarity: 'Rare',
    description: 'Matte olive ballistic helmet fitted with side accessory rails and NVG mount.',
    primaryColor: '#434d3d',
    accentColor: '#1f241d',
    secondaryColor: '#a3a89a',
  },
  {
    id: 'helmet-night-ops',
    name: 'Night Ops Helmet',
    category: 'helmets',
    slot: 'helmet',
    price: 220,
    rarity: 'Epic',
    description: 'Stealth black operator helmet mounted with glowing green dual night-vision goggles.',
    primaryColor: '#16181d',
    accentColor: '#22c55e',
    secondaryColor: '#3f3f46',
  },
  {
    id: 'helmet-desert-spec',
    name: 'Desert Spec-Ops Helmet',
    category: 'helmets',
    slot: 'helmet',
    price: 175,
    rarity: 'Rare',
    description: 'Sand-tan special forces helmet complete with tinted visor and comms mic.',
    primaryColor: '#8d7a5e',
    accentColor: '#1e293b',
    secondaryColor: '#57534e',
  },

  // ---- WEAPONS ----
  {
    id: 'weapon-shadow-pistol',
    name: 'Shadow Pistol',
    category: 'weapons',
    slot: 'weapon',
    price: 120,
    rarity: 'Common',
    description: 'Crisp tactical sidearm with clean handling and lethal headshot bonus.',
    primaryColor: '#262932',
    accentColor: '#94a3b8',
    secondaryColor: '#111318',
    weapon: {
      damage: 25,
      fireRateMs: 280,
      range: 140,
      headshotMult: 1.8,
      magSize: 12,
      reloadSec: 1.15,
      tracerColor: '#fde047',
      sfx: 'pistol',
    },
  },
  {
    id: 'weapon-obsidian-smg',
    name: 'Obsidian SMG',
    category: 'weapons',
    slot: 'weapon',
    price: 210,
    rarity: 'Rare',
    description: 'Rapid-fire matte black submachine gun equipped with a compact red-dot sight.',
    primaryColor: '#181a20',
    accentColor: '#f43f5e',
    secondaryColor: '#52525b',
    weapon: {
      damage: 14,
      fireRateMs: 110,
      range: 110,
      headshotMult: 1.6,
      magSize: 28,
      reloadSec: 1.5,
      tracerColor: '#fb923c',
      sfx: 'smg',
    },
  },
  {
    id: 'weapon-viper-rifle',
    name: 'Viper Rifle',
    category: 'weapons',
    slot: 'weapon',
    price: 320,
    rarity: 'Epic',
    description: 'Suppressed tactical assault rifle built for precision long-range eliminations.',
    primaryColor: '#30382e',
    accentColor: '#cbd5e1',
    secondaryColor: '#141714',
    weapon: {
      damage: 34,
      fireRateMs: 210,
      range: 200,
      headshotMult: 1.9,
      magSize: 20,
      reloadSec: 1.75,
      tracerColor: '#fef08a',
      sfx: 'rifle',
    },
  },
  {
    id: 'weapon-neon-blaster',
    name: 'Neon Blaster',
    category: 'weapons',
    slot: 'weapon',
    price: 460,
    rarity: 'Legendary',
    description: 'High-energy cyber laser rifle firing piercing purple-and-cyan plasma beams.',
    primaryColor: '#16132b',
    accentColor: '#22d3ee',
    secondaryColor: '#a855f7',
    weapon: {
      damage: 45,
      fireRateMs: 360,
      range: 220,
      headshotMult: 2.0,
      magSize: 10,
      reloadSec: 1.35,
      tracerColor: '#22d3ee',
      sfx: 'laser',
    },
  },
  {
    id: 'trail-flame',
    name: 'Trail Flama',
    category: 'trails',
    slot: 'trail',
    price: 8000,
    rarity: 'Legendary',
    description: 'Estela de fuego vivo GLSL que te sigue al correr, dejando huellas ardientes y brasas ascendentes.',
    primaryColor: '#ea580c',
    accentColor: '#fef08a',
    secondaryColor: '#991b1b',
  },
  {
    id: 'trail-dark-smoke',
    name: 'Trail Humo Oscuro',
    category: 'trails',
    slot: 'trail',
    price: 9500,
    rarity: 'Legendary',
    description: 'Humo maligno de sombra oscura con bordes violetas malditos, huellas oscuras y nubes densas detras de ti.',
    primaryColor: '#0b0710',
    accentColor: '#a855f7',
    secondaryColor: '#3b0764',
  },
  {
    id: 'aura-vortex-arcana',
    name: 'Aura Remolino',
    category: 'auras',
    slot: 'aura',
    price: 12000,
    rarity: 'Legendary',
    description: 'Remolino energetico con shader GLSL FBM, doble helice giratoria, anillos de plasma y chispas ascendentes.',
    primaryColor: '#7e22ce',
    accentColor: '#22d3ee',
    secondaryColor: '#f0f9ff',
  },
  {
    id: 'aura-infernal-flame',
    name: 'Aura Flama Infernal',
    category: 'auras',
    slot: 'aura',
    price: 15000,
    rarity: 'Legendary',
    description: 'Tornado de flama infernal animado en GLSL que envuelve al personaje con anillos de magma y brasas.',
    primaryColor: '#dc2626',
    accentColor: '#facc15',
    secondaryColor: '#450a0a',
  },
]

const CATALOG_MAP = new Map<string, ShopItem>(SHOP_CATALOG.map((item) => [item.id, item]))

export function getShopItem(id: string | undefined | null): ShopItem | undefined {
  if (!id) return undefined
  return CATALOG_MAP.get(id)
}

export function isValidCatalogItem(id: unknown): id is string {
  return typeof id === 'string' && CATALOG_MAP.has(id)
}

export function sanitizeEquippedGear(raw: unknown): EquippedGear {
  if (!raw || typeof raw !== 'object') return {}
  const src = raw as Record<string, unknown>
  const out: EquippedGear = {}
  for (const slot of EQUIP_SLOTS) {
    const val = src[slot]
    if (typeof val === 'string') {
      const item = CATALOG_MAP.get(val)
      if (item && item.slot === slot) out[slot] = item.id
    }
  }
  return out
}

export function sameEquippedGear(a: EquippedGear, b: EquippedGear): boolean {
  for (const slot of EQUIP_SLOTS) {
    if ((a[slot] ?? '') !== (b[slot] ?? '')) return false
  }
  return true
}

export const ROBUX_PER_COIN = 5
export const ROBUX_WIN_BONUS = 100
export const ROBUX_KILL_BOUNTY = 25
