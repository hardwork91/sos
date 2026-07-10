// Lógica del prototipo v2: recursos, eventos, medición (cadena + eco + RDF) y despacho.
// Amenazas y oportunidades comparten TODO el proceso de análisis; solo difieren en el paso final:
// oportunidad → despachar unidad; amenaza → escuchar la firma y clasificar (escudos / descartar).

export const CHAIN_STEPS = [
  'GANANCIA',
  'PRESELECCIÓN',
  'SINTONÍA',
  'FILTRO FI',
  'DEMODULAR',
  'BANDA BASE',
]

const CFG = {
  energiaMax: 100,
  cascoMax: 100,
  combustibleMax: 100,
  tripulacionMax: 6,
  flota: 3,
  maxSenales: 12,
  pingCoste: 7,
  energiaRegen: 2.0,
  unidadPorTic: 8,
  fuelPorDistancia: 0.6,
  motorVel: 7,
  driftRate: 1.6,
  rangoMax: 700,
  stepDur: 1.2,
  spawnMin: 55,
  spawnMax: 70,
  botinBase: 40,
  ambientIdle: 0.35,
  ambientDuck: 0.03,
  // Amenazas
  threatProb: 0.4,
  threatRealProb: 0.55,
  threatWindow: 80, // s hasta el impacto: hay que analizar y reaccionar a tiempo
  shieldCost: 20,
  cascoDamage: 25,
  collisionRadius: 15, // u: si la trayectoria pasa más cerca, impacta
  destructorCost: 25, // combustible del destructor
  unidadPorFix: 1, // paso del contador de fijación X/Y
}

const NOMBRES = [
  'SOS — carguero varado',
  'Baliza de auxilio',
  'Transpondedor civil',
  'Señal de socorro',
  'Eco — asteroide metálico',
  'Derrelicto sin energía',
  'Cápsula de escape',
  'Ruido electromagnético',
]

const THREAT_NAMES = [
  'Masa en aproximación',
  'Contacto no identificado',
  'Anomalía de proximidad',
  'Lluvia de micrometeoritos',
  'Eco de proximidad',
]

const FLEET_DEFS = [
  { id: 1, name: 'ALBATROS', type: 'Transporte ligero' },
  { id: 2, name: 'GOLIATH', type: 'Carguero pesado' },
  { id: 3, name: 'NÓMADA', type: 'Explorador' },
]

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function angErr(a, b) {
  const d = Math.abs(((a - b) % 360) + 360) % 360
  return d > 180 ? 360 - d : d
}

// Aproximación mínima de la recta (px,py)+t·(vx,vy) al origen (la nave). t≥0.
function closestApproach(px, py, vx, vy) {
  const vv = vx * vx + vy * vy
  if (vv < 1e-6) return { closest: Math.hypot(px, py), t: 0 }
  const s = -(px * vx + py * vy) / vv
  if (s <= 0) return { closest: Math.hypot(px, py), t: 0 } // se aleja
  return { closest: Math.hypot(px + vx * s, py + vy * s), t: s }
}

export class Station {
  constructor(bus, opts = {}) {
    this.bus = bus
    this.rng = mulberry32(opts.seed || 12345)
    this.onEvent = opts.onEvent || (() => {})
    this.reset()
  }

  reset() {
    this.time = 0
    this.nextSpawn = CFG.spawnMin + this.rng() * (CFG.spawnMax - CFG.spawnMin)
    this.eventSeq = 0
    this.events = []
    this.missions = []
    this.activeId = null
    this.gameover = false
    this.stats = {
      energia: CFG.energiaMax,
      casco: CFG.cascoMax,
      combustible: CFG.combustibleMax,
      tripulacion: CFG.tripulacionMax,
      creditos: 0,
    }
    this.fleet = FLEET_DEFS.map((f) => ({ ...f, status: 'base', returnAt: 0 }))
    this.threatSeq = 0
    // Objetos que aparecen en el mapa (por ahora vacío; se llenan con señales identificadas).
    this.mapObjects = []
    // Nave: posición en el mundo. Estática por ahora (ENVIAR NAVE llegará después).
    this.ship = { x: 0, y: 0, vx: 0, vy: 0 }
    this.lastResult = null
    this.spawnEvent() // primera señal inmediata al arrancar
  }

