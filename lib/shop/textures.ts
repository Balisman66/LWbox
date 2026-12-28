import * as THREE from 'three'
import { EMO } from '@/lib/game/emo'

// Procedural high-resolution UV textures for all 5 custom emo shirts & 3 emo pants.
// Cached per item ID so local avatar, remote players, and 3D shop preview share textures cleanly.

export interface OutfitMaterialSet {
  torso?: THREE.Material[]
  armU?: THREE.Material[]
  armL?: THREE.Material[]
  legU?: THREE.Material[]
  legL?: THREE.Material[]
}

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d') as CanvasRenderingContext2D]
}

function toTex(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function clothMat(tex: THREE.Texture) {
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.42,
  })
}

function drawFabricBase(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  base: string,
  seed: number,
  wrinkles = 10,
  weave = false,
) {
  const r = rng(seed)
  g.fillStyle = base
  g.fillRect(0, 0, w, h)
  const grad = g.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, 'rgba(255,255,255,0.08)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0)')
  grad.addColorStop(1, 'rgba(0,0,0,0.28)')
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)
  const n = Math.floor((w * h) / 140)
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.07)'
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2)
  }
  if (weave) {
    g.strokeStyle = 'rgba(255,255,255,0.045)'
    g.lineWidth = 1
    for (let i = -h; i < w; i += 6) {
      g.beginPath()
      g.moveTo(i, 0)
      g.lineTo(i + h, h)
      g.stroke()
    }
  }
  for (let i = 0; i < wrinkles; i++) {
    const x0 = r() * w
    const y0 = r() * h
    const len = 28 + r() * w * 0.42
    const ang = (r() - 0.5) * 1.3
    const x1 = x0 + Math.cos(ang) * len
    const y1 = y0 + Math.sin(ang) * len
    g.lineCap = 'round'
    g.strokeStyle = 'rgba(0,0,0,0.22)'
    g.lineWidth = 2 + r() * 3.5
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
  }
}

function heartPath(g: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  g.beginPath()
  g.moveTo(cx, cy + s * 0.55)
  g.bezierCurveTo(cx - s * 0.95, cy - s * 0.05, cx - s * 0.55, cy - s * 0.85, cx, cy - s * 0.26)
  g.bezierCurveTo(cx + s * 0.55, cy - s * 0.85, cx + s * 0.95, cy - s * 0.05, cx, cy + s * 0.55)
  g.closePath()
}

