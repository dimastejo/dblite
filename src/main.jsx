import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Disable macOS WKWebView auto-capitalization, autocorrect, and spellcheck on all inputs
document.addEventListener(
  'focusin',
  (e) => {
    const el = e.target
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
      el.setAttribute('autocapitalize', 'off')
      el.setAttribute('autocorrect', 'off')
      el.setAttribute('autocomplete', 'off')
      el.setAttribute('spellcheck', 'false')
    }
  },
  true
)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
