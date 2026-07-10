// Mapa sónar: rejilla rectangular que llena el panel. Nave al centro (estática por ahora),
// señales ya localizadas colocadas por su posición medida. Sin barrido giratorio.

const SCALE = 2.6 // px por unidad de distancia

// Coordenadas compactas: enteras, con "k" para magnitudes grandes → no se desbordan.
function fmtCoord(n) {
  const r = Math.round(n)
  return Math.abs(r) >= 10000 ? (r / 1000).toFixed(1) + 'k' : String(r)
}
const coordTxt = (x, y) => `(${fmtCoord(x)}, ${fmtCoord(y)})`

// Marcador de posición estática: retícula (marco cuadrado con corchetes en las esquinas).
function StaticMarker() {
  return (
    <svg viewBox="0 0 16 16" className="v2-static__icon" aria-hidden="true">
      <path d="M2 6 V2 H6" />
      <path d="M10 2 H14 V6" />
      <path d="M14 10 V14 H10" />
      <path d="M6 14 H2 V10" />
      <rect x="5.5" y="5.5" width="5" height="5" rx="1" />
    </svg>
  )
}

export default function SonarMap({ snap, actions }) {
  const located = snap.events.filter((e) => e.located)
  let sIdx = 0
  const ship = snap.ship || { x: 0, y: 0 }
  // posición en pantalla relativa a la nave (que está siempre en el centro)
  const rel = (wx, wy) => ({
    left: `calc(50% + ${(wx - ship.x) * SCALE}px)`,
    top: `calc(50% + ${(wy - ship.y) * SCALE}px)`,
  })
  // la rejilla se desplaza en sentido contrario al movimiento de la nave
  const gridStyle = {
    backgroundPosition: `calc(50% - ${ship.x * SCALE}px) calc(50% - ${ship.y * SCALE}px)`,
  }
  // el triángulo de la nave apunta en el sentido del movimiento (base = mirando arriba)
  const shipAng = ship.vx || ship.vy ? (Math.atan2(ship.vy, ship.vx) * 180) / Math.PI + 90 : 0
  const shipStyle = { transform: `translate(-50%, -50%) rotate(${shipAng}deg)` }

  return (
    <div className="v2-panel v2-sonar">
      <div className="v2-panel__hd">
        <span className="v2-panel__title">MAPA SÓNAR // táctico</span>
        <span className="v2-panel__count">CONTACTOS {located.length}</span>
      </div>

      <div className="v2-sonar__grid" style={gridStyle}>
        <div className="v2-sonar__ship" title="NAVE" style={shipStyle} />
        <span className="v2-sonar__shipcoord">{coordTxt(ship.x, ship.y)}</span>

        {/* objetos demo: estático = punto amarillo; alerta/unidad = triángulo hacia su rumbo */}
        {(snap.mapObjects || []).map((o) => {
          const style = rel(o.x, o.y)
          if (o.type === 'static') {
            return (
              <div key={o.id} className="v2-contact" style={style}>
                <StaticMarker />
                <span className="v2-contact__lbl">{o.label}</span>
                <span className="v2-coord">{coordTxt(o.x, o.y)}</span>
              </div>
            )
          }
          const alert = o.type === 'alert'
          const velAng = (Math.atan2(o.vy, o.vx) * 180) / Math.PI
          const ax = o.ax ?? o.x
          const ay = o.ay ?? o.y
          // tramo recorrido: raíl fijo desde el origen (ax,ay) hasta el objeto (sólido)
          const solidLen = Math.hypot(o.x - ax, o.y - ay) * SCALE
          const solidAng = (Math.atan2(o.y - ay, o.x - ax) * 180) / Math.PI
          // ambos raíles anclados al ORIGEN fijo (ax,ay) → se mueven solo con la rejilla.
          // discontinuo = raíl completo desde el origen; sólido encima cubre el tramo recorrido.
          const anchor = { left: `${(ax - o.x) * SCALE}px`, top: `${(ay - o.y) * SCALE}px` }
          return (
            <div key={o.id} className={`v2-mob ${alert ? 'is-alert' : 'is-unit'}`} style={style}>
              <span className="v2-rail v2-rail--fwd" style={{ ...anchor, transform: `rotate(${velAng}deg)` }} />
              <span
                className="v2-rail v2-rail--back"
                style={{ ...anchor, width: `${solidLen}px`, transform: `rotate(${solidAng}deg)` }}
              />
              <span className="v2-mob__tri" style={{ transform: `translate(-50%, -50%) rotate(${velAng + 90}deg)` }} />
              <span className="v2-mob__lbl">{o.label}</span>
              <span className="v2-mob__coord">{coordTxt(o.x, o.y)}</span>
            </div>
          )
        })}

        {located.map((e) => {
          if (e.kind === 'threat') {
            // amenaza: posición real en movimiento (wx,wy), triángulo hacia su rumbo
            const wx = e.wx ?? e.mapX ?? 0
            const wy = e.wy ?? e.mapY ?? 0
            const ang = (Math.atan2(e.vy, e.vx) * 180) / Math.PI
            return (
              <button key={e.id} className="v2-contact v2-contact--tri" style={rel(wx, wy)} onClick={() => actions.open(e.id)}>
                <span className="v2-tri v2-tri--alert" style={{ transform: `rotate(${ang + 90}deg)` }} />
                <span className="v2-contact__lbl">{e.label || 'A?'}</span>
                <span className="v2-coord">{coordTxt(wx, wy)}</span>
              </button>
            )
          }
          sIdx += 1
          const style = rel(e.mapX, e.mapY)
          return (
            <button key={e.id} className="v2-contact" style={style} onClick={() => actions.open(e.id)}>
              <StaticMarker />
              <span className="v2-contact__lbl">S{sIdx}</span>
              <span className="v2-coord">{coordTxt(e.mapX, e.mapY)}</span>
            </button>
          )
        })}

        {located.length === 0 && (snap.mapObjects || []).length === 0 && (
          <div className="v2-sonar__empty">
            SIN CONTACTOS LOCALIZADOS
            <br />
            <span>procesa una señal (distancia + rumbo) para fijarla en el mapa</span>
          </div>
        )}
      </div>

      <div className="v2-sonar__foot">
        <span><i className="v2-dot v2-dot--cyan" /> NAVE (test: diagonal)</span>
        <span className="v2-sonar__legend">
          <i className="v2-lg v2-lg--dot" /> fija &nbsp; <i className="v2-lg v2-lg--unit" /> nave &nbsp; <i className="v2-lg v2-lg--alert" /> amenaza
        </span>
      </div>
    </div>
  )
}
