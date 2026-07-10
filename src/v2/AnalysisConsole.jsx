import { useRef } from 'react'

// ---- Knob rotatorio con marcas (arrastra vertical / rueda / flechas) ----------------
function KnobCtl({ label, value, onChange }) {
  const ref = useRef(null)
  const drag = useRef(null)
  const onDown = (e) => {
    ref.current.setPointerCapture?.(e.pointerId)
    drag.current = { y: e.clientY, a: value }
  }
  const onMove = (e) => {
    if (!drag.current) return
    onChange(Math.round(drag.current.a + (drag.current.y - e.clientY) * 1.5))
  }
  const onUp = () => { drag.current = null }
  const ang = ((value % 360) + 360) % 360

  const ticks = []
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * Math.PI * 2
    const r1 = 26, r2 = i % 6 === 0 ? 20 : 23
    ticks.push(
      <line key={i} x1={30 + Math.sin(t) * r1} y1={30 - Math.cos(t) * r1}
        x2={30 + Math.sin(t) * r2} y2={30 - Math.cos(t) * r2}
        stroke="var(--amber-dim)" strokeWidth="1" />,
    )
  }

  return (
    <div className="v2-knob">
      <span className="v2-knob__label">{label}</span>
      <div
        ref={ref}
        className="v2-knob__dial"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={(e) => onChange(value + (e.deltaY > 0 ? -3 : 3))}
        role="slider"
        aria-label={label}
        aria-valuenow={ang}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') onChange(value + 3)
          if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') onChange(value - 3)
        }}
      >
        <svg viewBox="0 0 60 60" className="v2-knob__ticks">{ticks}</svg>
        <div className="v2-knob__cap"><div className="v2-knob__ptr" style={{ transform: `rotate(${ang}deg)` }} /></div>
      </div>
      <span className="v2-knob__val">{String(ang).padStart(3, '0')}°</span>
    </div>
  )
}

// ---- Radar (rumbo): anillos + grados + barrido -------------------------------------
function Radar({ az }) {
  return (
    <div className="v2-radar">
      <svg viewBox="0 0 100 100" className="v2-radar__svg">
        <circle cx="50" cy="50" r="46" className="v2-radar__ring" />
        <circle cx="50" cy="50" r="31" className="v2-radar__ring v2-radar__ring--d" />
        <circle cx="50" cy="50" r="16" className="v2-radar__ring v2-radar__ring--d" />
        <line x1="50" y1="4" x2="50" y2="96" className="v2-radar__cross" />
        <line x1="4" y1="50" x2="96" y2="50" className="v2-radar__cross" />
        <line x1="50" y1="50" x2="50" y2="6" className="v2-radar__sweep"
          transform={`rotate(${az} 50 50)`} />
      </svg>
      <span className="v2-radar__deg v2-radar__deg--n">0°</span>
      <span className="v2-radar__deg v2-radar__deg--e">90°</span>
      <span className="v2-radar__deg v2-radar__deg--s">180°</span>
      <span className="v2-radar__deg v2-radar__deg--w">270°</span>
    </div>
  )
}

// ---- Forma de onda del eco ---------------------------------------------------------
function EchoWave({ busy, dur, playId, distMeasured, distLocked }) {
  const pts = []
  const N = 60
  for (let i = 0; i < N; i++) {
    const env = Math.sin((i / N) * Math.PI) // sobre
    const amp = busy ? (Math.sin(i * 1.7) * 0.5 + Math.sin(i * 0.7) * 0.5) * env : 0.05 * Math.sin(i * 2.3)
    pts.push(`${(i / (N - 1)) * 100},${14 - amp * 12}`)
  }
  return (
    <div className="v2-echo">
      <div className="v2-echo__hd">
        <span className="v2-tstat__k">ECO RECIBIDO</span>
        <span className="v2-echo__val">{distLocked ? `${distMeasured}u` : '--u'}</span>
      </div>
      <div className="v2-echo__wave-wrap">
        <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="v2-echo__wave">
          <polyline points={pts.join(' ')} fill="none" stroke="var(--cyan)" strokeWidth="0.8" />
        </svg>
        {/* cabezal de reproducción: barre de izquierda a derecha durante la señal */}
        {busy && dur > 0 && (
          <span key={playId} className="v2-echo__head" style={{ animationDuration: `${dur}s` }} />
        )}
      </div>
    </div>
  )
}

