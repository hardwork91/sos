// Dibujo del instrumento central (Canvas 2D). Ver ESPECIFICACIONES §7 y §8.6.
// Concentra el lenguaje HUD: dial del espectro, medidores segmentados, cifra grande,
// líneas biseladas y micro-tipografía de relleno. No revela el TIPO de canal (oído).

import { STATE } from './constants.js'

const C = {
  amber: '#ff8a18',
  amberHi: '#ffb300',
  amberDim: '#8a5a1e',
  amberMid: '#c9863a',
  red: '#ff2d1f',
  redDim: '#8a1a12',
  cyan: '#37e0d8',
  yellow: '#ffe23a',
  bg: '#050607',
}

function cutPath(ctx, x, y, w, h, cut) {
  ctx.beginPath()
  ctx.moveTo(x + cut, y)
  ctx.lineTo(x + w, y)
  ctx.lineTo(x + w, y + h - cut)
  ctx.lineTo(x + w - cut, y + h)
  ctx.lineTo(x, y + h)
  ctx.lineTo(x, y + cut)
  ctx.closePath()
}

function frame(ctx, x, y, w, h, color, cut = 8, lw = 1) {
  cutPath(ctx, x, y, w, h, cut)
  ctx.lineWidth = lw
  ctx.strokeStyle = color
  ctx.stroke()
}

function glowText(ctx, text, x, y, size, color, align = 'left', weight = '700', spacing = 0) {
  ctx.font = `${weight} ${size}px 'DejaVu Sans Mono','Consolas',monospace`
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  ctx.shadowColor = color
  ctx.shadowBlur = size * 0.35
  ctx.fillStyle = color
  if (spacing > 0 && align === 'left') {
    let cx = x
    for (const ch of text) {
      ctx.fillText(ch, cx, y)
      cx += ctx.measureText(ch).width + spacing
    }
  } else {
    ctx.fillText(text, x, y)
  }
  ctx.shadowBlur = 0
}

// Medidor de barra vertical segmentado (referencia "92%").
function vMeter(ctx, x, y, w, h, value, color, label) {
  frame(ctx, x, y, w, h, C.amberDim, 6, 1)
  const inner = 4
  const bx = x + inner
  const by = y + inner
  const bw = w - inner * 2
  const bh = h - inner * 2
  const segs = 14
  const gap = 2
  const segH = (bh - gap * (segs - 1)) / segs
  const lit = Math.round(value * segs)
  for (let i = 0; i < segs; i++) {
    const sy = by + bh - (i + 1) * segH - i * gap
    const on = i < lit
    ctx.globalAlpha = on ? 1 : 0.14
    ctx.fillStyle = color
    if (on) {
      ctx.shadowColor = color
      ctx.shadowBlur = 6
    }
    ctx.fillRect(bx, sy, bw, segH)
    ctx.shadowBlur = 0
    ctx.globalAlpha = 1
  }
  if (label) glowText(ctx, label, x + w / 2, y + h + 12, Math.min(11, w * 0.5), C.amberMid, 'center', '700', 1)
}

