import { StrictMode } from 'react'
import { preload } from 'react-dom'
import { createRoot } from 'react-dom/client'
import pixelFont from '@fontsource/silkscreen/files/silkscreen-latin-400-normal.woff2?url'
import App from './App.tsx'
import '@fontsource/silkscreen/latin-400.css'
import './styles.css'

// The first screen is set in it, so it is asked for before the styles are applied.
preload(pixelFont, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
