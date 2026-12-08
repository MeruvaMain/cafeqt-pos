import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import PosApp from './PosApp'
import { ErrorBoundary, ToastProvider } from '../components/ui'
import { configured } from '../lib/supabase'
import { NotConfigured } from '../components/Login'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary><ToastProvider>{configured ? <PosApp /> : <NotConfigured />}</ToastProvider></ErrorBoundary>
  </StrictMode>,
)
