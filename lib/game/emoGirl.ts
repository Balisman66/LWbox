import * as THREE from 'three'
import { drawSkin, fabric, heartPath, makeCanvas, rng, toTex, type EmoKit } from './emo'

// Skin clasico "Mujer Emo" (Emo Girl R6): sudadera corta gotica con corazon roto y lazo,
// mangas a rayas negro/magenta con uñas pintadas, falda plisada con medias rasgadas/rejilla,
// botas altas de plataforma y cara palida con delineado alado y labios oscuros.

export const EMO_GIRL = {
  skin: '#f1dcd6',
  skinShade: '#d3aeb0',
  hoodie: '#171520',
  skirt: '#12101a',
  hair: '#0c0b13',
  magenta: '#c046e8',
  rose: '#ec4899',
  print: '#f4edf8',
}

/* ------------------------------- cara ---------------------------------- */

function drawGirlFace(): HTMLCanvasElement {
  const [c, g] = makeCanvas(512)
  // piel porcelana con suave sombreado
  const skin = g.createLinearGradient(0, 0, 0, 512)
  skin.addColorStop(0, '#f7e6e1')
  skin.addColorStop(0.68, EMO_GIRL.skin)
  skin.addColorStop(1, '#d7b5b4')
  g.fillStyle = skin
  g.fillRect(0, 0, 512, 512)

  // rubor rosado frio en mejillas y nariz
  for (const [cx, cy, rad] of [
    [126, 318, 78],
    [386, 318, 78],
    [256, 304, 42],
  ] as const) {
    const b = g.createRadialGradient(cx, cy, 4, cx, cy, rad)
    b.addColorStop(0, 'rgba(232,126,162,0.34)')
    b.addColorStop(1, 'rgba(232,126,162,0)')
    g.fillStyle = b
    g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2)
  }

  // ojos expresivos con delineado alado y pestanas largas
  const eye = (cx: number, dir: number) => {
    const cy = 242
    // sombra ahumada violeta-ciruela
    const sh = g.createRadialGradient(cx, cy + 4, 8, cx, cy + 8, 86)
    sh.addColorStop(0, 'rgba(84,32,96,0.52)')
    sh.addColorStop(1, 'rgba(84,32,96,0)')
    g.fillStyle = sh
    g.fillRect(cx - 95, cy - 75, 190, 165)

    // esclerotica
    g.fillStyle = '#faf5f8'
    g.beginPath()
    g.ellipse(cx, cy, 48, 33, dir * 0.05, 0, Math.PI * 2)
    g.fill()

    // iris degradado violeta-magenta
    const ir = g.createRadialGradient(cx - dir * 2, cy + 6, 4, cx - dir * 2, cy, 29)
    ir.addColorStop(0, '#c046e8')
    ir.addColorStop(0.55, '#5b2878')
    ir.addColorStop(1, '#190f24')
    g.fillStyle = ir
    g.beginPath()
    g.arc(cx - dir * 2, cy + 1, 27, 0, Math.PI * 2)
    g.fill()

    // pupila
    g.fillStyle = '#0e0b14'
    g.beginPath()
    g.arc(cx - dir * 2, cy + 1, 13, 0, Math.PI * 2)
    g.fill()

    // brillos
    g.fillStyle = 'rgba(255,255,255,0.95)'
    g.beginPath()
    g.arc(cx - dir * 2 - 9, cy - 9, 7, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.arc(cx - dir * 2 + 9, cy + 9, 3.5, 0, Math.PI * 2)
    g.fill()

    // delineado superior grueso + ala pronunciada
    g.strokeStyle = '#110d16'
    g.lineCap = 'round'
    g.lineWidth = 18
    g.beginPath()
    g.moveTo(cx - 50, cy - 8)
    g.quadraticCurveTo(cx, cy - 48, cx + 50, cy - 6)
    g.stroke()

    // cola alada (winged eyeliner)
    g.fillStyle = '#110d16'
    g.beginPath()
    g.moveTo(cx + dir * 42, cy - 12)
    g.quadraticCurveTo(cx + dir * 64, cy - 22, cx + dir * 82, cy - 36)
    g.quadraticCurveTo(cx + dir * 68, cy - 8, cx + dir * 48, cy + 1)
    g.closePath()
    g.fill()

    // pestanas superiores
    g.lineWidth = 7
    for (let i = 0; i < 3; i++) {
      const lx = cx + dir * (14 + i * 16)
      const ly = cy - 26 + i * 4
      g.beginPath()
      g.moveTo(lx, ly)
      g.lineTo(lx + dir * (10 + i * 4), ly - 17 + i * 2)
      g.stroke()
    }

    // linea inferior + pestanas bajas delicadas
    g.lineWidth = 6
    g.strokeStyle = 'rgba(18,14,24,0.85)'
    g.beginPath()
    g.moveTo(cx - 40, cy + 18)
    g.quadraticCurveTo(cx, cy + 39, cx + 40, cy + 16)
    g.stroke()
    g.lineWidth = 4
    for (const off of [-18, 0, 18]) {
      g.beginPath()
      g.moveTo(cx + off, cy + 30)
      g.lineTo(cx + off + (off < 0 ? -4 : off > 0 ? 4 : 0), cy + 42)
      g.stroke()
    }
  }
  eye(168, -1)
  eye(344, 1)

  // cejas finas arqueadas con toque melancolico
  g.strokeStyle = '#16111c'
  g.lineCap = 'round'
  g.lineWidth = 10
  g.beginPath()
  g.moveTo(106, 174)
  g.quadraticCurveTo(156, 148, 210, 152)
  g.stroke()
  g.beginPath()
  g.moveTo(406, 174)
  g.quadraticCurveTo(356, 148, 302, 152)
  g.stroke()

  // nariz pequena + septum plateado fino
  g.strokeStyle = 'rgba(164,114,118,0.58)'
  g.lineWidth = 4.5
  g.beginPath()
  g.moveTo(250, 292)
  g.quadraticCurveTo(240, 316, 254, 323)
  g.stroke()
  g.strokeStyle = '#e1e4ee'
  g.lineWidth = 4.5
  g.beginPath()
  g.arc(256, 330, 11, 0.12 * Math.PI, 0.88 * Math.PI)
  g.stroke()

  // labios oscuros con brillo (berry / plum gloss)
  g.fillStyle = '#5c1f3d'
  g.beginPath()
  g.moveTo(212, 392)
  g.quadraticCurveTo(238, 376, 256, 385)
  g.quadraticCurveTo(274, 376, 300, 392)
  g.quadraticCurveTo(256, 424, 212, 392)
  g.fill()
  g.strokeStyle = '#2d0f1e'
  g.lineWidth = 5
  g.beginPath()
  g.moveTo(214, 394)
  g.quadraticCurveTo(256, 388, 298, 394)
  g.stroke()
  // brillo labial
  g.fillStyle = 'rgba(255,214,236,0.55)'
  g.beginPath()
  g.ellipse(246, 401, 14, 4, -0.1, 0, Math.PI * 2)
  g.fill()

  // corazoncito negro + mini punto en la mejilla
  g.fillStyle = 'rgba(22,14,28,0.9)'
  heartPath(g, 112, 354, 20)
  g.fill()
  g.fillStyle = EMO_GIRL.rose
  g.beginPath()
  g.arc(402, 352, 5.5, 0, Math.PI * 2)
  g.fill()

  // sombra suave del flequillo en la frente
  const fh = g.createLinearGradient(0, 0, 0, 128)
  fh.addColorStop(0, 'rgba(30,16,38,0.56)')
  fh.addColorStop(1, 'rgba(30,16,38,0)')
  g.fillStyle = fh
  g.fillRect(0, 0, 512, 128)

  return c
}

