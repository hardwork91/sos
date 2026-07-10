// Lógica de juego: FSM, métricas señal/ruido, reloj, score/expediente.
// Vive fuera de React (imperativo); useGame lo conduce con un rAF y publica snapshots.

import {
  STATE,
  OUTCOME,
  TUNE_TOLERANCE,
  FINE_STEP,
  FADE,
} from './constants.js'
import { generateLevel } from './levels.js'

const clamp01 = (x) => Math.max(0, Math.min(1, x))

export class Game {
  constructor(engine, opts = {}) {
    this.engine = engine
    this.seed = opts.seed || 1337
    this.onEvent = opts.onEvent || (() => {}) // callback para SFX/UI puntuales

    this.state = STATE.OFF
    this.score = 0
    this.round = 0
    this.startExpediente = 3
    this.expediente = 3

    this.level = null
    this.channels = [] // runtime: { def, type, pos, sweet, on, commitTune }
    this.spectrumSize = 100

    this.needlePos = 0
    this.selected = -1 // canal en sintonía fina
    this.fineValue = 0.5

    this.timeLeft = 0
    this.responseSeconds = 0
    this.lockProgress = 0
    this.clarityThreshold = 0.72
    this.lockSeconds = 1.8

    this.clarity = 0
    this.noiseFloor = 0
    this._monitorIdx = -1

    this.outcome = null
  }

  // ---- Ciclo de vida --------------------------------------------------------------

  newGame() {
    this.score = 0
    this.round = 0
    this.startSignal()
  }

  startSignal() {
    this.round += 1
    const difficulty = 1 + Math.floor(this.score / 2)
    const level = generateLevel(difficulty, this.seed + this.round)
    this.level = level
    this.spectrumSize = level.spectrumSize
    this.startExpediente = level.scoring.startExpediente
    if (this.round === 1) this.expediente = this.startExpediente
    this.clarityThreshold = level.scoring.clarityThreshold
    this.lockSeconds = level.scoring.lockSeconds
    this.responseSeconds = level.responseSeconds
    this.timeLeft = level.responseSeconds
    this.lockProgress = 0
    this.clarity = 0
    this.noiseFloor = 0
    this.selected = -1
    this.fineValue = 0.5
    this.outcome = null

    this.channels = level.channels.map((def) => ({
      def,
      type: def.type,
      pos: def.pos,
      sweet: def.sweet,
      on: false,
      commitTune: 0,
    }))

    // Aguja arranca en el primer canal para no dejar al jugador perdido.
    this.needlePos = this.channels.length ? this.channels[0].pos : 0

    this.engine.loadChannels(level.channels)
    this.engine.startMessagePattern(level.sector)
    this.state = STATE.SCAN
    this.onEvent({ type: 'signal-start', level })
  }

  // ---- Utilidades -----------------------------------------------------------------

  tolerance() {
    const frac = this.responseSeconds > 0 ? this.timeLeft / this.responseSeconds : 1
    return TUNE_TOLERANCE * (FADE.toleranceFloor + (1 - FADE.toleranceFloor) * frac)
  }

  tuneQuality(fine, sweet) {
    if (sweet == null) return 0
    return Math.max(0, 1 - Math.abs(fine - sweet) / this.tolerance())
  }

  channelUnderNeedle() {
    let best = -1
    let bestD = 0.75 // umbral de "bajo la aguja"
    for (let i = 0; i < this.channels.length; i++) {
      const d = Math.abs(this.channels[i].pos - this.needlePos)
      if (d <= bestD) {
        bestD = d
        best = i
      }
    }
    return best
  }

  totalSignal() {
    return this.channels.filter((c) => c.type === 'signal').length
  }

  // ---- Acciones (control) ---------------------------------------------------------

  moveNeedle(delta) {
    if (this.state !== STATE.SCAN) return
    this.needlePos = Math.max(0, Math.min(this.spectrumSize - 1, this.needlePos + delta))
  }

  setNeedle(pos) {
    if (this.state !== STATE.SCAN) return
    this.needlePos = Math.max(0, Math.min(this.spectrumSize - 1, pos))
  }

  enterFine() {
    if (this.state !== STATE.SCAN) return
    const idx = this.channelUnderNeedle()
    if (idx < 0) return
    if (this.channels[idx].on) return // ya fijado: se quita, no se re-sintoniza
    this.selected = idx
    this.fineValue = 0.5
    this.state = STATE.FINE
    this.onEvent({ type: 'enter-fine' })
  }

  adjustFine(delta) {
    if (this.state !== STATE.FINE) return
    this.fineValue = clamp01(this.fineValue + delta)
  }

  setFine(value) {
    if (this.state !== STATE.FINE) return
    this.fineValue = clamp01(value)
  }

  commit() {
    if (this.state !== STATE.FINE || this.selected < 0) return
    const c = this.channels[this.selected]
    c.on = true
    c.commitTune = this.tuneQuality(this.fineValue, c.sweet)
    this.selected = -1
    this.state = STATE.SCAN
    this.onEvent({ type: 'commit' })
  }

  cancelFine() {
    if (this.state !== STATE.FINE) return
    this.selected = -1
    this.state = STATE.SCAN
    this.onEvent({ type: 'cancel-fine' })
  }

  removeChannel() {
    if (this.state !== STATE.SCAN) return
    const idx = this.channelUnderNeedle()
    if (idx < 0 || !this.channels[idx].on) return
    this.channels[idx].on = false
    this.engine.applyChannel(idx, 0, 0)
    this.onEvent({ type: 'remove' })
  }

