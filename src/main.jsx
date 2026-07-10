import React from 'react'
import { createRoot } from 'react-dom/client'
import App2 from './v2/App2.jsx'
import './styles.css'

// Prototipo v2 (estación chatarrera / consola de medición).
// El prototipo v1 (despachador de rescate) sigue en ./App.jsx por si se quiere consultar.
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App2 />
  </React.StrictMode>,
)
