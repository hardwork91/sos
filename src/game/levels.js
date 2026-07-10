// Carga, validación y generación procedural de niveles.
// El formato JSON es idéntico al que consumirá el firmware ESP32 (ver ESPECIFICACIONES §10).

import {
  SPECTRUM_SIZE,
  CLARITY_THRESHOLD_DEFAULT,
  LOCK_SECONDS_DEFAULT,
  START_EXPEDIENTE_DEFAULT,
} from './constants.js'

// PRNG sembrado (mulberry32) — reproducible: mismo seed → mismo nivel.
export function makeRng(seed) {
  let a = seed >>> 0
  return function rng() {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const CHANNEL_TYPES = new Set(['signal', 'noise', 'static'])
const NOISE_GENS = ['hum', 'bandnoise', 'white']

// Valida un nivel contra el schema mínimo. Devuelve { ok, errors }.
export function validateLevel(level) {
  const errors = []
  const req = ['id', 'spectrumSize', 'sector', 'channels', 'decision']
  for (const k of req) if (level[k] === undefined) errors.push(`falta '${k}'`)

  if (level.spectrumSize && level.spectrumSize < 10) errors.push('spectrumSize demasiado pequeño')

  if (Array.isArray(level.channels)) {
    const seen = new Set()
    let signals = 0
    for (const ch of level.channels) {
      if (!CHANNEL_TYPES.has(ch.type)) errors.push(`type inválido: ${ch.type}`)
      if (ch.pos < 0 || ch.pos >= (level.spectrumSize || SPECTRUM_SIZE))
        errors.push(`pos fuera de rango: ${ch.pos}`)
      if (seen.has(ch.pos)) errors.push(`pos duplicada: ${ch.pos}`)
      seen.add(ch.pos)
      if (ch.type === 'signal') signals++
    }
    if (signals < 1) errors.push('el nivel necesita al menos 1 canal signal')
  } else {
    errors.push('channels debe ser un array')
  }

  if (level.decision) {
    if (!Array.isArray(level.decision.options) || level.decision.options.length < 2)
      errors.push('decision.options necesita al menos 2 opciones')
    else if (!level.decision.options.includes(level.sector))
      errors.push('decision.options debe incluir el sector correcto')
  }

  return { ok: errors.length === 0, errors }
}

// Reparte `count` posiciones en el espectro con separación mínima, sin repetir.
function scatterPositions(rng, count, size, minGap) {
  const positions = []
  let guard = 0
  while (positions.length < count && guard < count * 200) {
    guard++
    const pos = 2 + Math.floor(rng() * (size - 4))
    if (positions.every((p) => Math.abs(p - pos) >= minGap)) positions.push(pos)
  }
  return positions.sort((a, b) => a - b)
}

const BRIEFINGS = [
  'Nave con brecha en el casco, perdiendo O2. Rescate inmediato.',
  'Cápsula a la deriva, reactor inestable. Envía equipo.',
  'Estación minera silenciada, tripulación atrapada.',
  'Carguero varado en cinturón de asteroides, sin propulsión.',
  'Sonda de rescate previa desaparecida. Reintento.',
  'Señal de auxilio civil. Coordenadas cruzadas por interferencia.',
]

// Genera un nivel procedural. `level` (1..N) escala la dificultad.
export function generateLevel(level = 1, seed = 12345) {
  const rng = makeRng(seed + level * 7919)
  const size = SPECTRUM_SIZE

  // Dificultad: más partes de señal, más ruido, reloj más corto.
  // Siempre hay al menos 1 canal de ruido para que la mecánica señal/ruido sea evidente.
  const signalCount = Math.min(12, 1 + Math.floor(level / 1.5)) // 1 → 12
  const noiseCount = Math.min(8, 1 + Math.floor((level - 1) * 0.8))
  const staticCount = Math.min(4, Math.floor((level - 1) * 0.6))
  const total = signalCount + noiseCount + staticCount

  const positions = scatterPositions(rng, total, size, 5)
  const channels = []
  let pi = 0

  for (let i = 0; i < signalCount; i++) {
    channels.push({
      type: 'signal',
      pos: positions[pi++],
      sweet: +(0.2 + rng() * 0.6).toFixed(3), // 0.2..0.8
      // frecuencia tonal identitaria del fragmento
      freq: 320 + Math.floor(rng() * 6) * 90,
    })
  }
  for (let i = 0; i < noiseCount; i++) {
    const lure = rng() < 0.4 // algunos ruidos tienen "pico" tentador (señuelo)
    channels.push({
      type: 'noise',
      pos: positions[pi++],
      sweet: lure ? +(0.2 + rng() * 0.6).toFixed(3) : undefined,
      gen: rng() < 0.5 ? 'hum' : 'bandnoise',
      freq: 90 + Math.floor(rng() * 900),
    })
  }
  for (let i = 0; i < staticCount; i++) {
    channels.push({ type: 'static', pos: positions[pi++], gen: 'white' })
  }

  // Sector: 1..99. Opciones = correcto + 3 señuelos plausibles.
  const sector = 1 + Math.floor(rng() * 98)
  const options = new Set([sector])
  while (options.size < 4) {
    const o = 1 + Math.floor(rng() * 98)
    options.add(o)
  }
  const shuffled = [...options].sort(() => rng() - 0.5)

  const responseSeconds = Math.max(35, 90 - level * 4)

  const lvl = {
    id: `gen-${level}-${seed}`,
    title: `SEÑAL ${String(level).padStart(3, '0')}`,
    briefing: BRIEFINGS[level % BRIEFINGS.length],
    spectrumSize: size,
    loopSeconds: 4.0,
    responseSeconds,
    sector,
    decision: { prompt: '¿A qué sector envías el rescate?', options: shuffled },
    scoring: {
      startExpediente: START_EXPEDIENTE_DEFAULT,
      clarityThreshold: CLARITY_THRESHOLD_DEFAULT,
      lockSeconds: LOCK_SECONDS_DEFAULT,
    },
    channels,
    difficulty: level,
  }
  return lvl
}

// Carga un nivel desde una URL JSON (modo producción / packs de comunidad).
export async function loadLevelFromUrl(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`No se pudo cargar el nivel: ${res.status}`)
  const level = await res.json()
  const { ok, errors } = validateLevel(level)
  if (!ok) throw new Error(`Nivel inválido: ${errors.join('; ')}`)
  return level
}
