import { STATE, OUTCOME } from '../game/constants.js'

// Pantalla de encendido (gesto que desbloquea el audio).
function PowerScreen({ onPower }) {
  return (
    <div className="overlay">
      <div className="card">
        <div className="glyph">SPEKTRAL DISTRESS</div>
        <div className="body">
          <span className="dim">RED DE SOCORRO INTERESTELAR // TERMINAL DE DESPACHO</span>
          <br />
          <br />
          Eres el despachador. Los SOS llegan corruptos por la distancia. Sintoniza los canales
          correctos del espectro, límpialos de ruido y, cuando el mensaje sea legible,
          <br />
          decide <b>a qué sector</b> enviar el rescate. Escucha: el número va en la señal.
          <br />
          <br />
          <span className="dim">
            ARRASTRA / ←→ mueve la aguja · ESPACIO sintoniza y fija · ESC cancela ·
            usa auriculares
          </span>
        </div>
        <button className="btn btn--primary" style={{ fontSize: '1.2em' }} onClick={onPower}>
          ⏻ Encender
        </button>
      </div>
    </div>
  )
}

// Decisión de sector (al enganchar el mensaje).
function DecisionScreen({ snap, onChoose }) {
  const { decision } = snap
  if (!decision) return null
  return (
    <div className="overlay">
      <div className="card">
        <div className="glyph glyph--cyan">MENSAJE ENGANCHADO</div>
        <div className="body">
          <span className="dim">{snap.briefing}</span>
        </div>
        <div className="decision">
          <div className="prompt">{decision.prompt}</div>
          <div className="sector-grid">
            {decision.options.map((opt, i) => (
              <button key={opt} className="sector-btn" onClick={() => onChoose(opt)}>
                <span className="idx">{i + 1}</span>
                {String(opt).padStart(2, '0')}
              </button>
            ))}
          </div>
          <div className="micro">Elige escuchando el patrón de pulsos · teclas 1–4</div>
        </div>
      </div>
    </div>
  )
}

// Resultado de la ronda.
function ResultScreen({ snap, onContinue }) {
  const isRescue = snap.outcome === OUTCOME.RESCUE
  const glyphClass = isRescue ? 'glyph glyph--cyan' : 'glyph glyph--red'
  let title = ''
  let msg = ''
  if (snap.outcome === OUTCOME.RESCUE) {
    title = 'RESCATE DESPACHADO'
    msg = `Equipo enviado al sector ${String(snap.sector).padStart(2, '0')}. Vidas a salvo.`
  } else if (snap.outcome === OUTCOME.WRONG) {
    title = 'SECTOR ERRÓNEO'
    msg = `El rescate fue al vacío. El sector correcto era ${String(snap.sector).padStart(2, '0')}. Expediente −1.`
  } else {
    title = 'SEÑAL PERDIDA'
    msg = `La señal se desvaneció (era el sector ${String(snap.sector).padStart(2, '0')}). Expediente −1.`
  }
  return (
    <div className="overlay">
      <div className="card">
        <div className={glyphClass}>{isRescue ? 'RESCATE' : 'DELETED'}</div>
        <div className="body">
          <b>{title}</b>
          <br />
          {msg}
        </div>
        <button className={isRescue ? 'btn btn--cyan' : 'btn'} onClick={onContinue}>
          {snap.expediente > 0 ? 'Siguiente señal ▶' : 'Fin de turno'}
        </button>
      </div>
    </div>
  )
}

// Game over.
function GameOverScreen({ snap, onRestart }) {
  return (
    <div className="overlay">
      <div className="card">
        <div className="glyph glyph--red">RELEVADO DEL PUESTO</div>
        <div className="body">
          Expediente agotado. Otro despachador ocupa tu silla.
          <br />
          <br />
          <span className="dim">RESCATES COMPLETADOS</span>
          <br />
          <span className="big" style={{ fontSize: '2.4em' }}>
            {String(snap.score).padStart(3, '0')}
          </span>
        </div>
        <button className="btn btn--primary" onClick={onRestart}>
          Reasignar turno
        </button>
      </div>
    </div>
  )
}

export default function Overlays({ powered, snap, actions }) {
  if (!powered) return <PowerScreen onPower={actions.powerOn} />
  if (!snap) return null
  switch (snap.state) {
    case STATE.DECIDE:
      return <DecisionScreen snap={snap} onChoose={actions.chooseSector} />
    case STATE.RESULT:
      return <ResultScreen snap={snap} onContinue={actions.continueAfterResult} />
    case STATE.GAMEOVER:
      return <GameOverScreen snap={snap} onRestart={actions.primaryAction} />
    default:
      return null
  }
}
