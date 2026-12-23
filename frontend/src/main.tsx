import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/londrina-solid/400.css'
import '@fontsource/londrina-solid/900.css'
import '@fontsource/caveat-brush/400.css'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import '@fontsource/dm-sans/700.css'
import '@fontsource/bitter/700.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/patrick-hand/400.css'
import './index.css'
import App from './App.tsx'
import { upgradeToHttps } from './lib/https'
import { initTheme } from './lib/theme'

initTheme()

if (!upgradeToHttps()) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