  libres() {
    return this.fleet.filter((u) => u.status === 'base').length
  }

  // ---- Generación de eventos -------------------------------------------------------
  spawnEvent() {
    this.eventSeq += 1
    const isThreat = this.rng() < CFG.threatProb
    const dist = 24 + Math.floor(this.rng() * 72) // 24..96
    const tics = Math.max(2, Math.round(dist / CFG.unidadPorTic))
    const isMsg = this.rng() < 0.5
    const ev = {
      id: this.eventSeq,
      code: String(10 + Math.floor(this.rng() * 989)).padStart(3, '0'),
      kind: isThreat ? 'threat' : 'opportunity',
      name: isThreat
        ? THREAT_NAMES[Math.floor(this.rng() * THREAT_NAMES.length)]
        : NOMBRES[Math.floor(this.rng() * NOMBRES.length)],
      type: isMsg ? 'mensaje' : 'objeto',
      distTrue: dist,
      distNow: dist,
      ticsTrue: tics,
      bearingTrue: { az: Math.floor(this.rng() * 360), el: Math.floor(this.rng() * 360) },
      state: 'nuevo',
      createdAt: this.time,
      chainVals: [
        'Manual',
        this.rng() < 0.5 ? 'Narrow' : 'Wide',
        `+${(10 + this.rng() * 15).toFixed(1)} dB`,
        `${(2 + this.rng() * 4).toFixed(1)} kHz`,
        this.rng() < 0.5 ? 'AM' : 'FM',
        isMsg ? 'Audio' : 'Data',
      ],
      // medición (común a ambos tipos)
      chainStep: 0,
      chainProcUntil: 0,
      chainProc: false,
      echoCount: 0,
      echoBusy: false,
      distLocked: false,
      distMeasured: 0,
      az: 0,
      el: 0,
      bearingLocked: false,
      bearingErr: 0,
      // amenaza
      real: isThreat ? this.rng() < CFG.threatRealProb : false,
      sigSeed: Math.floor(this.rng() * 1000),
      deadline: isThreat ? this.time + CFG.threatWindow : 0,
      window: isThreat ? CFG.threatWindow : 0,
      resolved: false,
    }
    if (isThreat) {
      this.threatSeq += 1
      ev.label = 'A' + this.threatSeq
      // posición y velocidad reales en el mundo (cuerpo móvil, plano X,Y; nave en el origen)
      const azr = (ev.bearingTrue.az * Math.PI) / 180
      ev.wx = dist * Math.sin(azr)
      ev.wy = -dist * Math.cos(azr)
      const spd = 2.5 + this.rng() * 3.5
      const vang = this.rng() * Math.PI * 2
      ev.vx = Math.cos(vang) * spd
      ev.vy = Math.sin(vang) * spd
      // ¿impacta de verdad? (para el desenlace; el jugador lo debe PREDECIR midiendo)
      const ca = closestApproach(ev.wx, ev.wy, ev.vx, ev.vy)
      ev.real = ca.closest < CFG.collisionRadius && ca.t > 0
      // estado de la medición de trayectoria (dos fijaciones X,Y)
      ev.fixes = []
      ev.fixX = 0
      ev.fixY = 0
      ev.measV = null
      ev.verdict = null
    }
    this.events.push(ev)
    if (isThreat) {
      this.bus.threatAlarm() // las amenazas avisan aunque estés procesando
    } else if (this.activeId == null) {
      this.bus.alarm()
    }
    this.onEvent({ type: 'spawn', ev })
  }

  getActive() {
    return this.events.find((e) => e.id === this.activeId) || null
  }

  open(id) {
    this.activeId = id
    const ev = this.getActive()
    if (ev && ev.state === 'nuevo') ev.state = 'midiendo'
    this.bus.sfx('button')
    this.bus.setAmbient(CFG.ambientDuck)
    if (ev && ev.kind === 'threat' && ev.bearingLocked) this.bus.startThreatSig(ev.real)
    this._applyAudioForActive()
  }

  close() {
    this.activeId = null
    this.bus.stopNull()
    this.bus.stopThreatSig()
    this.bus.setNoise(0)
    this.bus.setSignal(0)
    this.bus.setAmbient(CFG.ambientIdle)
  }

