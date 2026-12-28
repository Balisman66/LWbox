'use client'

import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { db } from './client'
import { handleFirestoreError, OperationType } from './errors'

export const MINECRAFT_SKINS_COLLECTION = 'minecraftSkins'
export const MAX_SKIN_DATA_URL_LENGTH = 32768
const MAX_RAW_FILE_BYTES = 1024 * 1024
const UID_PATTERN = /^[a-zA-Z0-9_\-]+$/
const PNG_DATA_URL_PATTERN = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/

export interface MinecraftSkinRecord {
  uid: string
  skinDataUrl: string
  fileName: string
}

export interface NormalizedMinecraftSkin {
  dataUrl: string
  fileName: string
  portraitUrl: string
}

function assertValidUid(uid: string) {
  if (!uid || uid.length > 128 || !UID_PATTERN.test(uid)) {
    throw new Error('ID de usuario inválido.')
  }
}

function sanitizeFileName(raw: string): string {
  const base = (raw || 'minecraft-skin.png')
    .replace(/\.[^.]+$/, '')
    .replace(/[^\w\-. ]+/g, '_')
    .trim()
    .slice(0, 72)
  const name = base ? `${base}.png` : 'minecraft-skin.png'
  return name.slice(0, 80)
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('No se pudo leer la imagen PNG seleccionada.'))
    img.src = src
  })
}

/**
 * Copia una region espejada horizontalmente (para convertir skins clasicas 64x32 a 64x64).
 */
function drawMirrored(
  ctx: CanvasRenderingContext2D,
  src: HTMLImageElement,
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

/**
 * Valida una skin PNG original de Minecraft (64x64 moderna o 64x32 clasica),
 * la normaliza a 64x64 PNG y genera su retrato frontal estilo pixel-art.
 */
export async function validateAndNormalizeMinecraftSkinFile(
  file: File,
): Promise<NormalizedMinecraftSkin> {
  const lowerName = file.name.toLowerCase()
  const isPng = file.type === 'image/png' || lowerName.endsWith('.png')
  if (!isPng) {
    throw new Error('El archivo debe ser una skin en formato PNG (.png).')
  }
  if (file.size <= 0 || file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('La skin debe pesar menos de 1 MB.')
  }

  const objectUrl = URL.createObjectURL(file)
  let img: HTMLImageElement
  try {
    img = await loadHtmlImage(objectUrl)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }

  const isModern = img.width === 64 && img.height === 64
  const isLegacy = img.width === 64 && img.height === 32
  if (!isModern && !isLegacy) {
    throw new Error(
      `Dimensiones inválidas (${img.width}×${img.height}). Usa una skin de Minecraft de 64×64 o 64×32 px.`,
    )
  }

  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo para procesar la skin.')
  }
  ctx.imageSmoothingEnabled = false
  ctx.clearRect(0, 0, 64, 64)
  ctx.drawImage(img, 0, 0, img.width, img.height, 0, 0, img.width, img.height)

  if (isLegacy) {
    // Pierna derecha (0..16, 16..32) -> Pierna izquierda (16..32, 48..64)
    drawMirrored(ctx, img, 4, 16, 4, 4, 20, 48) // top
    drawMirrored(ctx, img, 8, 16, 4, 4, 24, 48) // bottom
    drawMirrored(ctx, img, 0, 20, 4, 12, 24, 52) // outer
    drawMirrored(ctx, img, 4, 20, 4, 12, 20, 52) // front
    drawMirrored(ctx, img, 8, 20, 4, 12, 16, 52) // inner
    drawMirrored(ctx, img, 12, 20, 4, 12, 28, 52) // back

    // Brazo derecho (40..56, 16..32) -> Brazo izquierdo (32..48, 48..64)
    drawMirrored(ctx, img, 44, 16, 4, 4, 36, 48) // top
    drawMirrored(ctx, img, 48, 16, 4, 4, 40, 48) // bottom
    drawMirrored(ctx, img, 40, 20, 4, 12, 40, 52) // outer
    drawMirrored(ctx, img, 44, 20, 4, 12, 36, 52) // front
    drawMirrored(ctx, img, 48, 20, 4, 12, 32, 52) // inner
    drawMirrored(ctx, img, 52, 20, 4, 12, 44, 52) // back
  }

  const dataUrl = canvas.toDataURL('image/png')
  if (!PNG_DATA_URL_PATTERN.test(dataUrl) || dataUrl.length > MAX_SKIN_DATA_URL_LENGTH) {
    throw new Error('La skin procesada es demasiado grande para guardarse en Firebase.')
  }

  const portraitUrl = await renderMinecraftPortraitDataUrl(dataUrl)
  return {
    dataUrl,
    fileName: sanitizeFileName(file.name),
    portraitUrl,
  }
}

/**
 * Renderiza el retrato frontal 2D nitido a partir de una skin 64x64 de Minecraft.
 */
