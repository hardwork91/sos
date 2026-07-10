// Tokens de balance y configuración del juego.
// Reunidos aquí para poder ajustar la sensación sin tocar la lógica.

export const SPECTRUM_SIZE = 100

// Sintonía fina
export const TUNE_TOLERANCE = 0.16 // |fine - sweet| máximo para aportar señal (§5)
export const FINE_STEP = 0.02 // paso de ajuste fino por pulsación de tecla

// Enganche / legibilidad
export const CLARITY_THRESHOLD_DEFAULT = 0.72
export const LOCK_SECONDS_DEFAULT = 1.8

// Expediente
export const START_EXPEDIENTE_DEFAULT = 3

// Mezcla de audio (ganancias objetivo, ver §8.4 de la spec)
export const AUDIO = {
  masterDefault: 0.8,
  interfScale: 0.55,
  msgScale: 0.85,
  bandpassBase: 700,
  bandpassSpan: 1400,
  tau: 0.05, // constante de tiempo para setTargetAtTime
  monitorGain: 0.5, // volumen del canal monitorizado bajo la aguja
}

// Reloj / desvanecimiento
export const FADE = {
  // A medida que baja el tiempo, la tolerancia de sintonía se estrecha y el suelo de ruido sube.
  toleranceFloor: 0.55, // fracción de TUNE_TOLERANCE al final del reloj
}

// Estados de la FSM
export const STATE = {
  OFF: 'off',
  SCAN: 'scan',
  FINE: 'fine',
  DECIDE: 'decide',
  RESULT: 'result',
  GAMEOVER: 'gameover',
}

// Resultado de una ronda
export const OUTCOME = {
  RESCUE: 'rescue', // sector correcto
  WRONG: 'wrong', // sector erróneo
  TIMEOUT: 'timeout', // señal desvanecida
}
