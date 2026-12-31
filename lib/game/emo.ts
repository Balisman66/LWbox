import * as THREE from 'three'

// Skin clasico "emo" para el avatar R6: sudadera negra con print, jeans rotos,
// zapatillas, pelo negro con mechon morado y cara palida con delineado.
// Todo se dibuja en canvas de alta resolucion para controlar las UV de cada cara.

export interface EmoKit {
  torso: THREE.Material[]
  head: THREE.Material[]
  armU: THREE.Material[]
  armL: THREE.Material[]
  legU: THREE.Material[]
  legL: THREE.Material[]
  hair: THREE.MeshPhysicalMaterial
  hairStreak: THREE.MeshPhysicalMaterial
  hoodie: THREE.MeshPhysicalMaterial
  dark: THREE.MeshStandardMaterial
  metal: THREE.MeshStandardMaterial
  sole: THREE.MeshStandardMaterial
  band: THREE.MeshStandardMaterial
  faceUrl: string
}

export const EMO = {
  skin: '#e6d2cb',
  skinShade: '#c4a29a',
  hoodie: '#1a1a22',
  denim: '#191922',
  hair: '#0e0d14',
  purple: '#7a48e0',
  print: '#ece8f4',
}

export function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d') as CanvasRenderingContext2D]
}

export function toTex(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function fabric(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  base: string,
  seed: number,
  opts: { wrinkles?: number; weave?: boolean; shade?: number } = {},
) {
  const r = rng(seed)
  g.fillStyle = base
  g.fillRect(0, 0, w, h)
  const grad = g.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, 'rgba(255,255,255,0.085)')
  grad.addColorStop(0.45, 'rgba(255,255,255,0)')
  grad.addColorStop(1, `rgba(0,0,0,${opts.shade ?? 0.22})`)
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)
  const n = Math.floor((w * h) / 85)
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)'
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2)
  }
  if (opts.weave) {
    g.strokeStyle = 'rgba(255,255,255,0.04)'
    g.lineWidth = 1
    for (let i = -h; i < w; i += 5) {
      g.beginPath()
      g.moveTo(i, 0)
      g.lineTo(i + h, h)
      g.stroke()
    }
  }
  const wr = opts.wrinkles ?? 9
  for (let i = 0; i < wr; i++) {
    const x0 = r() * w
    const y0 = r() * h
    const len = 30 + r() * w * 0.45
    const ang = (r() - 0.5) * 1.4 + (r() > 0.5 ? 0.35 : -0.35)
    const x1 = x0 + Math.cos(ang) * len
    const y1 = y0 + Math.sin(ang) * len
    const cx = (x0 + x1) / 2 + (r() - 0.5) * 36
    const cy = (y0 + y1) / 2 + (r() - 0.5) * 36
    g.lineCap = 'round'
    g.strokeStyle = 'rgba(0,0,0,0.24)'
    g.lineWidth = 2 + r() * 4.5
    g.beginPath()
    g.moveTo(x0, y0)
    g.quadraticCurveTo(cx, cy, x1, y1)
    g.stroke()
    g.strokeStyle = 'rgba(255,255,255,0.065)'
    g.lineWidth = 1.6
    g.beginPath()
    g.moveTo(x0 + 2, y0 - 2)
    g.quadraticCurveTo(cx + 2, cy - 2, x1 + 2, y1 - 2)
    g.stroke()
  }
}

export function heartPath(g: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  g.beginPath()
  g.moveTo(cx, cy + s * 0.55)
  g.bezierCurveTo(cx - s * 0.95, cy - s * 0.05, cx - s * 0.55, cy - s * 0.85, cx, cy - s * 0.26)
  g.bezierCurveTo(cx + s * 0.55, cy - s * 0.85, cx + s * 0.95, cy - s * 0.05, cx, cy + s * 0.55)
  g.closePath()
}

/* ------------------------------- cara ---------------------------------- */