  // ---- Cadena de acondicionado -----------------------------------------------------
  pressChain(index) {
    const ev = this.getActive()
    if (!ev || ev.chainProc) return
    if (index !== ev.chainStep) {
      this.bus.sfx('button', 0.3)
      return false
    }
    ev.chainProc = true
    ev.chainProcUntil = this.time + CFG.stepDur
    this.bus.sfx('gear')
    return true
  }

  resetChain() {
    const ev = this.getActive()
    if (!ev) return
    ev.chainStep = 0
    ev.chainProc = false
    this.bus.sfx('push')
  }

  chainClean(ev) {
    return ev.chainStep >= CHAIN_STEPS.length
  }

  // ---- Eco (distancia) -------------------------------------------------------------
  ping() {
    const ev = this.getActive()
    if (!ev || !this.chainClean(ev)) return
    if (this.stats.energia < CFG.pingCoste) return
    this.stats.energia -= CFG.pingCoste
    ev.echoBusy = true
    const durMs = this.bus.pingEcho(ev.ticsTrue, 0.6)
    ev._echoDur = (durMs || 3000) / 1000
    ev._echoStart = this.time
    ev._echoFreeAt = this.time + ev._echoDur
    ev._echoPlays = (ev._echoPlays || 0) + 1
  }

  echoInc(d) {
    const ev = this.getActive()
    if (!ev) return
    ev.echoCount = Math.max(0, ev.echoCount + d)
    this.bus.sfx('button', 0.4)
  }

  lockDistance() {
    const ev = this.getActive()
    if (!ev || ev.echoCount <= 0) return
    ev.distMeasured = ev.echoCount * CFG.unidadPorTic
    ev.distLocked = true
    this.bus.sfx('push')
  }

  // ---- RDF (rumbo) -----------------------------------------------------------------
  setAz(az) {
    const ev = this.getActive()
    if (!ev) return
    ev.az = ((az % 360) + 360) % 360
  }
  setEl(el) {
    const ev = this.getActive()
    if (!ev) return
    ev.el = ((el % 360) + 360) % 360
  }

  bearingError(ev) {
    const ae = angErr(ev.az, ev.bearingTrue.az)
    const ee = angErr(ev.el, ev.bearingTrue.el)
    return (ae + ee) / 2
  }

  lockBearing() {
    const ev = this.getActive()
    if (!ev || !this.chainClean(ev) || !ev.distLocked) return
    ev.bearingErr = this.bearingError(ev)
    ev.bearingLocked = true
    this.bus.sfx('push')
    this.bus.stopNull()
    if (ev.kind === 'threat') this.bus.startThreatSig(ev.real) // ahora "escuchas" para clasificar
  }

  // ---- Amenazas: clasificar y reaccionar (tras el análisis completo) ---------------
  fullyAnalyzed(ev) {
    return this.chainClean(ev) && ev.distLocked && ev.bearingLocked
  }

  reactThreat(shields) {
    const ev = this.getActive()
    if (!ev || ev.kind !== 'threat' || ev.resolved) return
    if (!ev.verdict) return // hay que calcular la trayectoria (predicción) para decidir
    if (shields && this.stats.energia < CFG.shieldCost) return
    this._resolveThreat(ev, shields)
  }

  // ---- Trayectoria: dos fijaciones X,Y → vector → predicción de colisión -------------
  adjustFix(axis, delta) {
    const ev = this.getActive()
    if (!ev || ev.kind !== 'threat' || ev.verdict) return
    if (axis === 'x') ev.fixX += delta
    else ev.fixY += delta
    this.bus.sfx('button', 0.4)
  }

  captureFix() {
    const ev = this.getActive()
    if (!ev || ev.kind !== 'threat' || !this.fullyAnalyzed(ev)) return
    if (ev.fixes.length >= 2 || ev.verdict) return
    ev.fixes.push({ x: ev.fixX, y: ev.fixY, t: this.time })
    this.bus.sfx('push')
    ev.fixX = 0
    ev.fixY = 0
    if (ev.fixes.length === 2) this._computeTrajectory(ev)
  }