function drawNeckline(g: CanvasRenderingContext2D) {
  const col = g.createLinearGradient(0, 0, 0, 120)
  col.addColorStop(0, 'rgba(0,0,0,0.6)')
  col.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = col
  g.beginPath()
  g.ellipse(256, 20, 130, 74, 0, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = 'rgba(255,255,255,0.12)'
  g.lineWidth = 5
  g.beginPath()
  g.ellipse(256, 20, 128, 70, 0, 0.1 * Math.PI, 0.9 * Math.PI)
  g.stroke()
}

/* --------------------- 5 CUSTOM EMO SHIRTS --------------------- */

function drawShirtFront(id: string): HTMLCanvasElement {
  const [c, g] = makeCanvas(512)
  const cx = 256
  const cy = 236

  if (id === 'shirt-broken-heart') {
    drawFabricBase(g, 512, 512, '#17171f', 101, 12)
    drawNeckline(g)
    // Ribbed violet stripes along lower hem
    g.fillStyle = '#9b59ff'
    g.fillRect(0, 420, 512, 16)
    g.fillRect(0, 456, 512, 10)
    // Cracked stitched heart
    g.fillStyle = '#f1eef7'
    heartPath(g, cx, cy, 102)
    g.fill()
    g.fillStyle = '#17171f'
    g.beginPath()
    g.moveTo(cx - 4, cy - 86)
    g.lineTo(cx - 24, cy - 28)
    g.lineTo(cx + 10, cy - 4)
    g.lineTo(cx - 18, cy + 40)
    g.lineTo(cx + 2, cy + 84)
    g.lineTo(cx + 20, cy + 36)
    g.lineTo(cx - 6, cy + 2)
    g.lineTo(cx + 24, cy - 28)
    g.closePath()
    g.fill()
    g.strokeStyle = '#9b59ff'
    g.lineWidth = 8
    for (let i = -1; i <= 1; i++) {
      g.beginPath()
      g.moveTo(cx - 32 + i * 16, cy - 22 + i * 24)
      g.lineTo(cx + 28 + i * 10, cy - 32 + i * 24)
      g.stroke()
    }
    g.fillStyle = '#f1eef7'
    g.font = '900 34px "Arial Black", system-ui, sans-serif'
    g.textAlign = 'center'
    g.fillText('DEAD / INSIDE', cx, 390)
  } else if (id === 'shirt-bleeding-skull') {
    drawFabricBase(g, 512, 512, '#1d1c22', 202, 14)
    drawNeckline(g)
    // Winged gothic skull
    g.fillStyle = '#e11d48'
    for (const dir of [-1, 1]) {
      g.beginPath()
      g.moveTo(cx + dir * 70, cy - 10)
      g.quadraticCurveTo(cx + dir * 195, cy - 95, cx + dir * 175, cy + 12)
      g.quadraticCurveTo(cx + dir * 135, cy + 8, cx + dir * 125, cy + 46)
      g.quadraticCurveTo(cx + dir * 92, cy + 28, cx + dir * 68, cy + 56)
      g.closePath()
      g.fill()
    }
    g.fillStyle = '#ece7ef'
    g.beginPath()
    g.ellipse(cx, cy - 12, 82, 76, 0, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.roundRect(cx - 48, cy + 32, 96, 54, 14)
    g.fill()
    g.fillStyle = '#18141c'
    for (const ex of [-32, 32]) {
      g.beginPath()
      g.ellipse(cx + ex, cy - 10, 22, 26, ex < 0 ? 0.16 : -0.16, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = '#e11d48'
    heartPath(g, cx - 32, cy - 8, 13)
    g.fill()
    heartPath(g, cx + 32, cy - 8, 13)
    g.fill()
    // Bleeding drips
    g.fillRect(cx - 35, cy + 12, 7, 34)
    g.fillRect(cx + 28, cy + 12, 7, 46)
    g.fillStyle = '#18141c'
    for (let i = -2; i <= 2; i++) g.fillRect(cx + i * 16 - 2, cy + 42, 4, 38)
    g.fillStyle = '#ece7ef'
    g.font = '900 34px "Arial Black", system-ui, sans-serif'
    g.textAlign = 'center'
    g.fillText('NO FUTURE', cx, 396)
  } else if (id === 'shirt-shadow-cross') {
    drawFabricBase(g, 512, 512, '#14151c', 303, 12)
    drawNeckline(g)
    // Moonlight halo behind cross
    const halo = g.createRadialGradient(cx, cy, 18, cx, cy, 148)
    halo.addColorStop(0, 'rgba(203,213,225,0.28)')
    halo.addColorStop(1, 'rgba(203,213,225,0)')
    g.fillStyle = halo
    g.fillRect(cx - 160, cy - 160, 320, 320)
    // Chrome halo ring
    g.strokeStyle = 'rgba(203,213,225,0.65)'
    g.lineWidth = 8
    g.beginPath()
    g.arc(cx, cy - 20, 96, 0, Math.PI * 2)
    g.stroke()
    // Gothic thorn cross
    g.fillStyle = '#e2e8f0'
    g.fillRect(cx - 18, cy - 122, 36, 250)
    g.fillRect(cx - 96, cy - 52, 192, 34)
    g.fillStyle = '#1e293b'
    g.fillRect(cx - 7, cy - 110, 14, 224)
    g.fillRect(cx - 82, cy - 41, 164, 12)
    g.fillStyle = '#e2e8f0'
    g.font = '900 28px "Arial Black", system-ui, sans-serif'
    g.textAlign = 'center'
    g.fillText('SHADOW · CLUB', cx, 424)
  } else if (id === 'shirt-fallen-angel') {
    drawFabricBase(g, 512, 512, '#121017', 404, 12)
    drawNeckline(g)
    // Barbed-wire tilted halo
    g.strokeStyle = '#f8fafc'
    g.lineWidth = 10
    g.beginPath()
    g.ellipse(cx, 152, 92, 26, -0.14, 0, Math.PI * 2)
    g.stroke()
    // Crimson feather wings
    for (const dir of [-1, 1]) {
      g.fillStyle = '#be123c'
      for (let i = 0; i < 4; i++) {
        g.beginPath()
        g.ellipse(cx + dir * (62 + i * 28), 240 + i * 18, 48 - i * 4, 15, dir * (0.28 + i * 0.22), 0, Math.PI * 2)
        g.fill()
      }
    }
    // White heart core
    g.fillStyle = '#f8fafc'
    heartPath(g, cx, 250, 56)
    g.fill()
    g.fillStyle = '#be123c'
    g.font = '900 46px "Arial Black", system-ui, sans-serif'
    g.textAlign = 'center'
    g.fillText('FALLEN', cx, 398)
    g.fillStyle = 'rgba(248,250,252,0.75)'
    g.font = '800 22px system-ui, sans-serif'
    g.fillText('ANGEL DIVISION', cx, 434)
  } else {
    // shirt-cyber-coffin
    drawFabricBase(g, 512, 512, '#11121a', 505, 10)
    drawNeckline(g)
    // Subtle cyber grid
    g.strokeStyle = 'rgba(34,211,238,0.12)'
    g.lineWidth = 2
    for (let x = 0; x <= 512; x += 64) {
      g.beginPath()
      g.moveTo(x, 260)
      g.lineTo(x, 512)
      g.stroke()
    }
    // Coffin silhouette
    const pts = [
      [cx - 42, 108],
      [cx + 42, 108],
      [cx + 84, 188],
      [cx + 50, 356],
      [cx - 50, 356],
      [cx - 84, 188],
    ]
    g.fillStyle = '#1e1b2e'
    g.strokeStyle = '#22d3ee'
    g.lineWidth = 10
    g.beginPath()
    pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)))
    g.closePath()
    g.fill()
    g.stroke()
    // Inner neon violet cross
    g.fillStyle = '#c084fc'
    g.fillRect(cx - 10, 152, 20, 148)
    g.fillRect(cx - 44, 192, 88, 20)
    // Checkered bottom stripe
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 === 0 ? '#22d3ee' : '#c084fc'
      g.fillRect(i * 32, 466, 32, 20)
    }
    g.fillStyle = '#22d3ee'
    g.font = '900 38px "Arial Black", system-ui, sans-serif'
    g.textAlign = 'center'
    g.fillText('VOID 666', cx, 422)
  }
  return c
}

