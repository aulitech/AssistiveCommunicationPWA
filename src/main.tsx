import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { reportFailure } from './core/report'
import { deviceOf } from './menu/cast'
import './index.css'

// **An iPad or an iPhone, said on the page itself**, before anything is drawn,
// for the one rule that needs it: no phrase cell skips its drawing there (see
// `.phrase-cell` in `styles/grid.css`). Read from what the browser says rather
// than asked of the stylesheet — `@supports (-webkit-touch-callout: none)` was
// the question once, and an iPad's home-screen app went on losing phrases with
// it in place. Every browser on an iPad is WebKit, Chrome's install included.
if (['ipad', 'iphone'].includes(deviceOf(navigator.userAgent, navigator.maxTouchPoints ?? 0))) {
  document.documentElement.dataset.appleTouch = ''
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

// Offline support. Registered in production only — in dev the cache would serve
// stale modules over Vite's HMR.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err: unknown) => {
      // Offline is an enhancement; the app still runs without it.
      reportFailure('serviceworker', err instanceof Error ? err.message : 'Could not register')
    })
  })
}