  resetFixes() {
    const ev = this.getActive()
    if (!ev || ev.kind !== 'threat') return
    ev.fixes = []
    ev.fixX = 0
    ev.fixY = 0
    ev.measV = null
    ev.verdict = null
    this.bus.sfx('push')
  }

  _computeTrajectory(ev) {
    const [f1, f2] = ev.fixes
    const dt = f2.t - f1.t || 1
    const vx = (f2.x - f1.x) / dt
    const vy = (f2.y - f1.y) / dt
    ev.measV = { vx, vy }
    const ca = closestApproach(f2.x, f2.y, vx, vy)
    ev.verdict = {
      impact: ca.closest < CFG.collisionRadius && ca.t > 0,
      closest: Math.round(ca.closest),
      t: Math.round(ca.t),
    }
  }

  destructor() {
    const ev = this.getActive()
    if (!ev || ev.kind !== 'threat' || ev.resolved || !ev.verdict) return
    if (this.stats.combustible < CFG.destructorCost || this.libres() <= 0) return
    this.stats.combustible -= CFG.destructorCost
    ev.resolved = true
    this.lastResult = { name: ev.name, outcome: 'destroyed', threat: true }
    this.events = this.events.filter((e) => e.id !== ev.id)
    if (this.activeId === ev.id) this.close()
    this.onEvent({ type: 'threat-result', outcome: 'destroyed' })
  }

  _resolveThreat(ev, shields) {
    ev.resolved = true
    let outcome
    if (shields) {
      this.stats.energia = Math.max(0, this.stats.energia - CFG.shieldCost)
      outcome = ev.real ? 'defended' : 'wasted'
    } else if (ev.real) {
      this.stats.casco = Math.max(0, this.stats.casco - CFG.cascoDamage)
      outcome = 'hit'
    } else {
      outcome = 'clear'
    }
    this.lastResult = { name: ev.name, outcome, threat: true }
    this.events = this.events.filter((e) => e.id !== ev.id)
    if (this.activeId === ev.id) this.close()
    this.onEvent({ type: 'threat-result', outcome })
    if (this.stats.casco <= 0) {
      this.gameover = true
      this.onEvent({ type: 'gameover' })
    }
  }

  // ---- Despacho (solo oportunidades) -----------------------------------------------
  canDispatch() {
    const ev = this.getActive()
    if (!ev || ev.kind !== 'opportunity') return false
    return (
      ev.distLocked &&
      ev.bearingLocked &&
      this.libres() > 0 &&
      this.stats.tripulacion > 0 &&
      this.stats.combustible >= ev.distMeasured * CFG.fuelPorDistancia * 0.5
    )
  }

  dispatch() {
    const ev = this.getActive()
    if (!ev || !this.canDispatch()) return
    const unit = this.fleet.find((u) => u.status === 'base')
    if (!unit) return
    const fuel = Math.min(this.stats.combustible, ev.distMeasured * CFG.fuelPorDistancia)
    this.stats.combustible -= fuel
    this.stats.tripulacion -= 1
    ev.state = 'despachado'

    const travel = ev.distMeasured / CFG.motorVel
    const returnAt = this.time + travel * 2
    unit.status = 'ruta'
    unit.returnAt = returnAt
    this.missions.push({
      eventId: ev.id,
      unitId: unit.id,
      name: ev.name,
      returnAt,
      distMeasured: ev.distMeasured,
      distTrue: ev.distNow,
      bearingErr: ev.bearingErr,
      fuel,
    })
    this.bus.sfx('push')
    this.events = this.events.filter((e) => e.id !== ev.id)
    this.close()
    this.onEvent({ type: 'dispatch', ev })
  }

  _resolveMission(m) {
    const u = this.fleet.find((x) => x.id === m.unitId)
    if (u) {
      u.status = 'base'
      u.returnAt = 0
    }
    this.stats.tripulacion += 1
    const distErrFrac = Math.abs(m.distMeasured - m.distTrue) / m.distTrue
    let outcome, botin
    if (m.bearingErr > 55) {
      outcome = 'perdida'
      this.stats.tripulacion -= 1
      botin = 0
    } else if (distErrFrac > 0.25) {
      outcome = 'fallo'
      botin = Math.round(CFG.botinBase * 0.2)
      this.stats.creditos += botin
    } else {
      outcome = 'exito'
      botin = Math.round(CFG.botinBase * (1 - distErrFrac) * (1 + this.rng() * 0.5))
      this.stats.creditos += botin
    }
    this.lastResult = { name: m.name, outcome, botin, bearingErr: Math.round(m.bearingErr) }
    this.onEvent({ type: 'mission-result', result: this.lastResult })
  }