/* ----------------------------- top gotico ------------------------------ */

function drawGirlTopFront(): HTMLCanvasElement {
  const [c, g] = makeCanvas(512)
  fabric(g, 512, 512, EMO_GIRL.hoodie, 101, { wrinkles: 10 })

  // escote / piel de cuello y clavicula
  const neck = g.createLinearGradient(0, 0, 0, 115)
  neck.addColorStop(0, EMO_GIRL.skin)
  neck.addColorStop(1, EMO_GIRL.skinShade)
  g.fillStyle = neck
  g.beginPath()
  g.ellipse(256, 10, 122, 74, 0, 0, Math.PI * 2)
  g.fill()
  // choker en el cuello pintado
  g.fillStyle = '#0c0a12'
  g.fillRect(156, 18, 200, 16)
  g.strokeStyle = '#d4d8e2'
  g.lineWidth = 4
  g.beginPath()
  g.arc(256, 38, 12, 0, Math.PI * 2)
  g.stroke()

  // cordones cruzados tipo corset en el pecho alto
  g.strokeStyle = EMO_GIRL.magenta
  g.lineWidth = 6
  g.lineCap = 'round'
  for (let i = 0; i < 3; i++) {
    const y = 78 + i * 24
    g.beginPath()
    g.moveTo(222, y)
    g.lineTo(290, y + 18)
    g.moveTo(290, y)
    g.lineTo(222, y + 18)
    g.stroke()
  }

  // corazon roto blanco con alas mini
  const cx = 256
  const cy = 236
  g.fillStyle = 'rgba(192,70,232,0.85)'
  for (const dir of [-1, 1]) {
    g.beginPath()
    g.moveTo(cx + dir * 70, cy - 8)
    g.quadraticCurveTo(cx + dir * 165, cy - 68, cx + dir * 150, cy + 4)
    g.quadraticCurveTo(cx + dir * 120, cy + 8, cx + dir * 116, cy + 32)
    g.quadraticCurveTo(cx + dir * 92, cy + 20, cx + dir * 68, cy + 34)
    g.closePath()
    g.fill()
  }
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.55)'
  g.shadowBlur = 12
  g.fillStyle = EMO_GIRL.print
  heartPath(g, cx, cy, 80)
  g.fill()
  g.restore()
  // grieta del corazon
  g.fillStyle = EMO_GIRL.hoodie
  g.beginPath()
  g.moveTo(cx - 4, cy - 68)
  g.lineTo(cx - 20, cy - 24)
  g.lineTo(cx + 6, cy - 4)
  g.lineTo(cx - 14, cy + 28)
  g.lineTo(cx - 2, cy + 62)
  g.lineTo(cx + 10, cy + 24)
  g.lineTo(cx - 8, cy + 2)
  g.lineTo(cx + 18, cy - 24)
  g.closePath()
  g.fill()

  // franja magenta + texto
  g.fillStyle = EMO_GIRL.magenta
  g.fillRect(cx - 92, cy + 86, 184, 12)
  g.fillStyle = EMO_GIRL.print
  g.font = '800 24px "Arial Black", system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('LEGAL / 666', cx, cy + 116)

  // pequeno borde de piel (crop hoodie) antes de la falda/cinturon
  const mid = g.createLinearGradient(0, 386, 0, 424)
  mid.addColorStop(0, EMO_GIRL.skinShade)
  mid.addColorStop(0.55, EMO_GIRL.skin)
  mid.addColorStop(1, '#d3b2b0')
  g.fillStyle = mid
  g.fillRect(0, 388, 512, 34)
  g.fillStyle = 'rgba(0,0,0,0.45)'
  g.fillRect(0, 382, 512, 8)

  // pretina de la falda plisada con cinturon de tachuelas y hebilla plateada
  g.fillStyle = EMO_GIRL.skirt
  g.fillRect(0, 422, 512, 90)
  g.fillStyle = '#09080f'
  g.fillRect(0, 422, 512, 32)
  // tachuelas
  g.fillStyle = '#d4d8e2'
  for (let x = 22; x < 500; x += 38) {
    if (Math.abs(x - 256) < 38) continue
    g.fillRect(x - 6, 432, 12, 12)
  }
  // hebilla
  g.strokeStyle = '#e0e4ee'
  g.lineWidth = 7
  g.strokeRect(228, 424, 56, 28)
  // pliegues sutiles de la falda
  g.strokeStyle = 'rgba(255,255,255,0.08)'
  g.lineWidth = 4
  for (let x = 32; x < 512; x += 64) {
    g.beginPath()
    g.moveTo(x, 456)
    g.lineTo(x + (x < 256 ? -10 : 10), 512)
    g.stroke()
  }
  // ribete rosa-magenta fino en el borde inferior
  g.fillStyle = EMO_GIRL.rose
  g.fillRect(0, 502, 512, 6)

  return c
}