function drawFace(): HTMLCanvasElement {
  const [c, g] = makeCanvas(512)
  // piel palida con leve sombreado
  const skin = g.createLinearGradient(0, 0, 0, 512)
  skin.addColorStop(0, '#efdcd5')
  skin.addColorStop(0.7, '#e6d2cb')
  skin.addColorStop(1, '#cfb3ab')
  g.fillStyle = skin
  g.fillRect(0, 0, 512, 512)
  // rubor frio
  for (const cx of [128, 384]) {
    const b = g.createRadialGradient(cx, 320, 4, cx, 320, 74)
    b.addColorStop(0, 'rgba(214,140,140,0.32)')
    b.addColorStop(1, 'rgba(214,140,140,0)')
    g.fillStyle = b
    g.fillRect(cx - 80, 240, 160, 160)
  }

  // ojos: delineado negro estilo emo
  const eye = (cx: number, dir: number) => {
    const cy = 240
    // sombra ahumada
    const sh = g.createRadialGradient(cx, cy + 6, 8, cx, cy + 10, 80)
    sh.addColorStop(0, 'rgba(46,32,58,0.5)')
    sh.addColorStop(1, 'rgba(46,32,58,0)')
    g.fillStyle = sh
    g.fillRect(cx - 90, cy - 70, 180, 160)
    // blanco del ojo
    g.fillStyle = '#f4eff2'
    g.beginPath()
    g.ellipse(cx, cy, 44, 27, dir * 0.06, 0, Math.PI * 2)
    g.fill()
    // iris oscuro
    g.fillStyle = '#3b2d4a'
    g.beginPath()
    g.arc(cx - dir * 4, cy + 1, 22, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#16121e'
    g.beginPath()
    g.arc(cx - dir * 4, cy + 1, 11, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = 'rgba(255,255,255,0.9)'
    g.beginPath()
    g.arc(cx - dir * 4 - 8, cy - 6, 5, 0, Math.PI * 2)
    g.fill()
    // parpado superior + delineado con cola
    g.strokeStyle = '#121016'
    g.lineCap = 'round'
    g.lineWidth = 17
    g.beginPath()
    g.moveTo(cx - 46, cy - 6)
    g.quadraticCurveTo(cx, cy - 42, cx + 46, cy - 4)
    g.stroke()
    g.lineWidth = 12
    g.beginPath()
    g.moveTo(cx + dir * 44, cy - 5)
    g.lineTo(cx + dir * 70, cy - 24)
    g.stroke()
    // linea inferior + pestañas
    g.lineWidth = 6
    g.strokeStyle = 'rgba(18,16,22,0.85)'
    g.beginPath()
    g.moveTo(cx - 38, cy + 14)
    g.quadraticCurveTo(cx, cy + 32, cx + 38, cy + 12)
    g.stroke()
    // ojeras / corrector corrido
    g.strokeStyle = 'rgba(58,44,76,0.5)'
    g.lineWidth = 5
    g.beginPath()
    g.moveTo(cx - 26, cy + 34)
    g.quadraticCurveTo(cx, cy + 46, cx + 24, cy + 34)
    g.stroke()
    g.beginPath()
    g.moveTo(cx - 20, cy + 44)
    g.lineTo(cx - 22, cy + 62)
    g.stroke()
    g.beginPath()
    g.moveTo(cx + 14, cy + 44)
    g.lineTo(cx + 16, cy + 60)
    g.stroke()
  }
  eye(172, -1)
  eye(340, 1)

  // cejas tristes (interior levantado)
  g.strokeStyle = '#15131b'
  g.lineCap = 'round'
  g.lineWidth = 15
  g.beginPath()
  g.moveTo(112, 178)
  g.quadraticCurveTo(160, 164, 208, 148)
  g.stroke()
  g.beginPath()
  g.moveTo(400, 178)
  g.quadraticCurveTo(352, 164, 304, 148)
  g.stroke()

  // nariz sutil + septum plateado
  g.strokeStyle = 'rgba(150,110,104,0.6)'
  g.lineWidth = 5
  g.beginPath()
  g.moveTo(248, 288)
  g.quadraticCurveTo(238, 316, 252, 324)
  g.stroke()
  g.strokeStyle = '#cfd3dc'
  g.lineWidth = 6
  g.beginPath()
  g.arc(258, 332, 15, 0.12 * Math.PI, 0.88 * Math.PI)
  g.stroke()

  // boca: pequena, esquinas hacia abajo
  g.fillStyle = 'rgba(112,66,82,0.4)'
  g.beginPath()
  g.moveTo(208, 394)
  g.quadraticCurveTo(256, 380, 304, 394)
  g.quadraticCurveTo(256, 424, 208, 394)
  g.fill()
  g.strokeStyle = '#241a22'
  g.lineWidth = 7
  g.beginPath()
  g.moveTo(210, 398)
  g.quadraticCurveTo(256, 380, 302, 398)
  g.stroke()

  // corazoncito en la mejilla
  g.fillStyle = 'rgba(22,18,28,0.9)'
  heartPath(g, 110, 356, 22)
  g.fill()

  // sombra de pelo en la frente
  const fh = g.createLinearGradient(0, 0, 0, 120)
  fh.addColorStop(0, 'rgba(30,22,36,0.55)')
  fh.addColorStop(1, 'rgba(30,22,36,0)')
  g.fillStyle = fh
  g.fillRect(0, 0, 512, 120)

  return c
}

/* ------------------------------ piel ----------------------------------- */

export function drawSkin(seed: number, baseColor = EMO.skin): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  const r = rng(seed)
  g.fillStyle = baseColor
  g.fillRect(0, 0, 256, 256)
  const gr = g.createLinearGradient(0, 0, 0, 256)
  gr.addColorStop(0, 'rgba(255,255,255,0.08)')
  gr.addColorStop(1, 'rgba(120,88,88,0.28)')
  g.fillStyle = gr
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 900; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(150,110,105,0.07)'
    g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2)
  }
  return c
}