  // ---- Update ----------------------------------------------------------------------
  update(dt) {
    if (this.gameover) return
    this.time += dt

    this.stats.energia = Math.min(CFG.energiaMax, this.stats.energia + CFG.energiaRegen * dt)

    // nave: desplazamiento diagonal infinito (TEST)
    this.ship.x += this.ship.vx * dt
    this.ship.y += this.ship.vy * dt

    // objetos móviles de demo: se desplazan y rebotan (los fijos no).
    // ax,ay = origen fijo del tramo recorrido (se reancla al rebotar).
    for (const o of this.mapObjects) {
      if (o.type === 'static') continue
      if (o.ax === undefined) {
        o.ax = o.x
        o.ay = o.y
      }
      o.x += o.vx * dt
      o.y += o.vy * dt
      let bounced = false
      if (o.x > 100 || o.x < -100) {
        o.vx *= -1
        bounced = true
      }
      if (o.y > 80 || o.y < -80) {
        o.vy *= -1
        bounced = true
      }
      if (bounced) {
        o.ax = o.x
        o.ay = o.y
      }
    }

    // cuerpos móviles (amenazas): se desplazan por el mundo (recorren su trayectoria)
    for (const ev of this.events) {
      if (ev.kind === 'threat' && ev.wx !== undefined && !ev.resolved) {
        ev.wx += ev.vx * dt
        ev.wy += ev.vy * dt
      }
    }

    this.nextSpawn -= dt
    if (this.nextSpawn <= 0 && this.events.length < CFG.maxSenales) {
      this.spawnEvent()
      this.nextSpawn = CFG.spawnMin + this.rng() * (CFG.spawnMax - CFG.spawnMin)
    }

    // deriva de oportunidades (las amenazas no derivan; se acercan por su cuenta atrás)
    for (const ev of this.events) {
      if (ev.kind !== 'opportunity' || ev.id === this.activeId) continue
      ev.distNow += CFG.driftRate * dt
    }
    const lost = this.events.filter((e) => e.kind === 'opportunity' && e.distNow > CFG.rangoMax)
    for (const e of lost) this.onEvent({ type: 'lost', ev: e })
    if (lost.length)
      this.events = this.events.filter((e) => !(e.kind === 'opportunity' && e.distNow > CFG.rangoMax))

    // amenazas: si vence la ventana sin reaccionar → impacto (si era real)
    const expired = this.events.filter((e) => e.kind === 'threat' && !e.resolved && this.time >= e.deadline)
    for (const e of expired) this._resolveThreat(e, false)

    const ev = this.getActive()
    if (ev && ev.chainProc && this.time >= ev.chainProcUntil) {
      ev.chainProc = false
      ev.chainStep += 1
      this.bus.sfx('button', 0.5)
    }
    if (ev && ev._echoFreeAt && this.time >= ev._echoFreeAt) {
      ev.echoBusy = false
      ev._echoFreeAt = 0
    }

    this._applyAudioForActive()

    const back = this.missions.filter((m) => this.time >= m.returnAt)
    for (const m of back) this._resolveMission(m)
    this.missions = this.missions.filter((m) => this.time < m.returnAt)

    if (this.stats.casco <= 0) {
      this.gameover = true
      this.onEvent({ type: 'gameover' })
    }
  }

  _applyAudioForActive() {
    const ev = this.getActive()
    if (!ev) return
    // amenaza ya en fase de clasificación: suena su firma, se silencia lo demás
    if (ev.kind === 'threat' && ev.bearingLocked) {
      this.bus.setNoise(0)
      this.bus.setSignal(0)
      this.bus.setNullGain(0)
      return
    }
    const cleanFrac = ev.chainStep / CHAIN_STEPS.length
    this.bus.setNoise(1 - cleanFrac)
    this.bus.setSignal(cleanFrac)
    if (this.chainClean(ev) && ev.distLocked && !ev.bearingLocked) {
      const err = this.bearingError(ev)
      this.bus.setNullGain(Math.min(1, err / 45))
    } else {
      this.bus.setNullGain(0)
    }
  }

