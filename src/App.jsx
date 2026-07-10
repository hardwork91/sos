import { useGame } from './hooks/useGame.js'
import Scanner from './components/Scanner.jsx'
import Hud from './components/Hud.jsx'
import { SideRail } from './components/SideRail.jsx'
import ActionBar from './components/ActionBar.jsx'
import Overlays from './components/Overlays.jsx'

export default function App() {
  const g = useGame()
  const { snap, powered } = g

  const actions = {
    powerOn: g.powerOn,
    enterFine: g.enterFine,
    commit: g.commit,
    cancelFine: g.cancelFine,
    removeChannel: g.removeChannel,
    chooseSector: g.chooseSector,
    continueAfterResult: g.continueAfterResult,
    primaryAction: g.primaryAction,
  }

  return (
    <div className="app flicker">
      {/* Aviso: girar a landscape */}
      <div className="rotate">
        <div>
          <div className="rot-glyph">⟳</div>
          <div className="label" style={{ marginTop: 20 }}>
            GIRA EL DISPOSITIVO
          </div>
          <div className="micro" style={{ marginTop: 8 }}>
            SPEKTRAL DISTRESS se juega en horizontal (landscape)
          </div>
        </div>
      </div>

      <div className="console">
        {snap && <Hud snap={snap} />}

        <div className="hud-main">
          {snap ? <SideRail snap={snap} side="left" /> : <div />}

          <Scanner
            registerDraw={g.registerDraw}
            gameRef={g.gameRef}
            onSetNeedle={g.setNeedle}
            onPrimary={g.primaryAction}
            onAdjustFine={g.adjustFine}
          />

          {snap ? <SideRail snap={snap} side="right" /> : <div />}
        </div>

        <div className="hud-bottom">
          {snap && (
            <ActionBar snap={snap} actions={actions} volume={g.volume} onVolume={g.setVolume} />
          )}
        </div>
      </div>

      <Overlays powered={powered} snap={snap} actions={actions} />
    </div>
  )
}