/* ----------------------------- sudadera -------------------------------- */

function drawHoodieFront(): HTMLCanvasElement {
  const [c, g] = makeCanvas(512)
  fabric(g, 512, 512, EMO.hoodie, 11, { wrinkles: 12 })
  // olgura del cuello
  const col = g.createLinearGradient(0, 0, 0, 150)
  col.addColorStop(0, 'rgba(0,0,0,0.55)')
  col.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = col
  g.beginPath()
  g.ellipse(256, 30, 150, 92, 0, 0, Math.PI * 2)
  g.fill()
  // cordones
  for (const x of [232, 280]) {
    g.strokeStyle = 'rgba(0,0,0,0.4)'
    g.lineWidth = 10
    g.beginPath()
    g.moveTo(x + 3, 92)
    g.lineTo(x + 3, 232)
    g.stroke()
    g.strokeStyle = '#dddbe4'
    g.lineWidth = 8
    g.beginPath()
    g.moveTo(x, 90)
    g.lineTo(x, 228)
    g.stroke()
    g.fillStyle = '#b9bcc7'
    g.fillRect(x - 6, 224, 12, 22)
  }
  // bolsillo canguro
  g.strokeStyle = 'rgba(255,255,255,0.1)'
  g.lineWidth = 5
  g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(118, 352)
  g.lineTo(394, 352)
  g.lineTo(446, 512)
  g.moveTo(118, 352)
  g.lineTo(66, 512)
  g.stroke()
  g.strokeStyle = 'rgba(0,0,0,0.5)'
  g.lineWidth = 6
  g.beginPath()
  g.moveTo(122, 358)
  g.lineTo(394, 358)
  g.stroke()
  // print: corazon roto con parche
  const cx = 256
  const cy = 228
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.6)'
  g.shadowBlur = 12
  g.fillStyle = EMO.print
  heartPath(g, cx, cy, 92)
  g.fill()
  g.restore()
  // grieta
  g.fillStyle = EMO.hoodie
  g.beginPath()
  g.moveTo(cx - 4, cy - 78)
  g.lineTo(cx - 22, cy - 28)
  g.lineTo(cx + 6, cy - 6)
  g.lineTo(cx - 16, cy + 34)
  g.lineTo(cx - 2, cy + 72)
  g.lineTo(cx + 12, cy + 30)
  g.lineTo(cx - 8, cy + 4)
  g.lineTo(cx + 20, cy - 26)
  g.closePath()
  g.fill()
  // puntadas
  g.strokeStyle = EMO.hoodie
  g.lineWidth = 6
  for (let i = -1; i <= 1; i++) {
    g.beginPath()
    g.moveTo(cx - 34 + i * 22, cy - 20 + i * 16)
    g.lineTo(cx - 12 + i * 22, cy - 26 + i * 16)
    g.stroke()
  }
  // gotas
  g.fillStyle = EMO.print
  for (const [dx, dy, s] of [
    [-30, 84, 9],
    [8, 96, 7],
    [30, 78, 5],
  ] as const) {
    g.beginPath()
    g.ellipse(cx + dx, cy + dy, s * 0.6, s, 0, 0, Math.PI * 2)
    g.fill()
  }
  // banda morada bajo el corazon
  g.fillStyle = 'rgba(122,72,224,0.9)'
  g.fillRect(cx - 88, cy + 104, 176, 14)
  g.fillStyle = 'rgba(236,232,244,0.92)'
  g.font = '800 26px "Arial Black", system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('LEGAL / 666', cx, cy + 136)
  return c
}