  // ---- Snapshot --------------------------------------------------------------------
  snapshot() {
    const ev = this.getActive()
    let active = null
    if (ev) {
      active = {
        id: ev.id,
        code: ev.code,
        name: ev.name,
        kind: ev.kind,
        type: ev.type,
        chainStep: ev.chainStep,
        chainSteps: CHAIN_STEPS,
        chainVals: ev.chainVals,
        chainProc: ev.chainProc,
        chainProgress: ev.chainProc
          ? Math.min(1, 1 - (ev.chainProcUntil - this.time) / CFG.stepDur)
          : 0,
        clean: this.chainClean(ev),
        echoBusy: ev.echoBusy,
        echoDur: ev._echoDur || 0,
        echoPlayId: ev._echoPlays || 0,
        echoCount: ev.echoCount,
        distLocked: ev.distLocked,
        distMeasured: ev.distMeasured,
        az: ev.az,
        el: ev.el,
        bearingLocked: ev.bearingLocked,
        bearingErr: ev.bearingLocked ? Math.round(ev.bearingErr) : null,
        signalStrength:
          this.chainClean(ev) && ev.distLocked && !ev.bearingLocked
            ? Math.min(1, this.bearingError(ev) / 45)
            : 0,
        energia: this.stats.energia,
        pingCoste: CFG.pingCoste,
      }
      if (ev.kind === 'threat') {
        active.real = ev.real
        active.sigSeed = ev.sigSeed
        active.eta = Math.max(0, ev.deadline - this.time)
        active.window = ev.window
        active.shieldCost = CFG.shieldCost
        active.canShield = this.stats.energia >= CFG.shieldCost
        active.analyzed = this.fullyAnalyzed(ev)
        // trayectoria
        active.objX = (ev.wx ?? 0) - this.ship.x
        active.objY = (ev.wy ?? 0) - this.ship.y
        active.fixX = ev.fixX
        active.fixY = ev.fixY
        active.fixes = ev.fixes.map((f) => ({ x: f.x, y: f.y }))
        active.verdict = ev.verdict
        active.collisionRadius = CFG.collisionRadius
        active.destructorCost = CFG.destructorCost
        active.canDestructor = this.stats.combustible >= CFG.destructorCost && this.libres() > 0
      } else {
        active.canDispatch = this.canDispatch()
      }
    }

    return {
      time: this.time,
      gameover: this.gameover,
      stats: { ...this.stats },
      flotaLibre: this.libres(),
      flotaTotal: CFG.flota,
      capacity: CFG.maxSenales,
      fleet: this.fleet.map((u) => ({
        id: u.id,
        name: u.name,
        type: u.type,
        status: u.status,
        eta: u.status === 'ruta' ? Math.max(0, u.returnAt - this.time) : 0,
      })),
      events: this.events.map((e) => {
        const located = e.bearingLocked
        const azRad = (e.az * Math.PI) / 180
        return {
          id: e.id,
          code: e.code,
          name: e.name,
          kind: e.kind,
          type: e.type,
          distNow: e.kind === 'opportunity' ? Math.round(e.distNow) : null,
          eta: e.kind === 'threat' ? Math.max(0, e.deadline - this.time) : 0,
          state: e.state,
          active: e.id === this.activeId,
          located,
          mapX: located ? e.distMeasured * Math.sin(azRad) : null,
          mapY: located ? -e.distMeasured * Math.cos(azRad) : null,
          wx: e.wx,
          wy: e.wy,
          label: e.label || null,
          vx: e.vx || 0,
          vy: e.vy || 0,
        }
      }),
      lastResult: this.lastResult,
      active,
      ship: { x: this.ship.x, y: this.ship.y, vx: this.ship.vx, vy: this.ship.vy },
      mapObjects: this.mapObjects.map((o) => ({
        id: o.id,
        type: o.type,
        label: o.label,
        x: o.x,
        y: o.y,
        vx: o.vx,
        vy: o.vy,
        ax: o.ax,
        ay: o.ay,
      })),
    }
  }
}

export { CFG }