function Intensity({ strength }) {
  const N = 28
  const lit = Math.round(strength * N)
  return (
    <div className="v2-intens">
      <div className="v2-intens__hd">
        <span className="v2-tstat__k">INTENSIDAD</span>
        <span className="v2-intens__pct">{Math.round(strength * 100)}%</span>
      </div>
      <div className="v2-intens__bar">
        {Array.from({ length: N }, (_, i) => (
          <i key={i} className={`v2-seg ${i < lit ? 'on' : ''}`} />
        ))}
      </div>
    </div>
  )
}

// Traza del osciloscopio para clasificar amenaza (rítmica) vs falsa alarma (caótica).
function scopePoints(real, seed, t) {
  const N = 80
  const pts = []
  for (let i = 0; i < N; i++) {
    const x = (i / (N - 1)) * 100
    let y
    if (real) {
      const phase = (i / N) * 6 - t * 2
      const s = Math.max(0, Math.sin(phase * Math.PI))
      y = 15 - (Math.pow(s, 6) * 11 + Math.sin(i * 0.5))
    } else {
      const r = Math.sin(i * 12.9898 + seed + Math.floor(t * 8) * 7.13) * 43758.5453
      y = 15 - ((r - Math.floor(r)) * 2 - 1) * 9
    }
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`)
  }
  return pts.join(' ')
}

// Paso de TRAYECTORIA: rejilla numerada donde tomas dos fijaciones (X,Y) del objeto móvil.
function TrajectoryStep({ a, actions }) {
  const SC = 1 // px por unidad (rejilla DOM con casillas cuadradas de 25 u)
  const done = !!a.verdict
  const nFix = a.fixes.length
  const clampU = (v) => Math.max(-130, Math.min(130, v))
  const pos = (x, y) => ({ left: `calc(50% + ${clampU(x) * SC}px)`, top: `calc(50% + ${clampU(y) * SC}px)` })

  return (
    <>
      <div className="v2-tgrid">
        <span className="v2-tgrid__ship" />
        {a.fixes.map((f, i) => (
          <span key={i} className="v2-tgrid__fixdot" style={pos(f.x, f.y)} />
        ))}
        <span className="v2-tgrid__obj" style={pos(a.objX, a.objY)} />
        <span className="v2-tgrid__scale">casilla ≈ 25 u</span>
      </div>

      {!done && (
        <>
          <div className="v2-row">
            <span className="v2-hint">FIJACIÓN {nFix + 1}/2 — lee X,Y del objeto en la rejilla:</span>
          </div>
          <div className="v2-tfix">
            <span className="v2-tfix__k">X</span>
            <div className="v2-counter">
              <button className="v2-cbtn" onClick={() => actions.adjustFix('x', -1)}>−</button>
              <span className="v2-counter__n">{a.fixX}</span>
              <button className="v2-cbtn" onClick={() => actions.adjustFix('x', 1)}>+</button>
            </div>
            <span className="v2-tfix__k">Y</span>
            <div className="v2-counter">
              <button className="v2-cbtn" onClick={() => actions.adjustFix('y', -1)}>−</button>
              <span className="v2-counter__n">{a.fixY}</span>
              <button className="v2-cbtn" onClick={() => actions.adjustFix('y', 1)}>+</button>
            </div>
            <button className="v2-btn v2-btn--cyan" onClick={actions.captureFix}>CAPTURAR</button>
          </div>
        </>
      )}

      {done && (
        <>
          <div className={`v2-verdict ${a.verdict.impact ? 'is-impact' : 'is-safe'}`}>
            {a.verdict.impact ? '⚠ IMPACTO PREVISTO' : 'SIN IMPACTO'}
            <span className="v2-verdict__d">aproximación mín. {a.verdict.closest}u {a.verdict.impact ? `· en ${a.verdict.t}s` : ''}</span>
          </div>
          <div className="v2-threat__actions">
            {a.verdict.impact ? (
              <>
                <button className="v2-btn v2-btn--danger" disabled={!a.canShield} onClick={() => actions.reactThreat(true)}>
                  🛡 ESCUDOS <span className="v2-btn__cost">(−{a.shieldCost}E)</span>
                </button>
                <button className="v2-btn v2-btn--danger" disabled={!a.canDestructor} onClick={actions.destructor}>
                  ✦ DESTRUCTOR <span className="v2-btn__cost">(−{a.destructorCost}F)</span>
                </button>
              </>
            ) : (
              <button className="v2-btn" onClick={() => actions.reactThreat(false)}>DESCARTAR</button>
            )}
            <button className="v2-mini" onClick={actions.resetFixes}>Reiniciar fijaciones</button>
          </div>
          <div className="v2-hint">Medir mal la posición desvía el vector y puede fallar la predicción.</div>
        </>
      )}
    </>
  )
}

export default function AnalysisConsole({ snap, actions }) {
  const a = snap.active
  if (!a) {
    return (
      <div className="v2-panel v2-console">
        <div className="v2-panel__hd"><span className="v2-panel__title">CONSOLA DE ANÁLISIS</span></div>
        <div className="v2-empty" style={{ marginTop: 20 }}>Selecciona una señal de la lista para procesarla.</div>
      </div>
    )
  }

  const nullReached = a.signalStrength <= 0.06
  const threat = a.kind === 'threat'

  return (
    <div className="v2-panel v2-console">
      <div className="v2-panel__hd">
        <span className={`v2-panel__title ${threat ? 'v2-threat__title' : ''}`}>
          {threat ? `⚠ ${a.name}` : a.name}
        </span>
        <span className="v2-evt__code v2-evt__code--hd">{a.code}</span>
        {threat && <span className="v2-threat__eta">IMPACTO EN {Math.ceil(a.eta)}s</span>}
        <button className="v2-close" onClick={actions.close}>CERRAR ✕</button>
      </div>

      <div className="v2-console__body">
        {/* 1 · ACONDICIONAR */}
        <section className="v2-block">
          <div className="v2-block__hd">
            <span className="v2-block__n">1 · ACONDICIONAR</span>
            <span className="v2-block__sub">(EN ORDEN)</span>
            <span className="v2-block__stat">{a.clean ? 'Señal limpia ✓' : `Siguiente: ${a.chainSteps[a.chainStep]}`}</span>
            {!a.clean && <button className="v2-mini" onClick={actions.resetChain}>Reiniciar</button>}
          </div>
          <div className="v2-chain">
            {a.chainSteps.map((s, i) => {
              const done = i < a.chainStep
              const next = i === a.chainStep && !a.chainProc
              const proc = i === a.chainStep && a.chainProc
              return (
                <button key={s} className={`v2-step ${done ? 'is-done' : ''} ${next ? 'is-next' : ''} ${proc ? 'is-proc' : ''}`}
                  disabled={done || a.clean} onClick={() => actions.pressChain(i)}>
                  {proc && <span className="v2-step__prog" style={{ width: `${a.chainProgress * 100}%` }} />}
                  <span className="v2-step__k">{s}</span>
                  <span className="v2-step__v">{done ? a.chainVals[i] : proc ? '···' : '—'}</span>
                  <i className={`v2-dot ${done ? 'v2-dot--cyan' : 'v2-dot--dim'}`} />
                </button>
              )
            })}
          </div>
        </section>

        {/* 2 · DISTANCIA (ECO) */}
        <section className={`v2-block ${!a.clean ? 'is-off' : ''}`}>
          <div className="v2-block__hd"><span className="v2-block__n">2 · DISTANCIA</span><span className="v2-block__sub">(ECO)</span></div>
          <div className="v2-eco">
            <div className="v2-eco__ctrls">
              <button className="v2-btn v2-btn--cyan" disabled={!a.clean || a.energia < a.pingCoste} onClick={actions.ping}>
                ▶ PING <span className="v2-btn__cost">(−{a.pingCoste}E)</span>
              </button>
              <div className="v2-counter">
                <button className="v2-cbtn" disabled={!a.clean} onClick={() => actions.echoInc(-1)}>−</button>
                <span className="v2-counter__n">{String(a.echoCount).padStart(2, '0')}<em>u</em></span>
                <button className="v2-cbtn" disabled={!a.clean} onClick={() => actions.echoInc(1)}>+</button>
              </div>
              <button className="v2-btn" disabled={!a.clean || a.echoCount <= 0 || a.distLocked} onClick={actions.lockDistance}>
                {a.distLocked ? 'FIJADO ✓' : 'FIJAR'}
              </button>
            </div>
            <EchoWave busy={a.echoBusy} dur={a.echoDur} playId={a.echoPlayId} distMeasured={a.distMeasured} distLocked={a.distLocked} />
          </div>
          <div className="v2-hint">Cuenta los tics hasta oír el eco y fija ese número.</div>
        </section>

        {/* 3 · RUMBO (RDF) */}
        <section className={`v2-block ${!a.clean || !a.distLocked ? 'is-off' : ''}`}>
          <div className="v2-block__hd">
            <span className="v2-block__n">3 · RUMBO</span>
            <span className="v2-block__sub">(RADIOGONIOMETRÍA — BUSCA EL NULO)</span>
            {!a.distLocked && <span className="v2-block__stat">fija primero la distancia</span>}
          </div>
          <div className="v2-rdf">
            <Radar az={a.az} />
            <KnobCtl label="AZIMUT" value={a.az} onChange={actions.setAz} />
            <KnobCtl label="ELEVACIÓN" value={a.el} onChange={actions.setEl} />
            <div className="v2-rdf__right">
              <Intensity strength={a.signalStrength} />
              <div className="v2-hint">
                {a.bearingLocked ? `Rumbo fijado (error ${a.bearingErr}°)` : 'Gira azimut y elevación hasta el mínimo (nulo).'}
              </div>
              <button className={`v2-btn v2-btn--wide ${nullReached && !a.bearingLocked ? 'v2-btn--ready' : ''}`}
                disabled={!a.clean || !a.distLocked || a.bearingLocked} onClick={actions.lockBearing}>
                <span>{a.bearingLocked ? 'RUMBO FIJADO ✓' : 'FIJAR RUMBO'}</span>
                <span className="v2-crosshair">⊕</span>
              </button>
            </div>
          </div>
        </section>

        {/* 4 · CLASIFICAR (amenaza) o DESPACHAR (oportunidad) */}
        {threat ? (
          <section className="v2-block v2-block--last">
            <div className="v2-block__hd">
              <span className="v2-block__n">4 · TRAYECTORIA</span>
              <span className="v2-block__sub">(dos fijaciones → predicción)</span>
              {!a.analyzed && <span className="v2-block__stat">completa distancia + rumbo</span>}
            </div>
            {a.analyzed ? (
              <TrajectoryStep a={a} actions={actions} />
            ) : (
              <div className="v2-hint">
                <i className="v2-dot v2-dot--amber" /> Acondiciona, mide distancia y fija el rumbo para trazar la trayectoria.
              </div>
            )}
          </section>
        ) : (
          <section className="v2-block v2-block--last">
            <div className="v2-block__hd"><span className="v2-block__n">4 · DESPACHO</span></div>
            <button className="v2-dispatch" disabled={!a.canDispatch} onClick={actions.dispatch}>
              <span className="v2-dispatch__txt">▶ &nbsp; DESPACHAR EXPEDICIÓN</span>
              <span className="v2-dispatch__hatch" />
            </button>
            <div className="v2-hint">
              <i className="v2-dot v2-dot--amber" /> Requiere: distancia y rumbo fijados, flota libre y combustible suficiente.
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