function drawHoodieBack(): HTMLCanvasElement {
  const [c, g] = makeCanvas(512)
  fabric(g, 512, 512, EMO.hoodie, 23, { wrinkles: 12 })
  // capucha caida
  g.fillStyle = 'rgba(0,0,0,0.5)'
  g.beginPath()
  g.ellipse(256, 46, 170, 92, 0, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = 'rgba(255,255,255,0.1)'
  g.lineWidth = 6
  g.beginPath()
  g.ellipse(256, 52, 150, 76, 0, 0.15 * Math.PI, 0.85 * Math.PI)
  g.stroke()

  // calavera con ojos de corazon
  const cx = 256
  const cy = 236
  const s = 118
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.65)'
  g.shadowBlur = 14
  g.fillStyle = EMO.print
  g.beginPath()
  g.ellipse(cx, cy - s * 0.1, s * 0.62, s * 0.6, 0, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.roundRect(cx - s * 0.36, cy + s * 0.26, s * 0.72, s * 0.42, s * 0.12)
  g.fill()
  g.restore()
  g.fillStyle = '#14121b'
  for (const ex of [-s * 0.26, s * 0.26]) {
    g.beginPath()
    g.ellipse(cx + ex, cy - s * 0.08, s * 0.2, s * 0.23, ex < 0 ? 0.2 : -0.2, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = '#e0457b'
  heartPath(g, cx - s * 0.26, cy - s * 0.05, s * 0.12)
  g.fill()
  heartPath(g, cx + s * 0.26, cy - s * 0.05, s * 0.12)
  g.fill()
  g.fillStyle = '#14121b'
  g.beginPath()
  g.moveTo(cx, cy + s * 0.08)
  g.lineTo(cx - s * 0.09, cy + s * 0.27)
  g.lineTo(cx + s * 0.09, cy + s * 0.27)
  g.closePath()
  g.fill()
  g.strokeStyle = '#14121b'
  g.lineWidth = 5
  for (let i = -2; i <= 2; i++) {
    g.beginPath()
    g.moveTo(cx + i * s * 0.11, cy + s * 0.34)
    g.lineTo(cx + i * s * 0.11, cy + s * 0.64)
    g.stroke()
  }
  g.beginPath()
  g.moveTo(cx - s * 0.36, cy + s * 0.47)
  g.lineTo(cx + s * 0.36, cy + s * 0.47)
  g.stroke()
  // alas moradas
  g.fillStyle = 'rgba(122,72,224,0.85)'
  for (const dir of [-1, 1]) {
    g.beginPath()
    g.moveTo(cx + dir * s * 0.62, cy)
    g.quadraticCurveTo(cx + dir * s * 1.55, cy - s * 0.7, cx + dir * s * 1.42, cy + s * 0.05)
    g.quadraticCurveTo(cx + dir * s * 1.1, cy + s * 0.02, cx + dir * s * 1.05, cy + s * 0.3)
    g.quadraticCurveTo(cx + dir * s * 0.85, cy + s * 0.2, cx + dir * s * 0.66, cy + s * 0.42)
    g.closePath()
    g.fill()
  }
  // texto
  g.fillStyle = 'rgba(236,232,244,0.92)'
  g.font = '900 44px "Arial Black", system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('GUEST', cx, 92)
  g.fillStyle = 'rgba(224,69,123,0.95)'
  g.fillText('666', cx, 432)
  return c
}

function drawHoodieSide(seed: number): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  fabric(g, 256, 256, EMO.hoodie, seed, { wrinkles: 10 })
  // costura lateral
  g.strokeStyle = 'rgba(255,255,255,0.12)'
  g.lineWidth = 4
  g.setLineDash([12, 10])
  g.beginPath()
  g.moveTo(34, 0)
  g.lineTo(34, 256)
  g.stroke()
  g.setLineDash([])
  const sh = g.createLinearGradient(0, 0, 0, 90)
  sh.addColorStop(0, 'rgba(0,0,0,0.55)')
  sh.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = sh
  g.fillRect(0, 0, 256, 90)
  return c
}

function drawHoodieTop(): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  fabric(g, 256, 256, EMO.hoodie, 37, { wrinkles: 5 })
  // costuras de hombro
  g.strokeStyle = 'rgba(255,255,255,0.1)'
  g.lineWidth = 5
  for (const x of [52, 204]) {
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x, 256)
    g.stroke()
  }
  // cuello
  g.fillStyle = 'rgba(0,0,0,0.6)'
  g.beginPath()
  g.ellipse(128, 128, 54, 76, 0, 0, Math.PI * 2)
  g.fill()
  return c
}

