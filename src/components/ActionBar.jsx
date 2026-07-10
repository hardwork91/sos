import { STATE } from '../game/constants.js'

// Barra de acciones contextual (paridad con encoder+click del hardware) + volumen.
export default function ActionBar({ snap, actions, volume, onVolume }) {
  const { state, underNeedle } = snap

  let buttons = null
  if (state === STATE.SCAN) {
    const overCommitted = underNeedle && underNeedle.committed
    const overContent = !!underNeedle
    buttons = overCommitted ? (
      <button className="btn btn--danger" onClick={actions.removeChannel}>
        Quitar canal
      </button>
    ) : (
      <button className="btn btn--primary" onClick={actions.enterFine} disabled={!overContent}>
        Sintonizar
      </button>
    )
  } else if (state === STATE.FINE) {
    buttons = (
      <>
        <button className="btn btn--primary" onClick={actions.commit}>
          Fijar
        </button>
        <button className="btn" onClick={actions.cancelFine}>
          Cancelar
        </button>
      </>
    )
  } else if (state === STATE.RESULT) {
    buttons = (
      <button className="btn btn--cyan" onClick={actions.continueAfterResult}>
        Siguiente señal ▶
      </button>
    )
  }

  return (
    <div className="action-bar">
      {buttons}
      <div className="vol">
        <span className="label label--dim">VOL</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.02"
          value={volume}
          onChange={(e) => onVolume(parseFloat(e.target.value))}
          aria-label="Volumen"
        />
      </div>
    </div>
  )
}
