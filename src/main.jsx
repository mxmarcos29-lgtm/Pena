import { createRoot } from 'react-dom/client'
// Fontes embutidas no app (funcionam sem internet)
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/literata/400.css'
import '@fontsource/literata/400-italic.css'
import '@fontsource/literata/600.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/400-italic.css'
import '@fontsource/ibm-plex-mono/600.css'
import '@fontsource/crimson-text/400.css'
import '@fontsource/crimson-text/600.css'
import { setupPlatform } from './lib/platform.js'
import App from './App.jsx'
import './styles.css'
setupPlatform()
createRoot(document.getElementById('root')).render(<App />)
