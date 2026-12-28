'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { PLAYER_HALF, type GameEngine } from '@/lib/game/engine'

/**
 * Insignia azul de verificado estilo Roblox para el Admin.
 */
export function VerifiedBadge({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      role="img"
      aria-label="Admin verificado"
    >
      <circle cx="12" cy="12" r="10.5" fill="#1D9BF0" />
      <path
        d="M9.9 15.8 6.4 12.3l1.4-1.4 2.1 2.1 6.3-6.3 1.4 1.4-7.7 7.7z"
        fill="#FFFFFF"
      />
    </svg>
  )
}

function drawRobloxVerifiedBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  ctx.save()
  // Soft dark rim so the blue icon pops against bright skies
  ctx.beginPath()
  ctx.arc(cx, cy, radius + 2.5, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)'
  ctx.fill()

  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fillStyle = '#1D9BF0'
  ctx.fill()

  ctx.strokeStyle = '#FFFFFF'
  ctx.lineWidth = Math.max(4, radius * 0.28)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(cx - radius * 0.42, cy + radius * 0.04)
  ctx.lineTo(cx - radius * 0.1, cy + radius * 0.36)
  ctx.lineTo(cx + radius * 0.46, cy - radius * 0.3)
  ctx.stroke()
  ctx.restore()
}

function makeOverheadTexture(name: string, isAdmin: boolean, level = 1): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 176
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const label = name.trim().slice(0, 20) || 'LegalPlayer'

    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.lineJoin = 'round'
    ctx.miterLimit = 2

    // Main Roblox-style username font
    ctx.font = '800 58px "Nunito", "Fredoka", "Segoe UI", system-ui, sans-serif'
    const textW = ctx.measureText(label).width
    const badgeR = 23
    const badgeGap = isAdmin ? 16 : 0
    const badgeTotal = isAdmin ? badgeR * 2 + badgeGap : 0
    const totalW = textW + badgeTotal
    const startX = (canvas.width - totalW) / 2
    const nameY = 68

    // Dark soft shadow + crisp outline (typical Roblox overhead text without box)
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
    ctx.shadowBlur = 10
    ctx.shadowOffsetY = 3
    ctx.strokeStyle = 'rgba(15, 22, 34, 0.92)'
    ctx.lineWidth = 10
    ctx.strokeText(label, startX, nameY)
    ctx.restore()

    ctx.fillStyle = '#FFFFFF'
    ctx.fillText(label, startX, nameY)

    if (isAdmin) {
      drawRobloxVerifiedBadge(ctx, startX + textW + badgeGap + badgeR, nameY - 2, badgeR)
    }

    // Subtle Roblox-style role + level subtitle underneath
    ctx.font = '800 32px "Nunito", "Fredoka", "Segoe UI", system-ui, sans-serif'
    ctx.textAlign = 'center'
    const safeLv = Math.max(1, Math.floor(level))
    const roleText = isAdmin ? `Admin · Lv. ${safeLv}` : `Lv. ${safeLv}`
    const roleY = 128
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
    ctx.shadowBlur = 8
    ctx.shadowOffsetY = 2
    ctx.strokeStyle = 'rgba(12, 22, 38, 0.92)'
    ctx.lineWidth = 8
    ctx.strokeText(roleText, canvas.width / 2, roleY)
    ctx.restore()

    ctx.fillStyle = isAdmin ? '#5CC2FF' : '#FDE047'
    ctx.fillText(roleText, canvas.width / 2, roleY)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 3): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate
    } else {
      if (current) lines.push(current)
      current = word
      if (lines.length === maxLines - 1) break
    }
  }
  if (current) {
    let tail = current
    while (ctx.measureText(tail).width > maxWidth && tail.length > 3) {
      tail = `${tail.slice(0, -2)}…`
    }
    lines.push(tail)
  }
  return lines.slice(0, maxLines)
}