function drawShirtBack(id: string): HTMLCanvasElement {
  const [c, g] = makeCanvas(512)
  const bg =
    id === 'shirt-broken-heart'
      ? '#17171f'
      : id === 'shirt-bleeding-skull'
        ? '#1d1c22'
        : id === 'shirt-shadow-cross'
          ? '#14151c'
          : id === 'shirt-fallen-angel'
            ? '#121017'
            : '#11121a'
  const accent =
    id === 'shirt-broken-heart'
      ? '#9b59ff'
      : id === 'shirt-bleeding-skull'
        ? '#e11d48'
        : id === 'shirt-shadow-cross'
          ? '#cbd5e1'
          : id === 'shirt-fallen-angel'
            ? '#be123c'
            : '#22d3ee'
  drawFabricBase(g, 512, 512, bg, 610 + id.length * 13, 12)
  // Large bold back graphic tag
  g.strokeStyle = accent
  g.lineWidth = 10
  g.strokeRect(72, 118, 368, 232)
  g.fillStyle = '#f8fafc'
  g.textAlign = 'center'
  g.font = '900 54px "Arial Black", system-ui, sans-serif'
  const topWord =
    id === 'shirt-broken-heart'
      ? 'EMO'
      : id === 'shirt-bleeding-skull'
        ? 'PUNK'
        : id === 'shirt-shadow-cross'
          ? 'GOTH'
          : id === 'shirt-fallen-angel'
            ? 'FALLEN'
            : 'CYBER'
  const botWord =
    id === 'shirt-broken-heart'
      ? 'CLUB'
      : id === 'shirt-bleeding-skull'
        ? 'DEAD'
        : id === 'shirt-shadow-cross'
          ? 'VOID'
          : id === 'shirt-fallen-angel'
            ? '066'
            : '666'
  g.fillText(topWord, 256, 212)
  g.fillStyle = accent
  g.fillText(botWord, 256, 294)
  return c
}

