// Bus de audio del prototipo v2 (consola de medición).
// - Procedural (Web Audio) para lo que exige timing preciso: tics, ping/eco, tono de nulo (RDF).
// - Samples mp3 (de la carpeta sounds/ del usuario) para ambiente, estática y clics táctiles.
//   Carga con fallback: si un sample no carga, se sigue funcionando sin él.

const BASE = import.meta.env.BASE_URL || '/'

const SAMPLES = {
  ambient: 'sounds/ambient.mp3',
  static: 'sounds/static.mp3',
  button: 'sounds/button.mp3',
  gear: 'sounds/gear.mp3',
  push: 'sounds/push.mp3',
}

export class AudioBus {
  constructor() {
    this.ctx = null
    this.master = null
    this.buffers = {}
    this.noiseBuffer = null
    this.beds = {} // { ambient:{src,gain}, static:{src,gain} }
    this.signal = null // { osc, gain } presencia tonal de la señal
    this.nullTone = null // { osc, gain } tono del RDF
    this._threat = null // firma acústica de amenaza activa
    this.ready = false
  }

  async start() {
    if (this.ctx) {
      this.ctx.resume().catch(() => {})
      return
    }
    const Ctx = window.AudioContext || window.webkitAudioContext
    const ctx = new Ctx()
    this.ctx = ctx
    ctx.resume().catch(() => {})

    // desbloqueo iOS
    const silent = ctx.createBuffer(1, 1, ctx.sampleRate)
    const s = ctx.createBufferSource()
    s.buffer = silent
    s.connect(ctx.destination)
    s.start(0)

    const master = ctx.createGain()
    master.gain.value = 0.9
    master.connect(ctx.destination)
    this.master = master

    // ruido blanco procedural (para estática de respaldo y filtros)
    const len = Math.floor(ctx.sampleRate * 2)
    const nb = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = nb.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    this.noiseBuffer = nb

    // presencia tonal de la señal (sube con la limpieza de la cadena)
    const sig = ctx.createOscillator()
    sig.type = 'sawtooth'
    sig.frequency.value = 220
    const sigLp = ctx.createBiquadFilter()
    sigLp.type = 'lowpass'
    sigLp.frequency.value = 500
    const sigGain = ctx.createGain()
    sigGain.gain.value = 0
    sig.connect(sigLp).connect(sigGain).connect(master)
    sig.start(0)
    this.signal = { osc: sig, gain: sigGain, filter: sigLp }

    // tono del RDF (nulo): audible cuando estás desalineado, silencio en el nulo
    const nt = ctx.createOscillator()
    nt.type = 'sine'
    nt.frequency.value = 480
    const ntGain = ctx.createGain()
    ntGain.gain.value = 0
    nt.connect(ntGain).connect(master)
    nt.start(0)
    this.nullTone = { osc: nt, gain: ntGain }

    // carga de samples (no bloquea si falla)
    await this._loadSamples()

    // camas (ambiente + estática) a partir de samples si existen; si no, procedural
    this._buildBeds()

    this.ready = true
  }

  async _loadSamples() {
    const entries = Object.entries(SAMPLES)
    await Promise.all(
      entries.map(async ([key, path]) => {
        try {
          const res = await fetch(BASE + path)
          if (!res.ok) return
          const arr = await res.arrayBuffer()
          const buf = await this.ctx.decodeAudioData(arr)
          this.buffers[key] = buf
        } catch (e) {
          /* fallback procedural */
        }
      }),
    )
  }

  _loopSource(buffer, gainVal) {
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    const g = this.ctx.createGain()
    g.gain.value = gainVal
    src.connect(g).connect(this.master)
    src.start(0)
    return { src, gain: g }
  }

  _buildBeds() {
    // Ambiente: sample si existe, si no un hum grave procedural
    if (this.buffers.ambient) {
      this.beds.ambient = this._loopSource(this.buffers.ambient, 0.35)
    } else {
      const osc = this.ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = 55
      const g = this.ctx.createGain()
      g.gain.value = 0.08
      osc.connect(g).connect(this.master)
      osc.start(0)
      this.beds.ambient = { src: osc, gain: g }
    }
    // Estática: sample en loop o ruido blanco filtrado; su ganancia la controla la cadena
    if (this.buffers.static) {
      this.beds.static = this._loopSource(this.buffers.static, 0)
    } else {
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      src.loop = true
      const lp = this.ctx.createBiquadFilter()
      lp.type = 'bandpass'
      lp.frequency.value = 1800
      lp.Q.value = 0.6
      const g = this.ctx.createGain()
      g.gain.value = 0
      src.connect(lp).connect(g).connect(this.master)
      src.start(0)
      this.beds.static = { src, gain: g }
    }
  }