function makeChatBubbleTexture(rawText: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 280
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const text = rawText.trim().slice(0, 140)
    ctx.font = '700 40px "Nunito", "Fredoka", "Segoe UI", system-ui, sans-serif'
    const lines = wrapLines(ctx, text, 620, 3)

    const lineH = 50
    const padX = 36
    const padY = 24
    const maxLineW = lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 80)
    const boxW = Math.min(720, Math.max(180, maxLineW + padX * 2))
    const boxH = Math.max(90, lines.length * lineH + padY * 2)
    const x = (canvas.width - boxW) / 2
    const y = canvas.height - 34 - boxH
    const r = 34

    // White rounded Roblox-style speech bubble with downward tail & soft shadow
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.32)'
    ctx.shadowBlur = 16
    ctx.shadowOffsetY = 6
    ctx.fillStyle = 'rgba(255, 255, 255, 0.97)'
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)'
    ctx.lineWidth = 4

    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + boxW - r, y)
    ctx.quadraticCurveTo(x + boxW, y, x + boxW, y + r)
    ctx.lineTo(x + boxW, y + boxH - r)
    ctx.quadraticCurveTo(x + boxW, y + boxH, x + boxW - r, y + boxH)
    // Tail on bottom center
    ctx.lineTo(canvas.width / 2 + 20, y + boxH)
    ctx.lineTo(canvas.width / 2, y + boxH + 22)
    ctx.lineTo(canvas.width / 2 - 20, y + boxH)
    ctx.lineTo(x + r, y + boxH)
    ctx.quadraticCurveTo(x, y + boxH, x, y + boxH - r)
    ctx.lineTo(x, y + r)
    ctx.quadraticCurveTo(x, y, x + r, y)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.restore()

    ctx.fillStyle = '#111827'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const startY = y + boxH / 2 - ((lines.length - 1) * lineH) / 2
    lines.forEach((line, idx) => {
      ctx.fillText(line, canvas.width / 2, startY + idx * lineH)
    })
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/**
 * Burbuja flotante de chat estilo Roblox sobre la cabeza del personaje.
 */
export function ChatBubble({ text, y = 8.1 }: { text: string; y?: number }) {
  const texture = useMemo(() => makeChatBubbleTexture(text), [text])

  useEffect(() => {
    return () => {
      texture.dispose()
    }
  }, [texture])

  return (
    <sprite position={[0, y, 0]} scale={[7.4, 2.7, 1]}>
      <spriteMaterial map={texture} transparent depthWrite={false} depthTest={false} sizeAttenuation />
    </sprite>
  )
}

/**
 * Etiqueta flotante estilo Roblox sobre la cabeza del personaje.
 */
export function OverheadTag({
  name,
  isAdmin = false,
  level = 1,
  chatText,
  y = 6.35,
}: {
  name: string
  isAdmin?: boolean
  level?: number
  chatText?: string
  y?: number
}) {
  const texture = useMemo(() => makeOverheadTexture(name, isAdmin, level), [name, isAdmin, level])

  useEffect(() => {
    return () => {
      texture.dispose()
    }
  }, [texture])

  return (
    <>
      <sprite position={[0, y, 0]} scale={[7.2, 1.65, 1]}>
        <spriteMaterial map={texture} transparent depthWrite={false} depthTest={false} sizeAttenuation />
      </sprite>
      {chatText && <ChatBubble text={chatText} y={y + 1.85} />}
    </>
  )
}

/**
 * Etiqueta sobre la cabeza del jugador local (oculta en primera persona).
 */
export function LocalOverheadTag({
  engine,
  name,
  isAdmin,
  level = 1,
  chatText,
}: {
  engine: GameEngine
  name: string
  isAdmin: boolean
  level?: number
  chatText?: string
}) {
  const ref = useRef<THREE.Group>(null)

  useFrame(() => {
    const g = ref.current
    if (!g) return
    g.visible = engine.started && !engine.firstPerson && !engine.detached
    g.position.set(engine.pos.x, engine.pos.y - PLAYER_HALF.y, engine.pos.z)
  })

  return (
    <group ref={ref} visible={false}>
      <OverheadTag name={name} isAdmin={isAdmin} level={level} chatText={chatText} y={6.35} />
    </group>
  )
}