function drawShirtSide(bg: string, accent: string, seed: number): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  drawFabricBase(g, 256, 256, bg, seed, 8)
  g.fillStyle = accent
  g.globalAlpha = 0.75
  g.fillRect(114, 0, 28, 256)
  g.globalAlpha = 1
  return c
}

function drawCustomSleeve(id: string, withHand: boolean): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  const handY = Math.floor(256 * 0.74)
  const bg =
    id === 'shirt-broken-heart'
      ? '#17171f'
      : id === 'shirt-bleeding-skull'
        ? '#1d1c22'
        : id === 'shirt-shadow-cross'
          ? '#14151c'
          : id === 'shirt-fallen-angel'
            ? '#121017'
            : '#11121a'
  const stripe =
    id === 'shirt-broken-heart'
      ? '#9b59ff'
      : id === 'shirt-bleeding-skull'
        ? '#e11d48'
        : id === 'shirt-shadow-cross'
          ? '#52525b'
          : id === 'shirt-fallen-angel'
            ? '#be123c'
            : '#22d3ee'
  drawFabricBase(g, 256, handY, bg, 800 + (withHand ? 17 : 3), 6)
  if (id === 'shirt-shadow-cross' || id === 'shirt-broken-heart') {
    g.fillStyle = stripe
    for (let y = 18; y < handY - 12; y += 36) g.fillRect(0, y, 256, 14)
  } else if (id === 'shirt-cyber-coffin') {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 === 0 ? '#22d3ee' : '#c084fc'
      g.fillRect(i * 32, handY - 24, 32, 20)
    }
  } else {
    g.fillStyle = stripe
    g.fillRect(0, handY - 22, 256, 12)
  }
  if (withHand) {
    g.fillStyle = EMO.skin
    g.fillRect(0, handY, 256, 256 - handY)
    g.strokeStyle = 'rgba(130,96,90,0.45)'
    g.lineWidth = 4
    for (const x of [76, 128, 180]) {
      g.beginPath()
      g.moveTo(x, handY + 26)
      g.lineTo(x, 252)
      g.stroke()
    }
  }
  return c
}

function drawPantsPanel(id: string, isLower: boolean, seed: number): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  if (id === 'pants-plaid-bondage') {
    drawFabricBase(g, 256, 256, '#26141a', seed, 6, true)
    // Crimson tartan stripes
    g.fillStyle = 'rgba(220,38,38,0.65)'
    for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 14, 256)
    for (let y = 0; y < 256; y += 64) g.fillRect(0, y, 256, 14)
    g.fillStyle = 'rgba(15,15,20,0.72)'
    for (let x = 32; x < 256; x += 64) g.fillRect(x, 0, 8, 256)
    // Bondage buckle straps
    g.fillStyle = '#0e0e12'
    g.fillRect(0, isLower ? 64 : 140, 256, 24)
    g.fillStyle = '#cbd5e1'
    g.fillRect(104, (isLower ? 64 : 140) + 4, 34, 16)
  } else if (id === 'pants-checkered-skate') {
    drawFabricBase(g, 256, 256, '#1c202a', seed, 7, true)
    // Vertical checkered stripe
    for (let y = 0; y < 256; y += 24) {
      g.fillStyle = (y / 24) % 2 === 0 ? '#f8fafc' : '#0f172a'
      g.fillRect(20, y, 22, 24)
      g.fillStyle = (y / 24) % 2 === 0 ? '#0f172a' : '#f8fafc'
      g.fillRect(42, y, 22, 24)
    }
    if (!isLower) {
      // Belt detail
      g.fillStyle = '#09090b'
      g.fillRect(0, 0, 256, 28)
      g.fillStyle = '#7c3aed'
      g.fillRect(96, 4, 64, 20)
    }
  } else {
    // pants-ripped-chain
    drawFabricBase(g, 256, 256, '#16171f', seed, 9, true)
    if (!isLower) {
      // Silver wallet chain arc
      g.strokeStyle = '#d1d5db'
      g.lineWidth = 8
      g.beginPath()
      g.moveTo(20, 48)
      g.quadraticCurveTo(128, 178, 236, 62)
      g.stroke()
      g.fillStyle = '#09090b'
      g.fillRect(0, 0, 256, 24)
      g.fillStyle = '#d1d5db'
      g.fillRect(106, 2, 44, 20)
    } else {
      // Knee rip showing pale skin
      g.fillStyle = '#dcc3bb'
      g.fillRect(58, 30, 140, 38)
      g.strokeStyle = '#f1f5f9'
      g.lineWidth = 3
      for (let x = 66; x < 194; x += 18) {
        g.beginPath()
        g.moveTo(x, 30)
        g.lineTo(x + 6, 68)
        g.stroke()
      }
    }
  }
  return c
}

