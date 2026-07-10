import { useStation } from './useStation.js'
import Reception from './Reception.jsx'
import AnalysisConsole from './AnalysisConsole.jsx'
import SonarMap from './SonarMap.jsx'

function TopStat({ label, value, pct, color }) {
  return (
    <div className="v2-tstat">
      <div className="v2-tstat__hd">
        <span className="v2-tstat__k">{label}</span>
        <span className="v2-tstat__bar">
          <i style={{ width: `${Math.max(0, Math.min(1, pct)) * 100}%`, background: color }} />
        </span>
      </div>
      <span className="v2-tstat__v">{value}</span>
    </div>
  )
}

function VolBars({ volume, onVolume }) {
  const lit = Math.round(volume * 4)
  return (
    <div className="v2-vol" role="group" aria-label="Volumen">
      <span className="v2-tstat__k">VOL</span>
      <div className="v2-vol__bars">
        {[1, 2, 3, 4].map((n) => (
          <button
            key={n}
            className={`v2-vol__bar ${n <= lit ? 'on' : ''}`}
            style={{ height: `${6 + n * 4}px` }}
            onClick={() => onVolume(n / 4)}
            aria-label={`Volumen ${n} de 4`}
          />
        ))}
      </div>
    </div>
  )
}

function TopBar({ snap, volume, onVolume }) {
  const s = snap.stats
  return (
    <div className="v2-topbar">
      <div className="v2-brand">
        <div className="v2-brand__t">SPEKTRAL DISTRESS</div>
        <div className="v2-brand__s">ESTACIÓN // chatarrero</div>
      </div>
      <div className="v2-tstats">
        <TopStat label="ENERGÍA" value={`${Math.round(s.energia)}%`} pct={s.energia / 100} color="var(--cyan)" />
        <TopStat label="CASCO" value={`${Math.round(s.casco)}%`} pct={s.casco / 100} color="var(--red)" />
        <TopStat label="COMBUST." value={`${Math.round(s.combustible)}%`} pct={s.combustible / 100} color="var(--amber)" />
        <TopStat label="TRIPUL." value={`${s.tripulacion}`} pct={s.tripulacion / 6} color="var(--yellow)" />
      </div>
      <div className="v2-topright">
        <div className="v2-tbig">
          <span className="v2-tstat__k">CRÉDITOS</span>
          <span className="v2-tbig__v">{String(s.creditos).padStart(5, '0')}</span>
        </div>
        <div className="v2-tbig">
          <span className="v2-tstat__k">FLOTA</span>
          <span className="v2-tbig__v">{snap.flotaLibre}/{snap.flotaTotal}</span>
        </div>
        <VolBars volume={volume} onVolume={onVolume} />
      </div>
    </div>
  )
}

function fmtClock(sec) {
  const t = Math.floor(sec)
  const hh = String(Math.floor(t / 3600)).padStart(2, '0')
  const mm = String(Math.floor(t / 60) % 60).padStart(2, '0')
  const ss = String(t % 60).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

function StatusBar({ snap }) {
  return (
    <div className="v2-statusbar">
      <span className="v2-sb__item"><i className="v2-dot v2-dot--cyan" /> SINCR. OK</span>
      <span className="v2-sb__item">ÚLTIMA ACT. {fmtClock(snap.time)}</span>
      <span className="v2-sb__center">SISTEMA DE NAVEGACIÓN v2.7.4</span>
      <span className="v2-sb__item">TEMP 28°C</span>
      <span className="v2-sb__item">PWR NORM <i className="v2-dot v2-dot--cyan" /></span>
    </div>
  )
}

function ResultToast({ result }) {
  if (!result) return null
  const map = {
    exito: { t: 'MISIÓN CUMPLIDA', c: 'var(--cyan)' },
    fallo: { t: 'MISIÓN FALLIDA', c: 'var(--amber)' },
    perdida: { t: 'UNIDAD PERDIDA', c: 'var(--red)' },
    defended: { t: 'AMENAZA NEUTRALIZADA', c: 'var(--cyan)' },
    hit: { t: 'IMPACTO EN EL CASCO', c: 'var(--red)' },
    wasted: { t: 'FALSA ALARMA · ENERGÍA MALGASTADA', c: 'var(--amber)' },
    clear: { t: 'FALSA ALARMA · DESCARTADA', c: 'var(--cyan)' },
    destroyed: { t: 'CUERPO DESTRUIDO', c: 'var(--cyan)' },
  }
  const m = map[result.outcome] || map.fallo
  return (
    <div className="v2-toast" style={{ borderColor: m.c, color: m.c }}>
      <b>{m.t}</b> · {result.name}
      {result.botin ? ` · +${result.botin} cr` : ''}
      {result.outcome === 'perdida' && result.bearingErr != null ? ` · rumbo err ${result.bearingErr}°` : ''}
    </div>
  )
}

export default function App2() {
  const { snap, powered, powerOn, actions, volume, setVolume } = useStation()

  return (
    <div className="app v2-app flicker">
      <div className="rotate">
        <div>
          <div className="rot-glyph">⟳</div>
          <div className="label" style={{ marginTop: 20 }}>GIRA EL DISPOSITIVO</div>
          <div className="micro" style={{ marginTop: 8 }}>La estación se opera en horizontal (landscape)</div>
        </div>
      </div>

      {!powered && (
        <div className="overlay">
          <div className="card">
            <div className="glyph">SPEKTRAL DISTRESS</div>
            <div className="body">
              <span className="dim">CONSOLA DE RECEPCIÓN // NAVE CHATARRERA</span>
              <br /><br />
              Estás solo en el vacío. Tu sonar capta señales lejanas: las <b>acondicionas</b>,
              mides su <b>distancia</b> (eco) y su <b>rumbo</b> (radiogoniometría), y decides si
              enviar una partida a por el botín. Cada medición cuenta.
              <br /><br />
              <span className="dim">Usa auriculares. Puedes dejar la pestaña de fondo: la alarma te avisará.</span>
            </div>
            <button className="btn btn--primary" style={{ fontSize: '1.2em' }} onClick={powerOn}>
              ⏻ Encender estación
            </button>
          </div>
        </div>
      )}

      {powered && snap && (
        <div className="v2-station">
          <TopBar snap={snap} volume={volume} onVolume={setVolume} />
          <div className="v2-main">
            <Reception snap={snap} actions={actions} />
            {snap.active ? (
              <AnalysisConsole snap={snap} actions={actions} />
            ) : (
              <SonarMap snap={snap} actions={actions} />
            )}
          </div>
          <StatusBar snap={snap} />
        </div>
      )}

      {powered && snap && !snap.gameover && <ResultToast result={snap.lastResult} />}

      {powered && snap && snap.gameover && (
        <div className="overlay">
          <div className="card">
            <div className="glyph glyph--red">NAVE PERDIDA</div>
            <div className="body">
              El casco cedió. Otra chatarra más a la deriva en el vacío.
              <br /><br />
              <span className="dim">BOTÍN ACUMULADO</span>
              <br />
              <span className="big" style={{ fontSize: '2.4em' }}>{String(snap.stats.creditos).padStart(5, '0')}</span>
              <br />
              <span className="dim">TIEMPO A FLOTE {fmtClock(snap.time)}</span>
            </div>
            <button className="btn btn--primary" onClick={actions.restart}>Nueva capitanía</button>
          </div>
        </div>
      )}
    </div>
  )
}
