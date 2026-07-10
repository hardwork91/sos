// Motor de audio (Web Audio API). Ver ESPECIFICACIONES §9.
//
//   canales[i].src ─▶ chGain[i] (+ chFilter) ─┐
//   interferencia:  noise ─▶ lowpass ─▶ interfGain ─▶ masterGain ─▶ destination
//   mensaje:        msgOsc ─▶ bandpass ─▶ msgEnv ─▶ msgGain ───────┘
//
// La lógica del juego (game.js) calcula por frame las ganancias objetivo y se las
// pasa al motor; el motor solo traduce a nodos de audio.

import { AUDIO } from './constants.js'

const TAU = AUDIO.tau

// ---- Generación de buffers de ruido -------------------------------------------------

function makeNoiseBuffer(ctx, seconds = 2) {
  const len = Math.floor(ctx.sampleRate * seconds)
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

export class AudioEngine {
  constructor() {
    this.ctx = null
    this.master = null
    this.interfGain = null
    this.noiseBuffer = null
    this.channels = [] // { type, node, gain, filter, osc?, freq, sweet }
    this.msg = null // { osc, bandpass, env, gain }
    this._msgTimer = null
    this._msgState = null
    this.ready = false
  }

  // Debe llamarse desde un gesto del usuario (botón Encender). Desbloquea iOS/Safari.
  // No se hace `await ctx.resume()` para no bloquear el arranque: en algunos entornos
  // (o con clicks sintéticos) resume() no resuelve. El grafo se construye igualmente y
  // el contexto se reanuda en cuanto el navegador reconoce el gesto.
  start(masterVol = AUDIO.masterDefault) {
    if (this.ctx) {
      this.ctx.resume().catch(() => {})
      return
    }
    const Ctx = window.AudioContext || window.webkitAudioContext
    const ctx = new Ctx()
    this.ctx = ctx
    ctx.resume().catch(() => {})

    // Buffer mudo para desbloquear en iOS.
    const silent = ctx.createBuffer(1, 1, ctx.sampleRate)
    const s = ctx.createBufferSource()
    s.buffer = silent
    s.connect(ctx.destination)
    s.start(0)

    this.noiseBuffer = makeNoiseBuffer(ctx)

    // Master
    const master = ctx.createGain()
    master.gain.value = masterVol
    master.connect(ctx.destination)
    this.master = master

    // Interferencia (ruido de fondo acumulado)
    const interfSrc = ctx.createBufferSource()
    interfSrc.buffer = this.noiseBuffer
    interfSrc.loop = true
    const interfLp = ctx.createBiquadFilter()
    interfLp.type = 'lowpass'
    interfLp.frequency.value = 2200
    const interfGain = ctx.createGain()
    interfGain.gain.value = 0
    interfSrc.connect(interfLp).connect(interfGain).connect(master)
    interfSrc.start(0)
    this.interfGain = interfGain

    // Mensaje (patrón de pulsos que codifica el número)
    const msgOsc = ctx.createOscillator()
    msgOsc.type = 'square'
    msgOsc.frequency.value = 660
    const bandpass = ctx.createBiquadFilter()
    bandpass.type = 'bandpass'
    bandpass.frequency.value = AUDIO.bandpassBase
    bandpass.Q.value = 0.9
    const env = ctx.createGain()
    env.gain.value = 0 // enveloped por el scheduler de beeps
    const msgGain = ctx.createGain()
    msgGain.gain.value = 0 // audibilidad global según clarity
    msgOsc.connect(bandpass).connect(env).connect(msgGain).connect(master)
    msgOsc.start(0)
    this.msg = { osc: msgOsc, bandpass, env, gain: msgGain }

    this.ready = true
  }

  setMaster(v) {
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, TAU)
  }

  suspend() {
    if (this.ctx) this.ctx.suspend()
  }
  resume() {
    if (this.ctx) this.ctx.resume()
  }

  // ---- Canales --------------------------------------------------------------------

  loadChannels(channelDefs) {
    this.unloadChannels()
    if (!this.ctx) return
    const ctx = this.ctx
    for (const def of channelDefs) {
      const gain = ctx.createGain()
      gain.gain.value = 0
      const filter = ctx.createBiquadFilter()
      const entry = { type: def.type, def, gain, filter, freq: def.freq, sweet: def.sweet }

      if (def.type === 'signal') {
        const osc = ctx.createOscillator()
        osc.type = 'sawtooth'
        osc.frequency.value = def.freq || 440
        filter.type = 'lowpass'
        filter.frequency.value = 500
        osc.connect(filter).connect(gain).connect(this.master)
        osc.start(0)
        entry.osc = osc
      } else {
        const src = ctx.createBufferSource()
        src.buffer = this.noiseBuffer
        src.loop = true
        if (def.gen === 'hum') {
          filter.type = 'lowpass'
          filter.frequency.value = def.freq || 160
        } else if (def.gen === 'bandnoise') {
          filter.type = 'bandpass'
          filter.frequency.value = def.freq || 900
          filter.Q.value = 3
        } else {
          filter.type = 'highpass'
          filter.frequency.value = 1200 // 'white' áspera
        }
        src.connect(filter).connect(gain).connect(this.master)
        src.start(0)
        entry.src = src
      }
      this.channels.push(entry)
    }
  }

  unloadChannels() {
    for (const c of this.channels) {
      try {
        c.osc && c.osc.stop()
        c.src && c.src.stop()
        c.gain.disconnect()
        c.filter.disconnect()
      } catch (e) {
        /* noop */
      }
    }
    this.channels = []
  }

  // El juego pasa por frame el estado de cada canal:
  // { gain: 0..1, tone: 0..1 } donde tone es la calidad de sintonía (para signal).
  applyChannel(i, gain, tone = 1) {
    const c = this.channels[i]
    if (!c || !this.ctx) return
    const t = this.ctx.currentTime
    c.gain.gain.setTargetAtTime(gain, t, TAU)
    if (c.type === 'signal' && c.osc) {
      // Bien afinado → filtro abierto (brillante) y sin desafinar.
      // Mal afinado → filtro cerrado (apagado) y batido/desafine.
      const cutoff = 500 + tone * 3500
      c.filter.frequency.setTargetAtTime(cutoff, t, TAU)
      const detune = (1 - tone) * 60 * (i % 2 === 0 ? 1 : -1)
      c.osc.detune.setTargetAtTime(detune, t, TAU)
    }
  }

  silenceAllChannels() {
    for (let i = 0; i < this.channels.length; i++) this.applyChannel(i, 0, 0)
  }

  // ---- Interferencia y mensaje ----------------------------------------------------

  setInterf(noiseFloor) {
    if (!this.interfGain) return
    this.interfGain.gain.setTargetAtTime(
      noiseFloor * AUDIO.interfScale,
      this.ctx.currentTime,
      TAU,
    )
  }

  setMessage(clarity) {
    if (!this.msg) return
    const t = this.ctx.currentTime
    const g = Math.pow(Math.max(0, clarity), 1.3) * AUDIO.msgScale
    this.msg.gain.gain.setTargetAtTime(g, t, TAU)
    const bp = AUDIO.bandpassBase + clarity * AUDIO.bandpassSpan
    this.msg.bandpass.frequency.setTargetAtTime(bp, t, TAU)
  }

  // ---- Scheduler del patrón de beeps que codifica el sector -----------------------

  startMessagePattern(sector) {
    this.stopMessagePattern()
    const digits = String(sector).split('').map((d) => parseInt(d, 10))
    this._msgState = {
      digits,
      di: 0, // índice de dígito
      bi: 0, // índice de beep dentro del dígito
      nextTime: this.ctx ? this.ctx.currentTime + 0.1 : 0,
    }
    // Lookahead scheduler
    this._msgTimer = setInterval(() => this._scheduleMessage(), 25)
  }

  stopMessagePattern() {
    if (this._msgTimer) clearInterval(this._msgTimer)
    this._msgTimer = null
    this._msgState = null
    if (this.msg) this.msg.env.gain.cancelScheduledValues(this.ctx.currentTime)
  }

  _scheduleMessage() {
    if (!this.ctx || !this._msgState || !this.msg) return
    const st = this._msgState
    const env = this.msg.env.gain
    const osc = this.msg.osc.frequency
    const AHEAD = 0.2
    const BEEP = 0.09
    const GAP = 0.07
    const DIGIT_GAP = 0.45
    const LOOP_GAP = 1.0

    while (st.nextTime < this.ctx.currentTime + AHEAD) {
      const digit = st.digits[st.di]
      const isZero = digit === 0
      const count = isZero ? 1 : digit
      const freq = isZero ? 240 : 660
      const dur = isZero ? 0.28 : BEEP

      // Programa un beep
      const tOn = st.nextTime
      osc.setValueAtTime(freq, tOn)
      env.setValueAtTime(0.0001, tOn)
      env.exponentialRampToValueAtTime(0.9, tOn + 0.008)
      env.setValueAtTime(0.9, tOn + dur - 0.01)
      env.exponentialRampToValueAtTime(0.0001, tOn + dur)

      st.bi++
      if (st.bi >= count) {
        // fin del dígito
        st.bi = 0
        st.di++
        if (st.di >= st.digits.length) {
          // fin del número → reinicia el bucle
          st.di = 0
          st.nextTime = tOn + dur + LOOP_GAP
        } else {
          st.nextTime = tOn + dur + DIGIT_GAP
        }
      } else {
        st.nextTime = tOn + dur + GAP
      }
    }
  }

  dispose() {
    this.stopMessagePattern()
    this.unloadChannels()
    if (this.ctx) {
      try {
        this.ctx.close()
      } catch (e) {
        /* noop */
      }
    }
    this.ctx = null
    this.ready = false
  }
}
