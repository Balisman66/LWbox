/**
 * Normaliza y repara skins PNG de Minecraft (64x64 modernas o 64x32 clasicas)
 * para evitar huecos transparentes en la espalda/brazos y soportar skins slim (Alex 3px).
 */

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

// Rectangulos de las 6 partes del cuerpo base (nunca deben tener pixeles huecos/transparentes)
const BASE_BODY_RECTS: readonly Rect[] = [
  // Cabeza: top, bottom, right, front, left, back
  { x: 8, y: 0, w: 16, h: 8 },
  { x: 0, y: 8, w: 32, h: 8 },
  // Torso
  { x: 20, y: 16, w: 16, h: 4 },
  { x: 16, y: 20, w: 24, h: 12 },
  // Pierna derecha
  { x: 4, y: 16, w: 8, h: 4 },
  { x: 0, y: 20, w: 16, h: 12 },
  // Brazo derecho
  { x: 44, y: 16, w: 8, h: 4 },
  { x: 40, y: 20, w: 16, h: 12 },
  // Pierna izquierda
  { x: 20, y: 48, w: 8, h: 4 },
  { x: 16, y: 52, w: 16, h: 12 },
  // Brazo izquierdo
  { x: 36, y: 48, w: 8, h: 4 },
  { x: 32, y: 52, w: 16, h: 12 },
]

// Grupos por extremidad para calcular el color de respaldo mas fiel si faltan pixeles base
const LIMB_GROUPS: readonly {
  rects: readonly Rect[]
  fallbackFace: Rect
}[] = [
  {
    rects: [
      { x: 8, y: 0, w: 16, h: 8 },
      { x: 0, y: 8, w: 32, h: 8 },
    ],
    fallbackFace: { x: 8, y: 8, w: 8, h: 8 },
  },
  {
    rects: [
      { x: 20, y: 16, w: 16, h: 4 },
      { x: 16, y: 20, w: 24, h: 12 },
    ],
    fallbackFace: { x: 20, y: 20, w: 8, h: 12 },
  },
  {
    rects: [
      { x: 4, y: 16, w: 8, h: 4 },
      { x: 0, y: 20, w: 16, h: 12 },
    ],
    fallbackFace: { x: 4, y: 20, w: 4, h: 12 },
  },
  {
    rects: [
      { x: 44, y: 16, w: 8, h: 4 },
      { x: 40, y: 20, w: 16, h: 12 },
    ],
    fallbackFace: { x: 44, y: 20, w: 4, h: 12 },
  },
  {
    rects: [
      { x: 20, y: 48, w: 8, h: 4 },
      { x: 16, y: 52, w: 16, h: 12 },
    ],
    fallbackFace: { x: 20, y: 52, w: 4, h: 12 },
  },
  {
    rects: [
      { x: 36, y: 48, w: 8, h: 4 },
      { x: 32, y: 52, w: 16, h: 12 },
    ],
    fallbackFace: { x: 36, y: 52, w: 4, h: 12 },
  },
]

function drawMirrored(
  ctx: CanvasRenderingContext2D,
  src: HTMLImageElement | HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
) {
  ctx.save()
  ctx.translate(dx + sw, dy)
  ctx.scale(-1, 1)
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh)
  ctx.restore()
}

function isRectEmptyAlpha(data: Uint8ClampedArray, width: number, r: Rect): boolean {
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x; x < r.x + r.w; x++) {
      if (data[(y * width + x) * 4 + 3] > 20) return false
    }
  }
  return true
}

/**
 * Remapea un brazo slim (3px de ancho) al formato clasico de 4px de ancho.
 */
function expandSlimArmRegion(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, u: number, v: number) {
  ctx.clearRect(u, v, 16, 16)
  // top (3px -> 4px)
  ctx.drawImage(src, u + 4, v, 3, 4, u + 4, v, 4, 4)
  // bottom (3px -> 4px)
  ctx.drawImage(src, u + 7, v, 3, 4, u + 8, v, 4, 4)
  // right (-X) (4px)
  ctx.drawImage(src, u, v + 4, 4, 12, u, v + 4, 4, 12)
  // front (3px -> 4px)
  ctx.drawImage(src, u + 4, v + 4, 3, 12, u + 4, v + 4, 4, 12)
  // left (+X) (4px, desplazado +1)
  ctx.drawImage(src, u + 7, v + 4, 4, 12, u + 8, v + 4, 4, 12)
  // back (3px -> 4px, desplazado +1)
  ctx.drawImage(src, u + 11, v + 4, 3, 12, u + 12, v + 4, 4, 12)
}

function averageOpaqueRgb(
  data: Uint8ClampedArray,
  width: number,
  rect: Rect,
): [number, number, number] | null {
  let rSum = 0
  let gSum = 0
  let bSum = 0
  let count = 0
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      const idx = (y * width + x) * 4
      if (data[idx + 3] > 200) {
        rSum += data[idx]
        gSum += data[idx + 1]
        bSum += data[idx + 2]
        count++
      }
    }
  }
  if (count === 0) return null
  return [Math.round(rSum / count), Math.round(gSum / count), Math.round(bSum / count)]
}

/**
 * Normaliza cualquier skin (64x64 o 64x32) a un canvas 64x64 limpio,
 * convirtiendo brazos slim 3px a 4px y rellenando cualquier pixel transparente
 * de la capa base para que nunca se vea atravesada/rota por detras.
 */
