import * as THREE from 'three'
import { EMO } from '@/lib/game/emo'
import { getShopItem, type ShopItem } from '@/lib/shop/catalog'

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

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return false
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return 0.299 * r + 0.587 * g + 0.114 * b > 165
}

/**
 * Strips faint white/gray baked checkerboard remnants from black-ink transparent PNGs.
 * Keeps dark/colored ink pixels 100% untouched.
 */
function drawLogoCleaned(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  stripCheckerboard: boolean,
) {
  if (!stripCheckerboard) {
    ctx.drawImage(img, dx, dy, dw, dh)
    return
  }
  const tw = Math.max(1, Math.round(dw))
  const th = Math.max(1, Math.round(dh))
  const [tmp, tctx] = makeCanvas(tw, th)
  tctx.drawImage(img, 0, 0, tw, th)
  try {
    const id = tctx.getImageData(0, 0, tw, th)
    const d = id.data
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3]
      if (a < 8) continue
      const r = d[i]
      const g = d[i + 1]
      const b = d[i + 2]
      const mx = Math.max(r, g, b)
      const mn = Math.min(r, g, b)
      if (mx > 175 && mx - mn < 26) {
        d[i + 3] = 0
      }
    }
    tctx.putImageData(id, 0, 0)
  } catch {
    // Keep unmodified image if canvas read fails
  }
  ctx.drawImage(tmp, dx, dy, dw, dh)
}

function drawGraphicShirtBase(
  g: CanvasRenderingContext2D,
  item: ShopItem,
  seed: number,
  isBack: boolean,
) {
  const light = isLightHex(item.primaryColor)
  drawFabricBase(g, 512, 512, item.primaryColor, seed, 12, true)
  if (light) {
    const col = g.createLinearGradient(0, 0, 0, 120)
    col.addColorStop(0, 'rgba(0,0,0,0.22)')
    col.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = col
    g.beginPath()
    g.ellipse(256, 20, 130, 74, 0, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = 'rgba(0,0,0,0.18)'
    g.lineWidth = 5
    g.beginPath()
    g.ellipse(256, 20, 128, 70, 0, 0.1 * Math.PI, 0.9 * Math.PI)
    g.stroke()
  } else {
    drawNeckline(g)
  }
  g.fillStyle = light ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)'
  g.fillRect(0, 474, 512, 38)
  g.strokeStyle = light ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.12)'
  g.lineWidth = 2
  g.setLineDash([8, 6])
  g.beginPath()
  g.moveTo(0, 476)
  g.lineTo(512, 476)
  g.stroke()
  g.setLineDash([])
  if (isBack) {
    g.strokeStyle = light ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.08)'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(0, 62)
    g.lineTo(512, 62)
    g.stroke()
  }
}

function drawGraphicShirtSleeve(item: ShopItem, isLower: boolean): HTMLCanvasElement {
  const [c, g] = makeCanvas(256, 256)
  const light = isLightHex(item.primaryColor)
  drawFabricBase(g, 256, 256, item.primaryColor, 820 + item.id.length, 6, true)
  if (isLower) {
    g.fillStyle = EMO.skin
    g.fillRect(0, 0, 256, 256)
    g.fillStyle = 'rgba(0,0,0,0.12)'
    g.fillRect(0, 0, 256, 16)
  } else {
    g.fillStyle = light ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.10)'
    g.fillRect(0, 230, 256, 26)
    g.strokeStyle = item.accentColor
    g.globalAlpha = 0.45
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(0, 232)
    g.lineTo(256, 232)
    g.stroke()
    g.globalAlpha = 1
  }
  return c
}