  chooseSector(value) {
    if (this.state !== STATE.DECIDE) return
    if (value === this.level.sector) {
      this.score += 1
      this._endRound(OUTCOME.RESCUE)
    } else {
      this.expediente -= 1
      this._endRound(OUTCOME.WRONG)
    }
  }

  _endRound(outcome) {
    this.outcome = outcome
    this.state = STATE.RESULT
    this.engine.stopMessagePattern()
    this.engine.silenceAllChannels()
    this.engine.setInterf(0)
    this.engine.setMessage(0)
    this.onEvent({ type: 'result', outcome })
  }

  continueAfterResult() {
    if (this.state !== STATE.RESULT) return
    if (this.expediente > 0) {
      this.startSignal()
    } else {
      this.state = STATE.GAMEOVER
      this.onEvent({ type: 'gameover' })
    }
  }

  // Acción primaria única (paridad con el click del encoder del hardware).
  primaryAction() {
    switch (this.state) {
      case STATE.SCAN: {
        const idx = this.channelUnderNeedle()
        if (idx >= 0 && this.channels[idx].on) this.removeChannel()
        else this.enterFine()
        break
      }
      case STATE.FINE:
        this.commit()
        break
      case STATE.RESULT:
        this.continueAfterResult()
        break
      case STATE.GAMEOVER:
        this.newGame()
        break
      default:
        break
    }
  }

  // ---- Update por frame -----------------------------------------------------------

  update(dt) {
    if (this.state === STATE.OFF) return

    const running = this.state === STATE.SCAN || this.state === STATE.FINE

    // Reloj (solo scan/fine)
    if (running) {
      this.timeLeft = Math.max(0, this.timeLeft - dt)
    }

    // Métricas señal/ruido (§5)
    let committed = 0
    let noisy = 0
    let sigScore = 0
    let detune = 0
    for (const c of this.channels) {
      if (!c.on) continue
      committed++
      if (c.type === 'signal') {
        sigScore += c.commitTune
        detune += 1 - c.commitTune
      } else {
        noisy++
      }
    }
    const timePress = Math.max(0, (25 - this.timeLeft) / 25) * 0.1
    const noiseFloor = 0.05 + 0.02 * committed + 0.12 * noisy + 0.06 * detune + timePress
    const noiseNorm = Math.min(1, noiseFloor / 0.5)
    const totalSig = this.totalSignal() || 1
    const signalScore = sigScore / totalSig
    const clarity = clamp01(signalScore * 1.15 - 0.75 * noiseNorm)

    this.noiseFloor = noiseFloor
    this.clarity = clarity

    // Audio: interferencia + mensaje
    this.engine.setInterf(noiseFloor)
    this.engine.setMessage(clarity)

    // Audio por canal
    this._monitorIdx = this.state === STATE.SCAN ? this.channelUnderNeedle() : -1
    for (let i = 0; i < this.channels.length; i++) {
      const c = this.channels[i]
      let gain = 0
      let tone = 0
      if (c.on) {
        if (c.type === 'signal') {
          gain = 0.1 + c.commitTune * 0.14
          tone = c.commitTune
        } else {
          gain = 0.16
        }
      }
      if (this.state === STATE.FINE && i === this.selected) {
        // Canal en sintonía fina: se oye alto y se afila cerca del sweet.
        const q = this.tuneQuality(this.fineValue, c.sweet)
        gain = 0.32
        tone = q
      } else if (this.state === STATE.SCAN && i === this._monitorIdx && !c.on) {
        // Monitor bajo la aguja (preview).
        gain = 0.28
        tone = 0.55
      }
      this.engine.applyChannel(i, gain, tone)
    }

    // Enganche por integración (solo scan/fine)
    if (running) {
      if (clarity >= this.clarityThreshold) {
        this.lockProgress += dt
        if (this.lockProgress >= this.lockSeconds) {
          this.state = STATE.DECIDE
          this.onEvent({ type: 'lock' })
        }
      } else {
        this.lockProgress = 0
      }

      // Timeout
      if (this.timeLeft <= 0) {
        this.expediente -= 1
        this._endRound(OUTCOME.TIMEOUT)
      }
    }
  }

  // ---- Snapshot para React --------------------------------------------------------

  snapshot() {
    const idx = this.state === STATE.SCAN ? this.channelUnderNeedle() : -1
    return {
      state: this.state,
      score: this.score,
      round: this.round,
      expediente: this.expediente,
      startExpediente: this.startExpediente,
      timeLeft: this.timeLeft,
      responseSeconds: this.responseSeconds,
      clarity: this.clarity,
      noiseFloor: this.noiseFloor,
      noiseNorm: Math.min(1, this.noiseFloor / 0.5),
      lockProgress: this.lockProgress,
      lockSeconds: this.lockSeconds,
      clarityThreshold: this.clarityThreshold,
      needlePos: this.needlePos,
      spectrumSize: this.spectrumSize,
      selected: this.selected,
      fineValue: this.fineValue,
      fineQuality: this.selected >= 0 ? this.tuneQuality(this.fineValue, this.channels[this.selected].sweet) : 0,
      channelsOn: this.channels.filter((c) => c.on).length,
      // Solo posición y estado on: NO se revela el tipo (se distingue de oído).
      channels: this.channels.map((c) => ({ pos: c.pos, on: c.on })),
      underNeedle: idx >= 0 ? { index: idx, committed: this.channels[idx].on } : null,
      decision: this.level ? this.level.decision : null,
      sector: this.level ? this.level.sector : null,
      title: this.level ? this.level.title : '',
      briefing: this.level ? this.level.briefing : '',
      difficulty: this.level ? this.level.difficulty : 0,
      outcome: this.outcome,
    }
  }
}

export { FINE_STEP }