export function normalizeMinecraftSkinToCanvas(
  img: HTMLImageElement | HTMLCanvasElement,
): HTMLCanvasElement {
  const w = img.width || 64
  const h = img.height || 64
  const isLegacy = w === 64 && h === 32

  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  ctx.imageSmoothingEnabled = false
  ctx.clearRect(0, 0, 64, 64)
  ctx.drawImage(img, 0, 0, w, h, 0, 0, 64, isLegacy ? 32 : 64)

  if (isLegacy) {
    // Pierna derecha -> Pierna izquierda
    drawMirrored(ctx, canvas, 4, 16, 4, 4, 20, 48)
    drawMirrored(ctx, canvas, 8, 16, 4, 4, 24, 48)
    drawMirrored(ctx, canvas, 0, 20, 4, 12, 24, 52)
    drawMirrored(ctx, canvas, 4, 20, 4, 12, 20, 52)
    drawMirrored(ctx, canvas, 8, 20, 4, 12, 16, 52)
    drawMirrored(ctx, canvas, 12, 20, 4, 12, 28, 52)

    // Brazo derecho -> Brazo izquierdo
    drawMirrored(ctx, canvas, 44, 16, 4, 4, 36, 48)
    drawMirrored(ctx, canvas, 48, 16, 4, 4, 40, 48)
    drawMirrored(ctx, canvas, 40, 20, 4, 12, 40, 52)
    drawMirrored(ctx, canvas, 44, 20, 4, 12, 36, 52)
    drawMirrored(ctx, canvas, 48, 20, 4, 12, 32, 52)
    drawMirrored(ctx, canvas, 52, 20, 4, 12, 44, 52)
  }

  // Detectar skins Alex/slim (brazos de 3px donde las ultimas 2 columnas x=54..55 y x=46..47 estan vacias)
  const imgDataCheck = ctx.getImageData(0, 0, 64, 64)
  const dCheck = imgDataCheck.data
  const rightArmSlim =
    !isRectEmptyAlpha(dCheck, 64, { x: 44, y: 20, w: 3, h: 12 }) &&
    isRectEmptyAlpha(dCheck, 64, { x: 54, y: 20, w: 2, h: 12 })
  const leftArmSlim =
    !isRectEmptyAlpha(dCheck, 64, { x: 36, y: 52, w: 3, h: 12 }) &&
    isRectEmptyAlpha(dCheck, 64, { x: 46, y: 52, w: 2, h: 12 })

  if (rightArmSlim || leftArmSlim) {
    const snap = document.createElement('canvas')
    snap.width = 64
    snap.height = 64
    const sctx = snap.getContext('2d')
    if (sctx) {
      sctx.drawImage(canvas, 0, 0)
      if (rightArmSlim) {
        expandSlimArmRegion(ctx, snap, 40, 16)
        expandSlimArmRegion(ctx, snap, 40, 32)
      }
      if (leftArmSlim) {
        expandSlimArmRegion(ctx, snap, 32, 48)
        expandSlimArmRegion(ctx, snap, 48, 48)
      }
    }
  }

  // Reparar pixeles transparentes en la capa base para evitar glitches/huecos en espalda o brazos
  const imageData = ctx.getImageData(0, 0, 64, 64)
  const data = imageData.data

  for (const limb of LIMB_GROUPS) {
    const fallback =
      averageOpaqueRgb(data, 64, limb.fallbackFace) ??
      averageOpaqueRgb(data, 64, limb.rects[1]) ??
      [18, 20, 26]

    for (const r of limb.rects) {
      for (let y = r.y; y < r.y + r.h; y++) {
        for (let x = r.x; x < r.x + r.w; x++) {
          const idx = (y * 64 + x) * 4
          if (data[idx + 3] < 245) {
            if (data[idx + 3] > 20) {
              // Mantener su RGB pero hacerlo opaco
              data[idx + 3] = 255
            } else {
              // Buscar pixel opaco vecino en la misma fila; si no, usar color promedio del miembro
              let copied = false
              for (let dist = 1; dist < r.w; dist++) {
                const lx = x - dist
                const rx = x + dist
                if (lx >= r.x) {
                  const lIdx = (y * 64 + lx) * 4
                  if (data[lIdx + 3] >= 245) {
                    data[idx] = data[lIdx]
                    data[idx + 1] = data[lIdx + 1]
                    data[idx + 2] = data[lIdx + 2]
                    data[idx + 3] = 255
                    copied = true
                    break
                  }
                }
                if (rx < r.x + r.w) {
                  const rIdx = (y * 64 + rx) * 4
                  if (data[rIdx + 3] >= 245) {
                    data[idx] = data[rIdx]
                    data[idx + 1] = data[rIdx + 1]
                    data[idx + 2] = data[rIdx + 2]
                    data[idx + 3] = 255
                    copied = true
                    break
                  }
                }
              }
              if (!copied) {
                data[idx] = fallback[0]
                data[idx + 1] = fallback[1]
                data[idx + 2] = fallback[2]
                data[idx + 3] = 255
              }
            }
          }
        }
      }
    }
  }

  // Asegurar que la capa exterior use alpha cutout limpio (evita halos semitransparentes)
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const inBase = BASE_BODY_RECTS.some(
        (r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h,
      )
      if (inBase) continue
      const idx = (y * 64 + x) * 4
      if (data[idx + 3] < 128) {
        data[idx + 3] = 0
      } else {
        data[idx + 3] = 255
      }
    }
  }

  ctx.putImageData(imageData, 0, 0)
  return canvas
}