function drawGirlTopBack(): HTMLCanvasElement {
  const [c, g] = makeCanvas(512)
  fabric(g, 512, 512, EMO_GIRL.hoodie, 113, { wrinkles: 10 })

  // capucha caida
  g.fillStyle = 'rgba(0,0,0,0.48)'
  g.beginPath()
  g.ellipse(256, 46, 162, 88, 0, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = 'rgba(192,70,232,0.45)'
  g.lineWidth = 5
  g.beginPath()
  g.ellipse(256, 52, 146, 74, 0, 0.15 * Math.PI, 0.85 * Math.PI)
  g.stroke()

  // corazon con alas + texto
  const cx = 256
  const cy = 228
  g.fillStyle = 'rgba(236,72,153,0.82)'
  for (const dir of [-1, 1]) {
    g.beginPath()
    g.moveTo(cx + dir * 56, cy - 4)
    g.quadraticCurveTo(cx + dir * 168, cy - 82, cx + dir * 158, cy + 8)
    g.quadraticCurveTo(cx + dir * 116, cy + 8, cx + dir * 112, cy + 40)
    g.quadraticCurveTo(cx + dir * 82, cy + 24, cx + dir * 58, cy + 44)
    g.closePath()
    g.fill()
  }
  g.fillStyle = EMO_GIRL.print
  heartPath(g, cx, cy, 88)
  g.fill()
  g.fillStyle = EMO_GIRL.magenta
  heartPath(g, cx, cy + 4, 44)
  g.fill()

  g.fillStyle = EMO_GIRL.print
  g.font = '900 40px "Arial Black", system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('EMO GIRL', cx, 108)
  g.fillStyle = EMO_GIRL.rose
  g.fillText('666', cx, 344)

  // crop midriff + cinturon + falda
  g.fillStyle = EMO_GIRL.skin
  g.fillRect(0, 388, 512, 34)
  g.fillStyle = 'rgba(0,0,0,0.4)'
  g.fillRect(0, 382, 512, 8)
  g.fillStyle = EMO_GIRL.skirt
  g.fillRect(0, 422, 512, 90)
  g.fillStyle = '#09080f'
  g.fillRect(0, 422, 512, 32)
  g.fillStyle = '#d4d8e2'
  for (let x = 24; x < 500; x += 40) {
    g.fillRect(x - 6, 432, 12, 12)
  }
  g.fillStyle = EMO_GIRL.rose
  g.fillRect(0, 502, 512, 6)
  return c
}

function drawGirlTopSide(seed: number): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  fabric(g, 256, 256, EMO_GIRL.hoodie, seed, { wrinkles: 8 })
  g.fillStyle = EMO_GIRL.skin
  g.fillRect(0, 194, 256, 17)
  g.fillStyle = EMO_GIRL.skirt
  g.fillRect(0, 211, 256, 45)
  g.fillStyle = '#09080f'
  g.fillRect(0, 211, 256, 16)
  g.fillStyle = EMO_GIRL.rose
  g.fillRect(0, 251, 256, 3)
  return c
}