const outfitCache = new Map<string, OutfitMaterialSet>()

export function getShirtMaterials(shirtId: string | undefined): Pick<OutfitMaterialSet, 'torso' | 'armU' | 'armL'> | null {
  if (!shirtId) return null
  const cached = outfitCache.get(shirtId)
  if (cached) return cached

  const bg =
    shirtId === 'shirt-broken-heart'
      ? '#17171f'
      : shirtId === 'shirt-bleeding-skull'
        ? '#1d1c22'
        : shirtId === 'shirt-shadow-cross'
          ? '#14151c'
          : shirtId === 'shirt-fallen-angel'
            ? '#121017'
            : '#11121a'
  const accent =
    shirtId === 'shirt-broken-heart'
      ? '#9b59ff'
      : shirtId === 'shirt-bleeding-skull'
        ? '#e11d48'
        : shirtId === 'shirt-shadow-cross'
          ? '#cbd5e1'
          : shirtId === 'shirt-fallen-angel'
            ? '#be123c'
            : '#22d3ee'

  const front = clothMat(toTex(drawShirtFront(shirtId)))
  const back = clothMat(toTex(drawShirtBack(shirtId)))
  const side = clothMat(toTex(drawShirtSide(bg, accent, 700 + shirtId.length)))
  const plain = new THREE.MeshStandardMaterial({ color: bg, roughness: 0.85 })
  const sleeve = clothMat(toTex(drawCustomSleeve(shirtId, false)))
  const sleeveHand = clothMat(toTex(drawCustomSleeve(shirtId, true)))
  const handEnd = new THREE.MeshStandardMaterial({ color: EMO.skin, roughness: 0.6 })

  const set: OutfitMaterialSet = {
    torso: [side, side, plain, plain, front, back],
    armU: [sleeve, sleeve, plain, plain, sleeve, sleeve],
    armL: [sleeveHand, sleeveHand, plain, handEnd, sleeveHand, sleeveHand],
  }
  outfitCache.set(shirtId, set)
  return set
}

export function getPantsMaterials(pantsId: string | undefined): Pick<OutfitMaterialSet, 'legU' | 'legL'> | null {
  if (!pantsId) return null
  const cached = outfitCache.get(pantsId)
  if (cached) return cached

  const up = clothMat(toTex(drawPantsPanel(pantsId, false, 901)))
  const low = clothMat(toTex(drawPantsPanel(pantsId, true, 907)))
  const dark = new THREE.MeshStandardMaterial({ color: '#111216', roughness: 0.88 })

  const set: OutfitMaterialSet = {
    legU: [up, up, dark, dark, up, up],
    legL: [low, low, dark, dark, low, low],
  }
  outfitCache.set(pantsId, set)
  return set
}
