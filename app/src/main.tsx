import './compat'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts are bundled, because the Car Thing has no internet.
import '@fontsource/pixelify-sans/400.css'
import '@fontsource/pixelify-sans/500.css'
import '@fontsource/pixelify-sans/600.css'
import '@fontsource/pixelify-sans/700.css'
import '@fontsource/silkscreen'
import '@fontsource/vt323'
import './index.css'
import './ui16.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
