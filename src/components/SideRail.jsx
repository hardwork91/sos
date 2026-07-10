import { STATE } from '../game/constants.js'

// Paneles laterales estilo "DATA PANEL / CONTROLLER" (ver referencias, ESPECIFICACIONES §7.1).
// Aportan densidad de instrumento y algo de telemetría en vivo.

const STATE_LABEL = {
  [STATE.OFF]: 'STANDBY',
  [STATE.SCAN]: 'SCANNING',
  [STATE.FINE]: 'FINE TUNE',
  [STATE.DECIDE]: 'LOCKED',
  [STATE.RESULT]: 'REPORT',
  [STATE.GAMEOVER]: 'OFFLINE',
}

export function SideRail({ snap, side }) {
  if (side === 'left') {
    return (
      <div className="hud-side">
        <div className="panel" style={{ flex: '0 0 auto' }}>
          <div className="panel__in">
            <span className="label">SYS</span>
            <div className="micro">
              A1 · ON
              <br />
              A2 · ON
              <br />
              S1 · {snap.state === STATE.SCAN ? 'RUN' : 'HLD'}
              <br />
              S2 · —
            </div>
          </div>
        </div>
        <div className="panel" style={{ flex: '1 1 auto' }}>
          <div className="panel__in">
            <span className="label">STATUS</span>
            <span className="big" style={{ fontSize: '1.05em', lineHeight: 1.2 }}>
              {STATE_LABEL[snap.state] || '—'}
            </span>
            <div className="micro" style={{ marginTop: 'auto' }}>
              scn//
              <br />
              X0020 0423 00
              <br />
              0423 00 X0020
            </div>
          </div>
        </div>
      </div>
    )
  }

  // right
  const bars = Array.from({ length: 3 }, (_, i) => {
    const on = i < snap.channelsOn
    return (
      <div key={i} className="micro" style={{ color: on ? 'var(--cyan)' : 'var(--amber-dim)' }}>
        CH {['A1', 'A2', 'S1'][i]} · {on ? 'RECEIVING' : 'LOADING…'}
      </div>
    )
  })
  return (
    <div className="hud-side">
      <div className="panel" style={{ flex: '1 1 auto' }}>
        <div className="panel__in">
          <span className="label">DATA PANEL</span>
          {bars}
          <div className="micro" style={{ marginTop: 6 }}>
            CLARITY {Math.round((snap.clarity || 0) * 100)}%
            <br />
            NOISE {Math.round((snap.noiseNorm || 0) * 100)}%
            <br />
            FIXED {snap.channelsOn}
          </div>
        </div>
      </div>
      <div className="panel" style={{ flex: '0 0 auto' }}>
        <div className="panel__in" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <span className="label">CTRL</span>
          <span
            className="big"
            style={{ marginLeft: 'auto', color: snap.state === STATE.DECIDE ? 'var(--cyan)' : 'var(--amber-hi)' }}
          >
            {snap.state === STATE.DECIDE ? 'LOCK' : 'OK'}
          </span>
        </div>
      </div>
    </div>
  )
}