function drawHoodieBottom(): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  fabric(g, 256, 256, EMO.hoodie, 41, { wrinkles: 2 })
  g.strokeStyle = 'rgba(255,255,255,0.07)'
  g.lineWidth = 3
  for (let y = 8; y < 256; y += 12) {
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(256, y)
    g.stroke()
  }
  return c
}

/* ----------------------------- mangas ---------------------------------- */

function drawSleeve(seed: number, withHand: boolean): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  const handY = Math.floor(256 * 0.74)
  fabric(g, 256, handY, EMO.hoodie, seed, { wrinkles: 9, shade: 0.12 })
  // puno elastico
  g.fillStyle = 'rgba(0,0,0,0.45)'
  g.fillRect(0, handY - 22, 256, 10)
  g.strokeStyle = 'rgba(255,255,255,0.09)'
  g.lineWidth = 2
  for (let x = 6; x < 256; x += 9) {
    g.beginPath()
    g.moveTo(x, handY - 20)
    g.lineTo(x, handY)
    g.stroke()
  }
  if (withHand) {
    const hg = g.createLinearGradient(0, handY, 0, 256)
    hg.addColorStop(0, EMO.skinShade)
    hg.addColorStop(0.3, EMO.skin)
    hg.addColorStop(1, '#d6bcb5')
    g.fillStyle = hg
    g.fillRect(0, handY, 256, 256 - handY)
    // nudillos y dedos
    g.strokeStyle = 'rgba(146,108,102,0.55)'
    g.lineWidth = 5
    for (const x of [74, 128, 182]) {
      g.beginPath()
      g.moveTo(x, handY + 26)
      g.lineTo(x, 252)
      g.stroke()
    }
    g.strokeStyle = 'rgba(255,255,255,0.16)'
    g.lineWidth = 4
    for (const x of [100, 154]) {
      g.beginPath()
      g.moveTo(x, handY + 28)
      g.lineTo(x, 250)
      g.stroke()
    }
  } else {
    g.fillStyle = 'rgba(0,0,0,0.35)'
    g.fillRect(0, 0, 256, 22)
  }
  return c
}

function drawSleeveEnd(seed: number, hand: boolean): HTMLCanvasElement {
  const [c, g] = makeCanvas(128)
  if (hand) {
    g.fillStyle = EMO.skin
    g.fillRect(0, 0, 128, 128)
    g.strokeStyle = 'rgba(140,100,96,0.5)'
    g.lineWidth = 5
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(40, 46)
    g.quadraticCurveTo(64, 64, 88, 46)
    g.stroke()
    g.beginPath()
    g.moveTo(48, 86)
    g.lineTo(80, 86)
    g.stroke()
  } else {
    fabric(g, 128, 128, EMO.hoodie, seed, { wrinkles: 2 })
  }
  return c
}

function drawBand(): HTMLCanvasElement {
  const [c, g] = makeCanvas(128)
  g.fillStyle = '#14121a'
  g.fillRect(0, 0, 128, 128)
  // rayas moradas estilo emo
  g.fillStyle = EMO.purple
  g.fillRect(0, 22, 128, 18)
  g.fillRect(0, 88, 128, 18)
  g.fillStyle = 'rgba(255,255,255,0.25)'
  g.fillRect(0, 22, 128, 4)
  g.fillRect(0, 88, 128, 4)
  return c
}

