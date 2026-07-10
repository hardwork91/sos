import { useEffect, useRef } from 'react'
import { drawScanner } from '../game/render.js'
import { STATE } from '../game/constants.js'

// Canvas del instrumento central. Se dibuja a 60 fps vía registerDraw.
// Gestiona entrada por puntero/táctil sobre la barra del espectro.
export default function Scanner({ registerDraw, gameRef, onSetNeedle, onPrimary, onAdjustFine }) {
  const canvasRef = useRef(null)
  const wrapRef = useRef(null)
  const dragRef = useRef(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    const ctx = canvas.getContext('2d')
    let cssW = 0
    let cssH = 0

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      cssW = Math.max(1, rect.width)
      cssH = Math.max(1, rect.height)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(cssW * dpr)
      canvas.height = Math.round(cssH * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)

    registerDraw((game) => {
      if (cssW <= 1) return
      drawScanner(ctx, game, cssW, cssH, performance.now())
    })

    return () => ro.disconnect()
  }, [registerDraw])

  // ---- Entrada por puntero -------------------------------------------------------
  // Mapea la X del puntero a una posición del espectro (aprox. según el ancho del dial).
  // Márgenes coherentes con la franja del dial dibujada en render.js (leftW ~0.09, rightW ~0.14).
  const DIAL_L = 0.12
  const DIAL_W = 0.72
  const pointerToPos = (clientX) => {
    const game = gameRef.current
    const rect = canvasRef.current.getBoundingClientRect()
    const rel = (clientX - rect.left - rect.width * DIAL_L) / (rect.width * DIAL_W)
    return Math.max(0, Math.min(1, rel)) * (game.spectrumSize - 1)
  }

  const onPointerDown = (e) => {
    const game = gameRef.current
    canvasRef.current.setPointerCapture?.(e.pointerId)
    if (game.state === STATE.SCAN) {
      dragRef.current = true
      onSetNeedle(pointerToPos(e.clientX))
    } else if (game.state === STATE.FINE) {
      // en fine, arrastrar horizontal ajusta el valor fino
      dragRef.current = 'fine'
      const rect = canvasRef.current.getBoundingClientRect()
      const rel = (e.clientX - rect.left - rect.width * DIAL_L) / (rect.width * DIAL_W)
      game.setFine(Math.max(0, Math.min(1, rel)))
    }
  }
  const onPointerMove = (e) => {
    if (!dragRef.current) return
    const game = gameRef.current
    if (dragRef.current === 'fine' && game.state === STATE.FINE) {
      const rect = canvasRef.current.getBoundingClientRect()
      const rel = (e.clientX - rect.left - rect.width * DIAL_L) / (rect.width * DIAL_W)
      game.setFine(Math.max(0, Math.min(1, rel)))
    } else if (game.state === STATE.SCAN) {
      onSetNeedle(pointerToPos(e.clientX))
    }
  }
  const onPointerUp = () => {
    dragRef.current = false
  }

  const onWheel = (e) => {
    const game = gameRef.current
    if (game.state === STATE.SCAN) {
      onSetNeedle(game.needlePos + (e.deltaY > 0 ? 1 : -1))
    } else if (game.state === STATE.FINE) {
      onAdjustFine(e.deltaY > 0 ? -0.02 : 0.02)
    }
  }

  return (
    <div className="scanner-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      />
    </div>
  )
}