function drawGirlTopTop(): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  fabric(g, 256, 256, EMO_GIRL.hoodie, 137, { wrinkles: 4 })
  g.fillStyle = EMO_GIRL.skin
  g.beginPath()
  g.ellipse(128, 128, 56, 78, 0, 0, Math.PI * 2)
  g.fill()
  return c
}

function drawGirlTopBottom(): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  fabric(g, 256, 256, EMO_GIRL.skirt, 141, { wrinkles: 2 })
  return c
}

/* ----------------------------- mangas ---------------------------------- */

function drawGirlSleeve(seed: number, withHand: boolean): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  const handY = Math.floor(256 * 0.74)
  fabric(g, 256, handY, EMO_GIRL.hoodie, seed, { wrinkles: 7, shade: 0.14 })

  // rayas estilo calentadores emo (negro + magenta) en la parte baja
  const stripeStart = withHand ? 24 : 112
  for (let y = stripeStart; y < handY; y += 36) {
    g.fillStyle = y % 72 === 0 ? EMO_GIRL.magenta : EMO_GIRL.rose
    g.fillRect(0, y, 256, 12)
  }

  if (withHand) {
    // mitones / rejilla sutil antes de la mano
    g.fillStyle = 'rgba(0,0,0,0.4)'
    g.fillRect(0, handY - 12, 256, 12)
    const hg = g.createLinearGradient(0, handY, 0, 256)
    hg.addColorStop(0, EMO_GIRL.skinShade)
    hg.addColorStop(0.28, EMO_GIRL.skin)
    hg.addColorStop(1, '#e1c5c2')
    g.fillStyle = hg
    g.fillRect(0, handY, 256, 256 - handY)

    // dedos con unas pintadas negro-ciruela
    g.strokeStyle = 'rgba(154,108,112,0.52)'
    g.lineWidth = 5
    for (const x of [74, 128, 182]) {
      g.beginPath()
      g.moveTo(x, handY + 24)
      g.lineTo(x, 252)
      g.stroke()
    }
    g.fillStyle = '#180d1e'
    for (const x of [42, 96, 154, 208]) {
      g.beginPath()
      g.roundRect(x - 10, 236, 20, 18, 5)
      g.fill()
    }
  } else {
    g.fillStyle = 'rgba(0,0,0,0.32)'
    g.fillRect(0, 0, 256, 18)
  }
  return c
}

