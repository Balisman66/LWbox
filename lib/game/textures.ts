import * as THREE from 'three'
import { createEmoKit, type EmoKit } from './emo'
import { createEmoGirlKit } from './emoGirl'

export interface TextureBundle {
  studs: THREE.Texture
  spawn: THREE.Texture
  checkpoint: THREE.Texture
  face: THREE.Texture
  faceUrl: string
  robux: THREE.Texture
  emo: EmoKit
  emoGirl: EmoKit
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  return [canvas, canvas.getContext('2d') as CanvasRenderingContext2D]
}

function toTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function loadTexture(url: string): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function drawSpawn(): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(256)
  g.fillStyle = '#3d4756'
  g.fillRect(0, 0, 256, 256)
  g.strokeStyle = '#f2f6fa'
  g.lineWidth = 12
  g.beginPath()
  g.arc(128, 112, 74, 0, Math.PI * 2)
  g.stroke()
  g.strokeStyle = '#ffcc33'
  g.lineWidth = 10
  g.beginPath()
  g.arc(128, 112, 46, -Math.PI * 0.35, Math.PI * 0.9)
  g.stroke()
  g.fillStyle = '#f2f6fa'
  g.font = '900 40px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('SPAWN', 128, 214)
  return canvas
}

function drawCheckpoint(): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(256)
  g.fillStyle = '#2e8be6'
  g.fillRect(0, 0, 256, 256)
  g.strokeStyle = '#f2f6fa'
  g.lineWidth = 12
  g.beginPath()
  g.arc(128, 128, 96, 0, Math.PI * 2)
  g.stroke()
  g.lineJoin = 'round'
  g.lineWidth = 16
  for (const dy of [0, 44]) {
    g.beginPath()
    g.moveTo(80, 132 + dy)
    g.lineTo(128, 84 + dy)
    g.lineTo(176, 132 + dy)
    g.stroke()
  }
  return canvas
}

// Texturas reales del cliente de Roblox (dump "game3D") servidas desde /public/roblox:
// cara clasica, relieve de studs y moneda Robux. El resto (spawn/checkpoint) es propio.
export function createTextureBundle(): TextureBundle {
  const studs = loadTexture('/roblox/studs.png')
  studs.wrapS = THREE.RepeatWrapping
  studs.wrapT = THREE.RepeatWrapping
  const emo = createEmoKit()
  const emoGirl = createEmoGirlKit()
  return {
    studs,
    spawn: toTexture(drawSpawn()),
    checkpoint: toTexture(drawCheckpoint()),
    face: loadTexture('/roblox/face.png'),
    faceUrl: emo.faceUrl,
    robux: loadTexture('/roblox/robux.png'),
    emo,
    emoGirl,
  }
}