function buildLogoShirtMaterials(item: ShopItem): OutfitMaterialSet {
  const [frontCanvas, frontCtx] = makeCanvas(512, 512)
  const [backCanvas, backCtx] = makeCanvas(512, 512)
  const seed = Array.from(item.id).reduce((acc, ch) => acc + ch.charCodeAt(0) * 13, 401)
  drawGraphicShirtBase(frontCtx, item, seed, false)
  drawGraphicShirtBase(backCtx, item, seed + 17, true)

  const frontTex = toTex(frontCanvas)
  const backTex = toTex(backCanvas)

  const [sideCanvas, sideCtx] = makeCanvas(256, 512)
  drawFabricBase(sideCtx, 256, 512, item.primaryColor, seed + 31, 7, true)
  const side = clothMat(toTex(sideCanvas))
  const plain = new THREE.MeshStandardMaterial({ color: item.primaryColor, roughness: 0.85 })
  const sleeve = clothMat(toTex(drawGraphicShirtSleeve(item, false)))
  const sleeveHand = clothMat(toTex(drawGraphicShirtSleeve(item, true)))
  const handEnd = new THREE.MeshStandardMaterial({ color: EMO.skin, roughness: 0.6 })

  if (item.logoUrl && typeof Image !== 'undefined') {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      const iw = Math.max(1, img.naturalWidth || img.width)
      const ih = Math.max(1, img.naturalHeight || img.height)
      const aspect = iw / ih
      const light = isLightHex(item.primaryColor)

      if (item.logoStyle === 'cover') {
        const box = 310
        const w = aspect >= 1 ? box : box * aspect
        const h = aspect >= 1 ? box / aspect : box
        const fx = (512 - w) * 0.5
        const fy = 248 - h * 0.5
        frontCtx.fillStyle = light ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.14)'
        frontCtx.fillRect(fx - 6, fy - 6, w + 12, h + 12)
        frontCtx.drawImage(img, fx, fy, w, h)
        frontCtx.fillStyle = 'rgba(0,0,0,0.06)'
        frontCtx.fillRect(fx, fy, w, h)

        const bw = w * 0.52
        const bh = h * 0.52
        const bx = (512 - bw) * 0.5
        const by = 188 - bh * 0.5
        backCtx.fillStyle = light ? 'rgba(0,0,0,0.75)' : 'rgba(255,255,255,0.12)'
        backCtx.fillRect(bx - 4, by - 4, bw + 8, bh + 8)
        backCtx.drawImage(img, bx, by, bw, bh)
      } else {
        const maxW = 420
        const maxH = 290
        let w = maxW
        let h = w / aspect
        if (h > maxH) {
          h = maxH
          w = h * aspect
        }
        const fx = (512 - w) * 0.5
        const fy = 240 - h * 0.5
        drawLogoCleaned(frontCtx, img, fx, fy, w, h, Boolean(item.stripCheckerboard))

        const bw = w * 0.62
        const bh = h * 0.62
        const bx = (512 - bw) * 0.5
        const by = 178 - bh * 0.5
        backCtx.save()
        backCtx.globalAlpha = 0.88
        drawLogoCleaned(backCtx, img, bx, by, bw, bh, Boolean(item.stripCheckerboard))
        backCtx.restore()
      }

      frontTex.needsUpdate = true
      backTex.needsUpdate = true
    }
    img.src = item.logoUrl
  }

  return {
    torso: [side, side, plain, plain, clothMat(frontTex), clothMat(backTex)],
    armU: [sleeve, sleeve, plain, plain, sleeve, sleeve],
    armL: [sleeveHand, sleeveHand, plain, handEnd, sleeveHand, sleeveHand],
  }
}

export function getShirtMaterials(shirtId: string | undefined): Pick<OutfitMaterialSet, 'torso' | 'armU' | 'armL'> | null {
  if (!shirtId) return null
  const cached = outfitCache.get(shirtId)
  if (cached) return cached

  const catalogItem = getShopItem(shirtId)
  if (catalogItem?.logoUrl) {
    const logoSet = buildLogoShirtMaterials(catalogItem)
    outfitCache.set(shirtId, logoSet)
    return logoSet
  }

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