function drawGirlSleeveEnd(seed: number, hand: boolean): HTMLCanvasElement {
  const [c, g] = makeCanvas(128)
  if (hand) {
    g.fillStyle = EMO_GIRL.skin
    g.fillRect(0, 0, 128, 128)
    g.strokeStyle = 'rgba(148,104,108,0.48)'
    g.lineWidth = 4
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(40, 46)
    g.quadraticCurveTo(64, 62, 88, 46)
    g.stroke()
  } else {
    fabric(g, 128, 128, EMO_GIRL.hoodie, seed, { wrinkles: 2 })
  }
  return c
}

function drawGirlBand(): HTMLCanvasElement {
  const [c, g] = makeCanvas(128)
  g.fillStyle = '#120f18'
  g.fillRect(0, 0, 128, 128)
  g.fillStyle = EMO_GIRL.magenta
  g.fillRect(0, 22, 128, 16)
  g.fillStyle = EMO_GIRL.rose
  g.fillRect(0, 88, 128, 16)
  g.fillStyle = 'rgba(255,255,255,0.28)'
  g.fillRect(0, 22, 128, 4)
  g.fillRect(0, 88, 128, 4)
  return c
}

/* ------------------------ falda, medias y botas ------------------------ */

function drawGirlLegs(seed: number, upper: boolean, front: boolean): HTMLCanvasElement {
  const [c, g] = makeCanvas(256)
  if (upper) {
    // piel con rejilla negra (fishnet tights)
    g.fillStyle = EMO_GIRL.skin
    g.fillRect(0, 0, 256, 256)
    const sg = g.createLinearGradient(0, 0, 0, 256)
    sg.addColorStop(0, 'rgba(120,80,92,0.25)')
    sg.addColorStop(1, 'rgba(60,40,60,0.18)')
    g.fillStyle = sg
    g.fillRect(0, 0, 256, 256)

    // patron rejilla
    g.strokeStyle = 'rgba(20,16,28,0.68)'
    g.lineWidth = 3
    for (let i = -256; i < 512; i += 24) {
      g.beginPath()
      g.moveTo(i, 0)
      g.lineTo(i + 256, 256)
      g.stroke()
      g.beginPath()
      g.moveTo(i, 256)
      g.lineTo(i + 256, 0)
      g.stroke()
    }

    // borde inferior de la falda plisada gotica en la parte alta del muslo
    g.fillStyle = EMO_GIRL.skirt
    g.fillRect(0, 0, 256, 124)
    g.strokeStyle = 'rgba(255,255,255,0.09)'
    g.lineWidth = 4
    for (let x = 24; x < 256; x += 48) {
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x + (x < 128 ? -6 : 6), 124)
      g.stroke()
    }
    // ribete magenta + rosa
    g.fillStyle = EMO_GIRL.magenta
    g.fillRect(0, 108, 256, 6)
    g.fillStyle = EMO_GIRL.rose
    g.fillRect(0, 118, 256, 4)

    // desgarron sutil en el muslo frontal
    if (front) {
      const r = rng(seed)
      g.strokeStyle = 'rgba(18,12,24,0.85)'
      g.lineWidth = 5
      for (let i = 0; i < 3; i++) {
        const y = 166 + i * 18 + r() * 4
        g.beginPath()
        g.moveTo(74, y)
        g.lineTo(182, y - 4)
        g.stroke()
      }
    }
    return c
  }

  // pierna baja: calcetin alto negro con rayas magenta/blancas + bota plataforma con cordones
  g.fillStyle = EMO_GIRL.skin
  g.fillRect(0, 0, 256, 56)
  // rejilla en el trocito de rodilla
  g.strokeStyle = 'rgba(20,16,28,0.65)'
  g.lineWidth = 3
  for (let i = -64; i < 320; i += 22) {
    g.beginPath()
    g.moveTo(i, 0)
    g.lineTo(i + 64, 64)
    g.stroke()
    g.beginPath()
    g.moveTo(i, 64)
    g.lineTo(i + 64, 0)
    g.stroke()
  }

  // calcetin largo
  g.fillStyle = '#15121d'
  g.fillRect(0, 44, 256, 104)
  g.fillStyle = EMO_GIRL.print
  g.fillRect(0, 56, 256, 10)
  g.fillStyle = EMO_GIRL.magenta
  g.fillRect(0, 74, 256, 10)
  g.fillStyle = EMO_GIRL.print
  g.fillRect(0, 92, 256, 10)

  // bota de combate / plataforma
  const sy = 132
  const bg = g.createLinearGradient(0, sy, 0, 256)
  bg.addColorStop(0, '#1a1622')
  bg.addColorStop(1, '#0b090f')
  g.fillStyle = bg
  g.fillRect(0, sy, 256, 256 - sy)

  // correa con hebilla metalica
  g.fillStyle = '#09070d'
  g.fillRect(0, sy + 16, 256, 16)
  g.fillStyle = '#d4d8e2'
  g.fillRect(112, sy + 14, 32, 20)

  // cordones cruzados blancos en la cara frontal
  if (front) {
    g.strokeStyle = 'rgba(244,237,248,0.92)'
    g.lineWidth = 6
    g.lineCap = 'round'
    for (let i = 0; i < 3; i++) {
      const y = sy + 44 + i * 20
      g.beginPath()
      g.moveTo(94, y)
      g.lineTo(162, y + 8)
      g.stroke()
      g.beginPath()
      g.moveTo(162, y)
      g.lineTo(94, y + 8)
      g.stroke()
    }
  }

  // puntera + suela gruesa blanca de plataforma
  g.fillStyle = '#f2eef7'
  g.fillRect(0, 232, 256, 24)
  g.fillStyle = '#1b1624'
  g.fillRect(0, 226, 256, 6)
  g.fillStyle = 'rgba(0,0,0,0.28)'
  g.fillRect(0, 246, 256, 4)

  return c
}