/* ------------------------------- jeans --------------------------------- */

function drawJeans(seed: number, rip: 'none' | 'bottom' | 'top', shoe: boolean): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  fabric(g, 256, 256, EMO.denim, seed, { wrinkles: 8, weave: true, shade: 0.3 })
  // costura exterior
  g.strokeStyle = 'rgba(230,220,200,0.22)'
  g.lineWidth = 3
  g.setLineDash([10, 8])
  g.beginPath()
  g.moveTo(28, rip === 'top' ? 96 : 0)
  g.lineTo(28, shoe ? 164 : 256)
  g.stroke()
  g.setLineDash([])

  // rasguno con piel
  if (rip !== 'none') {
    const ry = rip === 'top' ? 26 : 196
    const rh = 44
    g.save()
    g.beginPath()
    g.ellipse(140, ry, 58, rh * 0.52, -0.06, 0, Math.PI * 2)
    g.clip()
    const sg = g.createLinearGradient(0, ry - rh, 0, ry + rh)
    sg.addColorStop(0, '#c4a79f')
    sg.addColorStop(0.5, '#dcc3bb')
    sg.addColorStop(1, '#b6968e')
    g.fillStyle = sg
    g.fillRect(70, ry - rh, 140, rh * 2)
    // sombra interna del desgarron
    g.strokeStyle = 'rgba(40,30,40,0.5)'
    g.lineWidth = 8
    g.beginPath()
    g.ellipse(140, ry, 58, rh * 0.52, -0.06, 0, Math.PI * 2)
    g.stroke()
    g.restore()
    // hilos blancos deshilachados
    g.strokeStyle = 'rgba(240,238,246,0.9)'
    g.lineWidth = 2.5
    const r = rng(seed + 5)
    for (let i = 0; i < 9; i++) {
      const x = 88 + i * 13 + r() * 6
      const dy = (r() - 0.5) * 10
      g.beginPath()
      g.moveTo(x, ry - rh * 0.46 + dy)
      g.lineTo(x + (r() - 0.5) * 10, ry - rh * 0.2)
      g.stroke()
      g.beginPath()
      g.moveTo(x, ry + rh * 0.46 + dy)
      g.lineTo(x + (r() - 0.5) * 10, ry + rh * 0.2)
      g.stroke()
    }
  }

  if (shoe) {
    const sy = 168
    // zapatilla negra
    const sg2 = g.createLinearGradient(0, sy, 0, 256)
    sg2.addColorStop(0, '#17171d')
    sg2.addColorStop(1, '#0c0c11')
    g.fillStyle = sg2
    g.fillRect(0, sy, 256, 256 - sy)
    // caña alta con elasti­co
    g.fillStyle = 'rgba(255,255,255,0.08)'
    g.fillRect(0, sy, 256, 12)
    // cordones
    g.strokeStyle = 'rgba(238,238,244,0.92)'
    g.lineWidth = 6
    g.lineCap = 'round'
    for (let i = 0; i < 3; i++) {
      const y = sy + 30 + i * 20
      g.beginPath()
      g.moveTo(96, y)
      g.lineTo(160, y + 8)
      g.stroke()
      g.beginPath()
      g.moveTo(160, y)
      g.lineTo(96, y + 8)
      g.stroke()
    }
    // puntera de goma blanca
    g.fillStyle = '#eceaf0'
    g.beginPath()
    g.ellipse(128, 246, 96, 26, 0, 0, Math.PI * 2)
    g.fill()
    // suela blanca
    g.fillStyle = '#f4f2f7'
    g.fillRect(0, 246, 256, 10)
    g.fillStyle = 'rgba(0,0,0,0.35)'
    g.fillRect(0, 243, 256, 4)
  }
  return c
}

/* ------------------------------- kit ----------------------------------- */

function std(map: THREE.Texture, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0, envMapIntensity: 0.35, ...opts })
}

