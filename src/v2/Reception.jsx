import { useState } from 'react'

function ShipIcon() {
  return (
    <svg viewBox="0 0 24 24" className="v2-shipicon" aria-hidden="true">
      <path d="M2 12 L16 7 L22 12 L16 17 Z" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M16 7 L16 17" stroke="currentColor" strokeWidth="1" />
      <circle cx="6" cy="12" r="1.2" fill="currentColor" />
    </svg>
  )
}

const VISIBLE = 5

export default function Reception({ snap, actions }) {
  const { fleet, capacity } = snap
  const [expanded, setExpanded] = useState(false)
  // La lista de recepción solo muestra señales SIN identificar; las localizadas pasan al mapa.
  const events = snap.events.filter((e) => !e.located)
  const shown = expanded ? events : events.slice(0, VISIBLE)
  const extra = events.length - shown.length

  return (
    <div className="v2-panel v2-recept">
      <div className="v2-panel__hd">
        <span className="v2-panel__title">RECEPCIÓN // SEÑALES</span>
        <span className="v2-panel__count">▤ {events.length}/{capacity}</span>
      </div>

      <div className="v2-recept__list">
        {events.length === 0 && (
          <div className="v2-empty">— sin señales —<br /><span>escuchando el vacío…</span></div>
        )}
        {shown.map((e) => {
          const threat = e.kind === 'threat'
          return (
            <button
              key={e.id}
              className={`v2-evt ${e.active ? 'is-active' : ''} ${threat ? 'v2-evt--threat' : ''}`}
              onClick={() => actions.open(e.id)}
            >
              <i className={`v2-dot ${threat ? 'v2-dot--red' : e.active ? 'v2-dot--cyan' : 'v2-dot--amber'}`} />
              <span className="v2-evt__code">{threat ? '⚠' : e.code}</span>
              <span className="v2-evt__name">{e.name}</span>
              <span className="v2-evt__dist">{threat ? `${Math.ceil(e.eta)}s` : `~${e.distNow}u`}</span>
            </button>
          )
        })}
        {extra > 0 && (
          <button className="v2-evt v2-evt--more" onClick={() => setExpanded(true)}>
            <span className="v2-evt__name">VER MÁS SEÑALES [{extra}]</span>
            <span className="v2-evt__dist">▾</span>
          </button>
        )}
        {expanded && events.length > VISIBLE && (
          <button className="v2-evt v2-evt--more" onClick={() => setExpanded(false)}>
            <span className="v2-evt__name">CONTRAER</span>
            <span className="v2-evt__dist">▴</span>
          </button>
        )}
      </div>

      <div className="v2-panel__hd v2-panel__hd--sub">
        <span className="v2-panel__title">FLOTA EN VUELO</span>
        <span className="v2-panel__count">{fleet.length}/{snap.flotaTotal}</span>
      </div>
      <div className="v2-fleet">
        {fleet.map((u) => (
          <div key={u.id} className="v2-unit">
            <span className={`v2-unit__icon ${u.status === 'ruta' ? 'is-ruta' : ''}`}><ShipIcon /></span>
            <span className="v2-unit__no">{String(u.id).padStart(2, '0')}</span>
            <span className="v2-unit__body">
              <span className="v2-unit__name">{u.name}</span>
              <span className="v2-unit__type">{u.type}</span>
            </span>
            <span className="v2-unit__status">
              {u.status === 'ruta' ? `EN RUTA` : 'POS. ESPERA'}
              <i className={`v2-dot ${u.status === 'ruta' ? 'v2-dot--cyan' : 'v2-dot--amber'}`} />
            </span>
          </div>
        ))}
      </div>

      <div className="v2-recept__foot">
        <i className="v2-dot v2-dot--amber" /> Unidades en base listas para nuevo destino.
      </div>
    </div>
  )
}
