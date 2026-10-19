import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App'
import '@/store/auth'
import '@/store/theme'
import '@/styles/index.css'

async function enableMocks() {
  // Mock mode is opt-in and tree-shaken out of normal builds' hot path via a dynamic import.
  if (import.meta.env.VITE_USE_MOCKS !== 'true') return
  const { worker } = await import('@/mocks/browser')
  await worker.start({ onUnhandledRequest: 'bypass', serviceWorker: { url: '/mockServiceWorker.js' } })
  console.info('[WebGuard] Running against MSW mock data (VITE_USE_MOCKS=true)')
}

enableMocks().then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
})