export function drawScanner(ctx, game, w, h, t = 0) {
  ctx.clearRect(0, 0, w, h)

  const P = Math.max(8, w * 0.012)
  frame(ctx, P * 0.5, P * 0.5, w - P, h - P, C.amber, 12, 1.4)

  // ---- Cabecera --------------------------------------------------------------
  const headY = P * 0.5 + Math.max(16, h * 0.06)
  glowText(ctx, 'SPEKTRAL // SCANNER', P + 6, headY, Math.max(11, h * 0.032), C.amberHi, 'left', '800', 2)
  const r0 = (Math.floor(t / 200) % 9999).toString().padStart(4, '0')
  glowText(
    ctx,
    `CH ${game.spectrumSize}-JJ   X0020 ${r0}`,
    w - P - 6,
    headY,
    Math.max(8, h * 0.02),
    C.amberMid,
    'right',
    '600',
    1,
  )
  ctx.strokeStyle = C.amberDim
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(P + 6, headY + 6)
  ctx.lineTo(w - P - 6, headY + 6)
  ctx.stroke()

  // ---- Regiones --------------------------------------------------------------
  const top = headY + 16
  const bottom = h - P - Math.max(18, h * 0.07)
  const leftW = Math.max(40, w * 0.09)
  const rightW = Math.max(40, w * 0.14)
  const midX = P + leftW + 14
  const midW = w - P - rightW - 14 - midX

  // ---- Medidor CLARITY (izquierda) con cifra grande --------------------------
  const clarity = game.clarity || 0
  vMeter(ctx, P + 6, top, leftW - 6, bottom - top - 22, clarity, C.amber, 'CLARITY')
  const pct = Math.round(clarity * 100)
  glowText(
    ctx,
    `${pct}%`,
    P + 6 + (leftW - 6) / 2,
    bottom + 2,
    Math.max(16, h * 0.05),
    clarity >= game.clarityThreshold ? C.amberHi : C.amber,
    'center',
    '800',
    0,
  )

  // ---- Medidores NOISE + TIME (derecha) --------------------------------------
  const rx = w - P - rightW
  const halfH = (bottom - top - 22) / 2 - 8
  vMeter(ctx, rx, top, rightW / 2 - 6, halfH, game.noiseFloor / 0.5, C.red, 'NOISE')
  const timeFrac = game.responseSeconds > 0 ? game.timeLeft / game.responseSeconds : 0
  vMeter(ctx, rx + rightW / 2 + 2, top, rightW / 2 - 6, halfH, timeFrac, timeFrac < 0.25 ? C.red : C.cyan, 'TIME')
  glowText(
    ctx,
    `${Math.ceil(game.timeLeft)}s`,
    rx + rightW / 2 + 2 + (rightW / 2 - 6) / 2,
    top + halfH + 30,
    Math.max(12, h * 0.03),
    timeFrac < 0.25 ? C.red : C.cyan,
    'center',
    '800',
    0,
  )
  // Medidor de ENGANCHE (lock) bajo el noise
  const lockFrac = game.lockSeconds > 0 ? game.lockProgress / game.lockSeconds : 0
  vMeter(ctx, rx, top + halfH + 40, rightW / 2 - 6, halfH - 10, lockFrac, C.yellow, 'LOCK')

  // ---- Dial del espectro (centro) --------------------------------------------
  const bandH = Math.max(46, (bottom - top) * 0.42)
  const bandY = top + (game.state === STATE.FINE ? 6 : (bottom - top - bandH) / 2 - 10)
  frame(ctx, midX, bandY, midW, bandH, C.amber, 8, 1.2)
  glowText(ctx, 'SPECTRUM', midX + 8, bandY - 6, Math.max(9, h * 0.022), C.amberMid, 'left', '700', 1)

  // marcas
  const innerX = midX + 10
  const innerW = midW - 20
  ctx.strokeStyle = C.amberDim
  ctx.lineWidth = 1
  for (let i = 0; i <= 20; i++) {
    const x = innerX + (innerW * i) / 20
    const tall = i % 5 === 0
    ctx.globalAlpha = tall ? 0.7 : 0.35
    ctx.beginPath()
    ctx.moveTo(x, bandY + bandH - 8)
    ctx.lineTo(x, bandY + bandH - (tall ? 20 : 14))
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  const posToX = (pos) => innerX + (innerW * pos) / (game.spectrumSize - 1)
  const dotY = bandY + bandH * 0.42

  // dots de canal (no se revela el tipo)
  const monIdx = game.state === STATE.SCAN ? game.channelUnderNeedle() : -1
  for (let i = 0; i < game.channels.length; i++) {
    const c = game.channels[i]
    const x = posToX(c.pos)
    const isSel = game.selected === i
    const isMon = monIdx === i
    if (c.on) {
      ctx.fillStyle = C.amberHi
      ctx.shadowColor = C.amberHi
      ctx.shadowBlur = 10
      ctx.beginPath()
      ctx.arc(x, dotY, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowBlur = 0
    } else {
      ctx.strokeStyle = isMon || isSel ? C.cyan : C.amberDim
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(x, dotY, isMon ? 6 : 4, 0, Math.PI * 2)
      ctx.stroke()
    }
    if (isMon || isSel) {
      ctx.strokeStyle = C.cyan
      ctx.globalAlpha = 0.5
      ctx.beginPath()
      ctx.arc(x, dotY, 10 + Math.sin(t / 200) * 2, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 1
    }
  }

  // aguja
  const nx = posToX(game.needlePos)
  ctx.strokeStyle = C.cyan
  ctx.shadowColor = C.cyan
  ctx.shadowBlur = 8
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(nx, bandY + 6)
  ctx.lineTo(nx, bandY + bandH - 6)
  ctx.stroke()
  ctx.shadowBlur = 0
  // marcador triangular
  ctx.fillStyle = C.cyan
  ctx.beginPath()
  ctx.moveTo(nx - 6, bandY + 2)
  ctx.lineTo(nx + 6, bandY + 2)
  ctx.lineTo(nx, bandY + 12)
  ctx.closePath()
  ctx.fill()

  // ---- Sub-rango de sintonía fina (medidor de nitidez) -----------------------
  if (game.state === STATE.FINE && game.selected >= 0) {
    const c = game.channels[game.selected]
    const fy = bandY + bandH + 22
    const fh = bottom - fy - 6
    if (fh > 30) {
      frame(ctx, midX, fy, midW, fh, C.cyan, 8, 1.2)
      glowText(ctx, 'FINE TUNE // NITIDEZ', midX + 8, fy - 6, Math.max(9, h * 0.022), C.cyan, 'left', '700', 1)
      const fx = midX + 10
      const fw = midW - 20
      // curva de calidad a lo largo del rango
      ctx.beginPath()
      const N = 80
      for (let i = 0; i <= N; i++) {
        const f = i / N
        const q = game.tuneQuality(f, c.sweet)
        const px = fx + fw * f
        const py = fy + fh - 8 - q * (fh - 24)
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.strokeStyle = C.cyan
      ctx.globalAlpha = 0.5
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.globalAlpha = 1
      // posición actual
      const cxp = fx + fw * game.fineValue
      const q = game.tuneQuality(game.fineValue, c.sweet)
      ctx.strokeStyle = q > 0.85 ? C.yellow : C.amberHi
      ctx.shadowColor = ctx.strokeStyle
      ctx.shadowBlur = 10
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(cxp, fy + 6)
      ctx.lineTo(cxp, fy + fh - 6)
      ctx.stroke()
      ctx.shadowBlur = 0
      glowText(
        ctx,
        `${Math.round(q * 100)}%`,
        midX + midW - 8,
        fy + fh - 8,
        Math.max(14, h * 0.04),
        q > 0.85 ? C.yellow : C.amberHi,
        'right',
        '800',
        0,
      )
    }
  }

  // ---- Pie: micro-tipografía de relleno + mini espectrograma ------------------
  const footY = h - P - 8
  glowText(
    ctx,
    `LEVELS  ON:${game.channels.filter((c) => c.on).length}  SIG:${game.totalSignal()}  RND:${String(
      game.round,
    ).padStart(3, '0')}`,
    P + 6,
    footY,
    Math.max(8, h * 0.02),
    C.amberMid,
    'left',
    '600',
    1,
  )
  // mini espectrograma decorativo
  const sgX = w - P - 120
  for (let i = 0; i < 22; i++) {
    const bh2 = 3 + ((Math.sin(i * 1.3 + t / 300) + 1) / 2) * 14 * (0.3 + clarity)
    ctx.fillStyle = C.amberDim
    ctx.globalAlpha = 0.7
    ctx.fillRect(sgX + i * 5, footY - bh2, 3, bh2)
  }
  ctx.globalAlpha = 1
}
