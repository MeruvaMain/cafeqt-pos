import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import PosApp from './PosApp'
import { ErrorBoundary, ToastProvider } from '../components/ui'
import { configured } from '../lib/supabase'
import { NotConfigured } from '../components/Login'
import ReceiptPage from './ReceiptPage'

// Khách quét QR (…/?bill=<mã>) => chỉ hiện hóa đơn, KHÔNG vào trang bán hàng / không tạo phiên
const billToken = new URLSearchParams(location.search).get('bill')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary><ToastProvider>{!configured ? <NotConfigured /> : billToken ? <ReceiptPage token={billToken} /> : <PosApp />}</ToastProvider></ErrorBoundary>
  </StrictMode>,
)
