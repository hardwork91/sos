import { useCallback, useEffect, useRef, useState } from 'react'
import { AudioEngine } from '../game/audioEngine.js'
import { Game, FINE_STEP } from '../game/game.js'
import { STATE } from '../game/constants.js'

// Orquesta el motor de audio + la lógica de juego con un único rAF.
// - game.update(dt) cada frame
// - dibuja el canvas vía drawRef (60 fps)
// - publica un snapshot a React con throttle (~25 Hz) para el HUD
export function useGame() {
  const engineRef = useRef(null)
  const gameRef = useRef(null)
  const drawRef = useRef(null) // Scanner registra aquí su función de dibujo
  const rafRef = useRef(0)
  const lastRef = useRef(0)
  const accRef = useRef(0)

  const [snap, setSnap] = useState(null)
  const [powered, setPowered] = useState(false)
  const [volume, setVolumeState] = useState(0.8)

  // Instancia perezosa
  if (!engineRef.current) engineRef.current = new AudioEngine()
  if (!gameRef.current) gameRef.current = new Game(engineRef.current, { seed: 20260708 })

  const loop = useCallback((now) => {
    const game = gameRef.current
    if (!lastRef.current) lastRef.current = now
    let dt = (now - lastRef.current) / 1000
    lastRef.current = now
    if (dt > 0.05) dt = 0.05 // evita saltos tras pestaña en background

    game.update(dt)
    if (drawRef.current) drawRef.current(game)

    accRef.current += dt
    if (accRef.current >= 0.04) {
      accRef.current = 0
      setSnap(game.snapshot())
    }
    rafRef.current = requestAnimationFrame(loop)
  }, [])

  const powerOn = useCallback(() => {
    const engine = engineRef.current
    const game = gameRef.current
    engine.start(volume)
    game.newGame()
    setPowered(true)
    setSnap(game.snapshot())
    lastRef.current = 0
    rafRef.current = requestAnimationFrame(loop)
  }, [loop, volume])

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current)
      engineRef.current && engineRef.current.dispose()
    }
  }, [])

  // ---- Acciones expuestas ---------------------------------------------------------
  const moveNeedle = useCallback((d) => gameRef.current.moveNeedle(d), [])
  const setNeedle = useCallback((p) => gameRef.current.setNeedle(p), [])
  const primaryAction = useCallback(() => gameRef.current.primaryAction(), [])
  const enterFine = useCallback(() => gameRef.current.enterFine(), [])
  const commit = useCallback(() => gameRef.current.commit(), [])
  const cancelFine = useCallback(() => gameRef.current.cancelFine(), [])
  const removeChannel = useCallback(() => gameRef.current.removeChannel(), [])
  const adjustFine = useCallback((d) => gameRef.current.adjustFine(d), [])
  const setFine = useCallback((v) => gameRef.current.setFine(v), [])
  const chooseSector = useCallback((v) => gameRef.current.chooseSector(v), [])
  const continueAfterResult = useCallback(() => gameRef.current.continueAfterResult(), [])

  const setVolume = useCallback((v) => {
    setVolumeState(v)
    engineRef.current.setMaster(v)
  }, [])

  const registerDraw = useCallback((fn) => {
    drawRef.current = fn
  }, [])

  // ---- Teclado --------------------------------------------------------------------
  useEffect(() => {
    if (!powered) return
    const onKey = (e) => {
      const game = gameRef.current
      const st = game.state
      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault()
          if (st === STATE.FINE) game.adjustFine(-FINE_STEP)
          else game.moveNeedle(-1)
          break
        case 'ArrowRight':
          e.preventDefault()
          if (st === STATE.FINE) game.adjustFine(FINE_STEP)
          else game.moveNeedle(1)
          break
        case 'ArrowUp':
          if (st === STATE.FINE) {
            e.preventDefault()
            game.adjustFine(FINE_STEP)
          }
          break
        case 'ArrowDown':
          if (st === STATE.FINE) {
            e.preventDefault()
            game.adjustFine(-FINE_STEP)
          }
          break
        case ' ':
        case 'Enter':
          e.preventDefault()
          game.primaryAction()
          break
        case 'Escape':
          if (st === STATE.FINE) game.cancelFine()
          break
        case 'Backspace':
          if (st === STATE.SCAN) game.removeChannel()
          break
        default: {
          // 1-4 eligen sector en decide
          if (st === STATE.DECIDE && /^[1-4]$/.test(e.key)) {
            const opts = game.level.decision.options
            const i = parseInt(e.key, 10) - 1
            if (opts[i] != null) game.chooseSector(opts[i])
          }
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [powered])

  return {
    snap,
    powered,
    volume,
    powerOn,
    moveNeedle,
    setNeedle,
    primaryAction,
    enterFine,
    commit,
    cancelFine,
    removeChannel,
    adjustFine,
    setFine,
    chooseSector,
    continueAfterResult,
    setVolume,
    registerDraw,
    gameRef,
  }
}
