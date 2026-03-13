import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../../webview-ui/src/index.css'
import './standalone.css'
import App from '../../webview-ui/src/App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