export async function renderMinecraftPortraitDataUrl(skinUrl: string): Promise<string> {
  const img = await loadHtmlImage(skinUrl)

  const mini = document.createElement('canvas')
  mini.width = 16
  mini.height = 32
  const mctx = mini.getContext('2d')
  if (!mctx) return skinUrl
  mctx.imageSmoothingEnabled = false
  mctx.clearRect(0, 0, 16, 32)

  // Cabeza + sombrero
  mctx.drawImage(img, 8, 8, 8, 8, 4, 0, 8, 8)
  mctx.drawImage(img, 40, 8, 8, 8, 4, 0, 8, 8)
  // Torso + chaqueta
  mctx.drawImage(img, 20, 20, 8, 12, 4, 8, 8, 12)
  mctx.drawImage(img, 20, 36, 8, 12, 4, 8, 8, 12)
  // Brazo derecho (izquierda de pantalla) + manga
  mctx.drawImage(img, 44, 20, 4, 12, 0, 8, 4, 12)
  mctx.drawImage(img, 44, 36, 4, 12, 0, 8, 4, 12)
  // Brazo izquierdo (derecha de pantalla) + manga
  mctx.drawImage(img, 36, 52, 4, 12, 12, 8, 4, 12)
  mctx.drawImage(img, 52, 52, 4, 12, 12, 8, 4, 12)
  // Pierna derecha + pantalon
  mctx.drawImage(img, 4, 20, 4, 12, 4, 20, 4, 12)
  mctx.drawImage(img, 4, 36, 4, 12, 4, 20, 4, 12)
  // Pierna izquierda + pantalon
  mctx.drawImage(img, 20, 52, 4, 12, 8, 20, 4, 12)
  mctx.drawImage(img, 4, 52, 4, 12, 8, 20, 4, 12)

  // Lienzo final con margen superior e inferior para que encaje perfecto en la tarjeta
  const out = document.createElement('canvas')
  out.width = 256
  out.height = 320
  const octx = out.getContext('2d')
  if (!octx) return skinUrl
  octx.imageSmoothingEnabled = false
  octx.clearRect(0, 0, out.width, out.height)
  const scale = 9
  const drawW = 16 * scale
  const drawH = 32 * scale
  const dx = Math.round((out.width - drawW) / 2)
  const dy = out.height - drawH - 12
  octx.drawImage(mini, 0, 0, 16, 32, dx, dy, drawW, drawH)

  return out.toDataURL('image/png')
}

export async function loadMinecraftSkin(uid: string): Promise<MinecraftSkinRecord | null> {
  assertValidUid(uid)
  const path = `${MINECRAFT_SKINS_COLLECTION}/${uid}`
  const ref = doc(db, MINECRAFT_SKINS_COLLECTION, uid)

  let snap
  try {
    snap = await getDoc(ref)
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path)
  }

  if (!snap.exists()) return null
  const d = snap.data()
  if (
    typeof d.skinDataUrl !== 'string' ||
    !PNG_DATA_URL_PATTERN.test(d.skinDataUrl) ||
    d.skinDataUrl.length > MAX_SKIN_DATA_URL_LENGTH
  ) {
    return null
  }
  return {
    uid,
    skinDataUrl: d.skinDataUrl,
    fileName: typeof d.fileName === 'string' && d.fileName.length > 0 ? d.fileName : 'minecraft-skin.png',
  }
}

/**
 * Reemplaza la skin anterior en Firebase: si existe un documento previo,
 * lo elimina primero y luego guarda la nueva skin del usuario.
 */
export async function replaceMinecraftSkin(
  user: User,
  skinDataUrl: string,
  fileName: string,
): Promise<void> {
  if (!user.emailVerified) {
    throw new Error('Inicia sesión con tu cuenta de Google verificada para guardar la skin.')
  }
  const uid = user.uid
  assertValidUid(uid)

  if (
    !PNG_DATA_URL_PATTERN.test(skinDataUrl) ||
    skinDataUrl.length < 30 ||
    skinDataUrl.length > MAX_SKIN_DATA_URL_LENGTH
  ) {
    throw new Error('La skin PNG no es válida o excede el tamaño permitido.')
  }

  const safeName = sanitizeFileName(fileName)
  const path = `${MINECRAFT_SKINS_COLLECTION}/${uid}`
  const ref = doc(db, MINECRAFT_SKINS_COLLECTION, uid)

  let existingSnap
  try {
    existingSnap = await getDoc(ref)
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path)
  }

  if (existingSnap.exists()) {
    try {
      await deleteDoc(ref)
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path)
    }
  }

  try {
    await setDoc(ref, {
      uid,
      skinDataUrl,
      fileName: safeName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path)
  }
}

export async function deleteMinecraftSkin(user: User): Promise<void> {
  if (!user.emailVerified) {
    throw new Error('Inicia sesión con tu cuenta de Google verificada para borrar la skin.')
  }
  const uid = user.uid
  assertValidUid(uid)
  const path = `${MINECRAFT_SKINS_COLLECTION}/${uid}`
  const ref = doc(db, MINECRAFT_SKINS_COLLECTION, uid)

  try {
    await deleteDoc(ref)
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path)
  }
}
