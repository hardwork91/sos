import { useCallback, useEffect, useRef, useState } from 'react'
import { AudioBus } from './audioBus.js'
import { Station } from './station.js'

// Genera un favicon (punto ámbar/rojo) como data-URL.
function faviconDataURL(alert) {
  const c = document.createElement('canvas')
  c.width = 32
  c.height = 32
  const g = c.getContext('2d')
  g.fillStyle = '#050607'
  g.fillRect(0, 0, 32, 32)
  g.beginPath()
  g.arc(16, 16, alert ? 10 : 6, 0, Math.PI * 2)
  g.fillStyle = alert ? '#ff2d1f' : '#ff8a18'
  g.shadowColor = g.fillStyle
  g.shadowBlur = 8
  g.fill()
  return c.toDataURL('image/png')
}

function setFavicon(url) {
  let link = document.querySelector("link[rel~='icon']")
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }
  link.href = url
}

export function useStation() {
  const busRef = useRef(null)
  const stRef = useRef(null)
  const rafRef = useRef(0)
  const intervalRef = useRef(0)
  const lastRef = useRef(0)
  const accRef = useRef(0)
  const blinkRef = useRef(false)

  const [snap, setSnap] = useState(null)
  const [powered, setPowered] = useState(false)
  const [volume, setVol] = useState(0.9)

  if (!busRef.current) busRef.current = new AudioBus()
  if (!stRef.current) stRef.current = new Station(busRef.current, { seed: 20260709 })

  const publish = useCallback(() => setSnap(stRef.current.snapshot()), [])

  const tick = useCallback(() => {
    const now = performance.now()
    if (!lastRef.current) lastRef.current = now
    let dt = (now - lastRef.current) / 1000
    lastRef.current = now
    if (dt > 2) dt = 2 // permite avanzar en segundo plano sin saltos enormes
    stRef.current.update(dt)

    accRef.current += dt
    if (accRef.current >= 0.05 || document.hidden) {
      accRef.current = 0
      publish()
    }
  }, [publish])

  const rafLoop = useCallback(() => {
    tick()
    rafRef.current = requestAnimationFrame(rafLoop)
  }, [tick])

  // Cambia entre rAF (visible) y setInterval (oculto) para seguir corriendo en segundo plano.
  useEffect(() => {
    if (!powered) return
    const onVis = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
        if (!intervalRef.current) intervalRef.current = setInterval(tick, 1000)
      } else {
        if (intervalRef.current) {
          clearInterval(intervalRef.current)
          intervalRef.current = 0
        }
        lastRef.current = performance.now()
        if (!rafRef.current) rafRef.current = requestAnimationFrame(rafLoop)
      }
    }
    document.addEventListener('visibilitychange', onVis)
    onVis()
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = 0
      }
    }
  }, [powered, tick, rafLoop])

  // Alarma de pestaña: parpadeo de título + favicon cuando hay eventos sin atender.
  useEffect(() => {
    const base = 'SPEKTRAL DISTRESS // estación'
    const id = setInterval(() => {
      const s = stRef.current
      const pending = s && s.events ? s.events.length : 0
      if (pending > 0) {
        blinkRef.current = !blinkRef.current
        document.title = blinkRef.current ? `⚠ (${pending}) SEÑAL` : base
        setFavicon(faviconDataURL(blinkRef.current))
      } else {
        document.title = base
        setFavicon(faviconDataURL(false))
      }
    }, 600)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    return () => busRef.current && busRef.current.dispose()
  }, [])

  const powerOn = useCallback(async () => {
    await busRef.current.start()
    busRef.current.setMaster(volume)
    stRef.current.reset()
    setPowered(true)
    lastRef.current = performance.now()
    publish()
  }, [volume, publish])

  // acciones
  const st = () => stRef.current
  const actions = {
    open: useCallback((id) => { st().open(id); publish() }, [publish]),
    close: useCallback(() => { st().close(); publish() }, [publish]),
    pressChain: useCallback((i) => { st().pressChain(i); publish() }, [publish]),
    resetChain: useCallback(() => { st().resetChain(); publish() }, [publish]),
    ping: useCallback(() => { st().ping(); publish() }, [publish]),
    echoInc: useCallback((d) => { st().echoInc(d); publish() }, [publish]),
    lockDistance: useCallback(() => { st().lockDistance(); publish() }, [publish]),
    setAz: useCallback((a) => { st().setAz(a); publish() }, [publish]),
    setEl: useCallback((e) => { st().setEl(e); publish() }, [publish]),
    lockBearing: useCallback(() => { st().lockBearing(); publish() }, [publish]),
    dispatch: useCallback(() => { st().dispatch(); publish() }, [publish]),
    reactThreat: useCallback((shields) => { st().reactThreat(shields); publish() }, [publish]),
    adjustFix: useCallback((axis, d) => { st().adjustFix(axis, d); publish() }, [publish]),
    captureFix: useCallback(() => { st().captureFix(); publish() }, [publish]),
    resetFixes: useCallback(() => { st().resetFixes(); publish() }, [publish]),
    destructor: useCallback(() => { st().destructor(); publish() }, [publish]),
    restart: useCallback(() => { st().reset(); publish() }, [publish]),
  }

  const setVolume = useCallback((v) => {
    setVol(v)
    busRef.current.setMaster(v)
  }, [])

  return { snap, powered, powerOn, actions, volume, setVolume }
}