export function createEmoKit(): EmoKit {
  const faceCanvas = drawFace()
  const faceUrl = faceCanvas.toDataURL('image/png')
  const faceTex = toTex(faceCanvas)

  const skinSide = toTex(drawSkin(3))
  const skinTop = toTex(drawSkin(7))

  const hoodieFront = toTex(drawHoodieFront())
  const hoodieBack = toTex(drawHoodieBack())
  const hoodieSide = toTex(drawHoodieSide(31))
  const hoodieTop = toTex(drawHoodieTop())
  const hoodieBottom = toTex(drawHoodieBottom())

  const sleeve = toTex(drawSleeve(53, false))
  const sleeveHand = toTex(drawSleeve(59, true))
  const sleeveEndSleeve = toTex(drawSleeveEnd(61, false))
  const sleeveEndHand = toTex(drawSleeveEnd(67, true))

  const band = toTex(drawBand())
  const jeansRipBottom = toTex(drawJeans(71, 'bottom', false))
  const jeansPlain = toTex(drawJeans(73, 'none', false))
  const jeansTopRip = toTex(drawJeans(79, 'top', true))
  const jeansShoePlain = toTex(drawJeans(83, 'none', true))

  const cloth = (map: THREE.Texture) =>
    new THREE.MeshStandardMaterial({ map, roughness: 0.86, metalness: 0, envMapIntensity: 0.4 })

  const headSide = std(skinSide, { roughness: 0.62, envMapIntensity: 0.5 })
  const headFront = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.58, envMapIntensity: 0.55 })

  return {
    // caras: [+x, -x, +y, -y, +z, -z]
    torso: [
      cloth(hoodieSide),
      cloth(hoodieSide),
      cloth(hoodieTop),
      cloth(hoodieBottom),
      cloth(hoodieFront),
      cloth(hoodieBack),
    ],
    head: [headSide, headSide, std(skinTop, { roughness: 0.62 }), std(skinSide, { roughness: 0.66 }), headFront, headSide],
    armU: [cloth(sleeve), cloth(sleeve), cloth(sleeve), cloth(sleeve), cloth(sleeve), cloth(sleeve)],
    armL: [
      cloth(sleeveHand),
      cloth(sleeveHand),
      cloth(sleeveEndSleeve),
      cloth(sleeveEndHand),
      cloth(sleeveHand),
      cloth(sleeveHand),
    ],
    legU: [
      cloth(jeansPlain),
      cloth(jeansPlain),
      cloth(jeansPlain),
      cloth(jeansPlain),
      cloth(jeansRipBottom),
      cloth(jeansPlain),
    ],
    legL: [
      cloth(jeansShoePlain),
      cloth(jeansShoePlain),
      cloth(jeansShoePlain),
      cloth(jeansTopRip),
      cloth(jeansTopRip),
      cloth(jeansShoePlain),
    ],
    hair: new THREE.MeshPhysicalMaterial({
      color: '#08080d',
      roughness: 0.42,
      metalness: 0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.38,
      sheen: 0.55,
      sheenColor: new THREE.Color('#41309c'),
      sheenRoughness: 0.6,
      envMapIntensity: 0.35,
    }),
    hairStreak: new THREE.MeshPhysicalMaterial({
      color: EMO.purple,
      roughness: 0.3,
      metalness: 0.15,
      clearcoat: 0.8,
      clearcoatRoughness: 0.25,
      emissive: '#2a1160',
      emissiveIntensity: 0.35,
      envMapIntensity: 1.2,
    }),
    hoodie: new THREE.MeshPhysicalMaterial({
      color: EMO.hoodie,
      roughness: 0.72,
      metalness: 0,
      sheen: 0.7,
      sheenColor: new THREE.Color('#3a3a55'),
      sheenRoughness: 0.6,
      envMapIntensity: 0.6,
    }),
    dark: new THREE.MeshStandardMaterial({ color: '#0b0b10', roughness: 0.8, envMapIntensity: 0.3 }),
    metal: new THREE.MeshStandardMaterial({ color: '#d4d8e2', roughness: 0.2, metalness: 1, envMapIntensity: 1.6 }),
    sole: new THREE.MeshStandardMaterial({ color: '#f1eff5', roughness: 0.55, envMapIntensity: 0.5 }),
    band: new THREE.MeshStandardMaterial({ map: band, roughness: 0.7, envMapIntensity: 0.45 }),
    faceUrl,
  }
}