/* ------------------------------- kit ----------------------------------- */

function std(map: THREE.Texture, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0, envMapIntensity: 0.35, ...opts })
}

export function createEmoGirlKit(): EmoKit {
  const faceCanvas = drawGirlFace()
  const faceUrl = faceCanvas.toDataURL('image/png')
  const faceTex = toTex(faceCanvas)

  const skinSide = toTex(drawSkin(103, EMO_GIRL.skin))
  const skinTop = toTex(drawSkin(107, EMO_GIRL.skin))

  const topFront = toTex(drawGirlTopFront())
  const topBack = toTex(drawGirlTopBack())
  const topSide = toTex(drawGirlTopSide(131))
  const topTop = toTex(drawGirlTopTop())
  const topBottom = toTex(drawGirlTopBottom())

  const sleeve = toTex(drawGirlSleeve(153, false))
  const sleeveHand = toTex(drawGirlSleeve(159, true))
  const sleeveEndSleeve = toTex(drawGirlSleeveEnd(161, false))
  const sleeveEndHand = toTex(drawGirlSleeveEnd(167, true))

  const band = toTex(drawGirlBand())
  const legUFront = toTex(drawGirlLegs(171, true, true))
  const legUPlain = toTex(drawGirlLegs(173, true, false))
  const legLFront = toTex(drawGirlLegs(179, false, true))
  const legLPlain = toTex(drawGirlLegs(183, false, false))

  const cloth = (map: THREE.Texture) =>
    new THREE.MeshStandardMaterial({ map, roughness: 0.84, metalness: 0, envMapIntensity: 0.4 })

  const headSide = std(skinSide, { roughness: 0.6, envMapIntensity: 0.5 })
  const headFront = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.55, envMapIntensity: 0.55 })

  return {
    // caras: [+x, -x, +y, -y, +z, -z]
    torso: [
      cloth(topSide),
      cloth(topSide),
      cloth(topTop),
      cloth(topBottom),
      cloth(topFront),
      cloth(topBack),
    ],
    head: [headSide, headSide, std(skinTop, { roughness: 0.6 }), std(skinSide, { roughness: 0.64 }), headFront, headSide],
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
      cloth(legUPlain),
      cloth(legUPlain),
      cloth(legUPlain),
      cloth(legUPlain),
      cloth(legUFront),
      cloth(legUPlain),
    ],
    legL: [
      cloth(legLPlain),
      cloth(legLPlain),
      cloth(legLPlain),
      cloth(legLFront),
      cloth(legLFront),
      cloth(legLPlain),
    ],
    hair: new THREE.MeshPhysicalMaterial({
      color: '#09070f',
      roughness: 0.34,
      metalness: 0,
      clearcoat: 0.55,
      clearcoatRoughness: 0.28,
      sheen: 0.65,
      sheenColor: new THREE.Color('#7a2ca8'),
      sheenRoughness: 0.5,
      envMapIntensity: 0.45,
    }),
    hairStreak: new THREE.MeshPhysicalMaterial({
      color: EMO_GIRL.magenta,
      roughness: 0.28,
      metalness: 0.12,
      clearcoat: 0.85,
      clearcoatRoughness: 0.22,
      emissive: '#581270',
      emissiveIntensity: 0.38,
      envMapIntensity: 1.25,
    }),
    hoodie: new THREE.MeshPhysicalMaterial({
      color: EMO_GIRL.hoodie,
      roughness: 0.7,
      metalness: 0,
      sheen: 0.72,
      sheenColor: new THREE.Color('#522a66'),
      sheenRoughness: 0.58,
      envMapIntensity: 0.6,
    }),
    dark: new THREE.MeshStandardMaterial({ color: '#0a0810', roughness: 0.78, envMapIntensity: 0.3 }),
    metal: new THREE.MeshStandardMaterial({ color: '#e2e5ee', roughness: 0.18, metalness: 1, envMapIntensity: 1.7 }),
    sole: new THREE.MeshStandardMaterial({ color: '#f4eff8', roughness: 0.52, envMapIntensity: 0.5 }),
    band: new THREE.MeshStandardMaterial({ map: band, roughness: 0.68, envMapIntensity: 0.48 }),
    faceUrl,
  }
}
