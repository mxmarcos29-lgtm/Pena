import { Component } from 'react'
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

// Se uma tela quebrar, o texto continua salvo: mostra um aviso em vez de uma página em branco
class Guard extends Component {
  state = { err: null }
  static getDerivedStateFromError(err) { return { err } }
  render() {
    if (!this.state.err) return this.props.children
    return (
      <div className="view narrow">
        <h1>Algo deu errado nesta tela</h1>
        <p>Seus textos continuam salvos neste aparelho.</p>
        <p className="small muted">{String(this.state.err?.message || this.state.err)}</p>
        <div className="row wrap">
          <button className="btn primary" onClick={() => { try { localStorage.setItem('escrita.view', '"library"') } catch {} location.reload() }}>Voltar para a biblioteca</button>
        </div>
      </div>
    )
  }
}
createRoot(document.getElementById('root')).render(<Guard><App /></Guard>)
