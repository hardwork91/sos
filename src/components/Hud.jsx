// Cabecera: identidad, dificultad, score y expediente (corazones).
export default function Hud({ snap }) {
  const hearts = []
  for (let i = 0; i < snap.startExpediente; i++) {
    hearts.push(<span key={i} className={i < snap.expediente ? 'heart' : 'heart heart--lost'} />)
  }
  return (
    <div className="hud-top">
      <div className="panel" style={{ flex: '0 0 auto' }}>
        <div className="panel__in title-block">
          <div className="title">SPEKTRAL DISTRESS</div>
          <div className="sub">DISPATCH // scn//</div>
        </div>
      </div>

      <div className="panel" style={{ flex: '1 1 auto' }}>
        <div className="panel__in" style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <div className="stat">
            <span className="stat__k">SIGNAL</span>
            <span className="stat__v">{String(snap.round).padStart(3, '0')}</span>
          </div>
          <div className="stat">
            <span className="stat__k">DIFF</span>
            <span className="stat__v">{String(snap.difficulty).padStart(2, '0')}</span>
          </div>
          <div className="micro" style={{ marginLeft: 'auto', textAlign: 'right' }}>
            X0020 0423 00<br />
            CH {snap.spectrumSize}-JJ · ON:{snap.channelsOn}
          </div>
        </div>
      </div>

      <div className="panel" style={{ flex: '0 0 auto' }}>
        <div className="panel__in" style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <div className="stat">
            <span className="stat__k">RESCUES</span>
            <span className="stat__v">{String(snap.score).padStart(3, '0')}</span>
          </div>
          <div className="stat">
            <span className="stat__k">EXPEDIENTE</span>
            <span className="hearts">{hearts}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