  setMaster(v) {
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05)
  }

  // Nivel de estática (0..1). Baja al avanzar la cadena de acondicionado.
  setNoise(level) {
    if (!this.beds.static) return
    this.beds.static.gain.gain.setTargetAtTime(level * 0.6, this.ctx.currentTime, 0.08)
  }

  // Claridad de la señal (0..1). Sube al avanzar la cadena.
  setSignal(clarity) {
    if (!this.signal) return
    const t = this.ctx.currentTime
    this.signal.gain.gain.setTargetAtTime(clarity * 0.18, t, 0.08)
    this.signal.filter.frequency.setTargetAtTime(500 + clarity * 2500, t, 0.08)
  }

  setAmbient(v) {
    if (this.beds.ambient) this.beds.ambient.gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.2)
  }

  // ---- Clics de UI (sample con fallback procedural) --------------------------------
  sfx(name = 'button', vol = 0.6) {
    if (!this.ctx) return
    const buf = this.buffers[name] || this.buffers.button
    if (buf) {
      const src = this.ctx.createBufferSource()
      src.buffer = buf
      const g = this.ctx.createGain()
      g.gain.value = vol
      src.connect(g).connect(this.master)
      src.start(0)
    } else {
      this._blip(name === 'gear' ? 320 : 700, 0.05, vol * 0.4, 'square')
    }
  }

  _blip(freq, dur, vol, type = 'sine', when = 0) {
    const ctx = this.ctx
    const t = ctx.currentTime + when
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.value = freq
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(g).connect(this.master)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  }

  // ---- Telemetría por eco ----------------------------------------------------------
  // Programa: ping ahora, N tics (period s) y el ECO justo tras el tic N.
  // El jugador cuenta los tics hasta oír el eco → debería contar N.
  pingEcho(nTics, period = 0.6) {
    if (!this.ctx) return
    const t0 = this.ctx.currentTime + 0.15
    // ping (emisión)
    this._blip(880, 0.08, 0.5, 'triangle', 0.15)
    // tics de referencia
    for (let i = 1; i <= nTics; i++) {
      this._blip(1600, 0.03, 0.35, 'square', t0 - this.ctx.currentTime + i * period)
    }
    // eco (retorno) justo después del tic N
    const echoAt = t0 - this.ctx.currentTime + nTics * period + 0.22
    this._blip(300, 0.16, 0.5, 'sine', echoAt)
    return (nTics * period + 0.4) * 1000 // duración aprox (ms)
  }

  // ---- RDF (nulo) ------------------------------------------------------------------
  startNull() {
    if (this.nullTone) this.nullTone.gain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.05)
  }
  // g: 0 en el nulo (silencio), sube al desalinearte
  setNullGain(g) {
    if (this.nullTone) this.nullTone.gain.gain.setTargetAtTime(g * 0.25, this.ctx.currentTime, 0.03)
  }
  stopNull() {
    if (this.nullTone) this.nullTone.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05)
  }

  // alarma de evento entrante (dos blips ascendentes)
  alarm() {
    if (!this.ctx) return
    this._blip(520, 0.12, 0.4, 'square', 0)
    this._blip(780, 0.16, 0.4, 'square', 0.16)
  }

  // alarma de AMENAZA: blips graves descendentes (distinta y urgente)
  threatAlarm() {
    if (!this.ctx) return
    this._blip(300, 0.14, 0.5, 'sawtooth', 0)
    this._blip(220, 0.16, 0.5, 'sawtooth', 0.18)
    this._blip(150, 0.22, 0.5, 'sawtooth', 0.38)
  }

  // firma acústica mientras inspeccionas una amenaza
  startThreatSig(real) {
    this.stopThreatSig()
    if (!this.ctx) return
    const ctx = this.ctx
    const g = ctx.createGain()
    g.gain.value = 0.0001
    g.connect(this.master)
    if (real) {
      // amenaza real: rugido grave con pulso (masa acercándose)
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = 66
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 240
      o.connect(lp).connect(g)
      o.start()
      const lfo = ctx.createOscillator()
      lfo.type = 'sine'
      lfo.frequency.value = 2.4
      const lg = ctx.createGain()
      lg.gain.value = 0.12
      lfo.connect(lg).connect(g.gain)
      lfo.start()
      g.gain.setTargetAtTime(0.16, ctx.currentTime, 0.1)
      this._threat = { nodes: [o, lfo], g }
    } else {
      // falsa alarma: estática plana
      const src = ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      src.loop = true
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 2600
      bp.Q.value = 0.5
      src.connect(bp).connect(g)
      src.start()
      g.gain.setTargetAtTime(0.14, ctx.currentTime, 0.1)
      this._threat = { nodes: [src], g }
    }
  }

  stopThreatSig() {
    if (!this._threat || !this.ctx) return
    const t = this.ctx.currentTime
    try {
      this._threat.g.gain.cancelScheduledValues(t)
      this._threat.g.gain.setTargetAtTime(0, t, 0.05)
      this._threat.nodes.forEach((n) => {
        try {
          n.stop(t + 0.2)
        } catch (e) {
          /* noop */
        }
      })
    } catch (e) {
      /* noop */
    }
    this._threat = null
  }

  suspend() {
    this.ctx && this.ctx.suspend()
  }
  resume() {
    this.ctx && this.ctx.resume()
  }
  dispose() {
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
